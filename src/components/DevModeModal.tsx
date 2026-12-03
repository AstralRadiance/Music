import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Cloud,
  Copy,
  Database,
  Disc3,
  Eye,
  EyeOff,
  HardDrive,
  ListMusic,
  ListPlus,
  Lock,
  MessageSquare,
  Pencil,
  Pin,
  Radio,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import supabaseSchemaSql from '../../supabase/schema.sql?raw';
import {
  BackendStorageStats,
  CloudConfig,
  CommunityPost,
  MusicRequest,
  Playlist,
  PublicUserProfile,
  StorageMode,
  Track,
  User,
} from '../types';
import {
  formatFileSize,
  formatRelativeDate,
} from '../utils/galaxyArt';
import { UserAvatar } from './UserAvatar';
import { getSavedCloudConfig } from '../services/storageAdapter';

interface DevModeModalProps {
  isOpen: boolean;
  isDevMode: boolean;
  storageMode: StorageMode;
  currentUser: User | null;
  tracks: Track[];
  playlists: Playlist[];
  posts: CommunityPost[];
  requests: MusicRequest[];
  publicProfiles?: PublicUserProfile[];
  registeredUsers: User[];
  loadingUsers: boolean;
  storageStats: BackendStorageStats | null;
  loadingStorageStats: boolean;
  onRefreshUsers: () => Promise<void>;
  onRefreshStorageStats: () => Promise<void>;
  onFilterByUploader: (username: string) => void;
  onOpenUserProfile?: (username: string) => void;
  onOpenAuth?: () => void;
  onClose: () => void;
  onUnlockDevMode: (passcode: string) => Promise<boolean>;
  onLockDevMode: () => void | Promise<void>;
  onEditTrackAsDev: (track: Track) => void;
  onDeleteTrackAsDev: (trackId: string) => Promise<void>;
  onToggleTrackGlobalStreamAsDev: (track: Track) => Promise<void>;
  onDeleteUserAsDev: (user: User) => Promise<void>;
  onRestoreStarterTracks?: () => Promise<void>;
  onApplyCloudConfig: (config: CloudConfig | null) => Promise<void>;
}

