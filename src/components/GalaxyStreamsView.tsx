import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  Hash,
  ListMusic,
  ListPlus,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Shuffle,
  SkipForward,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Users,
  Vote,
  X,
  Zap,
} from 'lucide-react';
import {
  GlobalStreamHubState,
  GlobalStreamQueueState,
  Playlist,
  Track,
  User,
} from '../types';
import {
  computeGlobalSyncedStreamState,
  getPlaylistStreamStatus,
  GlobalStreamSnapshot,
} from '../utils/galaxyStreamSync';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { UserAvatar } from './UserAvatar';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
  getOrCreateStargazerClientId,
} from '../utils/lyricsAndShare';
import {
  ConstellationRoomsSection,
  type ConstellationRoomsSectionProps,
} from './ConstellationRoomsSection';

export type StreamMode =
  | 'none'
  | 'global-synced'
  | 'personal-random'
  | 'constellation-room';

interface GalaxyStreamsViewProps {
  constellationRoomsProps?: ConstellationRoomsSectionProps;
  tracks: Track[];
  playlists: Playlist[];
  favouriteTrackIds: Set<string>;
  clockOffsetMs: number;
  streamMode: StreamMode;
  isPlaying: boolean;
  currentTrackId: string | null;
  disabledTrackIds: Set<string>;
  globalStreamQueue?: GlobalStreamQueueState | null;
  globalStreamHub?: GlobalStreamHubState | null;
  currentUser?: User | null;
  userAvatars?: Record<string, string>;
  isDevMode?: boolean;
  onPostStreamChat?: (body: string, guestName?: string) => Promise<void>;
  onDeleteStreamChat?: (
    messageId: string | null,
    clearAll?: boolean
  ) => Promise<void>;
  onSendStreamReaction?: (emoji: string) => Promise<void>;
  onVoteNextStreamSong?: (roundKey: string, trackId: string) => Promise<void>;
  onPromoteStreamDemocracyWinner?: (input: {
    roundKey: string;
    currentTrackId: string;
    currentStartedAtMs: number;
    candidateIds: string[];
  }) => Promise<void>;
  onOpenUserProfile?: (username: string) => void;
  onToggleTrackGlobalStreamAsDev?: (track: Track) => Promise<void>;
  onForcePlayNowAsDev?: (trackId: string) => Promise<void>;
  onQueueNextTrackAsDev?: (trackId: string) => Promise<void>;
  onQueueAppendTrackAsDev?: (trackId: string) => Promise<void>;
  onQueuePlaylistAsDev?: (
    playlist: Playlist,
    playImmediately: boolean
  ) => Promise<void>;
  onReorderForcedQueueAsDev?: (
    fromIndex: number,
    toIndex: number
  ) => Promise<void>;
  onRemoveFromForcedQueueAsDev?: (upcomingIndex: number) => Promise<void>;
  onSkipGlobalTrackAsDev?: () => Promise<void>;
  onClearForcedQueueAsDev?: () => Promise<void>;
  onTuneInGlobalStream: () => void;
  onStopStream: () => void;
  onStartPersonalStream: () => void;
  onReshufflePersonalStream: () => void;
  onToggleTrackEnabled: (trackId: string) => void;
  onTogglePlaylistEnabled: (playlist: Playlist, enable: boolean) => void;
  onToggleSubGenreEnabled?: (subGenre: string, enable: boolean) => void;
  onSetAllTracksEnabled: (enable: boolean) => void;
  onEnableOnlyFavourites: () => void;
}

