import React, { useState } from 'react';
import {
  CheckCircle2,
  DownloadCloud,
  HardDrive,
  Play,
  Star,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type { Track } from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import {
  formatVaultBytes,
  getTotalOfflineVaultBytes,
  OfflineVaultManifest,
} from '../utils/offlineVault';

interface OfflineVaultModalProps {
  open: boolean;
  tracks: Track[];
  favouriteTracks: Track[];
  manifest: OfflineVaultManifest;
  onPlayTrack: (track: Track) => void;
  onRemoveTrackFromVault: (trackId: string) => Promise<void>;
  onCacheTracksBatch: (
    tracks: Track[],
    onProgress: (done: number, total: number) => void
  ) => Promise<void>;
  onClearVault: () => Promise<void>;
  onClose: () => void;
}

export const OfflineVaultModal: React.FC<OfflineVaultModalProps> = ({
  open,
  tracks,
  favouriteTracks,
  manifest,
  onPlayTrack,
  onRemoveTrackFromVault,
  onCacheTracksBatch,
  onClearVault,
  onClose,
}) => {
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);

  if (!open) return null;

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const entries = Object.values(manifest.entries).sort(
    (a, b) => (Date.parse(b.cachedAt) || 0) - (Date.parse(a.cachedAt) || 0)
  );
  const totalBytes = getTotalOfflineVaultBytes(manifest);
  const uncachedFavs = favouriteTracks.filter((t) => !manifest.entries[t.id]);

  const handleCacheFavourites = async () => {
    if (uncachedFavs.length === 0 || batchProgress) return;
    try {
      await onCacheTracksBatch(uncachedFavs, (done, total) =>
        setBatchProgress({ done, total })
      );
    } finally {
      setBatchProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5">
      <div className="galaxy-glass flex max-h-[88vh] w-full max-w-xl flex-col rounded-3xl border border-purple-300/35 p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
              <WifiOff className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-heading text-lg font-bold text-white">
                Offline Starlight Vault
              </h2>
              <p className="text-xs text-purple-200/80">
                {entries.length} {entries.length === 1 ? 'song' : 'songs'} pinned
                to your device ({formatVaultBytes(totalBytes)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-purple-300 hover:bg-purple-500/20 hover:text-white"
            aria-label="Close Offline Vault"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Zero Cloud Storage Guarantee Notice */}
        <div className="mt-3.5 flex items-center gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-100">
          <HardDrive className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>
            <strong>0 Cloud Storage Used:</strong> Songs here are cached inside
            your own browser&apos;s local Cache Storage for instant offline
            playback and reduced cloud bandwidth.
          </span>
        </div>

        {/* Quick Batch Actions */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
          {uncachedFavs.length > 0 ? (
            <button
              type="button"
              disabled={Boolean(batchProgress)}
              onClick={handleCacheFavourites}
              className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
              <span>
                {batchProgress
                  ? `Caching ${batchProgress.done}/${batchProgress.total}...`
                  : `Keep All ${uncachedFavs.length} Favourites Offline`}
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-purple-300/80">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              Tip: Click the Offline Cloud pin on any song card or playlist!
            </span>
          )}

          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearVault}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Device Vault</span>
            </button>
          )}
        </div>

        {/* Pinned Songs List */}
        <div className="mt-3.5 flex-1 space-y-2 overflow-y-auto pr-1">
          {entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-purple-400/25 bg-[#0d0826]/70 p-6 text-center">
              <DownloadCloud className="mx-auto h-7 w-7 text-sky-300/80" />
              <p className="mt-2 text-xs font-bold text-white">
                Your Offline Starlight Vault is Empty
              </p>
              <p className="mt-1 text-[11px] text-purple-300/75">
                Tap the Offline Vault button on any song card or playlist to
                cache favorite tracks onto your device for zero-internet
                listening.
              </p>
            </div>
          ) : (
            entries.map((entry) => {
              const liveTrack = trackMap.get(entry.trackId);
              return (
                <div
                  key={entry.trackId}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-purple-400/20 bg-[#130d35]/85 p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img
                      src={
                        liveTrack?.coverUrl ||
                        entry.coverUrl ||
                        generateGalaxyCoverSvg(`${entry.trackId}:${entry.title}`)
                      }
                      alt={entry.title}
                      className="h-10 w-10 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        {liveTrack?.title || entry.title}
                      </p>
                      <p className="truncate text-[10px] text-purple-300/75">
                        {liveTrack?.artist || entry.artist} ·{' '}
                        {entry.bytes > 0
                          ? formatVaultBytes(entry.bytes)
                          : 'Local DB'}{' '}
                        {liveTrack ? `· ${formatDuration(liveTrack.duration)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {liveTrack && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTrack(liveTrack);
                          onClose();
                        }}
                        className="rounded-xl border border-sky-400/40 bg-sky-500/20 p-2 text-sky-100 hover:bg-sky-500/30"
                        title="Play from Offline Vault"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveTrackFromVault(entry.trackId)}
                      className="rounded-xl border border-purple-400/20 bg-[#0d0826] p-2 text-purple-300 hover:border-rose-400/40 hover:text-rose-200"
                      title="Remove from device Offline Vault"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
