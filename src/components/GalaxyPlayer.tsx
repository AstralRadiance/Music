import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Track, VoteValue } from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { StreamMode } from './GalaxyStreamsView';

export type RepeatMode = 'off' | 'all' | 'one';

interface GalaxyPlayerProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isFavourite: boolean;
  onToggleFavourite: (trackId: string) => void;
  shuffle: boolean;
  repeatMode: RepeatMode;
  streamMode: StreamMode;
  forcedSeek: { sec: number; token: number } | null;
  onResyncGlobalStream: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onTrackEnded: () => void;
  onVote: (trackId: string, vote: VoteValue) => void;
}

export const GalaxyPlayer: React.FC<GalaxyPlayerProps> = ({
  currentTrack,
  isPlaying,
  isFavourite,
  onToggleFavourite,
  shuffle,
  repeatMode,
  streamMode,
  forcedSeek,
  onResyncGlobalStream,
  onPlayPause,
  onNext,
  onPrevious,
  onToggleShuffle,
  onCycleRepeat,
  onTrackEnded,
  onVote,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceBoundRef = useRef(false);
  const loadedUrlRef = useRef<string | null>(null);
  const corsFallbackTriedRef = useRef(false);
  const isPlayingRef = useRef(isPlaying);
  const pendingSeekSecRef = useRef<number | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);

  isPlayingRef.current = isPlaying;

  // Bind Web Audio analyser ONLY after AudioContext is running so a suspended
  // AudioContext (e.g. after a multi-second upload finishes) can never mute <audio>.
  const tryBindRunningAnalyser = () => {
    const audio = audioRef.current;
    if (!audio || sourceBoundRef.current) return;
    if (corsFallbackTriedRef.current) return;

    try {
      let ctx = audioCtxRef.current;
      if (!ctx) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!Ctx) return;
        ctx = new Ctx();
        audioCtxRef.current = ctx;
      }

      const attachIfRunning = () => {
        if (!ctx || ctx.state !== 'running' || sourceBoundRef.current || !audioRef.current) {
          return;
        }
        try {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          const src = ctx.createMediaElementSource(audioRef.current);
          src.connect(analyser);
          analyser.connect(ctx.destination);
          analyserRef.current = analyser;
          sourceBoundRef.current = true;
        } catch {
          sourceBoundRef.current = true;
        }
      };

      if (ctx.state === 'running') {
        attachIfRunning();
      } else {
        ctx
          .resume()
          .then(attachIfRunning)
          .catch(() => {});
      }
    } catch {
      // Native <audio> playback continues unaffected
    }
  };

  useEffect(() => {
    const unlockAudio = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current
          .resume()
          .then(() => {
            if (isPlayingRef.current) {
              tryBindRunningAnalyser();
            }
          })
          .catch(() => {});
      } else if (isPlayingRef.current && !sourceBoundRef.current) {
        tryBindRunningAnalyser();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Sync audio element source & playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (loadedUrlRef.current !== currentTrack.audioUrl) {
      loadedUrlRef.current = currentTrack.audioUrl;
      corsFallbackTriedRef.current = false;

      if (
        currentTrack.audioUrl.startsWith('http://') ||
        currentTrack.audioUrl.startsWith('https://')
      ) {
        audio.crossOrigin = 'anonymous';
      } else {
        audio.removeAttribute('crossorigin');
      }
      audio.src = currentTrack.audioUrl;
      audio.load();
      setCurrentTime(pendingSeekSecRef.current ?? 0);
      setDuration(currentTrack.duration || 0);
    }

    if (isPlaying) {
      tryBindRunningAnalyser();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err: unknown) => {
          const errName = (err as { name?: string })?.name;
          // If autoplay policy blocked play after a long async compression/upload,
          // sync button state cleanly so user can tap Play once to start immediately.
          if (errName === 'NotAllowedError' && isPlayingRef.current) {
            onPlayPause();
          }
        });
      }
    } else {
      audio.pause();
    }
  }, [currentTrack, isPlaying, onPlayPause]);

  // Apply synchronized live stream timestamp seeks
  useEffect(() => {
    if (!forcedSeek) return;
    const audio = audioRef.current;
    pendingSeekSecRef.current = forcedSeek.sec;
    setCurrentTime(forcedSeek.sec);
    if (audio && audio.readyState >= 1) {
      try {
        audio.currentTime = Math.min(
          forcedSeek.sec,
          Math.max(0, (audio.duration || forcedSeek.sec + 1) - 0.1)
        );
        pendingSeekSecRef.current = null;
      } catch {
        // will apply in onLoadedMetadata
      }
    }
  }, [forcedSeek]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  // Real-time purple/blue cosmic visualizer bars
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const freqData = new Uint8Array(32);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (analyserRef.current && isPlaying) {
        analyserRef.current.getByteFrequencyData(freqData);
      }

      const barCount = 20;
      const gap = 3;
      const barW = (w - gap * (barCount - 1)) / barCount;
      const now = performance.now() * 0.005;

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.14;
        if (isPlaying) {
          const raw = freqData[i + 1] || 0;
          ratio =
            raw > 0
              ? Math.max(0.16, raw / 255)
              : 0.25 + 0.35 * Math.abs(Math.sin(now + i * 0.55));
        }
        const barH = Math.max(3, ratio * h);
        const x = i * (barW + gap);
        const y = h - barH;

        const grad = ctx.createLinearGradient(x, h, x, 0);
        grad.addColorStop(0, '#7c3aed');
        grad.addColorStop(0.55, '#6366f1');
        grad.addColorStop(1, '#38bdf8');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, currentTrack]);

  if (!currentTrack) return null;

  const cover =
    currentTrack.coverUrl ||
    generateGalaxyCoverSvg(
      `${currentTrack.id}:${currentTrack.title}:${currentTrack.uploaderUsername}`
    );
  const effectiveDuration = duration || currentTrack.duration || 0;
  const isGlobalStream = streamMode === 'global-synced';

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-purple-400/25 bg-[#09061d]/95 px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl sm:px-6 sm:pt-3">
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onCanPlay={(e) => {
          if (isPlayingRef.current && e.currentTarget.paused) {
            e.currentTarget.play().catch(() => {});
          }
        }}
        onError={(e) => {
          const el = e.currentTarget;
          if (
            !corsFallbackTriedRef.current &&
            el.hasAttribute('crossorigin') &&
            currentTrack?.audioUrl
          ) {
            corsFallbackTriedRef.current = true;
            el.removeAttribute('crossorigin');
            el.src = currentTrack.audioUrl;
            el.load();
            if (isPlayingRef.current) {
              el.play().catch(() => {});
            }
          }
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setDuration(dur);
          }
          if (pendingSeekSecRef.current !== null) {
            try {
              e.currentTarget.currentTime = Math.min(
                pendingSeekSecRef.current,
                Math.max(0, (dur || pendingSeekSecRef.current + 1) - 0.1)
              );
            } catch {
              // ignore seek error
            }
            pendingSeekSecRef.current = null;
          }
        }}
        onEnded={() => {
          if (!isGlobalStream && repeatMode === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else {
            onTrackEnded();
          }
        }}
      />

      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-5">
        {/* Track Info — Extra Wide Room for Song Titles */}
        <div className="flex min-w-0 items-center justify-between gap-2.5 md:w-80 lg:w-96">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <img
              src={cover}
              alt={currentTrack.title}
              className={`h-11 w-11 shrink-0 rounded-xl border border-purple-300/30 object-cover sm:h-12 sm:w-12 ${
                isPlaying ? 'ring-2 ring-sky-400/60' : ''
              }`}
            />
            <div className="min-w-0 flex-1">
              {streamMode !== 'none' && (
                <div className="mb-0.5 flex items-center gap-1.5">
                  {isGlobalStream ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-200">
                      <Radio className="h-2.5 w-2.5" />
                      Live Synced
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-200">
                      <Sparkles className="h-2.5 w-2.5" />
                      Personal Stream
                    </span>
                  )}
                </div>
              )}
              <p
                className="font-heading line-clamp-1 break-words text-sm font-bold text-white sm:line-clamp-2"
                title={currentTrack.title}
              >
                {currentTrack.title}
              </p>
              <p className="truncate text-xs text-purple-300/80">
                {currentTrack.artist} · @{currentTrack.uploaderUsername}
              </p>
            </div>
          </div>

          {/* Client Favourite + Quick Like/Dislike */}
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => onToggleFavourite(currentTrack.id)}
              className={`rounded-lg p-1.5 transition ${
                isFavourite
                  ? 'text-amber-300'
                  : 'text-purple-300/60 hover:text-amber-200'
              }`}
              title={isFavourite ? 'Remove from Favourites' : 'Add to Favourites'}
            >
              <Star
                className={`h-4 w-4 ${
                  isFavourite ? 'fill-amber-300 text-amber-300' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() =>
                onVote(
                  currentTrack.id,
                  currentTrack.userVote === 'like' ? null : 'like'
                )
              }
              className={`rounded-lg p-1.5 transition ${
                currentTrack.userVote === 'like'
                  ? 'text-sky-300'
                  : 'text-purple-300/60 hover:text-white'
              }`}
              title="Like track"
            >
              <ThumbsUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onVote(
                  currentTrack.id,
                  currentTrack.userVote === 'dislike' ? null : 'dislike'
                )
              }
              className={`rounded-lg p-1.5 transition ${
                currentTrack.userVote === 'dislike'
                  ? 'text-fuchsia-300'
                  : 'text-purple-300/60 hover:text-white'
              }`}
              title="Dislike track"
            >
              <ThumbsDown className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Center Transport + Scrubber */}
        <div className="flex flex-1 flex-col items-center gap-1">
          <div className="flex items-center gap-2.5 sm:gap-3">
            {isGlobalStream ? (
              <button
                type="button"
                onClick={onResyncGlobalStream}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                title="Re-sync to exact live global timestamp"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Sync Live</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className={`rounded-lg p-1.5 transition ${
                    shuffle ? 'text-sky-300' : 'text-purple-300/60 hover:text-white'
                  }`}
                  title="Shuffle queue"
                >
                  <Shuffle className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onPrevious}
                  className="rounded-lg p-1.5 text-purple-200 hover:text-white"
                  title="Previous track"
                >
                  <SkipBack className="h-4 w-4 fill-current" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                if (isGlobalStream && !isPlaying) {
                  onResyncGlobalStream();
                } else {
                  onPlayPause();
                }
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="galaxy-btn-primary flex h-10 w-10 items-center justify-center rounded-full text-white"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            {!isGlobalStream && (
              <>
                <button
                  type="button"
                  onClick={onNext}
                  className="rounded-lg p-1.5 text-purple-200 hover:text-white"
                  title="Next track"
                >
                  <SkipForward className="h-4 w-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onCycleRepeat}
                  className={`rounded-lg p-1.5 transition ${
                    repeatMode !== 'off'
                      ? 'text-sky-300'
                      : 'text-purple-300/60 hover:text-white'
                  }`}
                  title={`Repeat: ${repeatMode}`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-4 w-4" />
                  ) : (
                    <Repeat className="h-4 w-4" />
                  )}
                </button>
              </>
            )}
          </div>

          <div className="flex w-full max-w-xl items-center gap-2 text-[11px] text-purple-300/80">
            <span className="w-8 text-right tabular-nums">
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
                if (isGlobalStream) return;
                const next = Number(e.target.value);
                setCurrentTime(next);
                if (audioRef.current) {
                  audioRef.current.currentTime = next;
                }
              }}
              aria-label="Seek audio position"
              className={`cosmic-slider flex-1 ${
                isGlobalStream ? 'cursor-default opacity-85' : ''
              }`}
            />
            <span className="w-8 tabular-nums">
              {formatDuration(effectiveDuration)}
            </span>
          </div>
        </div>

        {/* Right Visualizer + Volume */}
        <div className="hidden items-center justify-end gap-3 md:flex md:w-56">
          <canvas
            ref={canvasRef}
            width={92}
            height={28}
            className="opacity-90"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="text-purple-300/80 hover:text-white"
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            onChange={(e) => {
              setMuted(false);
              setVolume(Number(e.target.value));
            }}
            aria-label="Volume"
            className="cosmic-slider w-20"
          />
        </div>
      </div>
    </div>
  );
};
