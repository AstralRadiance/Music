import type { Track } from '../types';

const WRAPPED_STORAGE_KEY = 'astral_cosmic_wrapped_v1';

export interface StoredCosmicWrappedData {
  totalSecondsListened: number;
  totalTrackPlays: number;
  trackPlayCounts: Record<string, number>;
  trackSeconds: Record<string, number>;
  genreSeconds: Record<string, number>;
  artistSeconds: Record<string, number>;
  activeDates: string[]; // YYYY-MM-DD capped to last 60 days
  updatedAt: string;
}

export interface CosmicListenerArchetype {
  title: string;
  badge: string;
  description: string;
}

export interface CosmicWrappedReport {
  minutesTunedIn: number;
  hoursTunedIn: number;
  totalSecondsListened: number;
  songsPlayed: number;
  currentStreakDays: number;
  longestStreakDays: number;
  archetype: CosmicListenerArchetype;
  topTracks: Array<{ track: Track; plays: number; minutes: number }>;
  topGenres: Array<{ genre: string; minutes: number; sharePercent: number }>;
  topArtists: Array<{ artist: string; minutes: number }>;
}

export interface WeeklyNebulaCharts {
  trendingThisWeek: Array<{ track: Track; score: number; localPlays: number }>;
  supernovaClassics: Track[];
  personalHeavyRotation: Array<{ track: Track; plays: number }>;
}

function emptyWrappedData(): StoredCosmicWrappedData {
  return {
    totalSecondsListened: 0,
    totalTrackPlays: 0,
    trackPlayCounts: {},
    trackSeconds: {},
    genreSeconds: {},
    artistSeconds: {},
    activeDates: [],
    updatedAt: new Date().toISOString(),
  };
}

export function loadCosmicWrappedData(): StoredCosmicWrappedData {
  try {
    const raw = localStorage.getItem(WRAPPED_STORAGE_KEY);
    if (!raw) return emptyWrappedData();
    const parsed = JSON.parse(raw) as Partial<StoredCosmicWrappedData>;
    return {
      totalSecondsListened: Math.max(0, Number(parsed.totalSecondsListened || 0)),
      totalTrackPlays: Math.max(0, Number(parsed.totalTrackPlays || 0)),
      trackPlayCounts:
        parsed.trackPlayCounts && typeof parsed.trackPlayCounts === 'object'
          ? parsed.trackPlayCounts
          : {},
      trackSeconds:
        parsed.trackSeconds && typeof parsed.trackSeconds === 'object'
          ? parsed.trackSeconds
          : {},
      genreSeconds:
        parsed.genreSeconds && typeof parsed.genreSeconds === 'object'
          ? parsed.genreSeconds
          : {},
      artistSeconds:
        parsed.artistSeconds && typeof parsed.artistSeconds === 'object'
          ? parsed.artistSeconds
          : {},
      activeDates: Array.isArray(parsed.activeDates)
        ? parsed.activeDates.map(String).slice(-60)
        : [],
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return emptyWrappedData();
  }
}

function capMapEntries(
  map: Record<string, number>,
  maxEntries: number
): Record<string, number> {
  const entries = Object.entries(map).filter(([, v]) => Number.isFinite(v) && v > 0);
  if (entries.length <= maxEntries) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, maxEntries));
}

