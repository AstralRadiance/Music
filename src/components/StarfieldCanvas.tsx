import React, { useEffect, useRef } from 'react';
import { liveAudioEnergyBus } from '../utils/sanctuaryTheme';

interface Star {
  x: number;
  y: number;
  size: number;
  twinkleSpeed: number;
  phase: number;
  colorIdx: number;
  sparkle: boolean;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export const StarfieldCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const createStars = (): Star[] => {
      const count = Math.min(
        150,
        Math.max(70, Math.floor((width * height) / 13000))
      );
      return Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size:
          idx % 9 === 0
            ? 2.4 + Math.random() * 1.6
            : 0.8 + Math.random() * 1.5,
        twinkleSpeed: 0.008 + Math.random() * 0.022,
        phase: Math.random() * Math.PI * 2,
        colorIdx: idx % 6,
        sparkle: idx % 9 === 0,
      }));
    };

    let stars = createStars();
    let shootingStar: ShootingStar | null = null;
    let rafId = 0;
    let tick = 0;
    let smoothedBass = 0;
    let smoothedMid = 0;

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      stars = createStars();
    };
    window.addEventListener('resize', onResize);

    const drawSparkleStar = (
      x: number,
      y: number,
      radius: number,
      color: string,
      alpha: number
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      const inner = radius * 0.32;
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? radius * 2.1 : inner;
        const angle = (i * Math.PI) / 4;
        const px = x + Math.cos(angle) * r;
        const py = y + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      tick += 1;
      ctx.clearRect(0, 0, width, height);

      const palette = liveAudioEnergyBus.activePalette;
      const isFreshEnergy =
        !prefersReducedMotion &&
        liveAudioEnergyBus.reactiveEnabled &&
        performance.now() - liveAudioEnergyBus.updatedAtMs < 250;
      const targetBass = isFreshEnergy ? liveAudioEnergyBus.bass : 0;
      const targetMid = isFreshEnergy ? liveAudioEnergyBus.mid : 0;

      // Smooth attack / gentle release so audio pulses feel musical, never strobing
      smoothedBass +=
        (targetBass - smoothedBass) * (targetBass > smoothedBass ? 0.24 : 0.08);
      smoothedMid +=
        (targetMid - smoothedMid) * (targetMid > smoothedMid ? 0.2 : 0.08);

      const driftX = prefersReducedMotion ? 0 : Math.sin(tick * 0.002) * 35;
      const driftY = prefersReducedMotion ? 0 : Math.cos(tick * 0.0016) * 25;
      const bassRadiusScale = 1 + smoothedBass * 0.22;

      const neb1 = ctx.createRadialGradient(
        width * 0.18 + driftX,
        height * 0.22 + driftY,
        20,
        width * 0.18 + driftX,
        height * 0.22 + driftY,
        Math.max(width, height) * 0.48 * bassRadiusScale
      );
      neb1.addColorStop(0, palette.nebula1Core);
      neb1.addColorStop(0.5, palette.nebula1Mid);
      neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, width, height);

      const neb2 = ctx.createRadialGradient(
        width * 0.82 - driftX,
        height * 0.68 - driftY,
        20,
        width * 0.82 - driftX,
        height * 0.68 - driftY,
        Math.max(width, height) * 0.46 * (1 + smoothedMid * 0.18)
      );
      neb2.addColorStop(0, palette.nebula2Core);
      neb2.addColorStop(0.5, palette.nebula2Mid);
      neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, width, height);

      const neb3 = ctx.createRadialGradient(
        width * 0.52,
        height * 0.1,
        10,
        width * 0.52,
        height * 0.1,
        Math.max(width, height) * 0.35 * bassRadiusScale
      );
      neb3.addColorStop(0, palette.nebula3Core);
      neb3.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb3;
      ctx.fillRect(0, 0, width, height);

      // Subtle audio-reactive cosmic bass halo from bottom center player
      if (smoothedBass > 0.04) {
        const pulseAlpha = Math.min(0.28, smoothedBass * 0.3);
        const halo = ctx.createRadialGradient(
          width * 0.5,
          height * 0.96,
          10,
          width * 0.5,
          height * 0.96,
          Math.max(width, height) * (0.25 + smoothedBass * 0.28)
        );
        halo.addColorStop(0, `rgba(${palette.pulseColorRgb}, ${pulseAlpha})`);
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);
      }

      // Stars
      const starPalette = palette.starColors;
      for (const s of stars) {
        if (!prefersReducedMotion) {
          s.phase += s.twinkleSpeed * (1 + smoothedMid * 1.4);
        }
        const baseAlpha = 0.35 + 0.62 * (0.5 + 0.5 * Math.sin(s.phase));
        const alpha = Math.min(1, baseAlpha + smoothedBass * 0.18);
        const radius = s.size * (1 + (s.sparkle ? smoothedBass * 0.28 : smoothedBass * 0.12));
        const starColor = starPalette[s.colorIdx % starPalette.length] || '#f5f3ff';

        if (s.sparkle) {
          drawSparkleStar(s.x, s.y, radius, starColor, alpha);
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = starColor;
          ctx.beginPath();
          ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Occasional whimsical shooting star (slightly higher chance during energetic drops)
      if (!prefersReducedMotion) {
        const shootProb = 0.0045 + smoothedBass * 0.006;
        if (!shootingStar && Math.random() < shootProb) {
          shootingStar = {
            x: Math.random() * width * 0.75,
            y: Math.random() * height * 0.38,
            vx: 6.5 + Math.random() * 3.5,
            vy: 2.6 + Math.random() * 2.2,
            life: 0,
            maxLife: 48,
          };
        }
        if (shootingStar) {
          shootingStar.x += shootingStar.vx;
          shootingStar.y += shootingStar.vy;
          shootingStar.life += 1;
          const progress = shootingStar.life / shootingStar.maxLife;
          const opacity = Math.sin(progress * Math.PI);

          const grad = ctx.createLinearGradient(
            shootingStar.x,
            shootingStar.y,
            shootingStar.x - shootingStar.vx * 11,
            shootingStar.y - shootingStar.vy * 11
          );
          grad.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
          grad.addColorStop(
            0.4,
            `rgba(${palette.pulseColorRgb}, ${opacity * 0.72})`
          );
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

          ctx.strokeStyle = grad;
          ctx.lineWidth = 2.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(shootingStar.x, shootingStar.y);
          ctx.lineTo(
            shootingStar.x - shootingStar.vx * 11,
            shootingStar.y - shootingStar.vy * 11
          );
          ctx.stroke();

          if (shootingStar.life >= shootingStar.maxLife) {
            shootingStar = null;
          }
        }

        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};
