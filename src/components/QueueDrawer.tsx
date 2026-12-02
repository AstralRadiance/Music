import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Play,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import type { Track } from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';

const CROSSFADE_STORAGE_KEY = 'astral_crossfade_seconds_v1';

export function loadSavedCrossfadeSec(): number {
  try {
    const raw = Number(localStorage.getItem(CROSSFADE_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw <= 6) {
      return raw;
    }
    return 0;
  } catch {
    return 0;
  }
}

export function saveCrossfadeSec(sec: number): void {
  try {
    localStorage.setItem(
      CROSSFADE_STORAGE_KEY,
      String(Math.max(0, Math.min(6, sec)))
    );
  } catch {
    // ignore
  }
}

interface QueueDrawerProps {
  open: boolean;
  currentTrack: Track | null;
  upNextQueue: Track[];
  upcomingContextTracks: Track[];
  crossfadeSec: number;
  isGlobalStream: boolean;
  onChangeCrossfadeSec: (sec: number) => void;
  onJumpToQueuedIndex: (index: number) => void;
  onMoveQueuedItem: (index: number, direction: -1 | 1) => void;
  onRemoveQueuedIndex: (index: number) => void;
  onClearQueue: () => void;
  onPlayContextTrack: (track: Track) => void;
  onClose: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  currentTrack,
  upNextQueue,
  upcomingContextTracks,
  crossfadeSec,
  isGlobalStream,
  onChangeCrossfadeSec,
  onJumpToQueuedIndex,
  onMoveQueuedItem,
  onRemoveQueuedIndex,
  onClearQueue,
  onPlayContextTrack,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-h-[72vh] max-w-md flex-col rounded-2xl border border-purple-400/35 bg-[#0d0826]/98 shadow-[0_0_50px_rgba(56,189,248,0.28)] backdrop-blur-2xl sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[410px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-purple-400/20 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-purple-400/35 bg-purple-500/20 text-sky-300">
            <ListMusic className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="font-heading text-sm font-bold text-white">
              Up-Next Queue &amp; Crossfade
            </h3>
            <p className="text-[10px] text-purple-300/75">
              {upNextQueue.length > 0
                ? `${upNextQueue.length} priority song${upNextQueue.length === 1 ? '' : 's'} queued`
                : 'Queue songs from any card with Play Next or + Queue'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-purple-300 hover:bg-purple-500/20 hover:text-white"
          aria-label="Close Queue Drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Smooth Crossfade Control */}
      <div className="border-b border-purple-400/15 bg-[#130d34]/75 px-4 py-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-purple-100">
            <Waves className="h-3.5 w-3.5 text-sky-300" />
            Smooth Crossfade {isGlobalStream && '(Paused on Live Stream)'}
          </span>
          <span className="font-bold tabular-nums text-sky-300">
            {crossfadeSec <= 0 ? 'Off (0s)' : `${crossfadeSec.toFixed(1)}s`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={6}
          step={0.5}
          disabled={isGlobalStream}
          value={crossfadeSec}
          onChange={(e) => onChangeCrossfadeSec(Number(e.target.value))}
          aria-label="Smooth crossfade seconds"
          className="cosmic-slider w-full disabled:opacity-45"
        />
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Now Playing */}
        {currentTrack && (
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
              Now Playing
            </p>
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-400/35 bg-sky-500/10 p-2">
              <img
                src={
                  currentTrack.coverUrl ||
                  generateGalaxyCoverSvg(
                    `${currentTrack.id}:${currentTrack.title}:${currentTrack.uploaderUsername}`
                  )
                }
                alt={currentTrack.title}
                className="h-10 w-10 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-white">
                  {currentTrack.title}
                </p>
                <p className="truncate text-[11px] text-purple-200/80">
                  {currentTrack.artist} · @{currentTrack.uploaderUsername}
                </p>
              </div>
              <span className="text-[10px] font-semibold tabular-nums text-sky-200">
                {formatDuration(currentTrack.duration)}
              </span>
            </div>
          </div>
        )}

        {/* Priority Manual Queue */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Priority Up Next ({upNextQueue.length})
            </p>
            {upNextQueue.length > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {upNextQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-purple-400/25 bg-[#120c30]/60 px-3 py-3 text-center text-[11px] text-purple-300/75">
              No manual tracks queued yet. Use{' '}
              <span className="font-semibold text-sky-200">Play Next</span> or{' '}
              <span className="font-semibold text-sky-200">+ Queue</span> on any
              song card to line up your custom setlist!
            </div>
          ) : (
            <div className="space-y-1.5">
              {upNextQueue.map((track, idx) => (
                <div
                  key={`${track.id}-${idx}`}
                  className="flex items-center gap-2 rounded-xl border border-purple-400/25 bg-[#150f38]/90 p-2"
                >
                  <button
                    type="button"
                    onClick={() => onJumpToQueuedIndex(idx)}
                    className="group relative h-9 w-9 shrink-0 overflow-hidden rounded-lg"
                    title="Play immediately"
                  >
                    <img
                      src={
                        track.coverUrl ||
                        generateGalaxyCoverSvg(
                          `${track.id}:${track.title}:${track.uploaderUsername}`
                        )
                      }
                      alt={track.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
                      <Play className="h-3.5 w-3.5 fill-white text-white" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onJumpToQueuedIndex(idx)}
                      className="block max-w-full truncate text-left text-xs font-bold text-white hover:text-sky-200"
                    >
                      {track.title}
                    </button>
                    <p className="truncate text-[10px] text-purple-300/80">
                      {track.artist} · {formatDuration(track.duration)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveQueuedItem(idx, -1)}
                      className="rounded p-1 text-purple-300 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === upNextQueue.length - 1}
                      onClick={() => onMoveQueuedItem(idx, 1)}
                      className="rounded p-1 text-purple-300 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveQueuedIndex(idx)}
                      className="rounded p-1 text-purple-300 hover:bg-rose-500/20 hover:text-rose-200"
                      title="Remove from queue"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Following from Feed / Playlist */}
        {!isGlobalStream && upcomingContextTracks.length > 0 && (
          <div>
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300/85">
              Following from Current View
            </p>
            <div className="space-y-1.5">
              {upcomingContextTracks.slice(0, 8).map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onPlayContextTrack(track)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-purple-400/15 bg-[#120c30]/70 p-2 text-left transition hover:border-sky-400/35 hover:bg-[#191142]"
                >
                  <img
                    src={
                      track.coverUrl ||
                      generateGalaxyCoverSvg(
                        `${track.id}:${track.title}:${track.uploaderUsername}`
                      )
                    }
                    alt={track.title}
                    className="h-8 w-8 shrink-0 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-purple-100">
                      {track.title}
                    </p>
                    <p className="truncate text-[10px] text-purple-300/70">
                      {track.artist}
                    </p>
                  </div>
                  <span className="text-[10px] tabular-nums text-purple-300/75">
                    {formatDuration(track.duration)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
