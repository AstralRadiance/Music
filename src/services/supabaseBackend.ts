import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AuthSession,
  BackendStorageStats,
  CloudConfig,
  CommunityComment,
  CommunityPost,
  ConstellationRoomState,
  ConstellationRoomSummary,
  CreateCommunityPostInput,
  CreateMusicRequestInput,
  CreatePatchNoteInput,
  CreatePlaylistInput,
  GlobalStreamChatMessage,
  GlobalStreamHubState,
  GlobalStreamListenerPresence,
  GlobalStreamQueueState,
  GlobalStreamReaction,
  MusicBackend,
  MusicRequest,
  PatchNoteCategory,
  PatchNoteChangeItem,
  PatchNoteEntry,
  Playlist,
  PublicUserProfile,
  SaveConstellationRoomInput,
  SemiPlaylist,
  Track,
  UpdatePlaylistInput,
  UpdateProfilePictureInput,
  UpdateTrackInput,
  UpdateUserProfileInput,
  UploadTrackInput,
  User,
  VoteValue,
} from '../types';
import {
  BUILT_IN_PATCH_NOTES,
  mergeAndSortPatchNotes,
} from '../data/patchNotesHistory';
import { generateRandomHex } from '../config/security';
import {
  normalizeEditorUsernames,
  normalizePlaylistStructure,
} from '../utils/clientFavourites';
import { compressCoverImageFile } from '../utils/audioCompressor';
import { createCosmicWavBlob, STARTER_COSMIC_SPECS } from '../utils/cosmicAudio';
import { normalizeSubGenres } from '../utils/genreTaxonomy';

const SUPABASE_SESSION_KEY = 'astral_supabase_session_v1';
const BUCKET_NAME = 'music-files';
const synthUrlCache = new Map<string, string>();

function resolveSupabaseAudioUrl(rawUrl: string): string {
  if (!rawUrl.startsWith('cosmic-synth:')) return rawUrl;
  const cached = synthUrlCache.get(rawUrl);
  if (cached) return cached;
  const specId = rawUrl.slice('cosmic-synth:'.length);
  const spec =
    STARTER_COSMIC_SPECS.find((s) => s.id === specId) || STARTER_COSMIC_SPECS[0];
  const blobUrl = URL.createObjectURL(createCosmicWavBlob(spec));
  synthUrlCache.set(rawUrl, blobUrl);
  return blobUrl;
}

interface DbTrackRow {
  id: string;
  title: string;
  artist: string;
  genre: string;
  sub_genres?: string[] | null;
  description: string;
  lyrics?: string | null;
  uploader_id: string;
  uploader_username: string;
  allowed_editors?: string[];
  allow_anyone_to_edit?: boolean;
  exclude_from_global_stream?: boolean;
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
  cover_url?: string | null;
  allowed_editors?: string[];
  allow_anyone_to_edit?: boolean;
  semi_playlists?: SemiPlaylist[];
  track_ids: string[];
  created_at: string;
  updated_at: string;
}

interface DbPostRow {
  id: string;
  title: string;
  body: string;
  category: string;
  attached_track_id: string | null;
  author_id: string;
  author_username: string;
  liked_by: string[];
  comments: CommunityComment[];
  created_at: string;
}

interface DbRequestRow {
  id: string;
  title: string;
  artist: string;
  genre: string;
  notes: string;
  requester_id: string;
  requester_username: string;
  upvoted_by: string[];
  status: 'open' | 'added';
  fulfilled_track_id: string | null;
  fulfilled_by_username: string | null;
  created_at: string;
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

