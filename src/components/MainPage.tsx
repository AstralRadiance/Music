import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  FileText,
  ListMusic,
  ListPlus,
  MessageSquare,
  Pause,
  Play,
  Radio,
  Sparkles,
} from 'lucide-react';
import {
  CommunityPost,
  GlobalStreamQueueState,
  MusicRequest,
  Playlist,
  Track,
  User,
} from '../types';
import {
  computeGlobalSyncedStreamState,
  GlobalStreamSnapshot,
} from '../utils/galaxyStreamSync';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { StreamMode } from './GalaxyStreamsView';
import { HeroBanner } from './HeroBanner';
import { ActiveTab } from './Navbar';

interface MainPageProps {
  currentUser: User | null;
  tracks: Track[];
  playlists: Playlist[];
  posts: CommunityPost[];
  requests: MusicRequest[];
  totalLikes: number;
  clockOffsetMs: number;
  globalStreamQueue?: GlobalStreamQueueState | null;
  activeStreamListenersCount?: number;
  streamMode: StreamMode;
  isPlaying: boolean;
  currentTrackId: string | null;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  onOpenAuth: () => void;
  onTuneInGlobalStream: () => void;
  onStopStream: () => void;
  onOpenPersonalStream: () => void;
  onPlayToggleTrack: (track: Track) => void;
  onJumpToGenreInFeed: (genre: string) => void;
  onOpenUserProfile?: (username: string) => void;
}

