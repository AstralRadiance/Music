import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Globe,
  ListMusic,
  Lock,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { CreatePlaylistInput, Playlist, Track, User } from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';

interface PlaylistViewProps {
  playlists: Playlist[];
  tracks: Track[];
  currentUser: User | null;
  isDevMode: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  onCreatePlaylist: (input: CreatePlaylistInput) => Promise<Playlist>;
  onPlayPlaylist: (playlist: Playlist, shuffle?: boolean, startTrackId?: string) => void;
  onRemoveTrack: (playlistId: string, trackId: string) => Promise<void>;
  onReorderTracks: (playlistId: string, trackIds: string[]) => Promise<void>;
  onDeletePlaylist: (playlistId: string, asDev?: boolean) => Promise<void>;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  onRequireAuth: () => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  playlists,
  tracks,
  currentUser,
  isDevMode,
  currentTrackId,
  isPlaying,
  onCreatePlaylist,
  onPlayPlaylist,
  onRemoveTrack,
  onReorderTracks,
  onDeletePlaylist,
  onAddTrackToPlaylist,
  onRequireAuth,
}) => {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    playlists[0]?.id || null
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [creating, setCreating] = useState(false);
  const [trackToAdd, setTrackToAdd] = useState('');

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!name.trim()) return;
    setCreating(true);
    try {
      const created = await onCreatePlaylist({
        name: name.trim(),
        description: description.trim(),
        isPublic,
      });
      setName('');
      setDescription('');
      setShowCreateForm(false);
      setSelectedPlaylistId(created.id);
    } finally {
      setCreating(false);
    }
  };

  const moveTrack = async (pl: Playlist, index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= pl.trackIds.length) return;
    const next = [...pl.trackIds];
    const [item] = next.splice(index, 1);
    next.splice(targetIdx, 0, item);
    await onReorderTracks(pl.id, next);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-2xl font-bold text-white">
            Cosmic Playlists
          </h2>
          <p className="text-xs text-purple-200/75 sm:text-sm">
            Curate constellations of your favorite community uploads and stream them seamlessly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth();
              return;
            }
            setShowCreateForm((prev) => !prev);
          }}
          className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {/* Create Playlist Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="galaxy-glass rounded-3xl p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-heading text-base font-bold text-white">
              Create a New Constellation Playlist
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-purple-300/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Playlist Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Deep Space Synthwave"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What mood or journey is this playlist for?"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  isPublic
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                    : 'border-purple-400/20 text-purple-300/70'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Public to Community
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  !isPublic
                    ? 'border-purple-400/60 bg-purple-500/25 text-purple-100'
                    : 'border-purple-400/20 text-purple-300/70'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Personal Only
              </button>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="galaxy-btn-primary rounded-xl px-5 py-2 text-xs font-bold text-white sm:text-sm"
            >
              {creating ? 'Creating...' : 'Create Playlist'}
            </button>
          </div>
        </form>
      )}

      {playlists.length === 0 ? (
        <div className="galaxy-card rounded-3xl p-10 text-center">
          <ListMusic className="mx-auto mb-3 h-10 w-10 text-purple-300/60" />
          <p className="font-heading text-lg font-semibold text-white">
            No playlists yet
          </p>
          <p className="mt-1 text-xs text-purple-200/70">
            Click &ldquo;New Playlist&rdquo; above or use the + Playlist button on any music card!
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          {/* Playlist Sidebar List */}
          <div className="space-y-2.5">
            {playlists.map((pl) => {
              const validCount = pl.trackIds.filter((id) => trackMap.has(id)).length;
              const isSelected = activePlaylist?.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setSelectedPlaylistId(pl.id)}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-sky-400/60 bg-gradient-to-r from-purple-900/60 to-indigo-900/60 shadow-lg'
                      : 'border-purple-400/20 bg-[#120c2e]/70 hover:border-purple-300/40'
                  }`}
                >
                  <img
                    src={generateGalaxyCoverSvg(`playlist:${pl.id}:${pl.name}`)}
                    alt={pl.name}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-heading truncate text-sm font-bold text-white">
                        {pl.name}
                      </h4>
                      {!pl.isPublic && (
                        <Lock className="h-3 w-3 shrink-0 text-purple-300/70" />
                      )}
                    </div>
                    <p className="truncate text-xs text-purple-200/70">
                      by @{pl.ownerUsername} · {validCount}{' '}
                      {validCount === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Playlist Detail Panel */}
          {activePlaylist && (
            <div className="galaxy-glass rounded-3xl p-5 sm:p-7">
              {(() => {
                const resolvedTracks = activePlaylist.trackIds
                  .map((id) => trackMap.get(id))
                  .filter((t): t is Track => Boolean(t));
                const totalDuration = resolvedTracks.reduce(
                  (acc, t) => acc + (t.duration || 0),
                  0
                );
                const isPlaylistOwner = Boolean(
                  currentUser && currentUser.id === activePlaylist.ownerId
                );
                const availableToAdd = tracks.filter(
                  (t) => !activePlaylist.trackIds.includes(t.id)
                );

                return (
                  <>
                    <div className="flex flex-col justify-between gap-4 border-b border-purple-400/15 pb-5 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-4">
                        <img
                          src={generateGalaxyCoverSvg(
                            `playlist:${activePlaylist.id}:${activePlaylist.name}`
                          )}
                          alt={activePlaylist.name}
                          className="h-20 w-20 rounded-2xl border border-purple-300/30 object-cover shadow-lg"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-purple-200">
                              {activePlaylist.isPublic ? 'Public Playlist' : 'Personal Playlist'}
                            </span>
                            <span className="text-xs text-purple-300/70">
                              by @{activePlaylist.ownerUsername}
                            </span>
                          </div>
                          <h3 className="font-heading mt-1 text-xl font-bold text-white sm:text-2xl">
                            {activePlaylist.name}
                          </h3>
                          {activePlaylist.description && (
                            <p className="mt-0.5 text-xs text-purple-200/75">
                              {activePlaylist.description}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-sky-200/80">
                            {resolvedTracks.length}{' '}
                            {resolvedTracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                            {formatDuration(totalDuration)} total
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={resolvedTracks.length === 0}
                          onClick={() => onPlayPlaylist(activePlaylist, false)}
                          className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-40 sm:text-sm"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Play All</span>
                        </button>

                        <button
                          type="button"
                          disabled={resolvedTracks.length < 2}
                          onClick={() => onPlayPlaylist(activePlaylist, true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-purple-500/15 px-3.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-500/25 disabled:opacity-40 sm:text-sm"
                        >
                          <Shuffle className="h-4 w-4 text-sky-300" />
                          <span>Shuffle</span>
                        </button>

                        {isPlaylistOwner && (
                          <button
                            type="button"
                            onClick={() => onDeletePlaylist(activePlaylist.id, false)}
                            title="Delete playlist"
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        )}

                        {isDevMode && !isPlaylistOwner && (
                          <button
                            type="button"
                            onClick={() => onDeletePlaylist(activePlaylist.id, true)}
                            title="Developer Mode: Delete playlist"
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>Dev Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quick Add Track Bar for Owner */}
                    {isPlaylistOwner && availableToAdd.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-purple-400/15 bg-[#0c0824]/60 p-3">
                        <select
                          value={trackToAdd}
                          onChange={(e) => setTrackToAdd(e.target.value)}
                          className="min-w-[200px] flex-1 rounded-xl border border-purple-400/25 bg-[#120c2e] px-3 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                        >
                          <option value="">Select a galaxy track to add...</option>
                          {availableToAdd.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title} — @{t.uploaderUsername}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!trackToAdd}
                          onClick={async () => {
                            if (!trackToAdd) return;
                            await onAddTrackToPlaylist(activePlaylist.id, trackToAdd);
                            setTrackToAdd('');
                          }}
                          className="galaxy-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          + Add Track
                        </button>
                      </div>
                    )}

                    {/* Playlist Track Rows */}
                    <div className="mt-4 space-y-2">
                      {resolvedTracks.length === 0 ? (
                        <p className="py-8 text-center text-xs text-purple-300/70">
                          This playlist has no tracks yet. Add songs from the Galaxy Feed or dropdown above!
                        </p>
                      ) : (
                        resolvedTracks.map((track, idx) => {
                          const active = currentTrackId === track.id;
                          return (
                            <div
                              key={track.id}
                              className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition ${
                                active
                                  ? 'border-sky-400/50 bg-sky-500/15'
                                  : 'border-purple-400/15 bg-[#0e0929]/75 hover:border-purple-300/35'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPlayPlaylist(activePlaylist, false, track.id)
                                  }
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-purple-500/20 text-purple-100 hover:bg-purple-500/40"
                                >
                                  {active && isPlaying ? (
                                    <Pause className="h-4 w-4 fill-current text-sky-300" />
                                  ) : (
                                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-white">
                                    {idx + 1}. {track.title}
                                  </p>
                                  <p className="truncate text-xs text-purple-300/75">
                                    {track.artist} · uploaded by @{track.uploaderUsername}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="mr-2 hidden text-xs text-purple-300/70 sm:inline">
                                  {formatDuration(track.duration)}
                                </span>
                                {isPlaylistOwner && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => moveTrack(activePlaylist, idx, -1)}
                                      className="rounded-lg p-1 text-purple-300/70 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                                      title="Move up"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === resolvedTracks.length - 1}
                                      onClick={() => moveTrack(activePlaylist, idx, 1)}
                                      className="rounded-lg p-1 text-purple-300/70 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                                      title="Move down"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onRemoveTrack(activePlaylist.id, track.id)
                                      }
                                      className="rounded-lg p-1 text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
                                      title="Remove from playlist"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
