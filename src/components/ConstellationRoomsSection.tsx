import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Globe,
  Headphones,
  KeyRound,
  ListMusic,
  Lock,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Share2,
  SkipForward,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  ConstellationRoomState,
  ConstellationRoomSummary,
  Playlist,
  SaveConstellationRoomInput,
  Track,
  User,
} from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { computeConstellationRoomSnapshot } from '../utils/galaxyStreamSync';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
} from '../utils/lyricsAndShare';
import { UserAvatar } from './UserAvatar';

const VIBE_PRESETS = [
  'Cosmic Chill',
  'Late-Night OST',
  'Synthwave Cruise',
  'Study Nebula',
  'Boss Fight Hype',
];

const ROOM_EMOJIS = ['✨', '🪐', '🔥', '💜', '🌙', '🎵'] as const;

export interface ConstellationRoomsSectionProps {
  tracks: Track[];
  playlists: Playlist[];
  publicRooms: ConstellationRoomSummary[];
  activeRoom: ConstellationRoomState | null;
  isTunedInRoom: boolean;
  clockOffsetMs: number;
  stargazerClientId: string;
  currentUser: User | null;
  userAvatars: Record<string, string>;
  isDevMode: boolean;
  onCreateRoom: (input: SaveConstellationRoomInput) => Promise<void>;
  onJoinRoom: (slug: string, accessCode?: string) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onDissolveRoom: (slug: string) => Promise<void>;
  onTuneInActiveRoom: () => void;
  onStopRoomAudio: () => void;
  onUpdateRoomPlayback: (changes: {
    queueTrackIds?: string[];
    startedAtMs?: number;
    isPaused?: boolean;
    pausedOffsetSec?: number;
    allowGuestDj?: boolean;
  }) => Promise<void>;
  onPostRoomChat: (body: string, guestName?: string) => Promise<void>;
  onSendRoomReaction: (emoji: string) => Promise<void>;
  onOpenUserProfile?: (username: string) => void;
}

export const ConstellationRoomsSection: React.FC<
  ConstellationRoomsSectionProps
