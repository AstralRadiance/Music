import React, { useEffect, useMemo, useState } from 'react';
import { Check, Hash, Sparkles, Tag, X } from 'lucide-react';
import { Track, User } from '../types';
import { canUserEditTrack } from '../utils/clientFavourites';
import { normalizeSubGenres } from '../utils/genreTaxonomy';
import { SubGenreTagInput } from './SubGenreTagInput';

export type BulkSubGenreMode = 'add' | 'remove' | 'replace';

interface BulkSubGenreModalProps {
  isOpen: boolean;
  selectedTracks: Track[];
  allTracks: Track[];
  currentUser: User | null;
  isDevMode: boolean;
  onClose: () => void;
  onApplyBulkSubGenres: (
    editableTracks: Track[],
    mode: BulkSubGenreMode,
    tags: string[]
  ) => Promise<void>;
}

export const BulkSubGenreModal: React.FC<BulkSubGenreModalProps> = ({
  isOpen,
  selectedTracks,
  allTracks,
  currentUser,
  isDevMode,
  onClose,
  onApplyBulkSubGenres,
}) => {
  const [mode, setMode] = useState<BulkSubGenreMode>('add');
  const [tags, setTags] = useState<string[]>([]);
  const [removeSet, setRemoveSet] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode('add');
      setTags([]);
      setRemoveSet(new Set());
      setError(null);
    }
  }, [isOpen]);

  const editableTracks = useMemo(
    () =>
      selectedTracks.filter((t) =>
        canUserEditTrack(t, currentUser, isDevMode).canEdit
      ),
    [selectedTracks, currentUser, isDevMode]
  );

  const dominantGenre = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of editableTracks) {
      const g = t.genre || 'Cosmic';
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    let best = 'Cosmic';
    let bestCount = 0;
    counts.forEach((cnt, g) => {
      if (cnt > bestCount) {
        best = g;
        bestCount = cnt;
      }
    });
    return best;
  }, [editableTracks]);

  const existingTagsOnSelection = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const t of editableTracks) {
      for (const sg of t.subGenres || []) {
        const lower = sg.toLowerCase();
        const prev = map.get(lower);
        map.set(lower, {
          label: prev ? prev.label : sg,
          count: (prev?.count || 0) + 1,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  }, [editableTracks]);

  if (!isOpen) return null;

  const skippedCount = selectedTracks.length - editableTracks.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editableTracks.length === 0) return;

    const payloadTags =
      mode === 'remove'
        ? Array.from(removeSet)
        : normalizeSubGenres(tags);

    if (mode === 'add' && payloadTags.length === 0) {
      setError('Choose or type at least one sub-genre tag to add.');
      return;
    }
    if (mode === 'remove' && payloadTags.length === 0) {
      setError('Select at least one existing sub-genre tag to remove.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onApplyBulkSubGenres(editableTracks, mode, payloadTags);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update sub-genre tags.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050311]/80 p-3 backdrop-blur-md sm:p-4"
      onClick={onClose}
    >
      <div
        className="galaxy-glass relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close bulk sub-genre modal"
          className="absolute right-4 top-4 rounded-full p-2 text-purple-200/70 transition hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-sky-500 shadow-lg shadow-purple-900/50">
            <Tag className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              Organise Sub-Genre Tags
            </h2>
            <p className="text-xs text-purple-200/75">
              Applying to {editableTracks.length}{' '}
              {editableTracks.length === 1 ? 'editable song' : 'editable songs'}
            </p>
          </div>
        </div>

        {skippedCount > 0 && (
          <div className="mb-3 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 text-xs text-amber-100">
            {skippedCount} selected {skippedCount === 1 ? 'track belongs' : 'tracks belong'} to other uploaders without shared edit access and will be skipped.
          </div>
        )}

        {editableTracks.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/20 bg-[#0c0824]/80 p-6 text-center text-xs text-purple-200/80">
            You don&apos;t have edit permission on any of the currently selected tracks. Select your own uploads, shared tracks, or unlock Developer Mode to organise tags in bulk.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Mode Switcher */}
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-purple-400/25 bg-[#0b0722] p-1">
              {(
                [
                  { id: 'add', label: 'Add Tags' },
                  { id: 'remove', label: 'Remove Tags' },
                  { id: 'replace', label: 'Replace All' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode(opt.id);
                    setError(null);
                  }}
                  className={`rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                    mode === opt.id
                      ? 'bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow'
                      : 'text-purple-200/75 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {mode === 'remove' ? (
              <div className="space-y-2.5 rounded-2xl border border-purple-400/20 bg-[#0b0722]/85 p-4">
                <p className="text-xs font-semibold text-purple-100">
                  Select sub-genre tags to remove from the {editableTracks.length} songs:
                </p>
                {existingTagsOnSelection.length === 0 ? (
                  <p className="py-3 text-center text-xs text-purple-300/70">
                    None of the selected songs currently have sub-genre tags.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {existingTagsOnSelection.map(({ label, count }) => {
                      const checked = removeSet.has(label.toLowerCase());
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            setRemoveSet((prev) => {
                              const next = new Set(prev);
                              const key = label.toLowerCase();
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                            checked
                              ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                              : 'border-purple-400/25 bg-[#0c0824] text-purple-200/80 hover:border-rose-300/45'
                          }`}
                        >
                          {checked ? (
                            <Check className="h-3 w-3 text-rose-300" />
                          ) : (
                            <Hash className="h-3 w-3 text-purple-300/70" />
                          )}
                          <span>{label}</span>
                          <span className="text-[10px] opacity-70">({count})</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <SubGenreTagInput
                genre={dominantGenre}
                value={tags}
                onChange={setTags}
                allTracks={allTracks}
                disabled={busy}
                label={
                  mode === 'add'
                    ? 'Sub-Genre Tags to Add'
                    : 'New Sub-Genre Tags (Replaces Existing)'
                }
                helperText={
                  mode === 'add'
                    ? 'Existing sub-genre tags on each song are preserved and merged with these.'
                    : 'Leave empty and apply to clear all sub-genre tags on the selected songs.'
                }
              />
            )}

            {error && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl border border-purple-400/25 px-4 py-2.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/15"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Updating Tags...'
                    : `Apply to ${editableTracks.length} ${
                        editableTracks.length === 1 ? 'Song' : 'Songs'
                      }`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
