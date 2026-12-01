import React from 'react';
import {
  Compass,
  Disc3,
  ListMusic,
  ListPlus,
  LogOut,
  MessageSquare,
  Radio,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
  UserCheck,
  X,
} from 'lucide-react';
import { StorageMode, User } from '../types';
import { getUserConstellationColor } from '../utils/galaxyArt';
import { StreamMode } from './GalaxyStreamsView';

export type ActiveTab =
  | 'discover'
  | 'streams'
  | 'playlists'
  | 'community'
  | 'requests'
  | 'my-uploads';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenUpload: () => void;
  onOpenEditPermissions: () => void;
  openRequestsCount: number;
  isDevMode: boolean;
  onOpenDevModal: () => void;
  storageMode: StorageMode;
  streamMode: StreamMode;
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
  onOpenEditPermissions,
  openRequestsCount,
  isDevMode,
  onOpenDevModal,
  storageMode,
  streamMode,
}) => {
  const userColors = currentUser
    ? getUserConstellationColor(currentUser.username)
    : null;

  return (
    <header className="sticky top-0 z-30 border-b border-purple-400/15 bg-[#08061a]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand Emblem */}
        <button
          type="button"
          onClick={() => onTabChange('discover')}
          className="group flex min-w-0 items-center gap-2.5 text-left focus:outline-none sm:gap-3"
        >
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/30 via-indigo-500/30 to-sky-500/30 p-1.5 ring-1 ring-purple-300/30 transition group-hover:ring-sky-300/60 sm:h-10 sm:w-10">
            <svg viewBox="0 0 64 64" className="h-7 w-7 sm:h-8 sm:w-8">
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
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-galaxy-brand truncate bg-gradient-to-r from-purple-200 via-indigo-200 to-sky-200 bg-clip-text text-base font-bold tracking-wide text-transparent sm:text-xl">
                Astral Radiance
              </span>
              {storageMode === 'supabase' && (
                <span className="hidden rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200 sm:inline-block">
                  Cloud Synced
                </span>
              )}
            </div>
            <p className="hidden text-[11px] tracking-wider text-purple-300/70 sm:block">
              Whimsical Galaxy Music Sanctuary
            </p>
          </div>
        </button>

        {/* Navigation Tabs */}
        <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-purple-400/15 bg-[#120d30]/75 p-1 xl:order-2 xl:w-auto">
          <button
            type="button"
            onClick={() => onTabChange('discover')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'discover'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <Compass className="h-4 w-4 shrink-0 text-sky-300" />
            <span>Feed</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('streams')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'streams'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <Radio className="h-4 w-4 shrink-0 text-sky-300" />
            <span>Streams</span>
            {streamMode !== 'none' && (
              <span className="h-2 w-2 rounded-full bg-sky-300" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('playlists')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'playlists'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <ListMusic className="h-4 w-4 shrink-0 text-purple-300" />
            <span>Playlists</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('community')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'community'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0 text-indigo-300" />
            <span>Community</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('requests')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'requests'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <ListPlus className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Music Needed</span>
            {openRequestsCount > 0 && (
              <span className="rounded-full bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                {openRequestsCount}
              </span>
            )}
          </button>

          {currentUser && (
            <button
              type="button"
              onClick={() => onTabChange('my-uploads')}
              className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'my-uploads'
                  ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                  : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
              }`}
            >
              <Disc3 className="h-4 w-4 shrink-0 text-pink-300" />
              <span>My Uploads</span>
            </button>
          )}
        </nav>

        {/* Search + Actions */}
        <div className="order-2 flex items-center gap-1.5 sm:gap-2 xl:order-3">
          <div className="relative hidden 2xl:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search songs, @uploaders..."
              aria-label="Search music tracks"
              className="w-48 rounded-xl border border-purple-400/20 bg-[#120d31]/80 py-1.5 pl-8 pr-7 text-xs text-purple-50 placeholder-purple-300/45 focus:border-sky-400/60 focus:outline-none"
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
            aria-label="Upload Music"
            className="galaxy-btn-primary flex min-h-9 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white sm:px-3.5 sm:text-sm"
          >
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">Upload</span>
          </button>

          {currentUser && (
            <button
              type="button"
              onClick={onOpenEditPermissions}
              title="Configure who can edit your music uploads"
              aria-label="Configure edit permissions"
              className="flex min-h-9 items-center gap-1 rounded-xl border border-purple-400/25 bg-[#130e33]/80 px-2.5 py-2 text-xs font-medium text-purple-200 transition hover:border-sky-400/50 hover:text-white"
            >
              <UserCheck className="h-4 w-4 text-sky-300" />
              <span className="hidden lg:inline">Permissions</span>
            </button>
          )}

          {/* Developer Mode Button */}
          <button
            type="button"
            onClick={onOpenDevModal}
            aria-label={isDevMode ? 'Developer Mode Active' : 'Developer Mode'}
            title={
              isDevMode
                ? 'Developer Mode Active — Click to open Moderation & Cloud Console'
                : 'Unlock Developer Mode'
            }
            className={`flex min-h-9 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
              isDevMode
                ? 'border-sky-400/60 bg-gradient-to-r from-sky-500/25 to-purple-500/30 text-sky-200 shadow-sm shadow-sky-500/20'
                : 'border-purple-400/20 bg-[#130e33]/75 text-purple-300/80 hover:border-purple-300/40 hover:text-white'
            }`}
          >
            {isDevMode ? (
              <>
                <ShieldCheck className="h-4 w-4 text-sky-300" />
                <span className="hidden md:inline">Dev Active</span>
              </>
            ) : (
              <>
                <Shield className="h-4 w-4 text-purple-300/80" />
                <span className="hidden md:inline">Dev</span>
              </>
            )}
          </button>

          {/* Auth Controls */}
          {currentUser ? (
            <div className="flex min-h-9 items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#150f38]/85 py-1 pl-2 pr-1.5">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-inner"
                style={{
                  background: `linear-gradient(135deg, ${userColors?.from}, ${userColors?.to})`,
                }}
              >
                {currentUser.username.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden max-w-[96px] truncate text-xs font-medium text-purple-100 sm:inline md:max-w-[125px]">
                @{currentUser.username}
              </span>
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1 text-purple-300/70 transition hover:bg-purple-500/20 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex min-h-9 items-center gap-1.5 rounded-xl border border-purple-300/30 bg-purple-500/15 px-2.5 py-2 text-xs font-semibold text-purple-100 transition hover:border-sky-300/50 hover:bg-purple-500/25 sm:px-3 sm:text-sm"
            >
              <UserIcon className="h-4 w-4 text-purple-200" />
              <span>Join</span>
            </button>
          )}
        </div>
      </div>

      {/* Developer Mode Banner Strip */}
      {isDevMode && (
        <div className="border-t border-sky-400/25 bg-gradient-to-r from-sky-950/80 via-indigo-950/85 to-purple-950/80 px-3 py-1.5 text-center text-[11px] text-sky-200 sm:text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            Developer Mode Unlocked — Free editing & moderation enabled across tracks, playlists, posts & requests.
          </span>
        </div>
      )}
    </header>
  );
};
