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
  Shield,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { StorageMode, User } from '../types';
import { LATEST_APP_VERSION } from '../data/patchNotesHistory';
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
  // Right-side Account & Studio Compact Menu
  const [menuExpanded, setMenuExpanded] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuSheetRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('touch');

  // Compact Explore Hub Bento Dropdown
  const [hubExpanded, setHubExpanded] = useState(false);
  const desktopHubRef = useRef<HTMLDivElement | null>(null);
  const mobileHubRef = useRef<HTMLDivElement | null>(null);
  const mobileHubSheetRef = useRef<HTMLDivElement | null>(null);
  const hubCloseTimerRef = useRef<number | null>(null);
  const hubLastPointerTypeRef = useRef<string>('touch');

  const isHubTabActive = HUB_TABS.has(activeTab);

  const activeHubMeta = (() => {
    switch (activeTab) {
      case 'playlists':
        return { label: 'Playlists', shortLabel: 'Playlists', icon: ListMusic };
      case 'community':
        return {
          label: 'Community',
          shortLabel: 'Community',
          icon: MessageSquare,
        };
      case 'requests':
        return { label: 'Music Needed', shortLabel: 'Needed', icon: ListPlus };
      case 'patch-notes':
        return { label: 'Patch Notes', shortLabel: 'Patches', icon: FileText };
      case 'my-uploads':
        return { label: 'My Uploads', shortLabel: 'Uploads', icon: Disc3 };
      default:
        return { label: 'Explore', shortLabel: 'Explore', icon: Layers };
    }
  })();
  const ActiveHubIcon = activeHubMeta.icon;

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

  useEffect(() => {
    if (!menuExpanded && !hubExpanded) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (menuExpanded) {
        const insideTrigger = menuContainerRef.current?.contains(target);
        const insideMobileSheet = mobileMenuSheetRef.current?.contains(target);
        if (!insideTrigger && !insideMobileSheet) {
          setMenuExpanded(false);
        }
      }
      if (hubExpanded) {
        const insideDesktop = desktopHubRef.current?.contains(target);
        const insideMobile = mobileHubRef.current?.contains(target);
        const insideMobileSheet = mobileHubSheetRef.current?.contains(target);
        if (!insideDesktop && !insideMobile && !insideMobileSheet) {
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

  // Compact 2x2 Bento Grid for Explore Hub (~150px height instead of 5 tall stacked rows)
  const renderHubChoicesBento = () => (
    <div className="galaxy-glass space-y-1.5 rounded-2xl border border-purple-400/40 bg-[#0d0929]/97 p-2.5 shadow-2xl shadow-black/80 backdrop-blur-2xl">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => runHubChoice('playlists')}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            activeTab === 'playlists'
              ? 'border-sky-400/65 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
              : 'border-purple-400/20 bg-[#140e35]/90 text-purple-100 hover:border-purple-300/50 hover:bg-purple-500/20 hover:text-white'
          }`}
        >
          <ListMusic className="h-4 w-4 shrink-0 text-purple-300" />
          <span className="truncate font-bold">Playlists</span>
        </button>

        <button
          type="button"
          onClick={() => runHubChoice('community')}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            activeTab === 'community'
              ? 'border-sky-400/65 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
              : 'border-purple-400/20 bg-[#140e35]/90 text-purple-100 hover:border-indigo-300/50 hover:bg-purple-500/20 hover:text-white'
          }`}
        >
          <MessageSquare className="h-4 w-4 shrink-0 text-indigo-300" />
          <span className="truncate font-bold">Community</span>
        </button>

        <button
          type="button"
          onClick={() => runHubChoice('requests')}
          className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            activeTab === 'requests'
              ? 'border-sky-400/65 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
              : 'border-purple-400/20 bg-[#140e35]/90 text-purple-100 hover:border-amber-300/50 hover:bg-purple-500/20 hover:text-white'
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <ListPlus className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate font-bold">Needed</span>
          </span>
          {openRequestsCount > 0 && (
            <span className="shrink-0 rounded-full bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
              {openRequestsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => runHubChoice('patch-notes')}
          className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
            activeTab === 'patch-notes'
              ? 'border-sky-400/65 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
              : 'border-purple-400/20 bg-[#140e35]/90 text-purple-100 hover:border-fuchsia-300/50 hover:bg-purple-500/20 hover:text-white'
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-fuchsia-300" />
            <span className="truncate font-bold">Patches</span>
          </span>
          <span className="shrink-0 rounded-full bg-fuchsia-500/20 px-1.5 py-0.5 text-[9px] font-bold text-fuchsia-200">
            {LATEST_APP_VERSION}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => runHubChoice('my-uploads')}
        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
          activeTab === 'my-uploads'
            ? 'border-sky-400/65 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow'
            : 'border-purple-400/20 bg-[#140e35]/85 text-purple-100 hover:border-pink-300/50 hover:bg-purple-500/20 hover:text-white'
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Disc3 className="h-4 w-4 shrink-0 text-pink-300" />
          <span className="truncate font-bold">My Uploaded Music</span>
        </span>
        <span className="shrink-0 text-[10px] text-purple-300/80">
          {currentUser ? `@${currentUser.username}` : 'Sign in'}
        </span>
      </button>
    </div>
  );

  // Compact Account & Studio Popover (~260px height instead of 14 tall stacked rows)
  const renderAccountMenuContent = () => (
    <div className="galaxy-glass space-y-2 rounded-2xl border border-sky-400/40 bg-[#0d0929]/97 p-2.5 shadow-2xl shadow-black/80 backdrop-blur-2xl">
      {/* Group 1: Compact Account Header Bar */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/20 bg-[#150f3a]/90 px-2.5 py-2">
        {currentUser ? (
          <>
            <button
              type="button"
              onClick={() => runMenuChoice(onOpenProfilePicture)}
              className="group flex min-w-0 flex-1 items-center gap-2 text-left"
              title="Change profile picture"
            >
              <span className="relative shrink-0">
                <UserAvatar
                  username={currentUser.username}
                  avatarUrl={currentUser.avatarUrl}
                  sizeClass="h-8 w-8 text-xs"
                  className="transition group-hover:ring-sky-400"
                />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-purple-300/40 bg-[#0d0929] text-sky-300">
                  <Camera className="h-2.5 w-2.5" />
                </span>
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white group-hover:text-sky-200">
                  @{currentUser.username}
                </p>
                <p className="truncate text-[10px] text-sky-300/85">
                  Tap avatar for photo
                </p>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1">
              {onOpenMyProfile && (
                <button
                  type="button"
                  onClick={() => runMenuChoice(onOpenMyProfile)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-100 hover:bg-sky-500/25"
                  title="Open your Stargazer Bio & Badges"
                >
                  <Sparkles className="h-3 w-3 text-amber-300" />
                  <span>Bio</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => runMenuChoice(onLogout)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-950/45 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 hover:text-white"
                title="Sign out"
              >
                <LogOut className="h-3 w-3" />
                <span>Out</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">Guest Stargazer</p>
              <p className="truncate text-[10px] text-purple-300/75">
                Sign in to upload &amp; save playlists
              </p>
            </div>
            <button
              type="button"
              onClick={() => runMenuChoice(onOpenAuth)}
              className="galaxy-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white"
            >
              <UserIcon className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          </>
        )}
      </div>

      {/* Group 2: Primary Upload Action */}
      <div className={`grid gap-1.5 ${currentUser ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <button
          type="button"
          onClick={() => runMenuChoice(onOpenUpload)}
          className="galaxy-btn-primary flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Upload Music</span>
        </button>

        {currentUser && (
          <button
            type="button"
            onClick={() => runMenuChoice(onOpenEditPermissions)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#140e35]/90 px-3 py-2 text-xs font-semibold text-purple-100 transition hover:border-sky-400/45 hover:text-white"
            title="Configure default collaborator edit permissions"
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <span className="truncate">Permissions</span>
          </button>
        )}
      </div>

      {/* Group 3: Compact 2x2 Sanctuary Tools Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {onOpenSanctuaryThemes && (
          <button
            type="button"
            onClick={() => runMenuChoice(onOpenSanctuaryThemes)}
            className="flex items-center gap-2 rounded-xl border border-purple-400/20 bg-[#140e35]/90 px-2.5 py-2 text-left text-xs font-semibold text-purple-100 transition hover:border-fuchsia-400/45 hover:text-white"
          >
            <Palette className="h-3.5 w-3.5 shrink-0 text-teal-300" />
            <span className="truncate">Themes</span>
          </button>
        )}

        {onOpenCosmicWrapped && (
          <button
            type="button"
            onClick={() => runMenuChoice(onOpenCosmicWrapped)}
            className="flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-2 text-left text-xs font-semibold text-amber-100 transition hover:border-amber-300/55 hover:text-white"
          >
            <Flame className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">Wrapped</span>
          </button>
        )}

        {onOpenOfflineVault && (
          <button
            type="button"
            onClick={() => runMenuChoice(onOpenOfflineVault)}
            className="flex items-center justify-between gap-1 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-2 text-left text-xs font-semibold text-emerald-100 transition hover:border-emerald-300/55 hover:text-white"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <DownloadCloud className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span className="truncate">Offline</span>
            </span>
            {offlineCachedCount > 0 && (
              <span className="shrink-0 rounded-full bg-emerald-500/25 px-1.5 py-0.2 text-[9px] font-bold text-emerald-200">
                {offlineCachedCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => runMenuChoice(onOpenDevModal)}
          className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition ${
            isDevMode
              ? 'border-sky-400/55 bg-sky-500/20 text-sky-100'
              : 'border-purple-400/20 bg-[#140e35]/90 text-purple-200 hover:border-purple-300/45 hover:text-white'
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {isDevMode ? (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            ) : (
              <Shield className="h-3.5 w-3.5 shrink-0 text-purple-300" />
            )}
            <span className="truncate">Dev Mode</span>
          </span>
          {isDevMode && (
            <span className="h-2 w-2 shrink-0 rounded-full bg-sky-300" />
          )}
        </button>
      </div>

      {/* Group 4: Slim Audio Analysis Footer Strip */}
      {onToggleHarmonicTrial && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-purple-400/15 bg-[#100b2b]/85 px-2.5 py-1.5">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-purple-200">
            <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
            <span className="truncate">Auto-BPM &amp; Key</span>
          </span>
          <button
            type="button"
            onClick={() => onToggleHarmonicTrial(!harmonicTrialEnabled)}
            className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-bold transition ${
              harmonicTrialEnabled
                ? 'border-emerald-400/55 bg-emerald-500/25 text-emerald-100'
                : 'border-purple-400/25 bg-[#181142] text-purple-200 hover:text-white'
            }`}
          >
            {harmonicTrialEnabled ? 'Active' : 'Enable'}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile-only backdrop scrim when a nav popover is open */}
      {(menuExpanded || hubExpanded) && (
        <div
          aria-hidden="true"
          onClick={() => {
            setMenuExpanded(false);
            setHubExpanded(false);
          }}
          className="fixed inset-0 z-20 bg-black/45 backdrop-blur-[1px] md:hidden"
        />
      )}

      <header className="sticky top-0 z-30 border-b border-purple-400/15 bg-[#08061a]/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-6 sm:py-2.5">
          {/* Brand Emblem -> Navigates to Main Page */}
          <button
            type="button"
            onClick={() => onTabChange('home')}
            className="group flex min-w-0 flex-1 items-center gap-2 text-left focus:outline-none sm:gap-3 md:flex-initial"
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
                    Cloud
                  </span>
                )}
              </div>
              <p className="hidden text-[11px] tracking-wider text-purple-300/70 sm:block">
                Cosmic Music Sanctuary
              </p>
            </div>
          </button>

          {/* ================= DESKTOP NAVIGATION BAR (md and up) ================= */}
          <nav className="hidden items-center gap-1 rounded-2xl border border-purple-400/15 bg-[#120d30]/80 p-1 md:order-2 md:flex">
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

            {/* Compact Explore Bento Dropdown */}
            <div
              ref={desktopHubRef}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') openHubMenu();
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') scheduleCloseHubMenu();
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
                className={`absolute left-1/2 top-full z-50 w-72 -translate-x-1/2 origin-top pt-2 transition-all duration-150 ${
                  hubExpanded
                    ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                    : 'pointer-events-none -translate-y-1 scale-95 opacity-0'
                }`}
              >
                {renderHubChoicesBento()}
              </div>
            </div>
          </nav>

          {/* ================= TOP-RIGHT COMPACT ACCOUNT & STUDIO MENU ================= */}
          <div
            ref={menuContainerRef}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') openMenu();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') scheduleCloseMenu();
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

            {/* Desktop Anchored Popover */}
            <div
              className={`hidden md:block md:absolute md:right-0 md:top-full md:z-50 md:w-80 md:origin-top-right md:pt-2 md:transition-all md:duration-150 ${
                menuExpanded
                  ? 'md:pointer-events-auto md:translate-y-0 md:scale-100 md:opacity-100'
                  : 'md:pointer-events-none md:-translate-y-1 md:scale-95 md:opacity-0'
              }`}
            >
              {renderAccountMenuContent()}
            </div>
          </div>

          {/* ================= MOBILE-ONLY 4-SLOT GRID NAVIGATION (md:hidden) ================= */}
          <nav
            aria-label="Mobile navigation"
            className="grid w-full grid-cols-4 gap-1 rounded-2xl border border-purple-400/20 bg-[#120d30]/90 p-1 md:hidden"
          >
            <button
              type="button"
              onClick={() => {
                setHubExpanded(false);
                setMenuExpanded(false);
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
                setMenuExpanded(false);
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
                setMenuExpanded(false);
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

            {/* Mobile Explore Hub Trigger */}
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
                <span className="max-w-full truncate">
                  {activeHubMeta.shortLabel}
                </span>
                {openRequestsCount > 0 && (
                  <span className="absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400/90 px-1 text-[9px] font-extrabold text-slate-950">
                    {openRequestsCount}
                  </span>
                )}
              </button>
            </div>
          </nav>
        </div>

        {/* Developer Mode Banner Strip */}
        {isDevMode && (
          <div className="border-t border-sky-400/25 bg-gradient-to-r from-sky-950/80 via-indigo-950/85 to-purple-950/80 px-3 py-1 text-center text-[10px] text-sky-200 sm:py-1.5 sm:text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sparkles className="h-3 w-3 shrink-0 text-sky-300 sm:h-3.5 sm:w-3.5" />
              <span className="sm:hidden">
                Dev Mode Active — Moderation &amp; Queue unlocked
              </span>
              <span className="hidden sm:inline">
                Developer Mode Unlocked — Free editing, Global Stream queue control &amp; moderation enabled.
              </span>
            </span>
          </div>
        )}

        {/* Mobile Anchored Compact Popovers (always positioned cleanly right beneath the sticky header) */}
        {menuExpanded && (
          <div
            ref={mobileMenuSheetRef}
            className="absolute left-3 right-3 top-full z-50 mt-1.5 max-h-[78dvh] overflow-y-auto md:hidden"
          >
            {renderAccountMenuContent()}
          </div>
        )}

        {hubExpanded && (
          <div
            ref={mobileHubSheetRef}
            className="absolute left-3 right-3 top-full z-50 mt-1.5 max-h-[78dvh] overflow-y-auto md:hidden"
          >
            {renderHubChoicesBento()}
          </div>
        )}
      </header>
    </>
  );
};
