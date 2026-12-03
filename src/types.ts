export type VoteValue = 'like' | 'dislike' | null;

export type StorageMode = 'supabase' | 'server' | 'local';

export interface User {
  id: string;
  username: string;
  avatarUrl?: string;
  bio?: string;
  pinnedTrackId?: string;
  favouriteTrackIds?: string[];
  isDeveloper?: boolean;
  createdAt: string;
}

export interface PublicUserProfile {
  id: string;
  username: string;
  avatarUrl?: string;
  bio: string;
  pinnedTrackId?: string;
  createdAt: string;
}

export interface UpdateProfilePictureInput {
  avatarFile?: File | null;
  avatarDataUrl?: string | null;
  removeAvatar?: boolean;
}

export interface UpdateUserProfileInput {
  bio?: string;
  pinnedTrackId?: string | null;
  clearPinnedTrack?: boolean;
}

export interface AuthSession {
  user: User;
  token: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  genre: string;
  subGenres: string[];
  description: string;
  lyrics?: string;
  uploaderId: string;
  uploaderUsername: string;
  allowedEditors: string[];
  allowAnyoneToEdit: boolean;
  excludeFromGlobalStream?: boolean;
  audioUrl: string;
  coverUrl?: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  duration: number;
  likes: number;
  dislikes: number;
  userVote: VoteValue;
  createdAt: string;
}

export interface UploadTrackInput {
  title: string;
  artist: string;
  genre: string;
  subGenres?: string[];
  description: string;
  lyrics?: string;
  audioFile: File;
  coverFile?: File | null;
  duration: number;
  allowedEditors?: string[];
  allowAnyoneToEdit?: boolean;
}

export interface UpdateTrackInput {
  title: string;
  artist: string;
  genre: string;
  subGenres?: string[];
  description?: string;
  lyrics?: string;
  audioFile?: File | null;
  duration?: number;
  coverFile?: File | null;
  removeCover?: boolean;
  allowedEditors?: string[];
  allowAnyoneToEdit?: boolean;
  excludeFromGlobalStream?: boolean;
}

