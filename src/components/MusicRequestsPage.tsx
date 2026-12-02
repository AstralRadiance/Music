import React, { useMemo, useState } from 'react';
import {
  ArrowBigUp,
  CheckCircle2,
  ListPlus,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CreateMusicRequestInput,
  MusicRequest,
  Track,
  User,
} from '../types';
import { formatRelativeDate } from '../utils/galaxyArt';
import { UserAvatar } from './UserAvatar';

interface MusicRequestsPageProps {
  requests: MusicRequest[];
  tracks: Track[];
  currentUser: User | null;
  userAvatars?: Record<string, string>;
  isDevMode: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  onCreateRequest: (input: CreateMusicRequestInput) => Promise<void>;
  onToggleUpvote: (requestId: string) => Promise<void>;
  onFulfillRequest: (
    requestId: string,
    fulfilledTrackId: string | null,
    asDev: boolean
  ) => Promise<void>;
  onReopenRequest: (requestId: string, asDev: boolean) => Promise<void>;
  onDeleteRequest: (requestId: string, asDev: boolean) => Promise<void>;
  onUploadForRequest: (request: MusicRequest) => void;
  onPlayToggleTrack: (track: Track) => void;
  onOpenUserProfile?: (username: string) => void;
  onRequireAuth: () => void;
}

const GENRE_SUGGESTIONS = [
  'Cosmic Synthwave',
  'Celestial Ambient',
  'Lo-Fi Nebula',
  'Electronic',
  'Pop',
  'Indie',
  'Hip-Hop',
  'Rock',
  'Classical',
  'Soundtrack',
];