export const MainPage: React.FC<MainPageProps> = ({
  currentUser,
  tracks,
  playlists,
  posts,
  requests,
  totalLikes,
  clockOffsetMs,
  globalStreamQueue = null,
  activeStreamListenersCount = 0,
  streamMode,
  isPlaying,
  currentTrackId,
  onNavigateTab,
  onOpenUpload,
  onOpenAuth,
  onTuneInGlobalStream,
  onStopStream,
  onOpenPersonalStream,
  onPlayToggleTrack,
  onJumpToGenreInFeed,
  onOpenUserProfile,
}) => {
  const [liveSnapshot, setLiveSnapshot] =
    useState<GlobalStreamSnapshot | null>(() =>
      computeGlobalSyncedStreamState(
        tracks,
        Date.now() + clockOffsetMs,
        globalStreamQueue
      )
    );

  useEffect(() => {
    const tick = () => {
      setLiveSnapshot(
        computeGlobalSyncedStreamState(
          tracks,
          Date.now() + clockOffsetMs,
          globalStreamQueue
        )
      );
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [tracks, clockOffsetMs, globalStreamQueue]);

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'open').length,
    [requests]
  );

  const topGenres = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tracks) {
      if (t.genre) map.set(t.genre, (map.get(t.genre) || 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8);
  }, [tracks]);

  const spotlightTracks = useMemo(() => tracks.slice(0, 4), [tracks]);
  const isGlobalPlaying = streamMode === 'global-synced' && isPlaying;

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Primary Main Page Hero Box: "Share & Stream Music Across the Violet & Sapphire Cosmos" */}
      <HeroBanner
        currentUser={currentUser}
        trackCount={tracks.length}
        playlistCount={playlists.length}
        totalLikes={totalLikes}
        onExploreFeed={() => onNavigateTab('discover')}
        onOpenUpload={onOpenUpload}
        onOpenAuth={onOpenAuth}
        onTuneInGlobalStream={onTuneInGlobalStream}
        onOpenPersonalStream={onOpenPersonalStream}
      />

      {/* Live Global Broadcast Strip + Sanctuary Portal Cards */}
      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        {/* Live Global Galaxy Stream Status Card */}
        <div className="galaxy-glass flex flex-col justify-between gap-4 rounded-3xl p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/45 bg-sky-500/20 px-3 py-1 text-xs font-bold text-sky-100">
                  <span className="h-2 w-2 animate-ping rounded-full bg-sky-300" />
                  LIVE GLOBAL GALAXY STREAM
                </span>
                {activeStreamListenersCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {activeStreamListenersCount}{' '}
                    {activeStreamListenersCount === 1
                      ? 'Stargazer live'
                      : 'Stargazers live'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('streams')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-200 hover:text-white"
              >
                <span>Open Streams Studio</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {liveSnapshot ? (
              <div className="flex items-center gap-4 pt-1">
                <img
                  src={
                    liveSnapshot.currentTrack.coverUrl ||
                    generateGalaxyCoverSvg(
                      `${liveSnapshot.currentTrack.id}:${liveSnapshot.currentTrack.title}:${liveSnapshot.currentTrack.uploaderUsername}`
                    )
                  }
                  alt={liveSnapshot.currentTrack.title}
                  className="h-20 w-20 shrink-0 rounded-2xl border border-purple-300/30 object-cover shadow-lg sm:h-24 sm:w-24"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                      {liveSnapshot.currentTrack.genre || 'Cosmic'}
                    </span>
                    {(liveSnapshot.currentTrack.subGenres || [])
                      .slice(0, 2)
                      .map((sg) => (
                        <span
                          key={sg}
                          className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-200"
                        >
                          #{sg}
                        </span>
                      ))}
                  </div>
                  <h2 className="font-heading line-clamp-2 break-words text-base font-bold text-white sm:text-lg">
                    {liveSnapshot.currentTrack.title}
                  </h2>
                  <p className="truncate text-xs text-sky-200/85">
                    {liveSnapshot.currentTrack.artist} ·{' '}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenUserProfile?.(
                          liveSnapshot.currentTrack.uploaderUsername
                        )
                      }
                      className="hover:text-white hover:underline"
                    >
                      @{liveSnapshot.currentTrack.uploaderUsername}
                    </button>
                  </p>
                </div>
              </div>
            ) : (
              <p className="py-4 text-xs text-purple-200/75">
                Upload tracks or visit Galaxy Streams to start a cosmic broadcast!
              </p>
            )}
          </div>

          {liveSnapshot && (
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-purple-200/75">
                  <span>Synced UTC Broadcast Position</span>
                  <span className="tabular-nums">
                    {formatDuration(liveSnapshot.offsetSec)} /{' '}
                    {formatDuration(liveSnapshot.trackDurationSec)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#09061d]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 via-indigo-400 to-sky-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        (liveSnapshot.offsetSec /
                          Math.max(1, liveSnapshot.trackDurationSec)) *
                          100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {isGlobalPlaying ? (
                  <button
                    type="button"
                    onClick={onStopStream}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/25 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500/35"
                  >
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    <span>Leave Live Stream</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onTuneInGlobalStream}
                    className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>Tune In Live Together</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenPersonalStream}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/30 bg-purple-500/15 px-3.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                  <span>Custom Personal Shuffle</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sanctuary Portal Grid */}
        <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('discover')}
            className="galaxy-card flex flex-col justify-between rounded-2xl p-4 text-left transition hover:border-sky-400/50"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <Compass className="h-4 w-4" />
            </div>
            <div className="mt-3">
              <div className="font-heading text-sm font-bold text-white sm:text-base">
                Music Feed
              </div>
              <p className="mt-0.5 text-[11px] text-purple-200/75">
                Search, filter genres & mass-organise {tracks.length} songs
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('playlists')}
            className="galaxy-card flex flex-col justify-between rounded-2xl p-4 text-left transition hover:border-purple-400/50"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/20 text-purple-300">
              <ListMusic className="h-4 w-4" />
            </div>
            <div className="mt-3">
              <div className="font-heading text-sm font-bold text-white sm:text-base">
                Playlists
              </div>
              <p className="mt-0.5 text-[11px] text-purple-200/75">
                Explore {playlists.length} playlists & ordered semi-playlists
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('community')}
            className="galaxy-card flex flex-col justify-between rounded-2xl p-4 text-left transition hover:border-indigo-400/50"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <MessageSquare className="h-4 w-4" />
            </div>
            <div className="mt-3">
              <div className="font-heading text-sm font-bold text-white sm:text-base">
                Community
              </div>
              <p className="mt-0.5 text-[11px] text-purple-200/75">
                {posts.length} cosmic posts, track shares & discussions
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('requests')}
            className="galaxy-card flex flex-col justify-between rounded-2xl p-4 text-left transition hover:border-amber-400/50"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <ListPlus className="h-4 w-4" />
            </div>
            <div className="mt-3">
              <div className="font-heading text-sm font-bold text-white sm:text-base">
                Music Needed
              </div>
              <p className="mt-0.5 text-[11px] text-purple-200/75">
                {openRequestsCount} open song{' '}
                {openRequestsCount === 1 ? 'request' : 'requests'} to fulfill
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('patch-notes')}
            className="galaxy-card col-span-2 flex items-center justify-between gap-3 rounded-2xl p-4 text-left transition hover:border-fuchsia-400/50"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-heading text-sm font-bold text-white sm:text-base">
                    Patch Notes & Release Log
                  </span>
                  <span className="rounded-full border border-fuchsia-400/35 bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200">
                    v2.0 Live
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-purple-200/75">
                  Read everything added across every update of Astral Radiance
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-fuchsia-300" />
          </button>
        </div>
      </div>

      {/* Browse by Genre Constellations + Recent Additions Spotlight */}
      {tracks.length > 0 && (
        <div className="galaxy-card space-y-4 rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-base font-bold text-white sm:text-lg">
                Recent Uploads & Genre Constellations
              </h2>
              <p className="text-xs text-purple-200/75">
                Jump straight into any genre in the Music Feed or sample recent uploads
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('discover')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/25"
            >
              <span>Browse All {tracks.length} Songs</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {topGenres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {topGenres.map(([g, count]) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onJumpToGenreInFeed(g)}
                  className="rounded-full border border-purple-400/25 bg-[#0c0824]/85 px-3 py-1 text-xs font-semibold text-purple-100 transition hover:border-sky-400/55 hover:bg-sky-500/20 hover:text-white"
                >
                  <span>{g}</span>
                  <span className="ml-1 text-[10px] text-sky-300/80">
                    ({count})
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {spotlightTracks.map((track) => {
              const active =
                currentTrackId === track.id && streamMode === 'none' && isPlaying;
              const cover =
                track.coverUrl ||
                generateGalaxyCoverSvg(
                  `${track.id}:${track.title}:${track.uploaderUsername}`
                );
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => onPlayToggleTrack(track)}
                  className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                    active
                      ? 'border-sky-400/70 bg-sky-500/20'
                      : 'border-purple-400/20 bg-[#0c0824]/80 hover:border-sky-400/45 hover:bg-[#130d35]'
                  }`}
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-purple-300/25">
                    <img
                      src={cover}
                      alt={track.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-[#060414]/55 text-white">
                      {active ? (
                        <Pause className="h-4 w-4 fill-current text-sky-300" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      )}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-xs font-bold text-white sm:text-sm">
                      {track.title}
                    </p>
                    <p className="truncate text-[11px] text-sky-200/85">
                      {track.artist || track.uploaderUsername}
                    </p>
                    <p className="truncate text-[10px] text-purple-300/70">
                      {track.genre}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
