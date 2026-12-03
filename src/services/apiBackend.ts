import {
  AuthSession,
  BackendStorageStats,
  CommunityPost,
  ConstellationRoomState,
  ConstellationRoomSummary,
  CreateCommunityPostInput,
  CreateMusicRequestInput,
  CreatePatchNoteInput,
  CreatePlaylistInput,
  GlobalStreamHubState,
  GlobalStreamQueueState,
  MusicBackend,
  MusicRequest,
  PatchNoteEntry,
  Playlist,
  PublicUserProfile,
  SaveConstellationRoomInput,
  Track,
  UpdatePlaylistInput,
  UpdateProfilePictureInput,
  UpdateTrackInput,
  UpdateUserProfileInput,
  UploadTrackInput,
  User,
  VoteValue,
} from '../types';
import { mergeAndSortPatchNotes } from '../data/patchNotesHistory';
import { compressCoverImageFile } from '../utils/audioCompressor';

const API_SESSION_KEY = 'astral_server_session_v1';

export class ApiBackend implements MusicBackend {
  public readonly mode = 'server' as const;

  private getStoredToken(): string | null {
    try {
      const raw = localStorage.getItem(API_SESSION_KEY);
      if (!raw) return null;
      return (JSON.parse(raw) as AuthSession).token;
    } catch {
      return null;
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getStoredToken();
    const headers = new Headers(init.headers || {});
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (!(init.body instanceof FormData) && init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`./api${path}`, { ...init, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data as T;
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const raw = localStorage.getItem(API_SESSION_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as AuthSession;
      const verified = await this.request<{ user: AuthSession['user'] | null }>('/auth/me');
      if (!verified.user) {
        localStorage.removeItem(API_SESSION_KEY);
        return null;
      }
      const updated = { token: parsed.token, user: verified.user };
      localStorage.setItem(API_SESSION_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      localStorage.removeItem(API_SESSION_KEY);
      return null;
    }
  }

  async register(username: string, password: string): Promise<AuthSession> {
    const session = await this.request<AuthSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    localStorage.setItem(API_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async login(username: string, password: string): Promise<AuthSession> {
    const session = await this.request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    localStorage.setItem(API_SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async logout(): Promise<void> {
    await this.request('/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem(API_SESSION_KEY);
  }

  async setAccountDeveloperMode(
    enable: boolean,
    devPasscode?: string
  ): Promise<User> {
    const res = await this.request<{ user: User }>('/auth/dev-mode', {
      method: 'PUT',
      body: JSON.stringify({
        enable: Boolean(enable),
        devPasscode: devPasscode || '',
      }),
    });
    try {
      const raw = localStorage.getItem(API_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthSession;
        localStorage.setItem(
          API_SESSION_KEY,
          JSON.stringify({ ...parsed, user: res.user })
        );
      }
    } catch {
      // ignore
    }
    return res.user;
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await this.request('/auth/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async deleteOwnAccount(): Promise<void> {
    await this.request('/auth/account', {
      method: 'DELETE',
    });
    localStorage.removeItem(API_SESSION_KEY);
  }

  async updateProfilePicture(input: UpdateProfilePictureInput): Promise<User> {
    let res: { user: User };
    if (input.avatarFile) {
      const compactAvatar = await compressCoverImageFile(input.avatarFile, 256);
      const fd = new FormData();
      fd.append('avatar', compactAvatar);
      res = await this.request<{ user: User }>('/auth/avatar', {
        method: 'PUT',
        body: fd,
      });
    } else {
      res = await this.request<{ user: User }>('/auth/avatar', {
        method: 'PUT',
        body: JSON.stringify({
          avatarDataUrl: input.avatarDataUrl || null,
          removeAvatar: Boolean(input.removeAvatar),
        }),
      });
    }

    try {
      const raw = localStorage.getItem(API_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthSession;
        localStorage.setItem(
          API_SESSION_KEY,
          JSON.stringify({ ...parsed, user: res.user })
        );
      }
    } catch {
      // ignore
    }

    return res.user;
  }

  async listUserAvatars(): Promise<Record<string, string>> {
    const res = await this.request<{ avatars: Record<string, string> }>(
      '/users/avatars'
    );
    return res.avatars || {};
  }

  async updateUserProfile(input: UpdateUserProfileInput): Promise<User> {
    const res = await this.request<{ user: User }>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    try {
      const raw = localStorage.getItem(API_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthSession;
        localStorage.setItem(
          API_SESSION_KEY,
          JSON.stringify({ ...parsed, user: res.user })
        );
      }
    } catch {
      // ignore
    }
    return res.user;
  }

  async syncUserFavourites(favouriteTrackIds: string[]): Promise<string[]> {
    const res = await this.request<{ favouriteTrackIds: string[] }>(
      '/auth/favourites',
      {
        method: 'PUT',
        body: JSON.stringify({ favouriteTrackIds }),
      }
    );
    return Array.isArray(res.favouriteTrackIds) ? res.favouriteTrackIds : [];
  }

  async listPublicUserProfiles(): Promise<PublicUserProfile[]> {
    const res = await this.request<{ profiles: PublicUserProfile[] }>(
      '/users/profiles'
    );
    return Array.isArray(res.profiles) ? res.profiles : [];
  }

  async listTracks(): Promise<Track[]> {
    const res = await this.request<{ tracks: Track[] }>('/tracks');
    return res.tracks;
  }

  async uploadTrack(input: UploadTrackInput): Promise<Track> {
    const form = new FormData();
    form.append('title', input.title);
    form.append('artist', input.artist);
    form.append('genre', input.genre);
    form.append('subGenres', JSON.stringify(input.subGenres || []));
    form.append('description', input.description);
    if (typeof input.lyrics === 'string') {
      form.append('lyrics', input.lyrics);
    }
    form.append('duration', String(input.duration || 0));
    form.append('allowedEditors', JSON.stringify(input.allowedEditors || []));
    form.append('allowAnyoneToEdit', String(Boolean(input.allowAnyoneToEdit)));
    form.append('audio', input.audioFile);
    if (input.coverFile) {
      form.append('cover', input.coverFile);
    }

    const res = await this.request<{ track: Track }>('/tracks', {
      method: 'POST',
      body: form,
    });
    return res.track;
  }

  async updateTrack(
    trackId: string,
    input: UpdateTrackInput,
    options?: { devPasscode?: string }
  ): Promise<Track> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) {
      headers['X-Dev-Passcode'] = options.devPasscode;
    }

    let body: BodyInit;
    if (input.coverFile || input.audioFile) {
      const form = new FormData();
      form.append('title', input.title);
      form.append('artist', input.artist);
      form.append('genre', input.genre);
      if (Array.isArray(input.subGenres)) {
        form.append('subGenres', JSON.stringify(input.subGenres));
      }
      if (typeof input.description === 'string') {
        form.append('description', input.description);
      }
      if (typeof input.lyrics === 'string') {
        form.append('lyrics', input.lyrics);
      }
      if (typeof input.removeCover === 'boolean') {
        form.append('removeCover', String(input.removeCover));
      }
      if (typeof input.duration === 'number' && input.duration > 0) {
        form.append('duration', String(input.duration));
      }
      if (Array.isArray(input.allowedEditors)) {
        form.append('allowedEditors', JSON.stringify(input.allowedEditors));
      }
      if (typeof input.allowAnyoneToEdit === 'boolean') {
        form.append('allowAnyoneToEdit', String(input.allowAnyoneToEdit));
      }
      if (typeof input.excludeFromGlobalStream === 'boolean') {
        form.append(
          'excludeFromGlobalStream',
          String(input.excludeFromGlobalStream)
        );
      }
      if (input.audioFile) {
        form.append('audio', input.audioFile);
      }
      if (input.coverFile) {
        form.append('cover', input.coverFile);
      }
      body = form;
    } else {
      body = JSON.stringify({
        title: input.title,
        artist: input.artist,
        genre: input.genre,
        subGenres: input.subGenres,
        description: input.description,
        removeCover: input.removeCover,
        allowedEditors: input.allowedEditors,
        allowAnyoneToEdit: input.allowAnyoneToEdit,
        excludeFromGlobalStream: input.excludeFromGlobalStream,
      });
    }

    const res = await this.request<{ track: Track }>(
      `/tracks/${encodeURIComponent(trackId)}`,
      {
        method: 'PATCH',
        headers,
        body,
      }
    );
    return res.track;
  }

  async voteTrack(trackId: string, vote: VoteValue): Promise<Track> {
    const res = await this.request<{ track: Track }>(
      `/tracks/${encodeURIComponent(trackId)}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }
    );
    return res.track;
  }

  async deleteTrack(trackId: string, options?: { devPasscode?: string }): Promise<void> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) {
      headers['X-Dev-Passcode'] = options.devPasscode;
    }
    await this.request(`/tracks/${encodeURIComponent(trackId)}`, {
      method: 'DELETE',
      headers,
    });
  }

  async listPlaylists(): Promise<Playlist[]> {
    const res = await this.request<{ playlists: Playlist[] }>('/playlists');
    return res.playlists;
  }

  async createPlaylist(input: CreatePlaylistInput): Promise<Playlist> {
    let body: BodyInit;
    if (input.coverFile) {
      const form = new FormData();
      form.append('name', input.name);
      form.append('description', input.description);
      form.append('isPublic', String(input.isPublic));
      if (input.initialTrackId) form.append('initialTrackId', input.initialTrackId);
      if (input.initialTrackIds) {
        form.append('initialTrackIds', JSON.stringify(input.initialTrackIds));
      }
      if (input.allowedEditors) {
        form.append('allowedEditors', JSON.stringify(input.allowedEditors));
      }
      if (typeof input.allowAnyoneToEdit === 'boolean') {
        form.append('allowAnyoneToEdit', String(input.allowAnyoneToEdit));
      }
      if (input.semiPlaylists) {
        form.append('semiPlaylists', JSON.stringify(input.semiPlaylists));
      }
      form.append('cover', input.coverFile);
      body = form;
    } else {
      body = JSON.stringify({
        name: input.name,
        description: input.description,
        isPublic: input.isPublic,
        allowedEditors: input.allowedEditors,
        allowAnyoneToEdit: input.allowAnyoneToEdit,
        semiPlaylists: input.semiPlaylists,
        initialTrackId: input.initialTrackId,
        initialTrackIds: input.initialTrackIds,
      });
    }

    const res = await this.request<{ playlist: Playlist }>('/playlists', {
      method: 'POST',
      body,
    });
    return res.playlist;
  }

  async updatePlaylist(
    playlistId: string,
    input: UpdatePlaylistInput,
    options?: { devPasscode?: string }
  ): Promise<Playlist> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) {
      headers['X-Dev-Passcode'] = options.devPasscode;
    }

    let body: BodyInit;
    if (input.coverFile) {
      const form = new FormData();
      if (typeof input.name === 'string') form.append('name', input.name);
      if (typeof input.description === 'string') form.append('description', input.description);
      if (typeof input.isPublic === 'boolean') form.append('isPublic', String(input.isPublic));
      if (Array.isArray(input.allowedEditors)) {
        form.append('allowedEditors', JSON.stringify(input.allowedEditors));
      }
      if (typeof input.allowAnyoneToEdit === 'boolean') {
        form.append('allowAnyoneToEdit', String(input.allowAnyoneToEdit));
      }
      if (input.semiPlaylists !== undefined) {
        form.append('semiPlaylists', JSON.stringify(input.semiPlaylists));
      }
      if (input.trackIds !== undefined) {
        form.append('trackIds', JSON.stringify(input.trackIds));
      }
      form.append('cover', input.coverFile);
      body = form;
    } else {
      body = JSON.stringify({
        name: input.name,
        description: input.description,
        isPublic: input.isPublic,
        removeCover: input.removeCover,
        allowedEditors: input.allowedEditors,
        allowAnyoneToEdit: input.allowAnyoneToEdit,
        semiPlaylists: input.semiPlaylists,
        trackIds: input.trackIds,
      });
    }

    const res = await this.request<{ playlist: Playlist }>(
      `/playlists/${encodeURIComponent(playlistId)}`,
      {
        method: 'PATCH',
        headers,
        body,
      }
    );
    return res.playlist;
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
    const res = await this.request<{ playlist: Playlist }>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks`,
      {
        method: 'POST',
        body: JSON.stringify({ trackIds, semiPlaylistId: semiPlaylistId || null }),
      }
    );
    return res.playlist;
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    const res = await this.request<{ playlist: Playlist }>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`,
      {
        method: 'DELETE',
      }
    );
    return res.playlist;
  }

  async reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const res = await this.request<{ playlist: Playlist }>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks`,
      {
        method: 'PUT',
        body: JSON.stringify({ trackIds }),
      }
    );
    return res.playlist;
  }

  async deletePlaylist(playlistId: string, options?: { devPasscode?: string }): Promise<void> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) {
      headers['X-Dev-Passcode'] = options.devPasscode;
    }
    await this.request(`/playlists/${encodeURIComponent(playlistId)}`, {
      method: 'DELETE',
      headers,
    });
  }

  // Community Posts
  async listCommunityPosts(): Promise<CommunityPost[]> {
    const res = await this.request<{ posts: CommunityPost[] }>('/posts');
    return res.posts;
  }

  async createCommunityPost(input: CreateCommunityPostInput): Promise<CommunityPost> {
    const res = await this.request<{ post: CommunityPost }>('/posts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.post;
  }

  async toggleLikeCommunityPost(postId: string): Promise<CommunityPost> {
    const res = await this.request<{ post: CommunityPost }>(
      `/posts/${encodeURIComponent(postId)}/like`,
      { method: 'POST' }
    );
    return res.post;
  }

  async addCommunityComment(postId: string, body: string): Promise<CommunityPost> {
    const res = await this.request<{ post: CommunityPost }>(
      `/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    );
    return res.post;
  }

  async deleteCommunityPost(
    postId: string,
    options?: { devPasscode?: string }
  ): Promise<void> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) headers['X-Dev-Passcode'] = options.devPasscode;
    await this.request(`/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers,
    });
  }

  async deleteCommunityComment(
    postId: string,
    commentId: string,
    options?: { devPasscode?: string }
  ): Promise<CommunityPost> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) headers['X-Dev-Passcode'] = options.devPasscode;
    const res = await this.request<{ post: CommunityPost }>(
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE', headers }
    );
    return res.post;
  }

  // Music Requests / Needed Music
  async listMusicRequests(): Promise<MusicRequest[]> {
    const res = await this.request<{ requests: MusicRequest[] }>('/requests');
    return res.requests;
  }

  async createMusicRequest(input: CreateMusicRequestInput): Promise<MusicRequest> {
    const res = await this.request<{ request: MusicRequest }>('/requests', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.request;
  }

  async toggleUpvoteMusicRequest(requestId: string): Promise<MusicRequest> {
    const res = await this.request<{ request: MusicRequest }>(
      `/requests/${encodeURIComponent(requestId)}/upvote`,
      { method: 'POST' }
    );
    return res.request;
  }

  async fulfillMusicRequest(
    requestId: string,
    fulfilledTrackId?: string | null,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) headers['X-Dev-Passcode'] = options.devPasscode;
    const res = await this.request<{ request: MusicRequest }>(
      `/requests/${encodeURIComponent(requestId)}/fulfill`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ fulfilledTrackId: fulfilledTrackId || null }),
      }
    );
    return res.request;
  }

