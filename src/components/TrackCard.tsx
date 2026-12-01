import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  ListPlus,
  Music2,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { Playlist, Track, User, VoteValue } from '../types';
import {
  formatDuration,
  formatFileSize,
  formatRelativeDate,
  generateGalaxyCoverSvg,
  getUserConstellationColor,
} from '../utils/galaxyArt';

interface TrackCardProps {
  track: Track;
  isCurrentTrack: boolean;
  isPlaying: boolean;
  currentUser: User | null;
  isDevMode: boolean;
  myPlaylists: Playlist[];
  selectionMode: boolean;
  isSelected: boolean;
  onToggleSelect: (trackId: string) => void;
  onPlayToggle: (track: Track) => void;
  onVote: (trackId: string, nextVote: VoteValue) => Promise<void>;
  onDeleteOwn: (trackId: string) => Promise<void>;
  onDeleteAsDev: (trackId: string) => Promise<void>;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string, currentlyIn: boolean) => Promise<void>;
  onQuickCreatePlaylistWithTrack: (name: string, trackId: string) => Promise<void>;
  onFilterByUploader: (username: string) => void;
  onRequireAuth: () => void;
}

export const TrackCard: React.FC<TrackCardProps> = ({
  track,
  isCurrentTrack,
  isPlaying,
  currentUser,
  isDevMode,
  myPlaylists,
  selectionMode,
  isSelected,
  onToggleSelect,
  onPlayToggle,
  onVote,
  onDeleteOwn,
  onDeleteAsDev,
  onToggleTrackInPlaylist,
  onQuickCreatePlaylistWithTrack,
  onFilterByUploader,
  onRequireAuth,
}) => {
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [confirmDeleteMode, setConfirmDeleteMode] = useState<'own' | 'dev' | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isOwner = Boolean(currentUser && currentUser.id === track.uploaderId);
  const coverSrc =
    track.coverUrl || generateGalaxyCoverSvg(`${track.id}:${track.title}:${track.uploaderUsername}`);
  const uploaderColors = getUserConstellationColor(track.uploaderUsername);
  const extBadge = (track.fileName.split('.').pop() || 'AUDIO').toUpperCase().slice(0, 5);

  useEffect(() => {
    if (!playlistMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setPlaylistMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [playlistMenuOpen]);

  const handleVoteClick = async (target: 'like' | 'dislike') => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next: VoteValue = track.userVote === target ? null : target;
    await onVote(track.id, next);
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    setBusyAction(true);
    try {
      await onQuickCreatePlaylistWithTrack(newPlaylistName.trim(), track.id);
      setNewPlaylistName('');
    } finally {
      setBusyAction(false);
    }
  };

  const executeDelete = async () => {
    if (!confirmDeleteMode) return;
    setBusyAction(true);
    try {
      if (confirmDeleteMode === 'dev') {
        await onDeleteAsDev(track.id);
      } else {
        await onDeleteOwn(track.id);
      }
    } finally {
      setBusyAction(false);
      setConfirmDeleteMode(null);
    }
  };

  return (
    <article
      onClick={(e) => {
        if (!selectionMode) return;
        const target = e.target as HTMLElement;
        if (target.closest('button, input, a')) return;
        onToggleSelect(track.id);
      }}
      className={`galaxy-card group/card relative flex flex-col justify-between rounded-2xl p-4 sm:p-5 ${
        selectionMode ? 'cursor-pointer' : ''
      } ${
        isSelected
          ? 'ring-2 ring-purple-400 bg-purple-950/45 shadow-lg shadow-purple-500/25'
          : isCurrentTrack
          ? 'ring-2 ring-sky-400/70 shadow-lg shadow-indigo-500/25'
          : ''
      }`}
    >
      {/* Multi-Select Checkbox Badge */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect(track.id);
        }}
        aria-label={
          isSelected
            ? `Deselect ${track.title}`
            : `Select ${track.title} for playlist`
        }
        title={isSelected ? 'Selected for playlist' : 'Select track for playlist'}
        className={`absolute right-3.5 top-3.5 z-20 flex h-6 w-6 items-center justify-center rounded-lg border transition ${
          isSelected
            ? 'border-sky-300 bg-gradient-to-br from-purple-500 to-sky-400 text-white opacity-100 shadow-md shadow-purple-950/80'
            : selectionMode
            ? 'border-purple-300/45 bg-[#0c0824]/85 text-transparent opacity-100 hover:border-sky-300'
            : 'border-purple-300/35 bg-[#0c0824]/75 text-transparent opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100 hover:border-sky-300'
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[3]" />
      </button>

      <div className="flex items-start gap-4 pr-6">
        {/* Cover Art + Play Trigger */}
        <button
          type="button"
          onClick={() => onPlayToggle(track)}
          aria-label={isCurrentTrack && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-purple-300/25 bg-[#0c0824] shadow-md sm:h-24 sm:w-24"
        >
          <img
            src={coverSrc}
            alt={`${track.title} cover`}
            className={`h-full w-full object-cover transition duration-500 ${
              isCurrentTrack && isPlaying ? 'scale-105' : 'group-hover:scale-105'
            }`}
          />
          <div
            className={`absolute inset-0 flex items-center justify-center bg-[#09061d]/45 transition ${
              isCurrentTrack
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-sky-500 text-white shadow-lg shadow-purple-950/80">
              {isCurrentTrack && isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </span>
          </div>
        </button>

        {/* Metadata: What the music is & Who uploaded it */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-medium text-purple-200">
              <Music2 className="h-3 w-3 text-sky-300" />
              {track.genre || 'Cosmic'}
            </span>
            <span className="rounded-full border border-indigo-400/20 bg-indigo-950/60 px-2 py-0.5 text-[10px] font-medium text-indigo-200/80">
              {extBadge} · {formatFileSize(track.fileSize)}
            </span>
            {track.duration > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] text-purple-300/70">
                <Clock className="h-3 w-3" />
                {formatDuration(track.duration)}
              </span>
            )}
          </div>

          <h3 className="font-heading truncate text-base font-bold text-white sm:text-lg" title={track.title}>
            {track.title}
          </h3>

          <p className="truncate text-xs font-medium text-sky-200/85">
            Artist: <span className="text-purple-100">{track.artist || track.uploaderUsername}</span>
          </p>

          {track.description && (
            <p className="line-clamp-2 text-xs leading-relaxed text-purple-200/70">
              {track.description}
            </p>
          )}
        </div>
      </div>

      {/* Uploader Attribution Row */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-purple-400/15 pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
            style={{
              background: `linear-gradient(135deg, ${uploaderColors.from}, ${uploaderColors.to})`,
            }}
          >
            {track.uploaderUsername.slice(0, 1).toUpperCase()}
          </span>
          <span className="text-purple-300/75">
            Uploaded by{' '}
            <button
              type="button"
              onClick={() => onFilterByUploader(track.uploaderUsername)}
              className="font-semibold text-purple-100 underline-offset-2 hover:text-sky-300 hover:underline"
            >
              @{track.uploaderUsername}
            </button>
          </span>
          {isOwner && (
            <span className="rounded-md border border-sky-400/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
              You
            </span>
          )}
        </div>
        <span className="text-[11px] text-purple-300/55">
          {formatRelativeDate(track.createdAt)}
        </span>
      </div>

      {/* Interactive Controls: Likes/Dislikes, Add to Playlist, Owner Delete & Dev Delete */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {/* Likes & Dislikes */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleVoteClick('like')}
            aria-label={`Like ${track.title}`}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              track.userVote === 'like'
                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100 shadow-sm shadow-sky-500/20'
                : 'border-purple-400/20 bg-[#120c2e]/80 text-purple-200/80 hover:border-sky-400/40 hover:text-white'
            }`}
          >
            <ThumbsUp
              className={`h-3.5 w-3.5 ${
                track.userVote === 'like' ? 'fill-sky-300 text-sky-300' : ''
              }`}
            />
            <span>{track.likes}</span>
          </button>

          <button
            type="button"
            onClick={() => handleVoteClick('dislike')}
            aria-label={`Dislike ${track.title}`}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              track.userVote === 'dislike'
                ? 'border-fuchsia-400/60 bg-fuchsia-500/25 text-fuchsia-100 shadow-sm shadow-fuchsia-500/20'
                : 'border-purple-400/20 bg-[#120c2e]/80 text-purple-200/80 hover:border-fuchsia-400/40 hover:text-white'
            }`}
          >
            <ThumbsDown
              className={`h-3.5 w-3.5 ${
                track.userVote === 'dislike' ? 'fill-fuchsia-300 text-fuchsia-300' : ''
              }`}
            />
            <span>{track.dislikes}</span>
          </button>
        </div>

        {/* Right Side: Playlist & Delete Actions */}
        <div className="flex items-center gap-1.5">
          {/* Add to Playlist Popover */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth();
                  return;
                }
                setPlaylistMenuOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-500/10 px-2.5 py-1.5 text-xs font-medium text-purple-100 transition hover:border-purple-300/50 hover:bg-purple-500/20"
            >
              <ListPlus className="h-3.5 w-3.5 text-purple-300" />
              <span>Playlist</span>
            </button>

            {playlistMenuOpen && (
              <div className="galaxy-glass absolute bottom-full right-0 z-30 mb-2 w-64 rounded-2xl p-3 shadow-2xl">
                <p className="mb-2 text-xs font-semibold text-purple-100">
                  Add to Your Playlists
                </p>
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {myPlaylists.length === 0 ? (
                    <p className="py-1 text-[11px] text-purple-300/70">
                      No playlists yet — create one below!
                    </p>
                  ) : (
                    myPlaylists.map((pl) => {
                      const inPlaylist = pl.trackIds.includes(track.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() =>
                            onToggleTrackInPlaylist(pl.id, track.id, inPlaylist)
                          }
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                            inPlaylist
                              ? 'bg-purple-500/25 text-sky-200'
                              : 'text-purple-200 hover:bg-purple-500/15'
                          }`}
                        >
                          <span className="truncate">{pl.name}</span>
                          {inPlaylist ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 shrink-0 text-purple-300/60" />
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleQuickCreate}
                  className="mt-2.5 flex items-center gap-1.5 border-t border-purple-400/15 pt-2.5"
                >
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="New playlist name..."
                    className="min-w-0 flex-1 rounded-lg border border-purple-400/25 bg-[#0c0824] px-2.5 py-1 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !newPlaylistName.trim()}
                    className="galaxy-btn-primary rounded-lg px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Add
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Delete Confirmation or Trigger Buttons */}
          {confirmDeleteMode ? (
            <div className="flex items-center gap-1 rounded-xl border border-rose-400/50 bg-rose-950/70 px-2 py-1">
              <button
                type="button"
                disabled={busyAction}
                onClick={executeDelete}
                className="rounded-lg bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-400"
              >
                {busyAction ? '...' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmDeleteMode(null)}
                className="px-1.5 py-0.5 text-[11px] text-rose-200 hover:text-white"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMode('own')}
                  title="Delete your uploaded track"
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 transition hover:border-rose-400/60 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}

              {isDevMode && !isOwner && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMode('dev')}
                  title="Developer Mode: Delete any music file on the page"
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-amber-500/25"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                  <span>Dev Delete</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
};
