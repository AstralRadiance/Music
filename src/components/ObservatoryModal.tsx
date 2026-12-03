import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  FileText,
  Link2,
  Minimize2,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Track } from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
  findActiveLyricIndex,
  parseLyrics,
} from '../utils/lyricsAndShare';

export type SleepTimerMode = 'off' | '15m' | '30m' | '45m' | '60m' | 'end-of-song';

interface ObservatoryModalProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  isFavourite: boolean;
  isGlobalStream: boolean;
  currentTime: number;
  duration: number;
  analyser: AnalyserNode | null;
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  onChangeSleepTimer: (mode: SleepTimerMode) => void;
  onSeek: (sec: number) => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleFavourite: (trackId: string) => void;
  onOpenUserProfile?: (username: string) => void;
  onClose: () => void;
}

export const ObservatoryModal: React.FC<ObservatoryModalProps> = ({
  open,
  track,
  isPlaying,
  isFavourite,
  isGlobalStream,
  currentTime,
  duration,
  analyser,
  sleepTimerMode,
  sleepRemainingSec,
  onChangeSleepTimer,
  onSeek,
  onPlayPause,
  onNext,
  onPrevious,
  onToggleFavourite,
  onOpenUserProfile,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const [showLyrics, setShowLyrics] = useState(false);
  const [copiedTimestamp, setCopiedTimestamp] = useState(false);

  // Always default lyrics to closed each time Observatory Mode is entered
  useEffect(() => {
    if (open) {
      setShowLyrics(false);
    }
  }, [open]);

  const parsedLyrics = useMemo(
    () => parseLyrics(track?.lyrics),
    [track?.lyrics]
  );

  const activeLyricIdx = useMemo(
    () =>
      parsedLyrics.isSynced
        ? findActiveLyricIndex(parsedLyrics.lines, currentTime)
        : -1,
    [parsedLyrics, currentTime]
  );

  // Auto-scroll active synced lyric into view smoothly
  useEffect(() => {
    if (!open || !showLyrics || activeLyricIdx < 0) return;
    activeLineRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }, [activeLyricIdx, open, showLyrics]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Full-screen 60fps Radial Starfield & Nebula Audio-Reactive Visualizer
  useEffect(() => {
    if (!open || !track) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const stars = Array.from({ length: 130 }, (_, i) => ({
      angle: (i * 2.39996) % (Math.PI * 2),
      dist: 0.08 + ((i * 73) % 100) / 100,
      size: 0.8 + (i % 3) * 0.7,
      speed: 0.0008 + (i % 5) * 0.00035,
    }));

    const freqData = new Uint8Array(64);
    let raf = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Deep nebula backdrop
      const bg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.45,
        20,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.75
      );
      bg.addColorStop(0, 'rgba(46, 16, 101, 0.55)');
      bg.addColorStop(0.5, 'rgba(15, 10, 44, 0.85)');
      bg.addColorStop(1, 'rgba(4, 3, 16, 0.98)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
      } else {
        freqData.fill(0);
      }

      const now = performance.now() * 0.0025;
      let bassEnergy = 0;
      for (let i = 0; i < 8; i++) {
        bassEnergy += freqData[i] || 0;
      }
      const bassNorm = isPlaying
        ? bassEnergy > 0
          ? bassEnergy / (8 * 255)
          : 0.22 + 0.12 * Math.sin(now * 1.7)
        : 0.06;

      const cx = w * 0.5;
      const cy = h * 0.44;
      const maxR = Math.max(w, h) * 0.62;

      // Drifting starfield
      for (const s of stars) {
        if (isPlaying) {
          s.dist += s.speed * (1 + bassNorm * 2.4);
          if (s.dist > 1) s.dist = 0.04;
        }
        const sx = cx + Math.cos(s.angle + now * 0.05) * s.dist * maxR;
        const sy = cy + Math.sin(s.angle + now * 0.05) * s.dist * maxR;
        ctx.fillStyle = `rgba(224, 242, 254, ${0.25 + s.dist * 0.65})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.size * (0.7 + s.dist), 0, Math.PI * 2);
        ctx.fill();
      }

      // Circular Observatory Spectrum Halo
      const ringRadius = Math.min(w, h) * 0.2 + bassNorm * 22;
      const spokes = 48;
      for (let i = 0; i < spokes; i++) {
        const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2;
        const bin = freqData[(i % 24) + 1] || 0;
        const mag = isPlaying
          ? bin > 0
            ? bin / 255
            : 0.2 + 0.3 * Math.abs(Math.sin(now * 1.4 + i * 0.35))
          : 0.08;
        const inner = ringRadius;
        const outer = ringRadius + 10 + mag * Math.min(w, h) * 0.14;

        ctx.strokeStyle =
          i % 2 === 0
            ? `rgba(56, 189, 248, ${0.35 + mag * 0.6})`
            : `rgba(192, 132, 252, ${0.35 + mag * 0.6})`;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.stroke();
      }

      raf = requestAnimationFrame(render);
    };

    render();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [open, track, analyser, isPlaying]);

  if (!open || !track) return null;

  const cover =
    track.coverUrl ||
    generateGalaxyCoverSvg(
      `${track.id}:${track.title}:${track.uploaderUsername}`
    );
  const effectiveDuration = duration || track.duration || 0;

  const handleCopyTimestampLink = async () => {
    const url = buildDeepLinkUrl({
      trackId: track.id,
      timeSec: currentTime >= 2 ? Math.floor(currentTime) : undefined,
    });
    const ok = await copyShareUrlToClipboard(url);
    if (ok) {
      setCopiedTimestamp(true);
      window.setTimeout(() => setCopiedTimestamp(false), 2200);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#040310] text-white">
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Top Observatory Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-purple-300/15 bg-[#08051b]/75 px-3 py-2.5 backdrop-blur-xl sm:px-8 sm:py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-bold text-sky-200 sm:px-3 sm:text-xs">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <span className="sm:hidden">Observatory</span>
            <span className="hidden sm:inline">Observatory Mode</span>
          </span>
          {sleepTimerMode !== 'off' && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 sm:px-2.5 sm:py-1 sm:text-[11px]">
              <Moon className="h-3 w-3 shrink-0" />
              {sleepTimerMode === 'end-of-song'
                ? 'End'
                : sleepRemainingSec !== null
                  ? formatDuration(sleepRemainingSec)
                  : sleepTimerMode}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Sleep Timer Selector */}
          <div className="flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#120c31]/80 px-2 py-1 text-[11px] sm:px-2.5 sm:text-xs">
            <Clock className="h-3.5 w-3.5 shrink-0 text-purple-300" />
            <select
              aria-label="Sleep Timer"
              value={sleepTimerMode}
              onChange={(e) =>
                onChangeSleepTimer(e.target.value as SleepTimerMode)
              }
              className="bg-transparent text-[11px] font-semibold text-purple-100 focus:outline-none sm:text-xs"
            >
              <option value="off" className="bg-[#0d0826]">
                Off
              </option>
              <option value="15m" className="bg-[#0d0826]">
                15m
              </option>
              <option value="30m" className="bg-[#0d0826]">
                30m
              </option>
              <option value="45m" className="bg-[#0d0826]">
                45m
              </option>
              <option value="60m" className="bg-[#0d0826]">
                60m
              </option>
              <option value="end-of-song" className="bg-[#0d0826]">
                Song End
              </option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowLyrics((v) => !v)}
            aria-pressed={showLyrics}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition sm:px-3 sm:py-1.5 sm:text-xs ${
              showLyrics
                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                : 'border-purple-400/25 bg-[#120c31]/80 text-purple-200 hover:border-sky-400/40 hover:text-white'
            }`}
            title={showLyrics ? 'Hide lyrics panel' : 'Show lyrics & liner notes'}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span>Lyrics</span>
            {parsedLyrics.lines.length > 0 && !showLyrics && (
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyTimestampLink}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-[#120c31]/80 px-2.5 py-1 text-[11px] font-bold text-purple-100 hover:border-sky-400/50 hover:text-white sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
            title="Copy shareable link at current timestamp"
          >
            {copiedTimestamp ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="text-emerald-200">Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span className="sm:hidden">Share</span>
                <span className="hidden sm:inline">
                  Share @ {formatDuration(currentTime)}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-300/35 bg-purple-600/25 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-600/40 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
          >
            <Minimize2 className="h-3.5 w-3.5 shrink-0" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Center Stage: Artwork + Optional Lyrics Scroll */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-5 overflow-y-auto px-4 py-4 sm:gap-6 sm:py-6 lg:grid-cols-12 lg:px-8">
        <div
          className={`flex flex-col items-center text-center ${
            showLyrics ? 'lg:col-span-5' : 'lg:col-span-12'
          }`}
        >
          <div className="relative mb-4 sm:mb-5">
            <div className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-purple-600/35 via-indigo-500/25 to-sky-400/35 blur-2xl" />
            <img
              src={cover}
              alt={track.title}
              className="relative h-44 w-44 rounded-3xl border border-purple-200/30 object-cover shadow-2xl sm:h-64 sm:w-64"
            />
          </div>

          <h2 className="font-heading max-w-lg text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {track.title}
          </h2>
          <p className="mt-1 text-sm font-medium text-sky-200 sm:text-base">
            {track.artist}
          </p>
          <button
            type="button"
            onClick={() => {
              if (onOpenUserProfile) {
                onClose();
                onOpenUserProfile(track.uploaderUsername);
              }
            }}
            className="mt-1 text-xs font-semibold text-purple-300/85 hover:text-sky-300 hover:underline"
          >
            Uploaded by @{track.uploaderUsername}
          </button>
        </div>

        {showLyrics && (
          <div className="flex h-64 flex-col rounded-3xl border border-purple-300/20 bg-[#0b0722]/75 p-4 backdrop-blur-xl sm:h-80 lg:col-span-7 lg:h-[380px] lg:p-6">
            <div className="mb-2 flex items-center justify-between border-b border-purple-400/15 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-200">
                {parsedLyrics.isSynced
                  ? 'Synced .LRC Starlight Lyrics'
                  : 'Song Lyrics & Liner Notes'}
              </span>
              {parsedLyrics.isSynced && !isGlobalStream && (
                <span className="text-[10px] text-sky-300/85">
                  Click any line to jump
                </span>
              )}
            </div>

            <div
              ref={lyricsContainerRef}
              className="flex-1 space-y-2.5 overflow-y-auto pr-2"
            >
              {parsedLyrics.lines.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-sm text-purple-300/75">
                  <Sparkles className="mb-2 h-6 w-6 text-sky-300/70" />
                  <p className="font-semibold text-purple-100">
                    Instrumental / No Lyrics Added Yet
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-purple-300/70">
                    {track.description
                      ? track.description
                      : 'Uploaders and editors can paste plain lyrics or timestamped [mm:ss.xx] .lrc lyrics in Edit Track.'}
                  </p>
                </div>
              ) : parsedLyrics.isSynced ? (
                parsedLyrics.lines.map((line, idx) => {
                  const isActive = idx === activeLyricIdx;
                  return (
                    <button
                      key={`${idx}-${line.timeSec}`}
                      ref={isActive ? activeLineRef : null}
                      type="button"
                      disabled={isGlobalStream || line.timeSec === null}
                      onClick={() => {
                        if (!isGlobalStream && line.timeSec !== null) {
                          onSeek(line.timeSec);
                        }
                      }}
                      className={`block w-full rounded-xl px-3 py-1.5 text-left transition ${
                        isActive
                          ? 'bg-sky-500/20 text-base font-extrabold text-sky-100 shadow-sm sm:text-lg'
                          : 'text-sm font-medium text-purple-300/65 hover:bg-purple-500/10 hover:text-purple-100'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })
              ) : (
                parsedLyrics.lines.map((line, idx) =>
                  line.text === '' ? (
                    <div key={idx} className="h-2" />
                  ) : (
                    <p
                      key={idx}
                      className="text-sm leading-relaxed text-purple-100/90 sm:text-base"
                    >
                      {line.text}
                    </p>
                  )
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Transport */}
      <div className="relative z-10 border-t border-purple-300/15 bg-[#08051b]/80 px-4 py-4 backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          <div className="flex items-center gap-3 text-xs text-purple-200">
            <span className="w-10 text-right tabular-nums">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={effectiveDuration || 100}
              step={0.1}
              disabled={isGlobalStream}
              value={Math.min(currentTime, effectiveDuration || 100)}
              onChange={(e) => {
                if (!isGlobalStream) {
                  onSeek(Number(e.target.value));
                }
              }}
              className="cosmic-slider flex-1"
            />
            <span className="w-10 tabular-nums">
              {formatDuration(effectiveDuration)}
            </span>
          </div>

          <div className="flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => onToggleFavourite(track.id)}
              className={`rounded-xl p-2 transition ${
                isFavourite
                  ? 'text-amber-300'
                  : 'text-purple-300/70 hover:text-amber-200'
              }`}
              title="Toggle Favourite"
            >
              <Star
                className={`h-5 w-5 ${
                  isFavourite ? 'fill-amber-300 text-amber-300' : ''
                }`}
              />
            </button>

            {!isGlobalStream && (
              <button
                type="button"
                onClick={onPrevious}
                className="rounded-xl p-2 text-purple-100 hover:bg-purple-500/20"
                title="Previous"
              >
                <SkipBack className="h-5 w-5 fill-current" />
              </button>
            )}

            <button
              type="button"
              onClick={onPlayPause}
              className="galaxy-btn-primary flex h-12 w-12 items-center justify-center rounded-full text-white shadow-lg"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </button>

            {!isGlobalStream && (
              <button
                type="button"
                onClick={onNext}
                className="rounded-xl p-2 text-purple-100 hover:bg-purple-500/20"
                title="Next"
              >
                <SkipForward className="h-5 w-5 fill-current" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
