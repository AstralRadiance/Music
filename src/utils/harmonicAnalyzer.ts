import type { Track } from '../types';

const HARMONIC_TRIAL_ENABLED_KEY = 'astral_harmonic_trial_enabled_v1';
const HARMONIC_CACHE_KEY = 'astral_harmonic_trial_cache_v1';

export type TrackEnergyLevel = 'chill' | 'groove' | 'high';

export interface HarmonicTrackSignature {
  bpm: number;
  keyName: string; // e.g. "A Minor", "C Major"
  shortKey: string; // e.g. "Am", "C"
  camelot: string; // e.g. "8A", "8B"
  energy: TrackEnergyLevel;
}

const PITCH_NAMES = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

// Camelot Wheel mapping for Major (B) and Minor (A) pitch classes 0..11 (C..B)
const MAJOR_CAMELOT: Record<number, string> = {
  0: '8B', // C
  1: '3B', // Db / C#
  2: '10B', // D
  3: '5B', // Eb
  4: '12B', // E
  5: '7B', // F
  6: '2B', // F#
  7: '9B', // G
  8: '4B', // Ab
  9: '11B', // A
  10: '6B', // Bb
  11: '1B', // B
};

const MINOR_CAMELOT: Record<number, string> = {
  0: '5A', // Cm
  1: '12A', // C#m
  2: '7A', // Dm
  3: '2A', // Ebm
  4: '9A', // Em
  5: '4A', // Fm
  6: '11A', // F#m
  7: '6A', // Gm
  8: '1A', // Abm
  9: '8A', // Am
  10: '3A', // Bbm
  11: '10A', // Bm
};