  private async uploadCoverAsset(
    coverFile: File,
    folder: 'covers' | 'playlist-covers' | 'avatars',
    maxDimension = 512
  ): Promise<{ coverUrl: string; coverPath: string }> {
    const compactCover = await compressCoverImageFile(coverFile, maxDimension);
    const saved = this.getStoredSession();
    const ownerSeg = saved?.user.id || 'shared';
    const coverExt = (compactCover.name.split('.').pop() || 'webp').replace(/[^a-z0-9]/gi, '');
    const coverPath = `${folder}/${ownerSeg}/${Date.now()}-${generateRandomHex(6)}.${coverExt}`;
    const { error: covErr } = await this.client.storage
      .from(BUCKET_NAME)
      .upload(coverPath, compactCover, {
        contentType: compactCover.type || 'image/webp',
        upsert: false,
      });
    if (covErr) {
      throw new Error(`Image upload failed: ${covErr.message}`);
    }
    const coverUrl = this.client.storage.from(BUCKET_NAME).getPublicUrl(coverPath).data
      .publicUrl;
    return { coverUrl, coverPath };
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

  async setAccountDeveloperMode(
    enable: boolean,
    devPasscode?: string
  ): Promise<User> {
    const saved = this.getStoredSession();
    if (!saved) {
      throw new Error('Please sign in to an account before unlocking Developer Mode.');
    }
    const { data, error } = await this.client.rpc('set_account_developer_mode', {
      p_token: saved.token,
      p_dev_passcode: devPasscode || null,
      p_enable: Boolean(enable),
    });
    if (error) throw new Error(error.message);

    const updatedUser = data as User;
    localStorage.setItem(
      SUPABASE_SESSION_KEY,
      JSON.stringify({ token: saved.token, user: updatedUser })
    );
    return updatedUser;
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const saved = this.getStoredSession();
    if (!saved) {
      throw new Error('Please sign in to change your password.');
    }
    const { error } = await this.client.rpc('change_app_user_password', {
      p_token: saved.token,
      p_current_password: currentPassword,
      p_new_password: newPassword,
    });
    if (error) throw new Error(error.message);
  }

  async deleteOwnAccount(): Promise<void> {
    const saved = this.getStoredSession();
    if (!saved) {
      throw new Error('Please sign in to delete your account.');
    }
    const { data, error } = await this.client.rpc('delete_own_account', {
      p_token: saved.token,
    });
    if (error) throw new Error(error.message);

    const payload = (data || {}) as {
      deletedUserId?: string;
      storagePaths?: string[];
    };

    if (Array.isArray(payload.storagePaths) && payload.storagePaths.length > 0) {
      await this.client.storage
        .from(BUCKET_NAME)
        .remove(payload.storagePaths)
        .catch(() => {});
    }

    localStorage.removeItem(SUPABASE_SESSION_KEY);
  }

  async updateProfilePicture(input: UpdateProfilePictureInput): Promise<User> {
    const saved = this.getStoredSession();
    if (!saved) {
      throw new Error('Please sign in to change your profile picture.');
    }

    let avatarUrl: string | null = null;
    let avatarPath: string | null = null;

    if (!input.removeAvatar) {
      if (input.avatarFile) {
        const uploaded = await this.uploadCoverAsset(
          input.avatarFile,
          'avatars',
          256
        );
        avatarUrl = uploaded.coverUrl;
        avatarPath = uploaded.coverPath;
      } else if (input.avatarDataUrl && input.avatarDataUrl.startsWith('data:image/')) {
        avatarUrl = input.avatarDataUrl;
        avatarPath = null;
      } else {
        throw new Error('Please select an image or cosmic avatar preset.');
      }
    }

    const { data, error } = await this.client.rpc('update_user_avatar', {
      p_token: saved.token,
      p_avatar_url: avatarUrl,
      p_avatar_storage_path: avatarPath,
      p_remove_avatar: Boolean(input.removeAvatar),
    });

    if (error) {
      if (avatarPath) {
        await this.client.storage
          .from(BUCKET_NAME)
          .remove([avatarPath])
          .catch(() => {});
      }
      throw new Error(error.message);
    }

    const payload = (data || {}) as {
      user: User;
      oldStoragePath?: string | null;
    };

    if (payload.oldStoragePath && payload.oldStoragePath !== avatarPath) {
      await this.client.storage
        .from(BUCKET_NAME)
        .remove([payload.oldStoragePath])
        .catch(() => {});
    }

    const updatedSession: AuthSession = {
      token: saved.token,
      user: payload.user,
    };
    localStorage.setItem(SUPABASE_SESSION_KEY, JSON.stringify(updatedSession));
    return payload.user;
  }

  async listUserAvatars(): Promise<Record<string, string>> {
    const { data, error } = await this.client.rpc('list_public_user_avatars');
    if (error || !data || typeof data !== 'object') {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        out[k.toLowerCase()] = v;
      }
    }
    return out;
  }

  async updateUserProfile(input: UpdateUserProfileInput): Promise<User> {
    const saved = this.getStoredSession();
    if (!saved) throw new Error('Please sign in to update your profile.');

    const clearPinned =
      Boolean(input.clearPinnedTrack) || input.pinnedTrackId === null;
    const { data, error } = await this.client.rpc('update_user_profile', {
      p_token: saved.token,
      p_bio: typeof input.bio === 'string' ? input.bio : null,
      p_pinned_track_id:
        typeof input.pinnedTrackId === 'string' && input.pinnedTrackId.trim()
          ? input.pinnedTrackId.trim()
          : null,
      p_clear_pinned_track: clearPinned,
    });

    if (error) throw new Error(error.message);
    const updatedUser = data as User;
    const updatedSession: AuthSession = {
      token: saved.token,
      user: updatedUser,
    };
    localStorage.setItem(SUPABASE_SESSION_KEY, JSON.stringify(updatedSession));
    return updatedUser;
  }

  async syncUserFavourites(favouriteTrackIds: string[]): Promise<string[]> {
    const saved = this.getStoredSession();
    if (!saved) return favouriteTrackIds;

    const cleanIds = Array.from(
      new Set((favouriteTrackIds || []).map((id) => String(id).trim()).filter(Boolean))
    ).slice(0, 1000);

    const { data, error } = await this.client.rpc('sync_user_favourites', {
      p_token: saved.token,
      p_favourite_track_ids: cleanIds,
    });

    if (error) throw new Error(error.message);
    const synced = Array.isArray(data)
      ? data.map((id) => String(id)).filter(Boolean)
      : cleanIds;

    try {
      const latest = this.getStoredSession();
      if (latest) {
        localStorage.setItem(
          SUPABASE_SESSION_KEY,
          JSON.stringify({
            ...latest,
            user: { ...latest.user, favouriteTrackIds: synced },
          })
        );
      }
    } catch {
      // ignore
    }

    return synced;
  }

  async listPublicUserProfiles(): Promise<PublicUserProfile[]> {
    const { data, error } = await this.client.rpc('list_public_user_profiles');
    if (error || !Array.isArray(data)) {
      return [];
    }
    return data.map((raw) => {
      const item = (raw || {}) as Record<string, unknown>;
      return {
        id: String(item.id || ''),
        username: String(item.username || ''),
        avatarUrl:
          typeof item.avatarUrl === 'string' && item.avatarUrl
            ? item.avatarUrl
            : undefined,
        bio: typeof item.bio === 'string' ? item.bio : '',
        pinnedTrackId:
          typeof item.pinnedTrackId === 'string' && item.pinnedTrackId
            ? item.pinnedTrackId
            : undefined,
        createdAt: String(item.createdAt || new Date().toISOString()),
      };
    });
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
        subGenres: normalizeSubGenres(row.sub_genres),
        description: row.description,
        lyrics: row.lyrics || undefined,
        uploaderId: row.uploader_id,
        uploaderUsername: row.uploader_username,
        allowedEditors: row.allowed_editors || [],
        allowAnyoneToEdit: Boolean(row.allow_anyone_to_edit),
        excludeFromGlobalStream: Boolean(row.exclude_from_global_stream),
        audioUrl: resolveSupabaseAudioUrl(row.audio_url),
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
      const uploaded = await this.uploadCoverAsset(input.coverFile, 'covers');
      coverUrl = uploaded.coverUrl;
      coverPath = uploaded.coverPath;
    }

