import React from 'react';
import { RotateCcw, Sliders, Sparkles, Volume2, X } from 'lucide-react';

export type AudioFxPresetId =
  | 'studio-pure'
  | 'slowed-reverb'
  | 'nightcore'
  | 'nebula-bass'
  | 'cosmic-cathedral'
  | 'custom';

export interface AudioFxSettings {
  presetId: AudioFxPresetId;
  playbackRate: number; // 0.65 - 1.45
  preservePitch: boolean;
  reverbWet: number; // 0 - 0.75
  eqGains: [number, number, number, number, number]; // 60Hz, 250Hz, 1kHz, 4kHz, 12kHz (-10 to +10 dB)
}

export const EQ_BAND_LABELS = ['60Hz', '250Hz', '1kHz', '4kHz', '12kHz'] as const;
export const EQ_BAND_FREQS = [60, 250, 1000, 4000, 12000] as const;

export const DEFAULT_AUDIO_FX: AudioFxSettings = {
  presetId: 'studio-pure',
  playbackRate: 1,
  preservePitch: true,
  reverbWet: 0,
  eqGains: [0, 0, 0, 0, 0],
};

export const AUDIO_FX_PRESETS: Array<{
  id: Exclude<AudioFxPresetId, 'custom'>;
  label: string;
  tagline: string;
  badge: string;
  settings: Omit<AudioFxSettings, 'presetId'>;
}> = [
  {
    id: 'studio-pure',
    label: 'Studio Pure',
    tagline: 'Untouched reference audio',
    badge: '1.0x · Flat',
    settings: {
      playbackRate: 1,
      preservePitch: true,
      reverbWet: 0,
      eqGains: [0, 0, 0, 0, 0],
    },
  },
  {
    id: 'slowed-reverb',
    label: 'Slowed + Reverb',
    tagline: 'Dreamy late-night drift & lush shimmer',
    badge: '0.85x · Tape Pitch',
    settings: {
      playbackRate: 0.85,
      preservePitch: false,
      reverbWet: 0.38,
      eqGains: [2.5, 1, 0, -1, -1.5],
    },
  },
  {
    id: 'nightcore',
    label: 'Nightcore Starlight',
    tagline: 'High-energy speed & bright pitch lift',
    badge: '1.22x · Bright',
    settings: {
      playbackRate: 1.22,
      preservePitch: false,
      reverbWet: 0.1,
      eqGains: [2, 0, 1, 2, 3],
    },
  },
  {
    id: 'nebula-bass',
    label: 'Nebula Bass',
    tagline: 'Deep sub-bass punch & crisp highs',
    badge: '+7dB Sub',
    settings: {
      playbackRate: 1,
      preservePitch: true,
      reverbWet: 0.12,
      eqGains: [7, 4, -1, 1.5, 2.5],
    },
  },
  {
    id: 'cosmic-cathedral',
    label: 'Cosmic Cathedral',
    tagline: 'Expansive deep-space hall acoustics',
    badge: '52% Space',
    settings: {
      playbackRate: 0.96,
      preservePitch: true,
      reverbWet: 0.52,
      eqGains: [1.5, 1, 0, 2, 4],
    },
  },
];

const AUDIO_FX_STORAGE_KEY = 'astral_celestial_audio_fx_v1';

export function loadSavedAudioFx(): AudioFxSettings {
  try {
    const raw = localStorage.getItem(AUDIO_FX_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_FX;
    const parsed = JSON.parse(raw) as Partial<AudioFxSettings>;
    const eq = Array.isArray(parsed.eqGains) && parsed.eqGains.length === 5
      ? (parsed.eqGains.map((n) =>
          Math.max(-10, Math.min(10, Number(n) || 0))
        ) as [number, number, number, number, number])
      : ([0, 0, 0, 0, 0] as [number, number, number, number, number]);

    return {
      presetId: parsed.presetId || 'studio-pure',
      playbackRate: Math.max(0.65, Math.min(1.45, Number(parsed.playbackRate) || 1)),
      preservePitch:
        typeof parsed.preservePitch === 'boolean' ? parsed.preservePitch : true,
      reverbWet: Math.max(0, Math.min(0.75, Number(parsed.reverbWet) || 0)),
      eqGains: eq,
    };
  } catch {
    return DEFAULT_AUDIO_FX;
  }
}

export function saveAudioFx(fx: AudioFxSettings): void {
  try {
    localStorage.setItem(AUDIO_FX_STORAGE_KEY, JSON.stringify(fx));
  } catch {
    // ignore storage errors
  }
}

export function isAudioFxActive(fx: AudioFxSettings): boolean {
  return (
    Math.abs(fx.playbackRate - 1) > 0.005 ||
    fx.reverbWet > 0.01 ||
    fx.eqGains.some((g) => Math.abs(g) > 0.1)
  );
}

/**
 * Generates a lush stereo cosmic shimmer impulse response buffer for Web Audio ConvolverNode.
 */
export function createCosmicReverbImpulse(
  ctx: BaseAudioContext,
  durationSec = 2.6,
  decay = 2.8
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const impulse = ctx.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      // Warm damped stereo noise so highs don't hiss harshly
      const white = Math.random() * 2 - 1;
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env * 0.85;
    }
  }
  return impulse;
}

interface AudioFxPopoverProps {
  open: boolean;
  fx: AudioFxSettings;
  isGlobalStream: boolean;
  onChange: (next: AudioFxSettings) => void;
  onClose: () => void;
}

