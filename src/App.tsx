import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Filter, Music, Sparkles, Upload, X } from 'lucide-react';
import {
  CloudConfig,
  CreatePlaylistInput,
  MusicBackend,
  Playlist,
  Track,
  UploadTrackInput,
  User,
  VoteValue,
} from './types';
import { verifyDeveloperPasscode } from './config/security';
import { initializeBackend, saveCloudConfig } from './services/storageAdapter';
import { IndexedDbBackend } from './services/indexedDbBackend';
import { StarfieldCanvas } from './components/StarfieldCanvas';
import { ActiveTab, Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { TrackCard } from './components/TrackCard';
import { AuthModal } from './components/AuthModal';
import { UploadModal } from './components/UploadModal';
import { PlaylistView } from './components/PlaylistView';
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

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [devModalOpen, setDevModalOpen] = useState(false);

  // Developer Mode state (kept in memory/sessionStorage only while tab is open)
  const [devPasscode, setDevPasscode] = useState<string | null>(() =>
    sessionStorage.getItem('astral_dev_passcode_session')
  );
  const isDevMode = Boolean(devPasscode);

  // Player & Queue state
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
    setCurrentUser(session?.user ?? null);
    setTracks(loadedTracks);
    setPlaylists(loadedPlaylists);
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
        // Re-validate any stored dev passcode in sessionStorage
        const savedDev = sessionStorage.getItem('astral_dev_passcode_session');
        if (savedDev) {
          const valid = await verifyDeveloperPasscode(savedDev);
          if (!valid && mounted) {
            sessionStorage.removeItem('astral_dev_passcode_session');
            setDevPasscode(null);
          }
        }

        const { backend: initialized, localHelper: helper } = await initializeBackend();
        if (!mounted) return;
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

  // Upload handler
  const handleUploadTrack = async (input: UploadTrackInput) => {
    if (!backend) return;
    const created = await backend.uploadTrack(input);
    const [nextTracks, nextPlaylists] = await Promise.all([
      backend.listTracks(),
      backend.listPlaylists(),
    ]);
    setTracks(nextTracks);
    setPlaylists(nextPlaylists);
    setQueueIds(nextTracks.map((t) => t.id));
    setCurrentTrackId(created.id);
    setIsPlaying(true);
    pushToast(`Uploaded "${created.title}"!`);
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

  // Playlist handlers
  const myPlaylists = useMemo(
    () =>
      currentUser
        ? playlists.filter((p) => p.ownerId === currentUser.id)
        : [],
    [playlists, currentUser]
  );

  const handleCreatePlaylist = async (input: CreatePlaylistInput): Promise<Playlist> => {
    if (!backend) throw new Error('Not ready');
    const created = await backend.createPlaylist(input);
    setPlaylists(await backend.listPlaylists());
    pushToast(`Created playlist "${created.name}"!`);
    return created;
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
    if (currentTrackId === track.id) {
      setIsPlaying((p) => !p);
    } else {
      const contextIds = visibleTracks.some((t) => t.id === track.id)
        ? visibleTracks.map((t) => t.id)
        : tracks.map((t) => t.id);
      setQueueIds(contextIds);
      setCurrentTrackId(track.id);
      setIsPlaying(true);
    }
  };

  const stepTrack = (direction: 1 | -1, endedNaturally = false) => {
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
    <div className="relative min-h-screen pb-32 text-purple-50">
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
        />

        <main className="mx-auto max-w-7xl space-y-7 px-4 py-6 sm:px-6 sm:py-8">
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
              onPlayAll={() => {
                if (tracks.length === 0) return;
                const ids = tracks.map((t) => t.id);
                setQueueIds(ids);
                setCurrentTrackId(ids[0]);
                setIsPlaying(true);
              }}
              onOpenPlaylists={() => setActiveTab('playlists')}
            />
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <Sparkles className="h-9 w-9 animate-spin text-purple-300" />
              <p className="mt-3 text-sm text-purple-200/80">
                Charting the musical cosmos...
              </p>
            </div>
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
              onAddTrackToPlaylist={async (plId, trId) => {
                if (!backend) return;
                await backend.addTrackToPlaylist(plId, trId);
                setPlaylists(await backend.listPlaylists());
                pushToast('Track added to playlist!');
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
                      : 'Cosmic Music Stream'}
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

                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-purple-300/70" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    aria-label="Sort tracks"
                    className="rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-3 py-1.5 text-xs font-medium text-purple-100 focus:border-sky-400 focus:outline-none"
                  >
                    <option value="newest">Newest First</option>
                    <option value="most-liked">Most Liked</option>
                    <option value="alphabetical">Title (A–Z)</option>
                  </select>
                </div>
              </div>

              {/* Genre Filter Pills */}
              {genres.length > 2 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {genres.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSelectedGenre(g)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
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

              {/* Track Cards Grid */}
              {visibleTracks.length === 0 ? (
                <div className="galaxy-card rounded-3xl p-12 text-center">
                  <Music className="mx-auto mb-3 h-11 w-11 text-purple-300/60" />
                  <h3 className="font-heading text-lg font-bold text-white">
                    {activeTab === 'my-uploads'
                      ? "You haven't uploaded any music files yet"
                      : 'No cosmic tracks match your current filter'}
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-xs text-purple-200/70">
                    {activeTab === 'my-uploads'
                      ? 'Upload an MP3, WAV, FLAC, or OGG file of your choosing — you can manage or delete your own uploads anytime.'
                      : 'Try clearing your search filter or upload a brand-new music track to the galaxy!'}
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
                    <span>Upload Music File</span>
                  </button>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visibleTracks.map((track) => (
                    <TrackCard
                      key={track.id}
                      track={track}
                      isCurrentTrack={currentTrackId === track.id}
                      isPlaying={isPlaying}
                      currentUser={currentUser}
                      isDevMode={isDevMode}
                      myPlaylists={myPlaylists}
                      onPlayToggle={handlePlayToggleTrack}
                      onVote={handleVote}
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

      {/* Persistent Galaxy Audio Player */}
      <GalaxyPlayer
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        shuffle={shuffle}
        repeatMode={repeatMode}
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
        onUpload={handleUploadTrack}
      />

      <DevModeModal
        isOpen={devModalOpen}
        isDevMode={isDevMode}
        storageMode={backend?.mode || 'local'}
        tracks={tracks}
        onClose={() => setDevModalOpen(false)}
        onUnlockDevMode={handleUnlockDevMode}
        onLockDevMode={handleLockDevMode}
        onDeleteTrackAsDev={handleDeleteAsDeveloper}
        onRestoreStarterTracks={handleRestoreStarterTracks}
        onApplyCloudConfig={handleApplyCloudConfig}
      />

      {/* Toast Stack */}
      <div className="pointer-events-none fixed right-4 top-20 z-50 flex flex-col gap-2">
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
