import type { Track } from '../types';

export const OFFLINE_VAULT_CACHE_NAME = 'astral-starlight-vault-v1';
const OFFLINE_MANIFEST_KEY = 'astral_offline_vault_manifest_v1';

export interface OfflineVaultEntry {
  trackId: string;
  title: string;
  artist: string;
  audioUrl: string;
  coverUrl?: string;
  bytes: number;
  cachedAt: string;
}

export interface OfflineVaultManifest {
  entries: Record<string, OfflineVaultEntry>;
}

const blobUrlCache = new Map<string, string>();

export function isOfflineVaultSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export function registerOfflineServiceWorker(): void {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    window.location.protocol === 'file:'
  ) {
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Cache Storage direct Blob lookup still works even without SW!
    });
  });
}

export function loadOfflineVaultManifest(): OfflineVaultManifest {
  try {
    const raw = localStorage.getItem(OFFLINE_MANIFEST_KEY);
    if (!raw) return { entries: {} };
    const parsed = JSON.parse(raw) as Partial<OfflineVaultManifest>;
    return {
      entries:
        parsed.entries && typeof parsed.entries === 'object'
          ? parsed.entries
          : {},
    };
  } catch {
    return { entries: {} };
  }
}

function saveOfflineVaultManifest(manifest: OfflineVaultManifest): void {
  try {
    localStorage.setItem(OFFLINE_MANIFEST_KEY, JSON.stringify(manifest));
  } catch {
    // ignore
  }
}

export function getTotalOfflineVaultBytes(
  manifest: OfflineVaultManifest = loadOfflineVaultManifest()
): number {
  return Object.values(manifest.entries).reduce(
    (sum, item) => sum + Math.max(0, Number(item.bytes || 0)),
    0
  );
}

export function formatVaultBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function cacheTrackInOfflineVault(
  track: Track
): Promise<OfflineVaultManifest> {
  if (!isOfflineVaultSupported()) {
    throw new Error('Browser Cache Storage is not available in this environment.');
  }
  if (!track.audioUrl || track.audioUrl.startsWith('blob:')) {
    // Already local IndexedDB blob — record lightweight local pin
    const manifest = loadOfflineVaultManifest();
    manifest.entries[track.id] = {
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      audioUrl: track.audioUrl,
      coverUrl: track.coverUrl,
      bytes: 0,
      cachedAt: new Date().toISOString(),
    };
    saveOfflineVaultManifest(manifest);
    return manifest;
  }

  const cache = await window.caches.open(OFFLINE_VAULT_CACHE_NAME);
  const audioResp = await fetch(track.audioUrl, { mode: 'cors' });
  if (!audioResp.ok) {
    throw new Error('Could not download audio file for offline caching.');
  }
  const clonedForSize = audioResp.clone();
  const audioBlob = await clonedForSize.blob();
  await cache.put(track.audioUrl, audioResp);

  let coverBytes = 0;
  if (
    track.coverUrl &&
    !track.coverUrl.startsWith('data:') &&
    !track.coverUrl.startsWith('blob:')
  ) {
    try {
      const coverResp = await fetch(track.coverUrl, { mode: 'cors' });
      if (coverResp.ok) {
        const cBlob = await coverResp.clone().blob();
        coverBytes = cBlob.size;
        await cache.put(track.coverUrl, coverResp);
      }
    } catch {
      // non-fatal cover cache skip
    }
  }

  const manifest = loadOfflineVaultManifest();
  manifest.entries[track.id] = {
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    audioUrl: track.audioUrl,
    coverUrl: track.coverUrl,
    bytes: audioBlob.size + coverBytes,
    cachedAt: new Date().toISOString(),
  };
  saveOfflineVaultManifest(manifest);
  return manifest;
}

export async function removeTrackFromOfflineVault(
  trackId: string
): Promise<OfflineVaultManifest> {
  const manifest = loadOfflineVaultManifest();
  const existing = manifest.entries[trackId];
  if (existing && isOfflineVaultSupported()) {
    try {
      const cache = await window.caches.open(OFFLINE_VAULT_CACHE_NAME);
      if (existing.audioUrl) await cache.delete(existing.audioUrl);
      if (existing.coverUrl) await cache.delete(existing.coverUrl);
      const oldBlobUrl = blobUrlCache.get(existing.audioUrl);
      if (oldBlobUrl) {
        URL.revokeObjectURL(oldBlobUrl);
        blobUrlCache.delete(existing.audioUrl);
      }
    } catch {
      // ignore
    }
  }
  delete manifest.entries[trackId];
  saveOfflineVaultManifest(manifest);
  return manifest;
}

export async function clearEntireOfflineVault(): Promise<OfflineVaultManifest> {
  if (isOfflineVaultSupported()) {
    try {
      await window.caches.delete(OFFLINE_VAULT_CACHE_NAME);
    } catch {
      // ignore
    }
  }
  for (const bUrl of blobUrlCache.values()) {
    URL.revokeObjectURL(bUrl);
  }
  blobUrlCache.clear();
  const empty: OfflineVaultManifest = { entries: {} };
  saveOfflineVaultManifest(empty);
  return empty;
}

export async function cacheTracksBatchInOfflineVault(
  tracks: Track[],
  onProgress?: (done: number, total: number) => void
): Promise<OfflineVaultManifest> {
  let latest = loadOfflineVaultManifest();
  const total = tracks.length;
  let done = 0;
  onProgress?.(0, total);
  for (const track of tracks) {
    if (!latest.entries[track.id]) {
      latest = await cacheTrackInOfflineVault(track);
    }
    done += 1;
    onProgress?.(done, total);
  }
  return latest;
}

export async function resolveOfflineVaultPlaybackUrl(
  audioUrl: string
): Promise<string> {
  if (!audioUrl || audioUrl.startsWith('blob:') || audioUrl.startsWith('data:')) {
    return audioUrl;
  }
  const existingMem = blobUrlCache.get(audioUrl);
  if (existingMem) return existingMem;

  if (!isOfflineVaultSupported()) return audioUrl;
  try {
    const cache = await window.caches.open(OFFLINE_VAULT_CACHE_NAME);
    const matched = await cache.match(audioUrl);
    if (!matched) return audioUrl;
    const blob = await matched.blob();
    const localBlobUrl = URL.createObjectURL(blob);
    blobUrlCache.set(audioUrl, localBlobUrl);
    return localBlobUrl;
  } catch {
    return audioUrl;
  }
}
