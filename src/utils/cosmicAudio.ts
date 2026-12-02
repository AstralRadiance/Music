// Procedural cosmic audio synthesizer for starter galaxy tracks + metadata helpers

export interface SeedTrackSpec {
  id: string;
  title: string;
  artist: string;
  genre: string;
  subGenres: string[];
  description: string;
  uploaderId: string;
  uploaderUsername: string;
  likes: number;
  dislikes: number;
  durationSec: number;
  chords: number[][];
  arpNotes: number[];
  tempo: number;
  createdAt: string;
}

export const STARTER_COSMIC_SPECS: SeedTrackSpec[] = [
  {
    id: 'seed-track-andromeda',
    title: 'Starlight Lullaby in Andromeda',
    artist: 'Celeste Moon',
    genre: 'Celestial Ambient',
    subGenres: ['Space Ambient', 'Ethereal Pads', 'Stargazing'],
    description:
      'Dreamy violet nebula pads woven with crystalline starlight chimes drifting across the Andromeda spiral.',
    uploaderId: 'seed-user-celeste',
    uploaderUsername: 'celeste_moon',
    likes: 18,
    dislikes: 1,
    durationSec: 16,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0],  // G6
    ],
    arpNotes: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25],
    tempo: 92,
    createdAt: '2026-11-28T19:30:00.000Z',
  },
  {
    id: 'seed-track-neptune',
    title: 'Midnight Orbit Over Neptune',
    artist: 'Orion Synth',
    genre: 'Cosmic Synthwave',
    subGenres: ['Spacewave', 'Outrun', 'Arpeggio'],
    description:
      'Deep sapphire synth basslines and shimmering orbital arpeggios inspired by ice rings glittering at midnight.',
    uploaderId: 'seed-user-orion',
    uploaderUsername: 'orion_synth',
    likes: 24,
    dislikes: 2,
    durationSec: 16,
    chords: [
      [220.0, 261.63, 329.63],  // Am
      [174.61, 220.0, 261.63],  // F
      [261.63, 329.63, 392.0],  // C
      [196.0, 246.94, 293.66],  // G
    ],
    arpNotes: [440.0, 523.25, 659.25, 880.0, 659.25, 523.25, 587.33, 659.25],
    tempo: 112,
    createdAt: '2026-11-29T14:15:00.000Z',
  },
  {
    id: 'seed-track-violet-nebula',
    title: 'Whispers of the Violet Nebula',
    artist: 'Nova Dreamer',
    genre: 'Lo-Fi Nebula',
    subGenres: ['Chillhop', 'Study Beats', 'Electric Keys'],
    description:
      'Warm floating electric keys and gentle cosmic dust harmonics for late-night stargazing sessions.',
    uploaderId: 'seed-user-nova',
    uploaderUsername: 'nova_dreamer',
    likes: 15,
    dislikes: 0,
    durationSec: 16,
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 329.63, 392.0],  // G13
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 415.3],  // Am(add9)
    ],
    arpNotes: [587.33, 698.46, 880.0, 1046.5, 880.0, 698.46],
    tempo: 84,
    createdAt: '2026-11-30T09:45:00.000Z',
  },
];

// Synthesizes a rich, warm 16-bit stereo WAV Blob for a SeedTrackSpec
export function createCosmicWavBlob(spec: SeedTrackSpec): Blob {
  const sampleRate = 22050;
  const numChannels = 2;
  const totalSamples = sampleRate * spec.durationSec;
  const dataSize = totalSamples * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const chordDuration = spec.durationSec / spec.chords.length;
  const stepSec = 60 / spec.tempo / 2;
  const twoPi = Math.PI * 2;

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(spec.chords.length - 1, Math.floor(t / chordDuration));
    const chord = spec.chords[chordIdx];
    const localChordT = t - chordIdx * chordDuration;

    // Smooth chord envelope
    const chordEnv =
      Math.min(1, localChordT / 0.35) *
      Math.min(1, (chordDuration - localChordT) / 0.35);

    // Global fade-in / fade-out
    const masterEnv =
      Math.min(1, t / 0.6) * Math.min(1, (spec.durationSec - t) / 1.2);

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const freq = chord[n];
      const detuneL = freq * (1 - 0.0022 * (n % 2 === 0 ? 1 : -1));
      const detuneR = freq * (1 + 0.0022 * (n % 2 === 0 ? 1 : -1));
      padL += Math.sin(twoPi * detuneL * t) * 0.12;
      padR += Math.sin(twoPi * detuneR * t + 0.3) * 0.12;
    }

    // Sub-bass root note
    const bassFreq = chord[0] * 0.5;
    const bass = Math.sin(twoPi * bassFreq * t) * 0.16;

    // Twinkling starlight arpeggio chime
    const arpStep = Math.floor(t / stepSec);
    const arpLocalT = t - arpStep * stepSec;
    const arpFreq = spec.arpNotes[arpStep % spec.arpNotes.length];
    const arpEnv = Math.exp(-arpLocalT * 7.5);
    const pan = 0.5 + 0.35 * Math.sin(arpStep * 1.3);
    const chime =
      (Math.sin(twoPi * arpFreq * t) + 0.35 * Math.sin(twoPi * arpFreq * 2 * t)) *
      arpEnv *
      0.16;

    const left = Math.max(-0.98, Math.min(0.98, (padL * chordEnv + bass * chordEnv + chime * pan) * masterEnv));
    const right = Math.max(-0.98, Math.min(0.98, (padR * chordEnv + bass * chordEnv + chime * (1 - pan)) * masterEnv));

    view.setInt16(offset, (left * 32767) | 0, true);
    view.setInt16(offset + 2, (right * 32767) | 0, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function extractAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;

    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
    };

    const timer = window.setTimeout(() => finish(0), 6000);

    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(0);
    };
    audio.src = url;
  });
}

export function parseFilenameMetadata(filename: string): { title: string; artist: string } {
  const withoutExt = filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/^\d{1,3}[\s.)_-]+/, '')
    .trim();
  const dashSplit = withoutExt.split(/\s+-\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim(),
      title: dashSplit.slice(1).join(' - ').trim(),
    };
  }
  return {
    artist: '',
    title: withoutExt || 'Untitled Cosmic Track',
  };
}
