import React, { useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  HardDrive,
  Music2,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { Track } from '../types';
import type { CosmicWrappedReport } from '../utils/cosmicWrapped';
import { generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { copyShareUrlToClipboard } from '../utils/lyricsAndShare';

interface CosmicWrappedModalProps {
  open: boolean;
  report: CosmicWrappedReport;
  username?: string | null;
  onPlayTrack: (track: Track) => void;
  onResetStats: () => void;
  onClose: () => void;
}

export const CosmicWrappedModal: React.FC<CosmicWrappedModalProps> = ({
  open,
  report,
  username,
  onPlayTrack,
  onResetStats,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopySummary = async () => {
    const topGenre = report.topGenres[0]?.genre || 'Cosmic';
    const topSong = report.topTracks[0]?.track.title || 'Astral Sanctuary';
    const summaryText = `🌌 My Astral Radiance Cosmic Wrapped${
      username ? ` (@${username})` : ''
    }: ${report.archetype.badge} ${report.archetype.title} · ${
      report.minutesTunedIn
    } mins tuned in · ${report.songsPlayed} songs played · Top Genre: ${topGenre} · Top Song: "${topSong}" ✨ https://astralradiance.github.io/Music/`;
    const ok = await copyShareUrlToClipboard(summaryText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-5">
      <div className="galaxy-glass relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-purple-300/35 p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/45 bg-sky-500/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-100">
                <Sparkles className="h-3 w-3 text-sky-300" />
                Cosmic Wrapped
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                <HardDrive className="h-3 w-3" />
                Stored in Browser Only · 0 Cloud Storage
              </span>
            </div>
            <h2 className="font-heading mt-1.5 text-xl font-bold text-white sm:text-2xl">
              {username ? `@${username}'s` : 'Your'} Starlight Listening Odyssey
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-purple-300 hover:bg-purple-500/20 hover:text-white"
            aria-label="Close Cosmic Wrapped"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Listener Archetype Banner */}
        <div className="mt-4 rounded-2xl border border-indigo-400/35 bg-gradient-to-br from-purple-900/55 via-indigo-950/65 to-sky-950/55 p-4 sm:p-5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-sky-300/35 bg-[#0c0826]/80 text-3xl shadow-inner">
              {report.archetype.badge}
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
                Cosmic Listener Archetype
              </p>
              <h3 className="font-heading text-lg font-bold text-white sm:text-xl">
                {report.archetype.title}
              </h3>
              <p className="mt-0.5 text-xs text-purple-100/85">
                {report.archetype.description}
              </p>
            </div>
          </div>
        </div>

        {/* Stat Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-purple-400/25 bg-[#0d0826]/85 p-3 text-center">
            <Clock className="mx-auto h-4 w-4 text-sky-300" />
            <p className="font-heading mt-1 text-lg font-bold text-white sm:text-2xl">
              {report.minutesTunedIn}
            </p>
            <p className="text-[10px] font-semibold text-purple-300/80">
              Minutes Tuned In
            </p>
          </div>
          <div className="rounded-2xl border border-purple-400/25 bg-[#0d0826]/85 p-3 text-center">
            <Music2 className="mx-auto h-4 w-4 text-purple-300" />
            <p className="font-heading mt-1 text-lg font-bold text-white sm:text-2xl">
              {report.songsPlayed}
            </p>
            <p className="text-[10px] font-semibold text-purple-300/80">
              Songs Played
            </p>
          </div>
          <div className="rounded-2xl border border-purple-400/25 bg-[#0d0826]/85 p-3 text-center">
            <Flame className="mx-auto h-4 w-4 text-amber-300" />
            <p className="font-heading mt-1 text-lg font-bold text-white sm:text-2xl">
              {report.currentStreakDays}d
            </p>
            <p className="text-[10px] font-semibold text-purple-300/80">
              Day Streak (Best {report.longestStreakDays}d)
            </p>
          </div>
        </div>

        {/* Top Songs & Top Genres/Artists */}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-purple-400/20 bg-[#0d0826]/85 p-4">
            <p className="mb-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-white">
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              Your Most-Replayed Songs
            </p>
            {report.topTracks.length === 0 ? (
              <p className="py-4 text-xs text-purple-300/70">
                Play any song or Galaxy Stream for a few seconds to start
                charting your personal rotation!
              </p>
            ) : (
              <div className="space-y-2">
                {report.topTracks.map(({ track, plays, minutes }, i) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      onPlayTrack(track);
                      onClose();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-purple-400/15 bg-[#150f38]/80 p-2 text-left transition hover:border-sky-400/45"
                  >
                    <span className="w-4 text-xs font-bold text-amber-300">
                      #{i + 1}
                    </span>
                    <img
                      src={
                        track.coverUrl ||
                        generateGalaxyCoverSvg(
                          `${track.id}:${track.title}:${track.uploaderUsername}`
                        )
                      }
                      alt={track.title}
                      className="h-8 w-8 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-white">
                        {track.title}
                      </p>
                      <p className="truncate text-[10px] text-purple-300/75">
                        {plays} {plays === 1 ? 'play' : 'plays'} · {minutes}m
                      </p>
                    </div>
                    <Play className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-purple-400/20 bg-[#0d0826]/85 p-4">
            <div>
              <p className="mb-2 text-xs font-bold text-white">
                Top Genre Constellations
              </p>
              {report.topGenres.length === 0 ? (
                <p className="text-xs text-purple-300/70">
                  No genre history recorded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {report.topGenres.map((g) => (
                    <div key={g.genre}>
                      <div className="flex justify-between text-[11px]">
                        <span className="font-semibold text-purple-100">
                          {g.genre}
                        </span>
                        <span className="text-sky-200">
                          {g.sharePercent}% ({g.minutes}m)
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#18113d]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-sky-400"
                          style={{ width: `${g.sharePercent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {report.topArtists.length > 0 && (
              <div className="border-t border-purple-400/15 pt-2.5">
                <p className="mb-1.5 text-xs font-bold text-white">
                  Top Artists
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {report.topArtists.map((a) => (
                    <span
                      key={a.artist}
                      className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-100"
                    >
                      {a.artist} · {a.minutes}m
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-purple-400/20 pt-4">
          <button
            type="button"
            onClick={onResetStats}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/25 bg-[#140e38] px-3 py-2 text-xs font-semibold text-purple-300 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Local History</span>
          </button>

          <button
            type="button"
            onClick={handleCopySummary}
            className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copied Wrapped Summary!</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share My Cosmic Wrapped</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