// Krumhansl-Kessler pitch-class key profiles
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export function loadHarmonicTrialEnabled(): boolean {
  try {
    return localStorage.getItem(HARMONIC_TRIAL_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveHarmonicTrialEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HARMONIC_TRIAL_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function loadHarmonicCache(): Record<string, HarmonicTrackSignature> {
  try {
    const raw = localStorage.getItem(HARMONIC_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, HarmonicTrackSignature>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHarmonicSignature(
  trackId: string,
  sig: HarmonicTrackSignature
): Record<string, HarmonicTrackSignature> {
  const cache = loadHarmonicCache();
  cache[trackId] = sig;
  const keys = Object.keys(cache);
  if (keys.length > 400) {
    for (const k of keys.slice(0, keys.length - 400)) {
      delete cache[k];
    }
  }
  try {
    localStorage.setItem(HARMONIC_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore
  }
  return cache;
}

export function analyzePcmForBpmKeyEnergy(
  samples: Float32Array,
  sampleRate: number
): HarmonicTrackSignature {
  const totalLen = samples.length;
  // Take up to 16 seconds from near 25% into the track to avoid silent intros
  const sliceSamples = Math.min(totalLen, Math.floor(sampleRate * 16));
  const startOffset = Math.min(
    Math.max(0, Math.floor(totalLen * 0.22)),
    Math.max(0, totalLen - sliceSamples)
  );
  const view = samples.subarray(startOffset, startOffset + sliceSamples);

  // 1. RMS & high-frequency diff for Energy classification
  let sumSq = 0;
  let hfDiffSum = 0;
  const step = Math.max(1, Math.floor(sampleRate / 8000));
  let count = 0;
  for (let i = step; i < view.length; i += step) {
    const s = view[i];
    sumSq += s * s;
    hfDiffSum += Math.abs(s - view[i - step]);
    count++;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, count));
  const brightness = hfDiffSum / Math.max(1, count);

  // 2. Percussive Onset Envelope at ~100 Hz frame rate + Autocorrelation BPM (72..172 BPM)
  const envRate = 100;
  const hop = Math.max(1, Math.floor(sampleRate / envRate));
  const numFrames = Math.floor(view.length / hop);
  const onset = new Float32Array(numFrames);
  let prevEnergy = 0;
  for (let f = 0; f < numFrames; f++) {
    let e = 0;
    const base = f * hop;
    for (let j = 0; j < hop; j += 2) {
      const v = view[base + j];
      e += v * v;
    }
    e = Math.sqrt(e / Math.max(1, hop / 2));
    onset[f] = Math.max(0, e - prevEnergy);
    prevEnergy = e * 0.85 + prevEnergy * 0.15;
  }

  let bestBpm = 118;
  let bestScore = -1;
  if (numFrames >= envRate * 4) {
    for (let bpm = 74; bpm <= 170; bpm += 1) {
      const lag = (60 / bpm) * envRate;
      const intLag = Math.round(lag);
      if (intLag < 10 || intLag >= numFrames - 10) continue;
      let corr = 0;
      for (let i = 0; i < numFrames - intLag; i++) {
        corr += onset[i] * onset[i + intLag];
      }
      corr /= numFrames - intLag;
      // Gentle perceptual prior centered around 118 BPM to disambiguate half/double tempo
      const prior = 1 - 0.18 * Math.pow((bpm - 118) / 55, 2);
      const weighted = corr * prior;
      if (weighted > bestScore) {
        bestScore = weighted;
        bestBpm = bpm;
      }
    }
  }

  // 3. 12-Pitch-Class Goertzel Chroma across octaves C2..B4 -> Krumhansl-Kessler Key & Camelot
  const chroma = new Float64Array(12);
  const windowSize = Math.min(view.length, 4096);
  const numWindows = Math.min(8, Math.max(1, Math.floor(view.length / windowSize)));
  for (let w = 0; w < numWindows; w++) {
    const wOffset = Math.floor((w * (view.length - windowSize)) / Math.max(1, numWindows));
    for (let pc = 0; pc < 12; pc++) {
      for (let oct = 0; oct < 3; oct++) {
        const midi = 36 + oct * 12 + pc; // C2 (36) .. B4 (71)
        const freq = 440 * Math.pow(2, (midi - 69) / 12);
        const k = Math.round((windowSize * freq) / sampleRate);
        const omega = (2 * Math.PI * k) / windowSize;
        const coeff = 2 * Math.cos(omega);
        let s1 = 0;
        let s2 = 0;
        for (let n = 0; n < windowSize; n += 2) {
          const s0 = view[wOffset + n] + coeff * s1 - s2;
          s2 = s1;
          s1 = s0;
        }
        const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
        chroma[pc] += Math.sqrt(Math.max(0, power));
      }
    }
  }

  let bestPitch = 9; // default A
  let bestIsMinor = true;
  let bestKeyCorr = -Infinity;

  for (let root = 0; root < 12; root++) {
    let majScore = 0;
    let minScore = 0;
    for (let i = 0; i < 12; i++) {
      const c = chroma[(root + i) % 12];
      majScore += c * KK_MAJOR[i];
      minScore += c * KK_MINOR[i];
    }
    if (majScore > bestKeyCorr) {
      bestKeyCorr = majScore;
      bestPitch = root;
      bestIsMinor = false;
    }
    if (minScore > bestKeyCorr) {
      bestKeyCorr = minScore;
      bestPitch = root;
      bestIsMinor = true;
    }
  }

  const note = PITCH_NAMES[bestPitch];
  const keyName = `${note} ${bestIsMinor ? 'Minor' : 'Major'}`;
  const shortKey = bestIsMinor ? `${note}m` : note;
  const camelot = bestIsMinor
    ? MINOR_CAMELOT[bestPitch]
    : MAJOR_CAMELOT[bestPitch];

  const energyMetric = rms * 1.6 + brightness * 1.2 + (bestBpm - 90) / 220;
  const energy: TrackEnergyLevel =
    energyMetric >= 0.44 ? 'high' : energyMetric >= 0.24 ? 'groove' : 'chill';

  return {
    bpm: Math.round(bestBpm),
    keyName,
    shortKey,
    camelot,
    energy,
  };
}

let sharedDecodeCtx: AudioContext | null = null;
const inFlightTrackIds = new Set<string>();

export async function analyzeTrackHarmonicsClientSide(
  track: Track
): Promise<HarmonicTrackSignature | null> {
  const cached = loadHarmonicCache()[track.id];
  if (cached) return cached;
  if (inFlightTrackIds.has(track.id)) return null;
  if (typeof window === 'undefined') return null;

  inFlightTrackIds.add(track.id);
  try {
    const resp = await fetch(track.audioUrl, { mode: 'cors' });
    if (!resp.ok) return null;
    const buf = await resp.arrayBuffer();
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedDecodeCtx) {
      sharedDecodeCtx = new Ctx();
    }
    const decoded = await sharedDecodeCtx.decodeAudioData(buf.slice(0));
    const channel = decoded.getChannelData(0);
    const sig = analyzePcmForBpmKeyEnergy(channel, decoded.sampleRate);
    saveHarmonicSignature(track.id, sig);
    return sig;
  } catch {
    return null;
  } finally {
    inFlightTrackIds.delete(track.id);
  }
}

function parseCamelot(code: string): { num: number; mode: 'A' | 'B' } | null {
  const m = /^(\d{1,2})([AB])$/i.exec(code.trim());
  if (!m) return null;
  const num = Number(m[1]);
  if (num < 1 || num > 12) return null;
  return { num, mode: m[2].toUpperCase() as 'A' | 'B' };
}

export function computeHarmonicTransitionScore(
  fromSig: HarmonicTrackSignature,
  toSig: HarmonicTrackSignature
): number {
  const a = parseCamelot(fromSig.camelot);
  const b = parseCamelot(toSig.camelot);
  let keyScore = 0.25;
  if (a && b) {
    const rawDiff = Math.abs(a.num - b.num);
    const wheelDist = Math.min(rawDiff, 12 - rawDiff);
    if (a.num === b.num && a.mode === b.mode) {
      keyScore = 1.0; // Identical key
    } else if (a.num === b.num && a.mode !== b.mode) {
      keyScore = 0.92; // Relative Major <-> Minor (8A <-> 8B)
    } else if (wheelDist === 1 && a.mode === b.mode) {
      keyScore = 0.88; // Adjacent fifth on Camelot wheel (8A -> 7A / 9A)
    } else if (wheelDist === 1) {
      keyScore = 0.65;
    } else if (wheelDist === 2 && a.mode === b.mode) {
      keyScore = 0.55;
    }
  }

  // Tempo closeness (including half/double-time compatibility)
  const directDiff = Math.abs(fromSig.bpm - toSig.bpm);
  const doubleDiff = Math.min(
    Math.abs(fromSig.bpm * 2 - toSig.bpm),
    Math.abs(fromSig.bpm - toSig.bpm * 2)
  );
  const minBpmDiff = Math.min(directDiff, doubleDiff);
  const bpmScore = Math.max(0, 1 - minBpmDiff / 40);

  return keyScore * 0.65 + bpmScore * 0.35;
}

export function sortTracksByHarmonicFlow(
  tracks: Track[],
  cache: Record<string, HarmonicTrackSignature>,
  anchorTrack?: Track | null
): Track[] {
  if (tracks.length <= 1) return [...tracks];
  const remaining = [...tracks];
  const ordered: Track[] = [];

  let currentSig: HarmonicTrackSignature | null =
    (anchorTrack && cache[anchorTrack.id]) || null;

  if (!currentSig) {
    // Start with the chillest/lowest-BPM analyzed track for a natural warm-up arc
    remaining.sort((x, y) => {
      const sx = cache[x.id];
      const sy = cache[y.id];
      if (sx && sy) return sx.bpm - sy.bpm;
      if (sx) return -1;
      if (sy) return 1;
      return 0;
    });
    const first = remaining.shift()!;
    ordered.push(first);
    currentSig = cache[first.id] || null;
  }

  while (remaining.length > 0) {
    if (!currentSig) {
      const next = remaining.shift()!;
      ordered.push(next);
      currentSig = cache[next.id] || null;
      continue;
    }

    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < remaining.length; i++) {
      const candSig = cache[remaining[i].id];
      const score = candSig
        ? computeHarmonicTransitionScore(currentSig, candSig)
        : 0.1;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    ordered.push(chosen);
    currentSig = cache[chosen.id] || currentSig;
  }

  return ordered;
}
