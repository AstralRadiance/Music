export type VoteValue = 'like' | 'dislike' | null;

export type StorageMode = 'supabase' | 'server' | 'local';

export interface User {
  id: string;
  username: string;
  createdAt: string;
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
  description: string;
  uploaderId: string;
  uploaderUsername: string;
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
  description: string;
  audioFile: File;
  coverFile?: File | null;
  duration: number;
}

export interface UpdateTrackInput {
  title: string;
  artist: string;
  genre: string;
  description?: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerUsername: string;
  isPublic: boolean;
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlaylistInput {
  name: string;
  description: string;
  isPublic: boolean;
  initialTrackId?: string;
  initialTrackIds?: string[];
}

export interface CloudConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface MusicBackend {
  readonly mode: StorageMode;
  getCurrentSession(): Promise<AuthSession | null>;
  register(username: string, password: string): Promise<AuthSession>;
  login(username: string, password: string): Promise<AuthSession>;
  logout(): Promise<void>;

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
  addTrackToPlaylist(playlistId: string, trackId: string): Promise<Playlist>;
  addTracksToPlaylist(playlistId: string, trackIds: string[]): Promise<Playlist>;
  removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist>;
  reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist>;
  deletePlaylist(playlistId: string, options?: { devPasscode?: string }): Promise<void>;
}
