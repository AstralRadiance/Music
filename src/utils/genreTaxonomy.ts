export const GENRE_PRESETS = [
  'Cosmic Synthwave',
  'Celestial Ambient',
  'Lo-Fi Nebula',
  'Electronic',
  'Soundtrack',
  'Pop',
  'Indie',
  'Hip-Hop',
  'Rock',
  'Classical',
] as const;

export const MAX_SUBGENRES_PER_TRACK = 8;
export const MAX_SUBGENRE_LENGTH = 32;

const SUBGENRE_PRESETS_BY_GENRE: Record<string, string[]> = {
  'cosmic synthwave': [
    'Spacewave',
    'Outrun',
    'Dreamwave',
    'Darksynth',
    'Chillsynth',
    'Retrowave',
    'Arpeggio',
  ],
  'celestial ambient': [
    'Space Ambient',
    'Drone',
    'Ethereal Pads',
    'Meditative',
    'Stargazing',
    'Soundscape',
    'Sleep / Calm',
  ],
  'lo-fi nebula': [
    'Chillhop',
    'Study Beats',
    'Jazzhop',
    'Night Drive',
    'Electric Keys',
    'Dreamy Lo-Fi',
    'Vinyl Dust',
  ],
  electronic: [
    'House',
    'Trance',
    'Drum & Bass',
    'Techno',
    'IDM',
    'Future Bass',
    'Downtempo',
  ],
  soundtrack: [
    'Battle Theme',
    'Boss Theme',
    'Town / Hub',
    'Overworld',
    'Cutscene / Story',
    'Credits',
    'Chiptune',
    'Sci-Fi Score',
  ],
  pop: [
    'Synthpop',
    'Dream Pop',
    'Electropop',
    'Bedroom Pop',
    'Dance Pop',
    'Indie Pop',
    'Vocal',
  ],
  indie: [
    'Shoegaze',
    'Indie Folk',
    'Chillwave',
    'Post-Punk',
    'Acoustic',
    'Dreamy',
    'Lo-Fi Indie',
  ],
  'hip-hop': [
    'Boom Bap',
    'Instrumental Beats',
    'Jazz Rap',
    'Trap',
    'Cloud Rap',
    'Alternative Rap',
  ],
  rock: [
    'Space Rock',
    'Post-Rock',
    'Prog Rock',
    'Alt Rock',
    'Math Rock',
    'Psychedelic',
  ],
  classical: [
    'Neo-Classical',
    'Solo Piano',
    'Orchestral',
    'Strings',
    'Chamber',
    'Minimalist',
  ],
};

const GAME_OST_SUBGENRE_PRESETS = [
  'Battle Theme',
  'Boss Theme',
  'Town / Hub',
  'Overworld',
  'Chase / Action',
  'Cutscene / Story',
  'Credits',
  'Sanctuary / Area',
  'Chiptune',
  'Unused / Alt',
];

const UNIVERSAL_SUBGENRE_PRESETS = [
  'Instrumental',
  'Vocal',
  'Chill',
  'Upbeat',
  'Atmospheric',
  'Synth',
  'Piano',
  'Funk / Groove',
];

const GAME_OST_KEYWORDS =
  /\b(ost|soundtrack|score|game|rpg|jrpg|deltarune|undertale|zelda|pokemon|final fantasy|sonic|mario|hollow knight|celeste|persona|touhou|chiptune|8-bit|16-bit)\b/i;

/**
 * Normalizes an array or comma/hashtag-separated string of sub-genre tags:
 * - Strips leading '#' characters and trims whitespace
 * - Collapses repeated internal spaces
 * - Deduplicates case-insensitively while preserving user casing
 * - Caps length & tag count
 */
export function normalizeSubGenres(
  raw: unknown,
  maxTags: number = MAX_SUBGENRES_PER_TRACK
): string[] {
  let candidates: string[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') {
        candidates.push(...item.split(','));
      }
    }
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return normalizeSubGenres(parsed, maxTags);
        }
      } catch {
        // Fall through to comma-splitting
      }
    }
    candidates = trimmed.split(',');
  } else {
    return [];
  }

  const seenLower = new Set<string>();
  const result: string[] = [];

  for (const rawItem of candidates) {
    const cleaned = rawItem
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_SUBGENRE_LENGTH);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seenLower.has(key)) continue;
    seenLower.add(key);
    result.push(cleaned);
    if (result.length >= maxTags) break;
  }

  return result;
}

/**
 * Returns context-aware sub-genre suggestions for a given primary genre,
 * prioritizing any sub-genres already used in the catalog for that genre,
 * followed by curated presets.
 */
export function getSuggestedSubGenres(
  genre: string,
  catalogSubGenresForGenre: string[] = [],
  allCatalogSubGenres: string[] = []
): string[] {
  const cleanGenre = (genre || '').trim().toLowerCase();
  const directPresets = SUBGENRE_PRESETS_BY_GENRE[cleanGenre] || [];
  const gamePresets = GAME_OST_KEYWORDS.test(cleanGenre)
    ? GAME_OST_SUBGENRE_PRESETS
    : [];

  const merged = [
    ...catalogSubGenresForGenre,
    ...directPresets,
    ...gamePresets,
    ...allCatalogSubGenres,
    ...UNIVERSAL_SUBGENRE_PRESETS,
  ];

  const seen = new Set<string>();
  const suggestions: string[] = [];

  for (const tag of merged) {
    const cleaned = tag.replace(/^#+/, '').trim();
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (lower === cleanGenre) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    suggestions.push(cleaned);
    if (suggestions.length >= 14) break;
  }

  return suggestions;
}

/**
 * Checks whether a track's sub-genres satisfy the active sub-genre filter state.
 */
export function trackMatchesSubGenreFilter(
  trackSubGenres: string[] | undefined,
  selectedSubGenres: string[],
  matchMode: 'any' | 'all' = 'any',
  untaggedOnly: boolean = false
): boolean {
  const tags = trackSubGenres || [];
  if (untaggedOnly) {
    return tags.length === 0;
  }
  if (selectedSubGenres.length === 0) {
    return true;
  }
  const lowerSet = new Set(tags.map((t) => t.toLowerCase()));
  if (matchMode === 'all') {
    return selectedSubGenres.every((sel) => lowerSet.has(sel.toLowerCase()));
  }
  return selectedSubGenres.some((sel) => lowerSet.has(sel.toLowerCase()));
}
