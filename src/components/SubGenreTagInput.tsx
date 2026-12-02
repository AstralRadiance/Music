import React, { useMemo, useState } from 'react';
import { Check, Hash, Plus, X } from 'lucide-react';
import { Track } from '../types';
import {
  getSuggestedSubGenres,
  MAX_SUBGENRES_PER_TRACK,
  normalizeSubGenres,
} from '../utils/genreTaxonomy';

interface SubGenreTagInputProps {
  genre: string;
  value: string[];
  onChange: (next: string[]) => void;
  allTracks?: Track[];
  disabled?: boolean;
  label?: string;
  helperText?: string;
  maxTags?: number;
}

export const SubGenreTagInput: React.FC<SubGenreTagInputProps> = ({
  genre,
  value,
  onChange,
  allTracks = [],
  disabled = false,
  label = 'Sub-Genre Tags (Optional)',
  helperText = 'Add sub-genre tags (e.g. #Battle Theme, #Chillhop, #Outrun) for easy filtering & organisation.',
  maxTags = MAX_SUBGENRES_PER_TRACK,
}) => {
  const [draft, setDraft] = useState('');

  const { genreSpecificCatalogTags, globalCatalogTags } = useMemo(() => {
    const genreCounts = new Map<string, { label: string; count: number }>();
    const allCounts = new Map<string, { label: string; count: number }>();
    const targetGenreLower = (genre || '').trim().toLowerCase();

    for (const t of allTracks) {
      const isSameGenre =
        targetGenreLower.length > 0 &&
        (t.genre || '').trim().toLowerCase() === targetGenreLower;
      for (const rawTag of t.subGenres || []) {
        const key = rawTag.toLowerCase();
        const prevAll = allCounts.get(key);
        allCounts.set(key, {
          label: prevAll ? prevAll.label : rawTag,
          count: (prevAll?.count || 0) + 1,
        });
        if (isSameGenre) {
          const prevGenre = genreCounts.get(key);
          genreCounts.set(key, {
            label: prevGenre ? prevGenre.label : rawTag,
            count: (prevGenre?.count || 0) + 1,
          });
        }
      }
    }

    const sortByFreq = (m: Map<string, { label: string; count: number }>) =>
      Array.from(m.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        .map((x) => x.label);

    return {
      genreSpecificCatalogTags: sortByFreq(genreCounts),
      globalCatalogTags: sortByFreq(allCounts),
    };
  }, [allTracks, genre]);

  const suggestions = useMemo(
    () =>
      getSuggestedSubGenres(genre, genreSpecificCatalogTags, globalCatalogTags),
    [genre, genreSpecificCatalogTags, globalCatalogTags]
  );

  const selectedLowerSet = useMemo(
    () => new Set(value.map((t) => t.toLowerCase())),
    [value]
  );

  const commitDraft = (rawText: string) => {
    const incoming = normalizeSubGenres(rawText, maxTags);
    if (incoming.length === 0) {
      setDraft('');
      return;
    }
    const next = normalizeSubGenres([...value, ...incoming], maxTags);
    onChange(next);
    setDraft('');
  };

  const toggleTag = (tag: string) => {
    if (disabled) return;
    const lower = tag.toLowerCase();
    if (selectedLowerSet.has(lower)) {
      onChange(value.filter((t) => t.toLowerCase() !== lower));
    } else if (value.length < maxTags) {
      onChange(normalizeSubGenres([...value, tag], maxTags));
    }
  };

  const removeTag = (tag: string) => {
    if (disabled) return;
    onChange(value.filter((t) => t.toLowerCase() !== tag.toLowerCase()));
  };

  return (
    <div className="space-y-2 rounded-2xl border border-purple-400/20 bg-[#0b0722]/80 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
          <Hash className="h-3.5 w-3.5 text-sky-300" />
          <span>{label}</span>
        </label>
        <div className="flex items-center gap-2 text-[11px]">
          {value.length > 1 && !disabled && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="font-medium text-purple-300/70 hover:text-rose-200"
            >
              Clear all
            </button>
          )}
          <span className="tabular-nums text-purple-300/65">
            {value.length}/{maxTags} tags
          </span>
        </div>
      </div>

      {helperText && (
        <p className="text-[11px] leading-relaxed text-purple-200/70">
          {helperText}
        </p>
      )}

      {/* Active Sub-Genre Tag Pills */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-100 shadow-sm"
            >
              <span className="text-sky-300">#</span>
              <span>{tag}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  aria-label={`Remove sub-genre ${tag}`}
                  className="ml-0.5 rounded-full p-0.5 text-sky-200/80 hover:bg-sky-400/25 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Custom Sub-Genre Tag Input */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          disabled={disabled || value.length >= maxTags}
          value={draft}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (nextVal.includes(',')) {
              commitDraft(nextVal);
            } else {
              setDraft(nextVal);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft(draft);
            }
          }}
          onBlur={() => {
            if (draft.trim()) commitDraft(draft);
          }}
          placeholder={
            value.length >= maxTags
              ? `Maximum ${maxTags} sub-genre tags reached`
              : 'Type custom sub-genre (press Enter or comma)...'
          }
          className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none disabled:opacity-50 sm:text-xs"
        />
        <button
          type="button"
          disabled={disabled || !draft.trim() || value.length >= maxTags}
          onClick={() => commitDraft(draft)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </div>

      {/* Quick One-Tap Suggestions */}
      {suggestions.length > 0 && (
        <div className="space-y-1 pt-0.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-purple-300/65">
            Quick Sub-Genre Suggestions {genre.trim() ? `for ${genre.trim()}` : ''}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((sug) => {
              const active = selectedLowerSet.has(sug.toLowerCase());
              const atLimit = !active && value.length >= maxTags;
              return (
                <button
                  key={sug}
                  type="button"
                  disabled={disabled || atLimit}
                  onClick={() => toggleTag(sug)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition disabled:opacity-35 ${
                    active
                      ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                      : 'border-purple-400/20 bg-[#0c0824]/75 text-purple-200/75 hover:border-purple-300/45 hover:text-white'
                  }`}
                >
                  {active ? (
                    <Check className="h-2.5 w-2.5 text-sky-300" />
                  ) : (
                    <span className="text-purple-300/60">#</span>
                  )}
                  <span>{sug}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
