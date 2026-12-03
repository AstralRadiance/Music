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
import { recordListeningPulse } from '../utils/cosmicWrapped';
import type { HarmonicTrackSignature } from '../utils/harmonicAnalyzer';
import { resolveOfflineVaultPlaybackUrl } from '../utils/offlineVault';
import { liveAudioEnergyBus } from '../utils/sanctuaryTheme';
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
  // v2.2 Room share, Cosmic Wrapped callback & Trial 5 Harmonic DJ hooks
  activeRoomSlug?: string | null;
  harmonicTrialEnabled?: boolean;
  harmonicSignatures?: Record<string, HarmonicTrackSignature>;
  onToggleHarmonicTrial?: (enabled: boolean) => void;
  onApplyHarmonicFlow?: () => void;
  onWrappedUpdated?: () => void;
}

type DeckId = 'A' | 'B';

function createEqualPowerCurves(points = 128): {
  fadeOut: Float32Array;
  fadeIn: Float32Array;
} {
  const fadeOut = new Float32Array(points);
  const fadeIn = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const p = i / (points - 1);
    const angle = p * Math.PI * 0.5;
    fadeOut[i] = Math.cos(angle);
    fadeIn[i] = Math.sin(angle);
  }
  return { fadeOut, fadeIn };
}

const EQUAL_POWER_CURVES = createEqualPowerCurves(128);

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
  activeRoomSlug = null,
  harmonicTrialEnabled = false,
  harmonicSignatures = {},
  onToggleHarmonicTrial,
  onApplyHarmonicFlow,
  onWrappedUpdated,
}) => {
  // True Dual-Deck Ping-Pong Audio Elements
  const deckARef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckRef = useRef<DeckId>('A');
  const deckAGainRef = useRef<GainNode | null>(null);
  const deckBGainRef = useRef<GainNode | null>(null);
  const deckEnvelopeRef = useRef<{ A: number; B: number }>({ A: 1, B: 0 });
  const deckTrackIdRef = useRef<{ A: string | null; B: string | null }>({
    A: null,
    B: null,
  });
  const deckCorsFallbackRef = useRef<{ A: boolean; B: boolean }>({
    A: false,
    B: false,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const eqNodesRef = useRef<BiquadFilterNode[]>([]);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const sourceBoundRef = useRef(false);
  const activeTrackIdRef = useRef<string | null>(null);
  const isPlayingRef = useRef(isPlaying);
  const pendingSeekSecRef = useRef<number | null>(null);
  const crossfadeTriggeredForTrackIdRef = useRef<string | null>(null);
  const autoEndCrossfadeArmedRef = useRef(false);
  const crossfadeRafRef = useRef<number>(0);
  const crossfadeCleanupTimeoutRef = useRef<number>(0);
  const sleepEnvelopeRef = useRef<number>(1);
  const lastWrappedPulseMsRef = useRef<number>(0);
  const countedPlayForTrackIdRef = useRef<string | null>(null);

  const initialVolPrefs = useRef(loadSavedPlayerVolume());
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState<number>(initialVolPrefs.current.volume);
  const [muted, setMuted] = useState<boolean>(initialVolPrefs.current.muted);
  const [mobileControlsExpanded, setMobileControlsExpanded] = useState(false);
  const [isCrossfading, setIsCrossfading] = useState(false);

  // v2.1 / v2.2 Celestial FX, Queue, Crossfade, Observatory & Sleep Timer state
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

  const isGlobalStream =
    streamMode === 'global-synced' || streamMode === 'constellation-room';
  const effectiveVolume = muted ? 0 : volume;
  const volumePercent = Math.round(effectiveVolume * 100);
  const fxActive = isAudioFxActive(audioFx);

  isPlayingRef.current = isPlaying;

  const getDeckEl = (id: DeckId): HTMLAudioElement | null =>
    id === 'A' ? deckARef.current : deckBRef.current;
  const getDeckGain = (id: DeckId): GainNode | null =>
    id === 'A' ? deckAGainRef.current : deckBGainRef.current;
  const getActiveDeckEl = (): HTMLAudioElement | null =>
    getDeckEl(activeDeckRef.current);
  const getStandbyDeckId = (): DeckId =>
    activeDeckRef.current === 'A' ? 'B' : 'A';

  const syncElementVolumes = (volOverride?: number, mutedOverride?: boolean) => {
    const baseVol =
      (mutedOverride ?? muted ? 0 : (volOverride ?? volume)) *
      sleepEnvelopeRef.current;
    const clampedBase = Math.max(0, Math.min(1, baseVol));

    (['A', 'B'] as const).forEach((id) => {
      const el = getDeckEl(id);
      if (!el) return;
      if (sourceBoundRef.current) {
        // Web Audio deckGain handles the sample-accurate equal-power crossfade curve!
        el.volume = clampedBase;
      } else {
        // Native fallback multiplies by 60fps equal-power envelope
        el.volume = Math.max(
          0,
          Math.min(1, clampedBase * deckEnvelopeRef.current[id])
        );
      }
    });
  };

  // Apply volume & mute across both decks
  useEffect(() => {
    savePlayerVolume(volume, muted);
    syncElementVolumes(volume, muted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume, muted]);

  // Apply Audio FX (Speed, Pitch Preservation, 5-Band EQ, Cosmic Reverb) to BOTH decks
  const applyFxToNodes = (fx: AudioFxSettings, globalLocked: boolean) => {
    const rate = globalLocked ? 1 : fx.playbackRate;
    const preserve = globalLocked ? true : fx.preservePitch;
    (['A', 'B'] as const).forEach((id) => {
      const audio = getDeckEl(id);
      if (!audio) return;
      audio.playbackRate = rate;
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
    });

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioFx, isGlobalStream]);

  // Sleep Timer countdown & smooth fade-out
  useEffect(() => {
    if (sleepTimerMode === 'off' || sleepTimerMode === 'end-of-song') {
      sleepEnvelopeRef.current = 1;
      setSleepRemainingSec(null);
      syncElementVolumes();
      return;
    }
    const mins = Number(sleepTimerMode.replace('m', '')) || 15;
    setSleepRemainingSec(mins * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      sleepEnvelopeRef.current = 1;
      syncElementVolumes();
      if (isPlayingRef.current) {
        onPlayPause();
      }
      return;
    }

    if (sleepRemainingSec <= 5) {
      sleepEnvelopeRef.current = Math.max(0.04, sleepRemainingSec / 5);
      syncElementVolumes();
    } else {
      sleepEnvelopeRef.current = 1;
    }

    const timer = window.setTimeout(() => {
      setSleepRemainingSec((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleepTimerMode, sleepRemainingSec, muted, volume, onPlayPause]);

  // Bind Dual-Deck Web Audio DSP + Equal-Power GainNodes + EQ + Reverb + Analyser
  const tryBindRunningAnalyser = () => {
    const deckA = deckARef.current;
    const deckB = deckBRef.current;
    if (!deckA || !deckB || sourceBoundRef.current) return;
    if (deckCorsFallbackRef.current.A || deckCorsFallbackRef.current.B) return;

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
          !deckARef.current ||
          !deckBRef.current
        ) {
          return;
        }
        try {
          const srcA = ctx.createMediaElementSource(deckARef.current);
          const srcB = ctx.createMediaElementSource(deckBRef.current);
          const gainA = ctx.createGain();
          const gainB = ctx.createGain();
          gainA.gain.value = deckEnvelopeRef.current.A;
          gainB.gain.value = deckEnvelopeRef.current.B;

          // Shared 5-Band EQ chain so BOTH crossfading decks sound cohesive!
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

          const dryGain = ctx.createGain();
          const wetGain = ctx.createGain();
          const convolver = ctx.createConvolver();
          convolver.buffer = createCosmicReverbImpulse(ctx, 2.6, 2.8);

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;

          srcA.connect(gainA);
          srcB.connect(gainB);
          gainA.connect(filters[0]);
          gainB.connect(filters[0]);

          const lastFilter = filters[filters.length - 1];
          lastFilter.connect(dryGain);
          lastFilter.connect(convolver);
          convolver.connect(wetGain);

          dryGain.connect(analyser);
          wetGain.connect(analyser);
          analyser.connect(ctx.destination);

          deckAGainRef.current = gainA;
          deckBGainRef.current = gainB;
          eqNodesRef.current = filters;
          dryGainRef.current = dryGain;
          wetGainRef.current = wetGain;
          analyserRef.current = analyser;
          sourceBoundRef.current = true;
          syncElementVolumes();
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
      cancelAnimationFrame(crossfadeRafRef.current);
      window.clearTimeout(crossfadeCleanupTimeoutRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDeckSourceUrl = (
    deckId: DeckId,
    el: HTMLAudioElement,
    resolvedUrl: string,
    trackId: string
  ) => {
    deckCorsFallbackRef.current[deckId] = false;
    if (
      resolvedUrl.startsWith('http://') ||
      resolvedUrl.startsWith('https://')
    ) {
      el.crossOrigin = 'anonymous';
    } else {
      el.removeAttribute('crossorigin');
    }
    el.src = resolvedUrl;
    el.load();
    deckTrackIdRef.current[deckId] = trackId;
  };

  const cancelActiveCrossfade = (keepDeck: DeckId) => {
    cancelAnimationFrame(crossfadeRafRef.current);
    window.clearTimeout(crossfadeCleanupTimeoutRef.current);
    const otherDeck: DeckId = keepDeck === 'A' ? 'B' : 'A';
    const otherEl = getDeckEl(otherDeck);
    if (otherEl && !otherEl.paused) {
      otherEl.pause();
    }
    deckEnvelopeRef.current[keepDeck] = 1;
    deckEnvelopeRef.current[otherDeck] = 0;

    const ctx = audioCtxRef.current;
    const keepGain = getDeckGain(keepDeck);
    const otherGain = getDeckGain(otherDeck);
    if (ctx && keepGain && otherGain) {
      const now = ctx.currentTime;
      keepGain.gain.cancelScheduledValues(now);
      otherGain.gain.cancelScheduledValues(now);
      keepGain.gain.setValueAtTime(1, now);
      otherGain.gain.setValueAtTime(0, now);
    }
    syncElementVolumes();
    setIsCrossfading(false);
  };

  // Prebuffer the upcoming track on the standby deck so crossfade starts at 0ms latency!
  useEffect(() => {
    if (isGlobalStream || crossfadeSec <= 0 || isCrossfading || !isPlaying) {
      return;
    }
    const nextCandidate = upNextQueue[0] || upcomingContextTracks[0];
    if (!nextCandidate || nextCandidate.id === currentTrack?.id) return;

    const standbyId = getStandbyDeckId();
    const standbyEl = getDeckEl(standbyId);
    if (!standbyEl || !standbyEl.paused) return;
    if (deckTrackIdRef.current[standbyId] === nextCandidate.id) return;

    let cancelled = false;
    resolveOfflineVaultPlaybackUrl(nextCandidate.audioUrl).then((resolved) => {
      if (cancelled) return;
      const curStandbyId = getStandbyDeckId();
      const curStandbyEl = getDeckEl(curStandbyId);
      if (!curStandbyEl || !curStandbyEl.paused) return;
      setDeckSourceUrl(curStandbyId, curStandbyEl, resolved, nextCandidate.id);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentTrack?.id,
    upNextQueue,
    upcomingContextTracks,
    crossfadeSec,
    isGlobalStream,
    isCrossfading,
    isPlaying,
  ]);

  // Sync Dual-Deck playback & Equal-Power Crossfade transitions
  useEffect(() => {
    if (!currentTrack) return;

    let effectCancelled = false;
    const trackChanged = activeTrackIdRef.current !== currentTrack.id;

    const runSync = async () => {
      const resolvedUrl = await resolveOfflineVaultPlaybackUrl(
        currentTrack.audioUrl
      );
      if (effectCancelled) return;

      if (trackChanged) {
        const prevDeckId = activeDeckRef.current;
        const prevDeckEl = getDeckEl(prevDeckId);
        const wasAutoEnd = autoEndCrossfadeArmedRef.current;
        autoEndCrossfadeArmedRef.current = false;
        crossfadeTriggeredForTrackIdRef.current = null;
        activeTrackIdRef.current = currentTrack.id;
        countedPlayForTrackIdRef.current = null;

        const prevRemaining =
          prevDeckEl && Number.isFinite(prevDeckEl.duration) && prevDeckEl.duration > 0
            ? Math.max(0, prevDeckEl.duration - prevDeckEl.currentTime)
            : crossfadeSec;

        const canCrossfadeNow =
          !isGlobalStream &&
          crossfadeSec > 0 &&
          isPlayingRef.current &&
          Boolean(
            prevDeckEl &&
              !prevDeckEl.paused &&
              prevDeckEl.currentTime > 0.25 &&
              prevRemaining > 0.35
          );

        if (canCrossfadeNow && prevDeckEl) {
          // TRUE PING-PONG DUAL-DECK EQUAL-POWER CROSSFADE!
          cancelAnimationFrame(crossfadeRafRef.current);
          window.clearTimeout(crossfadeCleanupTimeoutRef.current);

          const nextDeckId: DeckId = prevDeckId === 'A' ? 'B' : 'A';
          const nextDeckEl = getDeckEl(nextDeckId);

          if (nextDeckEl) {
            activeDeckRef.current = nextDeckId;
            const targetFadeSec = wasAutoEnd
              ? Math.min(crossfadeSec, Math.max(0.6, prevRemaining - 0.05))
              : Math.min(crossfadeSec, 1.6, Math.max(0.5, prevRemaining - 0.05));

            // Reuse preloaded standby buffer if already loaded for instant 0ms start!
            if (deckTrackIdRef.current[nextDeckId] !== currentTrack.id) {
              setDeckSourceUrl(nextDeckId, nextDeckEl, resolvedUrl, currentTrack.id);
            }
            const startSeek = pendingSeekSecRef.current ?? 0;
            pendingSeekSecRef.current = null;
            try {
              nextDeckEl.currentTime = startSeek;
            } catch {
              pendingSeekSecRef.current = startSeek;
            }
            setCurrentTime(startSeek);
            setDuration(
              Number.isFinite(nextDeckEl.duration) && nextDeckEl.duration > 0
                ? nextDeckEl.duration
                : currentTrack.duration || 0
            );

            // Hold incoming deck at 0 until its first audio frame plays so there is NEVER a silent gap!
            deckEnvelopeRef.current[prevDeckId] = 1;
            deckEnvelopeRef.current[nextDeckId] = 0.0001;
            const ctx = audioCtxRef.current;
            const outGainNode = getDeckGain(prevDeckId);
            const inGainNode = getDeckGain(nextDeckId);
            if (ctx && outGainNode && inGainNode) {
              const t0 = ctx.currentTime;
              outGainNode.gain.cancelScheduledValues(t0);
              inGainNode.gain.cancelScheduledValues(t0);
              outGainNode.gain.setValueAtTime(1, t0);
              inGainNode.gain.setValueAtTime(0.0001, t0);
            }
            syncElementVolumes();
            applyFxToNodes(audioFx, isGlobalStream);
            tryBindRunningAnalyser();

            let rampStarted = false;
            const beginEqualPowerRamp = () => {
              if (rampStarted || effectCancelled) return;
              if (activeDeckRef.current !== nextDeckId) return;
              rampStarted = true;
              setIsCrossfading(true);

              const liveCtx = audioCtxRef.current;
              const outG = getDeckGain(prevDeckId);
              const inG = getDeckGain(nextDeckId);
              if (
                sourceBoundRef.current &&
                liveCtx &&
                liveCtx.state === 'running' &&
                outG &&
                inG
              ) {
                const now = liveCtx.currentTime;
                outG.gain.cancelScheduledValues(now);
                inG.gain.cancelScheduledValues(now);
                try {
                  outG.gain.setValueCurveAtTime(
                    EQUAL_POWER_CURVES.fadeOut,
                    now,
                    targetFadeSec
                  );
                  inG.gain.setValueCurveAtTime(
                    EQUAL_POWER_CURVES.fadeIn,
                    now,
                    targetFadeSec
                  );
                } catch {
                  outG.gain.setValueAtTime(1, now);
                  outG.gain.linearRampToValueAtTime(0.0001, now + targetFadeSec);
                  inG.gain.setValueAtTime(0.0001, now);
                  inG.gain.linearRampToValueAtTime(1, now + targetFadeSec);
                }
              }

              const startPerf = performance.now();
              const durMs = targetFadeSec * 1000;
              const stepEnvelope = (nowPerf: number) => {
                if (activeDeckRef.current !== nextDeckId) return;
                const progress = Math.max(
                  0,
                  Math.min(1, (nowPerf - startPerf) / durMs)
                );
                const angle = progress * Math.PI * 0.5;
                deckEnvelopeRef.current[prevDeckId] = Math.cos(angle);
                deckEnvelopeRef.current[nextDeckId] = Math.sin(angle);
                syncElementVolumes();

                if (progress < 1) {
                  crossfadeRafRef.current = requestAnimationFrame(stepEnvelope);
                } else {
                  deckEnvelopeRef.current[prevDeckId] = 0;
                  deckEnvelopeRef.current[nextDeckId] = 1;
                  if (!prevDeckEl.paused) {
                    prevDeckEl.pause();
                  }
                  syncElementVolumes();
                  setIsCrossfading(false);
                }
              };
              crossfadeRafRef.current = requestAnimationFrame(stepEnvelope);
            };

            const onIncomingPlaying = () => {
              nextDeckEl.removeEventListener('playing', onIncomingPlaying);
              beginEqualPowerRamp();
            };
            nextDeckEl.addEventListener('playing', onIncomingPlaying, {
              once: true,
            });
            // Safety fallback if `playing` already fired
            crossfadeCleanupTimeoutRef.current = window.setTimeout(
              beginEqualPowerRamp,
              220
            );

            const p = nextDeckEl.play();
            if (p !== undefined) {
              p.then(() => {
                if (nextDeckEl.readyState >= 2) beginEqualPowerRamp();
              }).catch((err: unknown) => {
                cancelActiveCrossfade(nextDeckId);
                const errName = (err as { name?: string })?.name;
                if (errName === 'NotAllowedError' && isPlayingRef.current) {
                  onPlayPause();
                }
              });
            }
            return;
          }
        }

        // Standard direct load on active deck (when paused, Global Stream, or Crossfade = 0s)
        const curDeckId = activeDeckRef.current;
        cancelActiveCrossfade(curDeckId);
        const curEl = getDeckEl(curDeckId);
        if (!curEl) return;

        if (deckTrackIdRef.current[curDeckId] !== currentTrack.id) {
          setDeckSourceUrl(curDeckId, curEl, resolvedUrl, currentTrack.id);
        } else if (pendingSeekSecRef.current !== null) {
          try {
            curEl.currentTime = pendingSeekSecRef.current;
            pendingSeekSecRef.current = null;
          } catch {
            // handled onLoadedMetadata
          }
        } else {
          try {
            curEl.currentTime = 0;
          } catch {
            // ignore
          }
        }
        setCurrentTime(pendingSeekSecRef.current ?? 0);
        setDuration(currentTrack.duration || 0);
      }

      const activeEl = getActiveDeckEl();
      if (!activeEl) return;
      syncElementVolumes();
      applyFxToNodes(audioFx, isGlobalStream);

      if (isPlayingRef.current) {
        tryBindRunningAnalyser();
        if (audioCtxRef.current?.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
        const playPromise = activeEl.play();
        if (playPromise !== undefined) {
          playPromise.catch((err: unknown) => {
            const errName = (err as { name?: string })?.name;
            if (errName === 'NotAllowedError' && isPlayingRef.current) {
              onPlayPause();
            }
          });
        }
      } else {
        cancelActiveCrossfade(activeDeckRef.current);
        activeEl.pause();
      }
    };

    runSync();
    return () => {
      effectCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack, isPlaying, onPlayPause]);

  // Apply synchronized live stream or deep-link timestamp seeks to active deck
  useEffect(() => {
    if (!forcedSeek) return;
    const audio = getActiveDeckEl();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forcedSeek]);

  // Real-time purple/blue cosmic visualizer bars + Starfield Audio-Reactive Energy Bus!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentTrack) {
      liveAudioEnergyBus.bass = 0;
      liveAudioEnergyBus.mid = 0;
      liveAudioEnergyBus.overall = 0;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const freqData = new Uint8Array(64);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      let hasRealSpectrum = false;
      if (analyserRef.current && isPlaying) {
        analyserRef.current.getByteFrequencyData(freqData);
        for (let k = 0; k < 16; k++) {
          if (freqData[k] > 0) {
            hasRealSpectrum = true;
            break;
          }
        }
      } else {
        freqData.fill(0);
      }

      const now = performance.now() * 0.005;

      // Publish live Bass & Mid energy to StarfieldCanvas (zero React re-renders!)
      if (isPlaying) {
        if (hasRealSpectrum) {
          const bassAvg =
            (freqData[1] + freqData[2] + freqData[3] + freqData[4]) / (4 * 255);
          const midAvg =
            (freqData[6] + freqData[8] + freqData[10] + freqData[12]) / (4 * 255);
          liveAudioEnergyBus.bass = Math.min(1, bassAvg * 1.15);
          liveAudioEnergyBus.mid = Math.min(1, midAvg * 1.15);
          liveAudioEnergyBus.overall = (bassAvg + midAvg) * 0.5;
        } else {
          // Gentle procedural pulse fallback if external CORS prevents Web Audio tap
          const synthPulse = 0.22 + 0.18 * Math.abs(Math.sin(now * 1.15));
          liveAudioEnergyBus.bass = synthPulse;
          liveAudioEnergyBus.mid = synthPulse * 0.8;
          liveAudioEnergyBus.overall = synthPulse * 0.9;
        }
        liveAudioEnergyBus.updatedAtMs = performance.now();
      } else {
        liveAudioEnergyBus.bass = 0;
        liveAudioEnergyBus.mid = 0;
        liveAudioEnergyBus.overall = 0;
      }

      const barCount = 20;
      const gap = 3;
      const barW = (w - gap * (barCount - 1)) / barCount;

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

  // Personal "Cosmic Wrapped" listening time tracker (100% browser localStorage, 0 cloud bytes!)
  useEffect(() => {
    if (!isPlaying || !currentTrack) {
      lastWrappedPulseMsRef.current = 0;
      return;
    }
    lastWrappedPulseMsRef.current = Date.now();
    const tick = window.setInterval(() => {
      if (!isPlayingRef.current || !currentTrack) return;
      const now = Date.now();
      const deltaSec = Math.max(
        0,
        Math.min(10, (now - (lastWrappedPulseMsRef.current || now)) / 1000)
      );
      lastWrappedPulseMsRef.current = now;
      const isFirstCountForTrack =
        countedPlayForTrackIdRef.current !== currentTrack.id;
      if (isFirstCountForTrack) {
        countedPlayForTrackIdRef.current = currentTrack.id;
      }
      recordListeningPulse(currentTrack, deltaSec, isFirstCountForTrack);
      onWrappedUpdated?.();
    }, 5000);

    return () => window.clearInterval(tick);
  }, [isPlaying, currentTrack, onWrappedUpdated]);

  const handleManualSeek = (sec: number) => {
    if (isGlobalStream) return;
    cancelActiveCrossfade(activeDeckRef.current);
    setCurrentTime(sec);
    const activeEl = getActiveDeckEl();
    if (activeEl) {
      activeEl.currentTime = sec;
    }
  };

  const handleCopyTrackShare = async () => {
    if (!currentTrack) return;
    const url = buildDeepLinkUrl(
      streamMode === 'constellation-room' && activeRoomSlug
        ? { roomSlug: activeRoomSlug }
        : streamMode === 'global-synced'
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

  // Trigger seamless ping-pong dual-deck crossfade `crossfadeSec` before end of song
  const maybeTriggerCrossfade = (curSec: number, durSec: number) => {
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
    if (durSec <= crossfadeSec * 2 + 1.5) return;
    if (curSec < durSec - crossfadeSec) return;
    if (crossfadeTriggeredForTrackIdRef.current === currentTrack.id) return;

    crossfadeTriggeredForTrackIdRef.current = currentTrack.id;
    autoEndCrossfadeArmedRef.current = true;
    onTrackEnded();
  };

  const buildDeckHandlers = (deckId: DeckId) => ({
    onTimeUpdate: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (activeDeckRef.current !== deckId) return;
      const ct = e.currentTarget.currentTime;
      const dur = e.currentTarget.duration || duration || 0;
      setCurrentTime(ct);
      if (dur > 0) {
        maybeTriggerCrossfade(ct, dur);
      }
    },
    onCanPlay: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      syncElementVolumes();
      applyFxToNodes(audioFx, isGlobalStream);
      if (
        activeDeckRef.current === deckId &&
        isPlayingRef.current &&
        e.currentTarget.paused
      ) {
        e.currentTarget.play().catch(() => {});
      }
    },
    onError: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      const el = e.currentTarget;
      if (
        !deckCorsFallbackRef.current[deckId] &&
        el.hasAttribute('crossorigin') &&
        currentTrack?.audioUrl &&
        activeDeckRef.current === deckId
      ) {
        deckCorsFallbackRef.current[deckId] = true;
        el.removeAttribute('crossorigin');
        el.src = currentTrack.audioUrl;
        el.load();
        if (isPlayingRef.current) {
          el.play().catch(() => {});
        }
      }
    },
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      syncElementVolumes();
      applyFxToNodes(audioFx, isGlobalStream);
      if (activeDeckRef.current !== deckId) return;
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
    },
    onEnded: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (activeDeckRef.current !== deckId) {
        // Outgoing crossfade deck finished naturally — reset cleanly
        deckEnvelopeRef.current[deckId] = 0;
        syncElementVolumes();
        return;
      }
      if (sleepTimerMode === 'end-of-song') {
        setSleepTimerMode('off');
        if (isPlayingRef.current) {
          onPlayPause();
        }
        return;
      }
      if (!isGlobalStream && repeatMode === 'one') {
        e.currentTarget.currentTime = 0;
        e.currentTarget.play().catch(() => {});
      } else if (crossfadeTriggeredForTrackIdRef.current !== currentTrack?.id) {
        onTrackEnded();
      }
    },
  });

  const deckAHandlers = buildDeckHandlers('A');
  const deckBHandlers = buildDeckHandlers('B');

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
        isCrossfading={isCrossfading}
        isGlobalStream={isGlobalStream}
        harmonicTrialEnabled={harmonicTrialEnabled}
        harmonicSignatures={harmonicSignatures}
        onToggleHarmonicTrial={onToggleHarmonicTrial}
        onApplyHarmonicFlow={onApplyHarmonicFlow}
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
        <audio ref={deckARef} preload="auto" {...deckAHandlers} />
        <audio ref={deckBRef} preload="auto" {...deckBHandlers} />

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
                            setMobileControlsExpanded(false);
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
                            setMobileControlsExpanded(false);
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
                          onClick={() => {
                            setMobileControlsExpanded(false);
                            setObservatoryOpen(true);
                          }}
                          className="flex h-8 items-center justify-center gap-1 rounded-xl border border-purple-400/25 bg-[#17113b] text-[11px] font-semibold text-sky-200"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Visual</span>
                          {hasLyrics && (
                            <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
                          )}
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
                            (streamMode === 'constellation-room' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-200">
                                <Radio className="h-2.5 w-2.5" />
                                Constellation Room
                              </span>
                            ) : isGlobalStream ? (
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
                          {isCrossfading && (
                            <span className="animate-pulse rounded-full border border-emerald-400/45 bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-200">
                              Crossfading
                            </span>
                          )}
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
                      title="Full-Screen Observatory Visualizer, Sleep Timer & Optional Lyrics"
                    >
                      <Maximize2 className="h-3.5 w-3.5 text-sky-300" />
                      <span className="hidden xl:inline">Visual</span>
                      {hasLyrics && (
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
                      )}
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
