import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Filter,
  ListPlus,
  Music,
  Play,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  CloudConfig,
  CreatePlaylistInput,
  MusicBackend,
  Playlist,
  Track,
  UpdateTrackInput,
  UploadTrackInput,
  User,
  VoteValue,
} from './types';
import { verifyDeveloperPasscode } from './config/security';
import { initializeBackend, saveCloudConfig } from './services/storageAdapter';
import { IndexedDbBackend } from './services/indexedDbBackend';
import {
  buildRandomizedTrackIds,
  calibrateServerClockOffsetMs,
  computeGlobalSyncedStreamState,
  loadPersonalStreamPrefs,
  savePersonalStreamPrefs,
} from './utils/galaxyStreamSync';
import { StarfieldCanvas } from './components/StarfieldCanvas';
import { ActiveTab, Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { TrackCard } from './components/TrackCard';
import { AuthModal } from './components/AuthModal';
import { BatchUploadOptions, UploadModal } from './components/UploadModal';
import { EditTrackModal } from './components/EditTrackModal';
import { BulkPlaylistModal } from './components/BulkPlaylistModal';
import { PlaylistView } from './components/PlaylistView';
import { GalaxyStreamsView, StreamMode } from './components/GalaxyStreamsView';
import { DevModeModal } from './components/DevModeModal';
import { GalaxyPlayer, RepeatMode } from './components/GalaxyPlayer';

type SortOption = 'newest' | 'most-liked' | 'alphabetical';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

export const App: React.FC = () => {
  const [backend, setBackend] = useState<MusicBackend | null>(null);
  const [localHelper, setLocalHelper] = useState<IndexedDbBackend | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [uploaderFilter, setUploaderFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  // Multi-select state for batch adding tracks to playlists
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedTrackIds, setSelectedTrackIds] = useState<Set<string>>(new Set());
  const [bulkPlaylistModalOpen, setBulkPlaylistModalOpen] = useState(false);

  // Modals & Edit state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{
    track: Track;
    asDevMode: boolean;
  } | null>(null);

  // Developer Mode state (kept in memory/sessionStorage only while tab is open)
  const [devPasscode, setDevPasscode] = useState<string | null>(() =>
    sessionStorage.getItem('astral_dev_passcode_session')
  );
  const isDevMode = Boolean(devPasscode);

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
    const [session, loadedTracks, loadedPlaylists] = await Promise.all([
      activeBackend.getCurrentSession(),
      activeBackend.listTracks(),
      activeBackend.listPlaylists(),
    ]);
    const user = session?.user ?? null;
    setCurrentUser(user);
    setTracks(loadedTracks);
    setPlaylists(loadedPlaylists);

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

  // Keep Global Synced Galaxy Stream locked in step across track boundaries for all tuned-in users
  useEffect(() => {
    if (streamMode !== 'global-synced' || !isPlaying || tracks.length === 0) return;

    const syncTick = () => {
      const snap = computeGlobalSyncedStreamState(tracks, Date.now() + clockOffsetMs);
      if (!snap) return;
      if (snap.currentTrack.id !== currentTrackId) {
        setCurrentTrackId(snap.currentTrack.id);
        setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
      }
    };

    const interval = window.setInterval(syncTick, 400);
    return () => window.clearInterval(interval);
  }, [streamMode, isPlaying, tracks, clockOffsetMs, currentTrackId]);

  // Auth handlers
  const handleRegister = async (username: string, password: string) => {
    if (!backend) return;
    const session = await backend.register(username, password);
    setCurrentUser(session.user);
    await refreshAllData(backend);
    pushToast(`Welcome to the cosmos, @${session.user.username}!`);
  };

  const handleLogin = async (username: string, password: string) => {
    if (!backend) return;
    const session = await backend.login(username, password);
    setCurrentUser(session.user);
    await refreshAllData(backend);
    pushToast(`Signed in as @${session.user.username}`);
  };

  const handleLogout = async () => {
    if (!backend) return;
    await backend.logout();
    setCurrentUser(null);
    if (activeTab === 'my-uploads') setActiveTab('discover');
    await refreshAllData(backend);
    pushToast('Signed out.');
  };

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

    const [nextTracks, nextPlaylists] = await Promise.all([
      backend.listTracks(),
      backend.listPlaylists(),
    ]);
    setTracks(nextTracks);
    setPlaylists(nextPlaylists);

    const newIds = uploadedTracks.map((t) => t.id);
    setStreamMode('none');
    setQueueIds([...newIds, ...nextTracks.map((t) => t.id).filter((id) => !newIds.includes(id))]);
    setCurrentTrackId(uploadedTracks[0].id);
    setIsPlaying(true);

    if (uploadedTracks.length === 1) {
      pushToast(`Uploaded "${uploadedTracks[0].title}"!`);
    } else if (options?.createPlaylistName) {
      pushToast(
        `Uploaded ${uploadedTracks.length} tracks & created playlist "${options.createPlaylistName}"!`
      );
    } else {
      pushToast(`Uploaded all ${uploadedTracks.length} music tracks!`);
    }
  };

  // Edit Track handler (Owner edit OR Developer Mode free edit)
  const handleSaveTrackEdit = async (
    trackId: string,
    input: UpdateTrackInput,
    asDevMode: boolean
  ) => {
    if (!backend) return;
    const updated = await backend.updateTrack(
      trackId,
      input,
      asDevMode && devPasscode ? { devPasscode } : undefined
    );
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)));
    pushToast(
      asDevMode
        ? `Developer Mode: Updated "${updated.title}"`
        : `Updated "${updated.title}"!`
    );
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
    if (!backend || !devPasscode) return;
    try {
      await backend.deleteTrack(trackId, { devPasscode });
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

  // Developer Mode unlock / lock
  const handleUnlockDevMode = async (passcode: string): Promise<boolean> => {
    const ok = await verifyDeveloperPasscode(passcode);
    if (ok) {
      const trimmed = passcode.trim();
      setDevPasscode(trimmed);
      sessionStorage.setItem('astral_dev_passcode_session', trimmed);
      pushToast('Developer Moderation Mode unlocked!');
      return true;
    }
    return false;
  };

  const handleLockDevMode = () => {
    setDevPasscode(null);
    sessionStorage.removeItem('astral_dev_passcode_session');
    pushToast('Developer Mode locked.');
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
    const snap = computeGlobalSyncedStreamState(tracks, Date.now() + clockOffsetMs);
    if (!snap) return;
    setStreamMode('global-synced');
    setShuffle(false);
    setCurrentTrackId(snap.currentTrack.id);
    setForcedSeek({ sec: snap.offsetSec, token: Date.now() });
    setIsPlaying(true);
    pushToast(`Tuned in live: "${snap.currentTrack.title}" (synced for all listeners)`);
  }, [tracks, clockOffsetMs, pushToast]);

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

  const handleSetAllTracksEnabled = (enable: boolean) => {
    const next = enable ? new Set<string>() : new Set(tracks.map((t) => t.id));
    persistDisabledSet(next);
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

  // Playlist & Multi-Select handlers
  const myPlaylists = useMemo(
    () =>
      currentUser
        ? playlists.filter((p) => p.ownerId === currentUser.id)
        : [],
    [playlists, currentUser]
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

  const handleBulkAddTracksToPlaylists = async (
    playlistIds: string[],
    trackIds: string[]
  ) => {
    if (!backend) return;
    try {
      for (const plId of playlistIds) {
        await backend.addTracksToPlaylist(plId, trackIds);
      }
      setPlaylists(await backend.listPlaylists());
      setSelectedTrackIds(new Set());
      setSelectionMode(false);
      pushToast(
        `Added ${trackIds.length} ${
          trackIds.length === 1 ? 'track' : 'tracks'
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
    currentlyIn: boolean
  ) => {
    if (!backend) return;
    try {
      if (currentlyIn) {
        await backend.removeTrackFromPlaylist(playlistId, trackId);
        pushToast('Removed track from playlist.');
      } else {
        await backend.addTrackToPlaylist(playlistId, trackId);
        pushToast('Added track to playlist!');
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
    setCurrentTrackId(startTrackId && ordered.includes(startTrackId) ? startTrackId : ordered[0]);
    setIsPlaying(true);
  };

  // Filtered & sorted tracks
  const genres = useMemo(() => {
    const set = new Set<string>();
    tracks.forEach((t) => {
      if (t.genre) set.add(t.genre);
    });
    return ['All', ...Array.from(set)];
  }, [tracks]);

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = tracks.filter((t) => {
      if (activeTab === 'my-uploads' && (!currentUser || t.uploaderId !== currentUser.id)) {
        return false;
      }
      if (uploaderFilter && t.uploaderUsername.toLowerCase() !== uploaderFilter.toLowerCase()) {
        return false;
      }
      if (selectedGenre !== 'All' && t.genre !== selectedGenre) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.uploaderUsername.toLowerCase().includes(q.replace(/^@/, ''))
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'most-liked') {
        return b.likes - a.likes || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'alphabetical') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [tracks, activeTab, currentUser, uploaderFilter, selectedGenre, searchQuery, sortBy]);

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
        // Finished personal shuffle cycle -> generate fresh non-repeating randomized order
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
          onLogout={handleLogout}
          onOpenUpload={() => {
            if (!currentUser) {
              pushToast('Create an account or sign in first to upload music!');
              setAuthModalOpen(true);
            } else {
              setUploadModalOpen(true);
            }
          }}
          isDevMode={isDevMode}
          onOpenDevModal={() => setDevModalOpen(true)}
          storageMode={backend?.mode || 'local'}
          streamMode={isPlaying ? streamMode : 'none'}
        />

        <main className="mx-auto max-w-7xl space-y-6 px-3 py-5 sm:space-y-7 sm:px-6 sm:py-8">
          {activeTab === 'discover' && (
            <HeroBanner
              currentUser={currentUser}
              trackCount={tracks.length}
              playlistCount={playlists.length}
              totalLikes={totalLikes}
              onOpenUpload={() => {
                if (!currentUser) {
                  setAuthModalOpen(true);
                } else {
                  setUploadModalOpen(true);
                }
              }}
              onOpenAuth={() => setAuthModalOpen(true)}
              onTuneInGlobalStream={() => {
                setActiveTab('streams');
                handleTuneInGlobalStream();
              }}
              onOpenPersonalStream={() => {
                setActiveTab('streams');
                launchPersonalStream(false);
              }}
            />
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <Sparkles className="h-9 w-9 animate-spin text-purple-300" />
              <p className="mt-3 text-sm text-purple-200/80">
                Charting the musical cosmos...
              </p>
            </div>
          ) : activeTab === 'streams' ? (
            <GalaxyStreamsView
              tracks={tracks}
              playlists={playlists}
              clockOffsetMs={clockOffsetMs}
              streamMode={streamMode}
              isPlaying={isPlaying}
              currentTrackId={currentTrackId}
              disabledTrackIds={disabledTrackIds}
              onTuneInGlobalStream={handleTuneInGlobalStream}
              onStopStream={() => {
                setIsPlaying(false);
                setStreamMode('none');
              }}
              onStartPersonalStream={() => launchPersonalStream(false)}
              onReshufflePersonalStream={() => launchPersonalStream(true)}
              onToggleTrackEnabled={handleToggleTrackEnabled}
              onTogglePlaylistEnabled={handleTogglePlaylistEnabled}
              onSetAllTracksEnabled={handleSetAllTracksEnabled}
            />
          ) : activeTab === 'playlists' ? (
            <PlaylistView
              playlists={playlists}
              tracks={tracks}
              currentUser={currentUser}
              isDevMode={isDevMode}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              onCreatePlaylist={handleCreatePlaylist}
              onPlayPlaylist={handlePlayPlaylist}
              onRemoveTrack={async (plId, trId) => {
                if (!backend) return;
                await backend.removeTrackFromPlaylist(plId, trId);
                setPlaylists(await backend.listPlaylists());
              }}
              onReorderTracks={async (plId, trIds) => {
                if (!backend) return;
                await backend.reorderPlaylistTracks(plId, trIds);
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
              onAddTracksToPlaylist={async (plId, trIds) => {
                if (!backend) return;
                await backend.addTracksToPlaylist(plId, trIds);
                setPlaylists(await backend.listPlaylists());
                pushToast(
                  `Added ${trIds.length} ${trIds.length === 1 ? 'track' : 'tracks'} to playlist!`
                );
              }}
              onRequireAuth={() => setAuthModalOpen(true)}
            />
          ) : (
            <section className="space-y-5">
              {/* Feed Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-heading text-xl font-bold text-white sm:text-2xl">
                    {activeTab === 'my-uploads'
                      ? `My Uploaded Music (@${currentUser?.username})`
                      : 'Cosmic Music Feed'}
                  </h2>

                  {uploaderFilter && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/20 px-3 py-1 text-xs font-semibold text-sky-100">
                      Uploaded by @{uploaderFilter}
                      <button
                        type="button"
                        onClick={() => setUploaderFilter(null)}
                        className="hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Multi-Select Mode Controls */}
                  {visibleTracks.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectionMode((prev) => {
                            if (prev) setSelectedTrackIds(new Set());
                            return !prev;
                          });
                        }}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          selectionMode || selectedTrackIds.size > 0
                            ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                            : 'border-purple-400/25 bg-[#120d31]/85 text-purple-100 hover:border-sky-400/45'
                        }`}
                      >
                        <CheckSquare className="h-3.5 w-3.5 text-sky-300" />
                        <span>
                          {selectionMode ? 'Done Selecting' : 'Select Multiple'}
                        </span>
                      </button>

                      {(selectionMode || selectedTrackIds.size > 0) && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTrackIds(
                              new Set(visibleTracks.map((t) => t.id))
                            )
                          }
                          className="min-h-9 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:border-sky-400/50"
                        >
                          Select All ({visibleTracks.length})
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <Filter className="h-4 w-4 text-purple-300/70" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      aria-label="Sort tracks"
                      className="min-h-9 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-3 py-1.5 text-xs font-medium text-purple-100 focus:border-sky-400 focus:outline-none"
                    >
                      <option value="newest">Newest First</option>
                      <option value="most-liked">Most Liked</option>
                      <option value="alphabetical">Title (A–Z)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Genre Filter Pills */}
              {genres.length > 2 && (
                <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  {genres.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSelectedGenre(g)}
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                        selectedGenre === g
                          ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/80 to-indigo-600/80 text-white shadow-sm'
                          : 'border-purple-400/20 bg-[#120d31]/65 text-purple-200/75 hover:border-purple-300/40 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}

              {/* Spacious 2-Column Track Cards Grid for Full Song Titles */}
              {visibleTracks.length === 0 ? (
                <div className="galaxy-card rounded-3xl p-10 text-center sm:p-12">
                  <Music className="mx-auto mb-3 h-11 w-11 text-purple-300/60" />
                  <h3 className="font-heading text-lg font-bold text-white">
                    {activeTab === 'my-uploads'
                      ? "You haven't uploaded any music files yet"
                      : 'No cosmic tracks match your current filter'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-purple-200/70">
                    {activeTab === 'my-uploads'
                      ? 'Upload individual audio files or an entire music folder — you can edit or delete your own uploads anytime.'
                      : 'Try clearing your search filter or upload new music tracks to the galaxy!'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) setAuthModalOpen(true);
                      else setUploadModalOpen(true);
                    }}
                    className="galaxy-btn-primary mt-5 inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold text-white sm:text-sm"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Upload Music or Folder</span>
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {visibleTracks.map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      isCurrentTrack={currentTrackId === track.id}
                      isPlaying={isPlaying}
                      currentUser={currentUser}
                      isDevMode={isDevMode}
                      myPlaylists={myPlaylists}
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
                      onRequireAuth={() => {
                        pushToast('Sign in or create a quick account first!');
                        setAuthModalOpen(true);
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Floating Multi-Select Constellation Bar */}
      {selectedTrackIds.size > 0 && (
        <div
          className={`fixed left-1/2 z-40 w-[calc(100%-1.25rem)] max-w-2xl -translate-x-1/2 transition-all ${
            currentTrack ? 'bottom-32 sm:bottom-24' : 'bottom-5'
          }`}
        >
          <div className="galaxy-glass flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-sky-400/45 px-3.5 py-2.5 shadow-2xl sm:px-4 sm:py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 min-w-7 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-sky-400 px-2 text-xs font-bold text-white">
                {selectedTrackIds.size}
              </span>
              <span className="text-xs font-semibold text-white sm:text-sm">
                {selectedTrackIds.size === 1 ? 'Track selected' : 'Tracks selected'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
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
                className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white sm:px-3.5 sm:text-sm"
              >
                <ListPlus className="h-4 w-4" />
                <span>Add to Playlist</span>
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

      {/* Persistent Galaxy Audio Player */}
      <GalaxyPlayer
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        shuffle={shuffle}
        repeatMode={repeatMode}
        streamMode={streamMode}
        forcedSeek={forcedSeek}
        onResyncGlobalStream={handleTuneInGlobalStream}
        onPlayPause={() => setIsPlaying((p) => !p)}
        onNext={() => stepTrack(1, false)}
        onPrevious={() => stepTrack(-1, false)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onTrackEnded={() => stepTrack(1, true)}
        onVote={handleVote}
      />

      {/* Modals */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />

      <UploadModal
        isOpen={uploadModalOpen}
        currentUser={currentUser}
        onClose={() => setUploadModalOpen(false)}
        onPauseBackgroundPlayer={() => setIsPlaying(false)}
        onUploadBatch={handleUploadBatch}
      />

      <EditTrackModal
        track={editingTarget?.track ?? null}
        asDevMode={editingTarget?.asDevMode ?? false}
        onClose={() => setEditingTarget(null)}
        onSave={handleSaveTrackEdit}
      />

      <BulkPlaylistModal
        isOpen={bulkPlaylistModalOpen}
        selectedTracks={selectedTracksList}
        myPlaylists={myPlaylists}
        onClose={() => setBulkPlaylistModalOpen(false)}
        onAddTracksToPlaylists={handleBulkAddTracksToPlaylists}
        onCreatePlaylistWithTracks={handleBulkCreatePlaylistWithTracks}
      />

      <DevModeModal
        isOpen={devModalOpen}
        isDevMode={isDevMode}
        storageMode={backend?.mode || 'local'}
        tracks={tracks}
        onClose={() => setDevModalOpen(false)}
        onUnlockDevMode={handleUnlockDevMode}
        onLockDevMode={handleLockDevMode}
        onEditTrackAsDev={(track) => setEditingTarget({ track, asDevMode: true })}
        onDeleteTrackAsDev={handleDeleteAsDeveloper}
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
