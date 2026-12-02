import { Mp3Encoder } from '@breezystack/lamejs';

export type AudioCompressionPreset =
  | 'ultra-64'
  | 'compact-96'
  | 'high-128'
  | 'strip-tags-only';

export interface CompressionPresetInfo {
  id: AudioCompressionPreset;
  label: string;
  kbps: number | null;
  sampleRate: number;
  approxMbPerMin: string;
  songsPerGbEstimate: string;
  description: string;
}

export const AUDIO_COMPRESSION_PRESETS: CompressionPresetInfo[] = [
  {
    id: 'ultra-64',
    label: 'Ultra Saver · 64 kbps MP3',
    kbps: 64,
    sampleRate: 24000,
    approxMbPerMin: '~0.48 MB/min',
    songsPerGbEstimate: '~650+ songs / GB',
    description: 'Smallest file sizes — maximizes how many tracks fit on free cloud storage.',
  },
  {
    id: 'compact-96',
    label: 'Balanced · 96 kbps MP3 (Recommended)',
    kbps: 96,
    sampleRate: 32000,
    approxMbPerMin: '~0.72 MB/min',
    songsPerGbEstimate: '~450+ songs / GB',
    description: 'Shrinks 320 kbps MP3s & WAVs by 65–92% with clean, reliable stereo sound.',
  },
  {
    id: 'high-128',
    label: 'Crisp Stereo · 128 kbps MP3',
    kbps: 128,
    sampleRate: 44100,
    approxMbPerMin: '~0.96 MB/min',
    songsPerGbEstimate: '~340+ songs / GB',
    description: 'Full 44.1 kHz stereo MP3 while still shrinking 256/320 kbps & WAV uploads.',
  },
  {
    id: 'strip-tags-only',
    label: 'Original Bitrate (Strip ID3 Bloat Only)',
    kbps: null,
    sampleRate: 44100,
    approxMbPerMin: 'Original',
    songsPerGbEstimate: 'Varies',
    description: 'Keeps original audio stream untouched and removes embedded cover-art bloat.',
  },
];

const COMPRESSION_PRESET_STORAGE_KEY = 'astral_audio_compression_preset_v1';

export function loadSavedCompressionPreset(): AudioCompressionPreset {
  try {
    const raw = localStorage.getItem(COMPRESSION_PRESET_STORAGE_KEY);
    if (
      raw === 'ultra-64' ||
      raw === 'compact-96' ||
      raw === 'high-128' ||
      raw === 'strip-tags-only'
    ) {
      return raw;
    }
    return 'compact-96';
  } catch {
    return 'compact-96';
  }
}

export function saveCompressionPreset(preset: AudioCompressionPreset): void {
  try {
    localStorage.setItem(COMPRESSION_PRESET_STORAGE_KEY, preset);
  } catch {
    // ignore storage quota errors
  }
}

export interface AudioCompressionResult {
  file: File;
  originalBytes: number;
  finalBytes: number;
  savedBytes: number;
  savedPercent: number;
  wasCompressed: boolean;
  durationSec: number;
  summaryNote: string;
  trimmedSilenceSec?: number;
}

export interface AudioProcessingOptions {
  trimSilence?: boolean;
  silenceThresholdDb?: number; // default -45 dB
  fadeInSec?: number; // e.g. 0 to 3s
  fadeOutSec?: number; // e.g. 0 to 4s
}

export interface DuplicateTrackMatch {
  trackId: string;
  title: string;
  artist: string;
  uploaderUsername: string;
  reason: string;
}

function normalizeSongComparisonKey(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/\((official|audio|lyric|lyrics|video|hd|hq|remastered|visualizer)[^)]*\)/gi, '')
    .replace(/\[(official|audio|lyric|lyrics|video|hd|hq|remastered|visualizer)[^\]]*\]/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Pre-upload Duplicate Song Detector: checks candidate upload metadata/filename/duration
 * against existing catalog tracks so uploaders don't accidentally re-upload duplicates.
 */
export function detectDuplicateTracks(
  candidate: {
    title: string;
    artist?: string;
    fileName?: string;
    durationSec?: number;
  },
  existingTracks: ReadonlyArray<{
    id: string;
    title: string;
    artist: string;
    fileName: string;
    duration: number;
    uploaderUsername: string;
  }>
): DuplicateTrackMatch[] {
  const candTitle = normalizeSongComparisonKey(candidate.title);
  const candArtist = normalizeSongComparisonKey(candidate.artist || '');
  const candFile = normalizeSongComparisonKey(candidate.fileName || '');
  const candDur = Number(candidate.durationSec || 0);

  if (!candTitle && !candFile) return [];

  const matches: DuplicateTrackMatch[] = [];

  for (const t of existingTracks) {
    const exTitle = normalizeSongComparisonKey(t.title);
    const exArtist = normalizeSongComparisonKey(t.artist);
    const exFile = normalizeSongComparisonKey(t.fileName);
    const exDur = Number(t.duration || 0);

    let reason: string | null = null;

    if (candTitle && exTitle && candTitle === exTitle) {
      if (candArtist && exArtist && candArtist === exArtist) {
        reason = 'Same title & artist';
      } else if (
        candDur > 3 &&
        exDur > 3 &&
        Math.abs(candDur - exDur) <= 2.5
      ) {
        reason = 'Same title & matching duration';
      } else if (!candArtist) {
        reason = 'Exact title match';
      }
    }

    if (!reason && candFile && exFile && candFile.length >= 5 && candFile === exFile) {
      reason = 'Matching audio filename';
    }

    if (reason) {
      matches.push({
        trackId: t.id,
        title: t.title,
        artist: t.artist,
        uploaderUsername: t.uploaderUsername,
        reason,
      });
    }
  }

  return matches.slice(0, 4);
}

