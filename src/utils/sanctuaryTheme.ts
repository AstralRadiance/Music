export type SanctuaryThemeId =
  | 'violet-sapphire'
  | 'firefly-starlight'
  | 'phainon-mydei'
  | 'wicked-spellbound'
  | 'scarlet-violet'
  | 'midnight-oled';

export interface SanctuaryThemePalette {
  id: SanctuaryThemeId;
  name: string;
  tagline: string;
  badge?: string;
  swatches: [string, string, string];
  bgHex: string;
  glassFrom: string;
  glassTo: string;
  glassBorder: string;
  cardFrom: string;
  cardTo: string;
  cardBorder: string;
  cardHoverBorder: string;
  btnGradient: string;
  btnShadow: string;
  nebula1Core: string;
  nebula1Mid: string;
  nebula2Core: string;
  nebula2Mid: string;
  nebula3Core: string;
  starColors: string[];
  pulseColorRgb: string;
}

export const SANCTUARY_THEMES: SanctuaryThemePalette[] = [
  {
    id: 'violet-sapphire',
    name: 'Violet & Sapphire',
    tagline: 'Classic Astral Radiance deep-cosmos sanctuary',
    swatches: ['#7c3aed', '#4f46e5', '#38bdf8'],
    bgHex: '#070514',
    glassFrom: 'rgba(24, 16, 58, 0.76)',
    glassTo: 'rgba(13, 10, 36, 0.84)',
    glassBorder: 'rgba(167, 139, 250, 0.22)',
    cardFrom: 'rgba(30, 20, 72, 0.62)',
    cardTo: 'rgba(15, 12, 42, 0.78)',
    cardBorder: 'rgba(139, 92, 246, 0.22)',
    cardHoverBorder: 'rgba(125, 211, 252, 0.44)',
    btnGradient: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 52%, #0284c7 100%)',
    btnShadow: 'rgba(124, 58, 237, 0.55)',
    nebula1Core: 'rgba(124, 58, 237, 0.23)',
    nebula1Mid: 'rgba(79, 70, 229, 0.11)',
    nebula2Core: 'rgba(14, 165, 233, 0.18)',
    nebula2Mid: 'rgba(147, 51, 234, 0.09)',
    nebula3Core: 'rgba(192, 132, 252, 0.14)',
    starColors: ['#f5f3ff', '#e9d5ff', '#bae6fd', '#c4b5fd', '#7dd3fc', '#f0abfc'],
    pulseColorRgb: '139, 92, 246',
  },
  {
    id: 'firefly-starlight',
    name: "Firefly · Dream's Edge",
    tagline: 'Honkai: Star Rail · Iridescent seafoam wings, combustion teal & warm amber-gold',
    badge: 'HSR',
    swatches: ['#2dd4bf', '#fbbf24', '#f8fafc'],
    bgHex: '#061017',
    glassFrom: 'rgba(13, 38, 46, 0.80)',
    glassTo: 'rgba(8, 20, 30, 0.88)',
    glassBorder: 'rgba(94, 234, 212, 0.28)',
    cardFrom: 'rgba(15, 45, 54, 0.64)',
    cardTo: 'rgba(9, 24, 35, 0.84)',
    cardBorder: 'rgba(45, 212, 191, 0.25)',
    cardHoverBorder: 'rgba(251, 191, 36, 0.56)',
    btnGradient: 'linear-gradient(135deg, #0d9488 0%, #2dd4bf 50%, #f59e0b 100%)',
    btnShadow: 'rgba(45, 212, 191, 0.48)',
    nebula1Core: 'rgba(45, 212, 191, 0.25)',
    nebula1Mid: 'rgba(20, 184, 166, 0.12)',
    nebula2Core: 'rgba(251, 191, 36, 0.19)',
    nebula2Mid: 'rgba(249, 115, 22, 0.09)',
    nebula3Core: 'rgba(226, 232, 240, 0.14)',
    starColors: ['#f0fdfa', '#99f6e4', '#fde68a', '#5eead4', '#fed7aa', '#ffffff'],
    pulseColorRgb: '45, 212, 191',
  },
  {
    id: 'phainon-mydei',
    name: 'Phainon & Mydei · Dawn & Strife',
    tagline: 'Honkai: Star Rail · Phainon dawn-gold & sky azure meets Mydei blazing crimson & molten gold',
    badge: 'HSR',
    swatches: ['#fbbf24', '#dc2626', '#38bdf8'],
    bgHex: '#0b070d',
    glassFrom: 'rgba(44, 21, 25, 0.80)',
    glassTo: 'rgba(14, 20, 38, 0.88)',
    glassBorder: 'rgba(251, 191, 36, 0.30)',
    cardFrom: 'rgba(48, 22, 24, 0.64)',
    cardTo: 'rgba(15, 21, 40, 0.84)',
    cardBorder: 'rgba(245, 158, 11, 0.28)',
    cardHoverBorder: 'rgba(56, 189, 248, 0.56)',
    btnGradient: 'linear-gradient(135deg, #dc2626 0%, #d97706 50%, #0284c7 100%)',
    btnShadow: 'rgba(217, 119, 6, 0.52)',
    nebula1Core: 'rgba(220, 38, 38, 0.25)',
    nebula1Mid: 'rgba(217, 119, 6, 0.12)',
    nebula2Core: 'rgba(56, 189, 248, 0.23)',
    nebula2Mid: 'rgba(251, 191, 36, 0.11)',
    nebula3Core: 'rgba(251, 191, 36, 0.20)',
    starColors: ['#fffbeb', '#fde68a', '#fecaca', '#bae6fd', '#fbbf24', '#f8fafc'],
    pulseColorRgb: '251, 191, 36',
  },
  {
    id: 'wicked-spellbound',
    name: 'Wicked · Emerald & Pink',
    tagline: 'Inspired by Wicked · Defying-gravity emerald green & Glinda bubble-pink over velvet black',
    badge: 'WICKED',
    swatches: ['#ec4899', '#10b981', '#050507'],
    bgHex: '#040606',
    glassFrom: 'rgba(11, 24, 18, 0.86)',
    glassTo: 'rgba(19, 8, 17, 0.92)',
    glassBorder: 'rgba(16, 185, 129, 0.30)',
    cardFrom: 'rgba(10, 26, 19, 0.78)',
    cardTo: 'rgba(17, 7, 15, 0.90)',
    cardBorder: 'rgba(236, 72, 153, 0.28)',
    cardHoverBorder: 'rgba(52, 211, 153, 0.58)',
    btnGradient: 'linear-gradient(135deg, #ec4899 0%, #be185d 38%, #047857 70%, #10b981 100%)',
    btnShadow: 'rgba(236, 72, 153, 0.48)',
    nebula1Core: 'rgba(16, 185, 129, 0.25)',
    nebula1Mid: 'rgba(5, 150, 105, 0.11)',
    nebula2Core: 'rgba(244, 114, 182, 0.25)',
    nebula2Mid: 'rgba(219, 39, 119, 0.11)',
    nebula3Core: 'rgba(52, 211, 153, 0.14)',
    starColors: ['#fdf2f8', '#fbcfe8', '#a7f3d0', '#f472b6', '#6ee7b7', '#ffffff'],
    pulseColorRgb: '236, 72, 153',
  },
  {
    id: 'scarlet-violet',
    name: 'Scarlet & Violet',
    tagline: 'Blazing scarlet-crimson & royal electric violet dual-horizon nebula',
    swatches: ['#ef4444', '#a855f7', '#7c3aed'],
    bgHex: '#0c0414',
    glassFrom: 'rgba(48, 14, 46, 0.78)',
    glassTo: 'rgba(20, 10, 38, 0.88)',
    glassBorder: 'rgba(239, 68, 68, 0.28)',
    cardFrom: 'rgba(56, 16, 48, 0.62)',
    cardTo: 'rgba(24, 11, 44, 0.82)',
    cardBorder: 'rgba(168, 85, 247, 0.28)',
    cardHoverBorder: 'rgba(248, 113, 113, 0.56)',
    btnGradient: 'linear-gradient(135deg, #dc2626 0%, #e11d48 44%, #7c3aed 100%)',
    btnShadow: 'rgba(225, 29, 72, 0.54)',
    nebula1Core: 'rgba(239, 68, 68, 0.26)',
    nebula1Mid: 'rgba(225, 29, 72, 0.12)',
    nebula2Core: 'rgba(139, 92, 246, 0.26)',
    nebula2Mid: 'rgba(109, 40, 217, 0.12)',
    nebula3Core: 'rgba(192, 132, 252, 0.15)',
    starColors: ['#fff1f2', '#fecaca', '#e9d5ff', '#fda4af', '#c4b5fd', '#f5d0fe'],
    pulseColorRgb: '239, 68, 68',
  },
  {
    id: 'midnight-oled',
    name: 'Midnight OLED',
    tagline: 'True #000000 deep-space void with crisp sapphire & silver',
    swatches: ['#000000', '#0ea5e9', '#818cf8'],
    bgHex: '#000000',
    glassFrom: 'rgba(10, 12, 22, 0.88)',
    glassTo: 'rgba(3, 4, 10, 0.94)',
    glassBorder: 'rgba(148, 163, 184, 0.22)',
    cardFrom: 'rgba(12, 15, 28, 0.82)',
    cardTo: 'rgba(4, 6, 14, 0.92)',
    cardBorder: 'rgba(100, 116, 139, 0.24)',
    cardHoverBorder: 'rgba(56, 189, 248, 0.50)',
    btnGradient: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 55%, #334155 100%)',
    btnShadow: 'rgba(14, 165, 233, 0.42)',
    nebula1Core: 'rgba(14, 165, 233, 0.11)',
    nebula1Mid: 'rgba(51, 65, 85, 0.05)',
    nebula2Core: 'rgba(99, 102, 241, 0.10)',
    nebula2Mid: 'rgba(15, 23, 42, 0.05)',
    nebula3Core: 'rgba(226, 232, 240, 0.07)',
    starColors: ['#f8fafc', '#e2e8f0', '#bae6fd', '#cbd5e1', '#7dd3fc', '#ffffff'],
    pulseColorRgb: '56, 189, 248',
  },
];

