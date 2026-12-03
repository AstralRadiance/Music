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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="galaxy-glass flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-purple-300/35 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-purple-400/15 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-400/35 bg-purple-500/20 text-sky-300">
              <Palette className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-heading text-base font-bold text-white sm:text-lg">
                Sanctuary Themes &amp; Starfield Pulse
              </h2>
              <p className="text-[11px] text-purple-200/75 sm:text-xs">
                6 signature palettes · HSR, Wicked &amp; Scarlet/Violet · Saved locally (0 cloud bytes)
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

        <div className="space-y-3.5 overflow-y-auto p-4 sm:p-6">
          {/* Audio-Reactive Starfield Toggle */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-400/30 bg-[#0d0826]/85 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Waves className="h-4 w-4 shrink-0 text-sky-300" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">
                  Audio-Reactive Starfield Bass Pulse
                </p>
                <p className="truncate text-[11px] text-purple-300/75">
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

          {/* Compact 2-Column Theme Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {SANCTUARY_THEMES.map((theme) => {
              const selected = theme.id === activeThemeId;
              const badgeClass =
                theme.badge === 'WICKED'
                  ? 'border-pink-400/45 bg-emerald-500/20 text-pink-200'
                  : 'border-amber-300/45 bg-amber-400/15 text-amber-200';
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTheme(theme.id)}
                  className={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-sky-400/75 bg-sky-500/15 shadow-lg ring-1 ring-sky-300/30'
                      : 'border-purple-400/20 bg-[#0d0826]/80 hover:border-purple-300/45'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 shadow-inner"
                        style={{ background: theme.btnGradient }}
                      >
                        <Sparkles className="h-4 w-4 text-white" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-white sm:text-sm">
                            {theme.name}
                          </span>
                          {theme.badge && (
                            <span
                              className={`rounded-full border px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wide ${badgeClass}`}
                            >
                              {theme.badge}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {theme.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="h-3.5 w-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      {selected && (
                        <span className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="line-clamp-2 text-[11px] leading-snug text-purple-200/75">
                    {theme.tagline}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