export const DevModeModal: React.FC<DevModeModalProps> = ({
  isOpen,
  isDevMode,
  storageMode,
  currentUser,
  tracks,
  playlists,
  posts,
  requests,
  publicProfiles = [],
  registeredUsers,
  loadingUsers,
  storageStats,
  loadingStorageStats,
  onRefreshUsers,
  onRefreshStorageStats,
  onFilterByUploader,
  onOpenUserProfile,
  onOpenAuth,
  onClose,
  onUnlockDevMode,
  onLockDevMode,
  onEditTrackAsDev,
  onDeleteTrackAsDev,
  onToggleTrackGlobalStreamAsDev,
  onDeleteUserAsDev,
  onRestoreStarterTracks,
  onApplyCloudConfig,
}) => {
  const existingCloud = getSavedCloudConfig();
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [tab, setTab] = useState<'moderation' | 'users' | 'cloud'>('moderation');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingStreamId, setTogglingStreamId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');

  const [supabaseUrl, setSupabaseUrl] = useState(existingCloud?.supabaseUrl || '');
  const [supabaseKey, setSupabaseKey] = useState(existingCloud?.supabaseAnonKey || '');
  const [copiedSql, setCopiedSql] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);

  // Refresh registered users & backend storage stats automatically whenever Dev Mode modal opens
  useEffect(() => {
    if (isOpen && isDevMode) {
      onRefreshUsers().catch(() => {});
      onRefreshStorageStats().catch(() => {});
    }
  }, [isOpen, isDevMode, onRefreshUsers, onRefreshStorageStats]);

  // Per-user activity counts (uploads, playlists, community posts, music requests)
  const userStatsMap = useMemo(() => {
    const map = new Map<
      string,
      { tracks: number; playlists: number; posts: number; requests: number }
    >();
    const ensure = (uid: string) => {
      let entry = map.get(uid);
      if (!entry) {
        entry = { tracks: 0, playlists: 0, posts: 0, requests: 0 };
        map.set(uid, entry);
      }
      return entry;
    };
    for (const t of tracks) ensure(t.uploaderId).tracks++;
    for (const p of playlists) ensure(p.ownerId).playlists++;
    for (const post of posts) ensure(post.authorId).posts++;
    for (const r of requests) ensure(r.requesterId).requests++;
    return map;
  }, [tracks, playlists, posts, requests]);

  const publicProfileByUserId = useMemo(() => {
    const map = new Map<string, PublicUserProfile>();
    for (const p of publicProfiles) {
      map.set(p.id, p);
      map.set(`uname:${p.username.toLowerCase()}`, p);
    }
    return map;
  }, [publicProfiles]);

  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const resolveUserBio = (u: User): string => {
    if (typeof u.bio === 'string' && u.bio.trim().length > 0) {
      return u.bio.trim();
    }
    const fallback =
      publicProfileByUserId.get(u.id) ||
      publicProfileByUserId.get(`uname:${u.username.toLowerCase()}`);
    return (fallback?.bio || '').trim();
  };

  const resolveUserPinnedTrackId = (u: User): string | undefined => {
    if (u.pinnedTrackId) return u.pinnedTrackId;
    const fallback =
      publicProfileByUserId.get(u.id) ||
      publicProfileByUserId.get(`uname:${u.username.toLowerCase()}`);
    return fallback?.pinnedTrackId;
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase().replace(/^@/, '');
    if (!q) return registeredUsers;
    return registeredUsers.filter((u) => {
      const bio = resolveUserBio(u).toLowerCase();
      return (
        u.username.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        bio.includes(q)
      );
    });
  }, [registeredUsers, userSearch, publicProfileByUserId]);

  if (!isOpen) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setUnlockError(
        'Please sign in to your account first so Developer Mode can be saved across your devices.'
      );
      return;
    }
    setVerifying(true);
    setUnlockError(null);
    try {
      const ok = await onUnlockDevMode(passcodeInput);
      if (!ok) {
        setUnlockError('Invalid Developer Passcode. Access denied.');
      } else {
        setPasscodeInput('');
      }
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : 'Invalid Developer Passcode. Access denied.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(supabaseSchemaSql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleSaveCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    setCloudStatus('Connecting...');
    try {
      if (!supabaseUrl.trim() || !supabaseKey.trim()) {
        await onApplyCloudConfig(null);
        setCloudStatus('Cleared custom cloud credentials.');
      } else {
        await onApplyCloudConfig({
          supabaseUrl: supabaseUrl.trim(),
          supabaseAnonKey: supabaseKey.trim(),
        });
        setCloudStatus('Connected! Reloaded storage adapter.');
      }
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'Connection failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl p-5 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close developer modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        {!isDevMode ? (
          <div>
            <div className="mb-5 flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/25 to-purple-500/35 ring-1 ring-amber-300/35">
                <Shield className="h-5 w-5 text-amber-200" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
                  Account-Linked Developer Mode
                </h2>
                <p className="text-xs text-purple-200/75">
                  Developer Mode is bound to your user account and automatically stays unlocked across every device whenever you sign into that account.
                </p>
              </div>
            </div>

            {!currentUser ? (
              <div className="space-y-4 rounded-2xl border border-sky-400/30 bg-[#0c0824]/90 p-4">
                <p className="text-xs leading-relaxed text-purple-100/90">
                  Sign in to the account you want to grant Developer Mode to. Once unlocked with your Developer Passcode, your developer access saves directly to that account across all devices!
                </p>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="galaxy-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white"
                  >
                    <UserIcon className="h-4 w-4" />
                    <span>Sign In or Create Account</span>
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleUnlock} className="space-y-4">
                <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100">
                  Linking Developer Mode to{' '}
                  <strong className="text-white">@{currentUser.username}</strong> — once unlocked, signing into{' '}
                  <strong className="text-white">@{currentUser.username}</strong> on any phone, tablet, or computer restores Developer Mode automatically.
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-purple-100">
                    Secret Developer Passcode
                  </label>
                  <div className="relative">
                    <input
                      type={showPasscode ? 'text' : 'password'}
                      required
                      autoFocus
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Enter secret developer passcode..."
                      className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] py-2.5 pl-3.5 pr-10 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-300/60 hover:text-white"
                    >
                      {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {unlockError && (
                  <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                    {unlockError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={verifying}
                  className="galaxy-btn-primary w-full rounded-xl py-3 text-sm font-bold text-white"
                >
                  {verifying
                    ? 'Verifying & Saving to Account...'
                    : `Unlock & Save Dev Mode to @${currentUser.username}`}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-400/15 pb-4 pr-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/20 ring-1 ring-sky-400/50">
                  <ShieldCheck className="h-5 w-5 text-sky-300" />
                </div>
                <div>
                  <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
                    Developer Moderation Console
                  </h2>
                  <p className="text-xs text-sky-200/80">
                    Saved to{' '}
                    <span className="font-bold text-white">
                      @{currentUser?.username || 'Developer'}
                    </span>{' '}
                    across devices · Backend:{' '}
                    <span className="font-semibold uppercase">{storageMode}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onLockDevMode()}
                title="Remove Developer Mode from this account across devices"
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Remove Dev from Account</span>
              </button>
            </div>

            {/* Live Backend Storage Space Remaining Gauge */}
            <div className="rounded-2xl border border-sky-400/25 bg-[#0a0720]/90 p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-sky-300" />
                  <span className="text-xs font-bold text-white sm:text-sm">
                    Backend Storage Space Left
                  </span>
                  {storageStats && (
                    <span className="rounded-full border border-purple-400/25 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200">
                      {storageStats.quotaLabel}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onRefreshStorageStats()}
                  disabled={loadingStorageStats}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingStorageStats ? 'animate-spin' : ''}`}
                  />
                  <span>Refresh Space</span>
                </button>
              </div>

              {storageStats ? (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="text-base font-bold text-emerald-300 sm:text-lg">
                      {formatFileSize(storageStats.remainingBytes)} Free
                    </span>
                    <span className="text-purple-200/85">
                      Used <strong>{formatFileSize(storageStats.totalUsedBytes)}</strong> of{' '}
                      <strong>{formatFileSize(storageStats.totalQuotaBytes)}</strong> (
                      {storageStats.usedPercent}%)
                    </span>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-purple-950/90 ring-1 ring-purple-400/20">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        storageStats.usedPercent >= 90
                          ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                          : storageStats.usedPercent >= 75
                          ? 'bg-gradient-to-r from-sky-400 to-amber-400'
                          : 'bg-gradient-to-r from-emerald-400 via-sky-400 to-purple-500'
                      }`}
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(storageStats.totalUsedBytes > 0 ? 2 : 0, storageStats.usedPercent)
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-purple-200/85">
                    <span className="rounded-lg border border-purple-400/20 bg-purple-500/10 px-2.5 py-1">
                      MP3 Audio: <strong>{formatFileSize(storageStats.audioBytes)}</strong> (
                      {storageStats.trackCount} tracks)
                    </span>
                    <span className="rounded-lg border border-purple-400/20 bg-purple-500/10 px-2.5 py-1">
                      Cover Art: <strong>{formatFileSize(storageStats.coverBytes)}</strong>
                    </span>
                    {storageStats.databaseBytes !== null && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-purple-400/20 bg-purple-500/10 px-2.5 py-1">
                        <Database className="h-3 w-3 text-indigo-300" />
                        DB:{' '}
                        <strong>
                          {formatFileSize(storageStats.databaseBytes)}
                          {storageStats.databaseQuotaBytes
                            ? ` / ${formatFileSize(storageStats.databaseQuotaBytes)}`
                            : ''}
                        </strong>
                      </span>
                    )}
                    <span className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-emerald-200">
                      Est. room: <strong>~{storageStats.estimatedSongsRemaining.toLocaleString()}</strong>{' '}
                      more compressed 96 kbps songs
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-purple-300/70">
                  {loadingStorageStats
                    ? 'Calculating backend storage usage & remaining capacity...'
                    : 'Storage telemetry unavailable.'}
                </p>
              )}
            </div>

            {/* Console Tabs: All Music | Registered Users | Supabase Sync */}
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-purple-400/20 bg-[#0c0824] p-1">
              <button
                type="button"
                onClick={() => setTab('moderation')}
                className={`rounded-xl px-2 py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === 'moderation'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
                    : 'text-purple-200/75 hover:text-white'
                }`}
              >
                All Music ({tracks.length})
              </button>

              <button
                type="button"
                onClick={() => setTab('users')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === 'users'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
                    : 'text-purple-200/75 hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>Users ({registeredUsers.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('cloud')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === 'cloud'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
                    : 'text-purple-200/75 hover:text-white'
                }`}
              >
                <Cloud className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>Supabase Sync</span>
              </button>
            </div>

            {tab === 'moderation' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-purple-200/75">
                  <span>
                    Freely edit or delete any music track below regardless of uploader.
                  </span>
                  {storageMode === 'local' && onRestoreStarterTracks && (
                    <button
                      type="button"
                      onClick={onRestoreStarterTracks}
                      className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Restore Starter Demo Tracks
                    </button>
                  )}
                </div>

                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {tracks.length === 0 ? (
                    <p className="rounded-2xl border border-purple-400/15 bg-[#0c0824]/60 py-8 text-center text-xs text-purple-300/70">
                      No music files exist on the page right now.
                    </p>
                  ) : (
                    tracks.map((track) => (
                      <div
                        key={track.id}
                        className="flex flex-col justify-between gap-2.5 rounded-2xl border border-purple-400/20 bg-[#0e0928]/85 px-3.5 py-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="line-clamp-1 text-sm font-semibold text-white">
                              {track.title}
                            </p>
                            {track.excludeFromGlobalStream && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                                <Ban className="h-2.5 w-2.5" />
                                Off Global Stream
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-purple-300/75">
                            {track.artist} · @{track.uploaderUsername} · {track.genre} ·{' '}
                            {formatFileSize(track.fileSize)}
                          </p>
                        </div>

                        <div className="flex flex-wrap shrink-0 items-center gap-1.5 sm:gap-2">
                          <button
                            type="button"
                            disabled={togglingStreamId === track.id}
                            onClick={async () => {
                              setTogglingStreamId(track.id);
                              try {
                                await onToggleTrackGlobalStreamAsDev(track);
                              } finally {
                                setTogglingStreamId(null);
                              }
                            }}
                            title={
                              track.excludeFromGlobalStream
                                ? 'Currently hidden from Global Live Stream — click to allow on Global Stream'
                                : 'Click to make this song never appear on the Global Live Stream'
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                              track.excludeFromGlobalStream
                                ? 'border-amber-400/45 bg-amber-500/20 text-amber-100 hover:bg-amber-500/35'
                                : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                            }`}
                          >
                            {track.excludeFromGlobalStream ? (
                              <>
                                <Ban className="h-3.5 w-3.5 text-amber-300" />
                                <span>
                                  {togglingStreamId === track.id
                                    ? '...'
                                    : 'Off Global'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Radio className="h-3.5 w-3.5 text-emerald-300" />
                                <span>
                                  {togglingStreamId === track.id
                                    ? '...'
                                    : 'On Global'}
                                </span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onEditTrackAsDev(track);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/35"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={deletingId === track.id}
                            onClick={async () => {
                              setDeletingId(track.id);
                              try {
                                await onDeleteTrackAsDev(track.id);
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/35 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{deletingId === track.id ? '...' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : tab === 'users' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-400/20 bg-[#0c0824]/75 px-3.5 py-2.5 text-xs text-purple-200/85">
                  <span>
                    {storageMode === 'local'
                      ? 'Showing accounts registered in this browser’s local storage. Connect Supabase Sync to share one global user list across all devices.'
                      : `Showing all globally registered user accounts (${registeredUsers.length} total).`}
                  </span>

                  <button
                    type="button"
                    onClick={() => onRefreshUsers()}
                    disabled={loadingUsers}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingUsers ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {/* Search Registered Users */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search registered users by @username, bio text, or ID..."
                    aria-label="Search registered users"
                    className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] py-2 pl-8 pr-8 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                  />
                  {userSearch && (
                    <button
                      type="button"
                      onClick={() => setUserSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-300/60 hover:text-white"
                      aria-label="Clear user search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Registered Users List (with Existing User Bios) */}
                <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
                  {loadingUsers && registeredUsers.length === 0 ? (
                    <p className="rounded-2xl border border-purple-400/15 bg-[#0c0824]/60 py-8 text-center text-xs text-purple-300/70">
                      Loading registered accounts...
                    </p>
                  ) : filteredUsers.length === 0 ? (
                    <p className="rounded-2xl border border-purple-400/15 bg-[#0c0824]/60 py-8 text-center text-xs text-purple-300/70">
                      {registeredUsers.length === 0
                        ? 'No user accounts have been registered yet.'
                        : 'No registered users match your search.'}
                    </p>
                  ) : (
                    filteredUsers.map((user) => {
                      const stats = userStatsMap.get(user.id) || {
                        tracks: 0,
                        playlists: 0,
                        posts: 0,
                        requests: 0,
                      };
                      const isCurrent = currentUser?.id === user.id;
                      const bioText = resolveUserBio(user);
                      const pinnedId = resolveUserPinnedTrackId(user);
                      const pinnedSong = pinnedId ? trackById.get(pinnedId) : undefined;

                      return (
                        <div
                          key={user.id}
                          className="space-y-2.5 rounded-2xl border border-purple-400/20 bg-[#0e0928]/85 px-3.5 py-3"
                        >
                          <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
                            <div className="flex min-w-0 items-center gap-3">
                              <UserAvatar
                                username={user.username}
                                avatarUrl={user.avatarUrl}
                                sizeClass="h-9 w-9 text-xs"
                              />

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-bold text-white">
                                    @{user.username}
                                  </span>
                                  {isCurrent && (
                                    <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                                      Signed In
                                    </span>
                                  )}
                                  {user.isDeveloper && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                                      <ShieldCheck className="h-2.5 w-2.5 text-sky-300" />
                                      Dev Account
                                    </span>
                                  )}
                                </div>
                                <p
                                  className="truncate text-[11px] text-purple-300/75"
                                  title={`ID: ${user.id} · Registered ${new Date(
                                    user.createdAt
                                  ).toLocaleString()}`}
                                >
                                  Joined {formatRelativeDate(user.createdAt)} ·{' '}
                                  <span className="font-mono text-[10px] text-purple-300/60">
                                    {user.id}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/20 bg-purple-500/10 px-2 py-1 text-[11px] text-purple-100"
                                title="Uploaded music files"
                              >
                                <Disc3 className="h-3 w-3 text-pink-300" />
                                {stats.tracks}
                              </span>

                              <span
                                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/20 bg-purple-500/10 px-2 py-1 text-[11px] text-purple-100"
                                title="Owned playlists"
                              >
                                <ListMusic className="h-3 w-3 text-purple-300" />
                                {stats.playlists}
                              </span>

                              <span
                                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/20 bg-purple-500/10 px-2 py-1 text-[11px] text-purple-100"
                                title="Community posts"
                              >
                                <MessageSquare className="h-3 w-3 text-indigo-300" />
                                {stats.posts}
                              </span>

                              <span
                                className="inline-flex items-center gap-1 rounded-lg border border-purple-400/20 bg-purple-500/10 px-2 py-1 text-[11px] text-purple-100"
                                title="Music requests"
                              >
                                <ListPlus className="h-3 w-3 text-amber-300" />
                                {stats.requests}
                              </span>

                              {onOpenUserProfile && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenUserProfile(user.username);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-1 text-[11px] font-semibold text-purple-100 hover:bg-purple-500/25 hover:text-white"
                                  title={`Open @${user.username}'s full Stargazer Bio`}
                                >
                                  <Sparkles className="h-3 w-3 text-amber-300" />
                                  <span>Open Bio</span>
                                </button>
                              )}

                              {stats.tracks > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onFilterByUploader(user.username);
                                    onClose();
                                  }}
                                  className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                                >
                                  View Uploads
                                </button>
                              )}

                              {confirmDeleteUserId === user.id ? (
                                <div className="flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-950/70 px-2 py-1">
                                  <span className="text-[11px] font-semibold text-rose-200">
                                    Delete @{user.username}?
                                  </span>
                                  <button
                                    type="button"
                                    disabled={deletingUserId === user.id}
                                  onClick={async () => {
                                    setDeletingUserId(user.id);
                                    try {
                                      await onDeleteUserAsDev(user);
                                      setConfirmDeleteUserId(null);
                                    } finally {
                                      setDeletingUserId(null);
                                    }
                                  }}
                                  className="rounded-lg bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-400 disabled:opacity-50"
                                >
                                  {deletingUserId === user.id ? 'Deleting...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingUserId === user.id}
                                  onClick={() => setConfirmDeleteUserId(null)}
                                  className="rounded-lg border border-purple-300/25 px-2 py-0.5 text-[11px] font-semibold text-purple-200 hover:bg-purple-500/20 disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(user.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30"
                                  title={`Delete account @${user.username} and reclaim storage`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Delete Account</span>
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Existing User Bio Inspection Block */}
                          <div className="rounded-xl border border-purple-400/15 bg-[#09061b]/80 px-3 py-2">
                            <div className="mb-0.5 flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300/80">
                                User Bio
                              </span>
                              {pinnedSong && (
                                <span className="inline-flex max-w-full items-center gap-1 truncate text-[10px] font-semibold text-amber-200/90">
                                  <Pin className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                                  <span className="truncate">
                                    Pinned: {pinnedSong.title}
                                  </span>
                                </span>
                              )}
                            </div>
                            {bioText ? (
                              <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-purple-100/95">
                                {bioText}
                              </p>
                            ) : (
                              <p className="text-[11px] italic text-purple-300/55">
                                No bio written yet.
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl border border-indigo-400/25 bg-indigo-950/45 p-3.5 leading-relaxed text-purple-100">
                  <p className="font-semibold text-sky-200">
                    2-Minute Global Cloud Sync Setup (Supabase):
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-purple-200/85">
                    <li>
                      Create a free project at <strong>supabase.com</strong>, open the{' '}
                      <strong>SQL Editor</strong>, paste the SQL script below, and click{' '}
                      <strong>Run</strong>.
                    </li>
                    <li>
                      Add{' '}
                      <code className="rounded bg-black/40 px-1 py-0.5 text-sky-200">
                        VITE_SUPABASE_URL
                      </code>{' '}
                      and{' '}
                      <code className="rounded bg-black/40 px-1 py-0.5 text-sky-200">
                        VITE_SUPABASE_ANON_KEY
                      </code>{' '}
                      under GitHub Repo <strong>Settings → Secrets and variables → Actions → Variables</strong>{' '}
                      and re-run the Pages workflow — or test right away below!
                    </li>
                  </ol>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-purple-100">
                    Supabase SQL Setup Script (`supabase/schema.sql`)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    {copiedSql ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Copied SQL!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy SQL Script</span>
                      </>
                    )}
                  </button>
                </div>

                <form onSubmit={handleSaveCloud} className="space-y-3 border-t border-purple-400/15 pt-3">
                  <div>
                    <label className="mb-1 block font-semibold text-purple-100">
                      Supabase Project URL
                    </label>
                    <input
                      type="url"
                      value={supabaseUrl}
                      onChange={(e) => setSupabaseUrl(e.target.value)}
                      placeholder="https://your-project-id.supabase.co"
                      className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-purple-100">
                      Supabase Publishable / Anon Key
                    </label>
                    <input
                      type="text"
                      value={supabaseKey}
                      onChange={(e) => setSupabaseKey(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                      className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
                    />
                  </div>
                  {cloudStatus && (
                    <p className="text-sky-200">{cloudStatus}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      className="galaxy-btn-primary rounded-xl px-4 py-2 font-bold text-white"
                    >
                      Save & Connect Supabase
                    </button>
                    {(supabaseUrl || supabaseKey) && (
                      <button
                        type="button"
                        onClick={async () => {
                          setSupabaseUrl('');
                          setSupabaseKey('');
                          await onApplyCloudConfig(null);
                          setCloudStatus('Disconnected custom cloud config.');
                        }}
                        className="rounded-xl border border-purple-400/25 px-3 py-2 text-purple-200 hover:bg-purple-500/15"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