export const AudioFxPopover: React.FC<AudioFxPopoverProps> = ({
  open,
  fx,
  isGlobalStream,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  const applyPreset = (id: Exclude<AudioFxPresetId, 'custom'>) => {
    const found = AUDIO_FX_PRESETS.find((p) => p.id === id);
    if (!found) return;
    onChange({
      presetId: found.id,
      ...found.settings,
      eqGains: [...found.settings.eqGains] as [
        number,
        number,
        number,
        number,
        number,
      ],
    });
  };

  return (
    <div className="fixed inset-x-3 bottom-24 z-50 mx-auto max-h-[min(74dvh,540px)] max-w-md overflow-y-auto rounded-2xl border border-purple-400/35 bg-[#0d0826]/98 p-3.5 shadow-[0_0_50px_rgba(88,28,135,0.55)] backdrop-blur-2xl sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[400px] sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-purple-400/20 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-sky-400/35 bg-sky-500/15 text-sky-300">
            <Sliders className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="font-heading text-sm font-bold text-white">
              Celestial Audio FX Rack
            </h3>
            <p className="text-[10px] text-purple-300/75">
              Real-time Web Audio DSP · Speed, Space Reverb &amp; 5-Band EQ
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => applyPreset('studio-pure')}
            className="inline-flex items-center gap-1 rounded-lg border border-purple-400/25 bg-purple-500/10 px-2 py-1 text-[10px] font-semibold text-purple-200 hover:bg-purple-500/20"
            title="Reset all audio FX to Studio Pure"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-purple-300 hover:bg-purple-500/20 hover:text-white"
            aria-label="Close FX Rack"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Presets Grid */}
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        {AUDIO_FX_PRESETS.map((preset) => {
          const active = fx.presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={`flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition ${
                active
                  ? 'border-sky-400/65 bg-gradient-to-br from-sky-500/25 to-purple-600/25 text-white shadow-sm'
                  : 'border-purple-400/20 bg-[#150f38]/80 text-purple-200/85 hover:border-purple-300/40 hover:text-white'
              } ${preset.id === 'studio-pure' ? 'col-span-2 flex-row items-center justify-between' : ''}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-xs font-bold">
                  {active && <Sparkles className="h-3 w-3 shrink-0 text-sky-300" />}
                  <span className="truncate">{preset.label}</span>
                </div>
                <p className="line-clamp-1 text-[10px] text-purple-300/75">
                  {preset.tagline}
                </p>
              </div>
              <span className="mt-1 shrink-0 rounded-full border border-purple-300/25 bg-purple-950/60 px-2 py-0.5 text-[9px] font-bold text-sky-200">
                {preset.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Speed & Pitch + Reverb */}
      <div className="space-y-2.5 rounded-xl border border-purple-400/20 bg-[#130d33]/85 p-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-purple-100">
              Playback Speed {isGlobalStream && '(Locked to 1.0x on Live Stream)'}
            </span>
            <span className="font-bold tabular-nums text-sky-300">
              {isGlobalStream ? '1.00x' : `${fx.playbackRate.toFixed(2)}x`}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={0.65}
              max={1.45}
              step={0.01}
              disabled={isGlobalStream}
              value={isGlobalStream ? 1 : fx.playbackRate}
              onChange={(e) =>
                onChange({
                  ...fx,
                  presetId: 'custom',
                  playbackRate: Number(e.target.value),
                })
              }
              className="cosmic-slider flex-1 disabled:opacity-50"
            />
            <button
              type="button"
              disabled={isGlobalStream}
              onClick={() =>
                onChange({
                  ...fx,
                  presetId: 'custom',
                  preservePitch: !fx.preservePitch,
                })
              }
              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                !fx.preservePitch
                  ? 'border-fuchsia-400/55 bg-fuchsia-500/25 text-fuchsia-100'
                  : 'border-purple-400/25 bg-purple-950/60 text-purple-300'
              } disabled:opacity-40`}
              title="When Tape Pitch is active, slowing down lowers pitch (Slowed+Reverb) and speeding up raises pitch (Nightcore)"
            >
              {fx.preservePitch ? 'Lock Pitch' : 'Tape Pitch'}
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1 font-semibold text-purple-100">
              <Volume2 className="h-3 w-3 text-sky-300" />
              Cosmic Shimmer Reverb
            </span>
            <span className="font-bold tabular-nums text-sky-300">
              {Math.round(fx.reverbWet * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.75}
            step={0.01}
            value={fx.reverbWet}
            onChange={(e) =>
              onChange({
                ...fx,
                presetId: 'custom',
                reverbWet: Number(e.target.value),
              })
            }
            className="cosmic-slider w-full"
          />
        </div>
      </div>

      {/* 5-Band EQ */}
      <div className="mt-3 rounded-xl border border-purple-400/20 bg-[#130d33]/85 p-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-purple-100">5-Band Equalizer</span>
          <span className="text-[10px] text-purple-300/70">-10 dB to +10 dB</span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {EQ_BAND_LABELS.map((label, idx) => {
            const gain = fx.eqGains[idx];
            return (
              <div key={label} className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold tabular-nums text-sky-200">
                  {gain > 0 ? `+${gain.toFixed(0)}` : gain.toFixed(0)}
                </span>
                <input
                  type="range"
                  min={-10}
                  max={10}
                  step={0.5}
                  value={gain}
                  onChange={(e) => {
                    const nextEq = [...fx.eqGains] as [
                      number,
                      number,
                      number,
                      number,
                      number,
                    ];
                    nextEq[idx] = Number(e.target.value);
                    onChange({
                      ...fx,
                      presetId: 'custom',
                      eqGains: nextEq,
                    });
                  }}
                  aria-label={`${label} EQ gain`}
                  className="cosmic-slider w-full"
                />
                <span className="text-[9px] font-semibold text-purple-300/80">
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
