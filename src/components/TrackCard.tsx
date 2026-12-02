import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Clock,
  DownloadCloud,
  FileText,
  ListEnd,
  ListPlus,
  ListStart,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Share2,
  ShieldAlert,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
} from 'lucide-react';
import { Playlist, Track, User, VoteValue } from '../types';
import type { HarmonicTrackSignature } from '../utils/harmonicAnalyzer';
import {
  formatDuration,
  formatFileSize,
  formatRelativeDate,
  generateGalaxyCoverSvg,
} from '../utils/galaxyArt';
import { canUserEditTrack } from '../utils/clientFavourites';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
} from '../utils/lyricsAndShare';
import { UserAvatar } from './UserAvatar';

interface TrackCardProps {
  track: Track;
  isCurrentTrack: boolean;
  isPlaying: boolean;
  isFavourite: boolean;
  onToggleFavourite: (trackId: string) => void;
  currentUser: User | null;
  isDevMode: boolean;
  editablePlaylists: Playlist[];
  selectionMode: boolean;
  isSelected: boolean;
  onToggleSelect: (trackId: string) => void;
  onPlayToggle: (track: Track) => void;
  onVote: (trackId: string, nextVote: VoteValue) => Promise<void>;
  onEditTrack: (track: Track, asDevMode: boolean) => void;
  onDeleteOwn: (trackId: string) => Promise<void>;
  onDeleteAsDev: (trackId: string) => Promise<void>;
  onToggleTrackInPlaylist: (
    playlistId: string,
    trackId: string,
    currentlyIn: boolean,
    semiPlaylistId?: string | null
  ) => Promise<void>;
  onQuickCreatePlaylistWithTrack: (name: string, trackId: string) => Promise<void>;
  onFilterByUploader: (username: string) => void;
  onFilterByArtist?: (artist: string) => void;
  activeArtist?: string | null;
  onFilterByGenre?: (genre: string) => void;
  onFilterBySubGenre?: (subGenre: string) => void;
  activeSubGenres?: string[];
  uploaderAvatarUrl?: string | null;
  onPlayNext?: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
  onOpenUserProfile?: (username: string) => void;
  isOfflineCached?: boolean;
  isOfflineBusy?: boolean;
  onToggleOfflineVault?: (track: Track) => void;
  harmonicSignature?: HarmonicTrackSignature | null;
  harmonicTrialEnabled?: boolean;
  onRequireAuth: () => void;
}