/**
 * Applies pre-upload leading/trailing silence trimming and smooth cosine/linear
 * fade-in / fade-out directly on a decoded AudioBuffer.
 */
export function applySilenceTrimAndFades(
  buffer: AudioBuffer,
  options?: AudioProcessingOptions
): {
  buffer: AudioBuffer;
  trimmedSilenceSec: number;
  wasModified: boolean;
} {
  if (!options) {
    return { buffer, trimmedSilenceSec: 0, wasModified: false };
  }

  const doTrim = Boolean(options.trimSilence);
  const fadeInSec = Math.max(0, Math.min(8, Number(options.fadeInSec || 0)));
  const fadeOutSec = Math.max(0, Math.min(8, Number(options.fadeOutSec || 0)));

  if (!doTrim && fadeInSec <= 0 && fadeOutSec <= 0) {
    return { buffer, trimmedSilenceSec: 0, wasModified: false };
  }

  const sr = buffer.sampleRate;
  const numCh = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  if (totalSamples < sr * 0.4) {
    return { buffer, trimmedSilenceSec: 0, wasModified: false };
  }

  let startSample = 0;
  let endSample = totalSamples;

  if (doTrim) {
    const db = Number.isFinite(options.silenceThresholdDb)
      ? Number(options.silenceThresholdDb)
      : -45;
    const linearThreshold = Math.pow(10, db / 20); // ~0.0056 for -45dB
    const padSamples = Math.floor(sr * 0.04); // keep 40ms natural breath pad

    let firstActive = -1;
    let lastActive = -1;

    for (let i = 0; i < totalSamples; i++) {
      let active = false;
      for (let ch = 0; ch < numCh; ch++) {
        if (Math.abs(buffer.getChannelData(ch)[i]) >= linearThreshold) {
          active = true;
          break;
        }
      }
      if (active) {
        firstActive = i;
        break;
      }
    }

    for (let i = totalSamples - 1; i >= 0; i--) {
      let active = false;
      for (let ch = 0; ch < numCh; ch++) {
        if (Math.abs(buffer.getChannelData(ch)[i]) >= linearThreshold) {
          active = true;
          break;
        }
      }
      if (active) {
        lastActive = i;
        break;
      }
    }

    if (firstActive >= 0 && lastActive > firstActive) {
      const candidateStart = Math.max(0, firstActive - padSamples);
      const candidateEnd = Math.min(totalSamples, lastActive + padSamples);
      // Only trim if at least 120ms of dead air is removed and >= 0.4s audio remains
      if (
        candidateEnd - candidateStart >= Math.floor(sr * 0.4) &&
        candidateStart + (totalSamples - candidateEnd) >= Math.floor(sr * 0.12)
      ) {
        startSample = candidateStart;
        endSample = candidateEnd;
      }
    }
  }

  const newLength = endSample - startSample;
  const trimmedSamples = totalSamples - newLength;
  const trimmedSilenceSec = trimmedSamples / sr;
  const needsFade = fadeInSec > 0.01 || fadeOutSec > 0.01;

  if (trimmedSamples === 0 && !needsFade) {
    return { buffer, trimmedSilenceSec: 0, wasModified: false };
  }

  const offline = new OfflineAudioContext(numCh, newLength, sr);
  const outBuf = offline.createBuffer(numCh, newLength, sr);

  const fadeInSamples = Math.min(
    Math.floor(newLength * 0.45),
    Math.floor(fadeInSec * sr)
  );
  const fadeOutSamples = Math.min(
    Math.floor(newLength * 0.45),
    Math.floor(fadeOutSec * sr)
  );

  for (let ch = 0; ch < numCh; ch++) {
    const src = buffer.getChannelData(ch);
    const dst = outBuf.getChannelData(ch);
    dst.set(src.subarray(startSample, endSample));

    if (fadeInSamples > 1) {
      for (let i = 0; i < fadeInSamples; i++) {
        const gain = 0.5 * (1 - Math.cos((Math.PI * i) / fadeInSamples));
        dst[i] *= gain;
      }
    }
    if (fadeOutSamples > 1) {
      for (let i = 0; i < fadeOutSamples; i++) {
        const idx = newLength - 1 - i;
        const gain = 0.5 * (1 - Math.cos((Math.PI * i) / fadeOutSamples));
        dst[idx] *= gain;
      }
    }
  }

  return {
    buffer: outBuf,
    trimmedSilenceSec,
    wasModified: true,
  };
}

const BITRATES_MPEG1_L3 = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
];
const BITRATES_MPEG2_L3 = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
];
const SRATES_MPEG1 = [44100, 48000, 32000, 0];
const SRATES_MPEG2 = [22050, 24000, 16000, 0];
const SRATES_MPEG25 = [11025, 12000, 8000, 0];

export interface ParsedMpegFrameHeader {
  versionBits: number; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  kbps: number;
  sampleRate: number;
  frameSize: number;
  sideInfoBytes: number;
}

