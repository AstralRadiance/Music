import React, { useMemo, useState } from 'react';
import { Check, Globe, ListPlus, Lock, Plus, Sparkles, Tag, X } from 'lucide-react';
import { CreatePlaylistInput, Playlist, Track } from '../types';
import { generateGalaxyCoverSvg } from '../utils/galaxyArt';

interface BulkPlaylistModalProps {
  isOpen: boolean;
  selectedTracks: Track[];
  editablePlaylists: Playlist[];
  onClose: () => void;
  onAddTracksToPlaylists: (
    playlistIds: string[],
    trackIds: string[],
    semiPlaylistId?: string | null
  ) => Promise<void>;
  onCreatePlaylistWithTracks: (input: CreatePlaylistInput) => Promise<void>;
}

export const BulkPlaylistModal: React.FC<BulkPlaylistModalProps> = ({
  isOpen,
  selectedTracks,
  editablePlaylists,
  onClose,
  onAddTracksToPlaylists,
  onCreatePlaylistWithTracks,
}) => {
  const [checkedPlaylistIds, setCheckedPlaylistIds] = useState<Set<string>>(new Set());
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [targetSemiId, setTargetSemiId] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const genresInSelection = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of selectedTracks) {
      const g = t.genre || 'Cosmic';
      map.set(g, (map.get(g) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [selectedTracks]);

  const effectiveTracks = useMemo(() => {
    if (genreFilter === 'All') return selectedTracks;
    return selectedTracks.filter((t) => (t.genre || 'Cosmic') === genreFilter);
  }, [selectedTracks, genreFilter]);

  if (!isOpen || selectedTracks.length === 0) return null;

  const trackIds = effectiveTracks.map((t) => t.id);

  const singleCheckedPlaylist =
    checkedPlaylistIds.size === 1
      ? editablePlaylists.find((p) => checkedPlaylistIds.has(p.id)) || null
      : null;

  const togglePlaylist = (id: string) => {
    setTargetSemiId('');
    setCheckedPlaylistIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddExisting = async () => {
    if (checkedPlaylistIds.size === 0 || trackIds.length === 0) return;
    setSubmitting(true);
    try {
      await onAddTracksToPlaylists(
        Array.from(checkedPlaylistIds),
        trackIds,
        singleCheckedPlaylist && targetSemiId ? targetSemiId : null
      );
      setCheckedPlaylistIds(new Set());
      setGenreFilter('All');
      setTargetSemiId('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || trackIds.length === 0) return;
    setSubmitting(true);
    try {
      await onCreatePlaylistWithTracks({
        name: newName.trim(),
        description: newDesc.trim(),
        isPublic,
        initialTrackIds: trackIds,
      });
      setNewName('');
      setNewDesc('');
      setGenreFilter('All');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close bulk playlist modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-1 ring-purple-300/35">
            <ListPlus className="h-5 w-5 text-sky-200" />
          </div>
          <div>
            <h2 className="font-heading text-xl font-bold text-white">
              Add {effectiveTracks.length}{' '}
              {effectiveTracks.length === 1 ? 'Song' : 'Songs'} to Playlist
            </h2>
            <p className="text-xs text-purple-200/75">
              Filter by genre tag if desired, pick playlists or a semi-playlist, or create a new one.
            </p>
          </div>
        </div>

        {/* Genre Tag Filter Pills for Selected Songs */}
        {genresInSelection.length > 1 && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300/85">
              <Tag className="h-3 w-3 text-sky-300" />
              Genre Filter:
            </span>
            <button
              type="button"
              onClick={() => setGenreFilter('All')}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                genreFilter === 'All'
                  ? 'border-sky-400/60 bg-sky-500/25 text-white'
                  : 'border-purple-400/20 bg-[#120d31] text-purple-200/75 hover:text-white'
              }`}
            >
              All ({selectedTracks.length})
            </button>
            {genresInSelection.map(([gName, count]) => (
              <button
                key={gName}
                type="button"
                onClick={() => setGenreFilter(gName)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  genreFilter === gName
                    ? 'border-sky-400/60 bg-sky-500/25 text-white'
                    : 'border-purple-400/20 bg-[#120d31] text-purple-200/75 hover:text-white'
                }`}
              >
                {gName} ({count})
              </button>
            ))}
          </div>
        )}

        {/* Selected Tracks Preview Chips */}
        <div className="mb-4 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-purple-400/15 bg-[#0a0720]/70 p-2.5">
          {effectiveTracks.map((t) => (
            <span
              key={t.id}
              className="max-w-[200px] truncate rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-100"
            >
              {t.title}
            </span>
          ))}
        </div>

        {/* Editable Playlists Multi-Select */}
        {editablePlaylists.length > 0 && (
          <div className="mb-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-purple-100">
                Your & Shared Editable Playlists
              </span>
              <span className="text-[11px] text-purple-300/70">
                {checkedPlaylistIds.size} selected
              </span>
            </div>

            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {editablePlaylists.map((pl) => {
                const isChecked = checkedPlaylistIds.has(pl.id);
                const alreadyPresentCount = trackIds.filter((id) =>
                  pl.trackIds.includes(id)
                ).length;

                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => togglePlaylist(pl.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-2.5 text-left transition ${
                      isChecked
                        ? 'border-sky-400/60 bg-sky-500/20'
                        : 'border-purple-400/20 bg-[#120c2e]/75 hover:border-purple-300/40'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={
                          pl.coverUrl ||
                          generateGalaxyCoverSvg(`playlist:${pl.id}:${pl.name}`)
                        }
                        alt={pl.name}
                        className="h-9 w-9 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{pl.name}</p>
                        <p className="text-[11px] text-purple-300/70">
                          @{pl.ownerUsername} · {pl.trackIds.length} tracks
                          {alreadyPresentCount > 0
                            ? ` (${alreadyPresentCount} already in)`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        isChecked
                          ? 'border-sky-300 bg-sky-400 text-[#09061d]'
                          : 'border-purple-300/40 bg-transparent'
                      }`}
                    >
                      {isChecked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {singleCheckedPlaylist &&
              singleCheckedPlaylist.semiPlaylists &&
              singleCheckedPlaylist.semiPlaylists.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-sky-200">
                    Optional: Target Semi-Playlist inside &ldquo;
                    {singleCheckedPlaylist.name}&rdquo;
                  </label>
                  <select
                    value={targetSemiId}
                    onChange={(e) => setTargetSemiId(e.target.value)}
                    className="w-full rounded-xl border border-sky-400/35 bg-[#0c0824] px-3 py-1.5 text-xs text-white focus:outline-none"
                  >
                    <option value="">Main / Ungrouped Songs</option>
                    {singleCheckedPlaylist.semiPlaylists.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        ↳ {sp.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

            <button
              type="button"
              disabled={submitting || checkedPlaylistIds.size === 0 || trackIds.length === 0}
              onClick={handleAddExisting}
              className="galaxy-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white disabled:opacity-40 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>
                Add {trackIds.length} {trackIds.length === 1 ? 'Song' : 'Songs'} to{' '}
                {checkedPlaylistIds.size || ''} Selected{' '}
                {checkedPlaylistIds.size === 1 ? 'Playlist' : 'Playlists'}
              </span>
            </button>
          </div>
        )}

        {/* Create Brand-New Playlist with Selected Tracks */}
        <form
          onSubmit={handleCreateNew}
          className={`space-y-3 ${
            editablePlaylists.length > 0 ? 'border-t border-purple-400/15 pt-4' : ''
          }`}
        >
          <p className="text-xs font-semibold text-purple-100">
            {editablePlaylists.length > 0
              ? 'Or Create a New Playlist with These Songs'
              : 'Create a New Playlist with These Selected Songs'}
          </p>

          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name (e.g. Nebula Chill Mix)..."
            className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-sm"
          />

          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Optional playlist description..."
            className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium ${
                  isPublic
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                    : 'border-purple-400/20 text-purple-300/70'
                }`}
              >
                <Globe className="h-3 w-3" />
                Public
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium ${
                  !isPublic
                    ? 'border-purple-400/60 bg-purple-500/25 text-purple-100'
                    : 'border-purple-400/20 text-purple-300/70'
                }`}
              >
                <Lock className="h-3 w-3" />
                Personal
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || !newName.trim() || trackIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300/45 bg-sky-500/20 px-4 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              <span>Create & Add {trackIds.length}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
