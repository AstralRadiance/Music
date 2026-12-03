import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Music2, Search, X } from 'lucide-react';
import type { Track } from '../types';

interface CompactTrackPickerProps {
  tracks: Track[];
  value: string;
  onChange: (trackId: string) => void;
  placeholder?: string;
  emptyOptionLabel?: string;
  ariaLabel?: string;
  className?: string;
}

export const CompactTrackPicker: React.FC<CompactTrackPickerProps> = ({
  tracks,
  value,
  onChange,
  placeholder = 'Choose a track (optional)...',
  emptyOptionLabel = 'None selected',
  ariaLabel = 'Select a music track',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedTrack = useMemo(
    () => tracks.find((t) => t.id === value) || null,
    [tracks, value]
  );

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tracks.slice(0, 12);
    return tracks
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.uploaderUsername.toLowerCase().includes(q.replace(/^@/, ''))
      )
      .slice(0, 12);
  }, [tracks, query]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={ariaLabel}
          aria-expanded={open}
          onClick={() => {
            setOpen((prev) => {
              if (!prev) setQuery('');
              return !prev;
            });
          }}
          className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-left text-xs text-purple-100 transition hover:border-sky-400/50 focus:border-sky-400 focus:outline-none"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Music2 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            {selectedTrack ? (
              <span className="truncate font-semibold text-white">
                {selectedTrack.title}{' '}
                <span className="font-normal text-purple-300/80">
                  — {selectedTrack.artist}
                </span>
              </span>
            ) : (
              <span className="truncate text-purple-300/65">{placeholder}</span>
            )}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-sky-300 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {selectedTrack && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Clear selected track"
            aria-label="Clear selected track"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-purple-400/25 bg-[#0c0824] text-purple-300 hover:border-rose-400/45 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="galaxy-glass absolute left-0 right-0 top-full z-40 mt-1.5 rounded-2xl border border-sky-400/40 bg-[#0d0828]/98 p-2 shadow-2xl backdrop-blur-2xl">
          <div className="relative mb-1.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/65" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${tracks.length} tracks...`}
              className="w-full rounded-xl border border-purple-400/25 bg-[#08051b] py-1.5 pl-8 pr-7 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-purple-300/70 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="max-h-40 space-y-0.5 overflow-y-auto pr-0.5">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${
                !value
                  ? 'bg-purple-500/25 font-semibold text-sky-200'
                  : 'text-purple-300/80 hover:bg-purple-500/15 hover:text-white'
              }`}
            >
              <span>{emptyOptionLabel}</span>
              {!value && <Check className="h-3 w-3 shrink-0 text-sky-300" />}
            </button>

            {filteredTracks.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-purple-300/65">
                No matching tracks.
              </p>
            ) : (
              filteredTracks.map((t) => {
                const active = t.id === value;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onChange(t.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      active
                        ? 'bg-sky-500/25 font-semibold text-white'
                        : 'text-purple-100 hover:bg-purple-500/15'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{t.title}</p>
                      <p className="truncate text-[10px] text-purple-300/75">
                        {t.artist} · @{t.uploaderUsername}
                      </p>
                    </div>
                    {active && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {!query && tracks.length > 12 && (
            <p className="mt-1 border-t border-purple-400/15 pt-1 text-center text-[10px] text-purple-300/65">
              Showing 12 of {tracks.length} — type above to search all songs
            </p>
          )}
        </div>
      )}
    </div>
  );
};