    const cleanEditors = normalizeEditorUsernames(input.allowedEditors || []);
    const cleanSubGenres = normalizeSubGenres(input.subGenres);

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
      p_allowed_editors: cleanEditors,
      p_allow_anyone_to_edit: Boolean(input.allowAnyoneToEdit),
      p_sub_genres: cleanSubGenres,
      p_lyrics: typeof input.lyrics === 'string' ? input.lyrics : '',
    });

    if (error) throw new Error(error.message);
    const row = data as DbTrackRow;

    return {
      id: row.id,
      title: row.title,
      artist: row.artist,
      genre: row.genre,
      subGenres: normalizeSubGenres(row.sub_genres),
      description: row.description,
      lyrics: row.lyrics || undefined,
      uploaderId: row.uploader_id,
      uploaderUsername: row.uploader_username,
      allowedEditors: row.allowed_editors || [],
      allowAnyoneToEdit: Boolean(row.allow_anyone_to_edit),
      excludeFromGlobalStream: Boolean(row.exclude_from_global_stream),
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

    let prevRow: {
      audio_storage_path?: string | null;
      cover_storage_path?: string | null;
      uploader_id?: string | null;
    } | null = null;

    if (input.audioFile || input.coverFile || input.removeCover) {
      const { data: existing } = await this.client
        .from('tracks')
        .select('audio_storage_path, cover_storage_path, uploader_id')
        .eq('id', trackId)
        .maybeSingle();
      prevRow = existing;
    }

    let newAudioUrl: string | null = null;
    let newAudioPath: string | null = null;
    if (input.audioFile) {
      const safeExt = (input.audioFile.name.split('.').pop() || 'mp3').replace(
        /[^a-z0-9]/gi,
        ''
      );
      const ownerSegment = prevRow?.uploader_id || session?.user.id || 'recompressed';
      newAudioPath = `audio/${ownerSegment}/${Date.now()}-${generateRandomHex(6)}.${safeExt}`;

      const { error: audioUpErr } = await this.client.storage
        .from(BUCKET_NAME)
        .upload(newAudioPath, input.audioFile, {
          contentType: input.audioFile.type || 'audio/mpeg',
          upsert: false,
        });
      if (audioUpErr) {
        throw new Error(`Compressed audio upload failed: ${audioUpErr.message}`);
      }
      const { data: pubAudio } = this.client.storage
        .from(BUCKET_NAME)
        .getPublicUrl(newAudioPath);
      newAudioUrl = pubAudio.publicUrl;
    }

    let newCoverUrl: string | null = null;
    let newCoverPath: string | null = null;
    if (input.coverFile) {
      const uploaded = await this.uploadCoverAsset(input.coverFile, 'covers');
      newCoverUrl = uploaded.coverUrl;
      newCoverPath = uploaded.coverPath;
    }

    const { error } = await this.client.rpc('update_track_authorized', {
      p_track_id: trackId,
      p_title: input.title,
      p_artist: input.artist,
      p_genre: input.genre,
      p_description: input.description ?? null,
      p_cover_url: newCoverUrl,
      p_cover_storage_path: newCoverPath,
      p_remove_cover: Boolean(input.removeCover),
      p_allowed_editors: Array.isArray(input.allowedEditors)
        ? normalizeEditorUsernames(input.allowedEditors)
        : null,
      p_allow_anyone_to_edit:
        typeof input.allowAnyoneToEdit === 'boolean' ? input.allowAnyoneToEdit : null,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
      p_audio_url: newAudioUrl,
      p_audio_storage_path: newAudioPath,
      p_file_name: input.audioFile ? input.audioFile.name : null,
      p_mime_type: input.audioFile ? input.audioFile.type || 'audio/mpeg' : null,
      p_file_size: input.audioFile ? input.audioFile.size : null,
      p_duration:
        typeof input.duration === 'number' && input.duration > 0
          ? input.duration
          : null,
      p_exclude_from_global_stream:
        typeof input.excludeFromGlobalStream === 'boolean'
          ? input.excludeFromGlobalStream
          : null,
      p_sub_genres: Array.isArray(input.subGenres)
        ? normalizeSubGenres(input.subGenres)
        : null,
      p_lyrics: typeof input.lyrics === 'string' ? input.lyrics : null,
    });

    if (error) {
      const rollbackPaths: string[] = [];
      if (newAudioPath) rollbackPaths.push(newAudioPath);
      if (newCoverPath) rollbackPaths.push(newCoverPath);
      if (rollbackPaths.length > 0) {
        await this.client.storage.from(BUCKET_NAME).remove(rollbackPaths).catch(() => {});
      }
      throw new Error(error.message);
    }

    const obsoletePaths: string[] = [];
    if (
      newAudioPath &&
      prevRow?.audio_storage_path &&
      prevRow.audio_storage_path !== newAudioPath
    ) {
      obsoletePaths.push(prevRow.audio_storage_path);
    }
    if (
      (newCoverPath || input.removeCover) &&
      prevRow?.cover_storage_path &&
      prevRow.cover_storage_path !== newCoverPath
    ) {
      obsoletePaths.push(prevRow.cover_storage_path);
    }
    if (obsoletePaths.length > 0) {
      await this.client.storage.from(BUCKET_NAME).remove(obsoletePaths).catch(() => {});
    }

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
    const normalized = normalizePlaylistStructure(row.semi_playlists, row.track_ids);
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ownerId: row.owner_id,
      ownerUsername: row.owner_username,
      isPublic: row.is_public,
      coverUrl: row.cover_url || undefined,
      allowedEditors: row.allowed_editors || [],
      allowAnyoneToEdit: Boolean(row.allow_anyone_to_edit),
      semiPlaylists: normalized.semiPlaylists,
      trackIds: normalized.trackIds,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listPlaylists(): Promise<Playlist[]> {
    const session = this.getStoredSession();
    const user = session?.user ?? null;

    const { data, error } = await this.client
      .from('playlists')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) throw new Error(error.message);
    return ((data as DbPlaylistRow[]) || [])
      .filter((p) => {
        if (p.is_public) return true;
        if (!user) return false;
        if (p.owner_id === user.id) return true;
        if (p.allow_anyone_to_edit) return true;
        return (p.allowed_editors || []).some(
          (u) => u.toLowerCase() === user.username.toLowerCase()
        );
      })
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

    let coverUrl: string | null = null;
    let coverPath: string | null = null;
    if (input.coverFile) {
      const uploaded = await this.uploadCoverAsset(input.coverFile, 'playlist-covers');
      coverUrl = uploaded.coverUrl;
      coverPath = uploaded.coverPath;
    }

    const normalized = normalizePlaylistStructure(input.semiPlaylists, mergedInitialIds);

    const { data, error } = await this.client.rpc('create_user_playlist', {
      p_token: session.token,
      p_name: input.name,
      p_description: input.description,
      p_is_public: input.isPublic,
      p_initial_track_id: null,
      p_cover_url: coverUrl,
      p_cover_storage_path: coverPath,
      p_allowed_editors: normalizeEditorUsernames(input.allowedEditors || []),
      p_allow_anyone_to_edit: Boolean(input.allowAnyoneToEdit),
      p_semi_playlists: normalized.semiPlaylists,
      p_track_ids: normalized.trackIds,
    });

    if (error) throw new Error(error.message);
    return this.mapPlaylist(data as DbPlaylistRow);
  }

  async updatePlaylist(
    playlistId: string,
    input: UpdatePlaylistInput,
    options?: { devPasscode?: string }
  ): Promise<Playlist> {
    const session = this.getStoredSession();
    let coverUrl: string | null = null;
    let coverPath: string | null = null;
    if (input.coverFile) {
      const uploaded = await this.uploadCoverAsset(input.coverFile, 'playlist-covers');
      coverUrl = uploaded.coverUrl;
      coverPath = uploaded.coverPath;
    }

    let nextSemis: SemiPlaylist[] | null = null;
    let nextTracks: string[] | null = null;
    if (input.semiPlaylists !== undefined || input.trackIds !== undefined) {
      const all = await this.listPlaylists();
      const existing = all.find((p) => p.id === playlistId);
      const normalized = normalizePlaylistStructure(
        input.semiPlaylists !== undefined ? input.semiPlaylists : existing?.semiPlaylists,
        input.trackIds !== undefined ? input.trackIds : existing?.trackIds
      );
      nextSemis = normalized.semiPlaylists;
      nextTracks = normalized.trackIds;
    }

    const { data, error } = await this.client.rpc('update_playlist_authorized', {
      p_playlist_id: playlistId,
      p_name: input.name ?? null,
      p_description: input.description ?? null,
      p_is_public: typeof input.isPublic === 'boolean' ? input.isPublic : null,
      p_cover_url: coverUrl,
      p_cover_storage_path: coverPath,
      p_remove_cover: Boolean(input.removeCover),
      p_allowed_editors: Array.isArray(input.allowedEditors)
        ? normalizeEditorUsernames(input.allowedEditors)
        : null,
      p_allow_anyone_to_edit:
        typeof input.allowAnyoneToEdit === 'boolean' ? input.allowAnyoneToEdit : null,
      p_semi_playlists: nextSemis,
      p_track_ids: nextTracks,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
    return this.mapPlaylist(data as DbPlaylistRow);
  }

  async addTrackToPlaylist(
    playlistId: string,
    trackId: string,
    semiPlaylistId?: string | null
  ): Promise<Playlist> {
    return this.addTracksToPlaylist(playlistId, [trackId], semiPlaylistId);
  }

  async addTracksToPlaylist(
    playlistId: string,
    trackIds: string[],
    semiPlaylistId?: string | null
  ): Promise<Playlist> {
    const all = await this.listPlaylists();
    const pl = all.find((p) => p.id === playlistId);
    if (!pl) throw new Error('Playlist not found.');

    let nextSemis = pl.semiPlaylists.map((sp) => ({ ...sp, trackIds: [...sp.trackIds] }));
    let nextTracks = [...pl.trackIds];

    if (semiPlaylistId) {
      nextSemis = nextSemis.map((sp) =>
        sp.id === semiPlaylistId
          ? {
              ...sp,
              trackIds: Array.from(new Set([...sp.trackIds, ...trackIds.filter(Boolean)])),
            }
          : {
              ...sp,
              trackIds: sp.trackIds.filter((id) => !trackIds.includes(id)),
            }
      );
    } else {
      for (const id of trackIds) {
        if (id && !nextTracks.includes(id)) nextTracks.push(id);
      }
    }

    return this.updatePlaylist(playlistId, {
      semiPlaylists: nextSemis,
      trackIds: nextTracks,
    });
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    const all = await this.listPlaylists();
    const pl = all.find((p) => p.id === playlistId);
    if (!pl) throw new Error('Playlist not found.');

    const cleanedSemis = pl.semiPlaylists.map((sp) => ({
      ...sp,
      trackIds: sp.trackIds.filter((id) => id !== trackId),
    }));
    const cleanedTracks = pl.trackIds.filter((id) => id !== trackId);
    return this.updatePlaylist(playlistId, {
      semiPlaylists: cleanedSemis,
      trackIds: cleanedTracks,
    });
  }

  async reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const all = await this.listPlaylists();
    const pl = all.find((p) => p.id === playlistId);
    if (!pl) throw new Error('Playlist not found.');
    return this.updatePlaylist(playlistId, {
      semiPlaylists: pl.semiPlaylists,
      trackIds,
    });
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

  // Community Posts
  private mapPost(row: DbPostRow, currentUserId: string | null): CommunityPost {
    const liked = row.liked_by || [];
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      category: row.category || 'General',
      attachedTrackId: row.attached_track_id,
      authorId: row.author_id,
      authorUsername: row.author_username,
      likes: liked.length,
      userLiked: Boolean(currentUserId && liked.includes(currentUserId)),
      comments: row.comments || [],
      createdAt: row.created_at,
    };
  }

  async listCommunityPosts(): Promise<CommunityPost[]> {
    const session = this.getStoredSession();
    const { data, error } = await this.client
      .from('community_posts')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) return [];
    return ((data as DbPostRow[]) || []).map((r) =>
      this.mapPost(r, session?.user.id ?? null)
    );
  }

  async createCommunityPost(input: CreateCommunityPostInput): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to post.');
    const { data, error } = await this.client.rpc('create_community_post', {
      p_token: session.token,
      p_title: input.title.trim() || 'Cosmic Thought',
      p_body: input.body.trim(),
      p_category: input.category.trim() || 'General',
      p_attached_track_id: input.attachedTrackId || null,
    });
    if (error) throw new Error(error.message);
    return this.mapPost(data as DbPostRow, session.user.id);
  }

  async toggleLikeCommunityPost(postId: string): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to like posts.');
    const { data, error } = await this.client.rpc('toggle_like_community_post', {
      p_token: session.token,
      p_post_id: postId,
    });
    if (error) throw new Error(error.message);
    return this.mapPost(data as DbPostRow, session.user.id);
  }

  async addCommunityComment(postId: string, body: string): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to comment.');
    const { data, error } = await this.client.rpc('add_community_comment', {
      p_token: session.token,
      p_post_id: postId,
      p_body: body.trim(),
    });
    if (error) throw new Error(error.message);
    return this.mapPost(data as DbPostRow, session.user.id);
  }

  async deleteCommunityPost(
    postId: string,
    options?: { devPasscode?: string }
  ): Promise<void> {
    const session = this.getStoredSession();
    const { error } = await this.client.rpc('delete_community_post_authorized', {
      p_post_id: postId,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
  }

  async deleteCommunityComment(
    postId: string,
    commentId: string,
    options?: { devPasscode?: string }
  ): Promise<CommunityPost> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('delete_community_comment_authorized', {
      p_post_id: postId,
      p_comment_id: commentId,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
    return this.mapPost(data as DbPostRow, session?.user.id ?? null);
  }

  // Music Requests / Needed Music
  private mapRequest(row: DbRequestRow, currentUserId: string | null): MusicRequest {
    const up = row.upvoted_by || [];
    return {
      id: row.id,
      title: row.title,
      artist: row.artist,
      genre: row.genre || 'Cosmic',
      notes: row.notes,
      requesterId: row.requester_id,
      requesterUsername: row.requester_username,
      upvotes: up.length,
      userUpvoted: Boolean(currentUserId && up.includes(currentUserId)),
      status: row.status,
      fulfilledTrackId: row.fulfilled_track_id,
      fulfilledByUsername: row.fulfilled_by_username,
      createdAt: row.created_at,
    };
  }

  async listMusicRequests(): Promise<MusicRequest[]> {
    const session = this.getStoredSession();
    const { data, error } = await this.client
      .from('music_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) return [];
    return ((data as DbRequestRow[]) || []).map((r) =>
      this.mapRequest(r, session?.user.id ?? null)
    );
  }

  async createMusicRequest(input: CreateMusicRequestInput): Promise<MusicRequest> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to submit a music request.');
    const { data, error } = await this.client.rpc('create_music_request', {
      p_token: session.token,
      p_title: input.title.trim(),
      p_artist: input.artist.trim() || 'Unknown Artist',
      p_genre: input.genre.trim() || 'Cosmic',
      p_notes: input.notes.trim(),
    });
    if (error) throw new Error(error.message);
    return this.mapRequest(data as DbRequestRow, session.user.id);
  }

  async toggleUpvoteMusicRequest(requestId: string): Promise<MusicRequest> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to upvote.');
    const { data, error } = await this.client.rpc('toggle_upvote_music_request', {
      p_token: session.token,
      p_request_id: requestId,
    });
    if (error) throw new Error(error.message);
    return this.mapRequest(data as DbRequestRow, session.user.id);
  }

  async fulfillMusicRequest(
    requestId: string,
    fulfilledTrackId?: string | null,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('fulfill_music_request_authorized', {
      p_request_id: requestId,
      p_fulfilled_track_id: fulfilledTrackId || null,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
    return this.mapRequest(data as DbRequestRow, session?.user.id ?? null);
  }

  async reopenMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('reopen_music_request_authorized', {
      p_request_id: requestId,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
    return this.mapRequest(data as DbRequestRow, session?.user.id ?? null);
  }

  async deleteMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<void> {
    const session = this.getStoredSession();
    const { error } = await this.client.rpc('delete_music_request_authorized', {
      p_request_id: requestId,
      p_token: session?.token ?? null,
      p_dev_passcode: options?.devPasscode ?? null,
    });
    if (error) throw new Error(error.message);
  }

  async listRegisteredUsers(devPasscode?: string): Promise<User[]> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('list_registered_users_as_dev', {
      p_dev_passcode: devPasscode || null,
      p_token: session?.token ?? null,
    });
    if (error) throw new Error(error.message);
    return Array.isArray(data) ? (data as User[]) : [];
  }

  async deleteRegisteredUser(userId: string, devPasscode?: string): Promise<void> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('delete_registered_user_as_dev', {
      p_user_id: userId,
      p_dev_passcode: devPasscode || null,
      p_token: session?.token ?? null,
    });
    if (error) throw new Error(error.message);

    const payload = (data || {}) as {
      deletedUserId?: string;
      storagePaths?: string[];
    };

    if (Array.isArray(payload.storagePaths) && payload.storagePaths.length > 0) {
      await this.client.storage
        .from(BUCKET_NAME)
        .remove(payload.storagePaths)
        .catch(() => {});
    }

    const active = this.getStoredSession();
    if (active && active.user.id === userId) {
      localStorage.removeItem(SUPABASE_SESSION_KEY);
    }
  }

  async getStorageStats(devPasscode?: string): Promise<BackendStorageStats> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('get_backend_storage_stats_as_dev', {
      p_dev_passcode: devPasscode || null,
      p_token: session?.token ?? null,
    });
    if (error) throw new Error(error.message);
    return data as BackendStorageStats;
  }

  private mapPatchNoteRow(row: Record<string, unknown>): PatchNoteEntry {
    const rawChanges = Array.isArray(row.changes) ? row.changes : [];
    const changes: PatchNoteChangeItem[] = rawChanges
      .map((item) => {
        const obj = (item || {}) as Record<string, unknown>;
        const cat = String(obj.category || 'feature');
        const category: PatchNoteCategory =
          cat === 'feature' ||
          cat === 'improvement' ||
          cat === 'cloud' ||
          cat === 'developer'
            ? cat
            : 'feature';
        return {
          category,
          text: String(obj.text || '').trim(),
        };
      })
      .filter((item) => item.text.length > 0);

    return {
      id: String(row.id),
      version: String(row.version || ''),
      title: String(row.title || ''),
      summary: String(row.summary || ''),
      highlights: Array.isArray(row.highlights)
        ? row.highlights.map((h) => String(h)).filter(Boolean)
        : [],
      changes,
      authorUsername: String(row.author_username || 'Developer'),
      releasedAt: String(row.released_at || new Date().toISOString()),
    };
  }

  async listPatchNotes(): Promise<PatchNoteEntry[]> {
    const { data, error } = await this.client
      .from('patch_notes')
      .select('*')
      .order('released_at', { ascending: false });

    if (error) {
      return [...BUILT_IN_PATCH_NOTES];
    }

    const custom = Array.isArray(data)
      ? data.map((row) => this.mapPatchNoteRow(row as Record<string, unknown>))
      : [];
    return mergeAndSortPatchNotes(custom);
  }

  async createPatchNote(
    input: CreatePatchNoteInput,
    devPasscode?: string
  ): Promise<PatchNoteEntry> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('create_patch_note_as_dev', {
      p_dev_passcode: devPasscode || null,
      p_version: input.version.trim(),
      p_title: input.title.trim(),
      p_summary: input.summary.trim(),
      p_highlights: (input.highlights || []).map((h) => h.trim()).filter(Boolean),
      p_changes: input.changes,
      p_author_username:
        input.authorUsername?.trim() || session?.user.username || 'Developer',
      p_token: session?.token ?? null,
    });
    if (error) throw new Error(error.message);
    return this.mapPatchNoteRow(data as Record<string, unknown>);
  }

  async deletePatchNote(noteId: string, devPasscode?: string): Promise<void> {
    const session = this.getStoredSession();
    const { error } = await this.client.rpc('delete_patch_note_as_dev', {
      p_note_id: noteId,
      p_dev_passcode: devPasscode || null,
      p_token: session?.token ?? null,
    });
    if (error) throw new Error(error.message);
  }

  private mapGlobalStreamRow(row: Record<string, unknown> | null): GlobalStreamQueueState {
    if (!row) {
      return {
        queueTrackIds: [],
        startedAtMs: 0,
        updatedBy: 'System',
        updatedAt: new Date(0).toISOString(),
      };
    }
    return {
      queueTrackIds: Array.isArray(row.queue_track_ids)
        ? row.queue_track_ids.map((id) => String(id)).filter(Boolean)
        : [],
      startedAtMs: Number(row.started_at_ms || 0),
      updatedBy: String(row.updated_by || 'Developer'),
      updatedAt: String(row.updated_at || new Date().toISOString()),
    };
  }

  async getGlobalStreamQueue(): Promise<GlobalStreamQueueState> {
    const { data, error } = await this.client
      .from('global_stream_state')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    if (error) {
      return this.mapGlobalStreamRow(null);
    }
    return this.mapGlobalStreamRow((data as Record<string, unknown>) || null);
  }

  async setGlobalStreamQueue(
    queueTrackIds: string[],
    startedAtMs: number,
    devPasscode?: string,
    updatedBy?: string
  ): Promise<GlobalStreamQueueState> {
    const session = this.getStoredSession();
    const cleanIds = queueTrackIds.map((id) => id.trim()).filter(Boolean).slice(0, 200);
    const { data, error } = await this.client.rpc('set_global_stream_queue_as_dev', {
      p_dev_passcode: devPasscode || null,
      p_queue_track_ids: cleanIds,
      p_started_at_ms: cleanIds.length > 0 ? Math.max(0, Math.round(startedAtMs)) : 0,
      p_updated_by: updatedBy?.trim() || session?.user.username || 'Developer',
      p_token: session?.token ?? null,
    });
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamRow((data as Record<string, unknown>) || null);
  }

  private mapGlobalStreamHubPayload(
    raw: Record<string, unknown> | null
  ): GlobalStreamHubState {
    if (!raw) {
      return {
        queueTrackIds: [],
        startedAtMs: 0,
        updatedBy: 'System',
        updatedAt: new Date(0).toISOString(),
        chatMessages: [],
        recentReactions: [],
        activeListeners: [],
        voteRoundKey: '',
        nextSongVotes: {},
        lockedRoundKey: '',
      };
    }

    const nowMs = Date.now();
    const rawListenersVal = raw.active_listeners;
    let listenerList: GlobalStreamListenerPresence[] = [];
    if (Array.isArray(rawListenersVal)) {
      listenerList = rawListenersVal as GlobalStreamListenerPresence[];
    } else if (rawListenersVal && typeof rawListenersVal === 'object') {
      listenerList = Object.values(
        rawListenersVal as Record<string, GlobalStreamListenerPresence>
      );
    }
    const activeListeners = listenerList.filter(
      (l) => l && Number(l.lastSeenMs || 0) >= nowMs - 30000
    );

    const rawReactions = Array.isArray(raw.recent_reactions)
      ? (raw.recent_reactions as GlobalStreamReaction[])
      : [];
    const recentReactions = rawReactions.filter(
      (r) => r && Number(r.createdAtMs || 0) >= nowMs - 25000
    );

    const nextSongVotes: Record<string, string> = {};
    const votesObj = (raw.next_song_votes || {}) as Record<string, unknown>;
    for (const [cid, tid] of Object.entries(votesObj)) {
      if (typeof tid === 'string' && tid) {
        nextSongVotes[cid] = tid;
      }
    }

    return {
      queueTrackIds: Array.isArray(raw.queue_track_ids)
        ? raw.queue_track_ids.map((id) => String(id)).filter(Boolean)
        : [],
      startedAtMs: Number(raw.started_at_ms || 0),
      updatedBy: String(raw.updated_by || 'Developer'),
      updatedAt: String(raw.updated_at || new Date().toISOString()),
      chatMessages: Array.isArray(raw.chat_messages)
        ? (raw.chat_messages as GlobalStreamChatMessage[])
        : [],
      recentReactions,
      activeListeners,
      voteRoundKey: String(raw.vote_round_key || ''),
      nextSongVotes,
      lockedRoundKey: String(raw.locked_round_key || ''),
    };
  }

  async getGlobalStreamHub(): Promise<GlobalStreamHubState> {
    const { data, error } = await this.client
      .from('global_stream_state')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    if (error) {
      return this.mapGlobalStreamHubPayload(null);
    }
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  async heartbeatGlobalStreamListener(input: {
    clientId: string;
    username?: string | null;
    avatarUrl?: string | null;
    tunedIn: boolean;
    leaving?: boolean;
  }): Promise<GlobalStreamHubState> {
    const { data, error } = await this.client.rpc(
      'heartbeat_global_stream_listener',
      {
        p_client_id: input.clientId,
        p_username: input.username ?? null,
        p_avatar_url: input.avatarUrl ?? null,
        p_tuned_in: Boolean(input.tunedIn),
        p_leaving: Boolean(input.leaving),
      }
    );
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  async postGlobalStreamChat(input: {
    clientId: string;
    body: string;
    guestName?: string;
  }): Promise<GlobalStreamHubState> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('post_global_stream_chat', {
      p_body: input.body,
      p_token: session?.token ?? null,
      p_guest_name: input.guestName ?? null,
      p_client_id: input.clientId,
    });
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  async deleteGlobalStreamChatMessage(
    messageId: string | null,
    options?: { devPasscode?: string; clearAll?: boolean }
  ): Promise<GlobalStreamHubState> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc(
      'delete_global_stream_chat_message',
      {
        p_message_id: messageId ?? '',
        p_token: session?.token ?? null,
        p_dev_passcode: options?.devPasscode ?? null,
        p_clear_all: Boolean(options?.clearAll),
      }
    );
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  async sendGlobalStreamReaction(input: {
    clientId: string;
    emoji: string;
    username?: string | null;
  }): Promise<GlobalStreamHubState> {
    const { data, error } = await this.client.rpc(
      'send_global_stream_reaction',
      {
        p_emoji: input.emoji,
        p_username: input.username ?? null,
        p_client_id: input.clientId,
      }
    );
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  async voteGlobalStreamNextSong(input: {
    clientId: string;
    roundKey: string;
    trackId: string;
  }): Promise<GlobalStreamHubState> {
    const { data, error } = await this.client.rpc(
      'vote_global_stream_next_song',
      {
        p_client_id: input.clientId,
        p_round_key: input.roundKey,
        p_track_id: input.trackId,
      }
    );
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  async promoteGlobalStreamDemocracyWinner(input: {
    roundKey: string;
    currentTrackId: string;
    currentStartedAtMs: number;
    candidateIds: string[];
  }): Promise<GlobalStreamHubState> {
    const { data, error } = await this.client.rpc(
      'promote_global_stream_democracy_winner',
      {
        p_round_key: input.roundKey,
        p_current_track_id: input.currentTrackId,
        p_current_started_at_ms: Math.round(input.currentStartedAtMs),
        p_candidate_ids: input.candidateIds,
      }
    );
    if (error) throw new Error(error.message);
    return this.mapGlobalStreamHubPayload(
      (data as Record<string, unknown>) || null
    );
  }

  private mapConstellationRoomPayload(
    raw: Record<string, unknown>,
    includeHub = true
  ): ConstellationRoomState {
    const summary: ConstellationRoomSummary = {
      slug: String(raw.slug || ''),
      name: String(raw.name || 'Constellation Room'),
      vibeTag: String(raw.vibeTag || 'Cosmic Chill'),
      isPrivate: Boolean(raw.isPrivate),
      hasAccessCode: Boolean(raw.hasAccessCode),
      allowGuestDj: raw.allowGuestDj !== false,
      hostClientId: String(raw.hostClientId || ''),
      hostUsername: String(raw.hostUsername || 'Stargazer'),
      queueTrackIds: Array.isArray(raw.queueTrackIds)
        ? raw.queueTrackIds.map((id) => String(id)).filter(Boolean)
        : [],
      startedAtMs: Number(raw.startedAtMs || 0),
      isPaused: Boolean(raw.isPaused),
      pausedOffsetSec: Number(raw.pausedOffsetSec || 0),
      listenerCount: Number(raw.listenerCount || 0),
      activeListeners: Array.isArray(raw.activeListeners)
        ? (raw.activeListeners as GlobalStreamListenerPresence[])
        : [],
      updatedAt: String(raw.updatedAt || new Date().toISOString()),
      expiresAt: String(raw.expiresAt || new Date().toISOString()),
    };
    return {
      ...summary,
      chatMessages:
        includeHub && Array.isArray(raw.chatMessages)
          ? (raw.chatMessages as GlobalStreamChatMessage[])
          : [],
      recentReactions:
        includeHub && Array.isArray(raw.recentReactions)
          ? (raw.recentReactions as GlobalStreamReaction[])
          : [],
    };
  }

  async listPublicConstellationRooms(): Promise<ConstellationRoomSummary[]> {
    const { data, error } = await this.client.rpc(
      'list_public_constellation_rooms'
    );
    if (error || !Array.isArray(data)) return [];
    return data.map((item) =>
      this.mapConstellationRoomPayload(item as Record<string, unknown>, false)
    );
  }

  async saveConstellationRoom(
    input: SaveConstellationRoomInput
  ): Promise<ConstellationRoomState> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc('save_constellation_room', {
      p_slug: input.slug || input.name,
      p_name: input.name,
      p_vibe_tag: input.vibeTag || 'Cosmic Chill',
      p_is_private: Boolean(input.isPrivate),
      p_access_code: input.accessCode || null,
      p_allow_guest_dj: input.allowGuestDj !== false,
      p_client_id: input.clientId,
      p_token: session?.token || null,
      p_guest_name: input.guestName || null,
      p_queue_track_ids: input.queueTrackIds || [],
      p_started_at_ms: Math.round(input.startedAtMs || Date.now()),
    });
    if (error) throw new Error(error.message);
    return this.mapConstellationRoomPayload(
      (data as Record<string, unknown>) || {},
      true
    );
  }

  async heartbeatConstellationRoom(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    tunedIn?: boolean;
    leaving?: boolean;
  }): Promise<ConstellationRoomState> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc(
      'get_or_heartbeat_constellation_room',
      {
        p_slug: input.slug,
        p_client_id: input.clientId,
        p_access_code: input.accessCode || null,
        p_token: session?.token || null,
        p_guest_name: input.guestName || null,
        p_tuned_in: input.tunedIn !== false,
        p_leaving: Boolean(input.leaving),
      }
    );
    if (error) throw new Error(error.message);
    return this.mapConstellationRoomPayload(
      (data as Record<string, unknown>) || {},
      true
    );
  }

  async updateConstellationRoomPlayback(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    devPasscode?: string;
    queueTrackIds?: string[];
    startedAtMs?: number;
    isPaused?: boolean;
    pausedOffsetSec?: number;
    allowGuestDj?: boolean;
  }): Promise<ConstellationRoomState> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc(
      'update_constellation_room_playback',
      {
        p_slug: input.slug,
        p_client_id: input.clientId,
        p_access_code: input.accessCode || null,
        p_token: session?.token || null,
        p_dev_passcode: input.devPasscode || null,
        p_queue_track_ids: input.queueTrackIds ?? null,
        p_started_at_ms:
          input.startedAtMs !== undefined ? Math.round(input.startedAtMs) : null,
        p_is_paused: input.isPaused ?? null,
        p_paused_offset_sec: input.pausedOffsetSec ?? null,
        p_allow_guest_dj: input.allowGuestDj ?? null,
      }
    );
    if (error) throw new Error(error.message);
    return this.mapConstellationRoomPayload(
      (data as Record<string, unknown>) || {},
      true
    );
  }

  async postConstellationRoomChat(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    body: string;
  }): Promise<ConstellationRoomState> {
    const session = this.getStoredSession();
    const { data, error } = await this.client.rpc(
      'post_constellation_room_chat',
      {
        p_slug: input.slug,
        p_client_id: input.clientId,
        p_access_code: input.accessCode || null,
        p_token: session?.token || null,
        p_guest_name: input.guestName || null,
        p_body: input.body,
      }
    );
    if (error) throw new Error(error.message);
    return this.mapConstellationRoomPayload(
      (data as Record<string, unknown>) || {},
      true
    );
  }

  async sendConstellationRoomReaction(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    emoji: string;
    username?: string | null;
  }): Promise<ConstellationRoomState> {
    const { data, error } = await this.client.rpc(
      'send_constellation_room_reaction',
      {
        p_slug: input.slug,
        p_client_id: input.clientId,
        p_access_code: input.accessCode || null,
        p_emoji: input.emoji,
        p_username: input.username || null,
      }
    );
    if (error) throw new Error(error.message);
    return this.mapConstellationRoomPayload(
      (data as Record<string, unknown>) || {},
      true
    );
  }

  async dissolveConstellationRoom(input: {
    slug: string;
    clientId: string;
    devPasscode?: string;
  }): Promise<void> {
    const session = this.getStoredSession();
    const { error } = await this.client.rpc('dissolve_constellation_room', {
      p_slug: input.slug,
      p_client_id: input.clientId,
      p_token: session?.token || null,
      p_dev_passcode: input.devPasscode || null,
    });
    if (error) throw new Error(error.message);
  }
}