  async reopenMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) headers['X-Dev-Passcode'] = options.devPasscode;
    const res = await this.request<{ request: MusicRequest }>(
      `/requests/${encodeURIComponent(requestId)}/reopen`,
      { method: 'POST', headers }
    );
    return res.request;
  }

  async deleteMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<void> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) headers['X-Dev-Passcode'] = options.devPasscode;
    await this.request(`/requests/${encodeURIComponent(requestId)}`, {
      method: 'DELETE',
      headers,
    });
  }

  async listRegisteredUsers(devPasscode?: string): Promise<User[]> {
    const headers: Record<string, string> = {};
    if (devPasscode) headers['X-Dev-Passcode'] = devPasscode;
    const res = await this.request<{ users: User[] }>('/dev/users', {
      headers,
    });
    return res.users;
  }

  async deleteRegisteredUser(userId: string, devPasscode?: string): Promise<void> {
    const headers: Record<string, string> = {};
    if (devPasscode) headers['X-Dev-Passcode'] = devPasscode;
    await this.request(`/dev/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers,
    });
  }

  async getStorageStats(devPasscode?: string): Promise<BackendStorageStats> {
    const headers: Record<string, string> = {};
    if (devPasscode) headers['X-Dev-Passcode'] = devPasscode;
    const res = await this.request<{ stats: BackendStorageStats }>('/dev/storage', {
      headers,
    });
    return res.stats;
  }

  async listPatchNotes(): Promise<PatchNoteEntry[]> {
    const res = await this.request<{ patchNotes: PatchNoteEntry[] }>('/patch-notes');
    const custom = Array.isArray(res.patchNotes) ? res.patchNotes : [];
    return mergeAndSortPatchNotes(custom);
  }

  async createPatchNote(
    input: CreatePatchNoteInput,
    devPasscode?: string
  ): Promise<PatchNoteEntry> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (devPasscode) headers['X-Dev-Passcode'] = devPasscode;
    const res = await this.request<{ patchNote: PatchNoteEntry }>('/patch-notes', {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    });
    return res.patchNote;
  }

  async deletePatchNote(noteId: string, devPasscode?: string): Promise<void> {
    const headers: Record<string, string> = {};
    if (devPasscode) headers['X-Dev-Passcode'] = devPasscode;
    await this.request(`/patch-notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
      headers,
    });
  }

  async getGlobalStreamQueue(): Promise<GlobalStreamQueueState> {
    const res = await this.request<{ queue: GlobalStreamQueueState }>('/stream/queue');
    return res.queue;
  }

  async setGlobalStreamQueue(
    queueTrackIds: string[],
    startedAtMs: number,
    devPasscode?: string,
    updatedBy?: string
  ): Promise<GlobalStreamQueueState> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (devPasscode) headers['X-Dev-Passcode'] = devPasscode;
    const res = await this.request<{ queue: GlobalStreamQueueState }>('/stream/queue', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        queueTrackIds,
        startedAtMs,
        updatedBy: updatedBy || 'Developer',
      }),
    });
    return res.queue;
  }

  async getGlobalStreamHub(): Promise<GlobalStreamHubState> {
    const res = await this.request<{ hub: GlobalStreamHubState }>('/stream/hub');
    return res.hub;
  }

  async heartbeatGlobalStreamListener(input: {
    clientId: string;
    username?: string | null;
    avatarUrl?: string | null;
    tunedIn: boolean;
    leaving?: boolean;
  }): Promise<GlobalStreamHubState> {
    const res = await this.request<{ hub: GlobalStreamHubState }>(
      '/stream/heartbeat',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.hub;
  }

  async postGlobalStreamChat(input: {
    clientId: string;
    body: string;
    guestName?: string;
  }): Promise<GlobalStreamHubState> {
    const res = await this.request<{ hub: GlobalStreamHubState }>(
      '/stream/chat',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.hub;
  }

  async deleteGlobalStreamChatMessage(
    messageId: string | null,
    options?: { devPasscode?: string; clearAll?: boolean }
  ): Promise<GlobalStreamHubState> {
    const headers: Record<string, string> = {};
    if (options?.devPasscode) headers['X-Dev-Passcode'] = options.devPasscode;
    const res = await this.request<{ hub: GlobalStreamHubState }>(
      '/stream/chat',
      {
        method: 'DELETE',
        headers,
        body: JSON.stringify({
          messageId,
          clearAll: Boolean(options?.clearAll),
        }),
      }
    );
    return res.hub;
  }

  async sendGlobalStreamReaction(input: {
    clientId: string;
    emoji: string;
    username?: string | null;
  }): Promise<GlobalStreamHubState> {
    const res = await this.request<{ hub: GlobalStreamHubState }>(
      '/stream/reaction',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.hub;
  }

  async voteGlobalStreamNextSong(input: {
    clientId: string;
    roundKey: string;
    trackId: string;
  }): Promise<GlobalStreamHubState> {
    const res = await this.request<{ hub: GlobalStreamHubState }>(
      '/stream/vote',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.hub;
  }

  async promoteGlobalStreamDemocracyWinner(input: {
    roundKey: string;
    currentTrackId: string;
    currentStartedAtMs: number;
    candidateIds: string[];
  }): Promise<GlobalStreamHubState> {
    const res = await this.request<{ hub: GlobalStreamHubState }>(
      '/stream/promote-winner',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.hub;
  }

  async listPublicConstellationRooms(): Promise<ConstellationRoomSummary[]> {
    const res = await this.request<{ rooms: ConstellationRoomSummary[] }>('/rooms');
    return res.rooms || [];
  }

  async saveConstellationRoom(
    input: SaveConstellationRoomInput
  ): Promise<ConstellationRoomState> {
    const res = await this.request<{ room: ConstellationRoomState }>('/rooms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.room;
  }

  async heartbeatConstellationRoom(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    tunedIn?: boolean;
    leaving?: boolean;
  }): Promise<ConstellationRoomState> {
    const res = await this.request<{ room: ConstellationRoomState }>(
      `/rooms/${encodeURIComponent(input.slug)}/heartbeat`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.room;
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
    const headers: Record<string, string> = {};
    if (input.devPasscode) headers['X-Dev-Passcode'] = input.devPasscode;
    const res = await this.request<{ room: ConstellationRoomState }>(
      `/rooms/${encodeURIComponent(input.slug)}/playback`,
      {
        method: 'PUT',
        headers,
        body: JSON.stringify(input),
      }
    );
    return res.room;
  }

  async postConstellationRoomChat(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    body: string;
  }): Promise<ConstellationRoomState> {
    const res = await this.request<{ room: ConstellationRoomState }>(
      `/rooms/${encodeURIComponent(input.slug)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.room;
  }

  async sendConstellationRoomReaction(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    emoji: string;
    username?: string | null;
  }): Promise<ConstellationRoomState> {
    const res = await this.request<{ room: ConstellationRoomState }>(
      `/rooms/${encodeURIComponent(input.slug)}/reaction`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return res.room;
  }

  async dissolveConstellationRoom(input: {
    slug: string;
    clientId: string;
    devPasscode?: string;
  }): Promise<void> {
    const headers: Record<string, string> = {};
    if (input.devPasscode) headers['X-Dev-Passcode'] = input.devPasscode;
    await this.request(
      `/rooms/${encodeURIComponent(input.slug)}?clientId=${encodeURIComponent(
        input.clientId
      )}`,
      {
        method: 'DELETE',
        headers,
      }
    );
  }
}
