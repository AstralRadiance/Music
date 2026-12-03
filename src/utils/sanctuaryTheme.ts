export type SanctuaryThemeId =
  | 'violet-sapphire'
  | 'firefly-starlight'
  | 'crimson-supernova'
  | 'emerald-aurora'
  | 'golden-eclipse'
  | 'midnight-oled';

export interface SanctuaryThemePalette {
  id: SanctuaryThemeId;
  name: string;
  tagline: string;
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
    id: 'crimson-supernova',
    name: 'Crimson Supernova',
    tagline: 'Ruby nebula embers, rose quartz & solar flare gold',
    swatches: ['#e11d48', '#db2777', '#f59e0b'],
    bgHex: '#12040b',
    glassFrom: 'rgba(54, 14, 32, 0.78)',
    glassTo: 'rgba(28, 8, 19, 0.86)',
    glassBorder: 'rgba(251, 113, 133, 0.24)',
    cardFrom: 'rgba(64, 16, 38, 0.62)',
    cardTo: 'rgba(31, 9, 22, 0.80)',
    cardBorder: 'rgba(244, 63, 94, 0.24)',
    cardHoverBorder: 'rgba(251, 191, 36, 0.48)',
    btnGradient: 'linear-gradient(135deg, #e11d48 0%, #be185d 52%, #d97706 100%)',
    btnShadow: 'rgba(225, 29, 72, 0.52)',
    nebula1Core: 'rgba(225, 29, 72, 0.24)',
    nebula1Mid: 'rgba(190, 24, 93, 0.11)',
    nebula2Core: 'rgba(245, 158, 11, 0.16)',
    nebula2Mid: 'rgba(159, 18, 57, 0.10)',
    nebula3Core: 'rgba(251, 113, 133, 0.14)',
    starColors: ['#fff1f2', '#fecdd3', '#fde68a', '#fbcfe8', '#fda4af', '#fed7aa'],
    pulseColorRgb: '244, 63, 94',
  },
  {
    id: 'emerald-aurora',
    name: 'Emerald Aurora',
    tagline: 'Polar borealis jade, bioluminescent teal & ice cyan',
    swatches: ['#10b981', '#0d9488', '#06b6d4'],
    bgHex: '#031110',
    glassFrom: 'rgba(10, 44, 42, 0.78)',
    glassTo: 'rgba(6, 24, 27, 0.86)',
    glassBorder: 'rgba(52, 211, 153, 0.24)',
    cardFrom: 'rgba(12, 52, 48, 0.60)',
    cardTo: 'rgba(7, 28, 32, 0.80)',
    cardBorder: 'rgba(16, 185, 129, 0.24)',
    cardHoverBorder: 'rgba(34, 211, 238, 0.46)',
    btnGradient: 'linear-gradient(135deg, #059669 0%, #0d9488 52%, #0284c7 100%)',
    btnShadow: 'rgba(16, 185, 129, 0.48)',
    nebula1Core: 'rgba(16, 185, 129, 0.22)',
    nebula1Mid: 'rgba(13, 148, 136, 0.11)',
    nebula2Core: 'rgba(6, 182, 212, 0.18)',
    nebula2Mid: 'rgba(5, 150, 105, 0.09)',
    nebula3Core: 'rgba(110, 231, 183, 0.13)',
    starColors: ['#ecfdf5', '#a7f3d0', '#cffafe', '#99f6e4', '#67e8f9', '#d1fae5'],
    pulseColorRgb: '16, 185, 129',
  },
  {
    id: 'golden-eclipse',
    name: 'Golden Eclipse',
    tagline: 'Solar corona gold, warm obsidian & champagne starlight',
    swatches: ['#f59e0b', '#d97706', '#a855f7'],
    bgHex: '#0d0904',
    glassFrom: 'rgba(45, 31, 14, 0.78)',
    glassTo: 'rgba(24, 16, 9, 0.88)',
    glassBorder: 'rgba(251, 191, 36, 0.24)',
    cardFrom: 'rgba(54, 36, 16, 0.60)',
    cardTo: 'rgba(26, 18, 10, 0.82)',
    cardBorder: 'rgba(245, 158, 11, 0.22)',
    cardHoverBorder: 'rgba(253, 224, 71, 0.48)',
    btnGradient: 'linear-gradient(135deg, #d97706 0%, #b45309 50%, #7c3aed 100%)',
    btnShadow: 'rgba(217, 119, 6, 0.50)',
    nebula1Core: 'rgba(245, 158, 11, 0.21)',
    nebula1Mid: 'rgba(180, 83, 9, 0.10)',
    nebula2Core: 'rgba(168, 85, 247, 0.15)',
    nebula2Mid: 'rgba(217, 119, 6, 0.08)',
    nebula3Core: 'rgba(253, 224, 71, 0.12)',
    starColors: ['#fffbeb', '#fef3c7', '#fde68a', '#e9d5ff', '#fcd34d', '#ffedd5'],
    pulseColorRgb: '245, 158, 11',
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

export function getSanctuaryPalette(id: SanctuaryThemeId): SanctuaryThemePalette {
  return SANCTUARY_THEMES.find((t) => t.id === id) || SANCTUARY_THEMES[0];
}

export function loadSavedSanctuaryTheme(): SanctuaryThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY) as SanctuaryThemeId | null;
    if (raw && SANCTUARY_THEMES.some((t) => t.id === raw)) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'violet-sapphire';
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
