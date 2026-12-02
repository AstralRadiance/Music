import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Compass,
  Disc3,
  FileText,
  Home,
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
  | 'home'
  | 'discover'
  | 'streams'
  | 'playlists'
  | 'community'
  | 'requests'
  | 'patch-notes'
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
  const [menuExpanded, setMenuExpanded] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('touch');

  const userColors = currentUser
    ? getUserConstellationColor(currentUser.username)
    : null;

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback(() => {
    clearCloseTimer();
    setMenuExpanded(true);
  }, [clearCloseTimer]);

  const scheduleCloseMenu = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setMenuExpanded(false);
    }, 160);
  }, [clearCloseTimer]);

  // Close expanded box when tapping/clicking outside or pressing Escape
  useEffect(() => {
    if (!menuExpanded) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuExpanded(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuExpanded]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  const runMenuChoice = (action: () => void) => {
    setMenuExpanded(false);
    action();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-purple-400/15 bg-[#08061a]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand Emblem -> Navigates to Main Page */}
        <button
          type="button"
          onClick={() => onTabChange('home')}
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
            onClick={() => onTabChange('home')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'home'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <Home className="h-4 w-4 shrink-0 text-purple-200" />
            <span>Main</span>
          </button>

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

          <button
            type="button"
            onClick={() => onTabChange('patch-notes')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
              activeTab === 'patch-notes'
                ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
            }`}
          >
            <FileText className="h-4 w-4 shrink-0 text-fuchsia-300" />
            <span>Patch Notes</span>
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

        {/* Top-Right Expandable Action Box (Expands on Cursor Hover OR Single Tap on Mobile) */}
        <div
          ref={menuContainerRef}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') {
              openMenu();
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') {
              scheduleCloseMenu();
            }
          }}
          className="relative order-2 xl:order-3"
        >
          {/* Compact Top-Right Box Trigger */}
          <button
            type="button"
            aria-expanded={menuExpanded}
            aria-haspopup="true"
            aria-label="Open Actions & Account Menu"
            onPointerDown={(e) => {
              lastPointerTypeRef.current = e.pointerType || 'touch';
            }}
            onClick={() => {
              if (lastPointerTypeRef.current === 'mouse') {
                openMenu();
              } else {
                setMenuExpanded((prev) => !prev);
              }
            }}
            className={`flex min-h-10 items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 sm:text-sm ${
              menuExpanded
                ? 'border-sky-400/70 bg-gradient-to-r from-purple-900/90 via-indigo-900/90 to-sky-900/85 text-white shadow-lg shadow-purple-950/70'
                : 'border-purple-400/30 bg-[#140e36]/90 text-purple-100 shadow-md hover:border-sky-400/55 hover:text-white'
            }`}
          >
            {currentUser ? (
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-inner"
                style={{
                  background: `linear-gradient(135deg, ${userColors?.from}, ${userColors?.to})`,
                }}
              >
                {currentUser.username.slice(0, 1).toUpperCase()}
              </span>
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-sky-500 text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
            )}

            <span className="max-w-[110px] truncate sm:max-w-[145px]">
              {currentUser ? `@${currentUser.username}` : 'Cosmic Menu'}
            </span>

            {isDevMode && (
              <span
                className="inline-flex items-center rounded-full border border-sky-400/50 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-200"
                title="Developer Mode Active"
              >
                Dev
              </span>
            )}

            <ChevronDown
              className={`h-4 w-4 shrink-0 text-sky-300 transition-transform duration-200 ${
                menuExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Expanded Choices Box */}
          <div
            className={`absolute right-0 top-full z-50 w-72 max-w-[calc(100vw-1.5rem)] origin-top-right pt-2 transition-all duration-200 sm:w-80 ${
              menuExpanded
                ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none -translate-y-1 scale-95 opacity-0'
            }`}
          >
            <div className="galaxy-glass space-y-2 rounded-2xl border border-sky-400/40 bg-[#0d0929]/95 p-3 shadow-2xl shadow-black/70 backdrop-blur-2xl">
              {/* Account Status Header inside Expanded Box */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/20 bg-[#150f3a]/85 px-3 py-2">
                {currentUser ? (
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{
                        background: `linear-gradient(135deg, ${userColors?.from}, ${userColors?.to})`,
                      }}
                    >
                      {currentUser.username.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">
                        @{currentUser.username}
                      </p>
                      <p className="text-[10px] text-purple-300/75">
                        Signed in · Ready to share
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">
                      Guest Stargazer
                    </p>
                    <p className="text-[10px] text-purple-300/75">
                      Sign in to upload & save playlists
                    </p>
                  </div>
                )}

                {storageMode === 'supabase' && (
                  <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-semibold text-emerald-200">
                    Cloud
                  </span>
                )}
              </div>

              {/* Quick Catalog Search Inside Expanded Box */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/65" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    onSearchChange(e.target.value);
                    if (
                      activeTab !== 'discover' &&
                      activeTab !== 'my-uploads' &&
                      e.target.value.trim()
                    ) {
                      onTabChange('discover');
                    }
                  }}
                  placeholder="Quick search songs, artists, #tags..."
                  aria-label="Search music tracks"
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0a0720] py-2 pl-8 pr-7 text-base text-purple-50 placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-300/70 hover:text-white"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* All Choices */}
              <div className="space-y-1.5 pt-0.5">
                {/* 1. Upload Music */}
                <button
                  type="button"
                  onClick={() => runMenuChoice(onOpenUpload)}
                  className="galaxy-btn-primary flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold text-white"
                >
                  <span className="inline-flex items-center gap-2">
                    <Upload className="h-4 w-4 shrink-0" />
                    <span>Upload Music or Folder</span>
                  </span>
                  <span className="text-[10px] font-medium text-sky-100/90">
                    MP3 / Audio
                  </span>
                </button>

                {/* 2. My Uploads (when signed in) */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() =>
                      runMenuChoice(() => onTabChange('my-uploads'))
                    }
                    className="flex w-full items-center justify-between rounded-xl border border-purple-400/20 bg-[#140e35]/85 px-3.5 py-2.5 text-left text-xs font-semibold text-purple-100 transition hover:border-sky-400/45 hover:bg-purple-500/20 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Disc3 className="h-4 w-4 shrink-0 text-pink-300" />
                      <span>My Uploaded Music</span>
                    </span>
                  </button>
                )}

                {/* 3. Edit Permissions (when signed in) */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenEditPermissions)}
                    className="flex w-full items-center justify-between rounded-xl border border-purple-400/20 bg-[#140e35]/85 px-3.5 py-2.5 text-left text-xs font-semibold text-purple-100 transition hover:border-sky-400/45 hover:bg-purple-500/20 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserCheck className="h-4 w-4 shrink-0 text-sky-300" />
                      <span>Upload Edit Permissions</span>
                    </span>
                  </button>
                )}

                {/* 3b. Patch Notes / Changelog */}
                <button
                  type="button"
                  onClick={() =>
                    runMenuChoice(() => onTabChange('patch-notes'))
                  }
                  className="flex w-full items-center justify-between rounded-xl border border-purple-400/20 bg-[#140e35]/85 px-3.5 py-2.5 text-left text-xs font-semibold text-purple-100 transition hover:border-fuchsia-400/45 hover:bg-purple-500/20 hover:text-white"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-fuchsia-300" />
                    <span>Patch Notes & Changelog</span>
                  </span>
                  <span className="rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                    v1.8
                  </span>
                </button>

                {/* 4. Developer Mode */}
                <button
                  type="button"
                  onClick={() => runMenuChoice(onOpenDevModal)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                    isDevMode
                      ? 'border-sky-400/55 bg-gradient-to-r from-sky-500/25 to-purple-500/25 text-sky-100'
                      : 'border-purple-400/20 bg-[#140e35]/85 text-purple-200 hover:border-purple-300/45 hover:bg-purple-500/20 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {isDevMode ? (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" />
                    ) : (
                      <Shield className="h-4 w-4 shrink-0 text-purple-300" />
                    )}
                    <span>
                      {isDevMode
                        ? 'Developer Console (Active)'
                        : 'Developer Mode'}
                    </span>
                  </span>
                  {isDevMode && (
                    <span className="rounded-full bg-sky-400/25 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                      Unlocked
                    </span>
                  )}
                </button>

                {/* 5. Join / Sign In OR Sign Out */}
                {currentUser ? (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onLogout)}
                    className="flex w-full items-center justify-between rounded-xl border border-rose-400/25 bg-rose-950/35 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-200 transition hover:border-rose-400/50 hover:bg-rose-500/25 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <LogOut className="h-4 w-4 shrink-0 text-rose-300" />
                      <span>Sign Out (@{currentUser.username})</span>
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenAuth)}
                    className="flex w-full items-center justify-between rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2.5 text-left text-xs font-bold text-sky-100 transition hover:border-sky-300/60 hover:bg-sky-500/25 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <UserIcon className="h-4 w-4 shrink-0 text-sky-300" />
                      <span>Join / Sign In</span>
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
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
