import type { Playlist, Track } from '../types';

export interface GlobalStreamSnapshot {
  currentTrack: Track;
  offsetSec: number;
  trackDurationSec: number;
  remainingSec: number;
  upNextTracks: Track[];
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

/**
 * Computes the deterministic Global Live Galaxy Stream state for any given UTC timestamp.
 * Every user tuned in at `nowMs` hears the exact same track at the exact same timestamp.
 */
export function computeGlobalSyncedStreamState(
  tracks: Track[],
  nowMs: number
): GlobalStreamSnapshot | null {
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
