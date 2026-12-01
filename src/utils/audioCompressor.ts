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
    sampleRate: 32000,
    approxMbPerMin: '~0.48 MB/min',
    songsPerGbEstimate: '~650+ songs / GB',
    description: 'Smallest file sizes — maximizes how many tracks fit on free cloud storage.',
  },
  {
    id: 'compact-96',
    label: 'Balanced · 96 kbps MP3 (Recommended)',
    kbps: 96,
    sampleRate: 44100,
    approxMbPerMin: '~0.72 MB/min',
    songsPerGbEstimate: '~450+ songs / GB',
    description: ' shrinks 320 kbps MP3s & WAVs by 65–92% with clean stereo sound.',
  },
  {
    id: 'high-128',
    label: 'Crisp Stereo · 128 kbps MP3',
    kbps: 128,
    sampleRate: 44100,
    approxMbPerMin: '~0.96 MB/min',
    songsPerGbEstimate: '~340+ songs / GB',
    description: 'Higher-bitrate stereo MP3 while still shrinking 256/320 kbps & WAV uploads.',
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
}

/**
 * Strips bulky ID3v2 headers (often 2–8 MB of uncompressed embedded album art)
 * and trailing 128-byte ID3v1 tags from MP3 files while preserving all MPEG audio frames.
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

  // Verify the stripped slice still contains MPEG frame sync bytes near start
  const probeLimit = Math.min(end, start + 4096);
  let foundSync = false;
  for (let i = start; i < probeLimit - 1; i++) {
    if (bytes[i] === 0xff && (bytes[i + 1] & 0xe0) === 0xe0) {
      foundSync = true;
      break;
    }
  }

  return foundSync ? bytes.subarray(start, end) : bytes;
}

function floatToInt16Chunk(
  channelData: Float32Array,
  offset: number,
  length: number
): Int16Array {
  const out = new Int16Array(length);
  for (let i = 0; i < length; i++) {
    const s = Math.max(-1, Math.min(1, channelData[offset + i]));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

function pickSupportedSampleRate(inputRate: number, preferredMaxRate: number): number {
  const validRates = [44100, 32000, 24000, 22050, 16000];
  const capped = Math.min(inputRate, preferredMaxRate);
  for (const r of validRates) {
    if (capped >= r) return r;
  }
  return 22050;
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

function toMp3FileName(originalName: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').trim() || 'track';
  return `${base}.mp3`;
}

/**
 * Automatically reduces audio file size in the browser before uploading to Supabase/Server:
 * 1. Strips embedded ID3v2 cover-art bloat from MP3s.
 * 2. Re-encodes high-bitrate MP3s, WAVs, FLACs, M4As, OGGs into compact stereo MP3s.
 * 3. Guarantees the output file is never larger than the original file.
 */
