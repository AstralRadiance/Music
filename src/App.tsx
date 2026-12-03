import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  Hash,
  Layers,
  LayoutGrid,
  ListPlus,
  Music,
  Play,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Star,
  Upload,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import {
  BackendStorageStats,
  CloudConfig,
  CommunityPost,
  ConstellationRoomState,
  ConstellationRoomSummary,
  CreateCommunityPostInput,
  CreateMusicRequestInput,
  CreatePatchNoteInput,
  CreatePlaylistInput,
  GlobalStreamHubState,
  GlobalStreamQueueState,
  MusicBackend,
  MusicRequest,
  PatchNoteEntry,
  Playlist,
  PublicUserProfile,
  SaveConstellationRoomInput,
  Track,
  UpdatePlaylistInput,
  UpdateProfilePictureInput,
  UpdateTrackInput,
  UpdateUserProfileInput,
  UploadTrackInput,
  User,
  VoteValue,
} from './types';
import { BUILT_IN_PATCH_NOTES } from './data/patchNotesHistory';
import { verifyDeveloperPasscode } from './config/security';
import { initializeBackend, saveCloudConfig } from './services/storageAdapter';
import { IndexedDbBackend } from './services/indexedDbBackend';
import {
  buildForcePlayNowQueue,
  buildRandomizedTrackIds,
  buildUpdatedUpcomingGlobalQueue,
  calibrateServerClockOffsetMs,
  computeConstellationRoomSnapshot,
  computeGlobalSyncedStreamState,
  loadPersonalStreamPrefs,
  savePersonalStreamPrefs,
} from './utils/galaxyStreamSync';
import {
  canUserEditPlaylist,
  canUserEditTrack,
  DefaultEditPermissionConfig,
  FilesPerRowOption,
  loadClientFavourites,
  loadFilesPerRow,
  normalizeEditorUsernames,
  saveClientFavourites,
  saveFilesPerRow,
} from './utils/clientFavourites';
import {
  normalizeSubGenres,
  trackMatchesSubGenreFilter,
} from './utils/genreTaxonomy';
import { StarfieldCanvas } from './components/StarfieldCanvas';
import { ActiveTab, Navbar } from './components/Navbar';
import { MainPage } from './components/MainPage';
import { TrackCard } from './components/TrackCard';
import { AuthModal } from './components/AuthModal';
import { ProfilePictureModal } from './components/ProfilePictureModal';
import { BatchUploadOptions, UploadModal } from './components/UploadModal';
import { EditTrackModal } from './components/EditTrackModal';
import { EditPermissionsModal } from './components/EditPermissionsModal';
import { BulkPlaylistModal } from './components/BulkPlaylistModal';
import {
  BulkEditTracksChanges,
  BulkEditTracksModal,
} from './components/BulkEditTracksModal';
import { PlaylistView } from './components/PlaylistView';
import { CommunityPage } from './components/CommunityPage';
import { MusicRequestsPage } from './components/MusicRequestsPage';
import { PatchNotesPage } from './components/PatchNotesPage';
import { GalaxyStreamsView, StreamMode } from './components/GalaxyStreamsView';
import { DevModeModal } from './components/DevModeModal';
import { GalaxyPlayer, RepeatMode } from './components/GalaxyPlayer';
import { StargazerProfileModal } from './components/StargazerProfileModal';
import { CosmicWrappedModal } from './components/CosmicWrappedModal';
import { SanctuaryThemeModal } from './components/SanctuaryThemeModal';
import { OfflineVaultModal } from './components/OfflineVaultModal';
import {
  getOrCreateStargazerClientId,
  parseDeepLinkSearch,
} from './utils/lyricsAndShare';
import {
  applySanctuaryThemeToDom,
  loadSavedSanctuaryTheme,
  loadSavedStarfieldReactivity,
  SanctuaryThemeId,
  saveStarfieldReactivity,
} from './utils/sanctuaryTheme';
import {
  cacheTrackInOfflineVault,
  cacheTracksBatchInOfflineVault,
  clearEntireOfflineVault,
  loadOfflineVaultManifest,
  OfflineVaultManifest,
  removeTrackFromOfflineVault,
} from './utils/offlineVault';
import {
  analyzeTrackHarmonicsClientSide,
  HarmonicTrackSignature,
  loadHarmonicCache,
  loadHarmonicTrialEnabled,
  saveHarmonicTrialEnabled,
  sortTracksByHarmonicFlow,
  TrackEnergyLevel,
} from './utils/harmonicAnalyzer';
import {
  computeCosmicWrappedReport,
  resetCosmicWrappedData,
} from './utils/cosmicWrapped';

type SortOption = 'randomized' | 'newest' | 'most-liked' | 'alphabetical';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

const GRID_COLUMNS_CLASS: Record<FilesPerRowOption, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  6: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6',
};

