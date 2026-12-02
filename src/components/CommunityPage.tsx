import React, { useMemo, useState } from 'react';
import {
  Heart,
  MessageCircle,
  MessageSquarePlus,
  Music2,
  Pause,
  Play,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CommunityPost,
  CreateCommunityPostInput,
  Track,
  User,
} from '../types';
import {
  formatDuration,
  formatRelativeDate,
  generateGalaxyCoverSvg,
} from '../utils/galaxyArt';
import { UserAvatar } from './UserAvatar';

interface CommunityPageProps {
  posts: CommunityPost[];
  tracks: Track[];
  currentUser: User | null;
  userAvatars?: Record<string, string>;
  isDevMode: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  onCreatePost: (input: CreateCommunityPostInput) => Promise<void>;
  onToggleLikePost: (postId: string) => Promise<void>;
  onAddComment: (postId: string, body: string) => Promise<void>;
  onDeletePost: (postId: string, asDev: boolean) => Promise<void>;
  onDeleteComment: (
    postId: string,
    commentId: string,
    asDev: boolean
  ) => Promise<void>;
  onPlayToggleTrack: (track: Track) => void;
  onOpenUserProfile?: (username: string) => void;
  onRequireAuth: () => void;
}

const POST_CATEGORIES = [
  'All',
  'General',
  'Track Spotlight',
  'Collaboration',
  'Production Tips',
  'Announcement',
];