export function parseMpegLayer3HeaderAt(
  bytes: Uint8Array,
  pos: number
): ParsedMpegFrameHeader | null {
  if (pos < 0 || pos + 4 > bytes.length) return null;
  if (bytes[pos] !== 0xff || (bytes[pos + 1] & 0xe0) !== 0xe0) return null;

  const versionBits = (bytes[pos + 1] >> 3) & 0x03;
  if (versionBits === 0x01) return null; // reserved

  const layerBits = (bytes[pos + 1] >> 1) & 0x03;
  if (layerBits !== 0x01) return null; // must be Layer III

  const bitrateIdx = (bytes[pos + 2] >> 4) & 0x0f;
  const srIdx = (bytes[pos + 2] >> 2) & 0x03;
  const padding = (bytes[pos + 2] >> 1) & 0x01;
  const channelMode = (bytes[pos + 3] >> 6) & 0x03; // 3 = mono

  if (bitrateIdx === 0 || bitrateIdx === 15 || srIdx === 3) return null;

  const kbps =
    versionBits === 0x03
      ? BITRATES_MPEG1_L3[bitrateIdx]
      : BITRATES_MPEG2_L3[bitrateIdx];
  const sampleRate =
    versionBits === 0x03
      ? SRATES_MPEG1[srIdx]
      : versionBits === 0x02
        ? SRATES_MPEG2[srIdx]
        : SRATES_MPEG25[srIdx];

  if (!kbps || !sampleRate) return null;

  const coeff = versionBits === 0x03 ? 144000 : 72000;
  const frameSize = Math.floor((coeff * kbps) / sampleRate) + padding;
  if (frameSize < 24) return null;

  const isMono = channelMode === 0x03;
  const sideInfoBytes =
    versionBits === 0x03 ? (isMono ? 17 : 32) : isMono ? 9 : 17;

  return {
    versionBits,
    kbps,
    sampleRate,
    frameSize,
    sideInfoBytes,
  };
}

/**
 * Finds the first offset at or after `searchFrom` where at least 2 consecutive
 * valid MPEG Audio Layer III frames align back-to-back. Rejects false 0xff 0xe0
 * matches inside MP4/AAC, WebM/Opus, or corrupt headers.
 */
export function findVerifiedMpegSyncOffset(
  bytes: Uint8Array,
  searchFrom = 0,
  maxScanBytes = 16384
): number {
  const limit = Math.min(bytes.length - 4, searchFrom + maxScanBytes);
  for (let pos = Math.max(0, searchFrom); pos <= limit; pos++) {
    if (bytes[pos] !== 0xff) continue;
    const first = parseMpegLayer3HeaderAt(bytes, pos);
    if (!first) continue;
    const nextPos = pos + first.frameSize;
    if (nextPos + 4 > bytes.length) {
      return pos === searchFrom ? pos : -1;
    }
    const second = parseMpegLayer3HeaderAt(bytes, nextPos);
    if (second && second.sampleRate === first.sampleRate) {
      return pos;
    }
  }
  return -1;
}

export interface DetectedAudioContainer {
  mime: string;
  ext: string;
  isGenuineMp3: boolean;
}

/**
 * Inspects magic bytes so files downloaded from converters (e.g. .m4a or .webm
 * misnamed as .mp3) are never treated as raw MPEG streams or uploaded with a
 * mismatched Content-Type header.
 */
export function detectAudioContainer(
  bytes: Uint8Array,
  fallbackFile?: { name?: string; type?: string }
): DetectedAudioContainer {
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // 'R'
    bytes[1] === 0x49 && // 'I'
    bytes[2] === 0x46 && // 'F'
    bytes[3] === 0x46 && // 'F'
    bytes[8] === 0x57 && // 'W'
    bytes[9] === 0x41 && // 'A'
    bytes[10] === 0x56 && // 'V'
    bytes[11] === 0x45 // 'E'
  ) {
    return { mime: 'audio/wav', ext: 'wav', isGenuineMp3: false };
  }

  if (
    bytes.length >= 4 &&
    bytes[0] === 0x66 && // 'f'
    bytes[1] === 0x4c && // 'L'
    bytes[2] === 0x61 && // 'a'
    bytes[3] === 0x43 // 'C'
  ) {
    return { mime: 'audio/flac', ext: 'flac', isGenuineMp3: false };
  }

  if (
    bytes.length >= 4 &&
    bytes[0] === 0x4f && // 'O'
    bytes[1] === 0x67 && // 'g'
    bytes[2] === 0x67 && // 'g'
    bytes[3] === 0x53 // 'S'
  ) {
    return { mime: 'audio/ogg', ext: 'ogg', isGenuineMp3: false };
  }

  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { mime: 'audio/webm', ext: 'webm', isGenuineMp3: false };
  }

  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 && // 'f'
    bytes[5] === 0x74 && // 't'
    bytes[6] === 0x79 && // 'y'
    bytes[7] === 0x70 // 'p'
  ) {
    return { mime: 'audio/mp4', ext: 'm4a', isGenuineMp3: false };
  }

  // Check for ID3v2 header(s) followed by verified MPEG Layer III frames, or direct MPEG frames
  let scanOffset = 0;
  while (
    bytes.length - scanOffset > 10 &&
    bytes[scanOffset] === 0x49 &&
    bytes[scanOffset + 1] === 0x44 &&
    bytes[scanOffset + 2] === 0x33 &&
    bytes[scanOffset + 3] < 0xff &&
    bytes[scanOffset + 4] < 0xff &&
    (bytes[scanOffset + 6] & 0x80) === 0 &&
    (bytes[scanOffset + 7] & 0x80) === 0 &&
    (bytes[scanOffset + 8] & 0x80) === 0 &&
    (bytes[scanOffset + 9] & 0x80) === 0
  ) {
    const flags = bytes[scanOffset + 5];
    const body =
      ((bytes[scanOffset + 6] & 0x7f) << 21) |
      ((bytes[scanOffset + 7] & 0x7f) << 14) |
      ((bytes[scanOffset + 8] & 0x7f) << 7) |
      (bytes[scanOffset + 9] & 0x7f);
    const total = 10 + body + ((flags & 0x10) !== 0 ? 10 : 0);
    if (scanOffset + total >= bytes.length) break;
    scanOffset += total;
  }

  if (findVerifiedMpegSyncOffset(bytes, scanOffset, 16384) >= 0) {
    return { mime: 'audio/mpeg', ext: 'mp3', isGenuineMp3: true };
  }

  const extFromName = (fallbackFile?.name?.split('.').pop() || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (extFromName === 'm4a' || extFromName === 'aac' || extFromName === 'mp4') {
    return { mime: 'audio/mp4', ext: 'm4a', isGenuineMp3: false };
  }
  if (extFromName === 'ogg' || extFromName === 'opus') {
    return { mime: 'audio/ogg', ext: 'ogg', isGenuineMp3: false };
  }
  if (extFromName === 'webm') {
    return { mime: 'audio/webm', ext: 'webm', isGenuineMp3: false };
  }
  if (extFromName === 'wav') {
    return { mime: 'audio/wav', ext: 'wav', isGenuineMp3: false };
  }
  if (extFromName === 'flac') {
    return { mime: 'audio/flac', ext: 'flac', isGenuineMp3: false };
  }

  return {
    mime: fallbackFile?.type || 'audio/mpeg',
    ext: extFromName || 'mp3',
    isGenuineMp3: false,
  };
}

