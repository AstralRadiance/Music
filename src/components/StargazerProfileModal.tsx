import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  Edit3,
  Heart,
  ListMusic,
  Music2,
  Pin,
  Play,
  Save,
  Share2,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  MusicRequest,
  Playlist,
  PublicUserProfile,
  Track,
  UpdateUserProfileInput,
  User,
} from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { UserAvatar } from './UserAvatar';
import {
  ALL_COSMIC_BADGES,
  computeStargazerStatsAndBadges,
} from '../utils/cosmicBadges';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
} from '../utils/lyricsAndShare';

interface StargazerProfileModalProps {
  open: boolean;
  username: string | null;
  currentUser: User | null;
  publicProfiles: PublicUserProfile[];
  userAvatars: Record<string, string>;
  tracks: Track[];
  playlists: Playlist[];
  communityPosts: CommunityPost[];
  musicRequests: MusicRequest[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track) => void;
  onSelectPlaylist: (playlistId: string) => void;
  onUpdateOwnProfile: (input: UpdateUserProfileInput) => Promise<void>;
  onOpenAvatarSettings?: () => void;
  onClose: () => void;
}

export const StargazerProfileModal: React.FC<StargazerProfileModalProps> = ({
  open,
  username,
  currentUser,
  publicProfiles,
  userAvatars,
  tracks,
  playlists,
  communityPosts,
  musicRequests,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onSelectPlaylist,
  onUpdateOwnProfile,
  onOpenAvatarSettings,
  onClose,
}) => {
  const cleanUsername = (username || '').trim().replace(/^@/, '');
  const lowerUsername = cleanUsername.toLowerCase();

  const isOwnProfile = Boolean(
    currentUser && currentUser.username.trim().toLowerCase() === lowerUsername
  );

  const profileRecord = useMemo(() => {
    const found = publicProfiles.find(
      (p) => p.username.trim().toLowerCase() === lowerUsername
    );
    if (found) return found;
    if (isOwnProfile && currentUser) {
      return {
        id: currentUser.id,
        username: currentUser.username,
        avatarUrl: currentUser.avatarUrl,
        bio: currentUser.bio || '',
        pinnedTrackId: currentUser.pinnedTrackId,
        createdAt: currentUser.createdAt,
      };
    }
    return null;
  }, [publicProfiles, lowerUsername, isOwnProfile, currentUser]);

  const displayUsername = profileRecord?.username || cleanUsername || 'Stargazer';
  const avatarSrc =
    (isOwnProfile && currentUser?.avatarUrl) ||
    profileRecord?.avatarUrl ||
    userAvatars[lowerUsername] ||
    null;

  const uploadedTracks = useMemo(
    () =>
      tracks.filter(
        (t) => t.uploaderUsername.trim().toLowerCase() === lowerUsername
      ),
    [tracks, lowerUsername]
  );

  const publicPlaylists = useMemo(
    () =>
      playlists.filter(
        (p) => p.isPublic && p.ownerUsername.trim().toLowerCase() === lowerUsername
      ),
    [playlists, lowerUsername]
  );

  const effectiveBio = isOwnProfile
    ? currentUser?.bio ?? profileRecord?.bio ?? ''
    : profileRecord?.bio ?? '';
  const effectivePinnedId = isOwnProfile
    ? currentUser?.pinnedTrackId ?? profileRecord?.pinnedTrackId
    : profileRecord?.pinnedTrackId;

  const pinnedTrack = useMemo(
    () =>
      effectivePinnedId
        ? tracks.find((t) => t.id === effectivePinnedId) || null
        : null,
    [tracks, effectivePinnedId]
  );

  const statsAndBadges = useMemo(
    () =>
      computeStargazerStatsAndBadges({
        username: displayUsername,
        tracks,
        playlists,
        communityPosts,
        musicRequests,
        profile: {
          bio: effectiveBio,
          pinnedTrackId: effectivePinnedId,
        },
      }),
    [
      displayUsername,
      tracks,
      playlists,
      communityPosts,
      musicRequests,
      effectiveBio,
      effectivePinnedId,
    ]
  );

  const [editing, setEditing] = useState(false);
  const [draftBio, setDraftBio] = useState('');
  const [draftPinnedId, setDraftPinnedId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedProfileLink, setCopiedProfileLink] = useState(false);

  useEffect(() => {
    setEditing(false);
    setDraftBio(effectiveBio);
    setDraftPinnedId(effectivePinnedId || '');
    setSaveError(null);
  }, [open, lowerUsername, effectiveBio, effectivePinnedId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !cleanUsername) return null;

  const handleCopyProfileLink = async () => {
    const url = buildDeepLinkUrl({ username: displayUsername });
    const ok = await copyShareUrlToClipboard(url);
    if (ok) {
      setCopiedProfileLink(true);
      window.setTimeout(() => setCopiedProfileLink(false), 2000);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      await onUpdateOwnProfile({
        bio: draftBio.trim().slice(0, 280),
        pinnedTrackId: draftPinnedId || null,
        clearPinnedTrack: !draftPinnedId,
      });
      setEditing(false);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Could not save profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const earnedBadgeIds = new Set(statsAndBadges.badges.map((b) => b.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="galaxy-glass relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-purple-400/35 shadow-[0_0_70px_rgba(88,28,135,0.65)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cosmic Header Banner */}
        <div className="relative border-b border-purple-400/20 bg-gradient-to-r from-purple-900/55 via-indigo-900/45 to-sky-900/45 px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <UserAvatar
                  username={displayUsername}
                  avatarUrl={avatarSrc}
                  sizeClass="h-16 w-16 text-2xl sm:h-20 sm:w-20 sm:text-3xl"
                  className="rounded-2xl ring-2 ring-sky-400/50 shadow-xl"
                />
                {isOwnProfile && onOpenAvatarSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAvatarSettings();
                    }}
                    className="absolute -bottom-1.5 -right-1.5 rounded-lg border border-purple-300/40 bg-[#150f38] px-1.5 py-0.5 text-[9px] font-bold text-sky-200 hover:bg-purple-600"
                    title="Change Avatar"
                  >
                    Avatar
                  </button>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-xl font-extrabold text-white sm:text-2xl">
                    @{displayUsername}
                  </h2>
                  {isOwnProfile && (
                    <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                      Your Stargazer Profile
                    </span>
                  )}
                </div>

                {profileRecord?.createdAt && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-purple-200/75">
                    <Calendar className="h-3 w-3 text-purple-300" />
                    Joined{' '}
                    {new Date(profileRecord.createdAt).toLocaleDateString(
                      undefined,
                      { year: 'numeric', month: 'short', day: 'numeric' }
                    )}
                  </p>
                )}

                {!editing && (
                  <p className="mt-2 max-w-xl text-xs leading-relaxed text-purple-100/90 sm:text-sm">
                    {effectiveBio ||
                      (isOwnProfile
                        ? 'Add a cosmic bio and pin your Signature Song so fellow stargazers know your sound!'
                        : 'Exploring the Astral Radiance galaxy.')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyProfileLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-[#120c31]/80 px-3 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400/50 hover:text-white"
                title="Copy shareable profile link"
              >
                {copiedProfileLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                    <span className="text-emerald-200">Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </>
                )}
              </button>

              {isOwnProfile && !editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/30"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Bio &amp; Pin</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-purple-200 hover:bg-purple-500/20 hover:text-white"
                aria-label="Close Stargazer Profile"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Own Profile Inline Editor */}
          {isOwnProfile && editing && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-4 space-y-3 rounded-2xl border border-sky-400/30 bg-[#0d0826]/90 p-4"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-purple-100">
                  Cosmic Bio (up to 280 chars)
                </label>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  placeholder="Share your favourite genres, instruments, or cosmic vibes..."
                  className="galaxy-input w-full rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-purple-100">
                  Pinned Signature Song
                </label>
                <select
                  value={draftPinnedId}
                  onChange={(e) => setDraftPinnedId(e.target.value)}
                  className="galaxy-input w-full rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="" className="bg-[#0d0826]">
                    — None pinned —
                  </option>
                  {tracks.map((t) => (
                    <option key={t.id} value={t.id} className="bg-[#0d0826]">
                      {t.title} — {t.artist}
                      {t.uploaderUsername.toLowerCase() === lowerUsername
                        ? ' (Your Upload)'
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              {saveError && (
                <p className="text-xs font-semibold text-rose-300">{saveError}</p>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-xl border border-purple-400/25 px-3 py-1.5 text-xs font-semibold text-purple-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Scrollable Profile Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
          {/* Stats Bar */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 p-3 text-center">
              <p className="text-lg font-extrabold text-white">
                {statsAndBadges.uploadedCount}
              </p>
              <p className="text-[11px] text-purple-300/80">Songs Uploaded</p>
            </div>
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 p-3 text-center">
              <p className="text-lg font-extrabold text-sky-300">
                {statsAndBadges.totalTrackLikes}
              </p>
              <p className="text-[11px] text-purple-300/80">Likes Received</p>
            </div>
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 p-3 text-center">
              <p className="text-lg font-extrabold text-purple-200">
                {statsAndBadges.publicPlaylistCount}
              </p>
              <p className="text-[11px] text-purple-300/80">Public Playlists</p>
            </div>
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 p-3 text-center">
              <p className="text-lg font-extrabold text-amber-300">
                {statsAndBadges.badges.length} / {ALL_COSMIC_BADGES.length}
              </p>
              <p className="text-[11px] text-purple-300/80">Cosmic Badges</p>
            </div>
          </div>

          {/* Unlockable Cosmic Badges Showcase */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="font-heading inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <Award className="h-4 w-4 text-amber-300" />
                Cosmic Badges
              </h3>
              <span className="text-[11px] text-purple-300/75">
                Hover any badge to view unlock criteria
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {ALL_COSMIC_BADGES.map((badge) => {
                const unlocked = earnedBadgeIds.has(badge.id);
                return (
                  <div
                    key={badge.id}
                    title={`${badge.title} — ${badge.description}${
                      unlocked ? ' (Unlocked!)' : ' (Locked)'
                    }`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                      unlocked
                        ? badge.bgClass
                        : 'border-purple-400/15 bg-[#0e0926]/60 text-purple-400/45 opacity-55 grayscale'
                    }`}
                  >
                    <span>{badge.icon}</span>
                    <span>{badge.title}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pinned Signature Song */}
          {pinnedTrack && (
            <div>
              <h3 className="font-heading mb-2 inline-flex items-center gap-1.5 text-sm font-bold text-amber-200">
                <Pin className="h-4 w-4 text-amber-300" />
                Signature Song
              </h3>
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-purple-600/15 to-sky-500/10 p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={
                      pinnedTrack.coverUrl ||
                      generateGalaxyCoverSvg(
                        `${pinnedTrack.id}:${pinnedTrack.title}:${pinnedTrack.uploaderUsername}`
                      )
                    }
                    alt={pinnedTrack.title}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">
                      {pinnedTrack.title}
                    </p>
                    <p className="truncate text-xs text-purple-200/85">
                      {pinnedTrack.artist} · {formatDuration(pinnedTrack.duration)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPlayTrack(pinnedTrack)}
                  className="galaxy-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>
                    {currentTrackId === pinnedTrack.id && isPlaying
                      ? 'Playing'
                      : 'Play'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Uploaded Songs */}
          <div>
            <h3 className="font-heading mb-2.5 inline-flex items-center gap-1.5 text-sm font-bold text-white">
              <Music2 className="h-4 w-4 text-sky-300" />
              Uploaded Songs ({uploadedTracks.length})
            </h3>
            {uploadedTracks.length === 0 ? (
              <p className="rounded-2xl border border-purple-400/15 bg-[#100a2a]/60 p-4 text-xs text-purple-300/75">
                @{displayUsername} hasn&apos;t uploaded any tracks yet.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {uploadedTracks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onPlayTrack(t)}
                    className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                      currentTrackId === t.id
                        ? 'border-sky-400/55 bg-sky-500/15'
                        : 'border-purple-400/20 bg-[#120c31]/80 hover:border-purple-300/45'
                    }`}
                  >
                    <img
                      src={
                        t.coverUrl ||
                        generateGalaxyCoverSvg(
                          `${t.id}:${t.title}:${t.uploaderUsername}`
                        )
                      }
                      alt={t.title}
                      className="h-11 w-11 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">
                        {t.title}
                      </p>
                      <p className="truncate text-[11px] text-purple-300/80">
                        {t.artist} · {formatDuration(t.duration)}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-200">
                      <Heart className="h-3 w-3 text-pink-300" />
                      {t.likes}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Public Playlists */}
          {publicPlaylists.length > 0 && (
            <div>
              <h3 className="font-heading mb-2.5 inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <ListMusic className="h-4 w-4 text-purple-300" />
                Public Playlists ({publicPlaylists.length})
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {publicPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectPlaylist(pl.id);
                    }}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-purple-400/20 bg-[#120c31]/80 p-3 text-left transition hover:border-sky-400/45"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {pl.name}
                      </p>
                      <p className="truncate text-[11px] text-purple-300/75">
                        {pl.trackIds.length} song{pl.trackIds.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Sparkles className="h-4 w-4 shrink-0 text-sky-300" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