export async function compressAudioFileForUpload(
  file: File,
  preset: AudioCompressionPreset,
  fallbackDurationSec = 0,
  onProgress?: (fraction: number) => void
): Promise<AudioCompressionResult> {
  const originalBytes = file.size;
  const isMp3Input =
    file.type === 'audio/mpeg' ||
    file.type === 'audio/mp3' ||
    /\.mp3$/i.test(file.name);

  const rawBuffer = await file.arrayBuffer();
  const rawUint8 = new Uint8Array(rawBuffer);

  // Step 1: Strip bloated ID3 metadata tags if MP3
  const strippedUint8 = isMp3Input ? stripMp3MetadataBloat(rawUint8) : rawUint8;
  const presetInfo =
    AUDIO_COMPRESSION_PRESETS.find((p) => p.id === preset) ||
    AUDIO_COMPRESSION_PRESETS[1];

  if (presetInfo.kbps === null) {
    // Strip tags only mode
    if (strippedUint8.byteLength < originalBytes) {
      const strippedFile = new File(
        [strippedUint8.slice()],
        toMp3FileName(file.name),
        { type: 'audio/mpeg' }
      );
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
    onProgress?.(1);
    return {
      file,
      originalBytes,
      finalBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      wasCompressed: false,
      durationSec: fallbackDurationSec,
      summaryNote: 'Kept compact original audio',
    };
  }

  // Step 2: Decode audio via Web Audio API and encode to target MP3 kbps
  const targetKbps = presetInfo.kbps;
  let audioCtx: AudioContext | null = null;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    audioCtx = new Ctx();
    const decoded = await audioCtx.decodeAudioData(rawBuffer.slice(0));
    const durationSec = decoded.duration || fallbackDurationSec || 0;

    // Smart short-circuit: if already an MP3 at or below target bitrate, keep stripped MP3!
    if (isMp3Input && durationSec > 0) {
      const currentEffectiveKbps = (strippedUint8.byteLength * 8) / durationSec / 1000;
      if (currentEffectiveKbps <= targetKbps * 1.06) {
        onProgress?.(1);
        if (strippedUint8.byteLength < originalBytes) {
          const strippedFile = new File(
            [strippedUint8.slice()],
            toMp3FileName(file.name),
            { type: 'audio/mpeg' }
          );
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
        return {
          file,
          originalBytes,
          finalBytes: originalBytes,
          savedBytes: 0,
          savedPercent: 0,
          wasCompressed: false,
          durationSec,
          summaryNote: `Already compact (${Math.round(currentEffectiveKbps)} kbps MP3)`,
        };
      }
    }

    const targetRate = pickSupportedSampleRate(
      decoded.sampleRate,
      presetInfo.sampleRate
    );
    const prepared = await resampleIfNeeded(decoded, targetRate);
    const channels = Math.min(2, Math.max(1, prepared.numberOfChannels));
    const leftData = prepared.getChannelData(0);
    const rightData = channels > 1 ? prepared.getChannelData(1) : null;

    const encoder = new Mp3Encoder(channels, targetRate, targetKbps);
    const mp3Parts: Uint8Array[] = [];
    let totalEncodedBytes = 0;

    const chunkSamples = 1152 * 32; // ~0.83s per chunk at 44.1kHz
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

      onProgress?.(Math.min(0.98, (offset + len) / totalSamples));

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

    onProgress?.(1);

    // Step 3: Strict Never-Larger Guard (compare against stripped original if MP3, else original)
    const baselineBytes = isMp3Input ? strippedUint8.byteLength : originalBytes;
    if (totalEncodedBytes > 0 && totalEncodedBytes < baselineBytes * 0.98) {
      const merged = new Uint8Array(totalEncodedBytes);
      let cursor = 0;
      for (const part of mp3Parts) {
        merged.set(part, cursor);
        cursor += part.byteLength;
      }
      const compressedFile = new File([merged], toMp3FileName(file.name), {
        type: 'audio/mpeg',
      });
      const savedBytes = originalBytes - compressedFile.size;
      return {
        file: compressedFile,
        originalBytes,
        finalBytes: compressedFile.size,
        savedBytes,
        savedPercent: Math.max(1, Math.round((savedBytes / originalBytes) * 100)),
        wasCompressed: true,
        durationSec,
        summaryNote: `Compressed to ${targetKbps} kbps MP3`,
      };
    }

    if (isMp3Input && strippedUint8.byteLength < originalBytes) {
      const strippedFile = new File(
        [strippedUint8.slice()],
        toMp3FileName(file.name),
        { type: 'audio/mpeg' }
      );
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

    return {
      file,
      originalBytes,
      finalBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      wasCompressed: false,
      durationSec,
      summaryNote: 'Already optimal size',
    };
  } catch {
    // Fallback if browser cannot decode an exotic codec: still return stripped MP3 or original
    onProgress?.(1);
    if (isMp3Input && strippedUint8.byteLength < originalBytes) {
      const strippedFile = new File(
        [strippedUint8.slice()],
        toMp3FileName(file.name),
        { type: 'audio/mpeg' }
      );
      const savedBytes = originalBytes - strippedFile.size;
      return {
        file: strippedFile,
        originalBytes,
        finalBytes: strippedFile.size,
        savedBytes,
        savedPercent: Math.round((savedBytes / originalBytes) * 100),
        wasCompressed: true,
        durationSec: fallbackDurationSec,
        summaryNote: 'Stripped ID3 metadata bloat',
      };
    }
    return {
      file,
      originalBytes,
      finalBytes: originalBytes,
      savedBytes: 0,
      savedPercent: 0,
      wasCompressed: false,
      durationSec: fallbackDurationSec,
      summaryNote: 'Uploaded original audio',
    };
  } finally {
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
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