export function recordListeningPulse(
  track: Pick<Track, 'id' | 'genre' | 'artist' | 'uploaderUsername'>,
  deltaSeconds: number,
  isNewPlayStart = false
): StoredCosmicWrappedData {
  const current = loadCosmicWrappedData();
  const clampedSec = Math.max(0, Math.min(30, deltaSeconds));
  if (clampedSec <= 0 && !isNewPlayStart) return current;

  current.totalSecondsListened += clampedSec;
  if (isNewPlayStart) {
    current.totalTrackPlays += 1;
    current.trackPlayCounts[track.id] = (current.trackPlayCounts[track.id] || 0) + 1;
  }
  if (clampedSec > 0) {
    current.trackSeconds[track.id] = (current.trackSeconds[track.id] || 0) + clampedSec;
    const genreKey = (track.genre || 'Cosmic').trim() || 'Cosmic';
    current.genreSeconds[genreKey] =
      (current.genreSeconds[genreKey] || 0) + clampedSec;
    const artistKey =
      (track.artist || track.uploaderUsername || 'Unknown Artist').trim() ||
      'Unknown Artist';
    current.artistSeconds[artistKey] =
      (current.artistSeconds[artistKey] || 0) + clampedSec;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  if (!current.activeDates.includes(todayIso)) {
    current.activeDates = [...current.activeDates, todayIso].sort().slice(-60);
  }

  current.trackPlayCounts = capMapEntries(current.trackPlayCounts, 100);
  current.trackSeconds = capMapEntries(current.trackSeconds, 100);
  current.genreSeconds = capMapEntries(current.genreSeconds, 30);
  current.artistSeconds = capMapEntries(current.artistSeconds, 40);
  current.updatedAt = new Date().toISOString();

  try {
    localStorage.setItem(WRAPPED_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore quota
  }
  return current;
}

export function resetCosmicWrappedData(): StoredCosmicWrappedData {
  const fresh = emptyWrappedData();
  try {
    localStorage.setItem(WRAPPED_STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

function computeDayStreaks(activeDates: string[]): {
  currentStreakDays: number;
  longestStreakDays: number;
} {
  if (activeDates.length === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }
  const unique = Array.from(new Set(activeDates)).sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    const prevMs = Date.parse(`${unique[i - 1]}T00:00:00Z`);
    const curMs = Date.parse(`${unique[i]}T00:00:00Z`);
    const diffDays = Math.round((curMs - prevMs) / 86_400_000);
    if (diffDays === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const yesterdayIso = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const lastActive = unique[unique.length - 1];
  if (lastActive !== todayIso && lastActive !== yesterdayIso) {
    return { currentStreakDays: 0, longestStreakDays: longest };
  }

  let curStreak = 1;
  for (let i = unique.length - 1; i >= 1; i--) {
    const prevMs = Date.parse(`${unique[i - 1]}T00:00:00Z`);
    const curMs = Date.parse(`${unique[i]}T00:00:00Z`);
    if (Math.round((curMs - prevMs) / 86_400_000) === 1) {
      curStreak += 1;
    } else {
      break;
    }
  }
  return { currentStreakDays: curStreak, longestStreakDays: longest };
}

function pickArchetype(
  topGenre: string | undefined,
  minutes: number,
  songsPlayed: number
): CosmicListenerArchetype {
  const g = (topGenre || '').toLowerCase();
  if (minutes >= 120) {
    return {
      title: 'Grand Nebula Navigator',
      badge: '🌌',
      description:
        'Hours of deep-space frequencies flow through your sanctuary — a true guardian of the Astral cosmos.',
    };
  }
  if (g.includes('synth') || g.includes('electro') || g.includes('cyber')) {
    return {
      title: 'Starlight Synth Voyager',
      badge: '🚀',
      description:
        'Drawn to neon arpeggios, shimmering analog horizons, and midnight hyperspace drives.',
    };
  }
  if (g.includes('ambient') || g.includes('chill') || g.includes('lofi')) {
    return {
      title: 'Celestial Dreamweaver',
      badge: '🌙',
      description:
        'You gravitate toward serene nebulae, weightless pads, and tranquil stargazing soundscapes.',
    };
  }
  if (g.includes('game') || g.includes('ost') || g.includes('orchestra')) {
    return {
      title: 'Lore & Odyssey Archivist',
      badge: '⚔️',
      description:
        'Epic scores, boss themes, and world-building soundtracks fuel your cosmic journey.',
    };
  }
  if (songsPlayed >= 5) {
    return {
      title: 'Constellation Explorer',
      badge: '✨',
      description:
        'Sampling diverse frequencies across artists and genres to chart new musical galaxies.',
    };
  }
  return {
    title: 'Rising Stargazer',
    badge: '🪐',
    description:
      'Your cosmic voyage has just begun — keep tuning in to evolve your Starlight Wrapped!',
  };
}

export function computeCosmicWrappedReport(
  tracks: Track[],
  data: StoredCosmicWrappedData = loadCosmicWrappedData()
): CosmicWrappedReport {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const minutesTunedIn = Math.max(
    0,
    Math.round((data.totalSecondsListened / 60) * 10) / 10
  );
  const hoursTunedIn = Math.round((data.totalSecondsListened / 3600) * 10) / 10;
  const { currentStreakDays, longestStreakDays } = computeDayStreaks(
    data.activeDates
  );

  const topTracks = Object.entries(data.trackPlayCounts)
    .map(([id, plays]) => {
      const tr = trackMap.get(id);
      if (!tr || plays <= 0) return null;
      return {
        track: tr,
        plays,
        minutes:
          Math.round(((data.trackSeconds[id] || plays * 30) / 60) * 10) / 10,
      };
    })
    .filter((x): x is { track: Track; plays: number; minutes: number } =>
      Boolean(x)
    )
    .sort((a, b) => b.plays - a.plays || b.minutes - a.minutes)
    .slice(0, 5);

  const totalGenreSec = Math.max(
    1,
    Object.values(data.genreSeconds).reduce((s, v) => s + v, 0)
  );
  const topGenres = Object.entries(data.genreSeconds)
    .filter(([, sec]) => sec > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([genre, sec]) => ({
      genre,
      minutes: Math.round((sec / 60) * 10) / 10,
      sharePercent: Math.max(1, Math.round((sec / totalGenreSec) * 100)),
    }));

  const topArtists = Object.entries(data.artistSeconds)
    .filter(([, sec]) => sec > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([artist, sec]) => ({
      artist,
      minutes: Math.round((sec / 60) * 10) / 10,
    }));

  return {
    minutesTunedIn,
    hoursTunedIn,
    totalSecondsListened: data.totalSecondsListened,
    songsPlayed: data.totalTrackPlays,
    currentStreakDays,
    longestStreakDays,
    archetype: pickArchetype(
      topGenres[0]?.genre,
      minutesTunedIn,
      data.totalTrackPlays
    ),
    topTracks,
    topGenres,
    topArtists,
  };
}

export function computeWeeklyNebulaCharts(
  tracks: Track[],
  data: StoredCosmicWrappedData = loadCosmicWrappedData(),
  nowMs = Date.now()
): WeeklyNebulaCharts {
  const WEEK_MS = 7 * 86_400_000;

  const trendingThisWeek = tracks
    .map((track) => {
      const createdMs = Date.parse(track.createdAt) || 0;
      const ageMs = Math.max(0, nowMs - createdMs);
      const recencyBoost =
        ageMs <= WEEK_MS
          ? 6 * (1 - ageMs / (WEEK_MS * 1.25))
          : ageMs <= WEEK_MS * 2
            ? 2
            : 0.5;
      const localPlays = data.trackPlayCounts[track.id] || 0;
      const netLikes = Math.max(0, (track.likes || 0) * 3 - (track.dislikes || 0));
      const score = netLikes + recencyBoost + Math.min(12, localPlays * 1.5);
      return { track, score, localPlays };
    })
    .sort((a, b) => b.score - a.score || b.track.likes - a.track.likes)
    .slice(0, 5);

  const supernovaClassics = [...tracks]
    .sort(
      (a, b) =>
        b.likes - a.likes ||
        (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
    )
    .slice(0, 5);

  const personalHeavyRotation = tracks
    .map((track) => ({
      track,
      plays: data.trackPlayCounts[track.id] || 0,
    }))
    .filter((item) => item.plays > 0)
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 5);

  return {
    trendingThisWeek,
    supernovaClassics,
    personalHeavyRotation,
  };
}
