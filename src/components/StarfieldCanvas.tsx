import React, { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  size: number;
  twinkleSpeed: number;
  phase: number;
  color: string;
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

const STAR_COLORS = ['#f5f3ff', '#e9d5ff', '#bae6fd', '#c4b5fd', '#7dd3fc', '#f0abfc'];

export const StarfieldCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const createStars = (): Star[] => {
      const count = Math.min(150, Math.max(70, Math.floor((width * height) / 13000)));
      return Array.from({ length: count }, (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: idx % 9 === 0 ? 2.4 + Math.random() * 1.6 : 0.8 + Math.random() * 1.5,
        twinkleSpeed: 0.008 + Math.random() * 0.022,
        phase: Math.random() * Math.PI * 2,
        color: STAR_COLORS[idx % STAR_COLORS.length],
        sparkle: idx % 9 === 0,
      }));
    };

    let stars = createStars();
    let shootingStar: ShootingStar | null = null;
    let rafId = 0;
    let tick = 0;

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

      // Whimsical purple & blue drifting nebula glows
      const driftX = prefersReducedMotion ? 0 : Math.sin(tick * 0.002) * 35;
      const driftY = prefersReducedMotion ? 0 : Math.cos(tick * 0.0016) * 25;

      const neb1 = ctx.createRadialGradient(
        width * 0.18 + driftX,
        height * 0.22 + driftY,
        20,
        width * 0.18 + driftX,
        height * 0.22 + driftY,
        Math.max(width, height) * 0.48
      );
      neb1.addColorStop(0, 'rgba(124, 58, 237, 0.22)');
      neb1.addColorStop(0.5, 'rgba(79, 70, 229, 0.10)');
      neb1.addColorStop(1, 'rgba(7, 5, 20, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, width, height);

      const neb2 = ctx.createRadialGradient(
        width * 0.82 - driftX,
        height * 0.68 - driftY,
        20,
        width * 0.82 - driftX,
        height * 0.68 - driftY,
        Math.max(width, height) * 0.46
      );
      neb2.addColorStop(0, 'rgba(14, 165, 233, 0.17)');
      neb2.addColorStop(0.5, 'rgba(147, 51, 234, 0.09)');
      neb2.addColorStop(1, 'rgba(7, 5, 20, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, width, height);

      const neb3 = ctx.createRadialGradient(
        width * 0.52,
        height * 0.1,
        10,
        width * 0.52,
        height * 0.1,
        Math.max(width, height) * 0.35
      );
      neb3.addColorStop(0, 'rgba(192, 132, 252, 0.13)');
      neb3.addColorStop(1, 'rgba(7, 5, 20, 0)');
      ctx.fillStyle = neb3;
      ctx.fillRect(0, 0, width, height);

      // Stars
      for (const s of stars) {
        if (!prefersReducedMotion) {
          s.phase += s.twinkleSpeed;
        }
        const alpha = 0.35 + 0.62 * (0.5 + 0.5 * Math.sin(s.phase));
        if (s.sparkle) {
          drawSparkleStar(s.x, s.y, s.size, s.color, alpha);
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Occasional whimsical shooting star
      if (!prefersReducedMotion) {
        if (!shootingStar && Math.random() < 0.0045) {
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
          grad.addColorStop(0, `rgba(245, 243, 255, ${opacity})`);
          grad.addColorStop(0.4, `rgba(192, 132, 252, ${opacity * 0.7})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');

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