/**
 * Strips bulky ID3v2 headers (often 2–8 MB of uncompressed embedded album art),
 * post-ID3 zero padding, and trailing 128-byte ID3v1 tags from genuine MP3 files
 * while preserving Xing/Info VBR frames and all MPEG audio frames.
 */
export function stripMp3MetadataBloat(bytes: Uint8Array): Uint8Array {
  let start = 0;

  while (
    bytes.length - start > 10 &&
    bytes[start] === 0x49 && // 'I'
    bytes[start + 1] === 0x44 && // 'D'
    bytes[start + 2] === 0x33 && // '3'
    bytes[start + 3] < 0xff &&
    bytes[start + 4] < 0xff &&
    (bytes[start + 6] & 0x80) === 0 &&
    (bytes[start + 7] & 0x80) === 0 &&
    (bytes[start + 8] & 0x80) === 0 &&
    (bytes[start + 9] & 0x80) === 0
  ) {
    const flags = bytes[start + 5];
    const tagBodySize =
      ((bytes[start + 6] & 0x7f) << 21) |
      ((bytes[start + 7] & 0x7f) << 14) |
      ((bytes[start + 8] & 0x7f) << 7) |
      (bytes[start + 9] & 0x7f);
    const footerSize = (flags & 0x10) !== 0 ? 10 : 0;
    const totalTagBytes = 10 + tagBodySize + footerSize;
    if (start + totalTagBytes >= bytes.length) {
      return bytes;
    }
    start += totalTagBytes;
  }

  let end = bytes.length;
  if (
    end - start > 128 &&
    bytes[end - 128] === 0x54 && // 'T'
    bytes[end - 127] === 0x41 && // 'A'
    bytes[end - 126] === 0x47 // 'G'
  ) {
    end -= 128;
  }

  if (start === 0 && end === bytes.length) {
    return bytes;
  }

  const slicedView = bytes.subarray(0, end);
  const syncPos = findVerifiedMpegSyncOffset(slicedView, start, 16384);
  if (syncPos < 0) {
    return bytes;
  }

  return bytes.subarray(syncPos, end);
}

/**
 * Selects the exact native sample rate that `@breezystack/lamejs` uses as
 * `out_samplerate` for `(channels, kbps)` so `in_samplerate === out_samplerate`
 * ALWAYS holds.
 *
 * CRITICAL WHY: `@breezystack/lamejs` has a broken internal JS resampler when
 * `in_samplerate !== out_samplerate` (for instance passing 44100 Hz stereo at
 * 96 kbps or 64 kbps, where LAME internally picks 32000 Hz or 24000 Hz and
 * outputs silent frames!). Resampling cleanly via native Web Audio
 * `OfflineAudioContext` beforehand avoids `lamejs`'s internal resampler 100%.
 */
export function pickEncoderSampleRate(
  inputRate: number,
  channels: number,
  kbps: number
): number {
  let allowedRates: number[];
  if (channels >= 2) {
    if (kbps >= 112) {
      allowedRates = [44100, 32000, 24000, 22050];
    } else if (kbps >= 96) {
      allowedRates = [32000, 24000, 22050];
    } else {
      allowedRates = [24000, 22050, 16000];
    }
  } else {
    if (kbps >= 96) {
      allowedRates = [44100, 32000, 24000, 22050];
    } else {
      allowedRates = [32000, 24000, 22050, 16000];
    }
  }

  for (const r of allowedRates) {
    if (inputRate >= r) return r;
  }
  return allowedRates[allowedRates.length - 1];
}

