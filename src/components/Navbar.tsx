import React from 'react';
import {
  Compass,
  Disc3,
  ListMusic,
  LogOut,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { StorageMode, User } from '../types';
import { getUserConstellationColor } from '../utils/galaxyArt';

export type ActiveTab = 'discover' | 'playlists' | 'my-uploads';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenUpload: () => void;
  isDevMode: boolean;
  onOpenDevModal: () => void;
  storageMode: StorageMode;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  currentUser,
  onOpenAuth,
  onLogout,
  onOpenUpload,
  isDevMode,
  onOpenDevModal,
  storageMode,
}) => {
  const userColors = currentUser
    ? getUserConstellationColor(currentUser.username)
    : null;

  return (
    <header className="sticky top-0 z-30 border-b border-purple-400/15 bg-[#08061a]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Emblem */}
        <button
          type="button"
          onClick={() => onTabChange('discover')}
          className="group flex items-center gap-3 text-left focus:outline-none"
        >
          <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/30 via-indigo-500/30 to-sky-500/30 p-1.5 ring-1 ring-purple-300/30 transition group-hover:ring-sky-300/60">
            <svg viewBox="0 0 64 64" className="h-8 w-8">
              <defs>
                <radialGradient id="navPlanet" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#f5d0fe" />
                  <stop offset="45%" stopColor="#a855f7" />
                  <stop offset="100%" stopColor="#312e81" />
                </radialGradient>
              </defs>
              <circle cx="32" cy="34" r="17" fill="url(#navPlanet)" />
              <ellipse
                cx="32"
                cy="34"
                rx="26"
                ry="8"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="3"
                transform="rotate(-22 32 34)"
              />
              <path
                d="M49 9l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"
                fill="#fde68a"
              />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-galaxy-brand bg-gradient-to-r from-purple-200 via-indigo-200 to-sky-200 bg-clip-text text-lg font-bold tracking-wide text-transparent sm:text-xl">
                Astral Radiance
              </span>
              {storageMode === 'supabase' && (
                <span className="hidden rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200 sm:inline-block">
                  Cloud Synced
                </span>
              )}
            </div>
            <p className="text-[11px] tracking-wider text-purple-300/70">
              Whimsical Galaxy Music Sanctuary
            </p>
          </div>
        </button>

        {/* Navigation Tabs */}
        <nav className="order-3 flex w-full items-center justify-center gap-1 rounded-2xl border border-purple-400/15 bg-[#120d30]/75 p-1 md:order-2 md:w-auto">
          <button
            type="button"
            onClick={() => onTabChange('discover')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition sm:text-sm md:flex-initial ${
              activeTab === 'discover'
                ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <Compass className="h-4 w-4 text-sky-300" />
            <span>Galaxy Feed</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('playlists')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition sm:text-sm md:flex-initial ${
              activeTab === 'playlists'
                ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <ListMusic className="h-4 w-4 text-purple-300" />
            <span>Playlists</span>
          </button>

          {currentUser && (
            <button
              type="button"
              onClick={() => onTabChange('my-uploads')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition sm:text-sm md:flex-initial ${
                activeTab === 'my-uploads'
                  ? 'bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm shadow-purple-900/50'
                  : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
              }`}
            >
              <Disc3 className="h-4 w-4 text-pink-300" />
              <span>My Uploads</span>
            </button>
          )}
        </nav>

        {/* Search + Actions */}
        <div className="order-2 flex items-center gap-2 sm:gap-2.5 md:order-3">
          <div className="relative hidden lg:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search tracks, @uploaders..."
              aria-label="Search music tracks"
              className="w-52 rounded-xl border border-purple-400/20 bg-[#120d31]/80 py-1.5 pl-8 pr-7 text-xs text-purple-50 placeholder-purple-300/45 focus:border-sky-400/60 focus:outline-none xl:w-64"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-purple-300/60 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="galaxy-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white sm:text-sm"
          >
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">Upload Music</span>
          </button>

          {/* Developer Mode Button */}
          <button
            type="button"
            onClick={onOpenDevModal}
            title={
              isDevMode
                ? 'Developer Mode Active — Click to open Moderation & Cloud Console'
                : 'Unlock Developer Mode'
            }
            className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
              isDevMode
                ? 'border-sky-400/60 bg-gradient-to-r from-sky-500/25 to-purple-500/30 text-sky-200 shadow-sm shadow-sky-500/20'
                : 'border-purple-400/20 bg-[#130e33]/75 text-purple-300/80 hover:border-purple-300/40 hover:text-white'
            }`}
          >
            {isDevMode ? (
              <>
                <ShieldCheck className="h-4 w-4 text-sky-300" />
                <span className="hidden sm:inline">Dev Active</span>
              </>
            ) : (
              <>
                <Shield className="h-4 w-4 text-purple-300/80" />
                <span className="hidden xl:inline">Dev Mode</span>
              </>
            )}
          </button>

          {/* Auth Controls */}
          {currentUser ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#150f38]/85 py-1 pl-2 pr-1.5">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-inner"
                style={{
                  background: `linear-gradient(135deg, ${userColors?.from}, ${userColors?.to})`,
                }}
              >
                {currentUser.username.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[96px] truncate text-xs font-medium text-purple-100 sm:max-w-[130px]">
                @{currentUser.username}
              </span>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                className="rounded-lg p-1 text-purple-300/70 transition hover:bg-purple-500/20 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-purple-500/15 px-3 py-2 text-xs font-semibold text-purple-100 transition hover:border-sky-300/50 hover:bg-purple-500/25 sm:text-sm"
            >
              <UserIcon className="h-4 w-4 text-purple-200" />
              <span>Sign In / Join</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Search Bar */}
      <div className="border-t border-purple-400/10 px-4 py-2 lg:hidden">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tracks, artists, genres, or @uploaders..."
            aria-label="Search music tracks mobile"
            className="w-full rounded-xl border border-purple-400/20 bg-[#120d31]/80 py-1.5 pl-8 pr-8 text-xs text-purple-50 placeholder-purple-300/45 focus:border-sky-400/60 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-300/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Developer Mode Banner Strip */}
      {isDevMode && (
        <div className="border-t border-sky-400/25 bg-gradient-to-r from-sky-950/80 via-indigo-950/85 to-purple-950/80 px-4 py-1.5 text-center text-xs text-sky-200">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            Developer Moderation Mode Unlocked — You can delete any music track or playlist on the page.
          </span>
        </div>
      )}
    </header>
  );
};