> = ({
  tracks,
  playlists,
  publicRooms,
  activeRoom,
  isTunedInRoom,
  clockOffsetMs,
  stargazerClientId,
  currentUser,
  userAvatars,
  isDevMode,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onDissolveRoom,
  onTuneInActiveRoom,
  onStopRoomAudio,
  onUpdateRoomPlayback,
  onPostRoomChat,
  onSendRoomReaction,
  onOpenUserProfile,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomSlug, setRoomSlug] = useState('');
  const [vibeTag, setVibeTag] = useState('Cosmic Chill');
  const [isPrivate, setIsPrivate] = useState(true);
  const [accessCode, setAccessCode] = useState('');
  const [allowGuestDj, setAllowGuestDj] = useState(true);
  const [guestHostName, setGuestHostName] = useState('');
  const [seedPlaylistId, setSeedPlaylistId] = useState<string>('all');
  const [creating, setCreating] = useState(false);

  const [joinSlugInput, setJoinSlugInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joining, setJoining] = useState(false);

  const [chatText, setChatText] = useState('');
  const [guestChatName, setGuestChatName] = useState('');
  const [djSearch, setDjSearch] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);

  const nowMs = Date.now() + clockOffsetMs;
  const roomSnapshot = useMemo(
    () => computeConstellationRoomSnapshot(tracks, activeRoom, nowMs),
    [tracks, activeRoom, nowMs]
  );

  const isRoomHost = Boolean(
    activeRoom &&
      (activeRoom.hostClientId === stargazerClientId ||
        (currentUser &&
          activeRoom.hostUsername.toLowerCase() ===
            currentUser.username.toLowerCase()))
  );
  const canControlRoomDj = Boolean(
    activeRoom && (isRoomHost || isDevMode || activeRoom.allowGuestDj)
  );

  const filteredDjTracks = useMemo(() => {
    const q = djSearch.trim().toLowerCase();
    const list = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            (t.genre || '').toLowerCase().includes(q)
        )
      : tracks;
    return list.slice(0, 8);
  }, [tracks, djSearch]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || creating) return;
    setCreating(true);
    try {
      let initialQueueIds: string[] = [];
      if (seedPlaylistId !== 'all') {
        const pl = playlists.find((p) => p.id === seedPlaylistId);
        if (pl) initialQueueIds = pl.trackIds;
      }
      if (initialQueueIds.length === 0) {
        initialQueueIds = tracks.slice(0, 20).map((t) => t.id);
      }

      await onCreateRoom({
        slug: roomSlug.trim() || roomName.trim(),
        name: roomName.trim(),
        vibeTag,
        isPrivate,
        accessCode: accessCode.trim() || null,
        allowGuestDj,
        clientId: stargazerClientId,
        guestName: guestHostName.trim() || undefined,
        queueTrackIds: initialQueueIds,
        startedAtMs: Math.round(Date.now() + clockOffsetMs),
      });
      setCreateOpen(false);
      setRoomName('');
      setRoomSlug('');
      setAccessCode('');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinBySlug = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = joinSlugInput.trim();
    if (!raw || joining) return;
    // Allow pasting either a slug or a full ?room=... URL!
    let extractedSlug = raw;
    try {
      if (raw.includes('?')) {
        const u = new URL(raw, window.location.origin);
        extractedSlug = u.searchParams.get('room') || raw;
      }
    } catch {
      // keep raw
    }
    setJoining(true);
    try {
      await onJoinRoom(extractedSlug.toLowerCase(), joinCodeInput.trim() || undefined);
      setJoinSlugInput('');
      setJoinCodeInput('');
    } finally {
      setJoining(false);
    }
  };

  const handleCopyRoomInvite = async () => {
    if (!activeRoom) return;
    const url = buildDeepLinkUrl({ roomSlug: activeRoom.slug });
    const ok = await copyShareUrlToClipboard(url);
    if (ok) {
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const handleForcePlayRoomTrack = async (track: Track) => {
    if (!activeRoom) return;
    const rest = activeRoom.queueTrackIds.filter((id) => id !== track.id);
    await onUpdateRoomPlayback({
      queueTrackIds: [track.id, ...rest],
      startedAtMs: Math.round(Date.now() + clockOffsetMs),
      isPaused: false,
      pausedOffsetSec: 0,
    });
  };

  const handleQueueNextRoomTrack = async (track: Track) => {
    if (!activeRoom || !roomSnapshot) return;
    const curId = roomSnapshot.currentTrack.id;
    const rest = activeRoom.queueTrackIds.filter(
      (id) => id !== curId && id !== track.id
    );
    const anchoredStart = Math.round(
      Date.now() + clockOffsetMs - roomSnapshot.offsetSec * 1000
    );
    await onUpdateRoomPlayback({
      queueTrackIds: [curId, track.id, ...rest],
      startedAtMs: anchoredStart,
    });
  };

  const handleToggleRoomPause = async () => {
    if (!activeRoom || !roomSnapshot) return;
    if (activeRoom.isPaused) {
      await onUpdateRoomPlayback({
        isPaused: false,
        startedAtMs: Math.round(
          Date.now() + clockOffsetMs - roomSnapshot.offsetSec * 1000
        ),
      });
    } else {
      await onUpdateRoomPlayback({
        isPaused: true,
        pausedOffsetSec: roomSnapshot.offsetSec,
      });
    }
  };

  const handleSkipRoomTrack = async () => {
    if (!activeRoom || !roomSnapshot) return;
    const nextTrack = roomSnapshot.upcomingTracks[0];
    if (!nextTrack) return;
    await handleForcePlayRoomTrack(nextTrack);
  };

  return (
    <div className="galaxy-glass rounded-3xl border border-indigo-400/30 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/45 bg-indigo-500/20 px-3 py-1 text-xs font-bold text-indigo-100">
              <Users className="h-3.5 w-3.5 text-sky-300" />
              CONSTELLATION LISTENING ROOMS
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
              <Clock className="h-3 w-3" />
              Ephemeral 2h Auto-Clean · 0 Audio Storage Used
            </span>
          </div>
          <p className="text-xs text-purple-200/80 sm:text-sm">
            Spin up an invite-only or public room (`?room=...`) with synced playback,
            Host / Pass-the-Aux DJ queue, live chat, and starlight reactions.
          </p>
        </div>

        {!activeRoom && (
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold text-white sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>{createOpen ? 'Cancel' : 'Create Constellation Room'}</span>
          </button>
        )}
      </div>

      {/* Create Room Drawer */}
      {!activeRoom && createOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="mt-4 space-y-3 rounded-2xl border border-purple-400/25 bg-[#0c0824]/90 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-200">
                Room Name *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="e.g. Late-Night OST Stargazing"
                className="w-full rounded-xl border border-purple-400/25 bg-[#130d35] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-200">
                Custom Invite Slug (optional)
              </label>
              <input
                type="text"
                maxLength={48}
                value={roomSlug}
                onChange={(e) => setRoomSlug(e.target.value)}
                placeholder="e.g. midnight-ost"
                className="w-full rounded-xl border border-purple-400/25 bg-[#130d35] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-200">
                Vibe Tag
              </label>
              <select
                value={vibeTag}
                onChange={(e) => setVibeTag(e.target.value)}
                className="w-full rounded-xl border border-purple-400/25 bg-[#130d35] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              >
                {VIBE_PRESETS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-200">
                Starting Setlist
              </label>
              <select
                value={seedPlaylistId}
                onChange={(e) => setSeedPlaylistId(e.target.value)}
                className="w-full rounded-xl border border-purple-400/25 bg-[#130d35] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
              >
                <option value="all">Catalog Mix (Up to 20 Songs)</option>
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    Playlist: {pl.name} ({pl.trackIds.length})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-200">
                Optional Room Code
              </label>
              <input
                type="text"
                maxLength={24}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Leave blank for 1-click link"
                className="w-full rounded-xl border border-purple-400/25 bg-[#130d35] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {!currentUser && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-200">
                Your Host Nickname
              </label>
              <input
                type="text"
                maxLength={24}
                value={guestHostName}
                onChange={(e) => setGuestHostName(e.target.value)}
                placeholder="Stargazer Host"
                className="w-full rounded-xl border border-purple-400/25 bg-[#130d35] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:max-w-xs"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPrivate((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  isPrivate
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                    : 'border-sky-400/50 bg-sky-500/20 text-sky-100'
                }`}
              >
                {isPrivate ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Invite-Only (Unlisted Link)</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-3.5 w-3.5" />
                    <span>Listed in Public Directory</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAllowGuestDj((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  allowGuestDj
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                    : 'border-purple-400/25 bg-[#130d35] text-purple-200'
                }`}
              >
                <Headphones className="h-3.5 w-3.5" />
                <span>
                  {allowGuestDj ? 'Pass-the-Aux: Everyone DJs' : 'Host-Only DJ'}
                </span>
              </button>
            </div>

            <button
              type="submit"
              disabled={creating || tracks.length === 0}
              className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{creating ? 'Launching Room...' : 'Launch Room Now'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Lobby View (Join Invite Link or Browse Active Public Rooms) */}
      {!activeRoom && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <form
            onSubmit={handleJoinBySlug}
            className="flex flex-col justify-between gap-2.5 rounded-2xl border border-purple-400/20 bg-[#0d0826]/80 p-4"
          >
            <div>
              <p className="text-xs font-bold text-white">
                Have a Private Invite Link or Room Slug?
              </p>
              <p className="text-[11px] text-purple-300/75">
                Paste a `?room=...` link or slug (and room code if protected).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={joinSlugInput}
                onChange={(e) => setJoinSlugInput(e.target.value)}
                placeholder="Room slug or ?room= link..."
                className="min-w-[140px] flex-1 rounded-xl border border-purple-400/25 bg-[#140e38] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                placeholder="Code (optional)"
                className="w-28 rounded-xl border border-purple-400/25 bg-[#140e38] px-2.5 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!joinSlugInput.trim() || joining}
                className="rounded-xl border border-sky-400/45 bg-sky-500/20 px-3.5 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30 disabled:opacity-45"
              >
                {joining ? 'Joining...' : 'Join'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-purple-400/20 bg-[#0d0826]/80 p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold text-white">
                Open Public Constellation Rooms ({publicRooms.length})
              </p>
              <span className="text-[10px] text-purple-300/65">
                Private rooms stay hidden
              </span>
            </div>
            {publicRooms.length === 0 ? (
              <p className="py-3 text-xs text-purple-300/70">
                No public rooms live right now — create one above or share an
                invite-only link with friends!
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {publicRooms.map((rm) => (
                  <div
                    key={rm.slug}
                    className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/25 bg-[#150f38]/85 p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-white">
                          {rm.name}
                        </p>
                        {rm.hasAccessCode && (
                          <KeyRound className="h-3 w-3 shrink-0 text-amber-300" />
                        )}
                      </div>
                      <p className="truncate text-[10px] text-purple-300/75">
                        Host @{rm.hostUsername} · {rm.vibeTag} · {rm.listenerCount}{' '}
                        live
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (rm.hasAccessCode) {
                          setJoinSlugInput(rm.slug);
                        } else {
                          onJoinRoom(rm.slug);
                        }
                      }}
                      className="shrink-0 rounded-lg border border-sky-400/45 bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-100 hover:bg-sky-500/30"
                    >
                      Enter
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Constellation Room View */}
      {activeRoom && (
        <div className="mt-4 space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0c0826]/95 p-4">
            {/* Floating Starlight Reactions */}
            <div className="pointer-events-none absolute inset-x-4 bottom-3 top-3 overflow-hidden">
              {activeRoom.recentReactions.slice(-12).map((rxn, idx) => (
                <div
                  key={rxn.id}
                  style={{ left: `${10 + ((idx * 19) % 78)}%` }}
                  className="animate-bounce absolute bottom-3 flex items-center gap-1 rounded-full bg-[#170f3c]/90 px-2 py-0.5 text-xs shadow-lg"
                >
                  <span>{rxn.emoji}</span>
                  {rxn.username && (
                    <span className="text-[10px] text-sky-200">
                      @{rxn.username}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-purple-400/20 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-heading text-base font-bold text-white sm:text-lg">
                    {activeRoom.name}
                  </h3>
                  <span className="rounded-full border border-purple-400/30 bg-purple-500/20 px-2 py-0.5 text-[10px] font-semibold text-purple-100">
                    {activeRoom.vibeTag}
                  </span>
                  {activeRoom.isPrivate && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      <Lock className="h-2.5 w-2.5" />
                      Invite-Only
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-purple-300/80">
                  Hosted by @{activeRoom.hostUsername} · Slug:{' '}
                  <code className="text-sky-200">?room={activeRoom.slug}</code> ·{' '}
                  {activeRoom.activeListeners.length} in room
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyRoomInvite}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/30"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>Invite Copied!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Copy Invite Link</span>
                    </>
                  )}
                </button>

                {(isRoomHost || isDevMode) && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRoomPlayback({
                        allowGuestDj: !activeRoom.allowGuestDj,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                      activeRoom.allowGuestDj
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                        : 'border-purple-400/25 bg-[#150f38] text-purple-200'
                    }`}
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    <span>
                      {activeRoom.allowGuestDj ? 'Pass-the-Aux ON' : 'Host DJ Only'}
                    </span>
                  </button>
                )}

                {(isRoomHost || isDevMode) && (
                  <button
                    type="button"
                    onClick={() => onDissolveRoom(activeRoom.slug)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
                    title="Close and delete room immediately (0 residual storage)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Dissolve</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="rounded-xl border border-purple-400/25 bg-[#150f38] px-3 py-1.5 text-xs font-semibold text-purple-200 hover:text-white"
                >
                  Leave Room
                </button>
              </div>
            </div>

            {/* Room Playback & Controls */}
            {roomSnapshot && (
              <div className="relative z-10 mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={
                      roomSnapshot.currentTrack.coverUrl ||
                      generateGalaxyCoverSvg(
                        `${roomSnapshot.currentTrack.id}:${roomSnapshot.currentTrack.title}:${roomSnapshot.currentTrack.uploaderUsername}`
                      )
                    }
                    alt={roomSnapshot.currentTrack.title}
                    className="h-16 w-16 shrink-0 rounded-2xl border border-purple-300/30 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      {activeRoom.isPaused
                        ? 'Room Paused'
                        : 'Synced Room Broadcast'}
                    </p>
                    <h4 className="font-heading truncate text-sm font-bold text-white sm:text-base">
                      {roomSnapshot.currentTrack.title}
                    </h4>
                    <p className="truncate text-xs text-purple-200/80">
                      {roomSnapshot.currentTrack.artist} ·{' '}
                      {formatDuration(roomSnapshot.offsetSec)} /{' '}
                      {formatDuration(roomSnapshot.trackDurationSec)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isTunedInRoom ? (
                    <button
                      type="button"
                      onClick={onStopRoomAudio}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/20 px-3.5 py-2 text-xs font-bold text-amber-100"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Mute My Speaker</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onTuneInActiveRoom}
                      className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>Tune In Audio</span>
                    </button>
                  )}

                  {canControlRoomDj && (
                    <>
                      <button
                        type="button"
                        onClick={handleToggleRoomPause}
                        className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-[#150f38] px-3 py-2 text-xs font-semibold text-purple-100 hover:border-sky-400/50"
                      >
                        {activeRoom.isPaused ? (
                          <>
                            <Play className="h-3.5 w-3.5 fill-current text-emerald-300" />
                            <span>Resume Room</span>
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5 text-amber-300" />
                            <span>Pause Room</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleSkipRoomTrack}
                        className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-[#150f38] px-3 py-2 text-xs font-semibold text-purple-100 hover:border-sky-400/50"
                      >
                        <SkipForward className="h-3.5 w-3.5 text-sky-300" />
                        <span>Skip</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Presence + Starlight Reactions */}
            <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-purple-400/15 pt-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-purple-200/85">
                  In Room:
                </span>
                <div className="flex -space-x-1.5">
                  {activeRoom.activeListeners.slice(0, 10).map((l) => {
                    const uname = l.username || 'Stargazer';
                    const av =
                      l.avatarUrl || userAvatars[uname.toLowerCase()] || null;
                    return (
                      <button
                        key={l.clientId}
                        type="button"
                        onClick={() => l.username && onOpenUserProfile?.(l.username)}
                        title={l.username ? `@${l.username}` : 'Guest Stargazer'}
                        className="rounded-full border border-[#0c0826]"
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
              </div>

              <div className="flex items-center gap-1">
                {ROOM_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => onSendRoomReaction(em)}
                    className="rounded-lg border border-purple-400/20 bg-[#150f38] px-2 py-1 text-sm transition hover:scale-110 hover:border-sky-400/45"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Co-DJ Song Picker + Room Chat Grid */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* DJ Deck */}
            <div className="space-y-2.5 rounded-2xl border border-purple-400/20 bg-[#0d0826]/85 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <ListMusic className="h-4 w-4 text-sky-300" />
                  Room Setlist &amp; Aux Deck
                </span>
                <span className="text-[10px] text-purple-300/70">
                  {canControlRoomDj ? 'DJ Controls Unlocked' : 'Host-Only DJ'}
                </span>
              </div>

              {canControlRoomDj && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                  <input
                    type="text"
                    value={djSearch}
                    onChange={(e) => setDjSearch(e.target.value)}
                    placeholder="Search catalog to play now or queue next..."
                    className="w-full rounded-xl border border-purple-400/25 bg-[#140e38] py-1.5 pl-8 pr-3 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              )}

              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {(canControlRoomDj
                  ? filteredDjTracks
                  : roomSnapshot?.upcomingTracks || []
                ).map((tr) => (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/15 bg-[#140e38]/80 px-2.5 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        {tr.title}
                      </p>
                      <p className="truncate text-[10px] text-purple-300/70">
                        {tr.artist} · {formatDuration(tr.duration)}
                      </p>
                    </div>
                    {canControlRoomDj && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleForcePlayRoomTrack(tr)}
                          className="rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30"
                        >
                          Play Now
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQueueNextRoomTrack(tr)}
                          className="rounded-lg border border-purple-400/30 bg-purple-500/15 px-2 py-1 text-[10px] font-semibold text-purple-100 hover:bg-purple-500/25"
                        >
                          + Next
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Room Lounge Chat */}
            <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-purple-400/20 bg-[#0d0826]/85 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <MessageCircle className="h-4 w-4 text-sky-300" />
                  Room Chat ({activeRoom.chatMessages.length}/30)
                </span>
              </div>

              <div className="max-h-44 min-h-[110px] space-y-1.5 overflow-y-auto pr-1">
                {activeRoom.chatMessages.length === 0 ? (
                  <p className="py-6 text-center text-xs text-purple-300/60">
                    Say hello to your fellow room Stargazers!
                  </p>
                ) : (
                  activeRoom.chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-purple-400/15 bg-[#140e38]/75 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-bold text-sky-200">
                        @{msg.authorUsername}:
                      </span>{' '}
                      <span className="text-purple-50">{msg.body}</span>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  const body = chatText;
                  setChatText('');
                  await onPostRoomChat(body, guestChatName.trim() || undefined);
                }}
                className="flex flex-wrap gap-1.5"
              >
                {!currentUser && (
                  <input
                    type="text"
                    maxLength={20}
                    value={guestChatName}
                    onChange={(e) => setGuestChatName(e.target.value)}
                    placeholder="Nickname"
                    className="w-24 rounded-xl border border-purple-400/25 bg-[#140e38] px-2.5 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                  />
                )}
                <input
                  type="text"
                  maxLength={240}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Send message to room..."
                  className="min-w-[140px] flex-1 rounded-xl border border-purple-400/25 bg-[#140e38] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="galaxy-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
