import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListMusic,
  Maximize2,
  Moon,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Track, VoteValue } from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import {
  loadSavedPlayerVolume,
  savePlayerVolume,
} from '../utils/galaxyStreamSync';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
} from '../utils/lyricsAndShare';
import type { StreamMode } from './GalaxyStreamsView';
import {
  AudioFxPopover,
  AudioFxSettings,
  createCosmicReverbImpulse,
  EQ_BAND_FREQS,
  isAudioFxActive,
  loadSavedAudioFx,
  saveAudioFx,
} from './AudioFxPopover';
import {
  loadSavedCrossfadeSec,
  QueueDrawer,
  saveCrossfadeSec,
} from './QueueDrawer';
import { ObservatoryModal, SleepTimerMode } from './ObservatoryModal';

export type RepeatMode = 'off' | 'all' | 'one';

interface GalaxyPlayerProps {
  currentTrack: Track | null;
  hasCatalogTracks?: boolean;
  isPlaying: boolean;
  isFavourite: boolean;
  onToggleFavourite: (trackId: string) => void;
  shuffle: boolean;
  repeatMode: RepeatMode;
  streamMode: StreamMode;
  forcedSeek: { sec: number; token: number } | null;
  onResyncGlobalStream: () => void;
  onQuickPlayCatalog?: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onTrackEnded: () => void;
  onVote: (trackId: string, vote: VoteValue) => void;
  // v2.1 Queue, Profile & Deep-Link hooks
  upNextQueue?: Track[];
  upcomingContextTracks?: Track[];
  onJumpToQueuedIndex?: (index: number) => void;
  onMoveQueuedItem?: (index: number, direction: -1 | 1) => void;
  onRemoveQueuedIndex?: (index: number) => void;
  onClearQueue?: () => void;
  onPlayContextTrack?: (track: Track) => void;
  onOpenUserProfile?: (username: string) => void;
}