export interface Mp3ValidationResult {
  valid: boolean;
  frameCount: number;
  sampleRate: number;
  hasAudiblePayload: boolean;
  reason?: string;
}

/**
 * Verifies that an encoded MP3 byte buffer consists of intact back-to-back
 * MPEG Layer III frames at the expected sample rate and (when input audio was
 * non-silent) contains genuine non-filler Huffman audio payload.
 */
export function validateEncodedMp3Bitstream(
  mp3Bytes: Uint8Array,
  expectedSampleRate?: number,
  expectAudibleSignal = true
): Mp3ValidationResult {
  if (mp3Bytes.byteLength < 64) {
    return {
      valid: false,
      frameCount: 0,
      sampleRate: 0,
      hasAudiblePayload: false,
      reason: 'MP3 output too small',
    };
  }

  let pos = 0;
  let frameCount = 0;
  let streamSampleRate = 0;
  let activePayloadBytes = 0;

  while (pos < mp3Bytes.byteLength) {
    const hdr = parseMpegLayer3HeaderAt(mp3Bytes, pos);
    if (!hdr) {
      return {
        valid: false,
        frameCount,
        sampleRate: streamSampleRate,
        hasAudiblePayload: false,
        reason: `Invalid MPEG frame header at byte ${pos}`,
      };
    }

    if (streamSampleRate === 0) {
      streamSampleRate = hdr.sampleRate;
      if (expectedSampleRate && streamSampleRate !== expectedSampleRate) {
        return {
          valid: false,
          frameCount: 0,
          sampleRate: streamSampleRate,
          hasAudiblePayload: false,
          reason: `Sample rate mismatch (${streamSampleRate} !== ${expectedSampleRate})`,
        };
      }
    } else if (hdr.sampleRate !== streamSampleRate) {
      return {
        valid: false,
        frameCount,
        sampleRate: streamSampleRate,
        hasAudiblePayload: false,
        reason: `Inconsistent frame sample rate at byte ${pos}`,
      };
    }

    if (pos + hdr.frameSize > mp3Bytes.byteLength) {
      return {
        valid: false,
        frameCount,
        sampleRate: streamSampleRate,
        hasAudiblePayload: false,
        reason: 'Truncated final MPEG frame',
      };
    }

    // Inspect main_data payload after header (4) + side_info + 12-byte LAME tag prefix
    const payloadStart = Math.min(
      pos + hdr.frameSize,
      pos + 4 + hdr.sideInfoBytes + 12
    );
    const payloadEnd = pos + hdr.frameSize;
    for (let i = payloadStart; i < payloadEnd; i++) {
      const b = mp3Bytes[i];
      if (b !== 0x00 && b !== 0xff && b !== 0x55 && b !== 0xaa) {
        activePayloadBytes++;
      }
    }

    pos += hdr.frameSize;
    frameCount++;
  }

  const hasAudiblePayload = activePayloadBytes >= Math.max(24, frameCount * 8);
  if (expectAudibleSignal && !hasAudiblePayload) {
    return {
      valid: false,
      frameCount,
      sampleRate: streamSampleRate,
      hasAudiblePayload: false,
      reason: 'Encoded MP3 frames contain silent filler instead of audio payload',
    };
  }

  return {
    valid: frameCount >= 1,
    frameCount,
    sampleRate: streamSampleRate,
    hasAudiblePayload,
  };
}

function floatToInt16Chunk(
  channelData: Float32Array,
  offset: number,
  length: number
): Int16Array {
  const out = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const raw = channelData[offset + i];
    const s = Number.isFinite(raw) ? Math.max(-1, Math.min(1, raw)) : 0;
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

function measureBufferSignalPeak(buffer: AudioBuffer): number {
  let peak = 0;
  const channels = Math.min(2, buffer.numberOfChannels);
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    const step = Math.max(1, Math.floor(data.length / 24000));
    for (let i = 0; i < data.length; i += step) {
      const abs = Math.abs(data[i]);
      if (abs > peak) peak = abs;
    }
  }
  return peak;
}

