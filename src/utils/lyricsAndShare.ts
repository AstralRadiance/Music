export interface ParsedLyricLine {
  timeSec: number | null;
  text: string;
}

export interface ParsedLyricsResult {
  isSynced: boolean;
  lines: ParsedLyricLine[];
}

const LRC_TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_METADATA_TAG_REGEX = /^\[(ar|ti|al|by|offset|length|re|ve):.*\]$/i;

/**
 * Parses `.lrc` timestamped lyrics (`[mm:ss.xx] line`) or plain multi-line lyrics.
 * Supports multiple timestamps on a single line (e.g. `[00:12.00][01:14.50] Chorus`).
 */
export function parseLyrics(rawLyrics?: string | null): ParsedLyricsResult {
  if (!rawLyrics || !rawLyrics.trim()) {
    return { isSynced: false, lines: [] };
  }

  const rawLines = rawLyrics.replace(/\r\n/g, '\n').split('\n');
  const syncedEntries: ParsedLyricLine[] = [];
  const plainEntries: ParsedLyricLine[] = [];
  let foundAnyTimestamp = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      plainEntries.push({ timeSec: null, text: '' });
      continue;
    }
    if (LRC_METADATA_TAG_REGEX.test(trimmed)) {
      continue;
    }

    const matches = Array.from(trimmed.matchAll(LRC_TIMESTAMP_REGEX));
    if (matches.length > 0) {
      foundAnyTimestamp = true;
      const lyricText = trimmed.replace(LRC_TIMESTAMP_REGEX, '').trim();
      for (const m of matches) {
        const mins = Number(m[1] || 0);
        const secs = Number(m[2] || 0);
        const fracRaw = m[3] || '0';
        const frac =
          fracRaw.length === 1
            ? Number(fracRaw) / 10
            : fracRaw.length === 2
              ? Number(fracRaw) / 100
              : Number(fracRaw) / 1000;
        const totalSec = mins * 60 + secs + frac;
        syncedEntries.push({
          timeSec: Number.isFinite(totalSec) ? Math.max(0, totalSec) : 0,
          text: lyricText || '♪',
        });
      }
    } else {
      plainEntries.push({ timeSec: null, text: trimmed });
      syncedEntries.push({ timeSec: null, text: trimmed });
    }
  }

  if (foundAnyTimestamp) {
    const timed = syncedEntries
      .filter((l) => l.timeSec !== null)
      .sort((a, b) => (a.timeSec ?? 0) - (b.timeSec ?? 0));
    return {
      isSynced: timed.length > 0,
      lines: timed,
    };
  }

  // Trim trailing empty lines on plain lyrics
  while (
    plainEntries.length > 0 &&
    plainEntries[plainEntries.length - 1].text === ''
  ) {
    plainEntries.pop();
  }

  return {
    isSynced: false,
    lines: plainEntries,
  };
}

export function findActiveLyricIndex(
  lines: ParsedLyricLine[],
  currentTimeSec: number
): number {
  if (!lines.length) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSec;
    if (t === null) continue;
    if (currentTimeSec + 0.12 >= t) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export interface DeepLinkTarget {
  trackId?: string;
  timeSec?: number;
  playlistId?: string;
  streamGlobal?: boolean;
  roomSlug?: string;
  username?: string;
}

export function parseDeepLinkSearch(search: string): DeepLinkTarget | null {
  if (!search) return null;
  const params = new URLSearchParams(
    search.startsWith('?') ? search : `?${search}`
  );

  const trackId = params.get('track')?.trim() || undefined;
  const rawT = params.get('t')?.trim();
  const parsedT = rawT ? Number(rawT) : NaN;
  const timeSec =
    Number.isFinite(parsedT) && parsedT >= 0 ? parsedT : undefined;
  const playlistId = params.get('playlist')?.trim() || undefined;
  const streamGlobal = params.get('stream')?.trim().toLowerCase() === 'global';
  const roomSlug = params.get('room')?.trim().toLowerCase() || undefined;
  const rawUser = params.get('user')?.trim().replace(/^@/, '') || undefined;

  if (!trackId && !playlistId && !streamGlobal && !roomSlug && !rawUser) {
    return null;
  }

  return {
    trackId,
    timeSec,
    playlistId,
    streamGlobal,
    roomSlug,
    username: rawUser,
  };
}

export function buildDeepLinkUrl(
  target: DeepLinkTarget,
  baseHref?: string
): string {
  const fallbackBase =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://astralradiance.github.io/Music/';
  const url = new URL(baseHref || fallbackBase);
  url.search = '';

  if (target.trackId) {
    url.searchParams.set('track', target.trackId);
    if (
      typeof target.timeSec === 'number' &&
      Number.isFinite(target.timeSec) &&
      target.timeSec >= 1
    ) {
      url.searchParams.set('t', String(Math.floor(target.timeSec)));
    }
  }
  if (target.playlistId) {
    url.searchParams.set('playlist', target.playlistId);
  }
  if (target.streamGlobal) {
    url.searchParams.set('stream', 'global');
  }
  if (target.roomSlug) {
    const cleanSlug = target.roomSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-+|-+$)/g, '')
      .slice(0, 48);
    if (cleanSlug) {
      url.searchParams.set('room', cleanSlug);
    }
  }
  if (target.username) {
    url.searchParams.set('user', target.username.replace(/^@/, ''));
  }

  return url.toString();
}

export async function copyShareUrlToClipboard(url: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

const CLIENT_ID_STORAGE_KEY = 'astral_stargazer_client_id_v1';

export function getOrCreateStargazerClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
    const bytes = new Uint8Array(8);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const created = `sg-${hex}`;
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `sg-${Math.random().toString(36).slice(2, 12)}`;
  }
}
