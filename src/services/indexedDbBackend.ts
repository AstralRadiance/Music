import {
  AuthSession,
  CreatePlaylistInput,
  MusicBackend,
  Playlist,
  Track,
  UpdateTrackInput,
  UploadTrackInput,
  User,
  VoteValue,
} from '../types';
import {
  generateRandomHex,
  hashUserPassword,
  verifyDeveloperPasscode,
} from '../config/security';
import { createCosmicWavBlob, STARTER_COSMIC_SPECS } from '../utils/cosmicAudio';

const DB_NAME = 'astral_radiance_music_db';
const DB_VERSION = 1;
const SESSION_KEY = 'astral_local_session_v1';

interface StoredUser extends User {
  usernameLower: string;
  passwordSalt: string;
  passwordHash: string;
}

interface StoredTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  description: string;
  uploaderId: string;
  uploaderUsername: string;
  audioBlob: Blob;
  coverBlob?: Blob | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  duration: number;
  seedLikes?: number;
  seedDislikes?: number;
  votes: Record<string, 'like' | 'dislike'>;
  createdAt: string;
}

export class IndexedDbBackend implements MusicBackend {
  public readonly mode = 'local' as const;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private objectUrlCache = new Map<string, { audioUrl: string; coverUrl?: string }>();

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('users')) {
          const users = db.createObjectStore('users', { keyPath: 'id' });
          users.createIndex('usernameLower', 'usernameLower', { unique: true });
        }
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  private async ensureSeeded(): Promise<void> {
    const db = await this.openDb();
    const alreadySeeded = await new Promise<boolean>((resolve) => {
      const tx = db.transaction('meta', 'readonly');
      const getReq = tx.objectStore('meta').get('seeded_v1');
      getReq.onsuccess = () => resolve(Boolean(getReq.result?.value));
      getReq.onerror = () => resolve(false);
    });

    if (alreadySeeded) return;

    const seedRecords: StoredTrack[] = STARTER_COSMIC_SPECS.map((spec) => {
      const wavBlob = createCosmicWavBlob(spec);
      return {
        id: spec.id,
        title: spec.title,
        artist: spec.artist,
        genre: spec.genre,
        description: spec.description,
        uploaderId: spec.uploaderId,
        uploaderUsername: spec.uploaderUsername,
        audioBlob: wavBlob,
        coverBlob: null,
        fileName: `${spec.title.toLowerCase().replace(/\s+/g, '-')}.wav`,
        mimeType: 'audio/wav',
        fileSize: wavBlob.size,
        duration: spec.durationSec,
        seedLikes: spec.likes,
        seedDislikes: spec.dislikes,
        votes: {},
        createdAt: spec.createdAt,
      };
    });

    const starterPlaylist: Playlist = {
      id: 'seed-playlist-stargazing',
      name: 'Midnight Stargazing',
      description:
        'A whimsical constellation of ambient pads, sapphire synthwave, and dreamy violet nebula keys.',
      ownerId: 'seed-user-celeste',
      ownerUsername: 'celeste_moon',
      isPublic: true,
      trackIds: seedRecords.map((t) => t.id),
      createdAt: '2026-11-30T10:00:00.000Z',
      updatedAt: '2026-11-30T10:00:00.000Z',
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['meta', 'tracks', 'playlists'], 'readwrite');
      tx.objectStore('meta').put({ key: 'seeded_v1', value: true });
      const trackStore = tx.objectStore('tracks');
      for (const rec of seedRecords) {
        trackStore.put(rec);
      }
      tx.objectStore('playlists').put(starterPlaylist);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  public async restoreStarterTracks(): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').delete('seeded_v1');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await this.ensureSeeded();
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as AuthSession;
      const db = await this.openDb();
      const exists = await new Promise<StoredUser | undefined>((resolve) => {
        const tx = db.transaction('users', 'readonly');
        const req = tx.objectStore('users').get(parsed.user.id);
        req.onsuccess = () => resolve(req.result as StoredUser | undefined);
        req.onerror = () => resolve(undefined);
      });
      if (!exists) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return {
        token: parsed.token,
        user: {
          id: exists.id,
          username: exists.username,
          createdAt: exists.createdAt,
        },
      };
    } catch {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  }

  async register(username: string, password: string): Promise<AuthSession> {
    const cleanUsername = username.trim();
    if (!cleanUsername) {
      throw new Error('Please enter a username.');
    }
    if (!password || password.length === 0) {
      throw new Error('Please enter a password.');
    }

    const db = await this.openDb();
    const existing = await new Promise<StoredUser | undefined>((resolve) => {
      const tx = db.transaction('users', 'readonly');
      const idx = tx.objectStore('users').index('usernameLower');
      const req = idx.get(cleanUsername.toLowerCase());
      req.onsuccess = () => resolve(req.result as StoredUser | undefined);
      req.onerror = () => resolve(undefined);
    });

    if (existing) {
      throw new Error(`Username "${cleanUsername}" is already taken. Choose any other name!`);
    }

    const salt = generateRandomHex(16);
    const passwordHash = await hashUserPassword(password, salt);
    const newUser: StoredUser = {
      id: `user-${generateRandomHex(10)}`,
      username: cleanUsername,
      usernameLower: cleanUsername.toLowerCase(),
      passwordSalt: salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('users', 'readwrite');
      tx.objectStore('users').add(newUser);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error('Could not create account.'));
    });

    const session: AuthSession = {
      token: generateRandomHex(24),
      user: {
        id: newUser.id,
        username: newUser.username,
        createdAt: newUser.createdAt,
      },
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async login(username: string, password: string): Promise<AuthSession> {
    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      throw new Error('Please enter both your username and password.');
    }

    const db = await this.openDb();
    const existing = await new Promise<StoredUser | undefined>((resolve) => {
      const tx = db.transaction('users', 'readonly');
      const idx = tx.objectStore('users').index('usernameLower');
      const req = idx.get(cleanUsername.toLowerCase());
      req.onsuccess = () => resolve(req.result as StoredUser | undefined);
      req.onerror = () => resolve(undefined);
    });

    if (!existing) {
      throw new Error('Invalid username or password.');
    }

    const computedHash = await hashUserPassword(password, existing.passwordSalt);
    if (computedHash !== existing.passwordHash) {
      throw new Error('Invalid username or password.');
    }

    const session: AuthSession = {
      token: generateRandomHex(24),
      user: {
        id: existing.id,
        username: existing.username,
        createdAt: existing.createdAt,
      },
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async logout(): Promise<void> {
    localStorage.removeItem(SESSION_KEY);
  }

  private hydrateTrack(rec: StoredTrack, currentUserId: string | null): Track {
    let urls = this.objectUrlCache.get(rec.id);
    if (!urls) {
      const audioUrl = URL.createObjectURL(rec.audioBlob);
      const coverUrl = rec.coverBlob ? URL.createObjectURL(rec.coverBlob) : undefined;
      urls = { audioUrl, coverUrl };
      this.objectUrlCache.set(rec.id, urls);
    }

    let voteLikes = rec.seedLikes ?? 0;
    let voteDislikes = rec.seedDislikes ?? 0;
    for (const v of Object.values(rec.votes || {})) {
      if (v === 'like') voteLikes++;
      else if (v === 'dislike') voteDislikes++;
    }

    const userVote: VoteValue =
      currentUserId && rec.votes && rec.votes[currentUserId]
        ? rec.votes[currentUserId]
        : null;

    return {
      id: rec.id,
      title: rec.title,
      artist: rec.artist,
      genre: rec.genre,
      description: rec.description,
      uploaderId: rec.uploaderId,
      uploaderUsername: rec.uploaderUsername,
      audioUrl: urls.audioUrl,
      coverUrl: urls.coverUrl,
      fileName: rec.fileName,
      mimeType: rec.mimeType,
      fileSize: rec.fileSize,
      duration: rec.duration,
      likes: voteLikes,
      dislikes: voteDislikes,
      userVote,
      createdAt: rec.createdAt,
    };
  }

  async listTracks(): Promise<Track[]> {
    await this.ensureSeeded();
    const session = await this.getCurrentSession();
    const currentUserId = session?.user.id ?? null;

    const db = await this.openDb();
    const records = await new Promise<StoredTrack[]>((resolve, reject) => {
      const tx = db.transaction('tracks', 'readonly');
      const req = tx.objectStore('tracks').getAll();
      req.onsuccess = () => resolve((req.result as StoredTrack[]) || []);
      req.onerror = () => reject(req.error);
    });

    return records
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((rec) => this.hydrateTrack(rec, currentUserId));
  }

  async uploadTrack(input: UploadTrackInput): Promise<Track> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to upload music.');
    }
    const cleanTitle = input.title.trim();
    if (!cleanTitle) {
      throw new Error('Please give your music track a title.');
    }

    const audioBlob = new Blob([await input.audioFile.arrayBuffer()], {
      type: input.audioFile.type || 'audio/mpeg',
    });
    const coverBlob = input.coverFile
      ? new Blob([await input.coverFile.arrayBuffer()], {
          type: input.coverFile.type || 'image/png',
        })
      : null;

    const rec: StoredTrack = {
      id: `track-${generateRandomHex(10)}`,
      title: cleanTitle,
      artist: input.artist.trim() || session.user.username,
      genre: input.genre.trim() || 'Cosmic',
      description: input.description.trim(),
      uploaderId: session.user.id,
      uploaderUsername: session.user.username,
      audioBlob,
      coverBlob,
      fileName: input.audioFile.name,
      mimeType: input.audioFile.type || 'audio/mpeg',
      fileSize: input.audioFile.size,
      duration: input.duration || 0,
      seedLikes: 0,
      seedDislikes: 0,
      votes: {},
      createdAt: new Date().toISOString(),
    };

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      tx.objectStore('tracks').put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error('Failed to store uploaded audio file.'));
    });

    return this.hydrateTrack(rec, session.user.id);
  }

  async updateTrack(
    trackId: string,
    input: UpdateTrackInput,
    options?: { devPasscode?: string }
  ): Promise<Track> {
    const session = await this.getCurrentSession();
    let isDevAuthorized = false;

    if (options?.devPasscode) {
      isDevAuthorized = await verifyDeveloperPasscode(options.devPasscode);
      if (!isDevAuthorized) {
        throw new Error('Invalid Developer Mode passcode.');
      }
    }

    const cleanTitle = input.title.trim();
    if (!cleanTitle) {
      throw new Error('Track title cannot be empty.');
    }

    const db = await this.openDb();
    const updatedRec = await new Promise<StoredTrack>((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      const store = tx.objectStore('tracks');
      const req = store.get(trackId);
      req.onsuccess = () => {
        const rec = req.result as StoredTrack | undefined;
        if (!rec) {
          reject(new Error('Track not found.'));
          return;
        }
        if (!isDevAuthorized) {
          if (!session || session.user.id !== rec.uploaderId) {
            reject(new Error('You can only edit music files that you uploaded.'));
            return;
          }
        }
        rec.title = cleanTitle;
        rec.artist = input.artist.trim() || rec.uploaderUsername;
        rec.genre = input.genre.trim() || 'Cosmic';
        if (typeof input.description === 'string') {
          rec.description = input.description.trim();
        }
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error || new Error('Update failed.'));
    });

    return this.hydrateTrack(updatedRec, session?.user.id ?? null);
  }

  async voteTrack(trackId: string, vote: VoteValue): Promise<Track> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to like or dislike tracks.');
    }

    const db = await this.openDb();
    const updated = await new Promise<StoredTrack>((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      const store = tx.objectStore('tracks');
      const getReq = store.get(trackId);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredTrack | undefined;
        if (!rec) {
          reject(new Error('Track not found.'));
          return;
        }
        rec.votes = rec.votes || {};
        if (vote === null) {
          delete rec.votes[session.user.id];
        } else {
          rec.votes[session.user.id] = vote;
        }
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      getReq.onerror = () => reject(getReq.error);
    });

    return this.hydrateTrack(updated, session.user.id);
  }

  async deleteTrack(trackId: string, options?: { devPasscode?: string }): Promise<void> {
    const session = await this.getCurrentSession();
    let isDevAuthorized = false;

    if (options?.devPasscode) {
      isDevAuthorized = await verifyDeveloperPasscode(options.devPasscode);
      if (!isDevAuthorized) {
        throw new Error('Invalid Developer Mode passcode.');
      }
    }

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['tracks', 'playlists'], 'readwrite');
      const trackStore = tx.objectStore('tracks');
      const playlistStore = tx.objectStore('playlists');

      const getReq = trackStore.get(trackId);
      getReq.onsuccess = () => {
        const rec = getReq.result as StoredTrack | undefined;
        if (!rec) {
          reject(new Error('Track not found.'));
          return;
        }

        if (!isDevAuthorized) {
          if (!session || session.user.id !== rec.uploaderId) {
            reject(new Error('You can only delete music files that you uploaded.'));
            return;
          }
        }

        trackStore.delete(trackId);

        const plReq = playlistStore.getAll();
        plReq.onsuccess = () => {
          const playlists = (plReq.result as Playlist[]) || [];
          for (const pl of playlists) {
            if (pl.trackIds.includes(trackId)) {
              playlistStore.put({
                ...pl,
                trackIds: pl.trackIds.filter((id) => id !== trackId),
                updatedAt: new Date().toISOString(),
              });
            }
          }
        };
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Delete failed.'));
    });

    const cached = this.objectUrlCache.get(trackId);
    if (cached) {
      URL.revokeObjectURL(cached.audioUrl);
      if (cached.coverUrl) URL.revokeObjectURL(cached.coverUrl);
      this.objectUrlCache.delete(trackId);
    }
  }

  async listPlaylists(): Promise<Playlist[]> {
    await this.ensureSeeded();
    const session = await this.getCurrentSession();
    const currentUserId = session?.user.id ?? null;

    const db = await this.openDb();
    const all = await new Promise<Playlist[]>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readonly');
      const req = tx.objectStore('playlists').getAll();
      req.onsuccess = () => resolve((req.result as Playlist[]) || []);
      req.onerror = () => reject(req.error);
    });

    return all
      .filter((p) => p.isPublic || p.ownerId === currentUserId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async createPlaylist(input: CreatePlaylistInput): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to create playlists.');
    }
    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new Error('Please enter a playlist name.');
    }

    const mergedInitialIds = Array.from(
      new Set([
        ...(input.initialTrackIds || []),
        ...(input.initialTrackId ? [input.initialTrackId] : []),
      ])
    );

    const now = new Date().toISOString();
    const playlist: Playlist = {
      id: `pl-${generateRandomHex(10)}`,
      name: cleanName,
      description: input.description.trim(),
      ownerId: session.user.id,
      ownerUsername: session.user.username,
      isPublic: input.isPublic,
      trackIds: mergedInitialIds,
      createdAt: now,
      updatedAt: now,
    };

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      tx.objectStore('playlists').put(playlist);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return playlist;
  }

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    return this.addTracksToPlaylist(playlistId, [trackId]);
  }

  async addTracksToPlaylist(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const db = await this.openDb();
    return new Promise<Playlist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as Playlist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (pl.ownerId !== session.user.id) {
          reject(new Error('You can only edit your own playlists.'));
          return;
        }
        const existingSet = new Set(pl.trackIds);
        const nextIds = [...pl.trackIds];
        for (const id of trackIds) {
          if (id && !existingSet.has(id)) {
            existingSet.add(id);
            nextIds.push(id);
          }
        }
        const updated: Playlist = {
          ...pl,
          trackIds: nextIds,
          updatedAt: new Date().toISOString(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const db = await this.openDb();
    return new Promise<Playlist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as Playlist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (pl.ownerId !== session.user.id) {
          reject(new Error('You can only edit your own playlists.'));
          return;
        }
        const updated: Playlist = {
          ...pl,
          trackIds: pl.trackIds.filter((id) => id !== trackId),
          updatedAt: new Date().toISOString(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const db = await this.openDb();
    return new Promise<Playlist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as Playlist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (pl.ownerId !== session.user.id) {
          reject(new Error('You can only edit your own playlists.'));
          return;
        }
        const updated: Playlist = {
          ...pl,
          trackIds,
          updatedAt: new Date().toISOString(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async deletePlaylist(playlistId: string, options?: { devPasscode?: string }): Promise<void> {
    const session = await this.getCurrentSession();
    let isDev = false;
    if (options?.devPasscode) {
      isDev = await verifyDeveloperPasscode(options.devPasscode);
      if (!isDev) throw new Error('Invalid Developer Mode passcode.');
    }

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as Playlist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (!isDev && (!session || session.user.id !== pl.ownerId)) {
          reject(new Error('You can only delete your own playlists.'));
          return;
        }
        store.delete(playlistId);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