function seededOrderScore(id: string, seed: number): number {
  let h = seed ^ 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const App: React.FC = () => {
  const [backend, setBackend] = useState<MusicBackend | null>(null);
  const [localHelper, setLocalHelper] = useState<IndexedDbBackend | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [requests, setRequests] = useState<MusicRequest[]>([]);
  const [patchNotes, setPatchNotes] = useState<PatchNoteEntry[]>(
    () => BUILT_IN_PATCH_NOTES
  );
  const [globalStreamQueue, setGlobalStreamQueue] =
    useState<GlobalStreamQueueState | null>(null);
  const [globalStreamHub, setGlobalStreamHub] =
    useState<GlobalStreamHubState | null>(null);
  const [publicProfiles, setPublicProfiles] = useState<PublicUserProfile[]>([]);
  const [activeProfileUsername, setActiveProfileUsername] = useState<
    string | null
  >(null);
  const [deepLinkPlaylistId, setDeepLinkPlaylistId] = useState<string | null>(
    null
  );
  const [upNextQueueIds, setUpNextQueueIds] = useState<string[]>([]);
  const deepLinkHandledRef = useRef(false);
  const stargazerClientId = useMemo(() => getOrCreateStargazerClientId(), []);
  const [userAvatars, setUserAvatars] = useState<Record<string, string>>({});
  const [profilePictureModalOpen, setProfilePictureModalOpen] = useState(false);
  const lastGlobalQueueTokenRef = useRef<string>('');

  // Client-based Favourites (browser localStorage)
  const [favouriteTrackIds, setFavouriteTrackIds] = useState<Set<string>>(() =>
    loadClientFavourites()
  );
  const [onlyFavouritesFilter, setOnlyFavouritesFilter] = useState(false);

  // Configurable Files-Per-Row (defaults to 4 per row) & Large-Catalog Pagination
  const [filesPerRow, setFilesPerRow] = useState<FilesPerRowOption>(() =>
    loadFilesPerRow()
  );
  const [pageSize, setPageSize] = useState<number>(16);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [homeRandomSeed, setHomeRandomSeed] = useState<number>(() =>
    Math.floor(Math.random() * 1_000_000_000)
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedArtist, setSelectedArtist] = useState<string>('All');
  const [selectedSubGenres, setSelectedSubGenres] = useState<string[]>([]);
  const [subGenreMatchMode, setSubGenreMatchMode] = useState<'any' | 'all'>('any');
  const [onlyUntaggedSubGenres, setOnlyUntaggedSubGenres] = useState(false);
  const [uploaderFilter, setUploaderFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('randomized');

  // Multi-select state for batch adding tracks to playlists or mass-editing metadata/permissions
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedTrackIds, setSelectedTrackIds] = useState<Set<string>>(new Set());
  const [bulkPlaylistModalOpen, setBulkPlaylistModalOpen] = useState(false);
  const [bulkEditModalOpen, setBulkEditModalOpen] = useState(false);

  // Modals & Edit state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadPrefillRequest, setUploadPrefillRequest] =
    useState<MusicRequest | null>(null);
  const [editPermissionsModalOpen, setEditPermissionsModalOpen] = useState(false);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{
    track: Track;
    asDevMode: boolean;
  } | null>(null);

  // Account-dependent Developer Mode state (saved on currentUser.isDeveloper across devices)
  const [devPasscode, setDevPasscode] = useState<string | null>(() => {
    try {
      sessionStorage.removeItem('astral_dev_passcode_session');
    } catch {
      // ignore
    }
    return null;
  });
  const isDevMode = Boolean(currentUser?.isDeveloper);
  const [registeredUsers, setRegisteredUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [storageStats, setStorageStats] = useState<BackendStorageStats | null>(null);
  const [loadingStorageStats, setLoadingStorageStats] = useState(false);

  // Galaxy Streams & Player state
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [streamMode, setStreamMode] = useState<StreamMode>('none');
  const [disabledTrackIds, setDisabledTrackIds] = useState<Set<string>>(new Set());
  const [forcedSeek, setForcedSeek] = useState<{ sec: number; token: number } | null>(
    null
  );

  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');

  // v2.2 Zero-Cloud-Bloat Features State
  const [cosmicWrappedModalOpen, setCosmicWrappedModalOpen] = useState(false);
  const [wrappedTick, setWrappedTick] = useState(0);
  const [sanctuaryThemeModalOpen, setSanctuaryThemeModalOpen] = useState(false);
  const [offlineVaultModalOpen, setOfflineVaultModalOpen] = useState(false);

  const [sanctuaryThemeId, setSanctuaryThemeId] = useState<SanctuaryThemeId>(
    () => loadSavedSanctuaryTheme()
  );
  const [starfieldReactive, setStarfieldReactive] = useState<boolean>(() =>
    loadSavedStarfieldReactivity()
  );

  const [offlineManifest, setOfflineManifest] = useState<OfflineVaultManifest>(
    () => loadOfflineVaultManifest()
  );
  const [offlineBusyTrackIds, setOfflineBusyTrackIds] = useState<Set<string>>(
    new Set()
  );
  const offlineCachedIdsSet = useMemo(
    () => new Set(Object.keys(offlineManifest.entries)),
    [offlineManifest]
  );

  // Trial 5: Client-side Auto-BPM, Musical Key & Energy Detector + Harmonic DJ Flow
  const [harmonicTrialEnabled, setHarmonicTrialEnabled] = useState<boolean>(
    () => loadHarmonicTrialEnabled()
  );
  const [harmonicCache, setHarmonicCache] = useState<
    Record<string, HarmonicTrackSignature>
  >(() => loadHarmonicCache());
  const [harmonicEnergyFilter, setHarmonicEnergyFilter] = useState<
    'All' | TrackEnergyLevel
  >('All');
  const [harmonicTempoFilter, setHarmonicTempoFilter] = useState<
    'All' | 'downtempo' | 'midtempo' | 'uptempo'
  >('All');

  // Compact Feed Display Popover & Collapsible Filters Drawer (v2.3)
  const [feedDisplayMenuOpen, setFeedDisplayMenuOpen] = useState(false);
  const [feedFiltersExpanded, setFeedFiltersExpanded] = useState(false);
  const [artistFilterQuery, setArtistFilterQuery] = useState('');
  const feedDisplayMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!feedDisplayMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (
        feedDisplayMenuRef.current &&
        !feedDisplayMenuRef.current.contains(e.target as Node)
      ) {
        setFeedDisplayMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFeedDisplayMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [feedDisplayMenuOpen]);

  // Ephemeral Constellation Listening Rooms (2h auto-expiring, <25 KB peak)
  const [constellationRooms, setConstellationRooms] = useState<
    ConstellationRoomSummary[]
  >([]);
  const [activeRoom, setActiveRoom] = useState<ConstellationRoomState | null>(
    null
  );
  const [activeRoomPasscode, setActiveRoomPasscode] = useState<string | null>(
    null
  );
  const lastRoomQueueTokenRef = useRef<string>('');

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshAllData = useCallback(async (activeBackend: MusicBackend) => {
    const [
      session,
      loadedTracks,
      loadedPlaylists,
      loadedPosts,
      loadedRequests,
      loadedPatchNotes,
      loadedGlobalHub,
      loadedUserAvatars,
      loadedProfiles,
    ] = await Promise.all([
      activeBackend.getCurrentSession(),
      activeBackend.listTracks(),
      activeBackend.listPlaylists(),
      activeBackend.listCommunityPosts(),
      activeBackend.listMusicRequests(),
      activeBackend.listPatchNotes(),
      activeBackend.getGlobalStreamHub(),
      activeBackend.listUserAvatars(),
      activeBackend.listPublicUserProfiles(),
    ]);
    const user = session?.user ?? null;
    setCurrentUser(user);
    setTracks(loadedTracks);
    setPlaylists(loadedPlaylists);
    setPosts(loadedPosts);
    setRequests(loadedRequests);
    setPatchNotes(loadedPatchNotes);
    setGlobalStreamHub(loadedGlobalHub);
    setGlobalStreamQueue({
      queueTrackIds: loadedGlobalHub.queueTrackIds,
      startedAtMs: loadedGlobalHub.startedAtMs,
      updatedBy: loadedGlobalHub.updatedBy,
      updatedAt: loadedGlobalHub.updatedAt,
    });
    setUserAvatars(loadedUserAvatars);
    setPublicProfiles(loadedProfiles);

    // Merge account cloud-synced favourites with local browser favourites
    if (user && Array.isArray(user.favouriteTrackIds)) {
      const localFavs = loadClientFavourites();
      const merged = new Set<string>([
        ...Array.from(localFavs),
        ...user.favouriteTrackIds,
      ]);
      saveClientFavourites(merged);
      setFavouriteTrackIds(merged);
      if (merged.size > user.favouriteTrackIds.length) {
        activeBackend
          .syncUserFavourites(Array.from(merged))
          .catch(() => {});
      }
    }

    const prefs = loadPersonalStreamPrefs(user?.id ?? null);
    setDisabledTrackIds(new Set(prefs.disabledTrackIds));

    setSelectedTrackIds((prev) => {
      if (prev.size === 0) return prev;
      const validSet = new Set(loadedTracks.map((t) => t.id));
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validSet.has(id)) next.add(id);
      });
      return next;
    });

    setQueueIds((prev) =>
      prev.length > 0
        ? prev.filter((id) => loadedTracks.some((t) => t.id === id))
        : loadedTracks.map((t) => t.id)
    );
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const savedDev = sessionStorage.getItem('astral_dev_passcode_session');
        if (savedDev) {
          const valid = await verifyDeveloperPasscode(savedDev);
          if (!valid && mounted) {
            sessionStorage.removeItem('astral_dev_passcode_session');
            setDevPasscode(null);
          }
        }

        const [{ backend: initialized, localHelper: helper }, offset] =
          await Promise.all([initializeBackend(), calibrateServerClockOffsetMs()]);

        if (!mounted) return;
        setClockOffsetMs(offset);
        setBackend(initialized);
        setLocalHelper(helper);
        await refreshAllData(initialized);
      } catch (err) {
        if (mounted) {
          pushToast(
            err instanceof Error ? err.message : 'Failed to initialize music sanctuary.',
            'error'
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [pushToast, refreshAllData]);

  // Reset pagination page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    selectedGenre,
    selectedArtist,
    selectedSubGenres,
    subGenreMatchMode,
    onlyUntaggedSubGenres,
    uploaderFilter,
    onlyFavouritesFilter,
    activeTab,
    pageSize,
  ]);

  // Poll Global Stream Hub + send listener presence heartbeat when on Streams/Home or tuned in
  useEffect(() => {
    if (!backend) return;
    const isTunedInGlobal = streamMode === 'global-synced' && isPlaying;
    if (
      !isTunedInGlobal &&
      activeTab !== 'streams' &&
      activeTab !== 'home'
    ) {
      return;
    }

    const syncHubAndHeartbeat = async () => {
      try {
        const latestHub =
          isTunedInGlobal || activeTab === 'streams'
            ? await backend.heartbeatGlobalStreamListener({
                clientId: stargazerClientId,
                username: currentUser?.username || null,
                avatarUrl: currentUser?.avatarUrl || null,
                tunedIn: isTunedInGlobal,
              })
            : await backend.getGlobalStreamHub();

        setGlobalStreamHub(latestHub);
        setGlobalStreamQueue((prev) => {
          if (
            prev &&
            prev.updatedAt === latestHub.updatedAt &&
            prev.startedAtMs === latestHub.startedAtMs &&
            prev.queueTrackIds.length === latestHub.queueTrackIds.length
          ) {
            return prev;
          }
          return {
            queueTrackIds: latestHub.queueTrackIds,
            startedAtMs: latestHub.startedAtMs,
            updatedBy: latestHub.updatedBy,
            updatedAt: latestHub.updatedAt,
          };
        });
      } catch {
        // ignore transient network errors
      }
    };

    syncHubAndHeartbeat();
    const timer = window.setInterval(syncHubAndHeartbeat, 4000);
    return () => window.clearInterval(timer);
  }, [
    backend,
    streamMode,
    isPlaying,
    activeTab,
    stargazerClientId,
    currentUser?.username,
    currentUser?.avatarUrl,
  ]);

  // Keep Global Synced Galaxy Stream locked in step across track boundaries & Dev forced-queue jumps for all tuned-in users
  useEffect(() => {
    if (streamMode !== 'global-synced' || !isPlaying || tracks.length === 0) return;

    const syncTick = () => {
      const snap = computeGlobalSyncedStreamState(
        tracks,
        Date.now() + clockOffsetMs,
        globalStreamQueue
      );
      if (!snap) {
        setIsPlaying(false);
        setStreamMode('none');
        return;
      }
      const queueToken = `${globalStreamQueue?.startedAtMs || 0}:${snap.currentTrack.id}`;
      if (
        snap.currentTrack.id !== currentTrackId ||
        lastGlobalQueueTokenRef.current !== queueToken
      ) {
        lastGlobalQueueTokenRef.current = queueToken;
        setCurrentTrackId(snap.currentTrack.id);
        setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
      }
    };

    syncTick();
    const interval = window.setInterval(syncTick, 400);
    return () => window.clearInterval(interval);
  }, [streamMode, isPlaying, tracks, clockOffsetMs, currentTrackId, globalStreamQueue]);

  // Apply Sanctuary Theme CSS variables on change
  useEffect(() => {
    applySanctuaryThemeToDom(sanctuaryThemeId);
  }, [sanctuaryThemeId]);

  const handleSelectSanctuaryTheme = useCallback(
    (nextTheme: SanctuaryThemeId) => {
      setSanctuaryThemeId(nextTheme);
      applySanctuaryThemeToDom(nextTheme);
    },
    []
  );

  const handleToggleStarfieldReactive = useCallback((enabled: boolean) => {
    setStarfieldReactive(enabled);
    saveStarfieldReactivity(enabled);
  }, []);

  // Offline Starlight Vault handlers (100% browser Cache Storage on user's device, 0 cloud storage)
  const handleToggleOfflineVaultTrack = useCallback(
    async (track: Track) => {
      const alreadyCached = Boolean(offlineManifest.entries[track.id]);
      setOfflineBusyTrackIds((prev) => new Set(prev).add(track.id));
      try {
        if (alreadyCached) {
          const next = await removeTrackFromOfflineVault(track.id);
          setOfflineManifest(next);
          pushToast(`Removed "${track.title}" from Offline Starlight Vault.`);
        } else {
          const next = await cacheTrackInOfflineVault(track);
          setOfflineManifest(next);
          pushToast(
            `Saved "${track.title}" to your device's Offline Starlight Vault!`
          );
        }
      } catch (err) {
        pushToast(
          err instanceof Error
            ? err.message
            : 'Could not update Offline Starlight Vault.',
          'error'
        );
      } finally {
        setOfflineBusyTrackIds((prev) => {
          const copy = new Set(prev);
          copy.delete(track.id);
          return copy;
        });
      }
    },
    [offlineManifest.entries, pushToast]
  );

  const handleCachePlaylistOffline = useCallback(
    async (playlist: Playlist) => {
      const playlistTracks = playlist.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      const uncached = playlistTracks.filter(
        (t) => !offlineManifest.entries[t.id]
      );
      if (uncached.length === 0) {
        pushToast(
          `All ${playlistTracks.length} songs in "${playlist.name}" are already saved offline!`
        );
        return;
      }
      pushToast(
        `Caching ${uncached.length} song${
          uncached.length === 1 ? '' : 's'
        } from "${playlist.name}" to your device...`
      );
      const latest = await cacheTracksBatchInOfflineVault(uncached);
      setOfflineManifest(latest);
      pushToast(`Saved "${playlist.name}" into your Offline Starlight Vault!`);
    },
    [tracks, offlineManifest.entries, pushToast]
  );

  const handleClearOfflineVault = useCallback(async () => {
    const empty = await clearEntireOfflineVault();
    setOfflineManifest(empty);
    pushToast('Cleared all cached songs from your device Offline Vault.');
  }, [pushToast]);

  // Trial 5: Toggle + client-side harmonic analysis + Harmonic DJ Mix queue ordering
  const handleToggleHarmonicTrial = useCallback(
    (enabled: boolean) => {
      setHarmonicTrialEnabled(enabled);
      saveHarmonicTrialEnabled(enabled);
      if (!enabled) {
        setHarmonicEnergyFilter('All');
        setHarmonicTempoFilter('All');
      }
      pushToast(
        enabled
          ? 'Auto-BPM, Camelot Key & Harmonic DJ Flow enabled!'
          : 'Auto-BPM & Key paused.'
      );
    },
    [pushToast]
  );

  const handleApplyHarmonicMixOrder = useCallback(() => {
    const anchorTrack = tracks.find((t) => t.id === currentTrackId) || null;
    if (upNextQueueIds.length > 1) {
      const pool = upNextQueueIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      const ordered = sortTracksByHarmonicFlow(pool, harmonicCache, anchorTrack);
      setUpNextQueueIds(ordered.map((t) => t.id));
      pushToast(
        `Harmonic DJ Mix: Ordered ${ordered.length} Play-Next songs by Camelot key & BPM!`
      );
      return;
    }

    const baseIds = queueIds.length > 1 ? queueIds : tracks.map((t) => t.id);
    if (baseIds.length < 2) return;
    const otherTracks = baseIds
      .filter((id) => id !== currentTrackId)
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    const orderedOthers = sortTracksByHarmonicFlow(
      otherTracks,
      harmonicCache,
      anchorTrack
    );
    const nextQueue = currentTrackId
      ? [currentTrackId, ...orderedOthers.map((t) => t.id)]
      : orderedOthers.map((t) => t.id);
    setQueueIds(nextQueue);
    setShuffle(false);
    pushToast(
      `Harmonic DJ Mix: Ordered ${nextQueue.length} upcoming songs for seamless Camelot & BPM transitions!`
    );
  }, [tracks, currentTrackId, upNextQueueIds, queueIds, harmonicCache, pushToast]);

  // Poll Ephemeral Constellation Rooms directory + active room sync
  useEffect(() => {
    if (!backend) return;
    const shouldPollRooms =
      activeTab === 'streams' || Boolean(activeRoom);
    if (!shouldPollRooms) return;

    let cancelled = false;
    const pollRooms = async () => {
      try {
        if (activeTab === 'streams') {
          const list = await backend.listPublicConstellationRooms();
          if (!cancelled) setConstellationRooms(list);
        }
        if (activeRoom) {
          const updatedRoom = await backend.heartbeatConstellationRoom({
            slug: activeRoom.slug,
            clientId: stargazerClientId,
            guestName: currentUser?.username || null,
            tunedIn: streamMode === 'constellation-room' && isPlaying,
            accessCode: activeRoomPasscode,
          });
          if (!cancelled) {
            setActiveRoom(updatedRoom);
          }
        }
      } catch {
        // ignore transient polling errors
      }
    };

    void pollRooms();
    const timer = window.setInterval(pollRooms, 3500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    backend,
    activeTab,
    activeRoom?.slug,
    activeRoomPasscode,
    stargazerClientId,
    currentUser?.username,
    currentUser?.avatarUrl,
    streamMode,
    isPlaying,
  ]);

  // Keep Constellation Room playback locked in sync across participants
  useEffect(() => {
    if (
      streamMode !== 'constellation-room' ||
      !activeRoom ||
      tracks.length === 0
    ) {
      return;
    }

    if (activeRoom.isPaused) {
      if (isPlaying) setIsPlaying(false);
      return;
    }

    if (!isPlaying) return;

    const syncRoomTick = () => {
      const snap = computeConstellationRoomSnapshot(
        tracks,
        activeRoom,
        Date.now() + clockOffsetMs
      );
      if (!snap) {
        setIsPlaying(false);
        return;
      }
      const roomToken = `${activeRoom.slug}:${activeRoom.startedAtMs}:${snap.currentTrack.id}`;
      if (
        snap.currentTrack.id !== currentTrackId ||
        lastRoomQueueTokenRef.current !== roomToken
      ) {
        lastRoomQueueTokenRef.current = roomToken;
        setCurrentTrackId(snap.currentTrack.id);
        setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
      }
    };

    syncRoomTick();
    const timer = window.setInterval(syncRoomTick, 450);
    return () => window.clearInterval(timer);
  }, [streamMode, activeRoom, isPlaying, tracks, clockOffsetMs, currentTrackId]);

  const handleTuneInConstellationRoom = useCallback(
    (roomArg?: ConstellationRoomState | null) => {
      const targetRoom = roomArg || activeRoom;
      if (!targetRoom) return;
      const snap = computeConstellationRoomSnapshot(
        tracks,
        targetRoom,
        Date.now() + clockOffsetMs
      );
      if (!snap) {
        pushToast('Add at least one song to the room queue first!', 'error');
        return;
      }
      lastRoomQueueTokenRef.current = `${targetRoom.slug}:${targetRoom.startedAtMs}:${snap.currentTrack.id}`;
      setStreamMode('constellation-room');
      setCurrentTrackId(snap.currentTrack.id);
      setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
      setIsPlaying(!targetRoom.isPaused);
    },
    [activeRoom, tracks, clockOffsetMs, pushToast]
  );

  const handleCreateOrSaveConstellationRoom = useCallback(
    async (input: SaveConstellationRoomInput): Promise<void> => {
      if (!backend) throw new Error('Backend not ready.');
      const saved = await backend.saveConstellationRoom(input);
      setActiveRoom(saved);
      if (input.accessCode !== undefined && input.accessCode !== null) {
        setActiveRoomPasscode(input.accessCode);
      }
      const list = await backend
        .listPublicConstellationRooms()
        .catch(() => []);
      setConstellationRooms(list);
      handleTuneInConstellationRoom(saved);
      pushToast(`Constellation Room "${saved.name}" is live!`);
    },
    [backend, handleTuneInConstellationRoom, pushToast]
  );

  const handleJoinConstellationRoom = useCallback(
    async (slug: string, accessCode?: string): Promise<void> => {
      if (!backend) return;
      const room = await backend.heartbeatConstellationRoom({
        slug,
        clientId: stargazerClientId,
        accessCode: accessCode ?? null,
        guestName: currentUser?.username || null,
        tunedIn: true,
      });
      setActiveRoom(room);
      setActiveRoomPasscode(accessCode ?? null);
      handleTuneInConstellationRoom(room);
      pushToast(`Joined Constellation Room "${room.name}"!`);
    },
    [
      backend,
      stargazerClientId,
      currentUser?.username,
      handleTuneInConstellationRoom,
      pushToast,
    ]
  );

  const handleLeaveConstellationRoom = useCallback(async () => {
    const leavingSlug = activeRoom?.slug;
    const leavingCode = activeRoomPasscode;
    setActiveRoom(null);
    setActiveRoomPasscode(null);
    if (streamMode === 'constellation-room') {
      setIsPlaying(false);
      setStreamMode('none');
    }
    if (backend && leavingSlug) {
      await backend
        .heartbeatConstellationRoom({
          slug: leavingSlug,
          clientId: stargazerClientId,
          accessCode: leavingCode,
          leaving: true,
        })
        .catch(() => {});
    }
  }, [
    activeRoom?.slug,
    activeRoomPasscode,
    streamMode,
    backend,
    stargazerClientId,
  ]);

  const handleUpdateConstellationRoomPlayback = useCallback(
    async (changes: {
      queueTrackIds?: string[];
      startedAtMs?: number;
      isPaused?: boolean;
      pausedOffsetSec?: number;
      allowGuestDj?: boolean;
    }) => {
      if (!backend || !activeRoom) return;
      const updated = await backend.updateConstellationRoomPlayback({
        slug: activeRoom.slug,
        clientId: stargazerClientId,
        accessCode: activeRoomPasscode,
        devPasscode: devPasscode || undefined,
        ...changes,
      });
      setActiveRoom(updated);
    },
    [backend, activeRoom, stargazerClientId, activeRoomPasscode, devPasscode]
  );

  const handlePostConstellationRoomChat = useCallback(
    async (body: string, guestName?: string) => {
      if (!backend || !activeRoom) return;
      const updated = await backend.postConstellationRoomChat({
        slug: activeRoom.slug,
        clientId: stargazerClientId,
        body,
        guestName: currentUser?.username || guestName?.trim() || 'Stargazer',
        accessCode: activeRoomPasscode,
      });
      setActiveRoom(updated);
    },
    [backend, activeRoom, stargazerClientId, currentUser, activeRoomPasscode]
  );

  const handleSendConstellationRoomReaction = useCallback(
    async (emoji: string) => {
      if (!backend || !activeRoom) return;
      const updated = await backend.sendConstellationRoomReaction({
        slug: activeRoom.slug,
        clientId: stargazerClientId,
        emoji,
        username: currentUser?.username || 'Stargazer',
        accessCode: activeRoomPasscode,
      });
      setActiveRoom(updated);
    },
    [backend, activeRoom, stargazerClientId, currentUser, activeRoomPasscode]
  );

  const handleCloseConstellationRoom = useCallback(
    async (slug: string) => {
      if (!backend) return;
      await backend.dissolveConstellationRoom({
        slug,
        clientId: stargazerClientId,
        devPasscode: devPasscode || undefined,
      });
      if (activeRoom?.slug === slug) {
        setActiveRoom(null);
        setActiveRoomPasscode(null);
        if (streamMode === 'constellation-room') {
          setIsPlaying(false);
          setStreamMode('none');
        }
      }
      setConstellationRooms(await backend.listPublicConstellationRooms());
      pushToast('Constellation Room closed.');
    },
    [
      backend,
      stargazerClientId,
      devPasscode,
      activeRoom?.slug,
      streamMode,
      pushToast,
    ]
  );

  // Client + Cloud-Synced Favourite toggle
  const handleToggleFavourite = useCallback(
    (trackId: string) => {
      setFavouriteTrackIds((prev) => {
        const next = new Set(prev);
        const added = !next.has(trackId);
        if (added) next.add(trackId);
        else next.delete(trackId);
        saveClientFavourites(next);
        if (backend && currentUser) {
          backend.syncUserFavourites(Array.from(next)).catch(() => {});
        }
        pushToast(
          added
            ? currentUser
              ? 'Saved to your Cloud & Browser Favourites!'
              : 'Saved to your browser Favourites!'
            : 'Removed from Favourites.'
        );
        return next;
      });
    },
    [pushToast, backend, currentUser]
  );

  // Update own Stargazer Bio & Pinned Signature Song
  const handleUpdateOwnProfile = useCallback(
    async (input: UpdateUserProfileInput) => {
      if (!backend || !currentUser) return;
      const updatedUser = await backend.updateUserProfile(input);
      setCurrentUser(updatedUser);
      setPublicProfiles(await backend.listPublicUserProfiles());
      pushToast('Updated your Stargazer Profile!');
    },
    [backend, currentUser, pushToast]
  );

  // Global Stream Hub handlers (Chat, Reactions, Democracy Vote)
  const applyHubUpdate = useCallback((hub: GlobalStreamHubState) => {
    setGlobalStreamHub(hub);
    setGlobalStreamQueue({
      queueTrackIds: hub.queueTrackIds,
      startedAtMs: hub.startedAtMs,
      updatedBy: hub.updatedBy,
      updatedAt: hub.updatedAt,
    });
  }, []);

  const handlePostStreamChat = useCallback(
    async (body: string, guestName?: string) => {
      if (!backend) return;
      try {
        const hub = await backend.postGlobalStreamChat({
          clientId: stargazerClientId,
          body,
          guestName,
        });
        applyHubUpdate(hub);
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Could not send chat message.',
          'error'
        );
      }
    },
    [backend, stargazerClientId, applyHubUpdate, pushToast]
  );

  const handleDeleteStreamChat = useCallback(
    async (messageId: string | null, clearAll?: boolean) => {
      if (!backend) return;
      try {
        const hub = await backend.deleteGlobalStreamChatMessage(messageId, {
          devPasscode: devPasscode || undefined,
          clearAll,
        });
        applyHubUpdate(hub);
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Could not delete message.',
          'error'
        );
      }
    },
    [backend, devPasscode, applyHubUpdate, pushToast]
  );

  const handleSendStreamReaction = useCallback(
    async (emoji: string) => {
      if (!backend) return;
      try {
        const hub = await backend.sendGlobalStreamReaction({
          clientId: stargazerClientId,
          emoji,
          username: currentUser?.username || null,
        });
        applyHubUpdate(hub);
      } catch {
        // ignore transient reaction failure
      }
    },
    [backend, stargazerClientId, currentUser?.username, applyHubUpdate]
  );

  const handleVoteNextStreamSong = useCallback(
    async (roundKey: string, trackId: string) => {
      if (!backend) return;
      try {
        const hub = await backend.voteGlobalStreamNextSong({
          clientId: stargazerClientId,
          roundKey,
          trackId,
        });
        applyHubUpdate(hub);
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Could not register vote.',
          'error'
        );
      }
    },
    [backend, stargazerClientId, applyHubUpdate, pushToast]
  );

  const handlePromoteStreamDemocracyWinner = useCallback(
    async (input: {
      roundKey: string;
      currentTrackId: string;
      currentStartedAtMs: number;
      candidateIds: string[];
    }) => {
      if (!backend) return;
      try {
        const hub = await backend.promoteGlobalStreamDemocracyWinner(input);
        applyHubUpdate(hub);
      } catch {
        // ignore
      }
    },
    [backend, applyHubUpdate]
  );

  // Up-Next Priority Queue handlers
  const handlePlayNext = useCallback(
    (track: Track) => {
      setUpNextQueueIds((prev) => [track.id, ...prev.slice(0, 99)]);
      pushToast(`Queued "${track.title}" to play next!`);
    },
    [pushToast]
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      setUpNextQueueIds((prev) => [...prev.slice(0, 99), track.id]);
      pushToast(`Added "${track.title}" to Up-Next Queue!`);
    },
    [pushToast]
  );

  const handleJumpToQueuedIndex = useCallback(
    (index: number) => {
      setUpNextQueueIds((prev) => {
        const targetId = prev[index];
        if (!targetId) return prev;
        setStreamMode('none');
        setCurrentTrackId(targetId);
        setIsPlaying(true);
        return prev.filter((_, idx) => idx !== index);
      });
    },
    []
  );

  const handleMoveQueuedItem = useCallback(
    (index: number, direction: -1 | 1) => {
      setUpNextQueueIds((prev) => {
        const nextIdx = index + direction;
        if (nextIdx < 0 || nextIdx >= prev.length) return prev;
        const copy = [...prev];
        const [moved] = copy.splice(index, 1);
        copy.splice(nextIdx, 0, moved);
        return copy;
      });
    },
    []
  );

  const handleRemoveQueuedIndex = useCallback((index: number) => {
    setUpNextQueueIds((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const handleClearQueue = useCallback(() => {
    setUpNextQueueIds([]);
    pushToast('Cleared Up-Next Queue.');
  }, [pushToast]);

  // Files per row handler
  const handleChangeFilesPerRow = (cols: FilesPerRowOption) => {
    setFilesPerRow(cols);
    saveFilesPerRow(cols);
  };

  // Auth handlers
  const handleRegister = async (username: string, password: string) => {
    if (!backend) return;
    const session = await backend.register(username, password);
    setCurrentUser(session.user);
    if (favouriteTrackIds.size > 0) {
      backend.syncUserFavourites(Array.from(favouriteTrackIds)).catch(() => {});
    }
    await refreshAllData(backend);
    pushToast(`Welcome to the cosmos, @${session.user.username}!`);
  };

  const handleLogin = async (username: string, password: string) => {
    if (!backend) return;
    const session = await backend.login(username, password);
    setCurrentUser(session.user);
    if (session.user.favouriteTrackIds?.length) {
      setFavouriteTrackIds((prev) => {
        const merged = new Set([
          ...Array.from(prev),
          ...(session.user.favouriteTrackIds || []),
        ]);
        saveClientFavourites(merged);
        backend.syncUserFavourites(Array.from(merged)).catch(() => {});
        return merged;
      });
    } else if (favouriteTrackIds.size > 0) {
      backend.syncUserFavourites(Array.from(favouriteTrackIds)).catch(() => {});
    }
    await refreshAllData(backend);
    pushToast(`Signed in as @${session.user.username}`);
  };

  const handleLogout = async () => {
    if (!backend) return;
    await backend.logout();
    setCurrentUser(null);
    setDevPasscode(null);
    setRegisteredUsers([]);
    setStorageStats(null);
    if (activeTab === 'my-uploads') setActiveTab('discover');
    await refreshAllData(backend);
    pushToast('Signed out.');
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ) => {
    if (!backend || !currentUser) {
      throw new Error('Please sign in to change your password.');
    }
    await backend.changePassword(currentPassword, newPassword);
    pushToast(`Password updated for @${currentUser.username}!`);
  };

  const handleDeleteOwnAccount = async () => {
    if (!backend || !currentUser) {
      throw new Error('Please sign in to delete your account.');
    }
    const deletedUsername = currentUser.username;
    await backend.deleteOwnAccount();
    setCurrentUser(null);
    setDevPasscode(null);
    setRegisteredUsers([]);
    setStorageStats(null);
    setActiveProfileUsername(null);
    if (
      uploaderFilter &&
      uploaderFilter.toLowerCase() === deletedUsername.toLowerCase()
    ) {
      setUploaderFilter(null);
    }
    if (activeTab === 'my-uploads') {
      setActiveTab('discover');
    }

    const [nextTracks, nextPlaylists, nextPosts, nextRequests, nextProfiles, nextAvatars] =
      await Promise.all([
        backend.listTracks(),
        backend.listPlaylists(),
        backend.listCommunityPosts(),
        backend.listMusicRequests(),
        backend.listPublicUserProfiles(),
        backend.listUserAvatars(),
      ]);

    setTracks(nextTracks);
    setPlaylists(nextPlaylists);
    setPosts(nextPosts);
    setRequests(nextRequests);
    setPublicProfiles(nextProfiles);
    setUserAvatars(nextAvatars);

    const remainingIds = new Set(nextTracks.map((t) => t.id));
    setSelectedTrackIds((prev) => {
      const filtered = new Set<string>();
      prev.forEach((id) => {
        if (remainingIds.has(id)) filtered.add(id);
      });
      return filtered;
    });
    setQueueIds((prev) => prev.filter((id) => remainingIds.has(id)));
    if (currentTrackId && !remainingIds.has(currentTrackId)) {
      const fallback = nextTracks[0] || null;
      setCurrentTrackId(fallback ? fallback.id : null);
      if (!fallback) setIsPlaying(false);
    }

    pushToast(`Account @${deletedUsername} has been permanently deleted.`);
  };

  const handleSaveProfilePicture = async (input: UpdateProfilePictureInput) => {
    if (!backend || !currentUser) return;
    const updatedUser = await backend.updateProfilePicture(input);
    setCurrentUser(updatedUser);
    setUserAvatars((prev) => {
      const next = { ...prev };
      const key = updatedUser.username.toLowerCase();
      if (updatedUser.avatarUrl) {
        next[key] = updatedUser.avatarUrl;
      } else {
        delete next[key];
      }
      return next;
    });
    setRegisteredUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    pushToast(
      input.removeAvatar
        ? 'Removed custom profile picture.'
        : `Updated profile picture for @${updatedUser.username}!`
    );
  };

  const resolvedUserAvatars = useMemo(() => {
    if (!currentUser) return userAvatars;
    const next = { ...userAvatars };
    const key = currentUser.username.toLowerCase();
    if (currentUser.avatarUrl) {
      next[key] = currentUser.avatarUrl;
    } else {
      delete next[key];
    }
    return next;
  }, [userAvatars, currentUser]);

  // Batch & Folder Upload handler
  const handleUploadBatch = async (
    inputs: UploadTrackInput[],
    options?: BatchUploadOptions,
    onProgress?: (completed: number, total: number, currentTitle: string) => void
  ) => {
    if (!backend || inputs.length === 0) return;

    const uploadedTracks: Track[] = [];
    for (let i = 0; i < inputs.length; i++) {
      onProgress?.(i, inputs.length, inputs[i].title);
      const created = await backend.uploadTrack(inputs[i]);
      uploadedTracks.push(created);
    }

    if (options?.createPlaylistName && uploadedTracks.length > 0) {
      await backend.createPlaylist({
        name: options.createPlaylistName,
        description: `Uploaded music collection (${uploadedTracks.length} tracks)`,
        isPublic: true,
        initialTrackIds: uploadedTracks.map((t) => t.id),
      });
    }

    if (options?.fulfillRequestId && uploadedTracks.length > 0) {
      await backend
        .fulfillMusicRequest(options.fulfillRequestId, uploadedTracks[0].id)
        .catch(() => {});
    }

    const [nextTracks, nextPlaylists, nextRequests] = await Promise.all([
      backend.listTracks(),
      backend.listPlaylists(),
      backend.listMusicRequests(),
    ]);
    setTracks(nextTracks);
    setPlaylists(nextPlaylists);
    setRequests(nextRequests);

    const newIds = uploadedTracks.map((t) => t.id);
    setStreamMode('none');
    setQueueIds([
      ...newIds,
      ...nextTracks.map((t) => t.id).filter((id) => !newIds.includes(id)),
    ]);
    setCurrentTrackId(uploadedTracks[0].id);
    setIsPlaying(true);

    const savedSuffix =
      options?.savedBytesTotal && options.savedBytesTotal > 16 * 1024
        ? ` (MP3 compression saved ${(options.savedBytesTotal / (1024 * 1024)).toFixed(2)} MB!)`
        : '';

    if (uploadedTracks.length === 1) {
      pushToast(`Uploaded "${uploadedTracks[0].title}"!${savedSuffix}`);
    } else if (options?.createPlaylistName) {
      pushToast(
        `Uploaded ${uploadedTracks.length} tracks & created playlist "${options.createPlaylistName}"!${savedSuffix}`
      );
    } else {
      pushToast(`Uploaded all ${uploadedTracks.length} music tracks!${savedSuffix}`);
    }
  };

  // Edit Track handler (Owner, Granted Collaborator, or Developer Mode)
  const handleSaveTrackEdit = async (
    trackId: string,
    input: UpdateTrackInput,
    asDevMode: boolean,
    customToast?: string
  ): Promise<Track> => {
    if (!backend) throw new Error('Backend not ready.');
    const needsDevPasscode =
      Boolean(devPasscode) &&
      (asDevMode || typeof input.excludeFromGlobalStream === 'boolean');
    const updated = await backend.updateTrack(
      trackId,
      input,
      needsDevPasscode && devPasscode ? { devPasscode } : undefined
    );
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
    setEditingTarget((prev) =>
      prev && prev.track.id === trackId ? { ...prev, track: updated } : prev
    );
    if (input.audioFile || input.coverFile || input.removeCover) {
      handleRefreshStorageStats().catch(() => {});
    }
    pushToast(
      customToast ||
        (asDevMode
          ? `Developer Mode: Updated "${updated.title}"`
          : `Updated "${updated.title}"!`)
    );
    return updated;
  };

  // Apply default edit permissions across all existing uploads by current user
  const handleApplyPermissionsToAllMyUploads = async (
    cfg: DefaultEditPermissionConfig
  ) => {
    if (!backend || !currentUser) return;
    const mine = tracks.filter((t) => t.uploaderId === currentUser.id);
    for (const tr of mine) {
      await backend.updateTrack(tr.id, {
        title: tr.title,
        artist: tr.artist,
        genre: tr.genre,
        description: tr.description,
        allowedEditors: cfg.defaultAllowedEditors,
        allowAnyoneToEdit: cfg.defaultAllowAnyoneToEdit,
      });
    }
    setTracks(await backend.listTracks());
    pushToast(`Updated edit permissions across ${mine.length} uploaded tracks!`);
  };

  // Vote handler
  const handleVote = async (trackId: string, nextVote: VoteValue) => {
    if (!backend) return;
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }
    try {
      const updated = await backend.voteTrack(trackId, nextVote);
      setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update vote.', 'error');
    }
  };

  // Delete handlers (strict separation of own-delete vs developer-mode-delete)
  const cleanupDeletedTrackState = (trackId: string, remaining: Track[]) => {
    setTracks(remaining);
    setSelectedTrackIds((prev) => {
      if (!prev.has(trackId)) return prev;
      const next = new Set(prev);
      next.delete(trackId);
      return next;
    });
    setQueueIds((prev) => prev.filter((id) => id !== trackId));
    if (currentTrackId === trackId) {
      const nextTrack = remaining[0] || null;
      setCurrentTrackId(nextTrack ? nextTrack.id : null);
      if (!nextTrack) setIsPlaying(false);
    }
  };

  const handleDeleteOwnTrack = async (trackId: string) => {
    if (!backend) return;
    try {
      await backend.deleteTrack(trackId);
      const [nextTracks, nextPlaylists] = await Promise.all([
        backend.listTracks(),
        backend.listPlaylists(),
      ]);
      cleanupDeletedTrackState(trackId, nextTracks);
      setPlaylists(nextPlaylists);
      pushToast('Your uploaded music track was deleted.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleDeleteAsDeveloper = async (trackId: string) => {
    if (!backend || !isDevMode) return;
    try {
      await backend.deleteTrack(
        trackId,
        devPasscode ? { devPasscode } : undefined
      );
      const [nextTracks, nextPlaylists] = await Promise.all([
        backend.listTracks(),
        backend.listPlaylists(),
      ]);
      cleanupDeletedTrackState(trackId, nextTracks);
      setPlaylists(nextPlaylists);
      pushToast('Developer Mode: Track deleted from the page.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Developer delete failed.', 'error');
    }
  };

  const handleToggleGlobalStreamExclusionAsDev = async (targetTrack: Track) => {
    if (!backend || !isDevMode) return;
    const nextExclude = !targetTrack.excludeFromGlobalStream;
    try {
      const updated = await backend.updateTrack(
        targetTrack.id,
        {
          title: targetTrack.title,
          artist: targetTrack.artist,
          genre: targetTrack.genre,
          description: targetTrack.description,
          excludeFromGlobalStream: nextExclude,
        },
        devPasscode ? { devPasscode } : undefined
      );
      setTracks((prev) =>
        prev.map((t) => (t.id === targetTrack.id ? updated : t))
      );
      setEditingTarget((prev) =>
        prev && prev.track.id === targetTrack.id
          ? { ...prev, track: updated }
          : prev
      );
      pushToast(
        nextExclude
          ? `Developer Mode: "${updated.title}" will never appear on the Global Stream.`
          : `Developer Mode: "${updated.title}" restored to the Global Stream.`
      );
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : 'Could not update Global Stream visibility.',
        'error'
      );
    }
  };

  const handleDeleteUserAsDeveloper = async (targetUser: User) => {
    if (!backend || !isDevMode) return;
    try {
      await backend.deleteRegisteredUser(
        targetUser.id,
        devPasscode || undefined
      );

      if (currentUser?.id === targetUser.id) {
        setCurrentUser(null);
        setDevPasscode(null);
        if (activeTab === 'my-uploads') {
          setActiveTab('discover');
        }
      }
      if (
        uploaderFilter &&
        uploaderFilter.toLowerCase() === targetUser.username.toLowerCase()
      ) {
        setUploaderFilter(null);
      }

      const [nextTracks, nextPlaylists, nextPosts, nextRequests] =
        await Promise.all([
          backend.listTracks(),
          backend.listPlaylists(),
          backend.listCommunityPosts(),
          backend.listMusicRequests(),
        ]);

      setTracks(nextTracks);
      setPlaylists(nextPlaylists);
      setPosts(nextPosts);
      setRequests(nextRequests);
      setRegisteredUsers((prev) => prev.filter((u) => u.id !== targetUser.id));

      const remainingIds = new Set(nextTracks.map((t) => t.id));
      setSelectedTrackIds((prev) => {
        const filtered = new Set<string>();
        prev.forEach((id) => {
          if (remainingIds.has(id)) filtered.add(id);
        });
        return filtered;
      });
      setQueueIds((prev) => prev.filter((id) => remainingIds.has(id)));
      if (currentTrackId && !remainingIds.has(currentTrackId)) {
        const fallback = nextTracks[0] || null;
        setCurrentTrackId(fallback ? fallback.id : null);
        if (!fallback) setIsPlaying(false);
      }

      handleRefreshStorageStats().catch(() => {});
      pushToast(`Deleted account @${targetUser.username} and reclaimed storage.`);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not delete user account.',
        'error'
      );
    }
  };

  // Developer Mode unlock / lock / registered users list (saved on user account across devices)
  const handleRefreshRegisteredUsers = useCallback(
    async (overridePasscode?: string) => {
      const code = overridePasscode ?? devPasscode ?? undefined;
      if (!backend || (!isDevMode && !code)) return;
      setLoadingUsers(true);
      try {
        const list = await backend.listRegisteredUsers(code);
        setRegisteredUsers(list);
      } catch {
        // ignore if locked/invalid
      } finally {
        setLoadingUsers(false);
      }
    },
    [backend, devPasscode, isDevMode]
  );

  const handleRefreshStorageStats = useCallback(
    async (overridePasscode?: string) => {
      const code = overridePasscode ?? devPasscode ?? undefined;
      if (!backend || (!isDevMode && !code)) return;
      setLoadingStorageStats(true);
      try {
        const stats = await backend.getStorageStats(code);
        setStorageStats(stats);
      } catch {
        // ignore if locked/invalid
      } finally {
        setLoadingStorageStats(false);
      }
    },
    [backend, devPasscode, isDevMode]
  );

  const handleUnlockDevMode = async (passcode: string): Promise<boolean> => {
    if (!backend || !currentUser) {
      pushToast(
        'Please sign in to your account first so Developer Mode saves across your devices.',
        'error'
      );
      return false;
    }
    const ok = await verifyDeveloperPasscode(passcode);
    if (!ok) {
      return false;
    }
    const trimmed = passcode.trim();
    const updatedUser = await backend.setAccountDeveloperMode(true, trimmed);
    setCurrentUser(updatedUser);
    setDevPasscode(trimmed);
    handleRefreshRegisteredUsers(trimmed).catch(() => {});
    handleRefreshStorageStats(trimmed).catch(() => {});
    pushToast(
      `Developer Mode unlocked & saved to @${updatedUser.username} across devices!`
    );
    return true;
  };

  const handleLockDevMode = async () => {
    if (backend && currentUser) {
      try {
        const updatedUser = await backend.setAccountDeveloperMode(false);
        setCurrentUser(updatedUser);
      } catch (err) {
        pushToast(
          err instanceof Error
            ? err.message
            : 'Could not update account Developer Mode.',
          'error'
        );
        return;
      }
    }
    setDevPasscode(null);
    setRegisteredUsers([]);
    setStorageStats(null);
    pushToast(
      currentUser
        ? `Removed Developer Mode from @${currentUser.username}.`
        : 'Developer Mode locked.'
    );
  };

  const handleRestoreStarterTracks = async () => {
    if (!localHelper || !backend) return;
    await localHelper.restoreStarterTracks();
    await refreshAllData(backend);
    pushToast('Starter cosmic galaxy tracks restored!');
  };

  const handleApplyCloudConfig = async (config: CloudConfig | null) => {
    saveCloudConfig(config);
    const { backend: reinitialized, localHelper: helper } = await initializeBackend();
    setBackend(reinitialized);
    setLocalHelper(helper);
    await refreshAllData(reinitialized);
  };

  // ================= GALAXY STREAMS HANDLERS =================
  const handleTuneInGlobalStream = useCallback(() => {
    if (tracks.length === 0) return;
    const snap = computeGlobalSyncedStreamState(
      tracks,
      Date.now() + clockOffsetMs,
      globalStreamQueue
    );
    if (!snap) {
      pushToast(
        'No tracks are currently enabled for the Global Live Stream.',
        'error'
      );
      return;
    }
    lastGlobalQueueTokenRef.current = `${globalStreamQueue?.startedAtMs || 0}:${snap.currentTrack.id}`;
    setStreamMode('global-synced');
    setShuffle(false);
    setCurrentTrackId(snap.currentTrack.id);
    setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
    setIsPlaying(true);
    pushToast(`Tuned in live: "${snap.currentTrack.title}" (synced for all listeners)`);
  }, [tracks, clockOffsetMs, globalStreamQueue, pushToast]);

  // Developer Global Stream Forced Queue & Next-Songs handlers
  const handleForcePlayNowAsDev = async (trackId: string) => {
    if (!backend || !isDevMode) return;
    try {
      const nowMs = Date.now() + clockOffsetMs;
      const payload = buildForcePlayNowQueue(
        trackId,
        tracks,
        nowMs,
        globalStreamQueue
      );
      const saved = await backend.setGlobalStreamQueue(
        payload.queueTrackIds,
        payload.startedAtMs,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      const target = tracks.find((t) => t.id === trackId);
      pushToast(
        `Global Stream: Forced "${target?.title || 'Track'}" to play live now!`
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to force Global Stream song.',
        'error'
      );
    }
  };

  const handleQueueNextTrackAsDev = async (trackId: string) => {
    if (!backend || !isDevMode) return;
    try {
      const nowMs = Date.now() + clockOffsetMs;
      const payload = buildUpdatedUpcomingGlobalQueue(
        (prev) => [trackId, ...prev],
        tracks,
        nowMs,
        globalStreamQueue
      );
      const saved = await backend.setGlobalStreamQueue(
        payload.queueTrackIds,
        payload.startedAtMs,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      const target = tracks.find((t) => t.id === trackId);
      pushToast(
        `Global Stream: Set "${target?.title || 'Track'}" to play next (+1)!`
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to queue next Global song.',
        'error'
      );
    }
  };

  const handleQueueAppendTrackAsDev = async (trackId: string) => {
    if (!backend || !isDevMode) return;
    try {
      const nowMs = Date.now() + clockOffsetMs;
      const payload = buildUpdatedUpcomingGlobalQueue(
        (prev) => [...prev, trackId],
        tracks,
        nowMs,
        globalStreamQueue
      );
      const saved = await backend.setGlobalStreamQueue(
        payload.queueTrackIds,
        payload.startedAtMs,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      const target = tracks.find((t) => t.id === trackId);
      pushToast(
        `Global Stream: Added "${target?.title || 'Track'}" to the upcoming queue!`
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to add song to Global queue.',
        'error'
      );
    }
  };

  const handleQueuePlaylistAsDev = async (
    playlist: Playlist,
    playImmediately: boolean
  ) => {
    if (!backend || !isDevMode) return;
    const validIds = playlist.trackIds.filter((id) =>
      tracks.some((t) => t.id === id)
    );
    if (validIds.length === 0) return;

    try {
      const nowMs = Date.now() + clockOffsetMs;
      const payload = playImmediately
        ? { queueTrackIds: validIds, startedAtMs: Math.round(nowMs) }
        : buildUpdatedUpcomingGlobalQueue(
            (prev) => [...prev, ...validIds],
            tracks,
            nowMs,
            globalStreamQueue
          );
      const saved = await backend.setGlobalStreamQueue(
        payload.queueTrackIds,
        payload.startedAtMs,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      pushToast(
        playImmediately
          ? `Global Stream: Now broadcasting playlist "${playlist.name}"!`
          : `Global Stream: Queued playlist "${playlist.name}" (${validIds.length} songs) next!`
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to queue playlist.',
        'error'
      );
    }
  };

  const handleReorderForcedQueueAsDev = async (
    fromIndex: number,
    toIndex: number
  ) => {
    if (!backend || !isDevMode) return;
    try {
      const nowMs = Date.now() + clockOffsetMs;
      const payload = buildUpdatedUpcomingGlobalQueue(
        (prev) => {
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= prev.length ||
            toIndex >= prev.length
          ) {
            return prev;
          }
          const copy = [...prev];
          const [moved] = copy.splice(fromIndex, 1);
          copy.splice(toIndex, 0, moved);
          return copy;
        },
        tracks,
        nowMs,
        globalStreamQueue
      );
      const saved = await backend.setGlobalStreamQueue(
        payload.queueTrackIds,
        payload.startedAtMs,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not reorder Global queue.',
        'error'
      );
    }
  };

  const handleRemoveFromForcedQueueAsDev = async (upcomingIndex: number) => {
    if (!backend || !isDevMode) return;
    try {
      const nowMs = Date.now() + clockOffsetMs;
      const payload = buildUpdatedUpcomingGlobalQueue(
        (prev) => prev.filter((_, idx) => idx !== upcomingIndex),
        tracks,
        nowMs,
        globalStreamQueue
      );
      const saved = await backend.setGlobalStreamQueue(
        payload.queueTrackIds,
        payload.startedAtMs,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      pushToast('Removed song from Global Stream forced queue.');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not update Global queue.',
        'error'
      );
    }
  };

  const handleSkipGlobalTrackAsDev = async () => {
    if (!backend || !isDevMode) return;
    try {
      const nowMs = Date.now() + clockOffsetMs;
      const snap = computeGlobalSyncedStreamState(
        tracks,
        nowMs,
        globalStreamQueue
      );
      if (!snap) return;

      let nextIds: string[];
      if (snap.forcedUpcomingTracks.length > 0) {
        nextIds = snap.forcedUpcomingTracks.map((t) => t.id);
      } else if (snap.upNextTracks.length > 0) {
        nextIds = [snap.upNextTracks[0].id];
      } else {
        nextIds = [snap.currentTrack.id];
      }

      const saved = await backend.setGlobalStreamQueue(
        nextIds,
        Math.round(nowMs),
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      pushToast('Skipped to next song on the Global Live Stream!');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not skip Global Stream track.',
        'error'
      );
    }
  };

  const handleClearForcedQueueAsDev = async () => {
    if (!backend || !isDevMode) return;
    try {
      const saved = await backend.setGlobalStreamQueue(
        [],
        0,
        devPasscode || undefined,
        currentUser?.username || 'Developer'
      );
      setGlobalStreamQueue(saved);
      pushToast('Cleared forced queue — resumed automatic Global Stream rotation.');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not clear Global queue.',
        'error'
      );
    }
  };

  const persistDisabledSet = (nextDisabled: Set<string>) => {
    setDisabledTrackIds(nextDisabled);
    savePersonalStreamPrefs(currentUser?.id ?? null, {
      disabledTrackIds: Array.from(nextDisabled),
    });
    if (streamMode === 'personal-random') {
      const activeTracks = tracks.filter((t) => !nextDisabled.has(t.id));
      if (activeTracks.length === 0) {
        setIsPlaying(false);
        setQueueIds([]);
      } else {
        const randomized = buildRandomizedTrackIds(activeTracks, currentTrackId);
        setQueueIds(randomized);
        if (currentTrackId && nextDisabled.has(currentTrackId)) {
          setCurrentTrackId(randomized[0]);
        }
      }
    }
  };

  const handleToggleTrackEnabled = (trackId: string) => {
    const next = new Set(disabledTrackIds);
    if (next.has(trackId)) next.delete(trackId);
    else next.add(trackId);
    persistDisabledSet(next);
  };

  const handleTogglePlaylistEnabled = (playlist: Playlist, enable: boolean) => {
    const next = new Set(disabledTrackIds);
    for (const id of playlist.trackIds) {
      if (enable) next.delete(id);
      else next.add(id);
    }
    persistDisabledSet(next);
    pushToast(
      enable
        ? `Enabled playlist "${playlist.name}" in your Personal Stream`
        : `Disabled playlist "${playlist.name}" in your Personal Stream`
    );
  };

  const handleToggleSubGenreEnabled = (subGenre: string, enable: boolean) => {
    const lower = subGenre.toLowerCase();
    const next = new Set(disabledTrackIds);
    for (const t of tracks) {
      if ((t.subGenres || []).some((sg) => sg.toLowerCase() === lower)) {
        if (enable) next.delete(t.id);
        else next.add(t.id);
      }
    }
    persistDisabledSet(next);
    pushToast(
      enable
        ? `Enabled #${subGenre} tracks in your Personal Stream`
        : `Disabled #${subGenre} tracks in your Personal Stream`
    );
  };

  const handleSetAllTracksEnabled = (enable: boolean) => {
    const next = enable ? new Set<string>() : new Set(tracks.map((t) => t.id));
    persistDisabledSet(next);
  };

  const handleEnableOnlyFavourites = () => {
    const nextDisabled = new Set<string>();
    tracks.forEach((t) => {
      if (!favouriteTrackIds.has(t.id)) nextDisabled.add(t.id);
    });
    persistDisabledSet(nextDisabled);
    pushToast('Enabled only your browser Favourites in Personal Stream!');
  };

  const launchPersonalStream = (isReshuffle = false) => {
    const active = tracks.filter((t) => !disabledTrackIds.has(t.id));
    if (active.length === 0) {
      pushToast('Enable at least one track or playlist to start your Personal Stream!', 'error');
      return;
    }
    const randomized = buildRandomizedTrackIds(
      active,
      isReshuffle ? currentTrackId : null
    );
    setStreamMode('personal-random');
    setShuffle(false);
    setRepeatMode('all');
    setQueueIds(randomized);
    setCurrentTrackId(randomized[0]);
    setForcedSeek({ sec: 0, token: Date.now() });
    setIsPlaying(true);
    pushToast(
      isReshuffle
        ? `Reshuffled ${active.length} active tracks in your Personal Stream!`
        : `Started Personal Galaxy Stream (${active.length} tracks randomized)`
    );
  };

  // Playlists (both owned & granted collaborator playlists)
  const editablePlaylists = useMemo(
    () =>
      playlists.filter(
        (p) => canUserEditPlaylist(p, currentUser, isDevMode).canEdit
      ),
    [playlists, currentUser, isDevMode]
  );

  const myUploadedTracks = useMemo(
    () =>
      currentUser ? tracks.filter((t) => t.uploaderId === currentUser.id) : [],
    [tracks, currentUser]
  );

  const handleToggleSelectTrack = (trackId: string) => {
    setSelectedTrackIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const selectedTracksList = useMemo(
    () => tracks.filter((t) => selectedTrackIds.has(t.id)),
    [tracks, selectedTrackIds]
  );

  const handleCreatePlaylist = async (input: CreatePlaylistInput): Promise<Playlist> => {
    if (!backend) throw new Error('Not ready');
    const created = await backend.createPlaylist(input);
    setPlaylists(await backend.listPlaylists());
    pushToast(`Created playlist "${created.name}"!`);
    return created;
  };

  const handleUpdatePlaylist = async (
    playlistId: string,
    input: UpdatePlaylistInput,
    asDev: boolean
  ): Promise<Playlist> => {
    if (!backend) throw new Error('Not ready');
    const updated = await backend.updatePlaylist(
      playlistId,
      input,
      asDev && devPasscode ? { devPasscode } : undefined
    );
    setPlaylists(await backend.listPlaylists());
    return updated;
  };

  const handleBulkAddTracksToPlaylists = async (
    playlistIds: string[],
    trackIds: string[],
    semiPlaylistId?: string | null
  ) => {
    if (!backend) return;
    try {
      for (const plId of playlistIds) {
        await backend.addTracksToPlaylist(plId, trackIds, semiPlaylistId);
      }
      setPlaylists(await backend.listPlaylists());
      setSelectedTrackIds(new Set());
      setSelectionMode(false);
      pushToast(
        `Added ${trackIds.length} ${
          trackIds.length === 1 ? 'song' : 'songs'
        } to ${playlistIds.length} ${
          playlistIds.length === 1 ? 'playlist' : 'playlists'
        }!`
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not add tracks.', 'error');
    }
  };

  const handleBulkCreatePlaylistWithTracks = async (input: CreatePlaylistInput) => {
    await handleCreatePlaylist(input);
    setSelectedTrackIds(new Set());
    setSelectionMode(false);
  };

  const handleToggleTrackInPlaylist = async (
    playlistId: string,
    trackId: string,
    currentlyIn: boolean,
    semiPlaylistId?: string | null
  ) => {
    if (!backend) return;
    try {
      if (currentlyIn) {
        await backend.removeTrackFromPlaylist(playlistId, trackId);
        pushToast('Removed track from playlist.');
      } else {
        await backend.addTrackToPlaylist(playlistId, trackId, semiPlaylistId);
        pushToast(
          semiPlaylistId
            ? 'Added track to semi-playlist!'
            : 'Added track to playlist!'
        );
      }
      setPlaylists(await backend.listPlaylists());
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Playlist update failed.', 'error');
    }
  };

  const handleQuickCreatePlaylistWithTrack = async (name: string, trackId: string) => {
    await handleCreatePlaylist({
      name,
      description: '',
      isPublic: true,
      initialTrackId: trackId,
    });
  };

  const handlePlayPlaylist = (
    playlist: Playlist,
    shuffleOrder = false,
    startTrackId?: string
  ) => {
    const validIds = playlist.trackIds.filter((id) =>
      tracks.some((t) => t.id === id)
    );
    if (validIds.length === 0) return;

    let ordered = [...validIds];
    if (shuffleOrder) {
      for (let i = ordered.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
      }
    }
    setStreamMode('none');
    setShuffle(shuffleOrder);
    setQueueIds(ordered);
    setCurrentTrackId(
      startTrackId && ordered.includes(startTrackId) ? startTrackId : ordered[0]
    );
    setIsPlaying(true);
  };

  // Community Posts handlers
  const handleCreatePost = async (input: CreateCommunityPostInput) => {
    if (!backend) return;
    const created = await backend.createCommunityPost(input);
    setPosts((prev) => [created, ...prev]);
    pushToast('Community post published!');
  };

  const handleToggleLikePost = async (postId: string) => {
    if (!backend) return;
    const updated = await backend.toggleLikeCommunityPost(postId);
    setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
  };

  const handleAddComment = async (postId: string, body: string) => {
    if (!backend) return;
    const updated = await backend.addCommunityComment(postId, body);
    setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
  };

  const handleDeletePost = async (postId: string, asDev: boolean) => {
    if (!backend) return;
    await backend.deleteCommunityPost(
      postId,
      asDev && devPasscode ? { devPasscode } : undefined
    );
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    pushToast('Post deleted.');
  };

  const handleDeleteComment = async (
    postId: string,
    commentId: string,
    asDev: boolean
  ) => {
    if (!backend) return;
    const updated = await backend.deleteCommunityComment(
      postId,
      commentId,
      asDev && devPasscode ? { devPasscode } : undefined
    );
    setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
  };

  // Music Needed / Requests handlers
  const handleCreateRequest = async (input: CreateMusicRequestInput) => {
    if (!backend) return;
    const created = await backend.createMusicRequest(input);
    setRequests((prev) => [created, ...prev]);
    pushToast(`Posted music request for "${created.title}"!`);
  };

  const handleToggleUpvoteRequest = async (requestId: string) => {
    if (!backend) return;
    const updated = await backend.toggleUpvoteMusicRequest(requestId);
    setRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
  };

  const handleFulfillRequest = async (
    requestId: string,
    fulfilledTrackId: string | null,
    asDev: boolean
  ) => {
    if (!backend) return;
    const updated = await backend.fulfillMusicRequest(
      requestId,
      fulfilledTrackId,
      asDev && devPasscode ? { devPasscode } : undefined
    );
    setRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
    pushToast('Marked music request as Added!');
  };

  const handleReopenRequest = async (requestId: string, asDev: boolean) => {
    if (!backend) return;
    const updated = await backend.reopenMusicRequest(
      requestId,
      asDev && devPasscode ? { devPasscode } : undefined
    );
    setRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));
    pushToast('Reopened music request.');
  };

  const handleDeleteRequest = async (requestId: string, asDev: boolean) => {
    if (!backend) return;
    await backend.deleteMusicRequest(
      requestId,
      asDev && devPasscode ? { devPasscode } : undefined
    );
    setRequests((prev) => prev.filter((r) => r.id !== requestId));
    pushToast('Music request removed.');
  };

  const handleCreatePatchNote = async (input: CreatePatchNoteInput) => {
    if (!backend || !isDevMode) return;
    await backend.createPatchNote(input, devPasscode || undefined);
    setPatchNotes(await backend.listPatchNotes());
    pushToast(`Published patch note ${input.version}!`);
  };

  const handleDeletePatchNote = async (noteId: string) => {
    if (!backend || !isDevMode) return;
    try {
      await backend.deletePatchNote(noteId, devPasscode || undefined);
      setPatchNotes(await backend.listPatchNotes());
      pushToast('Custom patch note deleted.');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Could not delete patch note.',
        'error'
      );
    }
  };

  // Mass Edit handler (Main Genre, Sub-Genre Tags, Composer Name, and Edit Permissions)
  const handleApplyBulkEdit = async (
    changes: BulkEditTracksChanges,
    onProgress: (done: number, total: number) => void
  ) => {
    if (!backend || selectedTracksList.length === 0) return;

    const removeSubGenreLower = new Set(
      changes.subGenres.map((t) => t.toLowerCase())
    );
    const removeEditorsLower = new Set(
      changes.editors.map((u) => u.toLowerCase())
    );

    const tasks = selectedTracksList.filter((track) => {
      const canEditMeta = canUserEditTrack(track, currentUser, isDevMode).canEdit;
      const canEditPerms =
        isDevMode || Boolean(currentUser && currentUser.id === track.uploaderId);
      const wantsMeta =
        changes.updateGenre ||
        changes.updateSubGenres ||
        changes.updateComposer;
      const wantsPerms = changes.updatePermissions;
      return (wantsMeta && canEditMeta) || (wantsPerms && canEditPerms);
    });

    if (tasks.length === 0) return;

    const updatedMap = new Map<string, Track>();
    let completed = 0;
    onProgress(0, tasks.length);

    const BATCH_CONCURRENCY = 4;
    for (let i = 0; i < tasks.length; i += BATCH_CONCURRENCY) {
      const chunk = tasks.slice(i, i + BATCH_CONCURRENCY);
      const results = await Promise.all(
        chunk.map(async (track) => {
          const canEditMeta = canUserEditTrack(
            track,
            currentUser,
            isDevMode
          ).canEdit;
          const isOwner = Boolean(
            currentUser && currentUser.id === track.uploaderId
          );
          const canEditPerms = isOwner || isDevMode;

          const nextGenre =
            canEditMeta && changes.updateGenre
              ? changes.genre || track.genre
              : track.genre;

          const nextArtist =
            canEditMeta && changes.updateComposer
              ? changes.composer || track.artist
              : track.artist;

          let nextSubGenres = track.subGenres || [];
          if (canEditMeta && changes.updateSubGenres) {
            if (changes.subGenreMode === 'add') {
              nextSubGenres = normalizeSubGenres([
                ...nextSubGenres,
                ...changes.subGenres,
              ]);
            } else if (changes.subGenreMode === 'remove') {
              nextSubGenres = nextSubGenres.filter(
                (sg) => !removeSubGenreLower.has(sg.toLowerCase())
              );
            } else {
              nextSubGenres = normalizeSubGenres(changes.subGenres);
            }
          }

          let nextAllowedEditors: string[] | undefined = undefined;
          let nextAllowAnyone: boolean | undefined = undefined;

          if (canEditPerms && changes.updatePermissions) {
            if (changes.openEditMode === 'enable') {
              nextAllowAnyone = true;
            } else if (changes.openEditMode === 'disable') {
              nextAllowAnyone = false;
            }

            if (changes.editorsMode === 'add') {
              nextAllowedEditors = normalizeEditorUsernames([
                ...(track.allowedEditors || []),
                ...changes.editors,
              ]);
            } else if (changes.editorsMode === 'remove') {
              nextAllowedEditors = (track.allowedEditors || []).filter(
                (u) => !removeEditorsLower.has(u.toLowerCase())
              );
            } else if (changes.editorsMode === 'replace') {
              nextAllowedEditors = normalizeEditorUsernames(changes.editors);
            }
          }

          const directMeta = canUserEditTrack(track, currentUser, false).canEdit;
          const needsDevPasscode =
            Boolean(devPasscode) &&
            isDevMode &&
            (!directMeta ||
              (changes.updatePermissions && !isOwner));

          const updated = await backend.updateTrack(
            track.id,
            {
              title: track.title,
              artist: nextArtist,
              genre: nextGenre,
              subGenres: nextSubGenres,
              description: track.description,
              ...(nextAllowedEditors !== undefined
                ? { allowedEditors: nextAllowedEditors }
                : {}),
              ...(nextAllowAnyone !== undefined
                ? { allowAnyoneToEdit: nextAllowAnyone }
                : {}),
            },
            needsDevPasscode && devPasscode ? { devPasscode } : undefined
          );

          completed += 1;
          onProgress(completed, tasks.length);
          return updated;
        })
      );

      for (const updated of results) {
        updatedMap.set(updated.id, updated);
      }
    }

    setTracks((prev) => prev.map((t) => updatedMap.get(t.id) || t));
    setSelectedTrackIds(new Set());
    setSelectionMode(false);
    pushToast(
      `Mass-updated ${updatedMap.size} ${
        updatedMap.size === 1 ? 'song' : 'songs'
      }!`
    );
  };

  const handleSelectGenre = useCallback((nextGenre: string) => {
    setSelectedGenre(nextGenre);
    if (nextGenre === 'All') {
      // Clear sub-genre filters when viewing all available music so hidden sub-genre pills don't silently filter tracks
      setSelectedSubGenres([]);
      setOnlyUntaggedSubGenres(false);
    }
  }, []);

  const handleSelectArtist = useCallback((artistName: string) => {
    const cleaned = artistName.trim();
    if (!cleaned || cleaned === 'All') {
      setSelectedArtist('All');
      return;
    }
    setSelectedArtist((prev) =>
      prev.toLowerCase() === cleaned.toLowerCase() ? 'All' : cleaned
    );
  }, []);

  const handleToggleSubGenreFilter = useCallback(
    (tag: string, trackGenre?: string) => {
      if (selectedGenre === 'All' && trackGenre) {
        setSelectedGenre(trackGenre);
      }
      setOnlyUntaggedSubGenres(false);
      setSelectedSubGenres((prev) => {
        const exists = prev.some(
          (item) => item.toLowerCase() === tag.toLowerCase()
        );
        if (exists) {
          return prev.filter(
            (item) => item.toLowerCase() !== tag.toLowerCase()
          );
        }
        return [...prev, tag];
      });
    },
    [selectedGenre]
  );

  // Filtered & sorted tracks (searching across ALL tracks in catalog)
  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    tracks.forEach((t) => {
      if (t.genre) counts.set(t.genre, (counts.get(t.genre) || 0) + 1);
    });
    return {
      list: ['All', ...Array.from(counts.keys())],
      counts,
    };
  }, [tracks]);

  // Artists / Composers available across scoped tracks
  const artistsOverview = useMemo(() => {
    const artistMap = new Map<string, { label: string; count: number }>();
    let totalInScope = 0;

    for (const t of tracks) {
      if (
        activeTab === 'my-uploads' &&
        (!currentUser || t.uploaderId !== currentUser.id)
      ) {
        continue;
      }
      if (onlyFavouritesFilter && !favouriteTrackIds.has(t.id)) {
        continue;
      }
      if (
        uploaderFilter &&
        t.uploaderUsername.toLowerCase() !== uploaderFilter.toLowerCase()
      ) {
        continue;
      }
      if (selectedGenre !== 'All' && t.genre !== selectedGenre) {
        continue;
      }
      totalInScope++;
      const rawArtist = (t.artist || t.uploaderUsername || 'Unknown Artist').trim();
      const lower = rawArtist.toLowerCase();
      const prev = artistMap.get(lower);
      artistMap.set(lower, {
        label: prev ? prev.label : rawArtist,
        count: (prev?.count || 0) + 1,
      });
    }

    if (
      selectedArtist !== 'All' &&
      !artistMap.has(selectedArtist.toLowerCase())
    ) {
      artistMap.set(selectedArtist.toLowerCase(), {
        label: selectedArtist,
        count: 0,
      });
    }

    const list = Array.from(artistMap.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );

    return {
      list,
      totalInScope,
    };
  }, [
    tracks,
    activeTab,
    currentUser,
    onlyFavouritesFilter,
    favouriteTrackIds,
    uploaderFilter,
    selectedGenre,
    selectedArtist,
  ]);

  // Sub-genre tags available within the active tab/genre scope
  const subGenreOverview = useMemo(() => {
    const scopedTracks = tracks.filter((t) => {
      if (activeTab === 'my-uploads' && (!currentUser || t.uploaderId !== currentUser.id)) {
        return false;
      }
      if (onlyFavouritesFilter && !favouriteTrackIds.has(t.id)) {
        return false;
      }
      if (uploaderFilter && t.uploaderUsername.toLowerCase() !== uploaderFilter.toLowerCase()) {
        return false;
      }
      if (selectedGenre !== 'All' && t.genre !== selectedGenre) {
        return false;
      }
      return true;
    });

    const tagMap = new Map<string, { label: string; count: number }>();
    let untaggedCount = 0;

    for (const t of scopedTracks) {
      const sgs = t.subGenres || [];
      if (sgs.length === 0) {
        untaggedCount++;
      } else {
        for (const sg of sgs) {
          const lower = sg.toLowerCase();
          const prev = tagMap.get(lower);
          tagMap.set(lower, {
            label: prev ? prev.label : sg,
            count: (prev?.count || 0) + 1,
          });
        }
      }
    }

    // Ensure any currently selected sub-genre remains visible as a toggle pill even if 0 in new genre
    for (const sel of selectedSubGenres) {
      const lower = sel.toLowerCase();
      if (!tagMap.has(lower)) {
        tagMap.set(lower, { label: sel, count: 0 });
      }
    }

    const tags = Array.from(tagMap.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );

    return {
      tags,
      untaggedCount,
      totalScoped: scopedTracks.length,
    };
  }, [
    tracks,
    activeTab,
    currentUser,
    onlyFavouritesFilter,
    favouriteTrackIds,
    uploaderFilter,
    selectedGenre,
    selectedSubGenres,
  ]);

  const favouriteCountInCatalog = useMemo(
    () => tracks.filter((t) => favouriteTrackIds.has(t.id)).length,
    [tracks, favouriteTrackIds]
  );

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qStrippedHash = q.replace(/^#+/, '');
    const list = tracks.filter((t) => {
      if (activeTab === 'my-uploads' && (!currentUser || t.uploaderId !== currentUser.id)) {
        return false;
      }
      if (onlyFavouritesFilter && !favouriteTrackIds.has(t.id)) {
        return false;
      }
      if (uploaderFilter && t.uploaderUsername.toLowerCase() !== uploaderFilter.toLowerCase()) {
        return false;
      }
      if (selectedGenre !== 'All' && t.genre !== selectedGenre) {
        return false;
      }
      if (selectedArtist !== 'All') {
        const trackArtist = (t.artist || t.uploaderUsername || '').trim();
        if (trackArtist.toLowerCase() !== selectedArtist.toLowerCase()) {
          return false;
        }
      }
      if (
        selectedGenre !== 'All' &&
        !trackMatchesSubGenreFilter(
          t.subGenres,
          selectedSubGenres,
          subGenreMatchMode,
          onlyUntaggedSubGenres
        )
      ) {
        return false;
      }
      if (
        harmonicTrialEnabled &&
        (harmonicEnergyFilter !== 'All' || harmonicTempoFilter !== 'All')
      ) {
        const sig = harmonicCache[t.id];
        if (!sig) return false;
        if (
          harmonicEnergyFilter !== 'All' &&
          sig.energy !== harmonicEnergyFilter
        ) {
          return false;
        }
        if (harmonicTempoFilter === 'downtempo' && sig.bpm >= 100) return false;
        if (
          harmonicTempoFilter === 'midtempo' &&
          (sig.bpm < 100 || sig.bpm > 128)
        ) {
          return false;
        }
        if (harmonicTempoFilter === 'uptempo' && sig.bpm <= 128) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (qStrippedHash.length > 0 &&
          (t.subGenres || []).some((sg) =>
            sg.toLowerCase().includes(qStrippedHash)
          )) ||
        t.description.toLowerCase().includes(q) ||
        t.uploaderUsername.toLowerCase().includes(q.replace(/^@/, ''))
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'randomized') {
        return (
          seededOrderScore(a.id, homeRandomSeed) -
          seededOrderScore(b.id, homeRandomSeed)
        );
      }
      if (sortBy === 'most-liked') {
        return (
          b.likes - a.likes ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
      if (sortBy === 'alphabetical') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [
    tracks,
    activeTab,
    currentUser,
    onlyFavouritesFilter,
    favouriteTrackIds,
    uploaderFilter,
    selectedGenre,
    selectedArtist,
    selectedSubGenres,
    subGenreMatchMode,
    onlyUntaggedSubGenres,
    searchQuery,
    sortBy,
    homeRandomSeed,
    harmonicTrialEnabled,
    harmonicCache,
    harmonicEnergyFilter,
    harmonicTempoFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(visibleTracks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTracks = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return visibleTracks.slice(start, start + pageSize);
  }, [visibleTracks, safePage, pageSize]);

  // Trial 5: Background client-side BPM, Key & Energy analysis for current + visible tracks
  useEffect(() => {
    if (!harmonicTrialEnabled || tracks.length === 0) return;

    let cancelled = false;
    const candidates: Track[] = [];
    const active = tracks.find((t) => t.id === currentTrackId);
    if (active && !harmonicCache[active.id]) candidates.push(active);
    for (const t of paginatedTracks) {
      if (!harmonicCache[t.id] && !candidates.some((c) => c.id === t.id)) {
        candidates.push(t);
      }
    }
    if (candidates.length === 0) return;

    (async () => {
      for (const candidate of candidates.slice(0, 8)) {
        if (cancelled) break;
        const sig = await analyzeTrackHarmonicsClientSide(candidate);
        if (sig && !cancelled) {
          setHarmonicCache((prev) => ({ ...prev, [candidate.id]: sig }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [harmonicTrialEnabled, tracks, currentTrackId, paginatedTracks, harmonicCache]);

  // Player controls
  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || null,
    [tracks, currentTrackId]
  );

  const handlePlayToggleTrack = (track: Track) => {
    if (currentTrackId === track.id && streamMode === 'none') {
      setIsPlaying((p) => !p);
    } else {
      setStreamMode('none');
      const contextIds = visibleTracks.some((t) => t.id === track.id)
        ? visibleTracks.map((t) => t.id)
        : tracks.map((t) => t.id);
      setQueueIds(contextIds);
      setCurrentTrackId(track.id);
      setIsPlaying(true);
    }
  };

  const stepTrack = (direction: 1 | -1, endedNaturally = false) => {
    if (streamMode === 'global-synced') {
      handleTuneInGlobalStream();
      return;
    }
    if (streamMode === 'constellation-room') {
      handleTuneInConstellationRoom();
      return;
    }

    if (direction === 1 && upNextQueueIds.length > 0) {
      const nextValidIdx = upNextQueueIds.findIndex((id) =>
        tracks.some((t) => t.id === id)
      );
      if (nextValidIdx >= 0) {
        const targetId = upNextQueueIds[nextValidIdx];
        setUpNextQueueIds((prev) => prev.slice(nextValidIdx + 1));
        setCurrentTrackId(targetId);
        setIsPlaying(true);
        return;
      }
      setUpNextQueueIds([]);
    }

    if (streamMode === 'personal-random') {
      const enabledPool = tracks.filter((t) => !disabledTrackIds.has(t.id));
      if (enabledPool.length === 0) {
        setIsPlaying(false);
        return;
      }
      const validQueue = queueIds.filter((id) => !disabledTrackIds.has(id));
      const idx = currentTrackId ? validQueue.indexOf(currentTrackId) : -1;
      const nextIdx = idx + direction;
      if (nextIdx >= 0 && nextIdx < validQueue.length) {
        setCurrentTrackId(validQueue[nextIdx]);
        setIsPlaying(true);
      } else {
        const reshuffled = buildRandomizedTrackIds(enabledPool, currentTrackId);
        setQueueIds(reshuffled);
        setCurrentTrackId(reshuffled[0]);
        setIsPlaying(true);
      }
      return;
    }

    const activePool = queueIds.length > 0 ? queueIds : tracks.map((t) => t.id);
    if (activePool.length === 0) return;

    if (shuffle && activePool.length > 1) {
      const others = activePool.filter((id) => id !== currentTrackId);
      const nextRandom = others[Math.floor(Math.random() * others.length)];
      setCurrentTrackId(nextRandom);
      setIsPlaying(true);
      return;
    }

    const idx = currentTrackId ? activePool.indexOf(currentTrackId) : -1;
    const nextIdx = idx + direction;
    if (nextIdx >= activePool.length) {
      if (endedNaturally && repeatMode === 'off') {
        setIsPlaying(false);
        return;
      }
      setCurrentTrackId(activePool[0]);
      setIsPlaying(true);
    } else if (nextIdx < 0) {
      setCurrentTrackId(activePool[activePool.length - 1]);
      setIsPlaying(true);
    } else {
      setCurrentTrackId(activePool[nextIdx]);
      setIsPlaying(true);
    }
  };

  const totalLikes = useMemo(
    () => tracks.reduce((sum, t) => sum + t.likes, 0),
    [tracks]
  );

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'open').length,
    [requests]
  );

  const upNextQueueTracks = useMemo(
    () =>
      upNextQueueIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [upNextQueueIds, tracks]
  );

  const upcomingContextTracks = useMemo(() => {
    const activePool = queueIds.length > 0 ? queueIds : tracks.map((t) => t.id);
    if (activePool.length === 0) return [] as Track[];
    const idx = currentTrackId ? activePool.indexOf(currentTrackId) : -1;
    const orderedIds =
      idx >= 0
        ? [...activePool.slice(idx + 1), ...activePool.slice(0, idx)]
        : activePool;
    return orderedIds
      .slice(0, 8)
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
  }, [queueIds, tracks, currentTrackId]);

  // Apply URL Shareable Deep Links (?track=..., &t=..., ?playlist=..., ?stream=global, ?user=...) once catalog loads
  useEffect(() => {
    if (loading || deepLinkHandledRef.current) return;
    deepLinkHandledRef.current = true;
    if (typeof window === 'undefined') return;

    const target = parseDeepLinkSearch(window.location.search);
    if (!target) return;

    if (target.username) {
      setActiveProfileUsername(target.username);
    }
    if (target.playlistId) {
      const foundPl = playlists.find((p) => p.id === target.playlistId);
      if (foundPl) {
        setDeepLinkPlaylistId(foundPl.id);
        setActiveTab('playlists');
      }
    }
    if (target.roomSlug && backend) {
      setActiveTab('streams');
      const slug = target.roomSlug;
      void (async () => {
        try {
          await handleJoinConstellationRoom(slug, undefined);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('PASSCODE_REQUIRED')) {
            const entered =
              typeof window !== 'undefined'
                ? window.prompt(
                    `Constellation Room "${slug}" requires an invite code. Enter room code:`
                  )
                : null;
            if (entered) {
              try {
                await handleJoinConstellationRoom(slug, entered.trim());
              } catch (err2) {
                pushToast(
                  err2 instanceof Error
                    ? err2.message.replace(/^PASSCODE_REQUIRED:/, '')
                    : 'Invalid room passcode.',
                  'error'
                );
              }
            } else {
              pushToast(
                'Enter the invite passcode in Constellation Listening Rooms to join!',
                'info'
              );
            }
          }
        }
      })();
      return;
    }
    if (target.streamGlobal) {
      setActiveTab('streams');
      const snap = computeGlobalSyncedStreamState(
        tracks,
        Date.now() + clockOffsetMs,
        globalStreamQueue
      );
      if (snap) {
        setStreamMode('global-synced');
        setCurrentTrackId(snap.currentTrack.id);
        setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
        setIsPlaying(true);
      }
      return;
    }
    if (target.trackId) {
      const foundTrack = tracks.find((t) => t.id === target.trackId);
      if (foundTrack) {
        setStreamMode('none');
        setCurrentTrackId(foundTrack.id);
        if (typeof target.timeSec === 'number' && target.timeSec > 0) {
          setForcedSeek({ sec: target.timeSec, token: Date.now() });
        }
        setIsPlaying(true);
      }
    }
  }, [loading, tracks, playlists, clockOffsetMs, globalStreamQueue]);

  const cosmicWrappedReport = useMemo(
    () => computeCosmicWrappedReport(tracks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tracks, wrappedTick, cosmicWrappedModalOpen]
  );

  return (
    <div className="relative min-h-screen pb-48 text-purple-50">
      <StarfieldCanvas />

      <div className="relative z-10">
        <Navbar
          activeTab={activeTab}
          onTabChange={(t) => {
            setActiveTab(t);
            setUploaderFilter(null);
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          currentUser={currentUser}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenProfilePicture={() => {
            if (!currentUser) {
              setAuthModalOpen(true);
            } else {
              setProfilePictureModalOpen(true);
            }
          }}
          onOpenMyProfile={() => {
            if (currentUser) {
              setActiveProfileUsername(currentUser.username);
            }
          }}
          onLogout={handleLogout}
          onOpenUpload={() => {
            if (!currentUser) {
              pushToast('Create an account or sign in first to upload music!');
              setAuthModalOpen(true);
            } else {
              setUploadPrefillRequest(null);
              setUploadModalOpen(true);
            }
          }}
          onOpenEditPermissions={() => setEditPermissionsModalOpen(true)}
          openRequestsCount={openRequestsCount}
          isDevMode={isDevMode}
          onOpenDevModal={() => setDevModalOpen(true)}
          storageMode={backend?.mode || 'local'}
          streamMode={isPlaying ? streamMode : 'none'}
          onOpenCosmicWrapped={() => setCosmicWrappedModalOpen(true)}
          onOpenSanctuaryThemes={() => setSanctuaryThemeModalOpen(true)}
          onOpenOfflineVault={() => setOfflineVaultModalOpen(true)}
          offlineCachedCount={offlineCachedIdsSet.size}
          harmonicTrialEnabled={harmonicTrialEnabled}
          onToggleHarmonicTrial={handleToggleHarmonicTrial}
        />

        <main className="mx-auto max-w-[1440px] space-y-6 px-3 py-5 sm:space-y-7 sm:px-6 sm:py-8">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <Sparkles className="h-9 w-9 animate-spin text-purple-300" />
              <p className="mt-3 text-sm text-purple-200/80">
                Charting the musical cosmos...
              </p>
            </div>
          ) : activeTab === 'home' ? (
            <MainPage
              currentUser={currentUser}
              tracks={tracks}
              playlists={playlists}
              posts={posts}
              requests={requests}
              totalLikes={totalLikes}
              clockOffsetMs={clockOffsetMs}
              globalStreamQueue={globalStreamQueue}
              activeStreamListenersCount={
                globalStreamHub?.activeListeners.length || 0
              }
              streamMode={streamMode}
              isPlaying={isPlaying}
              currentTrackId={currentTrackId}
              onNavigateTab={(tab) => {
                setActiveTab(tab);
                setUploaderFilter(null);
              }}
              onOpenUpload={() => {
                if (!currentUser) {
                  setAuthModalOpen(true);
                } else {
                  setUploadPrefillRequest(null);
                  setUploadModalOpen(true);
                }
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
              onTuneInGlobalStream={() => {
                setActiveTab('streams');
                handleTuneInGlobalStream();
              }}
              onStopStream={() => {
                setIsPlaying(false);
                setStreamMode('none');
              }}
              onOpenPersonalStream={() => {
                setActiveTab('streams');
                launchPersonalStream(false);
              }}
              onPlayToggleTrack={handlePlayToggleTrack}
              onJumpToGenreInFeed={(g) => {
                handleSelectGenre(g);
                setActiveTab('discover');
              }}
              onOpenUserProfile={(u) => setActiveProfileUsername(u)}
              onOpenCosmicWrapped={() => setCosmicWrappedModalOpen(true)}
              onOpenSanctuaryThemes={() => setSanctuaryThemeModalOpen(true)}
              onOpenOfflineVault={() => setOfflineVaultModalOpen(true)}
              offlineCachedCount={offlineCachedIdsSet.size}
            />
          ) : activeTab === 'streams' ? (
            <GalaxyStreamsView
              constellationRoomsProps={{
                publicRooms: constellationRooms,
                activeRoom,
                tracks,
                playlists,
                currentUser,
                userAvatars: resolvedUserAvatars,
                clockOffsetMs,
                isTunedInRoom: streamMode === 'constellation-room' && isPlaying,
                isDevMode,
                stargazerClientId,
                onCreateRoom: handleCreateOrSaveConstellationRoom,
                onJoinRoom: handleJoinConstellationRoom,
                onLeaveRoom: handleLeaveConstellationRoom,
                onDissolveRoom: handleCloseConstellationRoom,
                onTuneInActiveRoom: () => handleTuneInConstellationRoom(),
                onStopRoomAudio: () => {
                  setIsPlaying(false);
                  setStreamMode('none');
                },
                onUpdateRoomPlayback: handleUpdateConstellationRoomPlayback,
                onPostRoomChat: handlePostConstellationRoomChat,
                onSendRoomReaction: handleSendConstellationRoomReaction,
                onOpenUserProfile: (u: string) => setActiveProfileUsername(u),
              }}
              tracks={tracks}
              playlists={playlists}
              favouriteTrackIds={favouriteTrackIds}
              clockOffsetMs={clockOffsetMs}
              streamMode={streamMode}
              isPlaying={isPlaying}
              currentTrackId={currentTrackId}
              disabledTrackIds={disabledTrackIds}
              globalStreamQueue={globalStreamQueue}
              globalStreamHub={globalStreamHub}
              currentUser={currentUser}
              userAvatars={resolvedUserAvatars}
              isDevMode={isDevMode}
              onPostStreamChat={handlePostStreamChat}
              onDeleteStreamChat={handleDeleteStreamChat}
              onSendStreamReaction={handleSendStreamReaction}
              onVoteNextStreamSong={handleVoteNextStreamSong}
              onPromoteStreamDemocracyWinner={
                handlePromoteStreamDemocracyWinner
              }
              onOpenUserProfile={(u) => setActiveProfileUsername(u)}
              onToggleTrackGlobalStreamAsDev={
                handleToggleGlobalStreamExclusionAsDev
              }
              onForcePlayNowAsDev={handleForcePlayNowAsDev}
              onQueueNextTrackAsDev={handleQueueNextTrackAsDev}
              onQueueAppendTrackAsDev={handleQueueAppendTrackAsDev}
              onQueuePlaylistAsDev={handleQueuePlaylistAsDev}
              onReorderForcedQueueAsDev={handleReorderForcedQueueAsDev}
              onRemoveFromForcedQueueAsDev={handleRemoveFromForcedQueueAsDev}
              onSkipGlobalTrackAsDev={handleSkipGlobalTrackAsDev}
              onClearForcedQueueAsDev={handleClearForcedQueueAsDev}
              onTuneInGlobalStream={handleTuneInGlobalStream}
              onStopStream={() => {
                setIsPlaying(false);
                setStreamMode('none');
              }}
              onStartPersonalStream={() => launchPersonalStream(false)}
              onReshufflePersonalStream={() => launchPersonalStream(true)}
              onToggleTrackEnabled={handleToggleTrackEnabled}
              onTogglePlaylistEnabled={handleTogglePlaylistEnabled}
              onToggleSubGenreEnabled={handleToggleSubGenreEnabled}
              onSetAllTracksEnabled={handleSetAllTracksEnabled}
              onEnableOnlyFavourites={handleEnableOnlyFavourites}
            />
          ) : activeTab === 'playlists' ? (
            <PlaylistView
              playlists={playlists}
              tracks={tracks}
              currentUser={currentUser}
              userAvatars={resolvedUserAvatars}
              isDevMode={isDevMode}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              favouriteTrackIds={favouriteTrackIds}
              onToggleFavourite={handleToggleFavourite}
              onCreatePlaylist={handleCreatePlaylist}
              onUpdatePlaylist={handleUpdatePlaylist}
              onPlayPlaylist={handlePlayPlaylist}
              onRemoveTrack={async (plId, trId) => {
                if (!backend) return;
                await backend.removeTrackFromPlaylist(plId, trId);
                setPlaylists(await backend.listPlaylists());
              }}
              onDeletePlaylist={async (plId, asDev) => {
                if (!backend) return;
                await backend.deletePlaylist(
                  plId,
                  asDev && devPasscode ? { devPasscode } : undefined
                );
                setPlaylists(await backend.listPlaylists());
                pushToast('Playlist deleted.');
              }}
              onAddTracksToPlaylist={async (plId, trIds, semiId) => {
                if (!backend) return;
                await backend.addTracksToPlaylist(plId, trIds, semiId);
                setPlaylists(await backend.listPlaylists());
                pushToast(
                  `Added ${trIds.length} ${trIds.length === 1 ? 'song' : 'songs'} to playlist!`
                );
              }}
              initialSelectedPlaylistId={deepLinkPlaylistId}
              onOpenUserProfile={(u) => setActiveProfileUsername(u)}
              offlineCachedIds={offlineCachedIdsSet}
              onCachePlaylistOffline={handleCachePlaylistOffline}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          ) : activeTab === 'community' ? (
            <CommunityPage
              posts={posts}
              tracks={tracks}
              currentUser={currentUser}
              userAvatars={resolvedUserAvatars}
              isDevMode={isDevMode}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              onCreatePost={handleCreatePost}
              onToggleLikePost={handleToggleLikePost}
              onAddComment={handleAddComment}
              onDeletePost={handleDeletePost}
              onDeleteComment={handleDeleteComment}
              onPlayToggleTrack={handlePlayToggleTrack}
              onOpenUserProfile={(u) => setActiveProfileUsername(u)}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          ) : activeTab === 'requests' ? (
            <MusicRequestsPage
              requests={requests}
              tracks={tracks}
              currentUser={currentUser}
              userAvatars={resolvedUserAvatars}
              isDevMode={isDevMode}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              onCreateRequest={handleCreateRequest}
              onToggleUpvote={handleToggleUpvoteRequest}
              onFulfillRequest={handleFulfillRequest}
              onReopenRequest={handleReopenRequest}
              onDeleteRequest={handleDeleteRequest}
              onUploadForRequest={(req) => {
                setUploadPrefillRequest(req);
                setUploadModalOpen(true);
              }}
              onPlayToggleTrack={handlePlayToggleTrack}
              onOpenUserProfile={(u) => setActiveProfileUsername(u)}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          ) : activeTab === 'patch-notes' ? (
            <PatchNotesPage
              patchNotes={patchNotes}
              isDeveloper={isDevMode}
              currentUsername={currentUser?.username}
              onCreatePatchNote={handleCreatePatchNote}
              onDeletePatchNote={handleDeletePatchNote}
            />
          ) : (
            <section className="space-y-4">
              {/* ================= UNIFIED MUSIC FEED COMMAND DECK (v2.3) ================= */}
              {(() => {
                const activeExtraFilterCount =
                  (selectedArtist !== 'All' ? 1 : 0) +
                  selectedSubGenres.length +
                  (onlyUntaggedSubGenres ? 1 : 0) +
                  (harmonicTrialEnabled && harmonicTempoFilter !== 'All'
                    ? 1
                    : 0) +
                  (harmonicTrialEnabled && harmonicEnergyFilter !== 'All'
                    ? 1
                    : 0);
                const hasAnyActiveFilter =
                  Boolean(searchQuery.trim()) ||
                  Boolean(uploaderFilter) ||
                  onlyFavouritesFilter ||
                  selectedGenre !== 'All' ||
                  activeExtraFilterCount > 0;
                const showOrganiserDrawer =
                  feedFiltersExpanded ||
                  activeExtraFilterCount > 0 ||
                  (selectedGenre !== 'All' &&
                    subGenreOverview.tags.length > 0);
                const filteredArtistPills = artistFilterQuery.trim()
                  ? artistsOverview.list
                      .filter((a) =>
                        a.label
                          .toLowerCase()
                          .includes(artistFilterQuery.trim().toLowerCase())
                      )
                      .slice(0, 12)
                  : artistsOverview.list.slice(0, 10);

                return (
                  <div className="galaxy-glass space-y-3 rounded-2xl p-3.5 sm:p-4">
                    {/* Row 1: Feed Title, Active Filter Chips & Compact Action Bar */}
                    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
                          {activeTab === 'my-uploads'
                            ? `My Uploads (@${currentUser?.username})`
                            : onlyFavouritesFilter
                            ? 'Browser Favourites'
                            : sortBy === 'randomized'
                            ? 'Cosmic Music Feed'
                            : 'Cosmic Music Feed'}
                        </h2>

                        <span className="rounded-full border border-purple-400/25 bg-[#120d31]/85 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200">
                          {visibleTracks.length === tracks.length
                            ? `${tracks.length} songs`
                            : `${visibleTracks.length} / ${tracks.length}`}
                        </span>

                        {uploaderFilter && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-sky-100">
                            @{uploaderFilter}
                            <button
                              type="button"
                              onClick={() => setUploaderFilter(null)}
                              className="hover:text-white"
                              aria-label="Clear uploader filter"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )}

                        {selectedArtist !== 'All' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/45 bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-fuchsia-100">
                            {selectedArtist}
                            <button
                              type="button"
                              onClick={() => setSelectedArtist('All')}
                              className="hover:text-white"
                              aria-label="Clear artist filter"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )}

                        {hasAnyActiveFilter && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setUploaderFilter(null);
                              setOnlyFavouritesFilter(false);
                              handleSelectGenre('All');
                              setSelectedArtist('All');
                              setSelectedSubGenres([]);
                              setOnlyUntaggedSubGenres(false);
                              setHarmonicTempoFilter('All');
                              setHarmonicEnergyFilter('All');
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-400/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25 hover:text-white"
                          >
                            <X className="h-3 w-3" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>

                      {/* Compact Action Pills */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSortBy('randomized');
                            setHomeRandomSeed(
                              Math.floor(Math.random() * 1_000_000_000)
                            );
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-2.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/25"
                          title="Randomize the music shown on the feed"
                        >
                          <Shuffle className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                          <span>Shuffle</span>
                        </button>

                        <div className="inline-flex items-center rounded-xl border border-purple-400/25 bg-[#120d31]/85">
                          <button
                            type="button"
                            onClick={() => setOnlyFavouritesFilter((p) => !p)}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition ${
                              onlyFavouritesFilter
                                ? 'bg-amber-500/25 text-amber-100'
                                : 'text-purple-100 hover:text-amber-100'
                            }`}
                            title="Filter by your saved Favourites"
                          >
                            <Star
                              className={`h-3.5 w-3.5 shrink-0 ${
                                onlyFavouritesFilter
                                  ? 'fill-amber-300 text-amber-300'
                                  : 'text-amber-300'
                              }`}
                            />
                            <span>Favs ({favouriteCountInCatalog})</span>
                          </button>
                          {favouriteCountInCatalog > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const favTracks = tracks.filter((t) =>
                                  favouriteTrackIds.has(t.id)
                                );
                                if (favTracks.length === 0) return;
                                setStreamMode('none');
                                setQueueIds(favTracks.map((t) => t.id));
                                setCurrentTrackId(favTracks[0].id);
                                setIsPlaying(true);
                                pushToast(
                                  `Playing ${favTracks.length} Favourite${
                                    favTracks.length === 1 ? '' : 's'
                                  }!`
                                );
                              }}
                              className="inline-flex h-8 items-center border-l border-purple-400/20 px-2 text-amber-300 hover:text-amber-100"
                              title="Play all your Favourites"
                              aria-label="Play all Favourites"
                            >
                              <Play className="h-3 w-3 fill-current" />
                            </button>
                          )}
                        </div>

                        {visibleTracks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectionMode((prev) => {
                                if (prev) setSelectedTrackIds(new Set());
                                return !prev;
                              });
                            }}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                              selectionMode || selectedTrackIds.size > 0
                                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                                : 'border-purple-400/25 bg-[#120d31]/85 text-purple-100 hover:border-sky-400/45'
                            }`}
                          >
                            <CheckSquare className="h-3.5 w-3.5 text-sky-300" />
                            <span>
                              {selectionMode ? 'Done' : 'Select'}
                            </span>
                          </button>
                        )}

                        {(selectionMode || selectedTrackIds.size > 0) && (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedTrackIds(
                                new Set(paginatedTracks.map((t) => t.id))
                              )
                            }
                            className="inline-flex h-8 items-center rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-2.5 text-xs font-medium text-sky-200 hover:border-sky-400/50"
                          >
                            Page ({paginatedTracks.length})
                          </button>
                        )}

                        {/* Compact Filters Drawer Toggle */}
                        <button
                          type="button"
                          onClick={() => setFeedFiltersExpanded((v) => !v)}
                          aria-expanded={showOrganiserDrawer}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                            showOrganiserDrawer || activeExtraFilterCount > 0
                              ? 'border-fuchsia-400/55 bg-fuchsia-500/20 text-fuchsia-100'
                              : 'border-purple-400/25 bg-[#120d31]/85 text-purple-100 hover:border-purple-300/45'
                          }`}
                          title="Filter by Artist, #Sub-Genre, or Harmonic BPM/Energy"
                        >
                          <Filter className="h-3.5 w-3.5 text-fuchsia-300" />
                          <span>Filters</span>
                          {activeExtraFilterCount > 0 && (
                            <span className="rounded-full bg-fuchsia-400/30 px-1.5 text-[10px] font-bold text-white">
                              {activeExtraFilterCount}
                            </span>
                          )}
                        </button>

                        {/* Compact Display & Sort Popover (replaces 3 scattered selects/bars) */}
                        <div ref={feedDisplayMenuRef} className="relative">
                          <button
                            type="button"
                            onClick={() => setFeedDisplayMenuOpen((v) => !v)}
                            aria-expanded={feedDisplayMenuOpen}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                              feedDisplayMenuOpen
                                ? 'border-sky-400/60 bg-sky-500/20 text-white'
                                : 'border-purple-400/25 bg-[#120d31]/85 text-purple-100 hover:border-sky-400/45'
                            }`}
                            title="Sort order, columns per row & page size"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" />
                            <span>View</span>
                            <ChevronDown
                              className={`h-3 w-3 text-sky-300 transition-transform ${
                                feedDisplayMenuOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {feedDisplayMenuOpen && (
                            <div className="galaxy-glass absolute right-0 top-full z-40 mt-1.5 w-64 space-y-2.5 rounded-2xl border border-sky-400/40 bg-[#0d0828]/98 p-3 shadow-2xl backdrop-blur-2xl">
                              <div>
                                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300/80">
                                  Sort Order
                                </p>
                                <div className="grid grid-cols-2 gap-1">
                                  {(
                                    [
                                      ['randomized', 'Random'],
                                      ['newest', 'Newest'],
                                      ['most-liked', 'Most Liked'],
                                      ['alphabetical', 'Title A–Z'],
                                    ] as const
                                  ).map(([val, label]) => (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() =>
                                        setSortBy(val as SortOption)
                                      }
                                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                                        sortBy === val
                                          ? 'border-sky-400/65 bg-sky-500/25 text-white'
                                          : 'border-purple-400/20 bg-[#140e36] text-purple-200 hover:text-white'
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="hidden sm:block">
                                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-300/80">
                                  <LayoutGrid className="h-3 w-3 text-sky-300" />
                                  <span>Cards Per Row</span>
                                </p>
                                <div className="grid grid-cols-6 gap-1">
                                  {(
                                    [1, 2, 3, 4, 5, 6] as FilesPerRowOption[]
                                  ).map((cols) => (
                                    <button
                                      key={cols}
                                      type="button"
                                      onClick={() =>
                                        handleChangeFilesPerRow(cols)
                                      }
                                      className={`h-7 rounded-lg border text-xs font-bold transition ${
                                        filesPerRow === cols
                                          ? 'border-sky-400/65 bg-gradient-to-r from-purple-600 to-sky-600 text-white'
                                          : 'border-purple-400/20 bg-[#140e36] text-purple-200 hover:text-white'
                                      }`}
                                    >
                                      {cols}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div>
                                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-purple-300/80">
                                  <Zap className="h-3 w-3 text-amber-300" />
                                  <span>Songs Per Page</span>
                                </p>
                                <div className="grid grid-cols-3 gap-1">
                                  {[16, 24, 48].map((sz) => (
                                    <button
                                      key={sz}
                                      type="button"
                                      onClick={() => setPageSize(sz)}
                                      className={`rounded-lg border py-1 text-[11px] font-bold transition ${
                                        pageSize === sz
                                          ? 'border-sky-400/65 bg-sky-500/25 text-white'
                                          : 'border-purple-400/20 bg-[#140e36] text-purple-200 hover:text-white'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row 2: Search Input + Single-Line Scrollable Genre Strip */}
                    <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                      <div className="relative lg:w-80 xl:w-96">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-300" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={`Search ${tracks.length} songs, artists, #tags, @user...`}
                          aria-label="Search all music files"
                          className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 py-2 pl-9 pr-8 text-base text-white placeholder-purple-300/50 focus:border-sky-400 focus:outline-none sm:text-xs"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-300/70 hover:text-white"
                            aria-label="Clear search query"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {genres.list.length > 1 && (
                        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 lg:flex-wrap lg:overflow-visible">
                          {genres.list.map((g) => {
                            const count =
                              g === 'All'
                                ? tracks.length
                                : genres.counts.get(g) || 0;
                            return (
                              <button
                                key={g}
                                type="button"
                                onClick={() => handleSelectGenre(g)}
                                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                                  selectedGenre === g
                                    ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white shadow-sm'
                                    : 'border-purple-400/20 bg-[#120d31]/65 text-purple-200/75 hover:border-purple-300/40 hover:text-white'
                                }`}
                              >
                                <span>{g}</span>
                                <span className="ml-1 text-[10px] opacity-70">
                                  ({count})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Collapsible Artist, #Sub-Genre & Trial 5 Organiser Drawer */}
                    {showOrganiserDrawer && (
                      <div className="space-y-2.5 border-t border-purple-400/15 pt-2.5">
                        {/* Artist Filter Row (Compact Pills + Optional Inline Filter — No Giant <select>!) */}
                        {(artistsOverview.list.length > 0 ||
                          selectedArtist !== 'All') && (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                              <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-fuchsia-300/85">
                                <UserIcon className="h-3 w-3" />
                                <span>Artist:</span>
                              </span>

                              <button
                                type="button"
                                onClick={() => setSelectedArtist('All')}
                                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                  selectedArtist === 'All'
                                    ? 'border-fuchsia-400/65 bg-fuchsia-500/25 text-fuchsia-100'
                                    : 'border-purple-400/20 bg-[#120d31]/65 text-purple-200/75 hover:text-white'
                                }`}
                              >
                                All ({artistsOverview.totalInScope})
                              </button>

                              {filteredArtistPills.map(({ label, count }) => {
                                const active =
                                  selectedArtist.toLowerCase() ===
                                  label.toLowerCase();
                                return (
                                  <button
                                    key={label}
                                    type="button"
                                    onClick={() => handleSelectArtist(label)}
                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                                      active
                                        ? 'border-fuchsia-400/70 bg-gradient-to-r from-fuchsia-600/80 to-indigo-600/80 text-white shadow-sm'
                                        : 'border-purple-400/20 bg-[#0d0926]/80 text-purple-100/85 hover:border-fuchsia-300/45 hover:text-white'
                                    }`}
                                  >
                                    <span>{label}</span>
                                    <span className="text-[10px] opacity-70">
                                      ({count})
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            {artistsOverview.list.length > 10 && (
                              <div className="relative w-full sm:w-44">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-purple-300/60" />
                                <input
                                  type="text"
                                  value={artistFilterQuery}
                                  onChange={(e) =>
                                    setArtistFilterQuery(e.target.value)
                                  }
                                  placeholder={`Find across ${artistsOverview.list.length} artists...`}
                                  className="w-full rounded-lg border border-purple-400/25 bg-[#0c0824] py-1 pl-7 pr-6 text-base text-white placeholder-purple-300/45 focus:border-fuchsia-400 focus:outline-none sm:text-[11px]"
                                />
                                {artistFilterQuery && (
                                  <button
                                    type="button"
                                    onClick={() => setArtistFilterQuery('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-purple-300/70 hover:text-white"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Contextual #Sub-Genre Tags Row */}
                        {selectedGenre !== 'All' &&
                          (subGenreOverview.tags.length > 0 ||
                            selectedSubGenres.length > 0 ||
                            onlyUntaggedSubGenres ||
                            subGenreOverview.untaggedCount > 0) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-400/10 pt-2">
                              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                                <span className="mr-0.5 inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-300/85">
                                  <Hash className="h-3 w-3" />
                                  <span>Sub-Genres:</span>
                                </span>

                                {subGenreOverview.tags.map(({ label, count }) => {
                                  const active = selectedSubGenres.some(
                                    (s) =>
                                      s.toLowerCase() === label.toLowerCase()
                                  );
                                  return (
                                    <button
                                      key={label}
                                      type="button"
                                      onClick={() =>
                                        handleToggleSubGenreFilter(label)
                                      }
                                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                        active
                                          ? 'border-sky-400/70 bg-sky-500/25 text-sky-100'
                                          : 'border-sky-400/20 bg-[#0d0926]/80 text-sky-200/80 hover:border-sky-300/50 hover:text-white'
                                      }`}
                                    >
                                      <span className="text-sky-300">#</span>
                                      <span>{label}</span>
                                      <span className="text-[10px] opacity-70">
                                        ({count})
                                      </span>
                                    </button>
                                  );
                                })}

                                {subGenreOverview.untaggedCount > 0 &&
                                  subGenreOverview.tags.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOnlyUntaggedSubGenres((prev) => {
                                          const next = !prev;
                                          if (next) setSelectedSubGenres([]);
                                          return next;
                                        });
                                      }}
                                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                                        onlyUntaggedSubGenres
                                          ? 'border-amber-400/65 bg-amber-500/25 text-amber-100'
                                          : 'border-purple-400/20 bg-[#0d0926]/55 text-purple-300/70 hover:text-amber-100'
                                      }`}
                                    >
                                      Untagged ({subGenreOverview.untaggedCount})
                                    </button>
                                  )}
                              </div>

                              {(selectedSubGenres.length > 0 ||
                                onlyUntaggedSubGenres) && (
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {selectedSubGenres.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSubGenreMatchMode((m) =>
                                          m === 'any' ? 'all' : 'any'
                                        )
                                      }
                                      className="rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200"
                                    >
                                      {subGenreMatchMode === 'any'
                                        ? 'Match: Any'
                                        : 'Match: All'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSubGenres([]);
                                      setOnlyUntaggedSubGenres(false);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-purple-400/25 bg-[#120d31] px-2 py-0.5 text-[10px] font-semibold text-purple-200 hover:text-rose-200"
                                  >
                                    <X className="h-3 w-3" />
                                    <span>Clear</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                        {/* Trial 5: Compact Harmonic DJ Pill Row */}
                        {harmonicTrialEnabled && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-400/20 pt-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                                <Activity className="h-3 w-3 text-emerald-300" />
                                <span>BPM / Energy</span>
                              </span>

                              {(
                                [
                                  ['All', 'Any BPM'],
                                  ['downtempo', '<100'],
                                  ['midtempo', '100–128'],
                                  ['uptempo', '129+'],
                                ] as const
                              ).map(([val, label]) => (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() => setHarmonicTempoFilter(val)}
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                                    harmonicTempoFilter === val
                                      ? 'border-emerald-400/65 bg-emerald-500/25 text-emerald-100'
                                      : 'border-purple-400/20 bg-[#0d0926]/80 text-purple-200/80 hover:text-white'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}

                              <span className="mx-0.5 text-purple-400/40">·</span>

                              {(
                                [
                                  ['All', 'Any Energy'],
                                  ['chill', 'Chill'],
                                  ['groove', 'Groove'],
                                  ['high', 'High'],
                                ] as const
                              ).map(([val, label]) => (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() =>
                                    setHarmonicEnergyFilter(
                                      val as 'All' | TrackEnergyLevel
                                    )
                                  }
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                                    harmonicEnergyFilter === val
                                      ? 'border-emerald-400/65 bg-emerald-500/25 text-emerald-100'
                                      : 'border-purple-400/20 bg-[#0d0926]/80 text-purple-200/80 hover:text-white'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={handleApplyHarmonicMixOrder}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/30"
                              title="Order upcoming queue by Camelot wheel & smooth BPM step"
                            >
                              <Sparkles className="h-3 w-3 text-emerald-300" />
                              <span>Harmonic Mix Queue</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Configurable N-Per-Row Track Grid (Default: 4 per row with 100%-card-width titles) */}
              {paginatedTracks.length === 0 ? (
                <div className="galaxy-card rounded-3xl p-10 text-center sm:p-12">
                  <Music className="mx-auto mb-3 h-11 w-11 text-purple-300/60" />
                  <h3 className="font-heading text-lg font-bold text-white">
                    {activeTab === 'my-uploads'
                      ? "You haven't uploaded any music files yet"
                      : onlyFavouritesFilter
                      ? 'No Favourites saved yet'
                      : 'No cosmic tracks match your current filter'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-purple-200/70">
                    {onlyFavouritesFilter
                      ? 'Click the ★ star icon on any song card or in the player to bookmark browser Favourites!'
                      : activeTab === 'my-uploads'
                      ? 'Upload individual audio files or an entire music folder — configure who can edit them anytime.'
                      : 'Try clearing your search filter or upload new music tracks to the galaxy!'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (onlyFavouritesFilter) {
                        setOnlyFavouritesFilter(false);
                      } else if (!currentUser) {
                        setAuthModalOpen(true);
                      } else {
                        setUploadPrefillRequest(null);
                        setUploadModalOpen(true);
                      }
                    }}
                    className="galaxy-btn-primary mt-5 inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold text-white sm:text-sm"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {onlyFavouritesFilter ? 'Show All Tracks' : 'Upload Music or Folder'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className={`grid gap-3.5 ${GRID_COLUMNS_CLASS[filesPerRow]}`}>
                  {paginatedTracks.map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      isCurrentTrack={currentTrackId === track.id}
                      isPlaying={isPlaying}
                      isFavourite={favouriteTrackIds.has(track.id)}
                      onToggleFavourite={handleToggleFavourite}
                      currentUser={currentUser}
                      isDevMode={isDevMode}
                      editablePlaylists={editablePlaylists}
                      selectionMode={selectionMode || selectedTrackIds.size > 0}
                      isSelected={selectedTrackIds.has(track.id)}
                      onToggleSelect={handleToggleSelectTrack}
                      onPlayToggle={handlePlayToggleTrack}
                      onVote={handleVote}
                      onEditTrack={(targetTrack, devEdit) =>
                        setEditingTarget({ track: targetTrack, asDevMode: devEdit })
                      }
                      onDeleteOwn={handleDeleteOwnTrack}
                      onDeleteAsDev={handleDeleteAsDeveloper}
                      onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
                      onQuickCreatePlaylistWithTrack={handleQuickCreatePlaylistWithTrack}
                      onFilterByUploader={(u) => {
                        setActiveTab('discover');
                        setUploaderFilter(u);
                      }}
                      onFilterByArtist={handleSelectArtist}
                      activeArtist={
                        selectedArtist !== 'All' ? selectedArtist : null
                      }
                      onFilterByGenre={(g) => {
                        handleSelectGenre(selectedGenre === g ? 'All' : g);
                      }}
                      onFilterBySubGenre={(sg) =>
                        handleToggleSubGenreFilter(sg, track.genre || 'Cosmic')
                      }
                      activeSubGenres={
                        selectedGenre !== 'All' ? selectedSubGenres : []
                      }
                      uploaderAvatarUrl={
                        resolvedUserAvatars[
                          track.uploaderUsername.toLowerCase()
                        ] || null
                      }
                      onPlayNext={handlePlayNext}
                      onAddToQueue={handleAddToQueue}
                      onOpenUserProfile={(u) => setActiveProfileUsername(u)}
                      isOfflineCached={offlineCachedIdsSet.has(track.id)}
                      isOfflineBusy={offlineBusyTrackIds.has(track.id)}
                      onToggleOfflineVault={handleToggleOfflineVaultTrack}
                      harmonicSignature={harmonicCache[track.id] || null}
                      harmonicTrialEnabled={harmonicTrialEnabled}
                      onRequireAuth={() => {
                        pushToast('Sign in or create a quick account first!');
                        setAuthModalOpen(true);
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Pagination Footer Controls */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-purple-400/20 bg-[#0c0824]/75 px-3.5 py-2.5">
                  <span className="text-xs text-purple-200/80">
                    Showing{' '}
                    <strong className="text-white">
                      {(safePage - 1) * pageSize + 1}–
                      {Math.min(safePage * pageSize, visibleTracks.length)}
                    </strong>{' '}
                    of{' '}
                    <strong className="text-white">
                      {visibleTracks.length}
                    </strong>
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-2.5 text-xs font-semibold text-purple-100 hover:border-sky-400/50 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Prev</span>
                    </button>

                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter(
                        (num) =>
                          totalPages <= 5 ||
                          num === 1 ||
                          num === totalPages ||
                          Math.abs(num - safePage) <= 1
                      )
                      .map((num, i, arr) => {
                        const prev = arr[i - 1];
                        const showEllipsis = prev && num - prev > 1;
                        return (
                          <React.Fragment key={num}>
                            {showEllipsis && (
                              <span className="px-1 text-xs text-purple-300/60">
                                …
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(num)}
                              className={`h-8 min-w-8 rounded-xl border px-2.5 text-xs font-bold transition ${
                                safePage === num
                                  ? 'border-sky-400/65 bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow'
                                  : 'border-purple-400/20 bg-[#120d31]/85 text-purple-200 hover:border-purple-300/45 hover:text-white'
                              }`}
                            >
                              {num}
                            </button>
                          </React.Fragment>
                        );
                      })}

                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-2.5 text-xs font-semibold text-purple-100 hover:border-sky-400/50 disabled:opacity-40"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Floating Multi-Select Constellation Bar */}
      {selectedTrackIds.size > 0 && (
        <div
          className={`fixed left-1/2 z-40 w-[calc(100%-1.25rem)] max-w-xl -translate-x-1/2 transition-all ${
            currentTrack ? 'bottom-[6.75rem] sm:bottom-24' : 'bottom-20 sm:bottom-20'
          }`}
        >
          <div className="galaxy-glass flex flex-wrap items-center justify-between gap-2 rounded-2xl border-sky-400/45 px-3 py-2 shadow-2xl sm:px-4 sm:py-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 min-w-6 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-sky-400 px-1.5 text-xs font-bold text-white">
                {selectedTrackIds.size}
              </span>
              <span className="text-xs font-semibold text-white">
                selected
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    pushToast('Sign in or create an account to save playlists!');
                    setAuthModalOpen(true);
                    return;
                  }
                  setBulkPlaylistModalOpen(true);
                }}
                className="galaxy-btn-primary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-white sm:px-3"
              >
                <ListPlus className="h-3.5 w-3.5" />
                <span>+ Playlist</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!currentUser && !isDevMode) {
                    pushToast('Sign in or unlock Developer Mode to mass-edit tracks!');
                    setAuthModalOpen(true);
                    return;
                  }
                  setBulkEditModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-400/45 bg-sky-500/20 px-2.5 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/30 sm:px-3"
                title="Mass change Main Genre, Sub-Genre Tags, Composer Name, or Edit Permissions"
              >
                <Layers className="h-3.5 w-3.5 text-sky-300" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const ids = selectedTracksList.map((t) => t.id);
                  if (ids.length === 0) return;
                  setStreamMode('none');
                  setQueueIds(ids);
                  setCurrentTrackId(ids[0]);
                  setIsPlaying(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/35 bg-purple-500/15 px-2.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-500/25 sm:px-3"
              >
                <Play className="h-3.5 w-3.5 fill-current text-sky-300" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedTrackIds(new Set());
                  setSelectionMode(false);
                }}
                className="rounded-xl p-2 text-purple-300/75 hover:bg-purple-500/20 hover:text-white"
                title="Clear selection"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent Galaxy Audio Player (Includes Pre-Play Idle Volume Bar!) */}
      <GalaxyPlayer
        currentTrack={currentTrack}
        hasCatalogTracks={tracks.length > 0}
        isPlaying={isPlaying}
        isFavourite={Boolean(currentTrack && favouriteTrackIds.has(currentTrack.id))}
        onToggleFavourite={handleToggleFavourite}
        shuffle={shuffle}
        repeatMode={repeatMode}
        streamMode={streamMode}
        activeRoomSlug={activeRoom?.slug || null}
        forcedSeek={forcedSeek}
        onResyncGlobalStream={() => {
          if (streamMode === 'constellation-room') {
            handleTuneInConstellationRoom();
          } else {
            handleTuneInGlobalStream();
          }
        }}
        onQuickPlayCatalog={() => {
          const pool = visibleTracks.length > 0 ? visibleTracks : tracks;
          if (pool.length === 0) return;
          setStreamMode('none');
          setQueueIds(pool.map((t) => t.id));
          setCurrentTrackId(pool[0].id);
          setIsPlaying(true);
        }}
        onPlayPause={() => setIsPlaying((p) => !p)}
        onNext={() => stepTrack(1, false)}
        onPrevious={() => stepTrack(-1, false)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onTrackEnded={() => stepTrack(1, true)}
        onVote={handleVote}
        upNextQueue={upNextQueueTracks}
        upcomingContextTracks={upcomingContextTracks}
        onJumpToQueuedIndex={handleJumpToQueuedIndex}
        onMoveQueuedItem={handleMoveQueuedItem}
        onRemoveQueuedIndex={handleRemoveQueuedIndex}
        onClearQueue={handleClearQueue}
        onPlayContextTrack={handlePlayToggleTrack}
        onOpenUserProfile={(u) => setActiveProfileUsername(u)}
        harmonicTrialEnabled={harmonicTrialEnabled}
        onToggleHarmonicTrial={handleToggleHarmonicTrial}
        harmonicSignatures={harmonicCache}
        onApplyHarmonicFlow={handleApplyHarmonicMixOrder}
        onWrappedUpdated={() => setWrappedTick((n) => n + 1)}
      />

      {/* Modals */}
      <CosmicWrappedModal
        open={cosmicWrappedModalOpen}
        report={cosmicWrappedReport}
        username={currentUser?.username || null}
        onPlayTrack={handlePlayToggleTrack}
        onResetStats={() => {
          resetCosmicWrappedData();
          setWrappedTick((n) => n + 1);
          pushToast('Reset your local Cosmic Wrapped stats.');
        }}
        onClose={() => setCosmicWrappedModalOpen(false)}
      />

      <SanctuaryThemeModal
        open={sanctuaryThemeModalOpen}
        activeThemeId={sanctuaryThemeId}
        starfieldReactive={starfieldReactive}
        onSelectTheme={handleSelectSanctuaryTheme}
        onToggleStarfieldReactive={handleToggleStarfieldReactive}
        onClose={() => setSanctuaryThemeModalOpen(false)}
      />

      <OfflineVaultModal
        open={offlineVaultModalOpen}
        tracks={tracks}
        favouriteTracks={tracks.filter((t) => favouriteTrackIds.has(t.id))}
        manifest={offlineManifest}
        onPlayTrack={handlePlayToggleTrack}
        onRemoveTrackFromVault={async (trackId) => {
          const next = await removeTrackFromOfflineVault(trackId);
          setOfflineManifest(next);
          pushToast('Removed song from Offline Starlight Vault.');
        }}
        onCacheTracksBatch={async (batch, onProgress) => {
          const next = await cacheTracksBatchInOfflineVault(batch, onProgress);
          setOfflineManifest(next);
          pushToast(`Saved ${batch.length} songs into Offline Starlight Vault!`);
        }}
        onClearVault={handleClearOfflineVault}
        onClose={() => setOfflineVaultModalOpen(false)}
      />
      <StargazerProfileModal
        open={Boolean(activeProfileUsername)}
        username={activeProfileUsername}
        currentUser={currentUser}
        publicProfiles={publicProfiles}
        userAvatars={resolvedUserAvatars}
        tracks={tracks}
        playlists={playlists}
        communityPosts={posts}
        musicRequests={requests}
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        onPlayTrack={handlePlayToggleTrack}
        onSelectPlaylist={(plId) => {
          setActiveProfileUsername(null);
          setDeepLinkPlaylistId(plId);
          setActiveTab('playlists');
        }}
        onUpdateOwnProfile={handleUpdateOwnProfile}
        onChangePassword={handleChangePassword}
        onDeleteOwnAccount={handleDeleteOwnAccount}
        onOpenAvatarSettings={() => {
          setActiveProfileUsername(null);
          setProfilePictureModalOpen(true);
        }}
        onClose={() => setActiveProfileUsername(null)}
      />
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />

      <ProfilePictureModal
        isOpen={profilePictureModalOpen}
        currentUser={currentUser}
        onClose={() => setProfilePictureModalOpen(false)}
        onSaveProfilePicture={handleSaveProfilePicture}
      />

      <UploadModal
        isOpen={uploadModalOpen}
        currentUser={currentUser}
        allTracks={tracks}
        prefillRequest={uploadPrefillRequest}
        onClose={() => {
          setUploadModalOpen(false);
          setUploadPrefillRequest(null);
        }}
        onPauseBackgroundPlayer={() => setIsPlaying(false)}
        onUploadBatch={handleUploadBatch}
      />

      <EditTrackModal
        track={editingTarget?.track ?? null}
        allTracks={tracks}
        currentUser={currentUser}
        isDevMode={isDevMode}
        asDevMode={editingTarget?.asDevMode ?? false}
        onClose={() => setEditingTarget(null)}
        onSave={handleSaveTrackEdit}
      />

      <EditPermissionsModal
        isOpen={editPermissionsModalOpen}
        currentUser={currentUser}
        myUploadedTracks={myUploadedTracks}
        onClose={() => setEditPermissionsModalOpen(false)}
        onApplyToAllMyUploads={handleApplyPermissionsToAllMyUploads}
      />

      <BulkPlaylistModal
        isOpen={bulkPlaylistModalOpen}
        selectedTracks={selectedTracksList}
        editablePlaylists={editablePlaylists}
        onClose={() => setBulkPlaylistModalOpen(false)}
        onAddTracksToPlaylists={handleBulkAddTracksToPlaylists}
        onCreatePlaylistWithTracks={handleBulkCreatePlaylistWithTracks}
      />

      <BulkEditTracksModal
        isOpen={bulkEditModalOpen}
        selectedTracks={selectedTracksList}
        allTracks={tracks}
        currentUser={currentUser}
        isDevMode={isDevMode}
        onClose={() => setBulkEditModalOpen(false)}
        onApplyBulkEdit={handleApplyBulkEdit}
      />

      <DevModeModal
        isOpen={devModalOpen}
        isDevMode={isDevMode}
        storageMode={backend?.mode || 'local'}
        currentUser={currentUser}
        tracks={tracks}
        playlists={playlists}
        posts={posts}
        requests={requests}
        publicProfiles={publicProfiles}
        registeredUsers={registeredUsers}
        loadingUsers={loadingUsers}
        storageStats={storageStats}
        loadingStorageStats={loadingStorageStats}
        onRefreshUsers={handleRefreshRegisteredUsers}
        onRefreshStorageStats={handleRefreshStorageStats}
        onFilterByUploader={(u) => {
          setActiveTab('discover');
          setUploaderFilter(u);
        }}
        onOpenUserProfile={(u) => setActiveProfileUsername(u)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onClose={() => setDevModalOpen(false)}
        onUnlockDevMode={handleUnlockDevMode}
        onLockDevMode={handleLockDevMode}
        onEditTrackAsDev={(track) => setEditingTarget({ track, asDevMode: true })}
        onDeleteTrackAsDev={handleDeleteAsDeveloper}
        onToggleTrackGlobalStreamAsDev={handleToggleGlobalStreamExclusionAsDev}
        onDeleteUserAsDev={handleDeleteUserAsDeveloper}
        onRestoreStarterTracks={handleRestoreStarterTracks}
        onApplyCloudConfig={handleApplyCloudConfig}
      />

      {/* Toast Stack */}
      <div className="pointer-events-none fixed right-3 top-16 z-50 flex max-w-[calc(100vw-1.5rem)] flex-col gap-2 sm:right-4 sm:top-20">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-xl backdrop-blur-xl ${
              toast.tone === 'error'
                ? 'border-rose-400/50 bg-rose-950/85 text-rose-100'
                : 'border-sky-400/40 bg-[#130e36]/90 text-purple-50'
            }`}
          >
            {toast.text}
          </div>
        ))}
      </div>
    </div>
  );
};
