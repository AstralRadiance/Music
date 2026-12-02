import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  ChevronDown,
  Compass,
  Disc3,
  DownloadCloud,
  FileText,
  Flame,
  Home,
  Layers,
  ListMusic,
  ListPlus,
  LogOut,
  MessageSquare,
  Palette,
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
import { StreamMode } from './GalaxyStreamsView';
import { UserAvatar } from './UserAvatar';

export type ActiveTab =
  | 'home'
  | 'discover'
  | 'streams'
  | 'playlists'
  | 'community'
  | 'requests'
  | 'patch-notes'
  | 'my-uploads';

const HUB_TABS: ReadonlySet<ActiveTab> = new Set<ActiveTab>([
  'playlists',
  'community',
  'requests',
  'patch-notes',
  'my-uploads',
]);

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
  onOpenProfilePicture: () => void;
  onOpenMyProfile?: () => void;
  onLogout: () => void;
  onOpenUpload: () => void;
  onOpenEditPermissions: () => void;
  openRequestsCount: number;
  isDevMode: boolean;
  onOpenDevModal: () => void;
  storageMode: StorageMode;
  streamMode: StreamMode;
  onOpenCosmicWrapped?: () => void;
  onOpenSanctuaryThemes?: () => void;
  onOpenOfflineVault?: () => void;
  offlineCachedCount?: number;
  harmonicTrialEnabled?: boolean;
  onToggleHarmonicTrial?: (enabled: boolean) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  currentUser,
  onOpenAuth,
  onOpenProfilePicture,
  onOpenMyProfile,
  onLogout,
  onOpenUpload,
  onOpenEditPermissions,
  openRequestsCount,
  isDevMode,
  onOpenDevModal,
  storageMode,
  streamMode,
  onOpenCosmicWrapped,
  onOpenSanctuaryThemes,
  onOpenOfflineVault,
  offlineCachedCount = 0,
  harmonicTrialEnabled = false,
  onToggleHarmonicTrial,
}) => {
  // Right-side Account & Actions Expandable Box ("Cosmic Menu")
  const [menuExpanded, setMenuExpanded] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('touch');

  // Second Expandable Box for Playlists, Community, Music Needed, Patch Notes, My Uploads
  const [hubExpanded, setHubExpanded] = useState(false);
  const desktopHubRef = useRef<HTMLDivElement | null>(null);
  const mobileHubRef = useRef<HTMLDivElement | null>(null);
  const hubCloseTimerRef = useRef<number | null>(null);
  const hubLastPointerTypeRef = useRef<string>('touch');

  const isHubTabActive = HUB_TABS.has(activeTab);

  const activeHubMeta = (() => {
    switch (activeTab) {
      case 'playlists':
        return { label: 'Playlists', shortLabel: 'Playlists', icon: ListMusic };
      case 'community':
        return { label: 'Community', shortLabel: 'Community', icon: MessageSquare };
      case 'requests':
        return { label: 'Music Needed', shortLabel: 'Needed', icon: ListPlus };
      case 'patch-notes':
        return { label: 'Patch Notes', shortLabel: 'Patches', icon: FileText };
      case 'my-uploads':
        return { label: 'My Uploads', shortLabel: 'Uploads', icon: Disc3 };
      default:
        return { label: 'Explore Hub', shortLabel: 'Hub', icon: Layers };
    }
  })();
  const ActiveHubIcon = activeHubMeta.icon;

  // Timers for Cosmic Menu
  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback(() => {
    clearCloseTimer();
    setHubExpanded(false);
    setMenuExpanded(true);
  }, [clearCloseTimer]);

  const scheduleCloseMenu = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setMenuExpanded(false);
    }, 160);
  }, [clearCloseTimer]);

  // Timers for Hub Menu (Playlists, Community, Music Needed, Patch Notes, My Uploads)
  const clearHubCloseTimer = useCallback(() => {
    if (hubCloseTimerRef.current !== null) {
      window.clearTimeout(hubCloseTimerRef.current);
      hubCloseTimerRef.current = null;
    }
  }, []);

  const openHubMenu = useCallback(() => {
    clearHubCloseTimer();
    setMenuExpanded(false);
    setHubExpanded(true);
  }, [clearHubCloseTimer]);

  const scheduleCloseHubMenu = useCallback(() => {
    clearHubCloseTimer();
    hubCloseTimerRef.current = window.setTimeout(() => {
      setHubExpanded(false);
    }, 160);
  }, [clearHubCloseTimer]);

  // Close expanded boxes when tapping/clicking outside or pressing Escape
  useEffect(() => {
    if (!menuExpanded && !hubExpanded) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuExpanded &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(target)
      ) {
        setMenuExpanded(false);
      }
      if (hubExpanded) {
        const insideDesktop = desktopHubRef.current?.contains(target);
        const insideMobile = mobileHubRef.current?.contains(target);
        if (!insideDesktop && !insideMobile) {
          setHubExpanded(false);
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuExpanded(false);
        setHubExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuExpanded, hubExpanded]);

  useEffect(() => {
    return () => {
      clearCloseTimer();
      clearHubCloseTimer();
    };
  }, [clearCloseTimer, clearHubCloseTimer]);

  const runMenuChoice = (action: () => void) => {
    setMenuExpanded(false);
    action();
  };

  const runHubChoice = (tab: ActiveTab) => {
    setHubExpanded(false);
    if (tab === 'my-uploads' && !currentUser) {
      onOpenAuth();
      return;
    }
    onTabChange(tab);
  };

  const renderHubChoicesList = () => (
    <div className="galaxy-glass space-y-1.5 rounded-2xl border border-purple-400/40 bg-[#0d0929]/95 p-3 shadow-2xl shadow-black/75 backdrop-blur-2xl">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300/80">
          Sanctuary Hub & Pages
        </span>
        <span className="text-[10px] text-sky-300/80">5 Destinations</span>
      </div>

      {/* 1. Playlists */}
      <button
        type="button"
        onClick={() => runHubChoice('playlists')}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
          activeTab === 'playlists'
            ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
            : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-purple-300/50 hover:bg-purple-500/20 hover:text-white'
        }`}
      >
        <span className="inline-flex items-center gap-2.5">
          <ListMusic className="h-4 w-4 shrink-0 text-purple-300" />
          <span>
            <span className="block font-bold">Playlists</span>
            <span className="block text-[10px] font-normal text-purple-200/75">
              Curated collections & ordered semi-playlists
            </span>
          </span>
        </span>
      </button>

      {/* 2. Community */}
      <button
        type="button"
        onClick={() => runHubChoice('community')}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
          activeTab === 'community'
            ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
            : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-indigo-300/50 hover:bg-purple-500/20 hover:text-white'
        }`}
      >
        <span className="inline-flex items-center gap-2.5">
          <MessageSquare className="h-4 w-4 shrink-0 text-indigo-300" />
          <span>
            <span className="block font-bold">Community</span>
            <span className="block text-[10px] font-normal text-purple-200/75">
              Discussions, attached tracks & comments
            </span>
          </span>
        </span>
      </button>

      {/* 3. Music Needed */}
      <button
        type="button"
        onClick={() => runHubChoice('requests')}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
          activeTab === 'requests'
            ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
            : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-amber-300/50 hover:bg-purple-500/20 hover:text-white'
        }`}
      >
        <span className="inline-flex items-center gap-2.5">
          <ListPlus className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            <span className="block font-bold">Music Needed</span>
            <span className="block text-[10px] font-normal text-purple-200/75">
              Upvote & fulfill community song requests
            </span>
          </span>
        </span>
        {openRequestsCount > 0 && (
          <span className="shrink-0 rounded-full bg-amber-400/25 px-2 py-0.5 text-[10px] font-bold text-amber-200">
            {openRequestsCount} Open
          </span>
        )}
      </button>

      {/* 4. Patch Notes */}
      <button
        type="button"
        onClick={() => runHubChoice('patch-notes')}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
          activeTab === 'patch-notes'
            ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
            : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-fuchsia-300/50 hover:bg-purple-500/20 hover:text-white'
        }`}
      >
        <span className="inline-flex items-center gap-2.5">
          <FileText className="h-4 w-4 shrink-0 text-fuchsia-300" />
          <span>
            <span className="block font-bold">Patch Notes</span>
            <span className="block text-[10px] font-normal text-purple-200/75">
              Complete release history & updates
            </span>
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
          v2.0
        </span>
      </button>

      {/* 5. My Uploads */}
      <button
        type="button"
        onClick={() => runHubChoice('my-uploads')}
        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
          activeTab === 'my-uploads'
            ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
            : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-pink-300/50 hover:bg-purple-500/20 hover:text-white'
        }`}
      >
        <span className="inline-flex items-center gap-2.5">
          <Disc3 className="h-4 w-4 shrink-0 text-pink-300" />
          <span>
            <span className="block font-bold">My Uploads</span>
            <span className="block text-[10px] font-normal text-purple-200/75">
              {currentUser
                ? `Manage songs uploaded by @${currentUser.username}`
                : 'Sign in to view & manage your uploaded songs'}
            </span>
          </span>
        </span>
      </button>
    </div>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-purple-400/15 bg-[#08061a]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand Emblem -> Navigates to Main Page */}
        <button
          type="button"
          onClick={() => onTabChange('home')}
          className="group flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none md:flex-initial sm:gap-3"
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
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-galaxy-brand truncate bg-gradient-to-r from-purple-200 via-indigo-200 to-sky-200 bg-clip-text text-sm font-bold tracking-wide text-transparent sm:text-xl">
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

        {/* ================= DESKTOP NAVIGATION BAR (md and up — untouched desktop ergonomics + Hub Hover Dropdown) ================= */}
        <nav className="hidden items-center gap-1 rounded-2xl border border-purple-400/15 bg-[#120d30]/75 p-1 md:order-2 md:flex">
          <button
            type="button"
            onClick={() => onTabChange('home')}
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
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
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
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
            className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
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

          {/* Expandable Hub Dropdown (Playlists, Community, Music Needed, Patch Notes, My Uploads) */}
          <div
            ref={desktopHubRef}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') {
                openHubMenu();
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                scheduleCloseHubMenu();
              }
            }}
            className="relative"
          >
            <button
              type="button"
              aria-expanded={hubExpanded}
              aria-haspopup="true"
              onPointerDown={(e) => {
                hubLastPointerTypeRef.current = e.pointerType || 'touch';
              }}
              onClick={() => {
                if (hubLastPointerTypeRef.current === 'mouse') {
                  openHubMenu();
                } else {
                  setHubExpanded((prev) => !prev);
                }
              }}
              className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                isHubTabActive
                  ? 'bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm shadow-purple-900/50'
                  : hubExpanded
                  ? 'bg-purple-500/20 text-white'
                  : 'text-purple-200/75 hover:bg-purple-500/10 hover:text-white'
              }`}
            >
              <ActiveHubIcon className="h-4 w-4 shrink-0 text-purple-200" />
              <span>{activeHubMeta.label}</span>
              {openRequestsCount > 0 && (
                <span className="rounded-full bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                  {openRequestsCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-sky-300 transition-transform duration-200 ${
                  hubExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div
              className={`absolute left-1/2 top-full z-50 w-80 -translate-x-1/2 origin-top pt-2 transition-all duration-200 ${
                hubExpanded
                  ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                  : 'pointer-events-none -translate-y-1 scale-95 opacity-0'
              }`}
            >
              {renderHubChoicesList()}
            </div>
          </div>
        </nav>

        {/* ================= TOP-RIGHT EXPANDABLE COSMIC MENU BOX ================= */}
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
          className="relative shrink-0 md:order-3"
        >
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
                setHubExpanded(false);
                setMenuExpanded((prev) => !prev);
              }
            }}
            className={`flex min-h-9 items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 text-xs font-semibold transition sm:min-h-10 sm:gap-2 sm:px-3.5 sm:text-sm ${
              menuExpanded
                ? 'border-sky-400/70 bg-gradient-to-r from-purple-900/90 via-indigo-900/90 to-sky-900/85 text-white shadow-lg shadow-purple-950/70'
                : 'border-purple-400/30 bg-[#140e36]/90 text-purple-100 shadow-md hover:border-sky-400/55 hover:text-white'
            }`}
          >
            {currentUser ? (
              <UserAvatar
                username={currentUser.username}
                avatarUrl={currentUser.avatarUrl}
                sizeClass="h-6 w-6 text-[11px]"
              />
            ) : (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-sky-500 text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
            )}

            <span className="max-w-[92px] truncate sm:max-w-[145px]">
              {currentUser ? `@${currentUser.username}` : 'Menu'}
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
              className={`h-3.5 w-3.5 shrink-0 text-sky-300 transition-transform duration-200 sm:h-4 sm:w-4 ${
                menuExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Expanded Choices Box — Full-width safe sheet on mobile, anchored popover on desktop */}
          <div
            className={`fixed left-3 right-3 top-[3.65rem] z-50 max-h-[80dvh] overflow-y-auto origin-top-right pt-1 transition-all duration-200 md:absolute md:left-auto md:right-0 md:top-full md:w-80 md:max-w-[calc(100vw-1.5rem)] md:pt-2 ${
              menuExpanded
                ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none -translate-y-1 scale-95 opacity-0'
            }`}
          >
            <div className="galaxy-glass space-y-2 rounded-2xl border border-sky-400/40 bg-[#0d0929]/95 p-3 shadow-2xl shadow-black/75 backdrop-blur-2xl">
              {/* Account Status Header inside Expanded Box */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/20 bg-[#150f3a]/85 px-3 py-2">
                {currentUser ? (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenProfilePicture)}
                    className="group flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    title="Click to change your profile picture"
                  >
                    <span className="relative shrink-0">
                      <UserAvatar
                        username={currentUser.username}
                        avatarUrl={currentUser.avatarUrl}
                        sizeClass="h-8 w-8 text-xs"
                        className="transition group-hover:ring-sky-400"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-purple-300/40 bg-[#0d0929] text-sky-300 shadow">
                        <Camera className="h-2.5 w-2.5" />
                      </span>
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white group-hover:text-sky-200">
                        @{currentUser.username}
                      </p>
                      <p className="text-[10px] text-sky-300/85 underline-offset-2 group-hover:underline">
                        Change profile picture
                      </p>
                    </div>
                  </button>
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

                {/* 2. Stargazer Profile & Badges (when signed in) */}
                {currentUser && onOpenMyProfile && (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenMyProfile)}
                    className="flex w-full items-center justify-between rounded-xl border border-sky-400/30 bg-sky-500/15 px-3.5 py-2.5 text-left text-xs font-semibold text-sky-100 transition hover:border-sky-300/60 hover:bg-sky-500/25 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
                      <span>My Stargazer Profile &amp; Badges</span>
                    </span>
                  </button>
                )}

                {/* 2a. Change Profile Picture (when signed in) */}
                {currentUser && (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenProfilePicture)}
                    className="flex w-full items-center justify-between rounded-xl border border-purple-400/20 bg-[#140e35]/85 px-3.5 py-2.5 text-left text-xs font-semibold text-purple-100 transition hover:border-sky-400/45 hover:bg-purple-500/20 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Camera className="h-4 w-4 shrink-0 text-sky-300" />
                      <span>Change Profile Picture</span>
                    </span>
                  </button>
                )}

                {/* 2b. My Uploads (when signed in) */}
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

                {/* 3a. Cosmic Wrapped, Sanctuary Themes, Offline Vault & Trial 5 */}
                {onOpenCosmicWrapped && (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenCosmicWrapped)}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-amber-100 transition hover:border-amber-300/55 hover:bg-amber-500/20 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Flame className="h-4 w-4 shrink-0 text-amber-300" />
                      <span>Cosmic Wrapped &amp; Stats</span>
                    </span>
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      New
                    </span>
                  </button>
                )}

                {onOpenSanctuaryThemes && (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenSanctuaryThemes)}
                    className="flex w-full items-center justify-between rounded-xl border border-purple-400/20 bg-[#140e35]/85 px-3.5 py-2.5 text-left text-xs font-semibold text-purple-100 transition hover:border-fuchsia-400/45 hover:bg-purple-500/20 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Palette className="h-4 w-4 shrink-0 text-fuchsia-300" />
                      <span>Sanctuary Themes &amp; Bass Pulse</span>
                    </span>
                  </button>
                )}

                {onOpenOfflineVault && (
                  <button
                    type="button"
                    onClick={() => runMenuChoice(onOpenOfflineVault)}
                    className="flex w-full items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 text-left text-xs font-semibold text-emerald-100 transition hover:border-emerald-300/55 hover:bg-emerald-500/20 hover:text-white"
                  >
                    <span className="inline-flex items-center gap-2">
                      <DownloadCloud className="h-4 w-4 shrink-0 text-emerald-300" />
                      <span>Offline Starlight Vault</span>
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                      {offlineCachedCount} Saved
                    </span>
                  </button>
                )}

                {onToggleHarmonicTrial && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHarmonicTrial(!harmonicTrialEnabled)
                    }
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                      harmonicTrialEnabled
                        ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100'
                        : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-emerald-400/40 hover:bg-purple-500/20'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Activity className="h-4 w-4 shrink-0 text-emerald-300" />
                      <span>Trial: Harmonic DJ BPM/Key</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        harmonicTrialEnabled
                          ? 'bg-emerald-400/30 text-emerald-100'
                          : 'bg-purple-500/25 text-purple-200'
                      }`}
                    >
                      {harmonicTrialEnabled ? 'Active' : 'Trial Off'}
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
                    v2.2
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

        {/* ================= MOBILE-ONLY 4-SLOT GRID NAVIGATION (md:hidden — 100% of buttons visible on phones!) ================= */}
        <nav
          aria-label="Mobile navigation"
          className="grid w-full grid-cols-4 gap-1 rounded-2xl border border-purple-400/20 bg-[#120d30]/90 p-1 md:hidden"
        >
          <button
            type="button"
            onClick={() => {
              setHubExpanded(false);
              onTabChange('home');
            }}
            className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition ${
              activeTab === 'home'
                ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white shadow'
                : 'text-purple-200/80 active:bg-purple-500/20'
            }`}
          >
            <Home className="h-4 w-4 shrink-0 text-purple-200" />
            <span className="truncate">Main</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHubExpanded(false);
              onTabChange('discover');
            }}
            className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition ${
              activeTab === 'discover'
                ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white shadow'
                : 'text-purple-200/80 active:bg-purple-500/20'
            }`}
          >
            <Compass className="h-4 w-4 shrink-0 text-sky-300" />
            <span className="truncate">Feed</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setHubExpanded(false);
              onTabChange('streams');
            }}
            className={`relative flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition ${
              activeTab === 'streams'
                ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white shadow'
                : 'text-purple-200/80 active:bg-purple-500/20'
            }`}
          >
            <Radio className="h-4 w-4 shrink-0 text-sky-300" />
            <span className="truncate">Streams</span>
            {streamMode !== 'none' && (
              <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-sky-300" />
            )}
          </button>

          {/* Mobile Hub Dropdown Trigger (Playlists, Community, Music Needed, Patch Notes, My Uploads) */}
          <div ref={mobileHubRef} className="relative">
            <button
              type="button"
              aria-expanded={hubExpanded}
              aria-haspopup="true"
              onClick={() => {
                setMenuExpanded(false);
                setHubExpanded((prev) => !prev);
              }}
              className={`relative flex min-h-10 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition ${
                isHubTabActive
                  ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white shadow'
                  : hubExpanded
                  ? 'bg-purple-500/25 text-white'
                  : 'text-purple-200/80 active:bg-purple-500/20'
              }`}
            >
              <span className="inline-flex items-center gap-0.5">
                <ActiveHubIcon className="h-4 w-4 shrink-0 text-purple-200" />
                <ChevronDown
                  className={`h-3 w-3 text-sky-300 transition-transform duration-200 ${
                    hubExpanded ? 'rotate-180' : ''
                  }`}
                />
              </span>
              <span className="max-w-full truncate">{activeHubMeta.shortLabel}</span>
              {openRequestsCount > 0 && (
                <span className="absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400/90 px-1 text-[9px] font-extrabold text-slate-950">
                  {openRequestsCount}
                </span>
              )}
            </button>

            <div
              className={`fixed left-3 right-3 top-[6.6rem] z-50 max-h-[75dvh] overflow-y-auto origin-top transition-all duration-200 ${
                hubExpanded
                  ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                  : 'pointer-events-none -translate-y-1 scale-95 opacity-0'
              }`}
            >
              {renderHubChoicesList()}
            </div>
          </div>
        </nav>
      </div>

      {/* Developer Mode Banner Strip */}
      {isDevMode && (
        <div className="border-t border-sky-400/25 bg-gradient-to-r from-sky-950/80 via-indigo-950/85 to-purple-950/80 px-3 py-1 text-center text-[10px] text-sky-200 sm:py-1.5 sm:text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sparkles className="h-3 w-3 shrink-0 text-sky-300 sm:h-3.5 sm:w-3.5" />
            <span className="sm:hidden">Dev Mode Active — Full moderation & stream queue unlocked</span>
            <span className="hidden sm:inline">
              Developer Mode Unlocked — Free editing, Global Stream queue control & moderation enabled.
            </span>
          </span>
        </div>
      )}
    </header>
  );
};
