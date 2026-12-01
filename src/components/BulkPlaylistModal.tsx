import React, { useState } from 'react';
import { Check, Globe, ListPlus, Lock, Plus, Sparkles, X } from 'lucide-react';
import { CreatePlaylistInput, Playlist, Track } from '../types';
import { generateGalaxyCoverSvg } from '../utils/galaxyArt';

interface BulkPlaylistModalProps {
  isOpen: boolean;
  selectedTracks: Track[];
  myPlaylists: Playlist[];
  onClose: () => void;
  onAddTracksToPlaylists: (playlistIds: string[], trackIds: string[]) => Promise<void>;
  onCreatePlaylistWithTracks: (input: CreatePlaylistInput) => Promise<void>;
}

export const BulkPlaylistModal: React.FC<BulkPlaylistModalProps> = ({
  isOpen,
  selectedTracks,
  myPlaylists,
  onClose,
  onAddTracksToPlaylists,
  onCreatePlaylistWithTracks,
}) => {
  const [checkedPlaylistIds, setCheckedPlaylistIds] = useState<Set<string>>(new Set());
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || selectedTracks.length === 0) return null;

  const trackIds = selectedTracks.map((t) => t.id);

  const togglePlaylist = (id: string) => {
    setCheckedPlaylistIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddExisting = async () => {
    if (checkedPlaylistIds.size === 0) return;
    setSubmitting(true);
    try {
      await onAddTracksToPlaylists(Array.from(checkedPlaylistIds), trackIds);
      setCheckedPlaylistIds(new Set());
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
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

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-1 ring-purple-300/35">
            <ListPlus className="h-5 w-5 text-sky-200" />
          </div>
          <div>
            <h2 className="font-heading text-xl font-bold text-white">
              Add {selectedTracks.length}{' '}
              {selectedTracks.length === 1 ? 'Selected Track' : 'Selected Tracks'} to Playlist
            </h2>
            <p className="text-xs text-purple-200/75">
              Choose one or more playlists below, or create a brand-new constellation playlist.
            </p>
          </div>
        </div>

        {/* Selected Tracks Preview Chips */}
        <div className="mb-4 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-purple-400/15 bg-[#0a0720]/70 p-2.5">
          {selectedTracks.map((t) => (
            <span
              key={t.id}
              className="max-w-[200px] truncate rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-100"
            >
              {t.title}
            </span>
          ))}
        </div>

        {/* Existing Playlists Multi-Select */}
        {myPlaylists.length > 0 && (
          <div className="mb-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-purple-100">
                Your Existing Playlists
              </span>
              <span className="text-[11px] text-purple-300/70">
                {checkedPlaylistIds.size} selected
              </span>
            </div>

            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {myPlaylists.map((pl) => {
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
                        src={generateGalaxyCoverSvg(`playlist:${pl.id}:${pl.name}`)}
                        alt={pl.name}
                        className="h-9 w-9 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{pl.name}</p>
                        <p className="text-[11px] text-purple-300/70">
                          {pl.trackIds.length} tracks
                          {alreadyPresentCount > 0
                            ? ` (${alreadyPresentCount} already included)`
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

            <button
              type="button"
              disabled={submitting || checkedPlaylistIds.size === 0}
              onClick={handleAddExisting}
              className="galaxy-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white disabled:opacity-40 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>
                Add {selectedTracks.length}{' '}
                {selectedTracks.length === 1 ? 'Track' : 'Tracks'} to{' '}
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
            myPlaylists.length > 0 ? 'border-t border-purple-400/15 pt-4' : ''
          }`}
        >
          <p className="text-xs font-semibold text-purple-100">
            {myPlaylists.length > 0
              ? 'Or Create a New Playlist with These Tracks'
              : 'Create a New Playlist with These Selected Tracks'}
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
              disabled={submitting || !newName.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300/45 bg-sky-500/20 px-4 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              <span>Create & Add {selectedTracks.length}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