export const TrackCard: React.FC<TrackCardProps> = ({
  track,
  isCurrentTrack,
  isPlaying,
  isFavourite,
  onToggleFavourite,
  currentUser,
  isDevMode,
  editablePlaylists,
  selectionMode,
  isSelected,
  onToggleSelect,
  onPlayToggle,
  onVote,
  onEditTrack,
  onDeleteOwn,
  onDeleteAsDev,
  onToggleTrackInPlaylist,
  onQuickCreatePlaylistWithTrack,
  onFilterByUploader,
  onFilterByArtist,
  activeArtist,
  onFilterByGenre,
  onFilterBySubGenre,
  activeSubGenres = [],
  uploaderAvatarUrl = null,
  onPlayNext,
  onAddToQueue,
  onOpenUserProfile,
  isOfflineCached = false,
  isOfflineBusy = false,
  onToggleOfflineVault,
  harmonicSignature = null,
  harmonicTrialEnabled = false,
  onRequireAuth,
}) => {
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [confirmDeleteMode, setConfirmDeleteMode] = useState<'own' | 'dev' | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isOwner = Boolean(currentUser && currentUser.id === track.uploaderId);
  const editAccess = canUserEditTrack(track, currentUser, isDevMode);
  const hasSharedEditors =
    track.allowAnyoneToEdit || (track.allowedEditors && track.allowedEditors.length > 0);

  const coverSrc =
    track.coverUrl ||
    generateGalaxyCoverSvg(`${track.id}:${track.title}:${track.uploaderUsername}`);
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
      className={`galaxy-card group/card relative flex flex-col justify-between rounded-2xl p-3.5 sm:p-4 ${
        selectionMode ? 'cursor-pointer' : ''
      } ${
        isSelected
          ? 'ring-2 ring-purple-400 bg-purple-950/45 shadow-lg shadow-purple-500/25'
          : isCurrentTrack
          ? 'ring-2 ring-sky-400/70 shadow-lg shadow-indigo-500/25'
          : ''
      }`}
    >
      {/* Top Compact Strip + Dedicated 100%-Width Song Title Block */}
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          {/* Cover Art + Play Trigger + Genre/Duration Meta */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlayToggle(track)}
              aria-label={
                isCurrentTrack && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
              }
              className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-purple-300/25 bg-[#0c0824] shadow-md"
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
                    : 'opacity-85 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
                }`}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-sky-500 text-white shadow-lg shadow-purple-950/80">
                  {isCurrentTrack && isPlaying ? (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                  )}
                </span>
              </div>
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1">
                {onFilterByGenre ? (
                  <button
                    type="button"
                    onClick={() => onFilterByGenre(track.genre || 'Cosmic')}
                    title={`Filter by genre: ${track.genre || 'Cosmic'}`}
                    className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200 transition hover:border-sky-400/50 hover:bg-purple-500/30 hover:text-white"
                  >
                    <Music2 className="h-2.5 w-2.5 shrink-0 text-sky-300" />
                    <span className="truncate">{track.genre || 'Cosmic'}</span>
                  </button>
                ) : (
                  <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200">
                    <Music2 className="h-2.5 w-2.5 shrink-0 text-sky-300" />
                    <span className="truncate">{track.genre || 'Cosmic'}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-purple-300/70">
                {track.duration > 0 && (
                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                    <Clock className="h-2.5 w-2.5" />
                    {formatDuration(track.duration)}
                  </span>
                )}
                <span>· {extBadge}</span>
                <span className="hidden sm:inline">· {formatFileSize(track.fileSize)}</span>
                {track.lyrics?.trim() && (
                  <span
                    className="inline-flex items-center gap-0.5 rounded bg-indigo-500/20 px-1 py-0.2 text-[9px] font-semibold text-indigo-200"
                    title="Includes Lyrics for Observatory Mode"
                  >
                    <FileText className="h-2.5 w-2.5" />
                    Lyrics
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Client Favourite Star + Multi-Select Checkbox */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavourite(track.id);
              }}
              aria-label={
                isFavourite
                  ? `Remove ${track.title} from favourites`
                  : `Add ${track.title} to favourites`
              }
              title={
                isFavourite
                  ? 'Saved in your browser Favourites (click to remove)'
                  : 'Add to your browser Favourites'
              }
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                isFavourite
                  ? 'border-amber-300/60 bg-amber-500/20 text-amber-300 shadow-sm shadow-amber-500/20'
                  : 'border-purple-400/25 bg-[#0c0824]/75 text-purple-300/65 hover:border-amber-300/45 hover:text-amber-200'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${isFavourite ? 'fill-amber-300 text-amber-300' : ''}`}
              />
            </button>

            {onToggleOfflineVault && (
              <button
                type="button"
                disabled={isOfflineBusy}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleOfflineVault(track);
                }}
                aria-label={
                  isOfflineCached
                    ? `Remove ${track.title} from Offline Starlight Vault`
                    : `Keep ${track.title} offline on this device`
                }
                title={
                  isOfflineCached
                    ? 'Cached in Offline Starlight Vault (click to remove)'
                    : 'Keep Offline on this device (0 cloud storage)'
                }
                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition disabled:opacity-45 ${
                  isOfflineCached
                    ? 'border-emerald-300/65 bg-emerald-500/25 text-emerald-200 shadow-sm shadow-emerald-500/20'
                    : 'border-purple-400/25 bg-[#0c0824]/75 text-purple-300/70 hover:border-emerald-300/50 hover:text-emerald-200'
                }`}
              >
                {isOfflineCached ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <DownloadCloud className="h-3.5 w-3.5" />
                )}
              </button>
            )}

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
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                isSelected
                  ? 'border-sky-300 bg-gradient-to-br from-purple-500 to-sky-400 text-white shadow-md shadow-purple-950/80'
                  : selectionMode
                  ? 'border-purple-300/50 bg-[#0c0824]/90 text-transparent hover:border-sky-300'
                  : 'border-purple-300/30 bg-[#0c0824]/75 text-transparent opacity-80 sm:opacity-0 sm:group-hover/card:opacity-100 focus-visible:opacity-100 hover:border-sky-300'
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </button>
          </div>
        </div>

        {/* Dedicated 100%-Card-Width Song Title Area */}
        <div className="space-y-1 pt-0.5">
          <h3
            className="font-heading line-clamp-2 min-h-[2.6rem] break-words text-[15px] font-bold leading-snug text-white sm:text-base"
            title={track.title}
          >
            {track.title}
          </h3>

          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            {onFilterByArtist ? (
              <button
                type="button"
                onClick={() =>
                  onFilterByArtist(
                    (track.artist || track.uploaderUsername).trim()
                  )
                }
                title={`Filter songs by artist: ${
                  track.artist || track.uploaderUsername
                }`}
                className={`truncate rounded-md px-1 -mx-1 py-0.5 font-medium transition cursor-pointer ${
                  activeArtist &&
                  activeArtist.toLowerCase() ===
                    (track.artist || track.uploaderUsername).trim().toLowerCase()
                    ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/50'
                    : 'text-sky-200/90 hover:bg-sky-500/15 hover:text-white'
                }`}
              >
                {track.artist || track.uploaderUsername}
              </button>
            ) : (
              <p className="truncate font-medium text-sky-200/90">
                {track.artist || track.uploaderUsername}
              </p>
            )}
            {hasSharedEditors && (
              <span
                className="inline-flex items-center gap-0.5 rounded border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-sky-200"
                title={
                  track.allowAnyoneToEdit
                    ? 'Open community editing enabled'
                    : `Shared edit access: @${track.allowedEditors.join(', @')}`
                }
              >
                <Users className="h-2.5 w-2.5" />
                {track.allowAnyoneToEdit ? 'Open Edit' : 'Collab'}
              </span>
            )}
          </div>

          {harmonicTrialEnabled && harmonicSignature && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span
                className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-bold text-emerald-200"
                title="Trial 5: Client-side Harmonic DJ Signature (BPM · Camelot Key · Energy)"
              >
                <Activity className="h-2.5 w-2.5 text-emerald-300" />
                <span>{harmonicSignature.bpm} BPM</span>
                <span>·</span>
                <span>
                  {harmonicSignature.camelot} ({harmonicSignature.shortKey})
                </span>
                <span>·</span>
                <span className="capitalize">
                  {harmonicSignature.energy === 'high'
                    ? 'High-Voltage'
                    : harmonicSignature.energy}
                </span>
              </span>
            </div>
          )}

          {track.subGenres && track.subGenres.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {track.subGenres.slice(0, 3).map((sg) => {
                const isTagActive = activeSubGenres.some(
                  (sel) => sel.toLowerCase() === sg.toLowerCase()
                );
                return onFilterBySubGenre ? (
                  <button
                    key={sg}
                    type="button"
                    onClick={() => onFilterBySubGenre(sg)}
                    title={`Filter by sub-genre #${sg}`}
                    className={`inline-flex max-w-full items-center truncate rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                      isTagActive
                        ? 'border-sky-400/70 bg-sky-500/25 text-sky-100 shadow-sm'
                        : 'border-sky-400/25 bg-[#0e0a29]/85 text-sky-200/85 hover:border-sky-300/55 hover:bg-sky-500/20 hover:text-white'
                    }`}
                  >
                    <span className="mr-0.5 text-sky-300/80">#</span>
                    <span className="truncate">{sg}</span>
                  </button>
                ) : (
                  <span
                    key={sg}
                    className="inline-flex max-w-full items-center truncate rounded-full border border-sky-400/25 bg-[#0e0a29]/85 px-2 py-0.5 text-[10px] font-medium text-sky-200/85"
                  >
                    <span className="mr-0.5 text-sky-300/80">#</span>
                    <span className="truncate">{sg}</span>
                  </span>
                );
              })}
              {track.subGenres.length > 3 && (
                <span
                  className="rounded-full border border-purple-400/25 bg-purple-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-purple-200"
                  title={track.subGenres.map((s) => `#${s}`).join(', ')}
                >
                  +{track.subGenres.length - 3}
                </span>
              )}
            </div>
          )}

          {track.description && (
            <p className="line-clamp-2 text-[11px] leading-relaxed text-purple-200/70">
              {track.description}
            </p>
          )}
        </div>
      </div>

      {/* Uploader Attribution + Compact Action Bar */}
      <div className="mt-3 space-y-2 border-t border-purple-400/15 pt-2.5">
        <div className="flex items-center justify-between gap-1.5 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onOpenUserProfile
                  ? onOpenUserProfile(track.uploaderUsername)
                  : onFilterByUploader(track.uploaderUsername)
              }
              title={`View @${track.uploaderUsername}'s Stargazer Profile`}
              className="flex min-w-0 items-center gap-1.5"
            >
              <UserAvatar
                username={track.uploaderUsername}
                avatarUrl={uploaderAvatarUrl}
                sizeClass="h-5 w-5 text-[9px]"
              />
              <span className="truncate font-semibold text-purple-100 underline-offset-2 hover:text-sky-300 hover:underline">
                @{track.uploaderUsername}
              </span>
            </button>
            {isOwner && (
              <span className="shrink-0 rounded border border-sky-400/30 bg-sky-500/15 px-1 py-0.5 text-[9px] font-semibold text-sky-200">
                You
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onPlayNext && (
              <button
                type="button"
                onClick={() => onPlayNext(track)}
                title="Play Next in Queue"
                className="rounded-md border border-purple-400/20 bg-[#120c2e]/80 p-1 text-purple-200 hover:border-sky-400/45 hover:text-sky-200"
              >
                <ListStart className="h-3 w-3" />
              </button>
            )}
            {onAddToQueue && (
              <button
                type="button"
                onClick={() => onAddToQueue(track)}
                title="Add to Up-Next Queue"
                className="rounded-md border border-purple-400/20 bg-[#120c2e]/80 p-1 text-purple-200 hover:border-amber-400/45 hover:text-amber-200"
              >
                <ListEnd className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                const ok = await copyShareUrlToClipboard(
                  buildDeepLinkUrl({ trackId: track.id })
                );
                if (ok) {
                  setCopiedLink(true);
                  window.setTimeout(() => setCopiedLink(false), 1800);
                }
              }}
              title="Copy Shareable Song Link"
              className="rounded-md border border-purple-400/20 bg-[#120c2e]/80 p-1 text-purple-200 hover:border-sky-400/45 hover:text-sky-200"
            >
              {copiedLink ? (
                <Check className="h-3 w-3 text-emerald-300" />
              ) : (
                <Share2 className="h-3 w-3" />
              )}
            </button>
            <span className="ml-0.5 text-[10px] text-purple-300/55">
              {formatRelativeDate(track.createdAt)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {/* Likes & Dislikes */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleVoteClick('like')}
              aria-label={`Like ${track.title}`}
              className={`inline-flex min-h-8 items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-semibold transition ${
                track.userVote === 'like'
                  ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                  : 'border-purple-400/20 bg-[#120c2e]/80 text-purple-200/80 hover:border-sky-400/40 hover:text-white'
              }`}
            >
              <ThumbsUp
                className={`h-3 w-3 ${
                  track.userVote === 'like' ? 'fill-sky-300 text-sky-300' : ''
                }`}
              />
              <span>{track.likes}</span>
            </button>

            <button
              type="button"
              onClick={() => handleVoteClick('dislike')}
              aria-label={`Dislike ${track.title}`}
              className={`inline-flex min-h-8 items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-semibold transition ${
                track.userVote === 'dislike'
                  ? 'border-fuchsia-400/60 bg-fuchsia-500/25 text-fuchsia-100'
                  : 'border-purple-400/20 bg-[#120c2e]/80 text-purple-200/80 hover:border-fuchsia-400/40 hover:text-white'
              }`}
            >
              <ThumbsDown
                className={`h-3 w-3 ${
                  track.userVote === 'dislike' ? 'fill-fuchsia-300 text-fuchsia-300' : ''
                }`}
              />
              <span>{track.dislikes}</span>
            </button>
          </div>

          {/* Right Controls: Playlist, Edit, Delete */}
          <div className="flex flex-wrap items-center gap-1">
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
                title="Add to playlist"
                className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-purple-400/25 bg-purple-500/10 px-2 py-1 text-[11px] font-medium text-purple-100 transition hover:border-purple-300/50 hover:bg-purple-500/20"
              >
                <ListPlus className="h-3.5 w-3.5 text-purple-300" />
                <span>+List</span>
              </button>

              {playlistMenuOpen && (
                <div className="galaxy-glass absolute bottom-full right-0 z-30 mb-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-3 shadow-2xl">
                  <p className="mb-2 text-xs font-semibold text-purple-100">
                    Add to Editable Playlists
                  </p>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                    {editablePlaylists.length === 0 ? (
                      <p className="py-1 text-[11px] text-purple-300/70">
                        No playlists yet — create one below!
                      </p>
                    ) : (
                      editablePlaylists.map((pl) => {
                        const inPlaylist = pl.trackIds.includes(track.id);
                        return (
                          <div key={pl.id} className="space-y-1">
                            <button
                              type="button"
                              onClick={() =>
                                onToggleTrackInPlaylist(pl.id, track.id, inPlaylist, null)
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

                            {!inPlaylist &&
                              pl.semiPlaylists &&
                              pl.semiPlaylists.length > 0 && (
                                <div className="flex flex-wrap gap-1 pl-2">
                                  {pl.semiPlaylists.map((sp) => (
                                    <button
                                      key={sp.id}
                                      type="button"
                                      onClick={() =>
                                        onToggleTrackInPlaylist(
                                          pl.id,
                                          track.id,
                                          false,
                                          sp.id
                                        )
                                      }
                                      className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-200 hover:bg-sky-500/25"
                                      title={`Add directly into semi-playlist "${sp.name}"`}
                                    >
                                      ↳ {sp.name}
                                    </button>
                                  ))}
                                </div>
                              )}
                          </div>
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

            {/* Owner / Granted Collaborator / Dev Mode Edit */}
            {editAccess.canEdit && (
              <button
                type="button"
                onClick={() => onEditTrack(track, editAccess.asDevOnly)}
                title={
                  editAccess.asDevOnly
                    ? 'Developer Mode: Edit track metadata & picture'
                    : isOwner
                    ? 'Edit your track metadata, picture & permissions'
                    : 'Collaborator: Edit track metadata & picture'
                }
                className={`inline-flex min-h-8 items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-medium transition ${
                  editAccess.asDevOnly
                    ? 'border-sky-400/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                    : 'border-sky-400/30 bg-sky-500/10 text-sky-200 hover:border-sky-300/60 hover:bg-sky-500/20'
                }`}
              >
                <Pencil className="h-3 w-3" />
                <span>{editAccess.asDevOnly ? 'Dev' : 'Edit'}</span>
              </button>
            )}

            {/* Delete Confirmation or Trigger (Strictly Owner or Dev Mode) */}
            {confirmDeleteMode ? (
              <div className="flex min-h-8 items-center gap-1 rounded-xl border border-rose-400/50 bg-rose-950/70 px-1.5 py-0.5">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={executeDelete}
                  className="rounded bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-rose-400"
                >
                  {busyAction ? '...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setConfirmDeleteMode(null)}
                  className="px-1 text-[10px] text-rose-200 hover:text-white"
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
                    aria-label={`Delete ${track.title}`}
                    className="inline-flex min-h-8 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-200 transition hover:border-rose-400/60 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                {isDevMode && !isOwner && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMode('dev')}
                    title="Developer Mode: Delete track"
                    aria-label={`Developer delete ${track.title}`}
                    className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-amber-400/45 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-amber-500/25"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
