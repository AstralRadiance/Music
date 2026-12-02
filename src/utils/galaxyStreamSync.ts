import type { GlobalStreamQueueState, Playlist, Track } from '../types';

export interface GlobalStreamUpNextItem {
  track: Track;
  isForced: boolean;
  /** Index within `forcedUpcomingTracks` (0 = next forced song) when `isForced` is true */
  forcedUpcomingIndex?: number;
}

export interface GlobalStreamSnapshot {
  currentTrack: Track;
  offsetSec: number;
  trackDurationSec: number;
  remainingSec: number;
  upNextTracks: Track[];
  upNextItems: GlobalStreamUpNextItem[];
  forcedUpcomingTracks: Track[];
  isForcedNow: boolean;
  forcedBy?: string;
  cycleNumber: number;
}

export interface PersonalStreamPrefs {
  disabledTrackIds: string[];
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  const rand = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getEffectiveDuration(track: Track): number {
  return Number.isFinite(track.duration) && track.duration >= 3 ? track.duration : 20;
}

function computeNaturalUtcSnapshot(
  tracks: Track[],
  nowMs: number
): Omit<
  GlobalStreamSnapshot,
  'upNextItems' | 'forcedUpcomingTracks' | 'isForcedNow' | 'forcedBy'
> | null {
  const eligibleTracks = tracks.filter((t) => !t.excludeFromGlobalStream);
  if (eligibleTracks.length === 0) return null;

  const canonical = [...eligibleTracks].sort((a, b) => {
    const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });

  const durations = canonical.map(getEffectiveDuration);
  const totalCycleSec = durations.reduce((acc, d) => acc + d, 0);
  if (totalCycleSec <= 0) return null;

  const nowSec = Math.max(0, nowMs / 1000);
  const cycleNumber = Math.floor(nowSec / totalCycleSec);
  const posInCycleSec = nowSec - cycleNumber * totalCycleSec;

  const currentOrder = deterministicShuffle(canonical, (cycleNumber ^ 0xa572a1) >>> 0);
  const nextOrder = deterministicShuffle(canonical, ((cycleNumber + 1) ^ 0xa572a1) >>> 0);

  let accumulated = 0;
  let activeIdx = 0;
  let offsetSec = 0;

  for (let i = 0; i < currentOrder.length; i++) {
    const dur = getEffectiveDuration(currentOrder[i]);
    if (posInCycleSec < accumulated + dur || i === currentOrder.length - 1) {
      activeIdx = i;
      offsetSec = Math.max(0, Math.min(dur - 0.05, posInCycleSec - accumulated));
      break;
    }
    accumulated += dur;
  }

  const currentTrack = currentOrder[activeIdx];
  const trackDurationSec = getEffectiveDuration(currentTrack);
  const remainingSec = Math.max(0, trackDurationSec - offsetSec);

  const upNextTracks: Track[] = [];
  const combinedFuture = [...currentOrder.slice(activeIdx + 1), ...nextOrder];
  for (const t of combinedFuture) {
    if (upNextTracks.length >= 4) break;
    upNextTracks.push(t);
  }

  return {
    currentTrack,
    offsetSec,
    trackDurationSec,
    remainingSec,
    upNextTracks,
    cycleNumber,
  };
}

/**
 * Computes the Global Live Galaxy Stream state for any given UTC timestamp,
 * honoring any active Developer-forced Global Stream queue before seamlessly
 * resuming deterministic UTC rotation once the forced queue finishes.
 */
export function computeGlobalSyncedStreamState(
  tracks: Track[],
  nowMs: number,
  forcedQueue?: GlobalStreamQueueState | null
): GlobalStreamSnapshot | null {
  if (tracks.length === 0) return null;

  const trackById = new Map<string, Track>();
  for (const t of tracks) {
    trackById.set(t.id, t);
  }

  if (
    forcedQueue &&
    Array.isArray(forcedQueue.queueTrackIds) &&
    forcedQueue.queueTrackIds.length > 0 &&
    forcedQueue.startedAtMs > 0
  ) {
    const resolvedForced: Track[] = [];
    for (const id of forcedQueue.queueTrackIds) {
      const found = trackById.get(id);
      if (found) resolvedForced.push(found);
    }

    if (resolvedForced.length > 0) {
      const forcedDurations = resolvedForced.map(getEffectiveDuration);
      const totalForcedSec = forcedDurations.reduce((acc, d) => acc + d, 0);
      const elapsedSec = (nowMs - forcedQueue.startedAtMs) / 1000;

      if (elapsedSec >= -1 && elapsedSec < totalForcedSec) {
        const clampedElapsed = Math.max(0, elapsedSec);
        let accumulated = 0;
        let activeIdx = 0;
        let offsetSec = 0;

        for (let i = 0; i < resolvedForced.length; i++) {
          const dur = forcedDurations[i];
          if (clampedElapsed < accumulated + dur || i === resolvedForced.length - 1) {
            activeIdx = i;
            offsetSec = Math.max(0, Math.min(dur - 0.05, clampedElapsed - accumulated));
            break;
          }
          accumulated += dur;
        }

        const currentTrack = resolvedForced[activeIdx];
        const trackDurationSec = forcedDurations[activeIdx];
        const remainingSec = Math.max(0, trackDurationSec - offsetSec);
        const forcedUpcomingTracks = resolvedForced.slice(activeIdx + 1);

        const forcedEndMs = forcedQueue.startedAtMs + totalForcedSec * 1000 + 50;
        const afterForcedNatural = computeNaturalUtcSnapshot(tracks, forcedEndMs);

        const upNextItems: GlobalStreamUpNextItem[] = forcedUpcomingTracks.map(
          (t, idx) => ({
            track: t,
            isForced: true,
            forcedUpcomingIndex: idx,
          })
        );

        if (afterForcedNatural && upNextItems.length < 4) {
          const naturalCandidates = [
            afterForcedNatural.currentTrack,
            ...afterForcedNatural.upNextTracks,
          ];
          for (const nat of naturalCandidates) {
            if (upNextItems.length >= Math.max(4, forcedUpcomingTracks.length)) break;
            upNextItems.push({ track: nat, isForced: false });
          }
        }

        const baseCycle = afterForcedNatural
          ? afterForcedNatural.cycleNumber
          : Math.floor(Math.max(0, nowMs / 1000) / Math.max(1, totalForcedSec));

        return {
          currentTrack,
          offsetSec,
          trackDurationSec,
          remainingSec,
          upNextTracks: upNextItems.map((item) => item.track),
          upNextItems,
          forcedUpcomingTracks,
          isForcedNow: true,
          forcedBy: forcedQueue.updatedBy || 'Developer',
          cycleNumber: baseCycle,
        };
      }
    }
  }

  const natural = computeNaturalUtcSnapshot(tracks, nowMs);
  if (!natural) return null;

  return {
    ...natural,
    upNextItems: natural.upNextTracks.map((t) => ({ track: t, isForced: false })),
    forcedUpcomingTracks: [],
    isForcedNow: false,
  };
}

/**
 * Builds a Global Stream queue payload that immediately forces `trackId` onto the live airwaves
 * at 0:00 while preserving any upcoming Developer-queued songs behind it.
 */
export function buildForcePlayNowQueue(
  trackId: string,
  tracks: Track[],
  nowMs: number,
  existingForcedQueue?: GlobalStreamQueueState | null
): { queueTrackIds: string[]; startedAtMs: number } {
  const currentSnap = computeGlobalSyncedStreamState(
    tracks,
    nowMs,
    existingForcedQueue
  );
  const upcomingForcedIds = currentSnap
    ? currentSnap.forcedUpcomingTracks.map((t) => t.id)
    : [];
  return {
    queueTrackIds: [trackId, ...upcomingForcedIds],
    startedAtMs: Math.round(nowMs),
  };
}

/**
 * Updates the upcoming forced songs on the Global Stream WITHOUT interrupting
 * whichever song is currently playing live right now!
 */
export function buildUpdatedUpcomingGlobalQueue(
  updater: (currentUpcomingForcedIds: string[]) => string[],
  tracks: Track[],
  nowMs: number,
  existingForcedQueue?: GlobalStreamQueueState | null
): { queueTrackIds: string[]; startedAtMs: number } {
  const currentSnap = computeGlobalSyncedStreamState(
    tracks,
    nowMs,
    existingForcedQueue
  );
  const existingUpcoming = currentSnap
    ? currentSnap.forcedUpcomingTracks.map((t) => t.id)
    : [];
  const nextUpcoming = updater(existingUpcoming).filter(Boolean);

  if (!currentSnap) {
    return {
      queueTrackIds: nextUpcoming,
      startedAtMs: nextUpcoming.length > 0 ? Math.round(nowMs) : 0,
    };
  }

  // Anchor startedAtMs to the exact moment the currently-playing song began
  // so currentTrack continues seamlessly with zero audio jump!
  const currentTrackStartedAtMs = Math.round(nowMs - currentSnap.offsetSec * 1000);
  return {
    queueTrackIds: [currentSnap.currentTrack.id, ...nextUpcoming],
    startedAtMs: currentTrackStartedAtMs,
  };
}

export interface ConstellationRoomPlaybackSnapshot {
  currentTrack: Track;
  offsetSec: number;
  trackDurationSec: number;
  upcomingTracks: Track[];
  isPaused: boolean;
}

export function computeConstellationRoomSnapshot(
  tracks: Track[],
  room: {
    queueTrackIds: string[];
    startedAtMs: number;
    isPaused: boolean;
    pausedOffsetSec: number;
  } | null,
  nowMs = Date.now()
): ConstellationRoomPlaybackSnapshot | null {
  if (!room || tracks.length === 0) return null;
  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const orderedPool = room.queueTrackIds
    .map((id) => trackMap.get(id))
    .filter((t): t is Track => Boolean(t));
  const pool = orderedPool.length > 0 ? orderedPool : tracks;
  if (pool.length === 0) return null;

  const durations = pool.map((t) =>
    Math.max(5, Number.isFinite(t.duration) && t.duration > 0 ? t.duration : 180)
  );
  const cycleSec = durations.reduce((s, d) => s + d, 0);
  if (cycleSec <= 0) return null;

  const rawElapsedSec = room.isPaused
    ? Math.max(0, room.pausedOffsetSec || 0)
    : Math.max(0, (nowMs - (room.startedAtMs || nowMs)) / 1000);
  const posInCycle = ((rawElapsedSec % cycleSec) + cycleSec) % cycleSec;

  let acc = 0;
  let activeIdx = 0;
  let offsetSec = 0;
  for (let i = 0; i < pool.length; i++) {
    if (posInCycle < acc + durations[i]) {
      activeIdx = i;
      offsetSec = posInCycle - acc;
      break;
    }
    acc += durations[i];
  }

  const upcomingTracks: Track[] = [];
  for (let step = 1; step <= Math.min(6, pool.length - 1); step++) {
    upcomingTracks.push(pool[(activeIdx + step) % pool.length]);
  }

  return {
    currentTrack: pool[activeIdx],
    offsetSec,
    trackDurationSec: durations[activeIdx],
    upcomingTracks,
    isPaused: room.isPaused,
  };
}

/**
 * Calibrates client clock against server `/api/stream/sync` when running on Express,
 * falling back to 0ms offset (standard UTC clock) on static hosts.
 */
export async function calibrateServerClockOffsetMs(): Promise<number> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1200);
  try {
    const t0 = Date.now();
    const res = await fetch('./api/stream/sync', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const t1 = Date.now();
    window.clearTimeout(timer);
    if (!res.ok) return 0;
    const data = await res.json();
    if (typeof data?.serverNowMs === 'number') {
      const midpoint = t0 + (t1 - t0) / 2;
      return data.serverNowMs - midpoint;
    }
    return 0;
  } catch {
    window.clearTimeout(timer);
    return 0;
  }
}