const THEME_STORAGE_KEY = 'astral_sanctuary_theme_v1';
const STARFIELD_REACTIVE_KEY = 'astral_starfield_reactive_v1';

const LEGACY_THEME_MAP: Record<string, SanctuaryThemeId> = {
  'crimson-supernova': 'scarlet-violet',
  'emerald-aurora': 'wicked-spellbound',
  'golden-eclipse': 'phainon-mydei',
};

export interface LiveAudioEnergyBus {
  bass: number;
  mid: number;
  overall: number;
  updatedAtMs: number;
  reactiveEnabled: boolean;
  activePalette: SanctuaryThemePalette;
}

export const liveAudioEnergyBus: LiveAudioEnergyBus = {
  bass: 0,
  mid: 0,
  overall: 0,
  updatedAtMs: 0,
  reactiveEnabled: true,
  activePalette: SANCTUARY_THEMES[0],
};

export function normalizeSanctuaryThemeId(raw: string | null | undefined): SanctuaryThemeId {
  if (!raw) return 'violet-sapphire';
  if (raw in LEGACY_THEME_MAP) {
    return LEGACY_THEME_MAP[raw];
  }
  if (SANCTUARY_THEMES.some((t) => t.id === raw)) {
    return raw as SanctuaryThemeId;
  }
  return 'violet-sapphire';
}

