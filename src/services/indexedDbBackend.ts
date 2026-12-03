import {
  AuthSession,
  BackendStorageStats,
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
import { mergeAndSortPatchNotes } from '../data/patchNotesHistory';
import {
  generateRandomHex,
  hashUserPassword,
  verifyDeveloperPasscode,
} from '../config/security';
import { compressCoverImageFile } from '../utils/audioCompressor';
import { createCosmicWavBlob, STARTER_COSMIC_SPECS } from '../utils/cosmicAudio';
import {
  normalizeEditorUsernames,
  normalizePlaylistStructure,
} from '../utils/clientFavourites';
import { normalizeSubGenres } from '../utils/genreTaxonomy';

const DB_NAME = 'astral_radiance_music_db';
const DB_VERSION = 2;
const SESSION_KEY = 'astral_local_session_v1';
const LOCAL_PATCH_NOTES_KEY = 'astral_local_patch_notes_v1';
const LOCAL_GLOBAL_QUEUE_KEY = 'astral_local_global_queue_v1';
const LOCAL_GLOBAL_HUB_KEY = 'astral_local_global_hub_v1';

interface LocalStoredGlobalHub {
  chatMessages: GlobalStreamChatMessage[];
  recentReactions: GlobalStreamReaction[];
  activeListeners: GlobalStreamListenerPresence[];
  voteRoundKey: string;
  nextSongVotes: Record<string, string>;
  lockedRoundKey: string;
}

interface StoredUser extends User {
  usernameLower: string;
  passwordSalt: string;
  passwordHash: string;
  avatarBlob?: Blob | null;
  avatarDataUrl?: string | null;
}

interface StoredTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  subGenres?: string[];
  description: string;
  lyrics?: string;
  uploaderId: string;
  uploaderUsername: string;
  allowedEditors?: string[];
  allowAnyoneToEdit?: boolean;
  excludeFromGlobalStream?: boolean;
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

interface StoredPlaylist {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerUsername: string;
  isPublic: boolean;
  coverBlob?: Blob | null;
  allowedEditors?: string[];
  allowAnyoneToEdit?: boolean;
  semiPlaylists?: SemiPlaylist[];
  trackIds: string[];
  createdAt: string;
  updatedAt: string;
}

interface StoredPost {
  id: string;
  title: string;
  body: string;
  category: string;
  attachedTrackId?: string | null;
  authorId: string;
  authorUsername: string;
  seedLikes?: number;
  likedBy: string[];
  comments: CommunityComment[];
  createdAt: string;
}

interface StoredRequest {
  id: string;
  title: string;
  artist: string;
  genre: string;
  notes: string;
  requesterId: string;
  requesterUsername: string;
  seedUpvotes?: number;
  upvotedBy: string[];
  status: 'open' | 'added';
  fulfilledTrackId?: string | null;
  fulfilledByUsername?: string | null;
  createdAt: string;
}

export class IndexedDbBackend implements MusicBackend {
  public readonly mode = 'local' as const;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private objectUrlCache = new Map<string, { audioUrl: string; coverUrl?: string }>();
  private playlistCoverCache = new Map<string, string>();
  private userAvatarCache = new Map<string, string>();

  private resolveStoredUserAvatar(u: StoredUser): string | undefined {
    if (u.avatarBlob) {
      const existing = this.userAvatarCache.get(u.id);
      if (existing) return existing;
      const url = URL.createObjectURL(u.avatarBlob);
      this.userAvatarCache.set(u.id, url);
      return url;
    }
    const existing = this.userAvatarCache.get(u.id);
    if (existing) {
      URL.revokeObjectURL(existing);
      this.userAvatarCache.delete(u.id);
    }
    return u.avatarDataUrl || undefined;
  }

  private serializeStoredUser(u: StoredUser): User {
    const avatarUrl = this.resolveStoredUserAvatar(u);
    return {
      id: u.id,
      username: u.username,
      ...(avatarUrl ? { avatarUrl } : {}),
      bio: typeof u.bio === 'string' ? u.bio : '',
      ...(typeof u.pinnedTrackId === 'string' && u.pinnedTrackId
        ? { pinnedTrackId: u.pinnedTrackId }
        : {}),
      favouriteTrackIds: Array.isArray(u.favouriteTrackIds)
        ? u.favouriteTrackIds
        : [],
      isDeveloper: Boolean(u.isDeveloper),
      createdAt: u.createdAt,
    };
  }

  private async isDevSessionOrPasscode(
    devPasscode?: string | null
  ): Promise<boolean> {
    if (devPasscode && devPasscode.trim() !== '') {
      const valid = await verifyDeveloperPasscode(devPasscode);
      if (!valid) {
        throw new Error('Invalid Developer Mode passcode.');
      }
      return true;
    }
    const session = await this.getCurrentSession();
    return Boolean(session?.user.isDeveloper);
  }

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
        if (!db.objectStoreNames.contains('posts')) {
          db.createObjectStore('posts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('requests')) {
          db.createObjectStore('requests', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  private async ensureSeeded(): Promise<void> {
    const db = await this.openDb();
    const [alreadySeededTracks, alreadySeededCommunity] = await Promise.all([
      new Promise<boolean>((resolve) => {
        const tx = db.transaction('meta', 'readonly');
        const getReq = tx.objectStore('meta').get('seeded_v1');
        getReq.onsuccess = () => resolve(Boolean(getReq.result?.value));
        getReq.onerror = () => resolve(false);
      }),
      new Promise<boolean>((resolve) => {
        const tx = db.transaction('meta', 'readonly');
        const getReq = tx.objectStore('meta').get('seeded_community_v1');
        getReq.onsuccess = () => resolve(Boolean(getReq.result?.value));
        getReq.onerror = () => resolve(false);
      }),
    ]);

    if (!alreadySeededTracks) {
      const seedRecords: StoredTrack[] = STARTER_COSMIC_SPECS.map((spec) => {
        const wavBlob = createCosmicWavBlob(spec);
        return {
          id: spec.id,
          title: spec.title,
          artist: spec.artist,
          genre: spec.genre,
          subGenres: spec.subGenres || [],
          description: spec.description,
          uploaderId: spec.uploaderId,
          uploaderUsername: spec.uploaderUsername,
          allowedEditors: [],
          allowAnyoneToEdit: false,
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

      const starterPlaylist: StoredPlaylist = {
        id: 'seed-playlist-stargazing',
        name: 'Midnight Stargazing',
        description:
          'A whimsical constellation of ambient pads, sapphire synthwave, and dreamy violet nebula keys.',
        ownerId: 'seed-user-celeste',
        ownerUsername: 'celeste_moon',
        isPublic: true,
        coverBlob: null,
        allowedEditors: [],
        allowAnyoneToEdit: false,
        semiPlaylists: [
          {
            id: 'seed-semi-nebula-dawn',
            name: 'Act I · Nebula Dawn',
            trackIds: seedRecords.slice(0, 2).map((t) => t.id),
          },
          {
            id: 'seed-semi-deep-orbit',
            name: 'Act II · Deep Orbit Drift',
            trackIds: seedRecords.slice(2).map((t) => t.id),
          },
        ],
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

    if (!alreadySeededCommunity) {
      const starterPosts: StoredPost[] = [
        {
          id: 'seed-post-welcome',
          title: 'Welcome to the Astral Radiance Community Lounge!',
          body: 'Share your favorite cosmic tracks, collaborate on playlists, or drop production tips with fellow stargazers. Try tuning into the Live Synced Galaxy Stream to listen together!',
          category: 'Announcement',
          attachedTrackId: 'seed-track-andromeda',
          authorId: 'seed-user-celeste',
          authorUsername: 'celeste_moon',
          seedLikes: 9,
          likedBy: [],
          comments: [
            {
              id: 'seed-comment-1',
              authorId: 'seed-user-orion',
              authorUsername: 'orion_synth',
              body: 'Loving the purple & blue nebula vibes! Uploading a synthwave folder soon.',
              createdAt: '2026-11-30T11:20:00.000Z',
            },
          ],
          createdAt: '2026-11-30T10:30:00.000Z',
        },
      ];

      const starterRequests: StoredRequest[] = [
        {
          id: 'seed-req-aurora',
          title: 'Aurora Borealis (Chilled Piano Drift)',
          artist: 'Lyra Keys',
          genre: 'Celestial Ambient',
          notes: 'Would love a soft acoustic/ambient piano piece for late-night study playlists!',
          requesterId: 'seed-user-nova',
          requesterUsername: 'nova_dreamer',
          seedUpvotes: 6,
          upvotedBy: [],
          status: 'open',
          fulfilledTrackId: null,
          fulfilledByUsername: null,
          createdAt: '2026-11-30T12:00:00.000Z',
        },
        {
          id: 'seed-req-retro-pulsar',
          title: 'Pulsar Overdrive 1984',
          artist: 'Any Synthwave Artist',
          genre: 'Cosmic Synthwave',
          notes: 'Upbeat 120+ BPM arpeggiated synthwave banger needed for the high-energy stream!',
          requesterId: 'seed-user-orion',
          requesterUsername: 'orion_synth',
          seedUpvotes: 4,
          upvotedBy: [],
          status: 'open',
          fulfilledTrackId: null,
          fulfilledByUsername: null,
          createdAt: '2026-11-30T13:15:00.000Z',
        },
      ];

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['meta', 'posts', 'requests'], 'readwrite');
        tx.objectStore('meta').put({ key: 'seeded_community_v1', value: true });
        for (const p of starterPosts) tx.objectStore('posts').put(p);
        for (const r of starterRequests) tx.objectStore('requests').put(r);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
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
        user: this.serializeStoredUser(exists),
      };
    } catch {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  }

  async register(username: string, password: string): Promise<AuthSession> {
    const cleanUsername = username.trim();
    if (!cleanUsername) throw new Error('Please enter a username.');
    if (!password || password.length === 0) throw new Error('Please enter a password.');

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

    if (!existing) throw new Error('Invalid username or password.');

    const computedHash = await hashUserPassword(password, existing.passwordSalt);
    if (computedHash !== existing.passwordHash) {
      throw new Error('Invalid username or password.');
    }

    const session: AuthSession = {
      token: generateRandomHex(24),
      user: this.serializeStoredUser(existing),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  }

  async logout(): Promise<void> {
    localStorage.removeItem(SESSION_KEY);
  }

  async setAccountDeveloperMode(
    enable: boolean,
    devPasscode?: string
  ): Promise<User> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to an account before unlocking Developer Mode.');
    }
    if (enable) {
      const valid = await verifyDeveloperPasscode(devPasscode || '');
      if (!valid) {
        throw new Error('Invalid Developer Mode passcode.');
      }
    }

    const db = await this.openDb();
    const updatedUser = await new Promise<StoredUser>((resolve, reject) => {
      const tx = db.transaction('users', 'readwrite');
      const store = tx.objectStore('users');
      const req = store.get(session.user.id);
      req.onsuccess = () => {
        const rec = req.result as StoredUser | undefined;
        if (!rec) {
          reject(new Error('User account not found.'));
          return;
        }
        rec.isDeveloper = Boolean(enable);
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });

    const serialized = this.serializeStoredUser(updatedUser);
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: session.token, user: serialized })
    );
    return serialized;
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to change your password.');
    }
    if (!newPassword || newPassword.length === 0) {
      throw new Error('New password cannot be empty.');
    }

    const db = await this.openDb();
    const existing = await new Promise<StoredUser | undefined>((resolve, reject) => {
      const tx = db.transaction('users', 'readonly');
      const req = tx.objectStore('users').get(session.user.id);
      req.onsuccess = () => resolve(req.result as StoredUser | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!existing) {
      throw new Error('User account not found.');
    }

    const currentHash = await hashUserPassword(currentPassword, existing.passwordSalt);
    if (currentHash !== existing.passwordHash) {
      throw new Error('Current password is incorrect.');
    }

    const nextSalt = generateRandomHex(16);
    const nextHash = await hashUserPassword(newPassword, nextSalt);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('users', 'readwrite');
      tx.objectStore('users').put({
        ...existing,
        passwordSalt: nextSalt,
        passwordHash: nextHash,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async deleteOwnAccount(): Promise<void> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to delete your account.');
    }
    await this.purgeStoredUserById(session.user.id);
    localStorage.removeItem(SESSION_KEY);
  }

  async updateProfilePicture(input: UpdateProfilePictureInput): Promise<User> {
    const session = await this.getCurrentSession();
    if (!session) {
      throw new Error('Please sign in to change your profile picture.');
    }

    let nextAvatarBlob: Blob | null = null;
    let nextAvatarDataUrl: string | null = null;

    if (!input.removeAvatar) {
      if (input.avatarFile) {
        nextAvatarBlob = await compressCoverImageFile(input.avatarFile, 256);
      } else if (input.avatarDataUrl && input.avatarDataUrl.startsWith('data:image/')) {
        nextAvatarDataUrl = input.avatarDataUrl;
      } else {
        throw new Error('Please select an image or cosmic avatar preset.');
      }
    }

    const db = await this.openDb();
    const updatedStored = await new Promise<StoredUser>((resolve, reject) => {
      const tx = db.transaction('users', 'readwrite');
      const store = tx.objectStore('users');
      const req = store.get(session.user.id);
      req.onsuccess = () => {
        const existing = req.result as StoredUser | undefined;
        if (!existing) {
          reject(new Error('Account not found.'));
          return;
        }
        const prevUrl = this.userAvatarCache.get(existing.id);
        if (prevUrl) {
          URL.revokeObjectURL(prevUrl);
          this.userAvatarCache.delete(existing.id);
        }
        const next: StoredUser = {
          ...existing,
          avatarBlob: nextAvatarBlob,
          avatarDataUrl: nextAvatarDataUrl,
        };
        store.put(next);
        tx.oncomplete = () => resolve(next);
      };
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error);
    });

    const user = this.serializeStoredUser(updatedStored);
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: session.token, user })
    );
    return user;
  }

  async listUserAvatars(): Promise<Record<string, string>> {
    const db = await this.openDb();
    const rawUsers = await new Promise<StoredUser[]>((resolve, reject) => {
      const tx = db.transaction('users', 'readonly');
      const req = tx.objectStore('users').getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredUser[]);
      req.onerror = () => reject(req.error);
    });
    const out: Record<string, string> = {};
    for (const u of rawUsers) {
      const url = this.resolveStoredUserAvatar(u);
      if (url && u.usernameLower) {
        out[u.usernameLower] = url;
      }
    }
    return out;
  }

  async updateUserProfile(input: UpdateUserProfileInput): Promise<User> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to update your profile.');

    const db = await this.openDb();
    const updatedUser = await new Promise<StoredUser>((resolve, reject) => {
      const tx = db.transaction('users', 'readwrite');
      const store = tx.objectStore('users');
      const req = store.get(session.user.id);
      req.onsuccess = () => {
        const rec = req.result as StoredUser | undefined;
        if (!rec) {
          reject(new Error('Account not found.'));
          return;
        }
        if (typeof input.bio === 'string') {
          rec.bio = input.bio.trim().slice(0, 400);
        }
        if (input.clearPinnedTrack || input.pinnedTrackId === null) {
          rec.pinnedTrackId = undefined;
        } else if (typeof input.pinnedTrackId === 'string') {
          rec.pinnedTrackId = input.pinnedTrackId.trim() || undefined;
        }
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    const serialized = this.serializeStoredUser(updatedUser);
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: session.token, user: serialized })
    );
    return serialized;
  }

  async syncUserFavourites(favouriteTrackIds: string[]): Promise<string[]> {
    const session = await this.getCurrentSession();
    if (!session) return favouriteTrackIds;

    const cleanIds = Array.from(
      new Set((favouriteTrackIds || []).map((id) => String(id).trim()).filter(Boolean))
    ).slice(0, 1000);

    const db = await this.openDb();
    const updatedUser = await new Promise<StoredUser>((resolve, reject) => {
      const tx = db.transaction('users', 'readwrite');
      const store = tx.objectStore('users');
      const req = store.get(session.user.id);
      req.onsuccess = () => {
        const rec = req.result as StoredUser | undefined;
        if (!rec) {
          reject(new Error('Account not found.'));
          return;
        }
        rec.favouriteTrackIds = cleanIds;
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    const serialized = this.serializeStoredUser(updatedUser);
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: session.token, user: serialized })
    );
    return cleanIds;
  }

  async listPublicUserProfiles(): Promise<PublicUserProfile[]> {
    await this.ensureSeeded();
    const db = await this.openDb();
    const rawUsers = await new Promise<StoredUser[]>((resolve, reject) => {
      const tx = db.transaction('users', 'readonly');
      const req = tx.objectStore('users').getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredUser[]);
      req.onerror = () => reject(req.error);
    });
    return rawUsers
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .map((u) => {
        const avatarUrl = this.resolveStoredUserAvatar(u);
        return {
          id: u.id,
          username: u.username,
          ...(avatarUrl ? { avatarUrl } : {}),
          bio: typeof u.bio === 'string' ? u.bio : '',
          ...(typeof u.pinnedTrackId === 'string' && u.pinnedTrackId
            ? { pinnedTrackId: u.pinnedTrackId }
            : {}),
          createdAt: u.createdAt,
        };
      });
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
      subGenres: normalizeSubGenres(rec.subGenres),
      description: rec.description,
      lyrics: rec.lyrics || undefined,
      uploaderId: rec.uploaderId,
      uploaderUsername: rec.uploaderUsername,
      allowedEditors: rec.allowedEditors || [],
      allowAnyoneToEdit: Boolean(rec.allowAnyoneToEdit),
      excludeFromGlobalStream: Boolean(rec.excludeFromGlobalStream),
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

  private hydratePlaylist(rec: StoredPlaylist): Playlist {
    let coverUrl = this.playlistCoverCache.get(rec.id);
    if (!coverUrl && rec.coverBlob) {
      coverUrl = URL.createObjectURL(rec.coverBlob);
      this.playlistCoverCache.set(rec.id, coverUrl);
    }
    const normalized = normalizePlaylistStructure(rec.semiPlaylists, rec.trackIds);
    return {
      id: rec.id,
      name: rec.name,
      description: rec.description || '',
      ownerId: rec.ownerId,
      ownerUsername: rec.ownerUsername,
      isPublic: rec.isPublic !== false,
      coverUrl,
      allowedEditors: rec.allowedEditors || [],
      allowAnyoneToEdit: Boolean(rec.allowAnyoneToEdit),
      semiPlaylists: normalized.semiPlaylists,
      trackIds: normalized.trackIds,
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt,
    };
  }

  private refreshPlaylistCoverCache(id: string, nextBlob: Blob | null | undefined) {
    const prev = this.playlistCoverCache.get(id);
    if (prev) {
      URL.revokeObjectURL(prev);
      this.playlistCoverCache.delete(id);
    }
    if (nextBlob) {
      this.playlistCoverCache.set(id, URL.createObjectURL(nextBlob));
    }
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
    if (!session) throw new Error('Please sign in to upload music.');
    const cleanTitle = input.title.trim();
    if (!cleanTitle) throw new Error('Please give your music track a title.');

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
      subGenres: normalizeSubGenres(input.subGenres),
      description: input.description.trim(),
      lyrics: typeof input.lyrics === 'string' ? input.lyrics : '',
      uploaderId: session.user.id,
      uploaderUsername: session.user.username,
      allowedEditors: normalizeEditorUsernames(input.allowedEditors || []),
      allowAnyoneToEdit: Boolean(input.allowAnyoneToEdit),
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
    const isDevAuthorized = await this.isDevSessionOrPasscode(options?.devPasscode);

    const cleanTitle = input.title.trim();
    if (!cleanTitle) throw new Error('Track title cannot be empty.');

    const incomingAudioBlob = input.audioFile
      ? new Blob([await input.audioFile.arrayBuffer()], {
          type: input.audioFile.type || 'audio/mpeg',
        })
      : undefined;

    const incomingCoverBlob = input.coverFile
      ? new Blob([await input.coverFile.arrayBuffer()], {
          type: input.coverFile.type || 'image/png',
        })
      : undefined;

    const db = await this.openDb();
    let audioChanged = false;
    let coverChanged = false;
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
        const isOwner = Boolean(session && session.user.id === rec.uploaderId);
        const isGrantedEditor = Boolean(
          session &&
            (rec.allowAnyoneToEdit ||
              (rec.allowedEditors || []).some(
                (u) => u.toLowerCase() === session.user.username.toLowerCase()
              ))
        );

        if (!isDevAuthorized && !isOwner && !isGrantedEditor) {
          reject(new Error('You do not have permission to edit this music file.'));
          return;
        }

        if (
          typeof input.excludeFromGlobalStream === 'boolean' &&
          !isDevAuthorized
        ) {
          reject(
            new Error(
              'Developer Mode passcode required to change Global Stream visibility.'
            )
          );
          return;
        }

        if (
          incomingAudioBlob &&
          input.audioFile &&
          rec.fileSize > 0 &&
          input.audioFile.size >= rec.fileSize
        ) {
          reject(
            new Error('Compressed audio is not smaller than the current track file.')
          );
          return;
        }

        rec.title = cleanTitle;
        rec.artist = input.artist.trim() || rec.uploaderUsername;
        rec.genre = input.genre.trim() || 'Cosmic';
        if (Array.isArray(input.subGenres)) {
          rec.subGenres = normalizeSubGenres(input.subGenres);
        }
        if (typeof input.description === 'string') {
          rec.description = input.description.trim();
        }
        if (typeof input.lyrics === 'string') {
          rec.lyrics = input.lyrics;
        }
        if (incomingAudioBlob && input.audioFile) {
          rec.audioBlob = incomingAudioBlob;
          rec.fileName = input.audioFile.name;
          rec.mimeType = input.audioFile.type || 'audio/mpeg';
          rec.fileSize = input.audioFile.size;
          if (typeof input.duration === 'number' && input.duration > 0) {
            rec.duration = input.duration;
          }
          audioChanged = true;
        }
        if (incomingCoverBlob) {
          rec.coverBlob = incomingCoverBlob;
          coverChanged = true;
        } else if (input.removeCover) {
          rec.coverBlob = null;
          coverChanged = true;
        }
        if (isOwner || isDevAuthorized) {
          if (Array.isArray(input.allowedEditors)) {
            rec.allowedEditors = normalizeEditorUsernames(input.allowedEditors);
          }
          if (typeof input.allowAnyoneToEdit === 'boolean') {
            rec.allowAnyoneToEdit = input.allowAnyoneToEdit;
          }
        }
        if (
          isDevAuthorized &&
          typeof input.excludeFromGlobalStream === 'boolean'
        ) {
          rec.excludeFromGlobalStream = input.excludeFromGlobalStream;
        }
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
      tx.onerror = () => reject(tx.error || new Error('Update failed.'));
    });

    if (audioChanged || coverChanged) {
      const cached = this.objectUrlCache.get(trackId);
      if (cached) {
        if (audioChanged) URL.revokeObjectURL(cached.audioUrl);
        if (coverChanged && cached.coverUrl) URL.revokeObjectURL(cached.coverUrl);
        this.objectUrlCache.set(trackId, {
          audioUrl: audioChanged
            ? URL.createObjectURL(updatedRec.audioBlob)
            : cached.audioUrl,
          coverUrl: coverChanged
            ? updatedRec.coverBlob
              ? URL.createObjectURL(updatedRec.coverBlob)
              : undefined
            : cached.coverUrl,
        });
      }
    }

    return this.hydrateTrack(updatedRec, session?.user.id ?? null);
  }

  async voteTrack(trackId: string, vote: VoteValue): Promise<Track> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to like or dislike tracks.');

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
        if (vote === null) delete rec.votes[session.user.id];
        else rec.votes[session.user.id] = vote;
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      getReq.onerror = () => reject(getReq.error);
    });

    return this.hydrateTrack(updated, session.user.id);
  }

  async deleteTrack(trackId: string, options?: { devPasscode?: string }): Promise<void> {
    const session = await this.getCurrentSession();
    const isDevAuthorized = await this.isDevSessionOrPasscode(options?.devPasscode);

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
        if (!isDevAuthorized && (!session || session.user.id !== rec.uploaderId)) {
          reject(new Error('You can only delete music files that you uploaded.'));
          return;
        }

        trackStore.delete(trackId);

        const plReq = playlistStore.getAll();
        plReq.onsuccess = () => {
          const playlists = (plReq.result as StoredPlaylist[]) || [];
          for (const pl of playlists) {
            const hasInTracks = (pl.trackIds || []).includes(trackId);
            const hasInSemi = (pl.semiPlaylists || []).some((sp) =>
              sp.trackIds.includes(trackId)
            );
            if (hasInTracks || hasInSemi) {
              const cleanedSemis = (pl.semiPlaylists || []).map((sp) => ({
                ...sp,
                trackIds: sp.trackIds.filter((id) => id !== trackId),
              }));
              const cleanedTracks = (pl.trackIds || []).filter((id) => id !== trackId);
              const normalized = normalizePlaylistStructure(cleanedSemis, cleanedTracks);
              playlistStore.put({
                ...pl,
                semiPlaylists: normalized.semiPlaylists,
                trackIds: normalized.trackIds,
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

  private isUserPlaylistEditor(pl: StoredPlaylist, user: User | null): boolean {
    if (!user) return false;
    if (pl.ownerId === user.id) return true;
    if (pl.allowAnyoneToEdit) return true;
    return (pl.allowedEditors || []).some(
      (u) => u.toLowerCase() === user.username.toLowerCase()
    );
  }

  async listPlaylists(): Promise<Playlist[]> {
    await this.ensureSeeded();
    const session = await this.getCurrentSession();
    const user = session?.user ?? null;

    const db = await this.openDb();
    const all = await new Promise<StoredPlaylist[]>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readonly');
      const req = tx.objectStore('playlists').getAll();
      req.onsuccess = () => resolve((req.result as StoredPlaylist[]) || []);
      req.onerror = () => reject(req.error);
    });

    return all
      .filter((p) => p.isPublic !== false || this.isUserPlaylistEditor(p, user))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((p) => this.hydratePlaylist(p));
  }

  async createPlaylist(input: CreatePlaylistInput): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to create playlists.');
    const cleanName = input.name.trim();
    if (!cleanName) throw new Error('Please enter a playlist name.');

    const mergedInitialIds = Array.from(
      new Set([
        ...(input.initialTrackIds || []),
        ...(input.initialTrackId ? [input.initialTrackId] : []),
      ])
    );

    const coverBlob = input.coverFile
      ? new Blob([await input.coverFile.arrayBuffer()], {
          type: input.coverFile.type || 'image/png',
        })
      : null;

    const normalized = normalizePlaylistStructure(input.semiPlaylists, mergedInitialIds);
    const now = new Date().toISOString();
    const rec: StoredPlaylist = {
      id: `pl-${generateRandomHex(10)}`,
      name: cleanName,
      description: input.description.trim(),
      ownerId: session.user.id,
      ownerUsername: session.user.username,
      isPublic: input.isPublic,
      coverBlob,
      allowedEditors: normalizeEditorUsernames(input.allowedEditors || []),
      allowAnyoneToEdit: Boolean(input.allowAnyoneToEdit),
      semiPlaylists: normalized.semiPlaylists,
      trackIds: normalized.trackIds,
      createdAt: now,
      updatedAt: now,
    };

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      tx.objectStore('playlists').put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return this.hydratePlaylist(rec);
  }

  async updatePlaylist(
    playlistId: string,
    input: UpdatePlaylistInput,
    options?: { devPasscode?: string }
  ): Promise<Playlist> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);

    const incomingCoverBlob = input.coverFile
      ? new Blob([await input.coverFile.arrayBuffer()], {
          type: input.coverFile.type || 'image/png',
        })
      : undefined;

    const db = await this.openDb();
    let coverChanged = false;
    const updatedRec = await new Promise<StoredPlaylist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as StoredPlaylist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        const isOwner = Boolean(session && session.user.id === pl.ownerId);
        const canEdit = isDev || this.isUserPlaylistEditor(pl, session?.user ?? null);
        if (!canEdit) {
          reject(new Error('You do not have permission to edit this playlist.'));
          return;
        }

        if (typeof input.name === 'string') {
          const cleanName = input.name.trim();
          if (!cleanName) {
            reject(new Error('Playlist name cannot be empty.'));
            return;
          }
          pl.name = cleanName;
        }
        if (typeof input.description === 'string') {
          pl.description = input.description.trim();
        }
        if (incomingCoverBlob) {
          pl.coverBlob = incomingCoverBlob;
          coverChanged = true;
        } else if (input.removeCover) {
          pl.coverBlob = null;
          coverChanged = true;
        }

        if (isOwner || isDev) {
          if (typeof input.isPublic === 'boolean') {
            pl.isPublic = input.isPublic;
          }
          if (Array.isArray(input.allowedEditors)) {
            pl.allowedEditors = normalizeEditorUsernames(input.allowedEditors);
          }
          if (typeof input.allowAnyoneToEdit === 'boolean') {
            pl.allowAnyoneToEdit = input.allowAnyoneToEdit;
          }
        }

        if (input.semiPlaylists !== undefined || input.trackIds !== undefined) {
          const normalized = normalizePlaylistStructure(
            input.semiPlaylists !== undefined ? input.semiPlaylists : pl.semiPlaylists,
            input.trackIds !== undefined ? input.trackIds : pl.trackIds
          );
          pl.semiPlaylists = normalized.semiPlaylists;
          pl.trackIds = normalized.trackIds;
        }

        pl.updatedAt = new Date().toISOString();
        store.put(pl);
        tx.oncomplete = () => resolve(pl);
      };
      req.onerror = () => reject(req.error);
    });

    if (coverChanged) {
      this.refreshPlaylistCoverCache(playlistId, updatedRec.coverBlob);
    }

    return this.hydratePlaylist(updatedRec);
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
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const db = await this.openDb();
    const updatedRec = await new Promise<StoredPlaylist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as StoredPlaylist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (!this.isUserPlaylistEditor(pl, session.user)) {
          reject(new Error('You do not have permission to edit this playlist.'));
          return;
        }

        let nextSemis = (pl.semiPlaylists || []).map((sp) => ({
          ...sp,
          trackIds: [...sp.trackIds],
        }));
        let nextTracks = [...(pl.trackIds || [])];

        if (semiPlaylistId) {
          const targetSemi = nextSemis.find((sp) => sp.id === semiPlaylistId);
          if (targetSemi) {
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
          }
        } else {
          for (const id of trackIds) {
            if (id && !nextTracks.includes(id)) {
              nextTracks.push(id);
            }
          }
        }

        const normalized = normalizePlaylistStructure(nextSemis, nextTracks);
        const updated: StoredPlaylist = {
          ...pl,
          semiPlaylists: normalized.semiPlaylists,
          trackIds: normalized.trackIds,
          updatedAt: new Date().toISOString(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydratePlaylist(updatedRec);
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const db = await this.openDb();
    const updatedRec = await new Promise<StoredPlaylist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as StoredPlaylist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (!this.isUserPlaylistEditor(pl, session.user)) {
          reject(new Error('You do not have permission to edit this playlist.'));
          return;
        }
        const cleanedSemis = (pl.semiPlaylists || []).map((sp) => ({
          ...sp,
          trackIds: sp.trackIds.filter((id) => id !== trackId),
        }));
        const cleanedTracks = (pl.trackIds || []).filter((id) => id !== trackId);
        const normalized = normalizePlaylistStructure(cleanedSemis, cleanedTracks);

        const updated: StoredPlaylist = {
          ...pl,
          semiPlaylists: normalized.semiPlaylists,
          trackIds: normalized.trackIds,
          updatedAt: new Date().toISOString(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydratePlaylist(updatedRec);
  }

  async reorderPlaylistTracks(playlistId: string, trackIds: string[]): Promise<Playlist> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to edit playlists.');

    const db = await this.openDb();
    const updatedRec = await new Promise<StoredPlaylist>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as StoredPlaylist | undefined;
        if (!pl) {
          reject(new Error('Playlist not found.'));
          return;
        }
        if (!this.isUserPlaylistEditor(pl, session.user)) {
          reject(new Error('You do not have permission to edit this playlist.'));
          return;
        }
        const normalized = normalizePlaylistStructure(pl.semiPlaylists, trackIds);
        const updated: StoredPlaylist = {
          ...pl,
          semiPlaylists: normalized.semiPlaylists,
          trackIds: normalized.trackIds,
          updatedAt: new Date().toISOString(),
        };
        store.put(updated);
        tx.oncomplete = () => resolve(updated);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydratePlaylist(updatedRec);
  }

  async deletePlaylist(playlistId: string, options?: { devPasscode?: string }): Promise<void> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('playlists', 'readwrite');
      const store = tx.objectStore('playlists');
      const req = store.get(playlistId);
      req.onsuccess = () => {
        const pl = req.result as StoredPlaylist | undefined;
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

    this.refreshPlaylistCoverCache(playlistId, null);
  }

  // ================= COMMUNITY POSTS =================
  private hydratePost(rec: StoredPost, currentUserId: string | null): CommunityPost {
    const likedBy = rec.likedBy || [];
    return {
      id: rec.id,
      title: rec.title,
      body: rec.body,
      category: rec.category || 'General',
      attachedTrackId: rec.attachedTrackId || null,
      authorId: rec.authorId,
      authorUsername: rec.authorUsername,
      likes: (rec.seedLikes || 0) + likedBy.length,
      userLiked: Boolean(currentUserId && likedBy.includes(currentUserId)),
      comments: rec.comments || [],
      createdAt: rec.createdAt,
    };
  }

  async listCommunityPosts(): Promise<CommunityPost[]> {
    await this.ensureSeeded();
    const session = await this.getCurrentSession();
    const currentUserId = session?.user.id ?? null;

    const db = await this.openDb();
    const list = await new Promise<StoredPost[]>((resolve, reject) => {
      const tx = db.transaction('posts', 'readonly');
      const req = tx.objectStore('posts').getAll();
      req.onsuccess = () => resolve((req.result as StoredPost[]) || []);
      req.onerror = () => reject(req.error);
    });

    return list
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((p) => this.hydratePost(p, currentUserId));
  }

  async createCommunityPost(input: CreateCommunityPostInput): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to publish a community post.');
    const cleanBody = input.body.trim();
    if (!cleanBody) throw new Error('Post message cannot be empty.');

    const rec: StoredPost = {
      id: `post-${generateRandomHex(10)}`,
      title: input.title.trim() || 'Cosmic Thought',
      body: cleanBody,
      category: input.category.trim() || 'General',
      attachedTrackId: input.attachedTrackId || null,
      authorId: session.user.id,
      authorUsername: session.user.username,
      seedLikes: 0,
      likedBy: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('posts', 'readwrite');
      tx.objectStore('posts').put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return this.hydratePost(rec, session.user.id);
  }

  async toggleLikeCommunityPost(postId: string): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to like posts.');

    const db = await this.openDb();
    const updated = await new Promise<StoredPost>((resolve, reject) => {
      const tx = db.transaction('posts', 'readwrite');
      const store = tx.objectStore('posts');
      const req = store.get(postId);
      req.onsuccess = () => {
        const rec = req.result as StoredPost | undefined;
        if (!rec) {
          reject(new Error('Post not found.'));
          return;
        }
        const set = new Set(rec.likedBy || []);
        if (set.has(session.user.id)) set.delete(session.user.id);
        else set.add(session.user.id);
        rec.likedBy = Array.from(set);
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydratePost(updated, session.user.id);
  }

  async addCommunityComment(postId: string, body: string): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to comment.');
    const cleanBody = body.trim();
    if (!cleanBody) throw new Error('Comment cannot be empty.');

    const db = await this.openDb();
    const updated = await new Promise<StoredPost>((resolve, reject) => {
      const tx = db.transaction('posts', 'readwrite');
      const store = tx.objectStore('posts');
      const req = store.get(postId);
      req.onsuccess = () => {
        const rec = req.result as StoredPost | undefined;
        if (!rec) {
          reject(new Error('Post not found.'));
          return;
        }
        rec.comments = [
          ...(rec.comments || []),
          {
            id: `cmt-${generateRandomHex(8)}`,
            authorId: session.user.id,
            authorUsername: session.user.username,
            body: cleanBody,
            createdAt: new Date().toISOString(),
          },
        ];
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydratePost(updated, session.user.id);
  }

  async deleteCommunityPost(
    postId: string,
    options?: { devPasscode?: string }
  ): Promise<void> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('posts', 'readwrite');
      const store = tx.objectStore('posts');
      const req = store.get(postId);
      req.onsuccess = () => {
        const rec = req.result as StoredPost | undefined;
        if (!rec) {
          reject(new Error('Post not found.'));
          return;
        }
        if (!isDev && (!session || session.user.id !== rec.authorId)) {
          reject(new Error('You can only delete your own posts.'));
          return;
        }
        store.delete(postId);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async deleteCommunityComment(
    postId: string,
    commentId: string,
    options?: { devPasscode?: string }
  ): Promise<CommunityPost> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);

    const db = await this.openDb();
    const updated = await new Promise<StoredPost>((resolve, reject) => {
      const tx = db.transaction('posts', 'readwrite');
      const store = tx.objectStore('posts');
      const req = store.get(postId);
      req.onsuccess = () => {
        const rec = req.result as StoredPost | undefined;
        if (!rec) {
          reject(new Error('Post not found.'));
          return;
        }
        const target = (rec.comments || []).find((c) => c.id === commentId);
        if (!target) {
          reject(new Error('Comment not found.'));
          return;
        }
        if (!isDev && (!session || session.user.id !== target.authorId)) {
          reject(new Error('You can only delete your own comments.'));
          return;
        }
        rec.comments = rec.comments.filter((c) => c.id !== commentId);
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydratePost(updated, session?.user.id ?? null);
  }

  // ================= MUSIC NEEDED / REQUESTS =================
  private hydrateRequest(rec: StoredRequest, currentUserId: string | null): MusicRequest {
    const upvotedBy = rec.upvotedBy || [];
    return {
      id: rec.id,
      title: rec.title,
      artist: rec.artist,
      genre: rec.genre || 'Cosmic',
      notes: rec.notes,
      requesterId: rec.requesterId,
      requesterUsername: rec.requesterUsername,
      upvotes: (rec.seedUpvotes || 0) + upvotedBy.length,
      userUpvoted: Boolean(currentUserId && upvotedBy.includes(currentUserId)),
      status: rec.status || 'open',
      fulfilledTrackId: rec.fulfilledTrackId || null,
      fulfilledByUsername: rec.fulfilledByUsername || null,
      createdAt: rec.createdAt,
    };
  }

  async listMusicRequests(): Promise<MusicRequest[]> {
    await this.ensureSeeded();
    const session = await this.getCurrentSession();
    const currentUserId = session?.user.id ?? null;

    const db = await this.openDb();
    const list = await new Promise<StoredRequest[]>((resolve, reject) => {
      const tx = db.transaction('requests', 'readonly');
      const req = tx.objectStore('requests').getAll();
      req.onsuccess = () => resolve((req.result as StoredRequest[]) || []);
      req.onerror = () => reject(req.error);
    });

    return list
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => this.hydrateRequest(r, currentUserId));
  }

  async createMusicRequest(input: CreateMusicRequestInput): Promise<MusicRequest> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to submit a music request.');
    const cleanTitle = input.title.trim();
    if (!cleanTitle) throw new Error('Please enter the song or album title needed.');

    const rec: StoredRequest = {
      id: `req-${generateRandomHex(10)}`,
      title: cleanTitle,
      artist: input.artist.trim() || 'Unknown Artist',
      genre: input.genre.trim() || 'Cosmic',
      notes: input.notes.trim(),
      requesterId: session.user.id,
      requesterUsername: session.user.username,
      seedUpvotes: 0,
      upvotedBy: [session.user.id],
      status: 'open',
      fulfilledTrackId: null,
      fulfilledByUsername: null,
      createdAt: new Date().toISOString(),
    };

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('requests', 'readwrite');
      tx.objectStore('requests').put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return this.hydrateRequest(rec, session.user.id);
  }

  async toggleUpvoteMusicRequest(requestId: string): Promise<MusicRequest> {
    const session = await this.getCurrentSession();
    if (!session) throw new Error('Please sign in to upvote requests.');

    const db = await this.openDb();
    const updated = await new Promise<StoredRequest>((resolve, reject) => {
      const tx = db.transaction('requests', 'readwrite');
      const store = tx.objectStore('requests');
      const req = store.get(requestId);
      req.onsuccess = () => {
        const rec = req.result as StoredRequest | undefined;
        if (!rec) {
          reject(new Error('Request not found.'));
          return;
        }
        const set = new Set(rec.upvotedBy || []);
        if (set.has(session.user.id)) set.delete(session.user.id);
        else set.add(session.user.id);
        rec.upvotedBy = Array.from(set);
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydrateRequest(updated, session.user.id);
  }

  async fulfillMusicRequest(
    requestId: string,
    fulfilledTrackId?: string | null,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);
    if (!session && !isDev) {
      throw new Error('Please sign in to mark a music request as added.');
    }

    const db = await this.openDb();
    const updated = await new Promise<StoredRequest>((resolve, reject) => {
      const tx = db.transaction('requests', 'readwrite');
      const store = tx.objectStore('requests');
      const req = store.get(requestId);
      req.onsuccess = () => {
        const rec = req.result as StoredRequest | undefined;
        if (!rec) {
          reject(new Error('Request not found.'));
          return;
        }
        rec.status = 'added';
        rec.fulfilledTrackId = fulfilledTrackId || null;
        rec.fulfilledByUsername = session?.user.username || 'Developer';
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydrateRequest(updated, session?.user.id ?? null);
  }

  async reopenMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<MusicRequest> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);

    const db = await this.openDb();
    const updated = await new Promise<StoredRequest>((resolve, reject) => {
      const tx = db.transaction('requests', 'readwrite');
      const store = tx.objectStore('requests');
      const req = store.get(requestId);
      req.onsuccess = () => {
        const rec = req.result as StoredRequest | undefined;
        if (!rec) {
          reject(new Error('Request not found.'));
          return;
        }
        if (!isDev && (!session || session.user.id !== rec.requesterId)) {
          reject(new Error('Only the requester or Developer Mode can reopen this request.'));
          return;
        }
        rec.status = 'open';
        rec.fulfilledTrackId = null;
        rec.fulfilledByUsername = null;
        store.put(rec);
        tx.oncomplete = () => resolve(rec);
      };
      req.onerror = () => reject(req.error);
    });

    return this.hydrateRequest(updated, session?.user.id ?? null);
  }

  async deleteMusicRequest(
    requestId: string,
    options?: { devPasscode?: string }
  ): Promise<void> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);

    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('requests', 'readwrite');
      const store = tx.objectStore('requests');
      const req = store.get(requestId);
      req.onsuccess = () => {
        const rec = req.result as StoredRequest | undefined;
        if (!rec) {
          reject(new Error('Request not found.'));
          return;
        }
        if (!isDev && (!session || session.user.id !== rec.requesterId)) {
          reject(new Error('You can only delete your own music requests.'));
          return;
        }
        store.delete(requestId);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async listRegisteredUsers(devPasscode?: string): Promise<User[]> {
    const valid = await this.isDevSessionOrPasscode(devPasscode);
    if (!valid) {
      throw new Error('Developer Mode authorization required.');
    }

    const db = await this.openDb();
    const rawUsers = await new Promise<StoredUser[]>((resolve, reject) => {
      const tx = db.transaction('users', 'readonly');
      const req = tx.objectStore('users').getAll();
      req.onsuccess = () => resolve((req.result || []) as StoredUser[]);
      req.onerror = () => reject(req.error);
    });

    return rawUsers
      .map((u) => this.serializeStoredUser(u))
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }

  async deleteRegisteredUser(userId: string, devPasscode?: string): Promise<void> {
    const valid = await this.isDevSessionOrPasscode(devPasscode);
    if (!valid) {
      throw new Error('Developer Mode authorization required.');
    }
    await this.purgeStoredUserById(userId);
  }

  private async purgeStoredUserById(userId: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        ['users', 'tracks', 'playlists', 'posts', 'requests'],
        'readwrite'
      );
      const userStore = tx.objectStore('users');
      const trackStore = tx.objectStore('tracks');
      const playlistStore = tx.objectStore('playlists');
      const postStore = tx.objectStore('posts');
      const requestStore = tx.objectStore('requests');

      const userReq = userStore.get(userId);
      userReq.onsuccess = () => {
        const userRec = userReq.result as StoredUser | undefined;
        if (!userRec) {
          reject(new Error('User account not found.'));
          return;
        }
        const usernameLower = userRec.usernameLower;
        userStore.delete(userId);

        const removedTrackIds = new Set<string>();
        const tracksReq = trackStore.getAll();
        tracksReq.onsuccess = () => {
          const allTracks = (tracksReq.result || []) as StoredTrack[];
          for (const tr of allTracks) {
            if (tr.uploaderId === userId) {
              removedTrackIds.add(tr.id);
              trackStore.delete(tr.id);
              const cached = this.objectUrlCache.get(tr.id);
              if (cached) {
                URL.revokeObjectURL(cached.audioUrl);
                if (cached.coverUrl) URL.revokeObjectURL(cached.coverUrl);
                this.objectUrlCache.delete(tr.id);
              }
            } else {
              let changed = false;
              const nextVotes = { ...(tr.votes || {}) };
              if (userId in nextVotes) {
                delete nextVotes[userId];
                changed = true;
              }
              const nextEditors = (tr.allowedEditors || []).filter(
                (e) => e !== usernameLower
              );
              if (nextEditors.length !== (tr.allowedEditors || []).length) {
                changed = true;
              }
              if (changed) {
                trackStore.put({
                  ...tr,
                  votes: nextVotes,
                  allowedEditors: nextEditors,
                });
              }
            }
          }

          const plReq = playlistStore.getAll();
          plReq.onsuccess = () => {
            const allPlaylists = (plReq.result || []) as StoredPlaylist[];
            for (const pl of allPlaylists) {
              if (pl.ownerId === userId) {
                playlistStore.delete(pl.id);
                const cachedCover = this.playlistCoverCache.get(pl.id);
                if (cachedCover) {
                  URL.revokeObjectURL(cachedCover);
                  this.playlistCoverCache.delete(pl.id);
                }
              } else {
                const nextSemis = (pl.semiPlaylists || []).map((sp) => ({
                  ...sp,
                  trackIds: sp.trackIds.filter((id) => !removedTrackIds.has(id)),
                }));
                const nextIds = (pl.trackIds || []).filter(
                  (id) => !removedTrackIds.has(id)
                );
                const normalized = normalizePlaylistStructure(nextSemis, nextIds);
                const nextEditors = (pl.allowedEditors || []).filter(
                  (e) => e !== usernameLower
                );
                playlistStore.put({
                  ...pl,
                  semiPlaylists: normalized.semiPlaylists,
                  trackIds: normalized.trackIds,
                  allowedEditors: nextEditors,
                });
              }
            }
          };

          const postReq = postStore.getAll();
          postReq.onsuccess = () => {
            const allPosts = (postReq.result || []) as StoredPost[];
            for (const post of allPosts) {
              if (post.authorId === userId) {
                postStore.delete(post.id);
              } else {
                postStore.put({
                  ...post,
                  likedBy: (post.likedBy || []).filter((id) => id !== userId),
                  comments: (post.comments || []).filter(
                    (c) => c.authorId !== userId
                  ),
                  attachedTrackId:
                    post.attachedTrackId && removedTrackIds.has(post.attachedTrackId)
                      ? null
                      : post.attachedTrackId,
                });
              }
            }
          };

          const reqReq = requestStore.getAll();
          reqReq.onsuccess = () => {
            const allReqs = (reqReq.result || []) as StoredRequest[];
            for (const r of allReqs) {
              if (r.requesterId === userId) {
                requestStore.delete(r.id);
              } else {
                requestStore.put({
                  ...r,
                  upvotedBy: (r.upvotedBy || []).filter((id: string) => id !== userId),
                  fulfilledTrackId:
                    r.fulfilledTrackId && removedTrackIds.has(r.fulfilledTrackId)
                      ? null
                      : r.fulfilledTrackId,
                });
              }
            }
          };
        };
      };
      userReq.onerror = () => reject(userReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const activeRaw = localStorage.getItem(SESSION_KEY);
    if (activeRaw) {
      try {
        const parsed = JSON.parse(activeRaw) as { userId?: string; user?: { id?: string } };
        if (parsed.userId === userId || parsed.user?.id === userId) {
          localStorage.removeItem(SESSION_KEY);
        }
      } catch {
        // ignore
      }
    }
  }

  async getStorageStats(devPasscode?: string): Promise<BackendStorageStats> {
    const valid = await this.isDevSessionOrPasscode(devPasscode);
    if (!valid) {
      throw new Error('Developer Mode authorization required.');
    }

    const db = await this.openDb();
    const [rawTracks, rawPlaylists] = await Promise.all([
      new Promise<StoredTrack[]>((resolve, reject) => {
        const tx = db.transaction('tracks', 'readonly');
        const req = tx.objectStore('tracks').getAll();
        req.onsuccess = () => resolve((req.result || []) as StoredTrack[]);
        req.onerror = () => reject(req.error);
      }),
      new Promise<StoredPlaylist[]>((resolve, reject) => {
        const tx = db.transaction('playlists', 'readonly');
        const req = tx.objectStore('playlists').getAll();
        req.onsuccess = () => resolve((req.result || []) as StoredPlaylist[]);
        req.onerror = () => reject(req.error);
      }),
    ]);

    let audioBytes = 0;
    let coverBytes = 0;
    for (const tr of rawTracks) {
      audioBytes += tr.audioBlob?.size || tr.fileSize || 0;
      coverBytes += tr.coverBlob?.size || 0;
    }
    for (const pl of rawPlaylists) {
      coverBytes += pl.coverBlob?.size || 0;
    }

    let totalUsedBytes = audioBytes + coverBytes;
    let totalQuotaBytes = 1073741824; // 1 GB fallback if StorageManager unsupported
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (est.usage && est.usage > totalUsedBytes) {
          totalUsedBytes = est.usage;
        }
        if (est.quota && est.quota > 0) {
          totalQuotaBytes = est.quota;
        }
      } catch {
        // ignore
      }
    }

    const remainingBytes = Math.max(0, totalQuotaBytes - totalUsedBytes);
    const usedPercent =
      totalQuotaBytes > 0
        ? Math.round((totalUsedBytes / totalQuotaBytes) * 10000) / 100
        : 0;

    return {
      mode: 'local',
      totalUsedBytes,
      totalQuotaBytes,
      remainingBytes,
      usedPercent,
      audioBytes,
      coverBytes,
      databaseBytes: null,
      databaseQuotaBytes: null,
      trackCount: rawTracks.length,
      estimatedSongsRemaining: Math.floor(remainingBytes / (2.2 * 1024 * 1024)),
      quotaLabel: 'Browser Local IndexedDB Quota',
    };
  }

  private getStoredCustomPatchNotes(): PatchNoteEntry[] {
    try {
      const raw = localStorage.getItem(LOCAL_PATCH_NOTES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PatchNoteEntry[]) : [];
    } catch {
      return [];
    }
  }

  private saveCustomPatchNotes(notes: PatchNoteEntry[]): void {
    localStorage.setItem(LOCAL_PATCH_NOTES_KEY, JSON.stringify(notes));
  }

  async listPatchNotes(): Promise<PatchNoteEntry[]> {
    const custom = this.getStoredCustomPatchNotes();
    return mergeAndSortPatchNotes(custom);
  }

  async createPatchNote(
    input: CreatePatchNoteInput,
    devPasscode?: string
  ): Promise<PatchNoteEntry> {
    const isDev = await this.isDevSessionOrPasscode(devPasscode);
    if (!isDev) {
      throw new Error('Developer Mode authorization required to publish patch notes.');
    }
    const version = input.version.trim();
    const title = input.title.trim();
    if (!version || !title) {
      throw new Error('Version and title are required.');
    }
    const session = await this.getCurrentSession();
    const note: PatchNoteEntry = {
      id: `local-patch-${generateRandomHex(8)}`,
      version,
      title,
      summary: input.summary.trim(),
      highlights: (input.highlights || []).map((h) => h.trim()).filter(Boolean),
      changes: input.changes
        .map((c) => ({ category: c.category, text: c.text.trim() }))
        .filter((c) => c.text.length > 0),
      authorUsername:
        input.authorUsername?.trim() || session?.user.username || 'Developer',
      releasedAt: new Date().toISOString(),
    };
    const custom = this.getStoredCustomPatchNotes();
    custom.unshift(note);
    this.saveCustomPatchNotes(custom);
    return note;
  }

  async deletePatchNote(noteId: string, devPasscode?: string): Promise<void> {
    const isDev = await this.isDevSessionOrPasscode(devPasscode);
    if (!isDev) {
      throw new Error('Developer Mode authorization required to delete patch notes.');
    }
    const custom = this.getStoredCustomPatchNotes().filter(
      (n) => n.id !== noteId
    );
    this.saveCustomPatchNotes(custom);
  }

  async getGlobalStreamQueue(): Promise<GlobalStreamQueueState> {
    try {
      const raw = localStorage.getItem(LOCAL_GLOBAL_QUEUE_KEY);
      if (!raw) {
        return {
          queueTrackIds: [],
          startedAtMs: 0,
          updatedBy: 'System',
          updatedAt: new Date(0).toISOString(),
        };
      }
      const parsed = JSON.parse(raw) as Partial<GlobalStreamQueueState>;
      return {
        queueTrackIds: Array.isArray(parsed.queueTrackIds)
          ? parsed.queueTrackIds.map(String).filter(Boolean)
          : [],
        startedAtMs: Number(parsed.startedAtMs || 0),
        updatedBy: String(parsed.updatedBy || 'Developer'),
        updatedAt: String(parsed.updatedAt || new Date().toISOString()),
      };
    } catch {
      return {
        queueTrackIds: [],
        startedAtMs: 0,
        updatedBy: 'System',
        updatedAt: new Date(0).toISOString(),
      };
    }
  }

  async setGlobalStreamQueue(
    queueTrackIds: string[],
    startedAtMs: number,
    devPasscode?: string,
    updatedBy?: string
  ): Promise<GlobalStreamQueueState> {
    const isDev = await this.isDevSessionOrPasscode(devPasscode);
    if (!isDev) {
      throw new Error(
        'Developer Mode authorization required to control the Global Stream queue.'
      );
    }
    const session = await this.getCurrentSession();
    const cleanIds = queueTrackIds.map((id) => id.trim()).filter(Boolean).slice(0, 200);
    const nextState: GlobalStreamQueueState = {
      queueTrackIds: cleanIds,
      startedAtMs: cleanIds.length > 0 ? Math.max(0, Math.round(startedAtMs)) : 0,
      updatedBy: updatedBy?.trim() || session?.user.username || 'Developer',
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(LOCAL_GLOBAL_QUEUE_KEY, JSON.stringify(nextState));
    return nextState;
  }

  private readLocalGlobalHub(): LocalStoredGlobalHub {
    try {
      const raw = localStorage.getItem(LOCAL_GLOBAL_HUB_KEY);
      if (!raw) {
        return {
          chatMessages: [],
          recentReactions: [],
          activeListeners: [],
          voteRoundKey: '',
          nextSongVotes: {},
          lockedRoundKey: '',
        };
      }
      const parsed = JSON.parse(raw) as Partial<LocalStoredGlobalHub>;
      return {
        chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
        recentReactions: Array.isArray(parsed.recentReactions)
          ? parsed.recentReactions
          : [],
        activeListeners: Array.isArray(parsed.activeListeners)
          ? parsed.activeListeners
          : [],
        voteRoundKey: String(parsed.voteRoundKey || ''),
        nextSongVotes:
          parsed.nextSongVotes && typeof parsed.nextSongVotes === 'object'
            ? parsed.nextSongVotes
            : {},
        lockedRoundKey: String(parsed.lockedRoundKey || ''),
      };
    } catch {
      return {
        chatMessages: [],
        recentReactions: [],
        activeListeners: [],
        voteRoundKey: '',
        nextSongVotes: {},
        lockedRoundKey: '',
      };
    }
  }

  private saveLocalGlobalHub(hub: LocalStoredGlobalHub) {
    localStorage.setItem(LOCAL_GLOBAL_HUB_KEY, JSON.stringify(hub));
  }

  private async serializeLocalGlobalHub(): Promise<GlobalStreamHubState> {
    const queue = await this.getGlobalStreamQueue();
    const hub = this.readLocalGlobalHub();
    const nowMs = Date.now();
    const activeListeners = hub.activeListeners.filter(
      (l) => l && Number(l.lastSeenMs || 0) >= nowMs - 30000
    );
    const recentReactions = hub.recentReactions.filter(
      (r) => r && Number(r.createdAtMs || 0) >= nowMs - 25000
    );
    return {
      ...queue,
      chatMessages: hub.chatMessages,
      recentReactions,
      activeListeners,
      voteRoundKey: hub.voteRoundKey,
      nextSongVotes: { ...hub.nextSongVotes },
      lockedRoundKey: hub.lockedRoundKey,
    };
  }

  async getGlobalStreamHub(): Promise<GlobalStreamHubState> {
    return this.serializeLocalGlobalHub();
  }

  async heartbeatGlobalStreamListener(input: {
    clientId: string;
    username?: string | null;
    avatarUrl?: string | null;
    tunedIn: boolean;
    leaving?: boolean;
  }): Promise<GlobalStreamHubState> {
    const cleanClient = String(input.clientId || '').trim();
    if (!cleanClient) return this.serializeLocalGlobalHub();
    const hub = this.readLocalGlobalHub();
    const nowMs = Date.now();
    hub.activeListeners = hub.activeListeners.filter(
      (l) =>
        l &&
        Number(l.lastSeenMs || 0) >= nowMs - 30000 &&
        l.clientId !== cleanClient
    );
    if (!input.leaving) {
      hub.activeListeners.unshift({
        clientId: cleanClient,
        ...(input.username?.trim() ? { username: input.username.trim() } : {}),
        ...(input.avatarUrl?.trim() ? { avatarUrl: input.avatarUrl.trim() } : {}),
        tunedIn: Boolean(input.tunedIn),
        lastSeenMs: nowMs,
      });
      hub.activeListeners = hub.activeListeners.slice(0, 120);
    }
    this.saveLocalGlobalHub(hub);
    return this.serializeLocalGlobalHub();
  }

  async postGlobalStreamChat(input: {
    clientId: string;
    body: string;
    guestName?: string;
  }): Promise<GlobalStreamHubState> {
    const cleanBody = String(input.body || '').trim().slice(0, 280);
    if (!cleanBody) throw new Error('Chat message cannot be empty.');
    const session = await this.getCurrentSession();
    const cleanClient = String(input.clientId || 'anon').trim().slice(0, 32);
    const authorUsername =
      session?.user.username ||
      String(input.guestName || '').trim().slice(0, 24) ||
      'Stargazer';

    const hub = this.readLocalGlobalHub();
    const msg: GlobalStreamChatMessage = {
      id: `gmsg-${generateRandomHex(6)}`,
      authorId: session ? session.user.id : `guest:${cleanClient}`,
      authorUsername,
      ...(session?.user.avatarUrl ? { avatarUrl: session.user.avatarUrl } : {}),
      isGuest: !session,
      body: cleanBody,
      createdAt: new Date().toISOString(),
    };
    hub.chatMessages = [...hub.chatMessages, msg].slice(-80);
    this.saveLocalGlobalHub(hub);
    return this.serializeLocalGlobalHub();
  }

  async deleteGlobalStreamChatMessage(
    messageId: string | null,
    options?: { devPasscode?: string; clearAll?: boolean }
  ): Promise<GlobalStreamHubState> {
    const session = await this.getCurrentSession();
    const isDev = await this.isDevSessionOrPasscode(options?.devPasscode);
    const hub = this.readLocalGlobalHub();

    if (options?.clearAll) {
      if (!isDev) {
        throw new Error('Developer Mode required to clear Global Stream chat.');
      }
      hub.chatMessages = [];
      this.saveLocalGlobalHub(hub);
      return this.serializeLocalGlobalHub();
    }

    const cleanId = String(messageId || '').trim();
    hub.chatMessages = hub.chatMessages.filter((m) => {
      if (m.id !== cleanId) return true;
      if (isDev || (session?.user && m.authorId === session.user.id)) return false;
      return true;
    });
    this.saveLocalGlobalHub(hub);
    return this.serializeLocalGlobalHub();
  }

  async sendGlobalStreamReaction(input: {
    clientId: string;
    emoji: string;
    username?: string | null;
  }): Promise<GlobalStreamHubState> {
    const emoji = String(input.emoji || '✨').trim().slice(0, 8) || '✨';
    const nowMs = Date.now();
    const hub = this.readLocalGlobalHub();
    const username = input.username?.trim().slice(0, 24) || undefined;
    hub.recentReactions = [
      ...hub.recentReactions.filter(
        (r) => r && Number(r.createdAtMs || 0) >= nowMs - 25000
      ),
      {
        id: `rxn-${generateRandomHex(5)}`,
        emoji,
        ...(username ? { username } : {}),
        createdAtMs: nowMs,
      },
    ].slice(-40);
    this.saveLocalGlobalHub(hub);
    return this.serializeLocalGlobalHub();
  }

  async voteGlobalStreamNextSong(input: {
    clientId: string;
    roundKey: string;
    trackId: string;
  }): Promise<GlobalStreamHubState> {
    const cleanClient = String(input.clientId || '').trim().slice(0, 64);
    const cleanRound = String(input.roundKey || '').trim().slice(0, 140);
    const cleanTrack = String(input.trackId || '').trim();
    if (!cleanClient || !cleanRound) {
      return this.serializeLocalGlobalHub();
    }
    const hub = this.readLocalGlobalHub();
    if (hub.voteRoundKey !== cleanRound) {
      hub.voteRoundKey = cleanRound;
      hub.nextSongVotes = {};
    }
    if (!cleanTrack || hub.nextSongVotes[cleanClient] === cleanTrack) {
      delete hub.nextSongVotes[cleanClient];
    } else {
      hub.nextSongVotes[cleanClient] = cleanTrack;
    }
    this.saveLocalGlobalHub(hub);
    return this.serializeLocalGlobalHub();
  }

  async promoteGlobalStreamDemocracyWinner(input: {
    roundKey: string;
    currentTrackId: string;
    currentStartedAtMs: number;
    candidateIds: string[];
  }): Promise<GlobalStreamHubState> {
    const cleanRound = String(input.roundKey || '').trim();
    const cleanCurrentId = String(input.currentTrackId || '').trim();
    const candidates = Array.isArray(input.candidateIds)
      ? input.candidateIds.map((c) => String(c || '').trim()).filter(Boolean)
      : [];
    const hub = this.readLocalGlobalHub();

    if (
      !cleanRound ||
      hub.lockedRoundKey === cleanRound ||
      hub.voteRoundKey !== cleanRound
    ) {
      return this.serializeLocalGlobalHub();
    }

    let bestId = '';
    let bestCount = 0;
    for (const cid of candidates) {
      const cnt = Object.values(hub.nextSongVotes).filter((v) => v === cid).length;
      if (cnt > bestCount) {
        bestCount = cnt;
        bestId = cid;
      }
    }

    if (bestCount > 0 && bestId && cleanCurrentId) {
      const nextQueueState: GlobalStreamQueueState = {
        queueTrackIds: [cleanCurrentId, bestId],
        startedAtMs: Math.max(
          0,
          Math.round(Number(input.currentStartedAtMs) || Date.now())
        ),
        updatedBy: 'Community Vote',
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(
        LOCAL_GLOBAL_QUEUE_KEY,
        JSON.stringify(nextQueueState)
      );
      hub.lockedRoundKey = cleanRound;
      this.saveLocalGlobalHub(hub);
    }

    return this.serializeLocalGlobalHub();
  }

  private readLocalRoomsMap(): Record<
    string,
    ConstellationRoomState & { accessCode?: string | null; updatedAtMs: number }
  > {
    try {
      const raw = localStorage.getItem('astral_ephemeral_rooms_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<
        string,
        ConstellationRoomState & { accessCode?: string | null; updatedAtMs: number }
      >;
      const now = Date.now();
      let dirty = false;
      for (const [slug, r] of Object.entries(parsed)) {
        if (!r || now - (r.updatedAtMs || 0) > 2 * 60 * 60 * 1000) {
          delete parsed[slug];
          dirty = true;
        }
      }
      if (dirty) {
        localStorage.setItem('astral_ephemeral_rooms_v1', JSON.stringify(parsed));
      }
      return parsed;
    } catch {
      return {};
    }
  }

  private writeLocalRoomsMap(
    map: Record<
      string,
      ConstellationRoomState & { accessCode?: string | null; updatedAtMs: number }
    >
  ): void {
    try {
      localStorage.setItem('astral_ephemeral_rooms_v1', JSON.stringify(map));
    } catch {
      // ignore storage quota
    }
  }

  async listPublicConstellationRooms(): Promise<ConstellationRoomSummary[]> {
    const map = this.readLocalRoomsMap();
    return Object.values(map)
      .filter((r) => !r.isPrivate)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .map(({ chatMessages: _c, recentReactions: _r, accessCode: _a, updatedAtMs: _u, ...rest }) => rest);
  }

  async saveConstellationRoom(
    input: SaveConstellationRoomInput
  ): Promise<ConstellationRoomState> {
    const session = await this.getCurrentSession();
    const map = this.readLocalRoomsMap();
    const slug =
      String(input.slug || input.name || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/(^-+|-+$)/g, '')
        .slice(0, 48) || `room-${generateRandomHex(3)}`;
    const now = Date.now();
    const hostUsername =
      session?.user.username || input.guestName?.trim() || 'Stargazer';
    const existing = map[slug];
    const accessCode = input.accessCode?.trim() || null;

    const room: ConstellationRoomState & {
      accessCode?: string | null;
      updatedAtMs: number;
    } = {
      slug,
      name: input.name.trim().slice(0, 60) || 'Constellation Room',
      vibeTag: input.vibeTag?.trim() || 'Cosmic Chill',
      isPrivate: Boolean(input.isPrivate),
      hasAccessCode: Boolean(accessCode),
      accessCode,
      allowGuestDj: input.allowGuestDj !== false,
      hostClientId: existing?.hostClientId || input.clientId,
      hostUsername: existing?.hostUsername || hostUsername,
      queueTrackIds: input.queueTrackIds || existing?.queueTrackIds || [],
      startedAtMs: input.startedAtMs || existing?.startedAtMs || now,
      isPaused: existing?.isPaused || false,
      pausedOffsetSec: existing?.pausedOffsetSec || 0,
      listenerCount: 1,
      activeListeners: [
        {
          clientId: input.clientId,
          username: hostUsername,
          avatarUrl: session?.user.avatarUrl,
          tunedIn: true,
          lastSeenMs: now,
        },
      ],
      chatMessages: existing?.chatMessages || [],
      recentReactions: existing?.recentReactions || [],
      updatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
      updatedAtMs: now,
    };
    map[slug] = room;
    this.writeLocalRoomsMap(map);
    const { accessCode: _ac, updatedAtMs: _um, ...clean } = room;
    return clean;
  }

  async heartbeatConstellationRoom(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    tunedIn?: boolean;
    leaving?: boolean;
  }): Promise<ConstellationRoomState> {
    const session = await this.getCurrentSession();
    const map = this.readLocalRoomsMap();
    const room = map[input.slug.trim().toLowerCase()];
    if (!room) throw new Error('Constellation Room not found or has dissolved');
    if (
      room.accessCode &&
      room.hostClientId !== input.clientId &&
      (input.accessCode || '').trim() !== room.accessCode
    ) {
      throw new Error('PASSCODE_REQUIRED:This Constellation Room requires an invite code');
    }
    const now = Date.now();
    const others = (room.activeListeners || []).filter(
      (l) => l.clientId !== input.clientId && now - l.lastSeenMs <= 25000
    );
    if (!input.leaving) {
      others.unshift({
        clientId: input.clientId,
        username: session?.user.username || input.guestName?.trim() || undefined,
        avatarUrl: session?.user.avatarUrl,
        tunedIn: input.tunedIn !== false,
        lastSeenMs: now,
      });
      room.updatedAtMs = now;
      room.updatedAt = new Date(now).toISOString();
      room.expiresAt = new Date(now + 2 * 60 * 60 * 1000).toISOString();
    }
    room.activeListeners = others;
    room.listenerCount = others.length;
    room.recentReactions = (room.recentReactions || []).filter(
      (r) => now - r.createdAtMs <= 15000
    );
    this.writeLocalRoomsMap(map);
    const { accessCode: _ac, updatedAtMs: _um, ...clean } = room;
    return clean;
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
    const map = this.readLocalRoomsMap();
    const room = map[input.slug.trim().toLowerCase()];
    if (!room) throw new Error('Constellation Room not found');
    const isDev = await this.isDevSessionOrPasscode(input.devPasscode);
    const isHost = room.hostClientId === input.clientId;
    if (!isHost && !isDev && !room.allowGuestDj) {
      throw new Error('Only the Room Host can control playback right now');
    }
    if (input.queueTrackIds !== undefined) room.queueTrackIds = input.queueTrackIds;
    if (input.startedAtMs !== undefined) room.startedAtMs = input.startedAtMs;
    if (input.isPaused !== undefined) room.isPaused = input.isPaused;
    if (input.pausedOffsetSec !== undefined) {
      room.pausedOffsetSec = input.pausedOffsetSec;
    }
    if ((isHost || isDev) && input.allowGuestDj !== undefined) {
      room.allowGuestDj = input.allowGuestDj;
    }
    const now = Date.now();
    room.updatedAtMs = now;
    room.updatedAt = new Date(now).toISOString();
    room.expiresAt = new Date(now + 2 * 60 * 60 * 1000).toISOString();
    this.writeLocalRoomsMap(map);
    const { accessCode: _ac, updatedAtMs: _um, ...clean } = room;
    return clean;
  }

  async postConstellationRoomChat(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    guestName?: string | null;
    body: string;
  }): Promise<ConstellationRoomState> {
    const session = await this.getCurrentSession();
    const map = this.readLocalRoomsMap();
    const room = map[input.slug.trim().toLowerCase()];
    if (!room) throw new Error('Constellation Room not found');
    const cleanBody = input.body.trim().slice(0, 240);
    if (!cleanBody) throw new Error('Message cannot be empty');
    room.chatMessages = [
      ...(room.chatMessages || []).slice(-29),
      {
        id: generateRandomHex(8),
        authorId: session?.user.id || `guest:${input.clientId}`,
        authorUsername:
          session?.user.username || input.guestName?.trim() || 'Stargazer',
        avatarUrl: session?.user.avatarUrl,
        isGuest: !session,
        body: cleanBody,
        createdAt: new Date().toISOString(),
      },
    ];
    room.updatedAtMs = Date.now();
    this.writeLocalRoomsMap(map);
    const { accessCode: _ac, updatedAtMs: _um, ...clean } = room;
    return clean;
  }

  async sendConstellationRoomReaction(input: {
    slug: string;
    clientId: string;
    accessCode?: string | null;
    emoji: string;
    username?: string | null;
  }): Promise<ConstellationRoomState> {
    const map = this.readLocalRoomsMap();
    const room = map[input.slug.trim().toLowerCase()];
    if (!room) throw new Error('Constellation Room not found');
    const now = Date.now();
    room.recentReactions = [
      ...(room.recentReactions || [])
        .filter((r) => now - r.createdAtMs <= 15000)
        .slice(-29),
      {
        id: generateRandomHex(6),
        emoji: input.emoji,
        username: input.username?.trim() || undefined,
        createdAtMs: now,
      },
    ];
    room.updatedAtMs = now;
    this.writeLocalRoomsMap(map);
    const { accessCode: _ac, updatedAtMs: _um, ...clean } = room;
    return clean;
  }

  async dissolveConstellationRoom(input: {
    slug: string;
    clientId: string;
    devPasscode?: string;
  }): Promise<void> {
    const map = this.readLocalRoomsMap();
    const slug = input.slug.trim().toLowerCase();
    const room = map[slug];
    if (!room) return;
    const isDev = await this.isDevSessionOrPasscode(input.devPasscode);
    if (room.hostClientId !== input.clientId && !isDev) {
      throw new Error('Only the Room Host can dissolve this room');
    }
    delete map[slug];
    this.writeLocalRoomsMap(map);
  }
}
