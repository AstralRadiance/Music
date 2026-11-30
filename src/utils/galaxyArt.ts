// Deterministic whimsical purple/blue galaxy artwork and formatting utilities

const GALAXY_PALETTES = [
  { bg1: '#140b36', bg2: '#3b0764', planet1: '#c084fc', planet2: '#4f46e5', ring: '#38bdf8', star: '#f5d0fe' },
  { bg1: '#0c1445', bg2: '#312e81', planet1: '#818cf8', planet2: '#7e22ce', ring: '#c084fc', star: '#bae6fd' },
  { bg1: '#1a0933', bg2: '#1e1b4b', planet1: '#a855f7', planet2: '#2563eb', ring: '#7dd3fc', star: '#fde68a' },
  { bg1: '#090d2e', bg2: '#4c1d95', planet1: '#38bdf8', planet2: '#6d28d9', ring: '#e879f9', star: '#e0e7ff' },
  { bg1: '#170a2e', bg2: '#1d4ed8', planet1: '#e879f9', planet2: '#4338ca', ring: '#67e8f9', star: '#f3e8ff' },
  { bg1: '#0f0728', bg2: '#3730a3', planet1: '#60a5fa', planet2: '#9333ea', ring: '#f0abfc', star: '#dbeafe' },
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateGalaxyCoverSvg(seed: string): string {
  const h = hashSeed(seed || 'astral');
  const palette = GALAXY_PALETTES[h % GALAXY_PALETTES.length];
  const tilt = -28 + (h % 56);
  const moonX = 48 + ((h >> 4) % 104);
  const moonY = 38 + ((h >> 8) % 52);
  const hasCrescent = (h & 2) === 0;
  const star1X = 28 + ((h >> 3) % 45);
  const star2X = 135 + ((h >> 6) % 42);
  const star3Y = 140 + ((h >> 9) % 35);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${palette.bg1}"/>
        <stop offset="100%" stop-color="${palette.bg2}"/>
      </linearGradient>
      <radialGradient id="nebula" cx="70%" cy="25%" r="65%">
        <stop offset="0%" stop-color="${palette.planet1}" stop-opacity="0.38"/>
        <stop offset="60%" stop-color="${palette.ring}" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="${palette.bg1}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="planet" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="${palette.star}"/>
        <stop offset="35%" stop-color="${palette.planet1}"/>
        <stop offset="100%" stop-color="${palette.planet2}"/>
      </radialGradient>
    </defs>
    <rect width="200" height="200" fill="url(#bg)"/>
    <rect width="200" height="200" fill="url(#nebula)"/>
    <circle cx="${star1X}" cy="42" r="1.8" fill="${palette.star}" opacity="0.9"/>
    <circle cx="${star2X}" cy="34" r="1.4" fill="#ffffff" opacity="0.75"/>
    <circle cx="36" cy="${star3Y}" r="1.6" fill="${palette.ring}" opacity="0.85"/>
    <circle cx="164" cy="154" r="2" fill="${palette.star}" opacity="0.8"/>
    <path d="M${star2X - 8} 60 l2.5 6.5 6.5 2.5 -6.5 2.5 -2.5 6.5 -2.5 -6.5 -6.5 -2.5 6.5 -2.5z" fill="${palette.star}" opacity="0.92"/>
    <path d="M42 150 l1.8 4.5 4.5 1.8 -4.5 1.8 -1.8 4.5 -1.8 -4.5 -4.5 -1.8 4.5 -1.8z" fill="${palette.ring}" opacity="0.82"/>
    ${
      hasCrescent
        ? `<circle cx="${moonX}" cy="${moonY}" r="11" fill="${palette.star}" opacity="0.88"/>
           <circle cx="${moonX + 4}" cy="${moonY - 3}" r="9.5" fill="${palette.bg1}"/>`
        : `<circle cx="${moonX}" cy="${moonY}" r="8" fill="${palette.ring}" opacity="0.72"/>`
    }
    <g transform="rotate(${tilt} 100 106)">
      <ellipse cx="100" cy="106" rx="72" ry="19" fill="none" stroke="${palette.ring}" stroke-width="4.5" stroke-dasharray="180 60" opacity="0.55"/>
    </g>
    <circle cx="100" cy="106" r="42" fill="url(#planet)"/>
    <g transform="rotate(${tilt} 100 106)">
      <path d="M28 106 A72 19 0 0 0 172 106" fill="none" stroke="${palette.ring}" stroke-width="5" opacity="0.92"/>
      <path d="M35 109 A65 16 0 0 0 165 109" fill="none" stroke="${palette.star}" stroke-width="1.6" opacity="0.75"/>
    </g>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getUserConstellationColor(username: string): {
  from: string;
  to: string;
  ring: string;
} {
  const h = hashSeed(username.toLowerCase());
  const p = GALAXY_PALETTES[h % GALAXY_PALETTES.length];
  return { from: p.planet1, to: p.planet2, ring: p.ring };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