export const GalaxyPlayer: React.FC<GalaxyPlayerProps> = ({
  currentTrack,
  hasCatalogTracks = false,
  isPlaying,
  isFavourite,
  onToggleFavourite,
  shuffle,
  repeatMode,
  streamMode,
  forcedSeek,
  onResyncGlobalStream,
  onQuickPlayCatalog,
  onPlayPause,
  onNext,
  onPrevious,
  onToggleShuffle,
  onCycleRepeat,
  onTrackEnded,
  onVote,
  upNextQueue = [],
  upcomingContextTracks = [],
  onJumpToQueuedIndex,
  onMoveQueuedItem,
  onRemoveQueuedIndex,
  onClearQueue,
  onPlayContextTrack,
  onOpenUserProfile,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tailAudioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const eqNodesRef = useRef<BiquadFilterNode[]>([]);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const sourceBoundRef = useRef(false);
  const loadedUrlRef = useRef<string | null>(null);
  const corsFallbackTriedRef = useRef(false);
  const isPlayingRef = useRef(isPlaying);
  const pendingSeekSecRef = useRef<number | null>(null);
  const crossfadeTriggeredForUrlRef = useRef<string | null>(null);
  const fadeInEnvelopeRef = useRef<number>(1);

  const initialVolPrefs = useRef(loadSavedPlayerVolume());
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(initialVolPrefs.current.volume);
  const [muted, setMuted] = useState<boolean>(initialVolPrefs.current.muted);
  const [mobileControlsExpanded, setMobileControlsExpanded] = useState(false);

  // v2.1 Celestial FX, Queue, Crossfade, Observatory & Sleep Timer state
  const [audioFx, setAudioFx] = useState<AudioFxSettings>(() => loadSavedAudioFx());
  const [fxOpen, setFxOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [observatoryOpen, setObservatoryOpen] = useState(false);
  const [crossfadeSec, setCrossfadeSec] = useState<number>(() =>
    loadSavedCrossfadeSec()
  );
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const isGlobalStream = streamMode === 'global-synced';
  const effectiveVolume = muted ? 0 : volume;
  const volumePercent = Math.round(effectiveVolume * 100);
  const fxActive = isAudioFxActive(audioFx);

  isPlayingRef.current = isPlaying;

  // Apply volume & fade envelope to primary <audio>
  useEffect(() => {
    savePlayerVolume(volume, muted);
    if (audioRef.current) {
      audioRef.current.volume = Math.max(
        0,
        Math.min(1, (muted ? 0 : volume) * fadeInEnvelopeRef.current)
      );
    }
  }, [volume, muted]);

  // Apply Audio FX (Speed, Pitch Preservation, 5-Band EQ, Cosmic Reverb) in real time
  const applyFxToNodes = (fx: AudioFxSettings, globalLocked: boolean) => {
    const audio = audioRef.current;
    if (audio) {
      const rate = globalLocked ? 1 : fx.playbackRate;
      audio.playbackRate = rate;
      const preserve = globalLocked ? true : fx.preservePitch;
      const extAudio = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in extAudio) extAudio.preservesPitch = preserve;
      if ('mozPreservesPitch' in extAudio) extAudio.mozPreservesPitch = preserve;
      if ('webkitPreservesPitch' in extAudio) {
        extAudio.webkitPreservesPitch = preserve;
      }
    }

    eqNodesRef.current.forEach((node, idx) => {
      node.gain.value = fx.eqGains[idx] ?? 0;
    });
    if (dryGainRef.current && wetGainRef.current) {
      wetGainRef.current.gain.value = fx.reverbWet * 1.15;
      dryGainRef.current.gain.value = Math.max(0.55, 1 - fx.reverbWet * 0.35);
    }
  };

  useEffect(() => {
    saveAudioFx(audioFx);
    applyFxToNodes(audioFx, isGlobalStream);
  }, [audioFx, isGlobalStream]);

  // Sleep Timer countdown & smooth fade-out
  useEffect(() => {
    if (sleepTimerMode === 'off' || sleepTimerMode === 'end-of-song') {
      setSleepRemainingSec(null);
      return;
    }
    const mins = Number(sleepTimerMode.replace('m', '')) || 15;
    setSleepRemainingSec(mins * 60);
  }, [sleepTimerMode]);

  useEffect(() => {
    if (
      sleepTimerMode === 'off' ||
      sleepTimerMode === 'end-of-song' ||
      sleepRemainingSec === null
    ) {
      return;
    }
    if (sleepRemainingSec <= 0) {
      setSleepTimerMode('off');
      setSleepRemainingSec(null);
      fadeInEnvelopeRef.current = 1;
      if (audioRef.current) {
        audioRef.current.volume = muted ? 0 : volume;
      }
      if (isPlayingRef.current) {
        onPlayPause();
      }
      return;
    }

    // Gentle fade during final 5 seconds of sleep timer
    if (sleepRemainingSec <= 5 && audioRef.current && !muted) {
      audioRef.current.volume = Math.max(0.03, volume * (sleepRemainingSec / 5));
    }

    const timer = window.setTimeout(() => {
      setSleepRemainingSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [sleepTimerMode, sleepRemainingSec, muted, volume, onPlayPause]);

  // Bind Web Audio DSP + Analyser ONLY after AudioContext is running so a suspended
  // AudioContext can never mute native <audio> playback.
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
        if (
          !ctx ||
          ctx.state !== 'running' ||
          sourceBoundRef.current ||
          !audioRef.current
        ) {
          return;
        }
        try {
          const src = ctx.createMediaElementSource(audioRef.current);

          // 5-Band EQ chain
          const filters = EQ_BAND_FREQS.map((freq, idx) => {
            const f = ctx!.createBiquadFilter();
            f.type =
              idx === 0 ? 'lowshelf' : idx === 4 ? 'highshelf' : 'peaking';
            f.frequency.value = freq;
            f.Q.value = 1.0;
            f.gain.value = audioFx.eqGains[idx] ?? 0;
            return f;
          });
          for (let i = 0; i < filters.length - 1; i++) {
            filters[i].connect(filters[i + 1]);
          }

          // Dry + Cosmic Shimmer Convolver Reverb parallel bus
          const dryGain = ctx.createGain();
          const wetGain = ctx.createGain();
          const convolver = ctx.createConvolver();
          convolver.buffer = createCosmicReverbImpulse(ctx, 2.6, 2.8);

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;

          src.connect(filters[0]);
          const lastFilter = filters[filters.length - 1];
          lastFilter.connect(dryGain);
          lastFilter.connect(convolver);
          convolver.connect(wetGain);

          dryGain.connect(analyser);
          wetGain.connect(analyser);
          analyser.connect(ctx.destination);

          eqNodesRef.current = filters;
          dryGainRef.current = dryGain;
          wetGainRef.current = wetGain;
          analyserRef.current = analyser;
          sourceBoundRef.current = true;
          applyFxToNodes(audioFx, isGlobalStream);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync audio element source & playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    const urlChanged = loadedUrlRef.current !== currentTrack.audioUrl;
    if (urlChanged) {
      loadedUrlRef.current = currentTrack.audioUrl;
      corsFallbackTriedRef.current = false;
      crossfadeTriggeredForUrlRef.current = null;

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

      // Smooth fade-in when crossfading from previous track
      if (
        !isGlobalStream &&
        crossfadeSec > 0 &&
        tailAudioRef.current &&
        !tailAudioRef.current.paused
      ) {
        fadeInEnvelopeRef.current = 0.08;
        audio.volume = (muted ? 0 : volume) * 0.08;
        const steps = 16;
        const stepMs = (crossfadeSec * 1000) / steps;
        let step = 0;
        const ramp = window.setInterval(() => {
          step++;
          const frac = Math.min(1, step / steps);
          fadeInEnvelopeRef.current = frac;
          if (audioRef.current) {
            audioRef.current.volume = Math.max(
              0,
              Math.min(1, (muted ? 0 : volume) * frac)
            );
          }
          if (step >= steps) window.clearInterval(ramp);
        }, stepMs);
      } else {
        fadeInEnvelopeRef.current = 1;
        audio.volume = muted ? 0 : volume;
      }
    } else {
      audio.volume = Math.max(
        0,
        Math.min(1, (muted ? 0 : volume) * fadeInEnvelopeRef.current)
      );
    }

    applyFxToNodes(audioFx, isGlobalStream);

    if (isPlaying) {
      tryBindRunningAnalyser();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err: unknown) => {
          const errName = (err as { name?: string })?.name;
          if (errName === 'NotAllowedError' && isPlayingRef.current) {
            onPlayPause();
          }
        });
      }
    } else {
      audio.pause();
      if (tailAudioRef.current && !tailAudioRef.current.paused) {
        tailAudioRef.current.pause();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack, isPlaying, onPlayPause]);

  // Apply synchronized live stream or deep-link timestamp seeks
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

  // Real-time purple/blue cosmic visualizer bars
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentTrack) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const freqData = new Uint8Array(64);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (analyserRef.current && isPlaying) {
        analyserRef.current.getByteFrequencyData(freqData);
      } else {
        freqData.fill(0);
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

  const handleManualSeek = (sec: number) => {
    if (isGlobalStream) return;
    setCurrentTime(sec);
    if (audioRef.current) {
      audioRef.current.currentTime = sec;
    }
  };

  const handleCopyTrackShare = async () => {
    if (!currentTrack) return;
    const url = buildDeepLinkUrl(
      isGlobalStream
        ? { streamGlobal: true }
        : {
            trackId: currentTrack.id,
            timeSec: currentTime >= 3 ? Math.floor(currentTime) : undefined,
          }
    );
    const ok = await copyShareUrlToClipboard(url);
    if (ok) {
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  // Trigger dual-deck crossfade near end of song when crossfadeSec > 0
  const maybeTriggerCrossfade = (
    el: HTMLAudioElement,
    curSec: number,
    durSec: number
  ) => {
    if (
      isGlobalStream ||
      crossfadeSec <= 0 ||
      repeatMode === 'one' ||
      sleepTimerMode === 'end-of-song' ||
      !currentTrack ||
      !isPlayingRef.current
    ) {
      return;
    }
    if (durSec <= crossfadeSec * 2 + 2) return;
    if (curSec < durSec - crossfadeSec) return;
    if (crossfadeTriggeredForUrlRef.current === currentTrack.audioUrl) return;

    crossfadeTriggeredForUrlRef.current = currentTrack.audioUrl;

    // Spin up tailAudioRef at current position to smoothly fade out the ending seconds
    const tail = tailAudioRef.current;
    if (tail && !muted && volume > 0) {
      try {
        tail.src = currentTrack.audioUrl;
        tail.currentTime = curSec;
        tail.playbackRate = el.playbackRate;
        const startVol = muted ? 0 : volume;
        tail.volume = startVol;
        tail.play().catch(() => {});

        const steps = 16;
        const stepMs = (crossfadeSec * 1000) / steps;
        let step = 0;
        const fadeTimer = window.setInterval(() => {
          step++;
          const remain = Math.max(0, 1 - step / steps);
          if (tailAudioRef.current) {
            tailAudioRef.current.volume = startVol * remain;
          }
          if (step >= steps) {
            window.clearInterval(fadeTimer);
            tailAudioRef.current?.pause();
          }
        }, stepMs);
      } catch {
        // ignore crossfade tail fallback
      }
    }

    onTrackEnded();
  };

  const VolumeIcon =
    muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <>
      <AudioFxPopover
        open={fxOpen}
        fx={audioFx}
        isGlobalStream={isGlobalStream}
        onChange={setAudioFx}
        onClose={() => setFxOpen(false)}
      />

      <QueueDrawer
        open={queueOpen}
        currentTrack={currentTrack}
        upNextQueue={upNextQueue}
        upcomingContextTracks={upcomingContextTracks}
        crossfadeSec={crossfadeSec}
        isGlobalStream={isGlobalStream}
        onChangeCrossfadeSec={(sec) => {
          setCrossfadeSec(sec);
          saveCrossfadeSec(sec);
        }}
        onJumpToQueuedIndex={(idx) => onJumpToQueuedIndex?.(idx)}
        onMoveQueuedItem={(idx, dir) => onMoveQueuedItem?.(idx, dir)}
        onRemoveQueuedIndex={(idx) => onRemoveQueuedIndex?.(idx)}
        onClearQueue={() => onClearQueue?.()}
        onPlayContextTrack={(t) => onPlayContextTrack?.(t)}
        onClose={() => setQueueOpen(false)}
      />

      <ObservatoryModal
        open={observatoryOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        isFavourite={isFavourite}
        isGlobalStream={isGlobalStream}
        currentTime={currentTime}
        duration={duration || currentTrack?.duration || 0}
        analyser={analyserRef.current}
        sleepTimerMode={sleepTimerMode}
        sleepRemainingSec={sleepRemainingSec}
        onChangeSleepTimer={setSleepTimerMode}
        onSeek={handleManualSeek}
        onPlayPause={() => {
          if (isGlobalStream && !isPlaying) {
            onResyncGlobalStream();
          } else {
            onPlayPause();
          }
        }}
        onNext={onNext}
        onPrevious={onPrevious}
        onToggleFavourite={onToggleFavourite}
        onOpenUserProfile={onOpenUserProfile}
        onClose={() => setObservatoryOpen(false)}
      />

      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-purple-400/25 bg-[#09061d]/95 px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl sm:px-6 sm:pt-3">
        <audio ref={tailAudioRef} preload="none" aria-hidden="true" />
        <audio
          ref={audioRef}
          preload="auto"
          onTimeUpdate={(e) => {
            const ct = e.currentTarget.currentTime;
            const dur = e.currentTarget.duration || duration || 0;
            setCurrentTime(ct);
            if (dur > 0) {
              maybeTriggerCrossfade(e.currentTarget, ct, dur);
            }
          }}
          onCanPlay={(e) => {
            e.currentTarget.volume = Math.max(
              0,
              Math.min(1, (muted ? 0 : volume) * fadeInEnvelopeRef.current)
            );
            applyFxToNodes(audioFx, isGlobalStream);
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
            e.currentTarget.volume = Math.max(
              0,
              Math.min(1, (muted ? 0 : volume) * fadeInEnvelopeRef.current)
            );
            applyFxToNodes(audioFx, isGlobalStream);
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
            if (sleepTimerMode === 'end-of-song') {
              setSleepTimerMode('off');
              if (isPlayingRef.current) {
                onPlayPause();
              }
              return;
            }
            if (!isGlobalStream && repeatMode === 'one' && audioRef.current) {
              audioRef.current.currentTime = 0;
              audioRef.current.play().catch(() => {});
            } else {
              onTrackEnded();
            }
          }}
        />

        {!currentTrack ? (
          /* ================= PRE-PLAY IDLE VOLUME DOCK ================= */
          <div className="mx-auto flex max-w-[1440px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/15 text-sky-300">
                  <Sliders className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white sm:text-sm">
                    Player Ready — Set Volume &amp; FX Before Playing
                  </p>
                  <p className="hidden text-[11px] text-purple-300/75 sm:block">
                    Adjust starting volume, Celestial Audio FX, or Up-Next Queue anytime
                  </p>
                </div>
              </div>

              {hasCatalogTracks && (
                <div className="flex shrink-0 items-center gap-1.5 sm:hidden">
                  {onQuickPlayCatalog && (
                    <button
                      type="button"
                      onClick={onQuickPlayCatalog}
                      className="galaxy-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Play</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onResyncGlobalStream}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-100"
                  >
                    <Radio className="h-3 w-3 text-sky-300" />
                    <span>Live</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setQueueOpen(false);
                  setFxOpen((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                  fxOpen || fxActive
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                    : 'border-purple-400/25 bg-[#120d31]/85 text-purple-200 hover:text-white'
                }`}
                title="Celestial Audio FX Rack"
              >
                <Sliders className="h-3.5 w-3.5 text-sky-300" />
                <span>FX</span>
              </button>

              {upNextQueue.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFxOpen(false);
                    setQueueOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-100"
                >
                  <ListMusic className="h-3.5 w-3.5" />
                  <span>{upNextQueue.length}</span>
                </button>
              )}

              <div className="flex flex-1 items-center gap-2.5 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-3 py-1.5 sm:flex-initial">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  className="shrink-0 text-sky-300 hover:text-white"
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  title={muted ? 'Unmute' : 'Mute'}
                >
                  <VolumeIcon className="h-4 w-4" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={effectiveVolume}
                  onChange={(e) => {
                    setMuted(false);
                    setVolume(Number(e.target.value));
                  }}
                  aria-label="Pre-play volume"
                  className="cosmic-slider flex-1 sm:w-32"
                />

                <span className="w-9 shrink-0 text-right text-[11px] font-bold tabular-nums text-sky-200">
                  {muted ? 'Mute' : `${volumePercent}%`}
                </span>
              </div>

              {hasCatalogTracks && (
                <div className="hidden items-center gap-2 sm:flex">
                  {onQuickPlayCatalog && (
                    <button
                      type="button"
                      onClick={onQuickPlayCatalog}
                      className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Play Feed</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onResyncGlobalStream}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3.5 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30"
                  >
                    <Radio className="h-3.5 w-3.5 text-sky-300" />
                    <span>Tune In Live</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ================= ACTIVE TRACK PLAYER ================= */
          (() => {
            const cover =
              currentTrack.coverUrl ||
              generateGalaxyCoverSvg(
                `${currentTrack.id}:${currentTrack.title}:${currentTrack.uploaderUsername}`
              );
            const effectiveDuration = duration || currentTrack.duration || 0;
            const hasLyrics = Boolean(currentTrack.lyrics?.trim());

            return (
              <div className="mx-auto max-w-[1440px]">
                {/* ---------- MOBILE-ONLY ACTIVE PLAYER ---------- */}
                <div className="flex flex-col gap-2 md:hidden">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setObservatoryOpen(true)}
                        className="relative shrink-0"
                        title="Open Full-Screen Observatory & Lyrics"
                      >
                        <img
                          src={cover}
                          alt={currentTrack.title}
                          className={`h-10 w-10 rounded-xl border border-purple-300/30 object-cover ${
                            isPlaying ? 'ring-2 ring-sky-400/60' : ''
                          }`}
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="font-heading truncate text-xs font-bold text-white">
                          {currentTrack.title}
                        </p>
                        <p className="truncate text-[11px] text-purple-300/80">
                          {isGlobalStream ? (
                            `LIVE · ${currentTrack.artist}`
                          ) : (
                            <>
                              {currentTrack.artist} ·{' '}
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenUserProfile?.(currentTrack.uploaderUsername)
                                }
                                className="text-sky-300 hover:underline"
                              >
                                @{currentTrack.uploaderUsername}
                              </button>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavourite(currentTrack.id)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl border border-purple-400/20 bg-[#120d31]/80 ${
                          isFavourite ? 'text-amber-300' : 'text-purple-300/70'
                        }`}
                        aria-label={
                          isFavourite
                            ? 'Remove from Favourites'
                            : 'Add to Favourites'
                        }
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isFavourite ? 'fill-amber-300 text-amber-300' : ''
                          }`}
                        />
                      </button>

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
                        className="galaxy-btn-primary flex h-9 w-9 items-center justify-center rounded-full text-white"
                      >
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 fill-current" />
                        )}
                      </button>

                      {isGlobalStream ? (
                        <button
                          type="button"
                          onClick={onResyncGlobalStream}
                          aria-label="Sync Live"
                          className="flex h-9 items-center gap-1 rounded-xl border border-sky-400/35 bg-sky-500/20 px-2 text-[10px] font-bold text-sky-100"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-sky-300" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onNext}
                          aria-label="Next track"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-purple-400/20 bg-[#120d31]/80 text-purple-100"
                        >
                          <SkipForward className="h-4 w-4 fill-current" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setMobileControlsExpanded((v) => !v)}
                        aria-expanded={mobileControlsExpanded}
                        aria-label="Toggle mobile volume and extra player controls"
                        className={`flex h-9 items-center gap-1 rounded-xl border px-2 text-[11px] font-bold transition ${
                          mobileControlsExpanded
                            ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                            : 'border-purple-400/25 bg-[#120d31]/85 text-purple-200'
                        }`}
                      >
                        <VolumeIcon className="h-3.5 w-3.5 text-sky-300" />
                        <span className="tabular-nums">{volumePercent}%</span>
                        {mobileControlsExpanded ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronUp className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Mobile Progress Scrubber */}
                  <div className="flex items-center gap-2 text-[10px] text-purple-300/80">
                    <span className="w-7 text-right tabular-nums">
                      {formatDuration(currentTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={effectiveDuration || 100}
                      step={0.1}
                      disabled={isGlobalStream}
                      value={Math.min(currentTime, effectiveDuration || 100)}
                      onChange={(e) => handleManualSeek(Number(e.target.value))}
                      aria-label="Seek audio position"
                      className={`cosmic-slider flex-1 ${
                        isGlobalStream ? 'cursor-default opacity-85' : ''
                      }`}
                    />
                    <span className="w-7 tabular-nums">
                      {formatDuration(effectiveDuration)}
                    </span>
                  </div>

                  {mobileControlsExpanded && (
                    <div className="space-y-2 rounded-2xl border border-purple-400/25 bg-[#110b2e]/95 p-2.5">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setMuted((m) => !m)}
                          className="rounded-lg p-1 text-sky-300"
                          aria-label={muted ? 'Unmute' : 'Mute'}
                        >
                          <VolumeIcon className="h-4 w-4" />
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={effectiveVolume}
                          onChange={(e) => {
                            setMuted(false);
                            setVolume(Number(e.target.value));
                          }}
                          aria-label="Mobile volume"
                          className="cosmic-slider flex-1"
                        />
                        <span className="w-10 text-right text-[11px] font-bold tabular-nums text-sky-200">
                          {muted ? 'Mute' : `${volumePercent}%`}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setQueueOpen(false);
                            setFxOpen((v) => !v);
                          }}
                          className={`flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${
                            fxActive || fxOpen
                              ? 'border-sky-400/55 bg-sky-500/20 text-sky-100'
                              : 'border-purple-400/20 bg-[#17113b] text-purple-200'
                          }`}
                        >
                          <Sliders className="h-3.5 w-3.5" />
                          <span>FX</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFxOpen(false);
                            setQueueOpen((v) => !v);
                          }}
                          className={`flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${
                            queueOpen || upNextQueue.length > 0
                              ? 'border-amber-400/55 bg-amber-500/20 text-amber-100'
                              : 'border-purple-400/20 bg-[#17113b] text-purple-200'
                          }`}
                        >
                          <ListMusic className="h-3.5 w-3.5" />
                          <span>Queue{upNextQueue.length > 0 ? ` (${upNextQueue.length})` : ''}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setObservatoryOpen(true)}
                          className="flex h-8 items-center justify-center gap-1 rounded-xl border border-purple-400/25 bg-[#17113b] text-[11px] font-semibold text-sky-200"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>{hasLyrics ? 'Lyrics' : 'Visual'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleCopyTrackShare}
                          className="flex h-8 items-center justify-center gap-1 rounded-xl border border-purple-400/25 bg-[#17113b] text-[11px] font-semibold text-purple-100"
                        >
                          {copiedShare ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <Share2 className="h-3.5 w-3.5 text-sky-300" />
                          )}
                          <span>{copiedShare ? 'Copied' : 'Share'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                        {!isGlobalStream ? (
                          <>
                            <button
                              type="button"
                              onClick={onPrevious}
                              className="flex h-8 items-center justify-center gap-1 rounded-xl border border-purple-400/20 bg-[#17113b] text-[11px] font-semibold text-purple-100"
                            >
                              <SkipBack className="h-3.5 w-3.5 fill-current" />
                              <span>Prev</span>
                            </button>

                            <button
                              type="button"
                              onClick={onToggleShuffle}
                              className={`flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${
                                shuffle
                                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                                  : 'border-purple-400/20 bg-[#17113b] text-purple-200/80'
                              }`}
                            >
                              <Shuffle className="h-3.5 w-3.5" />
                              <span>Shuf</span>
                            </button>

                            <button
                              type="button"
                              onClick={onCycleRepeat}
                              className={`flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${
                                repeatMode !== 'off'
                                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                                  : 'border-purple-400/20 bg-[#17113b] text-purple-200/80'
                              }`}
                            >
                              {repeatMode === 'one' ? (
                                <Repeat1 className="h-3.5 w-3.5" />
                              ) : (
                                <Repeat className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {repeatMode === 'one'
                                  ? '1x'
                                  : repeatMode === 'all'
                                    ? 'All'
                                    : 'Off'}
                              </span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={onResyncGlobalStream}
                            className="col-span-3 flex h-8 items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 text-[11px] font-bold text-sky-100"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Re-Sync Live Stream</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onVote(
                              currentTrack.id,
                              currentTrack.userVote === 'like' ? null : 'like'
                            )
                          }
                          className={`flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${
                            currentTrack.userVote === 'like'
                              ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                              : 'border-purple-400/20 bg-[#17113b] text-purple-200/80'
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span>{currentTrack.likes}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onVote(
                              currentTrack.id,
                              currentTrack.userVote === 'dislike' ? null : 'dislike'
                            )
                          }
                          className={`flex h-8 items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold ${
                            currentTrack.userVote === 'dislike'
                              ? 'border-fuchsia-400/60 bg-fuchsia-500/25 text-fuchsia-100'
                              : 'border-purple-400/20 bg-[#17113b] text-purple-200/80'
                          }`}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          <span>{currentTrack.dislikes}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* ---------- DESKTOP ACTIVE PLAYER ---------- */}
                <div className="hidden items-center justify-between gap-4 md:flex">
                  {/* Track Info */}
                  <div className="flex min-w-0 items-center justify-between gap-2.5 md:w-80 lg:w-96">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setObservatoryOpen(true)}
                        className="group relative shrink-0"
                        title="Open Full-Screen Observatory Mode & Lyrics"
                      >
                        <img
                          src={cover}
                          alt={currentTrack.title}
                          className={`h-12 w-12 rounded-xl border border-purple-300/30 object-cover ${
                            isPlaying ? 'ring-2 ring-sky-400/60' : ''
                          }`}
                        />
                        <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/55 opacity-0 transition group-hover:opacity-100">
                          <Maximize2 className="h-4 w-4 text-sky-200" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex flex-wrap items-center gap-1">
                          {streamMode !== 'none' &&
                            (isGlobalStream ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-200">
                                <Radio className="h-2.5 w-2.5" />
                                Live Synced
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-200">
                                <Sparkles className="h-2.5 w-2.5" />
                                Personal Stream
                              </span>
                            ))}
                          {sleepTimerMode !== 'off' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                              <Moon className="h-2.5 w-2.5" />
                              {sleepTimerMode === 'end-of-song'
                                ? 'End'
                                : sleepRemainingSec !== null
                                  ? formatDuration(sleepRemainingSec)
                                  : sleepTimerMode}
                            </span>
                          )}
                        </div>
                        <p
                          className="font-heading line-clamp-1 break-words text-sm font-bold text-white"
                          title={currentTrack.title}
                        >
                          {currentTrack.title}
                        </p>
                        <p className="truncate text-xs text-purple-300/80">
                          {currentTrack.artist} ·{' '}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenUserProfile?.(currentTrack.uploaderUsername)
                            }
                            className="font-semibold text-sky-300/90 hover:text-sky-200 hover:underline"
                          >
                            @{currentTrack.uploaderUsername}
                          </button>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onToggleFavourite(currentTrack.id)}
                        className={`rounded-lg p-1.5 transition ${
                          isFavourite
                            ? 'text-amber-300'
                            : 'text-purple-300/60 hover:text-amber-200'
                        }`}
                        title={
                          isFavourite
                            ? 'Remove from Favourites'
                            : 'Add to Favourites'
                        }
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
                    <div className="flex items-center gap-3">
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
                              shuffle
                                ? 'text-sky-300'
                                : 'text-purple-300/60 hover:text-white'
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
                        onChange={(e) =>
                          handleManualSeek(Number(e.target.value))
                        }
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

                  {/* Right: FX + Queue + Observatory + Share + Visualizer + Volume */}
                  <div className="flex items-center justify-end gap-1.5 lg:gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQueueOpen(false);
                        setFxOpen((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                        fxOpen || fxActive
                          ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                          : 'border-purple-400/20 bg-[#120d31]/80 text-purple-200 hover:border-purple-300/40 hover:text-white'
                      }`}
                      title="Celestial Audio FX Rack (Slowed+Reverb, Nightcore, EQ)"
                    >
                      <Sliders className="h-3.5 w-3.5 text-sky-300" />
                      <span className="hidden xl:inline">FX</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFxOpen(false);
                        setQueueOpen((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                        queueOpen || upNextQueue.length > 0 || crossfadeSec > 0
                          ? 'border-amber-400/55 bg-amber-500/15 text-amber-100'
                          : 'border-purple-400/20 bg-[#120d31]/80 text-purple-200 hover:border-purple-300/40 hover:text-white'
                      }`}
                      title="Up-Next Queue & Smooth Crossfade"
                    >
                      <ListMusic className="h-3.5 w-3.5 text-amber-300" />
                      {upNextQueue.length > 0 && (
                        <span className="tabular-nums">{upNextQueue.length}</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setObservatoryOpen(true)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                        hasLyrics
                          ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/30'
                          : 'border-purple-400/20 bg-[#120d31]/80 text-purple-200 hover:border-purple-300/40 hover:text-white'
                      }`}
                      title="Full-Screen Observatory Visualizer, Lyrics & Sleep Timer"
                    >
                      <Maximize2 className="h-3.5 w-3.5 text-sky-300" />
                      {hasLyrics && <span className="hidden xl:inline">Lyrics</span>}
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyTrackShare}
                      className="rounded-lg border border-purple-400/20 bg-[#120d31]/80 p-1.5 text-purple-200 transition hover:border-sky-400/45 hover:text-white"
                      title="Copy shareable link at current timestamp"
                    >
                      {copiedShare ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Share2 className="h-3.5 w-3.5 text-sky-300" />
                      )}
                    </button>

                    <canvas
                      ref={canvasRef}
                      width={68}
                      height={26}
                      className="hidden opacity-90 lg:block"
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="text-purple-300/80 hover:text-white"
                      aria-label={muted ? 'Unmute' : 'Mute'}
                    >
                      <VolumeIcon className="h-4 w-4" />
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={effectiveVolume}
                      onChange={(e) => {
                        setMuted(false);
                        setVolume(Number(e.target.value));
                      }}
                      aria-label="Volume"
                      className="cosmic-slider w-20"
                    />

                    <span className="w-8 text-right text-[11px] font-semibold tabular-nums text-purple-200/85">
                      {muted ? '0%' : `${volumePercent}%`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()
        )}
      </div>
    </>
  );
};