async function resampleIfNeeded(
  buffer: AudioBuffer,
  targetRate: number
): Promise<AudioBuffer> {
  if (buffer.sampleRate === targetRate) return buffer;
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const targetLength = Math.max(1, Math.ceil(buffer.duration * targetRate));
  const offline = new OfflineAudioContext(numChannels, targetLength, targetRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  return offline.startRendering();
}

function toAudioFileName(originalName: string, ext: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').trim() || 'track';
  return `${base}.${ext}`;
}

function normalizeFallbackOriginalFile(
  file: File,
  rawUint8: Uint8Array,
  detected: DetectedAudioContainer
): File {
  const currentExt = (file.name.split('.').pop() || '').toLowerCase();
  if (file.type === detected.mime && currentExt === detected.ext) {
    return file;
  }
  return new File(
    [rawUint8.slice()],
    toAudioFileName(file.name, detected.ext),
    { type: detected.mime }
  );
}

async function verifyBrowserDecodesPlayableAudio(
  candidateFile: File,
  decodeBufferFn: (buf: ArrayBuffer) => Promise<AudioBuffer>,
  expectedDurationSec: number,
  expectAudibleSignal: boolean
): Promise<boolean> {
  try {
    const buf = await candidateFile.arrayBuffer();
    const decoded = await decodeBufferFn(buf);
    if (!Number.isFinite(decoded.duration) || decoded.duration <= 0.05) {
      return false;
    }
    if (
      expectedDurationSec > 2 &&
      Math.abs(decoded.duration - expectedDurationSec) >
        Math.max(3, expectedDurationSec * 0.2)
    ) {
      return false;
    }
    if (expectAudibleSignal && measureBufferSignalPeak(decoded) < 0.0008) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Automatically reduces audio file size in the browser before uploading to Supabase/Server:
 * 1. Detects the true container format via magic bytes (handling misnamed converter files).
 * 2. Strips embedded ID3v2 cover-art bloat from genuine MP3s.
 * 3. Resamples via native Web Audio `OfflineAudioContext` to the exact native LAME
 *    output sample rate (`in_samplerate === out_samplerate`) and encodes compact MP3s.
 * 4. Verifies every compressed/stripped output both at the MPEG frame level and via
 *    real browser `decodeAudioData` round-trip, falling back to the untouched original
 *    file if anything fails so 100% of uploaded songs play reliably.
 */
export async function compressAudioFileForUpload(
  file: File,
  preset: AudioCompressionPreset,
  fallbackDurationSec = 0,
  onProgress?: (fraction: number) => void,
  processingOptions?: AudioProcessingOptions
): Promise<AudioCompressionResult> {
  const originalBytes = file.size;
  const rawBuffer = await file.arrayBuffer();
  const rawUint8 = new Uint8Array(rawBuffer);

  const detected = detectAudioContainer(rawUint8, file);
  const safeOriginalFile = normalizeFallbackOriginalFile(file, rawUint8, detected);

  // Step 1: Strip bloated ID3 metadata tags ONLY if genuine MPEG Layer III stream
  const strippedUint8 = detected.isGenuineMp3
    ? stripMp3MetadataBloat(rawUint8)
    : rawUint8;

  const presetInfo =
    AUDIO_COMPRESSION_PRESETS.find((p) => p.id === preset) ||
    AUDIO_COMPRESSION_PRESETS[1];

  const wantsDspProcessing = Boolean(
    processingOptions &&
      (processingOptions.trimSilence ||
        (processingOptions.fadeInSec && processingOptions.fadeInSec > 0) ||
        (processingOptions.fadeOutSec && processingOptions.fadeOutSec > 0))
  );

  let audioCtx: AudioContext | null = null;
  const getDecoder = (): ((buf: ArrayBuffer) => Promise<AudioBuffer>) => {
    return async (buf: ArrayBuffer) => {
      if (!audioCtx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        audioCtx = new Ctx();
      }
      return audioCtx.decodeAudioData(buf);
    };
  };

  try {
    if (presetInfo.kbps === null && !wantsDspProcessing) {
      // Strip tags only mode
      if (detected.isGenuineMp3 && strippedUint8.byteLength < originalBytes) {
        const strippedFile = new File(
          [strippedUint8.slice()],
          toAudioFileName(file.name, 'mp3'),
          { type: 'audio/mpeg' }
        );
        const ok = await verifyBrowserDecodesPlayableAudio(
          strippedFile,
          getDecoder(),
          fallbackDurationSec,
          false
        );
        if (ok) {
          const savedBytes = originalBytes - strippedFile.size;
          onProgress?.(1);
          return {
            file: strippedFile,
            originalBytes,
            finalBytes: strippedFile.size,
            savedBytes,
            savedPercent: Math.round((savedBytes / originalBytes) * 100),
            wasCompressed: true,
            durationSec: fallbackDurationSec,
            summaryNote: 'Stripped embedded ID3 tag bloat',
          };
        }
      }
      onProgress?.(1);
      return {
        file: safeOriginalFile,
        originalBytes,
        finalBytes: safeOriginalFile.size,
        savedBytes: 0,
        savedPercent: 0,
        wasCompressed: false,
        durationSec: fallbackDurationSec,
        summaryNote: 'Kept compact original audio',
      };
    }

    // Step 2: Decode audio via Web Audio API, optionally trim silence & apply fades, and encode to target MP3 kbps
    const targetKbps = presetInfo.kbps ?? 128;
    const decodeAudio = getDecoder();
    const rawDecoded = await decodeAudio(rawBuffer.slice(0));
    const dspResult = applySilenceTrimAndFades(rawDecoded, processingOptions);
    const decoded = dspResult.buffer;
    const durationSec = decoded.duration || fallbackDurationSec || 0;
    const inputPeak = measureBufferSignalPeak(decoded);
    const expectAudibleSignal = inputPeak > 0.003;

    // Smart short-circuit: ONLY if DSP did not modify the waveform and already a genuine MP3 at or below target bitrate
    if (!dspResult.wasModified && detected.isGenuineMp3 && durationSec > 0) {
      const currentEffectiveKbps =
        (strippedUint8.byteLength * 8) / durationSec / 1000;
      if (currentEffectiveKbps <= targetKbps * 1.06) {
        if (strippedUint8.byteLength < originalBytes) {
          const strippedFile = new File(
            [strippedUint8.slice()],
            toAudioFileName(file.name, 'mp3'),
            { type: 'audio/mpeg' }
          );
          const ok = await verifyBrowserDecodesPlayableAudio(
            strippedFile,
            decodeAudio,
            durationSec,
            expectAudibleSignal
          );
          if (ok) {
            onProgress?.(1);
            const savedBytes = originalBytes - strippedFile.size;
            return {
              file: strippedFile,
              originalBytes,
              finalBytes: strippedFile.size,
              savedBytes,
              savedPercent: Math.round((savedBytes / originalBytes) * 100),
              wasCompressed: true,
              durationSec,
              summaryNote: `Already ≤${targetKbps} kbps (stripped ID3 bloat)`,
            };
          }
        }
        onProgress?.(1);
        return {
          file: safeOriginalFile,
          originalBytes,
          finalBytes: safeOriginalFile.size,
          savedBytes: 0,
          savedPercent: 0,
          wasCompressed: false,
          durationSec,
          summaryNote: `Already compact (${Math.round(currentEffectiveKbps)} kbps MP3)`,
        };
      }
    }

    const channels = Math.min(2, Math.max(1, decoded.numberOfChannels));
    const targetRate = pickEncoderSampleRate(
      decoded.sampleRate,
      channels,
      targetKbps
    );
    const prepared = await resampleIfNeeded(decoded, targetRate);
    const leftData = prepared.getChannelData(0);
    const rightData = channels > 1 ? prepared.getChannelData(1) : null;

    const encoder = new Mp3Encoder(channels, targetRate, targetKbps);
    const mp3Parts: Uint8Array[] = [];
    let totalEncodedBytes = 0;

    const chunkSamples = 1152 * 32;
    const totalSamples = leftData.length;

    for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
      const len = Math.min(chunkSamples, totalSamples - offset);
      const leftInt16 = floatToInt16Chunk(leftData, offset, len);
      const encodedChunk = rightData
        ? encoder.encodeBuffer(
            leftInt16,
            floatToInt16Chunk(rightData, offset, len)
          )
        : encoder.encodeBuffer(leftInt16);

      if (encodedChunk.length > 0) {
        const copy = new Uint8Array(encodedChunk);
        mp3Parts.push(copy);
        totalEncodedBytes += copy.byteLength;
      }

      onProgress?.(Math.min(0.95, (offset + len) / totalSamples));

      // Yield periodically so UI animations stay silky-smooth during batch compression
      if ((offset / chunkSamples) % 4 === 3) {
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    }

    const flushed = encoder.flush();
    if (flushed.length > 0) {
      const copy = new Uint8Array(flushed);
      mp3Parts.push(copy);
      totalEncodedBytes += copy.byteLength;
    }

    // Step 3: Strict Never-Larger Guard + MPEG Frame & Browser Decode Playability Verification
    const baselineBytes = detected.isGenuineMp3
      ? strippedUint8.byteLength
      : originalBytes;

    if (
      totalEncodedBytes > 0 &&
      (dspResult.wasModified || totalEncodedBytes < baselineBytes * 0.98)
    ) {
      const merged = new Uint8Array(totalEncodedBytes);
      let cursor = 0;
      for (const part of mp3Parts) {
        merged.set(part, cursor);
        cursor += part.byteLength;
      }

      const bitstreamCheck = validateEncodedMp3Bitstream(
        merged,
        targetRate,
        expectAudibleSignal
      );

      if (bitstreamCheck.valid) {
        const compressedFile = new File(
          [merged],
          toAudioFileName(file.name, 'mp3'),
          { type: 'audio/mpeg' }
        );
        const playable = await verifyBrowserDecodesPlayableAudio(
          compressedFile,
          decodeAudio,
          durationSec,
          expectAudibleSignal
        );

        if (playable) {
          onProgress?.(1);
          const savedBytes = Math.max(0, originalBytes - compressedFile.size);
          const trimNote =
            dspResult.trimmedSilenceSec >= 0.1
              ? `Trimmed ${dspResult.trimmedSilenceSec.toFixed(1)}s silence · `
              : dspResult.wasModified
                ? 'Applied fades · '
                : '';
          return {
            file: compressedFile,
            originalBytes,
            finalBytes: compressedFile.size,
            savedBytes,
            savedPercent:
              savedBytes > 0
                ? Math.max(1, Math.round((savedBytes / originalBytes) * 100))
                : 0,
            wasCompressed: savedBytes > 0 || dspResult.wasModified,
            durationSec,
            trimmedSilenceSec: dspResult.trimmedSilenceSec,
            summaryNote: `${trimNote}Compressed to ${targetKbps} kbps MP3`,
          };
        }
      }
    }

    if (detected.isGenuineMp3 && strippedUint8.byteLength < originalBytes) {
      const strippedFile = new File(
        [strippedUint8.slice()],
        toAudioFileName(file.name, 'mp3'),
        { type: 'audio/mpeg' }
      );
      const ok = await verifyBrowserDecodesPlayableAudio(
        strippedFile,
        decodeAudio,
        durationSec,
        expectAudibleSignal
      );
      if (ok) {
        onProgress?.(1);
        const savedBytes = originalBytes - strippedFile.size;
        return {
          file: strippedFile,
          originalBytes,
          finalBytes: strippedFile.size,
          savedBytes,
          savedPercent: Math.round((savedBytes / originalBytes) * 100),
          wasCompressed: true,
          durationSec,
          summaryNote: 'Stripped ID3 bloat (audio already compact)',
        };
      }
    }

    onProgress?.(1);
    return {
      file: safeOriginalFile,
      originalBytes,
      finalBytes: safeOriginalFile.size,
      savedBytes: 0,
      savedPercent: 0,
      wasCompressed: false,
      durationSec,
      summaryNote: 'Kept original audio for guaranteed playback',
    };
  } catch {
    // Fallback if browser cannot decode an exotic codec: keep verified original
    onProgress?.(1);
    return {
      file: safeOriginalFile,
      originalBytes,
      finalBytes: safeOriginalFile.size,
      savedBytes: 0,
      savedPercent: 0,
      wasCompressed: false,
      durationSec: fallbackDurationSec,
      summaryNote: 'Uploaded original audio',
    };
  } finally {
    if (audioCtx && (audioCtx as AudioContext).state !== 'closed') {
      (audioCtx as AudioContext).close().catch(() => {});
    }
  }
}

/**
 * Compresses custom song & playlist cover images to compact WebP/JPEG (max 512x512)
 * so cover images take ~25 KB instead of multi-megabyte PNGs.
 */
export async function compressCoverImageFile(
  file: File,
  maxDimension = 512
): Promise<File> {
  if (typeof document === 'undefined' || file.size <= 32 * 1024) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const w = img.naturalWidth || maxDimension;
      const h = img.naturalHeight || maxDimension;
      const scale = Math.min(1, maxDimension / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const base = file.name.replace(/\.[^/.]+$/, '').trim() || 'cover';
          resolve(new File([blob], `${base}.webp`, { type: 'image/webp' }));
        },
        'image/webp',
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export interface LowerRatePresetOption {
  preset: CompressionPresetInfo;
  isLowerThanCurrent: boolean;
  estimatedTargetBytes: number | null;
  disabledReason?: string;
}

/**
 * Estimates a track's current effective bitrate in kbps from stored byte size and duration.
 */
export function estimateTrackEffectiveKbps(
  fileSizeBytes: number,
  durationSec: number
): number | null {
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) return null;
  if (!Number.isFinite(durationSec) || durationSec <= 0.5) return null;
  return Math.round((fileSizeBytes * 8) / durationSec / 1000);
}

/**
 * Evaluates which compression presets are strictly lower than a track's current
 * bitrate so the Edit Track menu only re-encodes downward when savings exist.
 */
export function evaluateLowerRatePresetsForTrack(
  fileSizeBytes: number,
  durationSec: number
): {
  currentKbps: number | null;
  alreadyAtMinimumRate: boolean;
  options: LowerRatePresetOption[];
} {
  const currentKbps = estimateTrackEffectiveKbps(fileSizeBytes, durationSec);

  const orderedIds: AudioCompressionPreset[] = [
    'high-128',
    'compact-96',
    'ultra-64',
    'strip-tags-only',
  ];

  const options: LowerRatePresetOption[] = orderedIds.map((id) => {
    const preset =
      AUDIO_COMPRESSION_PRESETS.find((p) => p.id === id) ||
      AUDIO_COMPRESSION_PRESETS[1];

    if (preset.kbps === null) {
      return {
        preset,
        isLowerThanCurrent: true,
        estimatedTargetBytes: null,
      };
    }

    // If duration is known, only enable lossy presets strictly below current effective kbps
    if (currentKbps !== null && currentKbps <= Math.round(preset.kbps * 1.06)) {
      return {
        preset,
        isLowerThanCurrent: false,
        estimatedTargetBytes: null,
        disabledReason: `Already ≤${preset.kbps} kbps (~${currentKbps} kbps)`,
      };
    }

    const estimatedTargetBytes =
      durationSec > 0.5
        ? Math.round((preset.kbps * 1000 * durationSec) / 8)
        : null;

    return {
      preset,
      isLowerThanCurrent: true,
      estimatedTargetBytes,
    };
  });

  const alreadyAtMinimumRate =
    currentKbps !== null && currentKbps <= Math.round(64 * 1.06);

  return {
    currentKbps,
    alreadyAtMinimumRate,
    options,
  };
}

/**
 * Downloads an existing track's audio stream and compresses it to a strictly lower
 * bitrate (or strips ID3 metadata bloat) if it isn't already at or below that rate.
 */
export async function recompressExistingTrackAudio(
  track: {
    audioUrl: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    duration: number;
  },
  targetPreset: AudioCompressionPreset,
  onProgress?: (fraction: number) => void
): Promise<AudioCompressionResult> {
  const presetInfo =
    AUDIO_COMPRESSION_PRESETS.find((p) => p.id === targetPreset) ||
    AUDIO_COMPRESSION_PRESETS[1];

  const knownKbps = estimateTrackEffectiveKbps(track.fileSize, track.duration);
  if (
    presetInfo.kbps !== null &&
    knownKbps !== null &&
    knownKbps <= Math.round(presetInfo.kbps * 1.06)
  ) {
    throw new Error(
      `This track is already ~${knownKbps} kbps (at or below ${presetInfo.kbps} kbps). Choose a lower rate or keep the current audio.`
    );
  }

  onProgress?.(0.05);
  const response = await fetch(track.audioUrl);
  if (!response.ok) {
    throw new Error(
      `Could not fetch track audio for compression (HTTP ${response.status}).`
    );
  }

  const blob = await response.blob();
  const sourceFile = new File(
    [blob],
    track.fileName || 'track.mp3',
    { type: blob.type || track.mimeType || 'audio/mpeg' }
  );

  const result = await compressAudioFileForUpload(
    sourceFile,
    targetPreset,
    track.duration || 0,
    (p) => onProgress?.(0.08 + p * 0.92)
  );

  return result;
}

