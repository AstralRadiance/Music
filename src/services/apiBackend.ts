import {
  AuthSession,
  CreatePlaylistInput,
  MusicBackend,
  Playlist,
  Track,
  UpdateTrackInput,
  UploadTrackInput,
  VoteValue,
} from '../types';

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

  async listTracks(): Promise<Track[]> {
    const res = await this.request<{ tracks: Track[] }>('/tracks');
    return res.tracks;
  }

  async uploadTrack(input: UploadTrackInput): Promise<Track> {
    const form = new FormData();
    form.append('title', input.title);
    form.append('artist', input.artist);
    form.append('genre', input.genre);
    form.append('description', input.description);
    form.append('duration', String(input.duration || 0));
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
    const res = await this.request<{ track: Track }>(
      `/tracks/${encodeURIComponent(trackId)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify(input),
      }
    );
    return res.track;
  }

  async voteTrack(trackId: string, vote: VoteValue): Promise<Track> {
    const res = await this.request<{ track: Track }>(`/tracks/${encodeURIComponent(trackId)}/vote`, {
      method: 'POST',
      body: JSON.stringify({ vote }),
    });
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
    const res = await this.request<{ playlist: Playlist }>('/playlists', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.playlist;
  }

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    return this.addTracksToPlaylist(playlistId, [trackId]);
  }

  async addTracksToPlaylist(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const res = await this.request<{ playlist: Playlist }>(
      `/playlists/${encodeURIComponent(playlistId)}/tracks`,
      {
        method: 'POST',
        body: JSON.stringify({ trackIds }),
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
}
