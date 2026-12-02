import React from 'react';
import {
  Compass,
  Radio,
  Sliders,
  Sparkles,
  Upload,
  UserPlus,
} from 'lucide-react';
import { User } from '../types';

interface HeroBannerProps {
  currentUser: User | null;
  trackCount: number;
  playlistCount: number;
  totalLikes: number;
  onExploreFeed: () => void;
  onOpenUpload: () => void;
  onOpenAuth: () => void;
  onTuneInGlobalStream: () => void;
  onOpenPersonalStream: () => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  currentUser,
  trackCount,
  playlistCount,
  totalLikes,
  onExploreFeed,
  onOpenUpload,
  onOpenAuth,
  onTuneInGlobalStream,
  onOpenPersonalStream,
}) => {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-[#1b1046]/85 via-[#13123a]/85 to-[#0c1d47]/85 p-5 shadow-2xl sm:p-8">
      {/* Decorative glowing orbs */}
      <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-purple-500/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-sky-500/15 blur-3xl" />

      <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-300/25 bg-purple-500/15 px-3 py-1 text-[11px] font-medium text-purple-200 sm:text-xs">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <span>Open Cosmic Music Sanctuary · Synced Live & Custom Galaxy Streams</span>
          </div>

          <h1 className="font-heading text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Share & Stream Music Across the{' '}
            <span className="bg-gradient-to-r from-purple-300 via-fuchsia-200 to-sky-300 bg-clip-text text-transparent">
              Violet & Sapphire Cosmos
            </span>
          </h1>

          <p className="text-xs leading-relaxed text-purple-200/80 sm:text-base">
            Upload individual tracks or whole music folders, tune in together on the global synchronized Galaxy Stream, or customize your own personal randomized stream.
          </p>

          <div className="grid w-full grid-cols-2 gap-2 pt-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={onExploreFeed}
              className="galaxy-btn-primary col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold text-white sm:col-span-1 sm:px-5 sm:text-sm"
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span>Explore Music Feed</span>
            </button>

            {trackCount > 0 && (
              <button
                type="button"
                onClick={onTuneInGlobalStream}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-sky-400/50 bg-sky-500/20 px-3 py-2.5 text-xs font-semibold text-sky-100 transition hover:border-sky-300 hover:bg-sky-500/30 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <Radio className="h-4 w-4 shrink-0 text-sky-300" />
                <span className="truncate">Live Stream</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenPersonalStream}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-sky-300/35 bg-sky-500/15 px-3 py-2.5 text-xs font-semibold text-sky-100 transition hover:border-sky-300/60 hover:bg-sky-500/25 sm:gap-2 sm:px-4 sm:text-sm"
            >
              <Sliders className="h-4 w-4 shrink-0 text-sky-300" />
              <span className="truncate">Personal Mix</span>
            </button>

            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-purple-300/30 bg-purple-500/15 px-3 py-2.5 text-xs font-semibold text-purple-100 transition hover:border-sky-300/50 hover:bg-purple-500/25 sm:gap-2 sm:px-4 sm:text-sm"
            >
              <Upload className="h-4 w-4 shrink-0 text-purple-200" />
              <span className="truncate">Upload Music</span>
            </button>

            {!currentUser && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-indigo-300/25 bg-indigo-500/10 px-3 py-2.5 text-xs font-medium text-indigo-100 transition hover:border-indigo-300/50 hover:bg-indigo-500/20 sm:gap-2 sm:px-4 sm:text-sm"
              >
                <UserPlus className="h-4 w-4 shrink-0 text-sky-300" />
                <span className="truncate">Create Account</span>
              </button>
            )}
          </div>
        </div>

        {/* Whimsical Floating Planet Illustration + Live Stats */}
        <div className="flex w-full items-center justify-between gap-4 rounded-2xl border border-purple-300/15 bg-[#0b0822]/65 p-3.5 backdrop-blur-md sm:w-auto sm:justify-start sm:p-4">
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

          <div className="grid flex-1 grid-cols-3 gap-2 text-center sm:flex-initial sm:gap-4">
            <div className="rounded-xl border border-purple-400/15 bg-purple-500/10 px-2.5 py-2 sm:px-3">
              <div className="font-heading text-lg font-bold text-white sm:text-xl">
                {trackCount}
              </div>
              <div className="text-[10px] text-purple-200/70 sm:text-[11px]">Tracks</div>
            </div>
            <div className="rounded-xl border border-indigo-400/15 bg-indigo-500/10 px-2.5 py-2 sm:px-3">
              <div className="font-heading text-lg font-bold text-sky-200 sm:text-xl">
                {playlistCount}
              </div>
              <div className="text-[10px] text-purple-200/70 sm:text-[11px]">
                Playlists
              </div>
            </div>
            <div className="rounded-xl border border-sky-400/15 bg-sky-500/10 px-2.5 py-2 sm:px-3">
              <div className="font-heading text-lg font-bold text-purple-200 sm:text-xl">
                {totalLikes}
              </div>
              <div className="text-[10px] text-purple-200/70 sm:text-[11px]">Likes</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
