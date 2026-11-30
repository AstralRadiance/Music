import React from 'react';
import { ListPlus, Play, Sparkles, Upload, UserPlus } from 'lucide-react';
import { User } from '../types';

interface HeroBannerProps {
  currentUser: User | null;
  trackCount: number;
  playlistCount: number;
  totalLikes: number;
  onOpenUpload: () => void;
  onOpenAuth: () => void;
  onPlayAll: () => void;
  onOpenPlaylists: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  currentUser,
  trackCount,
  playlistCount,
  totalLikes,
  onOpenUpload,
  onOpenAuth,
  onPlayAll,
  onOpenPlaylists,
}) => {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#1b1046]/85 via-[#13123a]/85 to-[#0c1d47]/85 p-6 shadow-2xl sm:p-8">
      {/* Decorative glowing orbs */}
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-purple-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />

      <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-300/25 bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-200">
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            <span>Open Cosmic Music Community · Choose Any Username & Password</span>
          </div>

          <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Share Your Sound Across the{' '}
            <span className="bg-gradient-to-r from-purple-300 via-fuchsia-200 to-sky-300 bg-clip-text text-transparent">
              Violet & Sapphire Cosmos
            </span>
          </h1>

          <p className="text-sm leading-relaxed text-purple-200/80 sm:text-base">
            Upload your favorite audio tracks, explore what fellow stargazers are spinning,
            rate songs with likes & dislikes, and weave constellations of custom playlists.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {trackCount > 0 && (
              <button
                type="button"
                onClick={onPlayAll}
                className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold text-white"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play Galaxy Stream</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 rounded-2xl border border-purple-300/30 bg-purple-500/15 px-4 py-2.5 text-sm font-semibold text-purple-100 transition hover:border-sky-300/50 hover:bg-purple-500/25"
            >
              <Upload className="h-4 w-4 text-sky-300" />
              <span>Upload Track</span>
            </button>

            <button
              type="button"
              onClick={onOpenPlaylists}
              className="inline-flex items-center gap-2 rounded-2xl border border-indigo-300/25 bg-indigo-500/10 px-4 py-2.5 text-sm font-medium text-indigo-100 transition hover:border-indigo-300/45 hover:bg-indigo-500/20"
            >
              <ListPlus className="h-4 w-4 text-purple-300" />
              <span>Playlists ({playlistCount})</span>
            </button>

            {!currentUser && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 rounded-2xl border border-sky-300/25 bg-sky-500/10 px-4 py-2.5 text-sm font-medium text-sky-100 transition hover:border-sky-300/50 hover:bg-sky-500/20"
              >
                <UserPlus className="h-4 w-4 text-sky-300" />
                <span>Create Free Account</span>
              </button>
            )}
          </div>
        </div>

        {/* Whimsical Floating Planet Illustration + Live Stats */}
        <div className="flex w-full items-center justify-between gap-5 rounded-2xl border border-purple-300/15 bg-[#0b0822]/65 p-4 backdrop-blur-md sm:w-auto sm:justify-start">
          <div className="animate-float-slow hidden sm:block">
            <svg viewBox="0 0 110 110" className="h-24 w-24">
              <defs>
                <radialGradient id="heroOrb" cx="32%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#fae8ff" />
                  <stop offset="40%" stopColor="#a855f7" />
                  <stop offset="78%" stopColor="#4338ca" />
                  <stop offset="100%" stopColor="#172554" />
                </radialGradient>
              </defs>
              <circle cx="55" cy="56" r="29" fill="url(#heroOrb)" />
              <g transform="rotate(-20 55 56)">
                <ellipse
                  cx="55"
                  cy="56"
                  rx="48"
                  ry="14"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="3.2"
                  opacity="0.88"
                />
                <ellipse
                  cx="55"
                  cy="58"
                  rx="41"
                  ry="10"
                  fill="none"
                  stroke="#e879f9"
                  strokeWidth="1.4"
                  opacity="0.7"
                />
              </g>
              <path d="M84 16l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#fde68a" />
              <path d="M22 24l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#7dd3fc" />
              <circle cx="24" cy="84" r="3" fill="#c084fc" />
            </svg>
          </div>

          <div className="grid flex-1 grid-cols-3 gap-3 text-center sm:flex-initial sm:gap-4">
            <div className="rounded-xl border border-purple-400/15 bg-purple-500/10 px-3 py-2">
              <div className="font-heading text-xl font-bold text-white">{trackCount}</div>
              <div className="text-[11px] text-purple-200/70">Tracks</div>
            </div>
            <div className="rounded-xl border border-indigo-400/15 bg-indigo-500/10 px-3 py-2">
              <div className="font-heading text-xl font-bold text-sky-200">
                {playlistCount}
              </div>
              <div className="text-[11px] text-purple-200/70">Playlists</div>
            </div>
            <div className="rounded-xl border border-sky-400/15 bg-sky-500/10 px-3 py-2">
              <div className="font-heading text-xl font-bold text-purple-200">
                {totalLikes}
              </div>
              <div className="text-[11px] text-purple-200/70">Starlight Likes</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
