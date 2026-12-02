import type {
  CommunityPost,
  MusicRequest,
  Playlist,
  PublicUserProfile,
  Track,
} from '../types';

export type CosmicBadgeRarity = 'common' | 'rare' | 'epic' | 'mythic';

export interface CosmicBadge {
  id: string;
  title: string;
  icon: string;
  description: string;
  rarity: CosmicBadgeRarity;
  accentColor: string;
  bgClass: string;
}

export const ALL_COSMIC_BADGES: CosmicBadge[] = [
  {
    id: 'first-transmission',
    title: 'First Transmission',
    icon: '🛰️',
    description: 'Uploaded your first song into the Astral Radiance galaxy.',
    rarity: 'common',
    accentColor: '#38bdf8',
    bgClass: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  },
  {
    id: 'starlight-archivist',
    title: 'Starlight Archivist',
    icon: '💿',
    description: 'Uploaded 5 or more tracks to the cosmic music library.',
    rarity: 'rare',
    accentColor: '#a855f7',
    bgClass: 'border-purple-400/35 bg-purple-500/15 text-purple-200',
  },
  {
    id: 'supernova-producer',
    title: 'Supernova Producer',
    icon: '🌟',
    description: 'Uploaded 15+ songs — a true pillar of the galaxy catalog.',
    rarity: 'mythic',
    accentColor: '#fbbf24',
    bgClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
  {
    id: 'constellation-curator',
    title: 'Constellation Curator',
    icon: '🪐',
    description: 'Published at least one public playlist for fellow stargazers.',
    rarity: 'common',
    accentColor: '#22d3ee',
    bgClass: 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200',
  },
  {
    id: 'wish-granter',
    title: 'Wish Granter',
    icon: '🌠',
    description: 'Fulfilled a community song request on the Music Requests board.',
    rarity: 'epic',
    accentColor: '#ec4899',
    bgClass: 'border-pink-400/40 bg-pink-500/15 text-pink-200',
  },
  {
    id: 'nebula-beloved',
    title: 'Nebula Beloved',
    icon: '💜',
    description: 'Earned 5+ likes across uploaded songs and community posts.',
    rarity: 'rare',
    accentColor: '#c084fc',
    bgClass: 'border-fuchsia-400/35 bg-fuchsia-500/15 text-fuchsia-200',
  },
  {
    id: 'cosmic-herald',
    title: 'Cosmic Herald',
    icon: '📡',
    description: 'Active voice in the Community Hub with posts or comments.',
    rarity: 'common',
    accentColor: '#34d399',
    bgClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  },
  {
    id: 'lyric-scribe',
    title: 'Lyric Scribe',
    icon: '📜',
    description: 'Contributed song lyrics or synced .lrc timestamps for Observatory Mode.',
    rarity: 'rare',
    accentColor: '#818cf8',
    bgClass: 'border-indigo-400/35 bg-indigo-500/15 text-indigo-200',
  },
  {
    id: 'signature-star',
    title: 'Signature Star',
    icon: '✨',
    description: 'Customized Stargazer Bio & pinned a Signature Song.',
    rarity: 'common',
    accentColor: '#fde047',
    bgClass: 'border-yellow-400/35 bg-yellow-500/15 text-yellow-100',
  },
];

export interface UserBadgeContext {
  username: string;
  tracks: Track[];
  playlists: Playlist[];
  communityPosts?: CommunityPost[];
  musicRequests?: MusicRequest[];
  profile?: Pick<PublicUserProfile, 'bio' | 'pinnedTrackId'> | null;
}

export interface ComputedStargazerStats {
  uploadedCount: number;
  totalTrackLikes: number;
  publicPlaylistCount: number;
  fulfilledRequestCount: number;
  communityCount: number;
  lyricsTrackCount: number;
  badges: CosmicBadge[];
}

export function computeStargazerStatsAndBadges(
  ctx: UserBadgeContext
): ComputedStargazerStats {
  const uname = (ctx.username || '').trim().toLowerCase();
  if (!uname) {
    return {
      uploadedCount: 0,
      totalTrackLikes: 0,
      publicPlaylistCount: 0,
      fulfilledRequestCount: 0,
      communityCount: 0,
      lyricsTrackCount: 0,
      badges: [],
    };
  }

  const userTracks = ctx.tracks.filter(
    (t) => t.uploaderUsername.trim().toLowerCase() === uname
  );
  const uploadedCount = userTracks.length;
  const totalTrackLikes = userTracks.reduce(
    (acc, t) => acc + Math.max(0, Number(t.likes || 0)),
    0
  );
  const lyricsTrackCount = userTracks.filter(
    (t) => typeof t.lyrics === 'string' && t.lyrics.trim().length > 0
  ).length;

  const publicPlaylistCount = ctx.playlists.filter(
    (p) => p.isPublic && p.ownerUsername.trim().toLowerCase() === uname
  ).length;

  const fulfilledRequestCount = (ctx.musicRequests || []).filter(
    (r) =>
      r.status === 'added' &&
      typeof r.fulfilledByUsername === 'string' &&
      r.fulfilledByUsername.trim().toLowerCase() === uname
  ).length;

  let postLikes = 0;
  let communityCount = 0;
  for (const post of ctx.communityPosts || []) {
    if (post.authorUsername.trim().toLowerCase() === uname) {
      communityCount++;
      postLikes += Math.max(0, Number(post.likes || 0));
    }
    for (const c of post.comments || []) {
      if (c.authorUsername.trim().toLowerCase() === uname) {
        communityCount++;
      }
    }
  }

  const earnedIds = new Set<string>();
  if (uploadedCount >= 1) earnedIds.add('first-transmission');
  if (uploadedCount >= 5) earnedIds.add('starlight-archivist');
  if (uploadedCount >= 15) earnedIds.add('supernova-producer');
  if (publicPlaylistCount >= 1) earnedIds.add('constellation-curator');
  if (fulfilledRequestCount >= 1) earnedIds.add('wish-granter');
  if (totalTrackLikes + postLikes >= 5) earnedIds.add('nebula-beloved');
  if (communityCount >= 1) earnedIds.add('cosmic-herald');
  if (lyricsTrackCount >= 1) earnedIds.add('lyric-scribe');
  if (
    ctx.profile &&
    Boolean(ctx.profile.bio?.trim()) &&
    Boolean(ctx.profile.pinnedTrackId)
  ) {
    earnedIds.add('signature-star');
  }

  const badges = ALL_COSMIC_BADGES.filter((b) => earnedIds.has(b.id));

  return {
    uploadedCount,
    totalTrackLikes,
    publicPlaylistCount,
    fulfilledRequestCount,
    communityCount,
    lyricsTrackCount,
    badges,
  };
}
