import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AuthSession,
  CloudConfig,
  CreatePlaylistInput,
  MusicBackend,
  Playlist,
  Track,
  UpdateTrackInput,
  UploadTrackInput,
  User,
  VoteValue,
} from '../types';
import { generateRandomHex } from '../config/security';

const SUPABASE_SESSION_KEY = 'astral_supabase_session_v1';
const BUCKET_NAME = 'music-files';

interface DbTrackRow {
  id: string;
  title: string;
  artist: string;
  genre: string;
  description: string;
  uploader_id: string;
  uploader_username: string;
  audio_url: string;
  cover_url: string | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  duration: number;
  created_at: string;
}

interface DbVoteRow {
  track_id: string;
  user_id: string;
  vote: 'like' | 'dislike';
}

interface DbPlaylistRow {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  owner_username: string;
  is_public: boolean;
  track_ids: string[];
  created_at: string;
  updated_at: string;
}

export class SupabaseBackend implements MusicBackend {
  public readonly mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(config: CloudConfig) {
    this.client = createClient(config.supabaseUrl.trim(), config.supabaseAnonKey.trim(), {
      auth: { persistSession: false },
    });
  }

  private getStoredSession(): AuthSession | null {
    try {
      const raw = localStorage.getItem(SUPABASE_SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AuthSession;
    } catch {
      return null;
    }
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const saved = this.getStoredSession();
    if (!saved) return null;

    const { data, error } = await this.client.rpc('get_session_user', {
      p_token: saved.token,
    });

    if (error || !data) {
      localStorage.removeItem(SUPABASE_SESSION_KEY);
      return null;
    }

    const user = data as User;
    const session: AuthSession = { token: saved.token, user };
    localStorage.setItem(SUPABASE_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async register(username: string, password: string): Promise<AuthSession> {
    const { data, error } = await this.client.rpc('register_app_user', {
      p_username: username,
      p_password: password,
    });
    if (error) throw new Error(error.message);
    const session = data as AuthSession;
    localStorage.setItem(SUPABASE_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async login(username: string, password: string): Promise<AuthSession> {
    const { data, error } = await this.client.rpc('login_app_user', {
      p_username: username,
      p_password: password,
    });
    if (error) throw new Error(error.message);
    const session = data as AuthSession;
    localStorage.setItem(SUPABASE_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async logout(): Promise<void> {
    const saved = this.getStoredSession();
    if (saved) {
      await this.client.rpc('logout_app_session', { p_token: saved.token });
    }
    localStorage.removeItem(SUPABASE_SESSION_KEY);
  }

  async listTracks(): Promise<Track[]> {
    const session = this.getStoredSession();
    const currentUserId = session?.user.id ?? null;

    const [{ data: trackRows, error: trackErr }, { data: voteRows, error: voteErr }] =
      await Promise.all([
        this.client.from('tracks').select('*').order('created_at', { ascending: false }),
        this.client.from('track_votes').select('*'),
      ]);

    if (trackErr) throw new Error(trackErr.message);
    if (voteErr) throw new Error(voteErr.message);

    const votesByTrack = new Map<
      string,
      { likes: number; dislikes: number; userVote: VoteValue }
    >();

    for (const v of (voteRows as DbVoteRow[]) || []) {
      const entry = votesByTrack.get(v.track_id) || {
        likes: 0,
        dislikes: 0,
        userVote: null,
      };
      if (v.vote === 'like') entry.likes++;
      else if (v.vote === 'dislike') entry.dislikes++;
      if (currentUserId && v.user_id === currentUserId) {
        entry.userVote = v.vote;
      }
      votesByTrack.set(v.track_id, entry);
    }

    return ((trackRows as DbTrackRow[]) || []).map((row) => {
      const v = votesByTrack.get(row.id) || { likes: 0, dislikes: 0, userVote: null };
      return {
        id: row.id,
        title: row.title,
        artist: row.artist,
        genre: row.genre,
        description: row.description,
        uploaderId: row.uploader_id,
        uploaderUsername: row.uploader_username,
        audioUrl: row.audio_url,
        coverUrl: row.cover_url || undefined,
        fileName: row.file_name,
        mimeType: row.mime_type,
        fileSize: Number(row.file_size || 0),
        duration: Number(row.duration || 0),
        likes: v.likes,
        dislikes: v.dislikes,
        userVote: v.userVote,
        createdAt: row.created_at,
      };
    });
  }

  async uploadTrack(input: UploadTrackInput): Promise<Track> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to upload music.');

    const safeExt = (input.audioFile.name.split('.').pop() || 'mp3').replace(/[^a-z0-9]/gi, '');
    const audioPath = `audio/${session.user.id}/${Date.now()}-${generateRandomHex(6)}.${safeExt}`;

    const { error: uploadErr } = await this.client.storage
      .from(BUCKET_NAME)
      .upload(audioPath, input.audioFile, {
        contentType: input.audioFile.type || 'audio/mpeg',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Audio storage upload failed: ${uploadErr.message}`);
    }

    const { data: publicAudio } = this.client.storage.from(BUCKET_NAME).getPublicUrl(audioPath);

    let coverUrl: string | null = null;
    let coverPath: string | null = null;
    if (input.coverFile) {
      const coverExt = (input.coverFile.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '');
      coverPath = `covers/${session.user.id}/${Date.now()}-${generateRandomHex(6)}.${coverExt}`;
      const { error: covErr } = await this.client.storage
        .from(BUCKET_NAME)
        .upload(coverPath, input.coverFile, {
          contentType: input.coverFile.type || 'image/png',
          upsert: false,
        });
      if (!covErr) {
        coverUrl = this.client.storage.from(BUCKET_NAME).getPublicUrl(coverPath).data.publicUrl;
      }
    }

    const { data, error } = await this.client.rpc('create_track_record', {
      p_token: session.token,
      p_title: input.title.trim(),
      p_artist: input.artist.trim() || session.user.username,
      p_genre: input.genre.trim() || 'Cosmic',
      p_description: input.description.trim(),
      p_audio_url: publicAudio.publicUrl,
      p_audio_storage_path: audioPath,
      p_cover_url: coverUrl,
      p_cover_storage_path: coverPath,
      p_file_name: input.audioFile.name,
      p_mime_type: input.audioFile.type || 'audio/mpeg',
      p_file_size: input.audioFile.size,
      p_duration: input.duration || 0,
    });

    if (error) throw new Error(error.message);
    const row = data as DbTrackRow;

    return {
      id: row.id,
      title: row.title,
      artist: row.artist,
      genre: row.genre,
      description: row.description,
      uploaderId: row.uploader_id,
      uploaderUsername: row.uploader_username,
      audioUrl: row.audio_url,
      coverUrl: row.cover_url || undefined,
      fileName: row.file_name,
      mimeType: row.mime_type,
      fileSize: Number(row.file_size || 0),
      duration: Number(row.duration || 0),
      likes: 0,
      dislikes: 0,
      userVote: null,
      createdAt: row.created_at,
    };
  }

  async updateTrack(
    trackId: string,
    input: UpdateTrackInput,
    options?: { devPasscode?: string }
  ): Promise<Track> {
    const session = this.getStoredSession();
    const { error } = await this.client.rpc('update_track_authorized', {
      p_track_id: trackId,
      p_title: input.title,
      p_artist: input.artist,
      p_genre: input.genre,
      p_description: input.description ?? null,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);

    const tracks = await this.listTracks();
    const found = tracks.find((t) => t.id === trackId);
    if (!found) throw new Error('Track not found.');
    return found;
  }

  async voteTrack(trackId: string, vote: VoteValue): Promise<Track> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to like or dislike tracks.');

    const { error } = await this.client.rpc('vote_on_track', {
      p_token: session.token,
      p_track_id: trackId,
      p_vote: vote || '',
    });
    if (error) throw new Error(error.message);

    const tracks = await this.listTracks();
    const found = tracks.find((t) => t.id === trackId);
    if (!found) throw new Error('Track not found.');
    return found;
  }

  async deleteTrack(trackId: string, options?: { devPasscode?: string }): Promise<void> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('delete_track_authorized', {
      p_track_id: trackId,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });

    if (error) throw new Error(error.message);

    const paths: string[] = [];
    if (data?.audio_storage_path) paths.push(data.audio_storage_path);
    if (data?.cover_storage_path) paths.push(data.cover_storage_path);
    if (paths.length > 0) {
      await this.client.storage.from(BUCKET_NAME).remove(paths);
    }
  }

  private mapPlaylist(row: DbPlaylistRow): Playlist {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ownerId: row.owner_id,
      ownerUsername: row.owner_username,
      isPublic: row.is_public,
      trackIds: row.track_ids || [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listPlaylists(): Promise<Playlist[]> {
    const session = this.getStoredSession();
    const currentUserId = session?.user.id ?? null;

    const { data, error } = await this.client
      .from('playlists')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) throw new Error(error.message);
    return ((data as DbPlaylistRow[]) || [])
      .filter((p) => p.is_public || p.owner_id === currentUserId)
      .map((p) => this.mapPlaylist(p));
  }

  async createPlaylist(input: CreatePlaylistInput): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to create playlists.');

    const mergedInitialIds = Array.from(
      new Set([
        ...(input.initialTrackIds || []),
        ...(input.initialTrackId ? [input.initialTrackId] : []),
      ])
    );

    const { data, error } = await this.client.rpc('create_user_playlist', {
      p_token: session.token,
      p_name: input.name,
      p_description: input.description,
      p_is_public: input.isPublic,
      p_initial_track_id: mergedInitialIds[0] || null,
    });

    if (error) throw new Error(error.message);
    const created = this.mapPlaylist(data as DbPlaylistRow);
    if (mergedInitialIds.length > 1) {
      return this.reorderPlaylistTracks(created.id, mergedInitialIds);
    }
    return created;
  }

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    return this.addTracksToPlaylist(playlistId, [trackId]);
  }

  async addTracksToPlaylist(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const all = await this.listPlaylists();
    const pl = all.find((p) => p.id === playlistId);
    if (!pl) throw new Error('Playlist not found.');

    const existing = new Set(pl.trackIds);
    const nextIds = [...pl.trackIds];
    for (const id of trackIds) {
      if (id && !existing.has(id)) {
        existing.add(id);
        nextIds.push(id);
      }
    }
    return this.reorderPlaylistTracks(playlistId, nextIds);
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const all = await this.listPlaylists();
    const pl = all.find((p) => p.id === playlistId);
    if (!pl) throw new Error('Playlist not found.');

    const nextIds = pl.trackIds.filter((id) => id !== trackId);
    return this.reorderPlaylistTracks(playlistId, nextIds);
  }

  async reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const { data, error } = await this.client.rpc('update_playlist_tracks_authorized', {
      p_token: session.token,
      p_playlist_id: playlistId,
      p_track_ids: trackIds,
    });
    if (error) throw new Error(error.message);
    return this.mapPlaylist(data as DbPlaylistRow);
  }

  async deletePlaylist(playlistId: string, options?: { devPasscode?: string }): Promise<void> {
    const session = this.getStoredSession();
    const { error } = await this.client.rpc('delete_playlist_authorized', {
      p_playlist_id: playlistId,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
  }
}