export interface SemiPlaylist {
  id: string;
  name: string;
  trackIds: string[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerUsername: string;
  isPublic: boolean;
  coverUrl?: string;
  allowedEditors: string[];
  allowAnyoneToEdit: boolean;
  semiPlaylists: SemiPlaylist[];
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlaylistInput {
  name: string;
  description: string;
  isPublic: boolean;
  coverFile?: File | null;
  allowedEditors?: string[];
  allowAnyoneToEdit?: boolean;
  semiPlaylists?: SemiPlaylist[];
  initialTrackId?: string;
  initialTrackIds?: string[];
}

export interface UpdatePlaylistInput {
  name?: string;
  description?: string;
  isPublic?: boolean;
  coverFile?: File | null;
  removeCover?: boolean;
  allowedEditors?: string[];
  allowAnyoneToEdit?: boolean;
  semiPlaylists?: SemiPlaylist[];
  trackIds?: string[];
}

export interface CommunityComment {
  id: string;
  authorId: string;
  authorUsername: string;
  body: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  title: string;
  body: string;
  category: string;
  attachedTrackId?: string | null;
  authorId: string;
  authorUsername: string;
  likes: number;
  userLiked: boolean;
  comments: CommunityComment[];
  createdAt: string;
}

export interface CreateCommunityPostInput {
  title: string;
  body: string;
  category: string;
  attachedTrackId?: string | null;
}

export interface MusicRequest {
  id: string;
  title: string;
  artist: string;
  genre: string;
  notes: string;
  requesterId: string;
  requesterUsername: string;
  upvotes: number;
  userUpvoted: boolean;
  status: 'open' | 'added';
  fulfilledTrackId?: string | null;
  fulfilledByUsername?: string | null;
  createdAt: string;
}

export interface CreateMusicRequestInput {
  title: string;
  artist: string;
  genre: string;
  notes: string;
}

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface BackendStorageStats {
  mode: StorageMode;
  totalUsedBytes: number;
  totalQuotaBytes: number;
  remainingBytes: number;
  usedPercent: number;
  audioBytes: number;
  coverBytes: number;
  databaseBytes: number | null;
  databaseQuotaBytes: number | null;
  trackCount: number;
  estimatedSongsRemaining: number;
  quotaLabel: string;
}

export type PatchNoteCategory =
  | 'feature'
  | 'improvement'
  | 'cloud'
  | 'developer';

export interface PatchNoteChangeItem {
  category: PatchNoteCategory;
  text: string;
}

export interface PatchNoteEntry {
  id: string;
  version: string;
  title: string;
  summary: string;
  highlights: string[];
  changes: PatchNoteChangeItem[];
  authorUsername: string;
  releasedAt: string;
  isBuiltIn?: boolean;
}

export interface CreatePatchNoteInput {
  version: string;
  title: string;
  summary: string;
  highlights?: string[];
  changes: PatchNoteChangeItem[];
  authorUsername?: string;
}

export interface GlobalStreamChatMessage {
  id: string;
  authorId: string;
  authorUsername: string;
  avatarUrl?: string;
  isGuest?: boolean;
  body: string;
  createdAt: string;
}

export interface GlobalStreamReaction {
  id: string;
  emoji: string;
  username?: string;
  createdAtMs: number;
}

export interface GlobalStreamListenerPresence {
  clientId: string;
  username?: string;
  avatarUrl?: string;
  tunedIn: boolean;
  lastSeenMs: number;
}

export interface GlobalStreamQueueState {
  queueTrackIds: string[];
  startedAtMs: number;
  updatedBy: string;
  updatedAt: string;
}

export interface GlobalStreamHubState extends GlobalStreamQueueState {
  chatMessages: GlobalStreamChatMessage[];
  recentReactions: GlobalStreamReaction[];
  activeListeners: GlobalStreamListenerPresence[];
  voteRoundKey: string;
  nextSongVotes: Record<string, string>;
  lockedRoundKey: string;
}

export interface ConstellationRoomSummary {
  slug: string;
  name: string;
  vibeTag: string;
  isPrivate: boolean;
  hasAccessCode: boolean;
  allowGuestDj: boolean;
  hostClientId: string;
  hostUsername: string;
  queueTrackIds: string[];
  startedAtMs: number;
  isPaused: boolean;
  pausedOffsetSec: number;
  listenerCount: number;
  activeListeners: GlobalStreamListenerPresence[];
  updatedAt: string;
  expiresAt: string;
}

export interface ConstellationRoomState extends ConstellationRoomSummary {
  chatMessages: GlobalStreamChatMessage[];
  recentReactions: GlobalStreamReaction[];
}

export interface SaveConstellationRoomInput {
  slug?: string;
  name: string;
  vibeTag?: string;
  isPrivate?: boolean;
  accessCode?: string | null;
  allowGuestDj?: boolean;
  clientId: string;
  guestName?: string;
  queueTrackIds?: string[];
  startedAtMs?: number;
}

export interface MusicBackend {
  readonly mode: StorageMode;
  getCurrentSession(): Promise<AuthSession | null>;
  register(username: string, password: string): Promise<AuthSession>;
  login(username: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;
  setAccountDeveloperMode(enable: boolean, devPasscode?: string): Promise<User>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  deleteOwnAccount(): Promise<void>;
  updateProfilePicture(input: UpdateProfilePictureInput): Promise<User>;
  updateUserProfile(input: UpdateUserProfileInput): Promise<User>;
  syncUserFavourites(favouriteTrackIds: string[]): Promise<string[]>;
  listUserAvatars(): Promise<Record<string, string>>;
  listPublicUserProfiles(): Promise<PublicUserProfile[]>;

  listTracks(): Promise<Track[]>;
  uploadTrack(input: UploadTrackInput): Promise<Track>;
  updateTrack(
    trackId: string,
    input: UpdateTrackInput,
    options?: { devPasscode?: string }
  ): Promise<Track>;
  voteTrack(trackId: string, vote: VoteValue): Promise<Track>;
  deleteTrack(trackId: string, options?: { devPasscode?: string }): Promise<void>;

  listPlaylists(): Promise<Playlist[]>;
  createPlaylist(input: CreatePlaylistInput): Promise<Playlist>;
  updatePlaylist(
    playlistId: string,
    input: UpdatePlaylistInput,
    options?: { devPasscode?: string }
  ): Promise<Playlist>;
  addTrackToPlaylist(
    playlistId: string,
    trackId: string,
    semiPlaylistId?: string | null
  ): Promise<Playlist>;
  addTracksToPlaylist(
    playlistId: string,
    trackIds: string[],
    semiPlaylistId?: string | null
  ): Promise<Playlist>;
  removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist>;
  reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist>;
  deletePlaylist(playlistId: string, options?: { devPasscode?: string }): Promise<void>;

  listCommunityPosts(): Promise<CommunityPost[]>;
  createCommunityPost(input: CreateCommunityPostInput): Promise<CommunityPost>;
  toggleLikeCommunityPost(postId: string): Promise<CommunityPost>;
  addCommunityComment(postId: string, body: string): Promise<CommunityPost>;
  deleteCommunityPost(postId: string, options?: { devPasscode?: string }): Promise<void>;
  deleteCommunityComment(
    postId: string,
    commentId: string,
    options?: { devPasscode?: string }
  ): Promise<CommunityPost>;

  listMusicRequests(): Promise<MusicRequest[]>;
  createMusicRequest(input: CreateMusicRequestInput): Promise<MusicRequest>;
  toggleUpvoteMusicRequest(requestId: string): Promise<MusicRequest>;
  fulfillMusicRequest(
    requestId: string,
    fulfilledTrackId?: string | null,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest>;
  reopenMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest>;
  deleteMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<void>;

  listRegisteredUsers(devPasscode?: string): Promise<User[]>;
  deleteRegisteredUser(userId: string, devPasscode?: string): Promise<void>;
  getStorageStats(devPasscode?: string): Promise<BackendStorageStats>;

  listPatchNotes(): Promise<PatchNoteEntry[]>;
  createPatchNote(
    input: CreatePatchNoteInput,
    devPasscode?: string
  ): Promise<PatchNoteEntry>;
  deletePatchNote(noteId: string, devPasscode?: string): Promise<void>;

  getGlobalStreamQueue(): Promise<GlobalStreamQueueState>;
  setGlobalStreamQueue(
    queueTrackIds: string[],
    startedAtMs: number,
    devPasscode?: string,
    updatedBy?: string
  ): Promise<GlobalStreamQueueState>;
  getGlobalStreamHub(): Promise<GlobalStreamHubState>;
  heartbeatGlobalStreamListener(input: {
    clientId: string;
    username?: string | null;
    avatarUrl?: string | null;
    tunedIn: boolean;
    leaving?: boolean;
  }): Promise<GlobalStreamHubState>;
  postGlobalStreamChat(input: {
    clientId: string;
    body: string;
    guestName?: string;
  }): Promise<GlobalStreamHubState>;
  deleteGlobalStreamChatMessage(
    messageId: string | null,
    options?: { devPasscode?: string; clearAll?: boolean }
  ): Promise<GlobalStreamHubState>;
  sendGlobalStreamReaction(input: {
    clientId: string;
    emoji: string;
    username?: string | null;
  }): Promise<GlobalStreamHubState>;
  voteGlobalStreamNextSong(input: {
    clientId: string;
    roundKey: string;
    trackId: string;
  }): Promise<GlobalStreamHubState>;
  promoteGlobalStreamDemocracyWinner(input: {
    roundKey: string;
    currentTrackId: string;
    currentStartedAtMs: number;
    candidateIds: string[];
  }): Promise<GlobalStreamHubState>;

  // v2.2 Ephemeral Zero-Bloat Constellation Listening Rooms
  listPublicConstellationRooms(): Promise<ConstellationRoomSummary[]>;
  saveConstellationRoom(
    input: SaveConstellationRoomInput
  ): Promise<ConstellationRoomState>;
  heartbeatConstellationRoom(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    tunedIn?: boolean;
    leaving?: boolean;
  }): Promise<ConstellationRoomState>;
  updateConstellationRoomPlayback(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    devPasscode?: string;
    queueTrackIds?: string[];
    startedAtMs?: number;
    isPaused?: boolean;
    pausedOffsetSec?: number;
    allowGuestDj?: boolean;
  }): Promise<ConstellationRoomState>;
  postConstellationRoomChat(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    body: string;
  }): Promise<ConstellationRoomState>;
  sendConstellationRoomReaction(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    emoji: string;
    username?: string | null;
  }): Promise<ConstellationRoomState>;
  dissolveConstellationRoom(input: {
    slug: string;
    clientId: string;
    devPasscode?: string;
  }): Promise<void>;
}