export const CommunityPage: React.FC<CommunityPageProps> = ({
  posts,
  tracks,
  currentUser,
  userAvatars = {},
  isDevMode,
  currentTrackId,
  isPlaying,
  onCreatePost,
  onToggleLikePost,
  onAddComment,
  onDeletePost,
  onDeleteComment,
  onPlayToggleTrack,
  onOpenUserProfile,
  onRequireAuth,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('General');
  const [attachedTrackId, setAttachedTrackId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [busyCommentPostId, setBusyCommentPostId] = useState<string | null>(null);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.authorUsername.toLowerCase().includes(q.replace(/^@/, '')) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [posts, selectedCategory, searchQuery]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!body.trim()) return;
    setSubmitting(true);
    try {
      await onCreatePost({
        title: title.trim() || 'Cosmic Thought',
        body: body.trim(),
        category,
        attachedTrackId: attachedTrackId || null,
      });
      setTitle('');
      setBody('');
      setCategory('General');
      setAttachedTrackId('');
      setComposerOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCommentSubmit = async (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    setBusyCommentPostId(postId);
    try {
      await onAddComment(postId, text);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } finally {
      setBusyCommentPostId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-white sm:text-3xl">
            Community Nebula Lounge
          </h2>
          <p className="mt-1 text-xs text-purple-200/80 sm:text-sm">
            Share cosmic stories, spotlight favourite tracks, find playlist collaborators, and chat with stargazers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth();
              return;
            }
            setComposerOpen((p) => !p);
          }}
          className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>{composerOpen ? 'Close Composer' : 'New Community Post'}</span>
        </button>
      </div>

      {/* Post Composer */}
      {composerOpen && (
        <form
          onSubmit={handlePublish}
          className="galaxy-glass space-y-4 rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-base font-bold text-white sm:text-lg">
              Publish to the Community Feed
            </h3>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="rounded-lg p-1 text-purple-300/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Post Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Looking for synthwave collaborators on a new playlist!"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {POST_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-100">
              Message *
            </label>
            <textarea
              required
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your thoughts, music impressions, or collaboration invite..."
              className="w-full resize-none rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2.5 text-sm text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-[220px] flex-1 items-center gap-2 sm:max-w-md">
              <Music2 className="h-4 w-4 shrink-0 text-sky-300" />
              <select
                value={attachedTrackId}
                onChange={(e) => setAttachedTrackId(e.target.value)}
                aria-label="Attach optional track spotlight"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-xs text-purple-100 focus:border-sky-400 focus:outline-none"
              >
                <option value="">Optional: Spotlight a music track...</option>
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {t.artist} (@{t.uploaderUsername})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || !body.trim()}
              className="galaxy-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-45 sm:text-sm"
            >
              <Sparkles className="h-4 w-4" />
              <span>{submitting ? 'Publishing...' : 'Publish Post'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {POST_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                selectedCategory === cat
                  ? 'border-sky-400/60 bg-gradient-to-r from-purple-600/85 to-indigo-600/85 text-white'
                  : 'border-purple-400/20 bg-[#120d31]/70 text-purple-200/75 hover:border-purple-300/40 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts or @authors..."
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

      {/* Posts List */}
      {filteredPosts.length === 0 ? (
        <div className="galaxy-card rounded-3xl p-10 text-center">
          <MessageCircle className="mx-auto mb-3 h-10 w-10 text-purple-300/60" />
          <h3 className="font-heading text-lg font-bold text-white">
            No community posts here yet
          </h3>
          <p className="mt-1 text-xs text-purple-200/70">
            Start the conversation by publishing the first cosmic post!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const isAuthor = Boolean(currentUser && currentUser.id === post.authorId);
            const authorAvatarUrl =
              userAvatars[post.authorUsername.toLowerCase()] || null;
            const attachedTrack = post.attachedTrackId
              ? trackMap.get(post.attachedTrackId) || null
              : null;

            return (
              <article
                key={post.id}
                className="galaxy-card space-y-4 rounded-3xl p-5 sm:p-6"
              >
                {/* Post Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile?.(post.authorUsername)}
                      className="rounded-full transition hover:scale-105"
                      title={`View @${post.authorUsername} Stargazer Profile`}
                    >
                      <UserAvatar
                        username={post.authorUsername}
                        avatarUrl={authorAvatarUrl}
                        sizeClass="h-9 w-9 text-xs"
                      />
                    </button>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile?.(post.authorUsername)}
                          className="text-xs font-bold text-purple-100 hover:text-sky-200 hover:underline"
                        >
                          @{post.authorUsername}
                        </button>
                        <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200">
                          {post.category}
                        </span>
                        <span className="text-[11px] text-purple-300/60">
                          {formatRelativeDate(post.createdAt)}
                        </span>
                      </div>
                      <h3 className="font-heading mt-0.5 text-base font-bold text-white sm:text-lg">
                        {post.title}
                      </h3>
                    </div>
                  </div>

                  {(isAuthor || isDevMode) && (
                    <button
                      type="button"
                      onClick={() => onDeletePost(post.id, !isAuthor && isDevMode)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition ${
                        !isAuthor && isDevMode
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          : 'border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                      }`}
                    >
                      {!isAuthor && isDevMode ? (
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

                {/* Body */}
                <p className="whitespace-pre-line text-sm leading-relaxed text-purple-100/90">
                  {post.body}
                </p>

                {/* Attached Track Spotlight */}
                {attachedTrack && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-400/30 bg-[#0d0929]/85 p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onPlayToggleTrack(attachedTrack)}
                        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-purple-300/30"
                      >
                        <img
                          src={
                            attachedTrack.coverUrl ||
                            generateGalaxyCoverSvg(
                              `${attachedTrack.id}:${attachedTrack.title}:${attachedTrack.uploaderUsername}`
                            )
                          }
                          alt={attachedTrack.title}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-[#08051b]/55 text-white">
                          {currentTrackId === attachedTrack.id && isPlaying ? (
                            <Pause className="h-4 w-4 fill-current text-sky-300" />
                          ) : (
                            <Play className="ml-0.5 h-4 w-4 fill-current" />
                          )}
                        </span>
                      </button>

                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                          Attached Track Spotlight · {attachedTrack.genre}
                        </span>
                        <p className="truncate text-sm font-bold text-white">
                          {attachedTrack.title}
                        </p>
                        <p className="truncate text-xs text-purple-300/75">
                          {attachedTrack.artist} · @{attachedTrack.uploaderUsername}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 text-xs tabular-nums text-purple-300/75">
                      {formatDuration(attachedTrack.duration)}
                    </span>
                  </div>
                )}

                {/* Likes & Comment Count */}
                <div className="flex items-center gap-3 border-t border-purple-400/15 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        onRequireAuth();
                        return;
                      }
                      onToggleLikePost(post.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      post.userLiked
                        ? 'border-pink-400/60 bg-pink-500/20 text-pink-100'
                        : 'border-purple-400/20 bg-[#120c2e]/80 text-purple-200 hover:border-pink-400/40 hover:text-white'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        post.userLiked ? 'fill-pink-300 text-pink-300' : ''
                      }`}
                    />
                    <span>{post.likes}</span>
                  </button>

                  <span className="inline-flex items-center gap-1.5 text-xs text-purple-300/80">
                    <MessageCircle className="h-3.5 w-3.5 text-sky-300" />
                    <span>
                      {post.comments.length}{' '}
                      {post.comments.length === 1 ? 'comment' : 'comments'}
                    </span>
                  </span>
                </div>

                {/* Comments Thread */}
                <div className="space-y-2 rounded-2xl border border-purple-400/15 bg-[#0b0722]/75 p-3.5">
                  {post.comments.length > 0 && (
                    <div className="space-y-2 pb-2">
                      {post.comments.map((cmt) => {
                        const isCommentAuthor = Boolean(
                          currentUser && currentUser.id === cmt.authorId
                        );
                        const cmtAvatarUrl =
                          userAvatars[cmt.authorUsername.toLowerCase()] || null;
                        return (
                          <div
                            key={cmt.id}
                            className="flex items-start justify-between gap-2 rounded-xl bg-[#130d35]/70 px-3 py-2 text-xs"
                          >
                            <div className="flex min-w-0 items-start gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenUserProfile?.(cmt.authorUsername)
                                }
                                className="rounded-full transition hover:scale-105"
                              >
                                <UserAvatar
                                  username={cmt.authorUsername}
                                  avatarUrl={cmtAvatarUrl}
                                  sizeClass="mt-0.5 h-5 w-5 text-[9px]"
                                />
                              </button>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenUserProfile?.(cmt.authorUsername)
                                  }
                                  className="font-bold text-sky-200 hover:text-white hover:underline"
                                >
                                  @{cmt.authorUsername}
                                </button>{' '}
                                <span className="text-[10px] text-purple-300/55">
                                  · {formatRelativeDate(cmt.createdAt)}
                                </span>
                                <p className="mt-0.5 break-words text-purple-100/90">
                                  {cmt.body}
                                </p>
                              </div>
                            </div>
                            {(isCommentAuthor || isDevMode) && (
                              <button
                                type="button"
                                onClick={() =>
                                  onDeleteComment(
                                    post.id,
                                    cmt.id,
                                    !isCommentAuthor && isDevMode
                                  )
                                }
                                title="Delete comment"
                                className="shrink-0 rounded p-1 text-purple-300/60 hover:text-rose-300"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => handleCommentSubmit(post.id, e)}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={commentDrafts[post.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({
                          ...prev,
                          [post.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        currentUser
                          ? 'Write a cosmic reply...'
                          : 'Sign in to leave a reply...'
                      }
                      className="min-w-0 flex-1 rounded-xl border border-purple-400/20 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={
                        busyCommentPostId === post.id ||
                        !(commentDrafts[post.id] || '').trim()
                      }
                      className="galaxy-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Reply</span>
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