export const MusicRequestsPage: React.FC<MusicRequestsPageProps> = ({
  requests,
  tracks,
  currentUser,
  userAvatars = {},
  isDevMode,
  currentTrackId,
  isPlaying,
  onCreateRequest,
  onToggleUpvote,
  onFulfillRequest,
  onReopenRequest,
  onDeleteRequest,
  onUploadForRequest,
  onPlayToggleTrack,
  onOpenUserProfile,
  onRequireAuth,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('Cosmic Synthwave');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'added'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [linkingRequestId, setLinkingRequestId] = useState<string | null>(null);
  const [selectedLinkTrackId, setSelectedLinkTrackId] = useState<string>('');

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.artist.toLowerCase().includes(q) ||
          r.genre.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q) ||
          r.requesterUsername.toLowerCase().includes(q.replace(/^@/, ''))
        );
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return (
          b.upvotes - a.upvotes ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      });
  }, [requests, statusFilter, searchQuery]);

  const openCount = useMemo(
    () => requests.filter((r) => r.status === 'open').length,
    [requests]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onCreateRequest({
        title: title.trim(),
        artist: artist.trim() || 'Unknown Artist',
        genre: genre.trim() || 'Cosmic',
        notes: notes.trim(),
      });
      setTitle('');
      setArtist('');
      setGenre('Cosmic Synthwave');
      setNotes('');
      setFormOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-heading text-2xl font-bold text-white sm:text-3xl">
              Music Needed to Be Added
            </h2>
            <span className="rounded-full border border-sky-400/40 bg-sky-500/20 px-2.5 py-0.5 text-xs font-bold text-sky-100">
              {openCount} Open
            </span>
          </div>
          <p className="mt-1 text-xs text-purple-200/80 sm:text-sm">
            Request songs or genres the galaxy needs, upvote wanted tracks, or upload a requested song directly!
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth();
              return;
            }
            setFormOpen((p) => !p);
          }}
          className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white"
        >
          <ListPlus className="h-4 w-4" />
          <span>{formOpen ? 'Close Form' : 'Request Music Needed'}</span>
        </button>
      </div>

      {/* Create Request Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="galaxy-glass space-y-4 rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-base font-bold text-white sm:text-lg">
              Post Music Needed on the Sanctuary
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-1 text-purple-300/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Song or Album Needed *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Solar Winds (Extended Mix)"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Artist / Composer
              </label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="e.g. Astra Nova (or Any Artist)"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-purple-100">
              Desired Genre Tag
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {GENRE_SUGGESTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenre(g)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    genre === g
                      ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                      : 'border-purple-400/20 bg-[#0c0824]/70 text-purple-200/75 hover:border-purple-300/40'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Or type any genre tag..."
              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-100">
              Notes / Details
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tempo, version, mood, or why this song is needed..."
              className="w-full resize-none rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="galaxy-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-45 sm:text-sm"
            >
              <Sparkles className="h-4 w-4" />
              <span>{submitting ? 'Submitting...' : 'Post Music Request'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 rounded-2xl border border-purple-400/20 bg-[#120d31]/80 p-1">
          {(['all', 'open', 'added'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === st
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
                  : 'text-purple-200/75 hover:text-white'
              }`}
            >
              {st === 'all'
                ? `All (${requests.length})`
                : st === 'open'
                ? `Needed (${openCount})`
                : `Added (${requests.length - openCount})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search requested songs, genres..."
            className="w-full rounded-xl border border-purple-400/25 bg-[#120d31]/80 py-1.5 pl-8 pr-7 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-purple-300/60 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Requests Board */}
      {filteredRequests.length === 0 ? (
        <div className="galaxy-card rounded-3xl p-10 text-center">
          <Music2 className="mx-auto mb-3 h-10 w-10 text-purple-300/60" />
          <h3 className="font-heading text-lg font-bold text-white">
            No music requests match this view
          </h3>
          <p className="mt-1 text-xs text-purple-200/70">
            Post any song or vibe you want the community to upload!
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredRequests.map((req) => {
            const isRequester = Boolean(
              currentUser && currentUser.id === req.requesterId
            );
            const linkedTrack = req.fulfilledTrackId
              ? trackMap.get(req.fulfilledTrackId) || null
              : null;

            return (
              <div
                key={req.id}
                className={`galaxy-card flex flex-col justify-between gap-4 rounded-3xl p-5 ${
                  req.status === 'added'
                    ? 'border-emerald-400/30 bg-emerald-950/10'
                    : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {req.status === 'added' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Added to Galaxy
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                          Music Needed
                        </span>
                      )}

                      <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-medium text-purple-200">
                        {req.genre}
                      </span>
                    </div>

                    {/* Upvote Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          onRequireAuth();
                          return;
                        }
                        onToggleUpvote(req.id);
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                        req.userUpvoted
                          ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                          : 'border-purple-400/25 bg-[#120c2e]/85 text-purple-200 hover:border-sky-400/40 hover:text-white'
                      }`}
                      title="Upvote this music request"
                    >
                      <ArrowBigUp
                        className={`h-4 w-4 ${
                          req.userUpvoted ? 'fill-sky-300 text-sky-300' : ''
                        }`}
                      />
                      <span>{req.upvotes}</span>
                    </button>
                  </div>

                  <div>
                    <h3 className="font-heading break-words text-lg font-bold text-white">
                      {req.title}
                    </h3>
                    <p className="text-xs font-medium text-sky-200/90">
                      Artist: <span className="text-purple-100">{req.artist}</span>
                    </p>
                  </div>

                  {req.notes && (
                    <p className="text-xs leading-relaxed text-purple-200/80">
                      {req.notes}
                    </p>
                  )}

                  {linkedTrack && (
                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/30 bg-emerald-950/25 px-3 py-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                          Fulfilled Track Ready to Play
                        </span>
                        <p className="truncate text-xs font-bold text-white">
                          {linkedTrack.title} · @{linkedTrack.uploaderUsername}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPlayToggleTrack(linkedTrack)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white hover:bg-emerald-400"
                      >
                        {currentTrackId === linkedTrack.id && isPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Footer Attribution + Actions */}
                <div className="space-y-2.5 border-t border-purple-400/15 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-purple-300/70">
                    <span className="inline-flex items-center gap-1.5">
                      <UserAvatar
                        username={req.requesterUsername}
                        avatarUrl={
                          userAvatars[req.requesterUsername.toLowerCase()] || null
                        }
                        sizeClass="h-5 w-5 text-[9px]"
                      />
                      <span>
                        Requested by{' '}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenUserProfile?.(req.requesterUsername)
                          }
                          className="font-bold text-purple-100 hover:text-sky-200 hover:underline"
                        >
                          @{req.requesterUsername}
                        </button>{' '}
                        · {formatRelativeDate(req.createdAt)}
                      </span>
                    </span>
                    {req.status === 'added' && req.fulfilledByUsername && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenUserProfile?.(req.fulfilledByUsername!)
                        }
                        className="text-emerald-300/90 hover:text-emerald-100 hover:underline"
                      >
                        Added by @{req.fulfilledByUsername}
                      </button>
                    )}
                  </div>

                  {linkingRequestId === req.id ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-400/30 bg-[#0c0824] p-2.5">
                      <select
                        value={selectedLinkTrackId}
                        onChange={(e) => setSelectedLinkTrackId(e.target.value)}
                        className="min-w-[160px] flex-1 rounded-lg border border-purple-400/25 bg-[#120d31] px-2.5 py-1.5 text-xs text-white focus:outline-none"
                      >
                        <option value="">(Optional) Link existing track...</option>
                        {tracks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title} — {t.artist}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await onFulfillRequest(
                            req.id,
                            selectedLinkTrackId || null,
                            !currentUser && isDevMode
                          );
                          setLinkingRequestId(null);
                          setSelectedLinkTrackId('');
                        }}
                        className="galaxy-btn-primary rounded-lg px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Confirm Added
                      </button>
                      <button
                        type="button"
                        onClick={() => setLinkingRequestId(null)}
                        className="px-2 py-1 text-xs text-purple-300 hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {req.status === 'open' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (!currentUser) {
                                  onRequireAuth();
                                  return;
                                }
                                onUploadForRequest(req);
                              }}
                              className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>Upload This Track</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (!currentUser && !isDevMode) {
                                  onRequireAuth();
                                  return;
                                }
                                setLinkingRequestId(req.id);
                                setSelectedLinkTrackId('');
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Mark Added</span>
                            </button>
                          </>
                        ) : (
                          (isRequester || isDevMode) && (
                            <button
                              type="button"
                              onClick={() =>
                                onReopenRequest(req.id, !isRequester && isDevMode)
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-purple-500/15 px-2.5 py-1.5 text-xs font-medium text-purple-200 hover:bg-purple-500/25"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Reopen</span>
                            </button>
                          )
                        )}
                      </div>

                      {(isRequester || isDevMode) && (
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteRequest(req.id, !isRequester && isDevMode)
                          }
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
                            !isRequester && isDevMode
                              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                              : 'border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                          }`}
                        >
                          {!isRequester && isDevMode ? (
                            <>
                              <ShieldAlert className="h-3.5 w-3.5" />
                              <span>Dev Delete</span>
                            </>
                          ) : (
                            <>
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
