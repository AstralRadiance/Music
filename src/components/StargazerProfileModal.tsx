import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  ListMusic,
  Music2,
  Pause,
  Pin,
  Play,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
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
import { CompactTrackPicker } from './CompactTrackPicker';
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
  onChangePassword?: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
  onDeleteOwnAccount?: () => Promise<void>;
  onOpenAvatarSettings?: () => void;
  onClose: () => void;
}

const UPLOADS_PER_PAGE = 6;
type ProfileUploadSort = 'newest' | 'likes' | 'alphabetical';

const ACCOUNT_DELETION_PROMPTS: ReadonlyArray<{
  step: number;
  title: string;
  body: (username: string) => string;
  confirmLabel: string;
}> = [
  {
    step: 1,
    title: 'Confirmation 1 of 5',
    body: (u) =>
      `Are you sure you want to delete your account (@${u})?`,
    confirmLabel: "Yes, I'm Sure (1/5)",
  },
  {
    step: 2,
    title: 'Confirmation 2 of 5',
    body: () =>
      'Are you really sure? Every music track and cover image you uploaded will be permanently deleted.',
    confirmLabel: "Yes, I'm Really Sure (2/5)",
  },
  {
    step: 3,
    title: 'Confirmation 3 of 5',
    body: () =>
      'Are you still sure? All of your playlists, community posts, comments, and music requests will also be erased.',
    confirmLabel: 'Yes, Still Sure (3/5)',
  },
  {
    step: 4,
    title: 'Confirmation 4 of 5',
    body: (u) =>
      `Almost final check: are you sure? Your bio, badges, synced favourites, and any Developer Mode access saved to @${u} cannot be recovered.`,
    confirmLabel: 'Yes, Proceed to Final Check (4/5)',
  },
  {
    step: 5,
    title: 'Final Confirmation (5 of 5)',
    body: (u) =>
      `Last chance! Are you 100% certain you want to permanently delete @${u} right now? This cannot be undone.`,
    confirmLabel: 'Permanently Delete My Account (5/5)',
  },
];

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
  onChangePassword,
  onDeleteOwnAccount,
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

  const displayUsername =
    profileRecord?.username || cleanUsername || 'Stargazer';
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

  // Order tracks for Pin Anthem picker with user's own uploads first
  const pinCandidateTracks = useMemo(() => {
    const own = tracks.filter(
      (t) => t.uploaderUsername.trim().toLowerCase() === lowerUsername
    );
    const others = tracks.filter(
      (t) => t.uploaderUsername.trim().toLowerCase() !== lowerUsername
    );
    return [...own, ...others];
  }, [tracks, lowerUsername]);

  const publicPlaylists = useMemo(
    () =>
      playlists.filter(
        (p) =>
          p.isPublic && p.ownerUsername.trim().toLowerCase() === lowerUsername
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

  // Organized Profile View State + Uploaded Songs Pagination
  const [activeSection, setActiveSection] = useState<'uploads' | 'playlists'>(
    'uploads'
  );
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [uploadsPage, setUploadsPage] = useState(1);
  const [uploadQuery, setUploadQuery] = useState('');
  const [uploadSort, setUploadSort] = useState<ProfileUploadSort>('newest');

  useEffect(() => {
    setEditing(false);
    setDraftBio(effectiveBio);
    setDraftPinnedId(effectivePinnedId || '');
    setSaveError(null);
    setActiveSection('uploads');
    setUploadsPage(1);
    setUploadQuery('');
    setUploadSort('newest');
    setShowAllBadges(false);
  }, [open, lowerUsername, effectiveBio, effectivePinnedId]);

  useEffect(() => {
    setUploadsPage(1);
  }, [uploadQuery, uploadSort]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredUploadedTracks = useMemo(() => {
    const q = uploadQuery.trim().toLowerCase();
    const list = uploadedTracks.filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (uploadSort === 'likes') {
        return (
          b.likes - a.likes ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      if (uploadSort === 'alphabetical') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [uploadedTracks, uploadQuery, uploadSort]);

  const totalUploadPages = Math.max(
    1,
    Math.ceil(filteredUploadedTracks.length / UPLOADS_PER_PAGE)
  );
  const safeUploadsPage = Math.min(uploadsPage, totalUploadPages);
  const paginatedUploads = useMemo(() => {
    const start = (safeUploadsPage - 1) * UPLOADS_PER_PAGE;
    return filteredUploadedTracks.slice(start, start + UPLOADS_PER_PAGE);
  }, [filteredUploadedTracks, safeUploadsPage]);

  const visiblePageNumbers = useMemo(() => {
    if (totalUploadPages <= 5) {
      return Array.from({ length: totalUploadPages }, (_, i) => i + 1);
    }
    const pages = new Set<number>([
      1,
      totalUploadPages,
      safeUploadsPage,
      Math.max(1, safeUploadsPage - 1),
      Math.min(totalUploadPages, safeUploadsPage + 1),
    ]);
    return Array.from(pages).sort((a, b) => a - b);
  }, [totalUploadPages, safeUploadsPage]);

  // Change Password state (for own profile)
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // 5-Step Manual Account Deletion state (at the bottom of own bio)
  const [deleteConfirmStep, setDeleteConfirmStep] = useState<number>(0);
  const [deletingOwnAccount, setDeletingOwnAccount] = useState(false);
  const [deleteOwnError, setDeleteOwnError] = useState<string | null>(null);

  useEffect(() => {
    setPasswordPanelOpen(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowPasswords(false);
    setPasswordError(null);
    setPasswordSuccess(null);
    setDeleteConfirmStep(0);
    setDeletingOwnAccount(false);
    setDeleteOwnError(null);
  }, [open, lowerUsername]);

  if (!open || !cleanUsername) return null;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangePassword) return;
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (!newPassword) {
      setPasswordError('Please enter a new password.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('Please choose a new password different from your current one.');
      return;
    }

    setChangingPassword(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordSuccess('Your password has been updated!');
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Could not change password.'
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleAdvanceDeleteConfirmation = async () => {
    if (!onDeleteOwnAccount) return;
    setDeleteOwnError(null);

    if (deleteConfirmStep < 5) {
      setDeleteConfirmStep((prev) => prev + 1);
      return;
    }

    setDeletingOwnAccount(true);
    try {
      await onDeleteOwnAccount();
      setDeleteConfirmStep(0);
      onClose();
    } catch (err) {
      setDeleteOwnError(
        err instanceof Error ? err.message : 'Could not delete account.'
      );
      setDeletingOwnAccount(false);
    }
  };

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
  const badgesToDisplay = showAllBadges
    ? ALL_COSMIC_BADGES
    : ALL_COSMIC_BADGES.filter((b) => earnedBadgeIds.has(b.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="galaxy-glass relative flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-purple-400/35 shadow-[0_0_70px_rgba(88,28,135,0.65)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cosmic Header Banner */}
        <div className="relative border-b border-purple-400/20 bg-gradient-to-r from-purple-900/55 via-indigo-900/45 to-sky-900/45 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <div className="relative shrink-0">
                <UserAvatar
                  username={displayUsername}
                  avatarUrl={avatarSrc}
                  sizeClass="h-14 w-14 text-xl sm:h-18 sm:w-18 sm:text-2xl"
                  className="rounded-2xl shadow-xl ring-2 ring-sky-400/50"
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

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading truncate text-lg font-extrabold text-white sm:text-2xl">
                    @{displayUsername}
                  </h2>
                  {isOwnProfile && (
                    <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                      You
                    </span>
                  )}
                </div>

                {profileRecord?.createdAt && (
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-purple-200/75">
                    <Calendar className="h-3 w-3 text-purple-300" />
                    Joined{' '}
                    {new Date(profileRecord.createdAt).toLocaleDateString(
                      undefined,
                      { year: 'numeric', month: 'short', day: 'numeric' }
                    )}
                  </p>
                )}

                {!editing && (
                  <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-purple-100/90">
                    {effectiveBio ||
                      (isOwnProfile
                        ? 'Add a cosmic bio and pin your Signature Song so fellow stargazers know your sound!'
                        : 'Exploring the Astral Radiance galaxy.')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyProfileLink}
                className="inline-flex items-center gap-1 rounded-xl border border-purple-300/30 bg-[#120c31]/80 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:border-sky-400/50 hover:text-white"
                title="Copy shareable profile link"
              >
                {copiedProfileLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                    <span className="text-emerald-200">Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Share</span>
                  </>
                )}
              </button>

              {isOwnProfile && !editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-400/45 bg-sky-500/20 px-2.5 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/30"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Bio</span>
                </button>
              )}

              {isOwnProfile && onChangePassword && (
                <button
                  type="button"
                  onClick={() => {
                    setPasswordPanelOpen((v) => !v);
                    setPasswordError(null);
                    setPasswordSuccess(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                    passwordPanelOpen
                      ? 'border-amber-400/55 bg-amber-500/25 text-amber-100'
                      : 'border-purple-400/35 bg-[#120b30]/80 text-purple-100 hover:border-amber-400/45 hover:text-white'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden sm:inline">Password</span>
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
              className="mt-3.5 space-y-3 rounded-2xl border border-sky-400/30 bg-[#0d0826]/95 p-3.5"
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
                  className="galaxy-input w-full rounded-xl px-3 py-2 text-base text-white sm:text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-purple-100">
                  Pinned Signature Song
                </label>
                <CompactTrackPicker
                  tracks={pinCandidateTracks}
                  value={draftPinnedId}
                  onChange={setDraftPinnedId}
                  placeholder="Choose a Signature Song to pin..."
                  emptyOptionLabel="— None pinned —"
                  ariaLabel="Pinned Signature Song"
                />
              </div>

              {saveError && (
                <p className="text-xs font-semibold text-rose-300">
                  {saveError}
                </p>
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
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:space-y-5 sm:p-6">
          {/* Compact Stats Strip */}
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 px-2 py-2.5 text-center">
              <p className="text-base font-extrabold text-white sm:text-lg">
                {statsAndBadges.uploadedCount}
              </p>
              <p className="truncate text-[10px] text-purple-300/80 sm:text-[11px]">
                Uploads
              </p>
            </div>
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 px-2 py-2.5 text-center">
              <p className="text-base font-extrabold text-sky-300 sm:text-lg">
                {statsAndBadges.totalTrackLikes}
              </p>
              <p className="truncate text-[10px] text-purple-300/80 sm:text-[11px]">
                Likes
              </p>
            </div>
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 px-2 py-2.5 text-center">
              <p className="text-base font-extrabold text-purple-200 sm:text-lg">
                {statsAndBadges.publicPlaylistCount}
              </p>
              <p className="truncate text-[10px] text-purple-300/80 sm:text-[11px]">
                Playlists
              </p>
            </div>
            <div className="rounded-2xl border border-purple-400/20 bg-[#120c31]/80 px-2 py-2.5 text-center">
              <p className="text-base font-extrabold text-amber-300 sm:text-lg">
                {statsAndBadges.badges.length}/{ALL_COSMIC_BADGES.length}
              </p>
              <p className="truncate text-[10px] text-purple-300/80 sm:text-[11px]">
                Badges
              </p>
            </div>
          </div>

          {/* Compact Cosmic Badges Bar */}
          <div className="rounded-2xl border border-purple-400/15 bg-[#100a2a]/65 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-heading inline-flex items-center gap-1.5 text-xs font-bold text-white sm:text-sm">
                <Award className="h-4 w-4 text-amber-300" />
                <span>Cosmic Badges</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAllBadges((v) => !v)}
                className="text-[11px] font-semibold text-sky-300 hover:text-white"
              >
                {showAllBadges
                  ? 'Show Unlocked Only'
                  : `View All (${ALL_COSMIC_BADGES.length})`}
              </button>
            </div>

            {badgesToDisplay.length === 0 ? (
              <p className="text-[11px] text-purple-300/75">
                No badges unlocked yet — tap &ldquo;View All&rdquo; to see how to earn them!
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {badgesToDisplay.map((badge) => {
                  const unlocked = earnedBadgeIds.has(badge.id);
                  return (
                    <div
                      key={badge.id}
                      title={`${badge.title} — ${badge.description}${
                        unlocked ? ' (Unlocked!)' : ' (Locked)'
                      }`}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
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
            )}
          </div>

          {/* Pinned Signature Song */}
          {pinnedTrack && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/10 via-purple-600/15 to-sky-500/10 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={
                    pinnedTrack.coverUrl ||
                    generateGalaxyCoverSvg(
                      `${pinnedTrack.id}:${pinnedTrack.title}:${pinnedTrack.uploaderUsername}`
                    )
                  }
                  alt={pinnedTrack.title}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    <Pin className="h-3 w-3 text-amber-300" />
                    Signature Song
                  </span>
                  <p className="truncate text-xs font-bold text-white sm:text-sm">
                    {pinnedTrack.title}
                  </p>
                  <p className="truncate text-[11px] text-purple-200/85">
                    {pinnedTrack.artist} · {formatDuration(pinnedTrack.duration)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlayTrack(pinnedTrack)}
                className="galaxy-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
              >
                {currentTrackId === pinnedTrack.id && isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    <span>Playing</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Segmented Section Tabs: Uploaded Songs (Paginated) vs Public Playlists */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-400/15 pb-2.5">
              <div className="inline-flex rounded-xl border border-purple-400/25 bg-[#0c0824]/90 p-1">
                <button
                  type="button"
                  onClick={() => setActiveSection('uploads')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    activeSection === 'uploads'
                      ? 'bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow'
                      : 'text-purple-200/75 hover:text-white'
                  }`}
                >
                  <Music2 className="h-3.5 w-3.5" />
                  <span>Uploaded Songs ({uploadedTracks.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('playlists')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    activeSection === 'playlists'
                      ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow'
                      : 'text-purple-200/75 hover:text-white'
                  }`}
                >
                  <ListMusic className="h-3.5 w-3.5" />
                  <span>Playlists ({publicPlaylists.length})</span>
                </button>
              </div>

              {activeSection === 'uploads' && uploadedTracks.length > UPLOADS_PER_PAGE && (
                <div className="flex items-center gap-1 rounded-xl border border-purple-400/20 bg-[#0c0824]/85 p-0.5 text-[11px]">
                  {(
                    [
                      ['newest', 'Newest'],
                      ['likes', 'Top'],
                      ['alphabetical', 'A–Z'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setUploadSort(key)}
                      className={`rounded-lg px-2 py-1 font-semibold transition ${
                        uploadSort === key
                          ? 'bg-sky-500/25 text-sky-100'
                          : 'text-purple-300/75 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeSection === 'uploads' ? (
              <div className="space-y-3">
                {/* Inline Search Filter for Larger Upload Catalogs */}
                {uploadedTracks.length > UPLOADS_PER_PAGE && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/65" />
                    <input
                      type="text"
                      value={uploadQuery}
                      onChange={(e) => setUploadQuery(e.target.value)}
                      placeholder={`Filter @${displayUsername}'s ${uploadedTracks.length} uploaded songs...`}
                      className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 py-1.5 pl-8 pr-8 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                    />
                    {uploadQuery && (
                      <button
                        type="button"
                        onClick={() => setUploadQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-300/70 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {uploadedTracks.length === 0 ? (
                  <p className="rounded-2xl border border-purple-400/15 bg-[#100a2a]/60 p-4 text-xs text-purple-300/75">
                    @{displayUsername} hasn&apos;t uploaded any tracks yet.
                  </p>
                ) : paginatedUploads.length === 0 ? (
                  <p className="rounded-2xl border border-purple-400/15 bg-[#100a2a]/60 p-4 text-xs text-purple-300/75">
                    No uploaded songs match &ldquo;{uploadQuery}&rdquo;.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {paginatedUploads.map((t) => {
                        const active = currentTrackId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onPlayTrack(t)}
                            className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition ${
                              active
                                ? 'border-sky-400/55 bg-sky-500/15'
                                : 'border-purple-400/20 bg-[#120c31]/80 hover:border-purple-300/45'
                            }`}
                          >
                            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl">
                              <img
                                src={
                                  t.coverUrl ||
                                  generateGalaxyCoverSvg(
                                    `${t.id}:${t.title}:${t.uploaderUsername}`
                                  )
                                }
                                alt={t.title}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                                {active && isPlaying ? (
                                  <Pause className="h-3.5 w-3.5 fill-current text-sky-300" />
                                ) : (
                                  <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                                )}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-white">
                                {t.title}
                              </p>
                              <p className="truncate text-[11px] text-purple-300/80">
                                {t.artist} · {formatDuration(t.duration)}
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-sky-200">
                              <Heart className="h-3 w-3 text-pink-300" />
                              {t.likes}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Uploaded Songs Pages Bar */}
                    {totalUploadPages > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-400/15 bg-[#0c0824]/75 px-3 py-2">
                        <span className="text-[11px] text-purple-200/80">
                          Showing{' '}
                          <strong className="text-white">
                            {(safeUploadsPage - 1) * UPLOADS_PER_PAGE + 1}–
                            {Math.min(
                              safeUploadsPage * UPLOADS_PER_PAGE,
                              filteredUploadedTracks.length
                            )}
                          </strong>{' '}
                          of{' '}
                          <strong className="text-white">
                            {filteredUploadedTracks.length}
                          </strong>
                        </span>

                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={safeUploadsPage <= 1}
                            onClick={() =>
                              setUploadsPage((p) => Math.max(1, p - 1))
                            }
                            aria-label="Previous uploads page"
                            className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-purple-400/25 bg-[#140e36] px-2 text-[11px] font-semibold text-purple-100 hover:border-sky-400/50 disabled:opacity-35"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            <span>Prev</span>
                          </button>

                          {visiblePageNumbers.map((pageNum, i) => {
                            const prevNum = visiblePageNumbers[i - 1];
                            const showGap = prevNum && pageNum - prevNum > 1;
                            return (
                              <React.Fragment key={pageNum}>
                                {showGap && (
                                  <span className="px-1 text-[11px] text-purple-300/60">
                                    …
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setUploadsPage(pageNum)}
                                  aria-label={`Uploads page ${pageNum}`}
                                  aria-current={
                                    safeUploadsPage === pageNum
                                      ? 'page'
                                      : undefined
                                  }
                                  className={`h-7 min-w-7 rounded-lg border px-2 text-[11px] font-bold transition ${
                                    safeUploadsPage === pageNum
                                      ? 'border-sky-400/65 bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow'
                                      : 'border-purple-400/20 bg-[#120c31] text-purple-200 hover:border-purple-300/45 hover:text-white'
                                  }`}
                                >
                                  {pageNum}
                                </button>
                              </React.Fragment>
                            );
                          })}

                          <button
                            type="button"
                            disabled={safeUploadsPage >= totalUploadPages}
                            onClick={() =>
                              setUploadsPage((p) =>
                                Math.min(totalUploadPages, p + 1)
                              )
                            }
                            aria-label="Next uploads page"
                            className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-purple-400/25 bg-[#140e36] px-2 text-[11px] font-semibold text-purple-100 hover:border-sky-400/50 disabled:opacity-35"
                          >
                            <span>Next</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : publicPlaylists.length === 0 ? (
              <p className="rounded-2xl border border-purple-400/15 bg-[#100a2a]/60 p-4 text-xs text-purple-300/75">
                @{displayUsername} hasn&apos;t published any public playlists yet.
              </p>
            ) : (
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
                        {pl.trackIds.length} song
                        {pl.trackIds.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Sparkles className="h-4 w-4 shrink-0 text-sky-300" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Own Account Security (Change Password) & Bottom-of-Bio 5-Step Manual Account Deletion */}
          {isOwnProfile && (onChangePassword || onDeleteOwnAccount) && (
            <div className="space-y-3 border-t border-purple-400/20 pt-4">
              {currentUser?.isDeveloper && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-400/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" />
                    <span>
                      Developer Mode is saved to <strong>@{displayUsername}</strong> across all devices
                    </span>
                  </span>
                </div>
              )}

              {/* Change Password Section */}
              {onChangePassword && (
                <div className="rounded-2xl border border-purple-400/20 bg-[#100a2a]/75 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-amber-300" />
                      <div>
                        <h3 className="font-heading text-xs font-bold text-white sm:text-sm">
                          Account Password
                        </h3>
                        <p className="text-[11px] text-purple-300/75">
                          Update the password used to sign into @{displayUsername} on any device.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPasswordPanelOpen((v) => !v);
                        setPasswordError(null);
                        setPasswordSuccess(null);
                      }}
                      className="rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/25"
                    >
                      {passwordPanelOpen ? 'Close' : 'Change Password'}
                    </button>
                  </div>

                  {passwordSuccess && !passwordPanelOpen && (
                    <div className="mt-2.5 rounded-xl border border-emerald-400/35 bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200">
                      {passwordSuccess}
                    </div>
                  )}

                  {passwordPanelOpen && (
                    <form
                      onSubmit={handlePasswordSubmit}
                      className="mt-3 space-y-2.5 border-t border-purple-400/15 pt-3"
                    >
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-purple-100">
                            Current Password
                          </label>
                          <input
                            type={showPasswords ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Current password"
                            className="galaxy-input w-full rounded-xl px-3 py-2 text-base text-white sm:text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-purple-100">
                            New Password
                          </label>
                          <input
                            type={showPasswords ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="New password"
                            className="galaxy-input w-full rounded-xl px-3 py-2 text-base text-white sm:text-xs"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-purple-100">
                            Confirm New Password
                          </label>
                          <input
                            type={showPasswords ? 'text' : 'password'}
                            required
                            autoComplete="new-password"
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            placeholder="Confirm new password"
                            className="galaxy-input w-full rounded-xl px-3 py-2 text-base text-white sm:text-xs"
                          />
                        </div>
                      </div>

                      {passwordError && (
                        <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs font-semibold text-rose-200">
                          {passwordError}
                        </div>
                      )}

                      {passwordSuccess && (
                        <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-200">
                          {passwordSuccess}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setShowPasswords((v) => !v)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-purple-300/85 hover:text-white"
                        >
                          {showPasswords ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>Hide passwords</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>Show passwords</span>
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPasswordPanelOpen(false);
                              setPasswordError(null);
                            }}
                            className="rounded-xl border border-purple-400/25 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={changingPassword}
                            className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>
                              {changingPassword ? 'Updating...' : 'Save New Password'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* Bottom-of-Bio Manual Account Deletion (5 Separate Confirmations) */}
              {onDeleteOwnAccount && (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-950/25 p-3.5">
                  {deleteConfirmStep === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <h3 className="font-heading inline-flex items-center gap-1.5 text-xs font-bold text-rose-200 sm:text-sm">
                          <Trash2 className="h-3.5 w-3.5 text-rose-300" />
                          <span>Manual Account Deletion</span>
                        </h3>
                        <p className="text-[11px] text-rose-200/75">
                          Permanently delete @{displayUsername} and all uploaded songs, playlists, and posts (requires 5 separate confirmations).
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setDeleteOwnError(null);
                          setDeleteConfirmStep(1);
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete My Account</span>
                      </button>
                    </div>
                  ) : (
                    (() => {
                      const promptInfo =
                        ACCOUNT_DELETION_PROMPTS[
                          Math.min(
                            ACCOUNT_DELETION_PROMPTS.length - 1,
                            Math.max(0, deleteConfirmStep - 1)
                          )
                        ];
                      return (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-200">
                              <AlertTriangle className="h-4 w-4 text-amber-300" />
                              <span>{promptInfo.title}</span>
                            </span>

                            <div
                              className="flex items-center gap-1"
                              aria-label={`Confirmation step ${deleteConfirmStep} of 5`}
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <span
                                  key={n}
                                  className={`h-2 w-5 rounded-full transition ${
                                    n <= deleteConfirmStep
                                      ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.75)]'
                                      : 'bg-rose-950/80 ring-1 ring-rose-400/25'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>

                          <p className="text-xs font-medium leading-relaxed text-rose-100">
                            {promptInfo.body(displayUsername)}
                          </p>

                          {deleteOwnError && (
                            <div className="rounded-xl border border-rose-400/50 bg-rose-950/80 px-3 py-2 text-xs font-semibold text-rose-200">
                              {deleteOwnError}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={deletingOwnAccount}
                              onClick={() => {
                                setDeleteConfirmStep(0);
                                setDeleteOwnError(null);
                              }}
                              className="rounded-xl border border-purple-300/30 bg-[#120b2e] px-3.5 py-1.5 text-xs font-semibold text-purple-100 hover:bg-purple-500/20 disabled:opacity-50"
                            >
                              Cancel &amp; Keep Account
                            </button>

                            <button
                              type="button"
                              disabled={deletingOwnAccount}
                              onClick={handleAdvanceDeleteConfirmation}
                              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white transition disabled:opacity-50 ${
                                deleteConfirmStep === 5
                                  ? 'bg-gradient-to-r from-rose-600 to-red-600 shadow-lg shadow-rose-900/50 hover:from-rose-500 hover:to-red-500'
                                  : 'border border-rose-400/55 bg-rose-600/80 hover:bg-rose-500'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>
                                {deletingOwnAccount
                                  ? 'Deleting Account...'
                                  : promptInfo.confirmLabel}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
