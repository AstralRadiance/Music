import React from 'react';
import { Check, Palette, Sparkles, Waves, X } from 'lucide-react';
import {
  SANCTUARY_THEMES,
  SanctuaryThemeId,
} from '../utils/sanctuaryTheme';

interface SanctuaryThemeModalProps {
  open: boolean;
  activeThemeId: SanctuaryThemeId;
  starfieldReactive: boolean;
  onSelectTheme: (id: SanctuaryThemeId) => void;
  onToggleStarfieldReactive: (enabled: boolean) => void;
  onClose: () => void;
}

export const SanctuaryThemeModal: React.FC<SanctuaryThemeModalProps> = ({
  open,
  activeThemeId,
  starfieldReactive,
  onSelectTheme,
  onToggleStarfieldReactive,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5">
      <div className="galaxy-glass w-full max-w-lg rounded-3xl border border-purple-300/35 p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/20 text-sky-300">
              <Palette className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-white">
                Sanctuary Theme &amp; Starfield Pulse
              </h2>
              <p className="text-xs text-purple-200/75">
                Saved locally in your browser · 0 cloud storage used
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-purple-300 hover:bg-purple-500/20 hover:text-white"
            aria-label="Close Theme Picker"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Audio-Reactive Starfield Toggle */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-sky-400/30 bg-[#0d0826]/85 p-3.5">
          <div className="flex items-center gap-2.5">
            <Waves className="h-4 w-4 shrink-0 text-sky-300" />
            <div>
              <p className="text-xs font-bold text-white">
                Audio-Reactive Starfield Bass Pulse
              </p>
              <p className="text-[11px] text-purple-300/75">
                Nebula clouds &amp; starlight gently breathe to live music bass
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleStarfieldReactive(!starfieldReactive)}
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              starfieldReactive
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                : 'border-purple-400/25 bg-purple-500/10 text-purple-300'
            }`}
          >
            {starfieldReactive ? 'Active' : 'Paused'}
          </button>
        </div>

        {/* Theme Grid */}
        <div className="mt-4 space-y-2.5">
          {SANCTUARY_THEMES.map((theme) => {
            const selected = theme.id === activeThemeId;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onSelectTheme(theme.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                  selected
                    ? 'border-sky-400/70 bg-sky-500/15 shadow-lg'
                    : 'border-purple-400/20 bg-[#0d0826]/80 hover:border-purple-300/45'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/20 shadow-inner"
                    style={{ background: theme.btnGradient }}
                  >
                    <Sparkles className="h-4 w-4 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white sm:text-sm">
                      {theme.name}
                    </p>
                    <p className="text-[11px] text-purple-200/75">
                      {theme.tagline}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {theme.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-4 w-4 rounded-full border border-white/25"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  {selected && (
                    <span className="ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