const PREFS_KEY_PREFIX = 'astral_personal_stream_prefs_v1:';
const VOLUME_PREFS_KEY = 'astral_player_volume_prefs_v1';

export function loadSavedPlayerVolume(): { volume: number; muted: boolean } {
  try {
    const raw = localStorage.getItem(VOLUME_PREFS_KEY);
    if (!raw) return { volume: 0.85, muted: false };
    const parsed = JSON.parse(raw) as { volume?: number; muted?: boolean };
    const vol =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : 0.85;
    return {
      volume: vol,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { volume: 0.85, muted: false };
  }
}

export function savePlayerVolume(volume: number, muted: boolean): void {
  try {
    localStorage.setItem(
      VOLUME_PREFS_KEY,
      JSON.stringify({
        volume: Math.max(0, Math.min(1, volume)),
        muted: Boolean(muted),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadPersonalStreamPrefs(userId: string | null): PersonalStreamPrefs {
  try {
    const raw = localStorage.getItem(`${PREFS_KEY_PREFIX}${userId || 'guest'}`);
    if (!raw) return { disabledTrackIds: [] };
    const parsed = JSON.parse(raw) as Partial<PersonalStreamPrefs>;
    return {
      disabledTrackIds: Array.isArray(parsed.disabledTrackIds)
        ? parsed.disabledTrackIds.map(String)
        : [],
    };
  } catch {
    return { disabledTrackIds: [] };
  }
}

export function savePersonalStreamPrefs(
  userId: string | null,
  prefs: PersonalStreamPrefs
): void {
  try {
    localStorage.setItem(
      `${PREFS_KEY_PREFIX}${userId || 'guest'}`,
      JSON.stringify(prefs)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getPlaylistStreamStatus(
  playlist: Playlist,
  validTrackIds: Set<string>,
  disabledSet: Set<string>
): { totalValid: number; enabledCount: number; state: 'all' | 'partial' | 'none' } {
  const resolved = playlist.trackIds.filter((id) => validTrackIds.has(id));
  const totalValid = resolved.length;
  if (totalValid === 0) {
    return { totalValid: 0, enabledCount: 0, state: 'none' };
  }
  const enabledCount = resolved.filter((id) => !disabledSet.has(id)).length;
  const state =
    enabledCount === totalValid ? 'all' : enabledCount === 0 ? 'none' : 'partial';
  return { totalValid, enabledCount, state };
}

export function buildRandomizedTrackIds(
  tracks: Track[],
  avoidFirstId?: string | null
): string[] {
  const ids = tracks.map((t) => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (avoidFirstId && ids.length > 1 && ids[0] === avoidFirstId) {
    const swapIdx = 1 + Math.floor(Math.random() * (ids.length - 1));
    [ids[0], ids[swapIdx]] = [ids[swapIdx], ids[0]];
  }
  return ids;
}