export const GalaxyStreamsView: React.FC<GalaxyStreamsViewProps> = ({
  constellationRoomsProps,
  tracks,
  playlists,
  favouriteTrackIds,
  clockOffsetMs,
  streamMode,
  isPlaying,
  currentTrackId,
  disabledTrackIds,
  globalStreamQueue = null,
  globalStreamHub = null,
  currentUser = null,
  userAvatars = {},
  isDevMode = false,
  onPostStreamChat,
  onDeleteStreamChat,
  onSendStreamReaction,
  onVoteNextStreamSong,
  onPromoteStreamDemocracyWinner,
  onOpenUserProfile,
  onToggleTrackGlobalStreamAsDev,
  onForcePlayNowAsDev,
  onQueueNextTrackAsDev,
  onQueueAppendTrackAsDev,
  onQueuePlaylistAsDev,
  onReorderForcedQueueAsDev,
  onRemoveFromForcedQueueAsDev,
  onSkipGlobalTrackAsDev,
  onClearForcedQueueAsDev,
  onTuneInGlobalStream,
  onStopStream,
  onStartPersonalStream,
  onReshufflePersonalStream,
  onToggleTrackEnabled,
  onTogglePlaylistEnabled,
  onToggleSubGenreEnabled,
  onSetAllTracksEnabled,
  onEnableOnlyFavourites,
}) => {
  const [streamSubTab, setStreamSubTab] = useState<'global' | 'personal'>(() =>
    streamMode === 'personal-random' ? 'personal' : 'global'
  );
  const [liveSnapshot, setLiveSnapshot] = useState<GlobalStreamSnapshot | null>(() =>
    computeGlobalSyncedStreamState(
      tracks,
      Date.now() + clockOffsetMs,
      globalStreamQueue
    )
  );
  const [trackFilter, setTrackFilter] = useState('');
  const [devGlobalSearch, setDevGlobalSearch] = useState('');
  const [busyGlobalTrackId, setBusyGlobalTrackId] = useState<string | null>(null);
  const [busyQueueAction, setBusyQueueAction] = useState<string | null>(null);

  // v2.1 Live Hub state (Chat, Reactions, Democracy Vote, Share Link)
  const [chatInput, setChatInput] = useState('');
  const [guestName, setGuestName] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [copiedStreamLink, setCopiedStreamLink] = useState(false);
  const [votingTrackId, setVotingTrackId] = useState<string | null>(null);
  const promotedRoundRef = React.useRef<string>('');
  const clientId = useMemo(() => getOrCreateStargazerClientId(), []);
  const REACTION_EMOJIS = ['✨', '🪐', '🔥', '💜', '🌙', '🎵'] as const;

  useEffect(() => {
    const tick = () => {
      setLiveSnapshot(
        computeGlobalSyncedStreamState(
          tracks,
          Date.now() + clockOffsetMs,
          globalStreamQueue
        )
      );
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [tracks, clockOffsetMs, globalStreamQueue]);

  const validTrackIdsSet = useMemo(() => new Set(tracks.map((t) => t.id)), [tracks]);

  const enabledTracks = useMemo(
    () => tracks.filter((t) => !disabledTrackIds.has(t.id)),
    [tracks, disabledTrackIds]
  );

  const validFavouritesCount = useMemo(
    () => tracks.filter((t) => favouriteTrackIds.has(t.id)).length,
    [tracks, favouriteTrackIds]
  );

  const filteredTracks = useMemo(() => {
    const q = trackFilter.trim().toLowerCase().replace(/^#/, '');
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.subGenres || []).some((sg) => sg.toLowerCase().includes(q)) ||
        t.uploaderUsername.toLowerCase().includes(q)
    );
  }, [tracks, trackFilter]);

  const subGenreStats = useMemo(() => {
    const map = new Map<
      string,
      { label: string; total: number; enabledCount: number }
    >();
    for (const t of tracks) {
      const isEnabled = !disabledTrackIds.has(t.id);
      for (const sg of t.subGenres || []) {
        const key = sg.toLowerCase();
        const prev = map.get(key);
        map.set(key, {
          label: prev ? prev.label : sg,
          total: (prev?.total || 0) + 1,
          enabledCount: (prev?.enabledCount || 0) + (isEnabled ? 1 : 0),
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.total - a.total || a.label.localeCompare(b.label)
    );
  }, [tracks, disabledTrackIds]);

  const isGlobalActive = streamMode === 'global-synced' && isPlaying;
  const isPersonalActive = streamMode === 'personal-random' && isPlaying;

  // Compute deterministic Democracy Mode round & 3 candidate songs
  const democracyRoundKey = useMemo(() => {
    if (!liveSnapshot) return '';
    return `round:${liveSnapshot.cycleNumber}:${liveSnapshot.currentTrack.id}`;
  }, [liveSnapshot]);

  const democracyCandidates = useMemo(() => {
    if (!liveSnapshot) return [] as Track[];
    const seen = new Set<string>([liveSnapshot.currentTrack.id]);
    const list: Track[] = [];
    for (const t of liveSnapshot.upNextTracks) {
      if (!seen.has(t.id) && !t.excludeFromGlobalStream) {
        seen.add(t.id);
        list.push(t);
        if (list.length >= 3) break;
      }
    }
    if (list.length < 3) {
      for (const t of tracks) {
        if (!seen.has(t.id) && !t.excludeFromGlobalStream) {
          seen.add(t.id);
          list.push(t);
          if (list.length >= 3) break;
        }
      }
    }
    return list;
  }, [liveSnapshot, tracks]);

  const activeVoteMap = useMemo(() => {
    if (
      !globalStreamHub ||
      !democracyRoundKey ||
      globalStreamHub.voteRoundKey !== democracyRoundKey
    ) {
      return {} as Record<string, string>;
    }
    return globalStreamHub.nextSongVotes || {};
  }, [globalStreamHub, democracyRoundKey]);

  const myVotedTrackId = activeVoteMap[clientId] || null;
  const totalRoundVotes = Object.keys(activeVoteMap).length;

  // Auto-promote Democracy Mode winner ~4s before song ends when no manual Dev upcoming override exists
  useEffect(() => {
    if (
      !liveSnapshot ||
      !onPromoteStreamDemocracyWinner ||
      !democracyRoundKey ||
      democracyCandidates.length === 0
    ) {
      return;
    }
    if (liveSnapshot.forcedUpcomingTracks.length > 0) return;
    if (totalRoundVotes <= 0) return;
    if (globalStreamHub?.lockedRoundKey === democracyRoundKey) return;
    if (promotedRoundRef.current === democracyRoundKey) return;
    if (liveSnapshot.remainingSec > 4.5 || liveSnapshot.remainingSec < 0.3) {
      return;
    }

    promotedRoundRef.current = democracyRoundKey;
    const currentStartedAtMs = Math.max(
      0,
      Math.round(Date.now() + clockOffsetMs - liveSnapshot.offsetSec * 1000)
    );
    onPromoteStreamDemocracyWinner({
      roundKey: democracyRoundKey,
      currentTrackId: liveSnapshot.currentTrack.id,
      currentStartedAtMs,
      candidateIds: democracyCandidates.map((c) => c.id),
    }).catch(() => {});
  }, [
    liveSnapshot,
    onPromoteStreamDemocracyWinner,
    democracyRoundKey,
    democracyCandidates,
    totalRoundVotes,
    globalStreamHub?.lockedRoundKey,
    clockOffsetMs,
  ]);

  const activeListeners = globalStreamHub?.activeListeners || [];
  const tunedInListeners = activeListeners.filter((l) => l.tunedIn);
  const recentReactions = useMemo(() => {
    const now = Date.now();
    return (globalStreamHub?.recentReactions || []).filter(
      (r) => now - r.createdAtMs < 9000
    );
  }, [globalStreamHub?.recentReactions]);

  return (
    <div className="space-y-6">
      {/* Header & Dual Stream Mode Switcher */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-heading text-2xl font-bold text-white sm:text-3xl">
            Galaxy Streams
          </h2>
          <p className="mt-1 text-xs text-purple-200/80 sm:text-sm">
            Tune in to the global synchronized cosmic broadcast or craft your own personal randomized stream.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-purple-400/25 bg-[#100b2b]/90 p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => setStreamSubTab('global')}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
              streamSubTab === 'global'
                ? 'bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow-md'
                : 'text-purple-200/75 hover:text-white'
            }`}
          >
            <Radio className="h-4 w-4 text-sky-300" />
            <span>Live Synced Stream</span>
          </button>

          <button
            type="button"
            onClick={() => setStreamSubTab('personal')}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm ${
              streamSubTab === 'personal'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                : 'text-purple-200/75 hover:text-white'
            }`}
          >
            <Sliders className="h-4 w-4 text-purple-300" />
            <span>My Personal Stream</span>
          </button>
        </div>
      </div>

      {tracks.length === 0 ? (
        <div className="galaxy-card rounded-3xl p-10 text-center">
          <Radio className="mx-auto mb-3 h-10 w-10 text-purple-300/60" />
          <h3 className="font-heading text-lg font-bold text-white">
            No tracks in the galaxy yet
          </h3>
          <p className="mt-1 text-xs text-purple-200/70">
            Upload music files first to start broadcasting on the Galaxy Streams!
          </p>
        </div>
      ) : streamSubTab === 'global' ? (
        /* ================= VERSION 1: GLOBAL SYNCED GALAXY STREAM ================= */
        <div className="space-y-6">
          {!liveSnapshot ? (
            <div className="galaxy-card rounded-3xl p-8 text-center">
              <Ban className="mx-auto mb-3 h-9 w-9 text-amber-300/80" />
              <h3 className="font-heading text-lg font-bold text-white">
                No tracks are currently active on the Global Live Stream
              </h3>
              <p className="mt-1 text-xs text-purple-200/75">
                {isDevMode
                  ? 'All catalog songs are currently marked Off Global Stream. Re-enable any track below to resume broadcasting!'
                  : 'Switch to My Personal Stream to listen to your own custom mix anytime.'}
              </p>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
              <div className="galaxy-glass relative overflow-hidden rounded-3xl p-5 sm:p-8">
                <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />

                {/* Floating Starlight Reactions Overlay */}
                {recentReactions.length > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
                    aria-hidden="true"
                  >
                    {recentReactions.slice(-14).map((rxn, i) => {
                      const leftPct = 14 + ((i * 19 + rxn.id.charCodeAt(rxn.id.length - 1) * 7) % 72);
                      return (
                        <div
                          key={rxn.id}
                          className="absolute bottom-6 flex animate-bounce flex-col items-center opacity-90"
                          style={{
                            left: `${leftPct}%`,
                            animationDuration: `${1.8 + (i % 3) * 0.45}s`,
                          }}
                        >
                          <span className="text-2xl drop-shadow-[0_0_12px_rgba(56,189,248,0.65)]">
                            {rxn.emoji}
                          </span>
                          {rxn.username && (
                            <span className="rounded-full bg-[#09061d]/80 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                              @{rxn.username}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="relative z-10 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/45 bg-sky-500/20 px-3 py-1 text-xs font-bold text-sky-100">
                        <span className="h-2 w-2 animate-ping rounded-full bg-sky-300" />
                        LIVE ON AIR · SYNCED FOR ALL USERS
                      </span>
                      {liveSnapshot.isForcedNow && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/50 bg-fuchsia-500/25 px-2.5 py-1 text-[11px] font-bold text-fuchsia-100">
                          <Zap className="h-3 w-3 text-fuchsia-200" />
                          <span>
                            {liveSnapshot.forcedBy === 'Community Vote'
                              ? 'Community Vote Winner'
                              : 'Dev Forced Queue'}
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyShareUrlToClipboard(
                            buildDeepLinkUrl({ streamGlobal: true })
                          );
                          if (ok) {
                            setCopiedStreamLink(true);
                            window.setTimeout(
                              () => setCopiedStreamLink(false),
                              2000
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-purple-300/30 bg-[#120c31]/80 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:border-sky-400/50 hover:text-white"
                        title="Copy direct Tune-In Deep Link (?stream=global)"
                      >
                        {copiedStreamLink ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-300" />
                            <span className="text-emerald-200">Invite Copied!</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="h-3 w-3" />
                            <span>Invite Link</span>
                          </>
                        )}
                      </button>
                      <span className="inline-flex items-center gap-1.5 text-xs text-purple-200/80">
                        <Users className="h-3.5 w-3.5 text-purple-300" />
                        Cycle #{liveSnapshot.cycleNumber % 1000}
                      </span>
                    </div>
                  </div>

                  {/* Stargazers Tuned In Live Presence Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/20 bg-[#0d0826]/75 px-3.5 py-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex -space-x-2">
                        {(tunedInListeners.length > 0
                          ? tunedInListeners
                          : activeListeners
                        )
                          .slice(0, 6)
                          .map((listener) => {
                            const uname = listener.username || 'Stargazer';
                            const av =
                              listener.avatarUrl ||
                              userAvatars[uname.toLowerCase()] ||
                              null;
                            return (
                              <button
                                key={listener.clientId}
                                type="button"
                                onClick={() => {
                                  if (listener.username && onOpenUserProfile) {
                                    onOpenUserProfile(listener.username);
                                  }
                                }}
                                title={
                                  listener.username
                                    ? `@${listener.username} (${
                                        listener.tunedIn ? 'Tuned In' : 'In Lounge'
                                      })`
                                    : 'Anonymous Stargazer'
                                }
                                className="rounded-full border-2 border-[#0d0826] transition hover:scale-110"
                              >
                                <UserAvatar
                                  username={uname}
                                  avatarUrl={av}
                                  sizeClass="h-6 w-6 text-[10px]"
                                />
                              </button>
                            );
                          })}
                      </div>
                      <span className="text-xs font-semibold text-sky-100">
                        {tunedInListeners.length > 0
                          ? `${tunedInListeners.length} Stargazer${
                              tunedInListeners.length === 1 ? '' : 's'
                            } Tuned In`
                          : `${Math.max(1, activeListeners.length)} Stargazer${
                              activeListeners.length === 1 ? '' : 's'
                            } in Broadcast Lounge`}
                      </span>
                    </div>

                    {/* Floating Starlight Reaction Buttons */}
                    {onSendStreamReaction && (
                      <div className="flex items-center gap-1">
                        {REACTION_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => onSendStreamReaction(emoji)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-400/25 bg-[#16103a] text-sm transition hover:scale-110 hover:border-sky-400/50 hover:bg-sky-500/20"
                            title={`Send live ${emoji} reaction`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                    <img
                      src={
                        liveSnapshot.currentTrack.coverUrl ||
                        generateGalaxyCoverSvg(
                          `${liveSnapshot.currentTrack.id}:${liveSnapshot.currentTrack.title}:${liveSnapshot.currentTrack.uploaderUsername}`
                        )
                      }
                      alt={liveSnapshot.currentTrack.title}
                      className={`h-28 w-28 shrink-0 rounded-3xl border border-purple-300/35 object-cover shadow-xl sm:h-36 sm:w-36 ${
                        isGlobalActive ? 'ring-2 ring-sky-400' : ''
                      }`}
                    />

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-purple-200">
                          {liveSnapshot.currentTrack.genre || 'Cosmic'}
                        </span>
                        {(liveSnapshot.currentTrack.subGenres || []).map((sg) => (
                          <span
                            key={sg}
                            className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-200"
                          >
                            #{sg}
                          </span>
                        ))}
                      </div>
                      <h3 className="font-heading break-words text-xl font-bold leading-snug text-white sm:text-2xl">
                        {liveSnapshot.currentTrack.title}
                      </h3>
                      <p className="text-sm text-sky-200/90">
                        {liveSnapshot.currentTrack.artist} ·{' '}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenUserProfile?.(
                              liveSnapshot.currentTrack.uploaderUsername
                            )
                          }
                          className="text-purple-200/85 hover:text-sky-200 hover:underline"
                        >
                          uploaded by @{liveSnapshot.currentTrack.uploaderUsername}
                        </button>
                      </p>
                      {liveSnapshot.currentTrack.description && (
                        <p className="line-clamp-2 text-xs text-purple-200/70">
                          {liveSnapshot.currentTrack.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Live Broadcast Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-purple-200/80">
                      <span className="font-medium text-sky-200">
                        Live Broadcast Position
                      </span>
                      <span className="tabular-nums">
                        {formatDuration(liveSnapshot.offsetSec)} /{' '}
                        {formatDuration(liveSnapshot.trackDurationSec)}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#09061d]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 via-indigo-400 to-sky-400 transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            100,
                            (liveSnapshot.offsetSec / liveSnapshot.trackDurationSec) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Tune In / Re-Sync Action Buttons */}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {isGlobalActive ? (
                      <>
                        <button
                          type="button"
                          onClick={onStopStream}
                          className="inline-flex items-center gap-2 rounded-2xl border border-sky-400/50 bg-sky-500/25 px-5 py-3 text-sm font-bold text-white hover:bg-sky-500/35"
                        >
                          <Pause className="h-4 w-4 fill-current" />
                          <span>Leave Live Stream</span>
                        </button>

                        <button
                          type="button"
                          onClick={onTuneInGlobalStream}
                          className="inline-flex items-center gap-1.5 rounded-2xl border border-purple-300/30 bg-purple-500/15 px-4 py-3 text-xs font-semibold text-purple-100 hover:bg-purple-500/25 sm:text-sm"
                        >
                          <RefreshCw className="h-4 w-4 text-sky-300" />
                          <span>Re-Sync Exact Timestamp</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={onTuneInGlobalStream}
                        className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white"
                      >
                        <Radio className="h-4 w-4" />
                        <span>Tune In Live Now</span>
                      </button>
                    )}

                    {isDevMode && onSkipGlobalTrackAsDev && (
                      <button
                        type="button"
                        disabled={busyQueueAction === 'skip'}
                        onClick={async () => {
                          setBusyQueueAction('skip');
                          try {
                            await onSkipGlobalTrackAsDev();
                          } finally {
                            setBusyQueueAction(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-fuchsia-400/45 bg-fuchsia-500/20 px-4 py-3 text-xs font-bold text-fuchsia-100 hover:bg-fuchsia-500/35 disabled:opacity-50"
                        title="Developer Mode: Skip current song for all Global Stream listeners"
                      >
                        <SkipForward className="h-4 w-4 text-fuchsia-200" />
                        <span>
                          {busyQueueAction === 'skip'
                            ? 'Skipping...'
                            : 'Skip Song (All Listeners)'}
                        </span>
                      </button>
                    )}

                    {isDevMode && onToggleTrackGlobalStreamAsDev && (
                      <button
                        type="button"
                        disabled={busyGlobalTrackId === liveSnapshot.currentTrack.id}
                        onClick={async () => {
                          setBusyGlobalTrackId(liveSnapshot.currentTrack.id);
                          try {
                            await onToggleTrackGlobalStreamAsDev(
                              liveSnapshot.currentTrack
                            );
                          } finally {
                            setBusyGlobalTrackId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-400/45 bg-amber-500/20 px-4 py-3 text-xs font-bold text-amber-100 hover:bg-amber-500/35 disabled:opacity-50"
                        title="Developer Mode: Never play this song on the Global Live Stream"
                      >
                        <Ban className="h-4 w-4 text-amber-300" />
                        <span>
                          {busyGlobalTrackId === liveSnapshot.currentTrack.id
                            ? 'Updating...'
                            : 'Hide from Global Stream'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Up Next on Global Synced Radio (+ Developer Queue Ordering Controls) */}
              <div className="galaxy-card rounded-3xl p-5 sm:p-6">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-heading text-base font-bold text-white">
                    Up Next for All Listeners
                  </h4>
                  {liveSnapshot.forcedUpcomingTracks.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/45 bg-fuchsia-500/20 px-2.5 py-0.5 text-[10px] font-bold text-fuchsia-200">
                      <Zap className="h-3 w-3" />
                      {liveSnapshot.forcedUpcomingTracks.length} Queued by Dev
                    </span>
                  )}
                </div>

                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-purple-300/75">
                    Synchronized global schedule — everyone hears these songs together in real time.
                  </p>
                  {isDevMode &&
                    (liveSnapshot.isForcedNow ||
                      liveSnapshot.forcedUpcomingTracks.length > 0) &&
                    onClearForcedQueueAsDev && (
                      <button
                        type="button"
                        disabled={busyQueueAction === 'clear'}
                        onClick={async () => {
                          setBusyQueueAction('clear');
                          try {
                            await onClearForcedQueueAsDev();
                          } finally {
                            setBusyQueueAction(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>
                          {busyQueueAction === 'clear'
                            ? 'Clearing...'
                            : 'Clear Forced Queue'}
                        </span>
                      </button>
                    )}
                </div>

                <div className="max-h-[26rem] space-y-2.5 overflow-y-auto pr-0.5">
                  {liveSnapshot.upNextItems.map((item, idx) => {
                    const t = item.track;
                    const fIdx = item.forcedUpcomingIndex;
                    const totalForcedUpcoming =
                      liveSnapshot.forcedUpcomingTracks.length;
                    return (
                      <div
                        key={`${t.id}-${idx}`}
                        className={`flex flex-wrap items-center gap-2.5 rounded-2xl border p-3 ${
                          item.isForced
                            ? 'border-fuchsia-400/35 bg-fuchsia-950/25'
                            : 'border-purple-400/15 bg-[#0c0824]/75'
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                            item.isForced
                              ? 'bg-fuchsia-500/30 text-fuchsia-100'
                              : 'bg-purple-500/20 text-sky-200'
                          }`}
                        >
                          +{idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="line-clamp-1 text-sm font-semibold text-white">
                              {t.title}
                            </p>
                            {item.isForced && (
                              <span className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-fuchsia-200">
                                Queued
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-purple-300/75">
                            {t.artist} · @{t.uploaderUsername}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs tabular-nums text-purple-300/70">
                          {formatDuration(t.duration)}
                        </span>

                        {isDevMode && (
                          <div className="flex shrink-0 items-center gap-1">
                            {item.isForced &&
                            typeof fIdx === 'number' &&
                            onReorderForcedQueueAsDev &&
                            onRemoveFromForcedQueueAsDev ? (
                              <>
                                <button
                                  type="button"
                                  disabled={fIdx === 0 || Boolean(busyQueueAction)}
                                  onClick={async () => {
                                    setBusyQueueAction(`up-${fIdx}`);
                                    try {
                                      await onReorderForcedQueueAsDev(
                                        fIdx,
                                        fIdx - 1
                                      );
                                    } finally {
                                      setBusyQueueAction(null);
                                    }
                                  }}
                                  className="rounded-lg border border-purple-400/30 bg-[#140e36] p-1 text-purple-200 hover:text-white disabled:opacity-30"
                                  title="Move earlier in forced queue"
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    fIdx >= totalForcedUpcoming - 1 ||
                                    Boolean(busyQueueAction)
                                  }
                                  onClick={async () => {
                                    setBusyQueueAction(`down-${fIdx}`);
                                    try {
                                      await onReorderForcedQueueAsDev(
                                        fIdx,
                                        fIdx + 1
                                      );
                                    } finally {
                                      setBusyQueueAction(null);
                                    }
                                  }}
                                  className="rounded-lg border border-purple-400/30 bg-[#140e36] p-1 text-purple-200 hover:text-white disabled:opacity-30"
                                  title="Move later in forced queue"
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyQueueAction)}
                                  onClick={async () => {
                                    setBusyQueueAction(`rm-${fIdx}`);
                                    try {
                                      await onRemoveFromForcedQueueAsDev(fIdx);
                                    } finally {
                                      setBusyQueueAction(null);
                                    }
                                  }}
                                  className="rounded-lg border border-rose-400/35 bg-rose-500/15 p-1 text-rose-200 hover:bg-rose-500/30 disabled:opacity-40"
                                  title="Remove from forced queue"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </>
                            ) : (
                              onToggleTrackGlobalStreamAsDev && (
                                <button
                                  type="button"
                                  disabled={busyGlobalTrackId === t.id}
                                  onClick={async () => {
                                    setBusyGlobalTrackId(t.id);
                                    try {
                                      await onToggleTrackGlobalStreamAsDev(t);
                                    } finally {
                                      setBusyGlobalTrackId(null);
                                    }
                                  }}
                                  className="shrink-0 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                                  title="Developer Mode: Never play this song on Global Stream"
                                >
                                  {busyGlobalTrackId === t.id ? '...' : 'Hide'}
                                </button>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= LIVE DEMOCRACY VOTE + GLOBAL STREAM CHAT LOUNGE ================= */}
          {liveSnapshot && (
            <div className="grid gap-6 lg:grid-cols-[1fr_1.35fr]">
              {/* Listener "Vote Next Song" Democracy Panel */}
              <div className="galaxy-card rounded-3xl p-5 sm:p-6">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h4 className="font-heading inline-flex items-center gap-2 text-base font-bold text-white">
                    <Vote className="h-4 w-4 text-sky-300" />
                    Vote Next Song · Democracy Mode
                  </h4>
                  <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
                    {totalRoundVotes} Vote{totalRoundVotes === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="mb-4 text-xs text-purple-300/75">
                  {liveSnapshot.forcedUpcomingTracks.length > 0
                    ? 'A Developer Broadcast Queue is currently active — votes resume as soon as the forced set finishes!'
                    : 'Pick which song plays next for everyone tuned in! Highest-voted song wins automatically.'}
                </p>

                <div className="space-y-2.5">
                  {democracyCandidates.map((cand) => {
                    const count = Object.values(activeVoteMap).filter(
                      (tid) => tid === cand.id
                    ).length;
                    const pct =
                      totalRoundVotes > 0
                        ? Math.round((count / totalRoundVotes) * 100)
                        : 0;
                    const isMine = myVotedTrackId === cand.id;
                    const disabledByDev =
                      liveSnapshot.forcedUpcomingTracks.length > 0;

                    return (
                      <button
                        key={cand.id}
                        type="button"
                        disabled={
                          disabledByDev ||
                          !onVoteNextStreamSong ||
                          votingTrackId === cand.id
                        }
                        onClick={async () => {
                          if (!onVoteNextStreamSong || !democracyRoundKey) return;
                          setVotingTrackId(cand.id);
                          try {
                            await onVoteNextStreamSong(
                              democracyRoundKey,
                              cand.id
                            );
                          } finally {
                            setVotingTrackId(null);
                          }
                        }}
                        className={`relative w-full overflow-hidden rounded-2xl border p-3 text-left transition ${
                          isMine
                            ? 'border-sky-400/65 bg-sky-500/15 shadow-sm'
                            : 'border-purple-400/20 bg-[#0d0826]/80 hover:border-purple-300/45'
                        } disabled:cursor-not-allowed disabled:opacity-55`}
                      >
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500/20 to-purple-500/15 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <img
                              src={
                                cand.coverUrl ||
                                generateGalaxyCoverSvg(
                                  `${cand.id}:${cand.title}:${cand.uploaderUsername}`
                                )
                              }
                              alt={cand.title}
                              className="h-10 w-10 shrink-0 rounded-xl object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-white sm:text-sm">
                                {cand.title}
                              </p>
                              <p className="truncate text-[11px] text-purple-300/80">
                                {cand.artist} · @{cand.uploaderUsername}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                isMine
                                  ? 'bg-sky-500/30 text-sky-100'
                                  : 'bg-purple-500/20 text-purple-200'
                              }`}
                            >
                              {isMine ? 'Voted ✓' : 'Vote'} · {count}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Global Stream Chat */}
              <div className="galaxy-card flex flex-col rounded-3xl p-5 sm:p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading inline-flex items-center gap-2 text-base font-bold text-white">
                      <MessageSquare className="h-4 w-4 text-purple-300" />
                      Live Broadcast Lounge Chat
                    </h4>
                    <p className="text-xs text-purple-300/75">
                      Chat in real time with everyone listening across the galaxy
                    </p>
                  </div>
                  {isDevMode &&
                    onDeleteStreamChat &&
                    (globalStreamHub?.chatMessages.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => onDeleteStreamChat(null, true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Clear Chat</span>
                      </button>
                    )}
                </div>

                <div className="mb-3 flex h-56 flex-col gap-2 overflow-y-auto rounded-2xl border border-purple-400/15 bg-[#09061d]/80 p-3">
                  {!globalStreamHub || globalStreamHub.chatMessages.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center text-center text-xs text-purple-300/70">
                      <Sparkles className="mb-1.5 h-5 w-5 text-sky-300/70" />
                      <p>No messages yet — say hello to fellow stargazers!</p>
                    </div>
                  ) : (
                    globalStreamHub.chatMessages.map((msg) => {
                      const avatar =
                        msg.avatarUrl ||
                        userAvatars[msg.authorUsername.toLowerCase()] ||
                        null;
                      const canDelete =
                        isDevMode ||
                        Boolean(
                          currentUser && msg.authorId === currentUser.id
                        );
                      return (
                        <div
                          key={msg.id}
                          className="flex items-start gap-2.5 rounded-xl border border-purple-400/10 bg-[#120c31]/70 px-3 py-2"
                        >
                          <UserAvatar
                            username={msg.authorUsername}
                            avatarUrl={avatar}
                            sizeClass="mt-0.5 h-7 w-7 text-[10px]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!msg.isGuest && onOpenUserProfile) {
                                    onOpenUserProfile(msg.authorUsername);
                                  }
                                }}
                                className={`text-xs font-bold ${
                                  msg.isGuest
                                    ? 'cursor-default text-purple-200'
                                    : 'text-sky-300 hover:underline'
                                }`}
                              >
                                {msg.isGuest
                                  ? msg.authorUsername
                                  : `@${msg.authorUsername}`}
                              </button>
                              {msg.isGuest && (
                                <span className="rounded bg-purple-500/20 px-1.5 py-0.2 text-[9px] font-semibold text-purple-300">
                                  Guest
                                </span>
                              )}
                              <span className="text-[10px] text-purple-400/70">
                                {new Date(msg.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="break-words text-xs text-purple-100/95">
                              {msg.body}
                            </p>
                          </div>
                          {canDelete && onDeleteStreamChat && (
                            <button
                              type="button"
                              onClick={() => onDeleteStreamChat(msg.id, false)}
                              className="rounded p-1 text-purple-400/70 hover:bg-rose-500/20 hover:text-rose-200"
                              title="Delete message"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {onPostStreamChat && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const trimmed = chatInput.trim();
                      if (!trimmed || sendingChat) return;
                      setSendingChat(true);
                      try {
                        await onPostStreamChat(trimmed, guestName.trim() || undefined);
                        setChatInput('');
                      } finally {
                        setSendingChat(false);
                      }
                    }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    {!currentUser && (
                      <input
                        type="text"
                        maxLength={20}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Nickname (optional)"
                        className="galaxy-input rounded-xl px-3 py-2 text-xs text-white sm:w-36"
                      />
                    )}
                    <input
                      type="text"
                      maxLength={280}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={
                        currentUser
                          ? `Chat live as @${currentUser.username}...`
                          : 'Say something to everyone listening...'
                      }
                      className="galaxy-input flex-1 rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim() || sendingChat}
                      className="galaxy-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* Developer Global Stream Queue Director + Track Visibility Controls */}
          {isDevMode && (
            <div className="galaxy-card space-y-4 rounded-3xl border border-sky-400/35 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-sky-300" />
                  <h4 className="font-heading text-sm font-bold text-white sm:text-base">
                    Developer Global Stream Queue & Rotation Director
                  </h4>
                </div>
                <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-3 py-0.5 text-[11px] font-semibold text-purple-100">
                  {tracks.filter((t) => !t.excludeFromGlobalStream).length} on Global ·{' '}
                  {tracks.filter((t) => t.excludeFromGlobalStream).length} excluded
                </span>
              </div>

              <p className="text-xs text-purple-200/75">
                Force any song or playlist onto the Global Live Stream immediately (<strong>Play Now</strong>), queue upcoming next songs without interrupting the current song (<strong>+ Play Next</strong> / <strong>+ Queue</strong>), or permanently exclude songs from automatic Global rotation.
              </p>

              {/* Quick Force / Queue Entire Playlists */}
              {playlists.length > 0 && onQueuePlaylistAsDev && (
                <div className="space-y-2 rounded-2xl border border-purple-400/20 bg-[#0b0722]/80 p-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-200">
                    <ListMusic className="h-3.5 w-3.5 text-fuchsia-300" />
                    Force or Queue an Entire Playlist on Global Stream
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {playlists
                      .filter((pl) => pl.trackIds.length > 0)
                      .map((pl) => (
                        <div
                          key={pl.id}
                          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#140e36]/85 px-2.5 py-1.5"
                        >
                          <span className="text-xs font-semibold text-white">
                            {pl.name}{' '}
                            <span className="text-[10px] text-purple-300/75">
                              ({pl.trackIds.length})
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={Boolean(busyQueueAction)}
                            onClick={async () => {
                              setBusyQueueAction(`pl-now-${pl.id}`);
                              try {
                                await onQueuePlaylistAsDev(pl, true);
                              } finally {
                                setBusyQueueAction(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-fuchsia-600 to-purple-600 px-2 py-1 text-[10px] font-bold text-white hover:brightness-110 disabled:opacity-40"
                            title="Immediately start broadcasting this playlist on the Global Stream"
                          >
                            <Zap className="h-3 w-3" />
                            <span>Force Now</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(busyQueueAction)}
                            onClick={async () => {
                              setBusyQueueAction(`pl-next-${pl.id}`);
                              try {
                                await onQueuePlaylistAsDev(pl, false);
                              } finally {
                                setBusyQueueAction(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                            title="Append this playlist right after the currently playing song"
                          >
                            <ListPlus className="h-3 w-3" />
                            <span>+ Queue Next</span>
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                <input
                  type="text"
                  value={devGlobalSearch}
                  onChange={(e) => setDevGlobalSearch(e.target.value)}
                  placeholder="Search tracks to Play Now, Queue Next, or Exclude from Global Stream..."
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] py-2 pl-8 pr-3 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                />
              </div>

              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {tracks
                  .filter((t) => {
                    const q = devGlobalSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      t.title.toLowerCase().includes(q) ||
                      t.artist.toLowerCase().includes(q) ||
                      t.uploaderUsername.toLowerCase().includes(q) ||
                      t.genre.toLowerCase().includes(q)
                    );
                  })
                  .map((t) => {
                    const excluded = Boolean(t.excludeFromGlobalStream);
                    return (
                      <div
                        key={t.id}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-purple-400/15 bg-[#0c0824]/85 px-3 py-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {t.title}
                          </p>
                          <p className="truncate text-[11px] text-purple-300/70">
                            {t.artist} · @{t.uploaderUsername} ·{' '}
                            {formatDuration(t.duration)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {onForcePlayNowAsDev && (
                            <button
                              type="button"
                              disabled={Boolean(busyQueueAction)}
                              onClick={async () => {
                                setBusyQueueAction(`now-${t.id}`);
                                try {
                                  await onForcePlayNowAsDev(t.id);
                                } finally {
                                  setBusyQueueAction(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow hover:brightness-110 disabled:opacity-40"
                              title="Force this song to play RIGHT NOW for everyone on Global Stream"
                            >
                              <Zap className="h-3 w-3" />
                              <span>Play Now</span>
                            </button>
                          )}

                          {onQueueNextTrackAsDev && (
                            <button
                              type="button"
                              disabled={Boolean(busyQueueAction)}
                              onClick={async () => {
                                setBusyQueueAction(`next-${t.id}`);
                                try {
                                  await onQueueNextTrackAsDev(t.id);
                                } finally {
                                  setBusyQueueAction(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-sky-400/45 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/35 disabled:opacity-40"
                              title="Set this song to play immediately next (+1) after the current song finishes"
                            >
                              <Plus className="h-3 w-3 text-sky-300" />
                              <span>Play Next</span>
                            </button>
                          )}

                          {onQueueAppendTrackAsDev && (
                            <button
                              type="button"
                              disabled={Boolean(busyQueueAction)}
                              onClick={async () => {
                                setBusyQueueAction(`end-${t.id}`);
                                try {
                                  await onQueueAppendTrackAsDev(t.id);
                                } finally {
                                  setBusyQueueAction(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-purple-400/35 bg-purple-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-purple-100 hover:bg-purple-500/30 disabled:opacity-40"
                              title="Add to the end of the forced Global Stream queue"
                            >
                              <ListPlus className="h-3 w-3 text-purple-300" />
                              <span>+ Queue</span>
                            </button>
                          )}

                          {onToggleTrackGlobalStreamAsDev && (
                            <button
                              type="button"
                              disabled={busyGlobalTrackId === t.id}
                              onClick={async () => {
                                setBusyGlobalTrackId(t.id);
                                try {
                                  await onToggleTrackGlobalStreamAsDev(t);
                                } finally {
                                  setBusyGlobalTrackId(null);
                                }
                              }}
                              className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-40 ${
                                excluded
                                  ? 'border-amber-400/45 bg-amber-500/20 text-amber-100 hover:bg-amber-500/35'
                                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                              }`}
                            >
                              {excluded ? (
                                <>
                                  <Ban className="h-3 w-3 text-amber-300" />
                                  <span>
                                    {busyGlobalTrackId === t.id
                                      ? '...'
                                      : 'Excluded'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Radio className="h-3 w-3 text-emerald-300" />
                                  <span>
                                    {busyGlobalTrackId === t.id
                                      ? '...'
                                      : 'Allowed'}
                                  </span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ================= VERSION 2: PERSONAL CUSTOM GALAXY STREAM ================= */
        <div className="space-y-6">
          {/* Personal Stream Control Banner */}
          <div className="galaxy-glass flex flex-col justify-between gap-5 rounded-3xl p-5 sm:flex-row sm:items-center sm:p-7">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/35 bg-purple-500/20 px-3 py-1 text-xs font-semibold text-purple-100">
                <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                Individual Randomized Galaxy Stream
              </div>
              <h3 className="font-heading text-xl font-bold text-white sm:text-2xl">
                Your Custom Cosmic Shuffle ({enabledTracks.length} of {tracks.length}{' '}
                Tracks Active)
              </h3>
              <p className="max-w-2xl text-xs leading-relaxed text-purple-200/80 sm:text-sm">
                Enable or disable entire playlists, your browser Favourites, or individual music files below. Only your enabled selections will be randomized!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isPersonalActive ? (
                <>
                  <button
                    type="button"
                    onClick={onStopStream}
                    className="inline-flex items-center gap-2 rounded-2xl border border-purple-300/45 bg-purple-500/25 px-5 py-3 text-sm font-bold text-white hover:bg-purple-500/35"
                  >
                    <Pause className="h-4 w-4 fill-current" />
                    <span>Pause Personal Stream</span>
                  </button>
                  <button
                    type="button"
                    disabled={enabledTracks.length === 0}
                    onClick={onReshufflePersonalStream}
                    className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold text-white disabled:opacity-40 sm:text-sm"
                  >
                    <Shuffle className="h-4 w-4" />
                    <span>Reshuffle Mix</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={enabledTracks.length === 0}
                  onClick={onStartPersonalStream}
                  className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white disabled:opacity-40"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start My Personal Stream</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_1.45fr]">
            {/* Enable / Disable Entire Playlists */}
            <div className="galaxy-card space-y-4 rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListMusic className="h-5 w-5 text-purple-300" />
                  <h4 className="font-heading text-base font-bold text-white">
                    Enable / Disable Playlists
                  </h4>
                </div>
                <span className="text-xs text-purple-300/70">
                  {playlists.length} {playlists.length === 1 ? 'playlist' : 'playlists'}
                </span>
              </div>

              {validFavouritesCount > 0 && (
                <button
                  type="button"
                  onClick={onEnableOnlyFavourites}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-100 transition hover:bg-amber-500/25"
                >
                  <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                  <span>
                    Quick Preset: Enable Only My Favourites ({validFavouritesCount})
                  </span>
                </button>
              )}

              {playlists.length === 0 ? (
                <p className="py-6 text-center text-xs text-purple-300/70">
                  No playlists created yet — create playlists in the Playlists tab to toggle whole sets at once!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {playlists.map((pl) => {
                    const status = getPlaylistStreamStatus(
                      pl,
                      validTrackIdsSet,
                      disabledTrackIds
                    );
                    const isEnabled = status.state === 'all';
                    const isPartial = status.state === 'partial';

                    return (
                      <div
                        key={pl.id}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                          isEnabled
                            ? 'border-sky-400/45 bg-sky-950/25'
                            : isPartial
                            ? 'border-purple-400/35 bg-purple-950/25'
                            : 'border-purple-400/15 bg-[#0c0824]/60 opacity-70'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <img
                            src={
                              pl.coverUrl ||
                              generateGalaxyCoverSvg(`playlist:${pl.id}:${pl.name}`)
                            }
                            alt={pl.name}
                            className="h-11 w-11 shrink-0 rounded-xl object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">
                              {pl.name}
                            </p>
                            <p className="text-[11px] text-purple-300/75">
                              {status.enabledCount} / {status.totalValid} tracks enabled
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={status.totalValid === 0}
                          onClick={() =>
                            onTogglePlaylistEnabled(pl, status.state !== 'all')
                          }
                          aria-label={
                            isEnabled ? `Disable playlist ${pl.name}` : `Enable playlist ${pl.name}`
                          }
                          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition disabled:opacity-35 ${
                            isEnabled
                              ? 'border-sky-300/60 bg-gradient-to-r from-purple-500 to-sky-500'
                              : isPartial
                              ? 'border-purple-300/50 bg-purple-600/50'
                              : 'border-purple-400/25 bg-[#09061d]'
                          }`}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                              isEnabled
                                ? 'translate-x-6'
                                : isPartial
                                ? 'translate-x-3.5'
                                : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Toggle by Sub-Genre Tag */}
              {subGenreStats.length > 0 && onToggleSubGenreEnabled && (
                <div className="space-y-2.5 border-t border-purple-400/15 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                      <Hash className="h-3.5 w-3.5 text-sky-300" />
                      Toggle by Sub-Genre Tag
                    </span>
                    <span className="text-[11px] text-purple-300/70">
                      Click to enable/disable
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {subGenreStats.map(({ label, total, enabledCount }) => {
                      const allOn = enabledCount === total;
                      const someOn = enabledCount > 0 && enabledCount < total;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => onToggleSubGenreEnabled(label, !allOn)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                            allOn
                              ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                              : someOn
                                ? 'border-purple-400/45 bg-purple-500/20 text-purple-100'
                                : 'border-purple-400/20 bg-[#0a071d]/70 text-purple-300/65 hover:border-purple-300/45 hover:text-white'
                          }`}
                        >
                          <span className="text-sky-300">#</span>
                          <span>{label}</span>
                          <span className="text-[10px] opacity-75">
                            ({enabledCount}/{total})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Enable / Disable Individual Music Files */}
            <div className="galaxy-card space-y-4 rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-heading text-base font-bold text-white">
                  Enable / Disable Individual Music Files
                </h4>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => onSetAllTracksEnabled(true)}
                    className="font-semibold text-sky-300 hover:underline"
                  >
                    Enable All
                  </button>
                  <span className="text-purple-400/40">·</span>
                  <button
                    type="button"
                    onClick={() => onSetAllTracksEnabled(false)}
                    className="font-semibold text-purple-300/80 hover:text-white hover:underline"
                  >
                    Disable All
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                <input
                  type="text"
                  value={trackFilter}
                  onChange={(e) => setTrackFilter(e.target.value)}
                  placeholder="Filter music files by title, artist, genre, #sub-genre, or @uploader..."
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] py-2 pl-8 pr-3 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                />
              </div>

              <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                {filteredTracks.map((track) => {
                  const enabled = !disabledTrackIds.has(track.id);
                  const isNowPlaying = currentTrackId === track.id && isPersonalActive;
                  const isFav = favouriteTrackIds.has(track.id);

                  return (
                    <div
                      key={track.id}
                      onClick={() => onToggleTrackEnabled(track.id)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                        enabled
                          ? isNowPlaying
                            ? 'border-sky-400/70 bg-sky-500/20'
                            : 'border-purple-400/25 bg-[#120c2e]/85 hover:border-sky-400/40'
                          : 'border-purple-400/10 bg-[#0a071d]/60 opacity-60 hover:opacity-85'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                            enabled
                              ? 'border-sky-300 bg-gradient-to-br from-purple-500 to-sky-400 text-white'
                              : 'border-purple-300/35 bg-transparent text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="line-clamp-2 break-words text-sm font-semibold leading-snug text-white">
                              {track.title}
                            </p>
                            {isFav && (
                              <Star className="h-3 w-3 shrink-0 fill-amber-300 text-amber-300" />
                            )}
                          </div>
                          <p className="truncate text-xs text-purple-300/75">
                            {track.artist} · @{track.uploaderUsername} · {track.genre}
                            {track.subGenres && track.subGenres.length > 0
                              ? ` · ${track.subGenres.map((s) => `#${s}`).join(' ')}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          enabled
                            ? 'bg-sky-500/20 text-sky-200'
                            : 'bg-purple-950/70 text-purple-300/60'
                        }`}
                      >
                        {enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {constellationRoomsProps && (
        <ConstellationRoomsSection {...constellationRoomsProps} />
      )}
    </div>
  );
};