export function getSanctuaryPalette(id: SanctuaryThemeId | string): SanctuaryThemePalette {
  const normalized = normalizeSanctuaryThemeId(id);
  return SANCTUARY_THEMES.find((t) => t.id === normalized) || SANCTUARY_THEMES[0];
}

export function loadSavedSanctuaryTheme(): SanctuaryThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return normalizeSanctuaryThemeId(raw);
  } catch {
    return 'violet-sapphire';
  }
}

export function loadSavedStarfieldReactivity(): boolean {
  try {
    const raw = localStorage.getItem(STARFIELD_REACTIVE_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // ignore
  }
  return true;
}

export function saveStarfieldReactivity(enabled: boolean): void {
  liveAudioEnergyBus.reactiveEnabled = enabled;
  try {
    localStorage.setItem(STARFIELD_REACTIVE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function applySanctuaryThemeToDom(id: SanctuaryThemeId): SanctuaryThemePalette {
  const palette = getSanctuaryPalette(id);
  liveAudioEnergyBus.activePalette = palette;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, palette.id);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-sanctuary-theme', palette.id);
    root.style.setProperty('--galaxy-bg', palette.bgHex);
    root.style.setProperty('--galaxy-glass-from', palette.glassFrom);
    root.style.setProperty('--galaxy-glass-to', palette.glassTo);
    root.style.setProperty('--galaxy-glass-border', palette.glassBorder);
    root.style.setProperty('--galaxy-card-from', palette.cardFrom);
    root.style.setProperty('--galaxy-card-to', palette.cardTo);
    root.style.setProperty('--galaxy-card-border', palette.cardBorder);
    root.style.setProperty('--galaxy-card-hover-border', palette.cardHoverBorder);
    root.style.setProperty('--galaxy-btn-gradient', palette.btnGradient);
    root.style.setProperty('--galaxy-btn-shadow', palette.btnShadow);
  }
  return palette;
}
