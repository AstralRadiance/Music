import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = process.env.ASTRAL_DATA_DIR
  ? path.resolve(process.env.ASTRAL_DATA_DIR)
  : path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const DEV_PASSCODE_SALT =
  process.env.ASTRAL_DEV_SALT || '04803f7afd880d2c9b708b9bd831e00a';
const DEV_PASSCODE_HASH =
  process.env.ASTRAL_DEV_HASH ||
  'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function normalizeEditors(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const cleaned = String(item || '')
      .trim()
      .replace(/^@+/, '');
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(cleaned);
    }
  }
  return out;
}

function parseMaybeJson(val) {
  if (val === undefined) return undefined;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return undefined;
    }
  }
  return val;
}

function parseMaybeBool(val) {
  if (typeof val === 'boolean') return val;
  if (val === 'true') return true;
  if (val === 'false') return false;
  return undefined;
}

function normalizeSubGenresServer(raw, maxTags = 8) {
  let candidates = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string') candidates.push(...item.split(','));
    }
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const maybeArr = parseMaybeJson(trimmed);
    if (Array.isArray(maybeArr)) return normalizeSubGenresServer(maybeArr, maxTags);
    candidates = trimmed.split(',');
  } else {
    return [];
  }

  const seen = new Set();
  const out = [];
  for (const c of candidates) {
    const cleaned = String(c)
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 32);
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(cleaned);
    if (out.length >= maxTags) break;
  }
  return out;
}

function normalizePlaylistStructureServer(rawSemiPlaylists, rawTrackIds) {
  const seenInSemi = new Set();
  const semiPlaylists = [];
  if (Array.isArray(rawSemiPlaylists)) {
    for (const sp of rawSemiPlaylists) {
      if (!sp || typeof sp !== 'object') continue;
      const cleanName = String(sp.name || '').trim() || 'Semi-Playlist';
      const cleanId =
        String(sp.id || '').trim() || `semi-${crypto.randomBytes(6).toString('hex')}`;
      const spTracks = [];
      for (const tid of Array.isArray(sp.trackIds) ? sp.trackIds : []) {
        const cleanTid = String(tid || '').trim();
        if (cleanTid && !seenInSemi.has(cleanTid)) {
          seenInSemi.add(cleanTid);
          spTracks.push(cleanTid);
        }
      }
      semiPlaylists.push({ id: cleanId, name: cleanName, trackIds: spTracks });
    }
  }

  const ungroupedTrackIds = [];
  const seenUngrouped = new Set();
  for (const tid of Array.isArray(rawTrackIds) ? rawTrackIds : []) {
    const cleanTid = String(tid || '').trim();
    if (cleanTid && !seenInSemi.has(cleanTid) && !seenUngrouped.has(cleanTid)) {
      seenUngrouped.add(cleanTid);
      ungroupedTrackIds.push(cleanTid);
    }
  }

  const trackIds = [...semiPlaylists.flatMap((sp) => sp.trackIds), ...ungroupedTrackIds];
  return { semiPlaylists, trackIds, ungroupedTrackIds };
}

export function verifyDevPasscodeServer(
  passcode,
  expectedHash = DEV_PASSCODE_HASH,
  salt = DEV_PASSCODE_SALT
) {
  if (!passcode || typeof passcode !== 'string' || !passcode.trim()) return false;
  const computed = Buffer.from(sha256Hex(`${salt}:${passcode.trim()}`), 'utf8');
  const expected = Buffer.from(expectedHash, 'utf8');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function generateCosmicWavBuffer({ durationSec, chords, arpNotes, tempo }) {
  const sampleRate = 22050;
  const numChannels = 2;
  const totalSamples = sampleRate * durationSec;
  const dataSize = totalSamples * numChannels * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * 2, 28);
  buf.writeUInt16LE(numChannels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  const chordDuration = durationSec / chords.length;
  const stepSec = 60 / tempo / 2;
  const twoPi = Math.PI * 2;

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(chords.length - 1, Math.floor(t / chordDuration));
    const chord = chords[chordIdx];
    const localChordT = t - chordIdx * chordDuration;
    const chordEnv =
      Math.min(1, localChordT / 0.35) * Math.min(1, (chordDuration - localChordT) / 0.35);
    const masterEnv = Math.min(1, t / 0.6) * Math.min(1, (durationSec - t) / 1.2);

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const freq = chord[n];
      padL += Math.sin(twoPi * freq * (1 - 0.0022) * t) * 0.12;
      padR += Math.sin(twoPi * freq * (1 + 0.0022) * t + 0.3) * 0.12;
    }
    const bass = Math.sin(twoPi * chord[0] * 0.5 * t) * 0.16;

    const arpStep = Math.floor(t / stepSec);
    const arpLocalT = t - arpStep * stepSec;
    const arpFreq = arpNotes[arpStep % arpNotes.length];
    const arpEnv = Math.exp(-arpLocalT * 7.5);
    const pan = 0.5 + 0.35 * Math.sin(arpStep * 1.3);
    const chime =
      (Math.sin(twoPi * arpFreq * t) + 0.35 * Math.sin(twoPi * arpFreq * 2 * t)) *
      arpEnv *
      0.16;

    const left = Math.max(
      -0.98,
      Math.min(0.98, (padL * chordEnv + bass * chordEnv + chime * pan) * masterEnv)
    );
    const right = Math.max(
      -0.98,
      Math.min(0.98, (padR * chordEnv + bass * chordEnv + chime * (1 - pan)) * masterEnv)
    );

    buf.writeInt16LE((left * 32767) | 0, offset);
    buf.writeInt16LE((right * 32767) | 0, offset + 2);
    offset += 4;
  }
  return buf;
}

const DEFAULT_STARTER_POSTS = [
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

const DEFAULT_STARTER_REQUESTS = [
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

function loadOrCreateDb() {
  if (fs.existsSync(DB_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      if (!Array.isArray(parsed.posts)) parsed.posts = [...DEFAULT_STARTER_POSTS];
      if (!Array.isArray(parsed.requests)) parsed.requests = [...DEFAULT_STARTER_REQUESTS];
      if (!Array.isArray(parsed.patchNotes)) parsed.patchNotes = [];
      if (!parsed.globalStreamQueue || typeof parsed.globalStreamQueue !== 'object') {
        parsed.globalStreamQueue = {
          queueTrackIds: [],
          startedAtMs: 0,
          updatedBy: 'System',
          updatedAt: new Date().toISOString(),
        };
      }
      return parsed;
    } catch {
      // recreate if corrupted
    }
  }

  const seeds = [
    {
      id: 'seed-track-andromeda',
      title: 'Starlight Lullaby in Andromeda',
      artist: 'Celeste Moon',
      genre: 'Celestial Ambient',
      subGenres: ['Space Ambient', 'Ethereal Pads', 'Stargazing'],
      description:
        'Dreamy violet nebula pads woven with crystalline starlight chimes drifting across the Andromeda spiral.',
      uploaderId: 'seed-user-celeste',
      uploaderUsername: 'celeste_moon',
      seedLikes: 18,
      seedDislikes: 1,
      durationSec: 16,
      chords: [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 392.0],
      ],
      arpNotes: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25],
      tempo: 92,
      createdAt: '2026-11-28T19:30:00.000Z',
    },
    {
      id: 'seed-track-neptune',
      title: 'Midnight Orbit Over Neptune',
      artist: 'Orion Synth',
      genre: 'Cosmic Synthwave',
      subGenres: ['Spacewave', 'Outrun', 'Arpeggio'],
      description:
        'Deep sapphire synth basslines and shimmering orbital arpeggios inspired by ice rings glittering at midnight.',
      uploaderId: 'seed-user-orion',
      uploaderUsername: 'orion_synth',
      seedLikes: 24,
      seedDislikes: 2,
      durationSec: 16,
      chords: [
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [261.63, 329.63, 392.0],
        [196.0, 246.94, 293.66],
      ],
      arpNotes: [440.0, 523.25, 659.25, 880.0, 659.25, 523.25, 587.33, 659.25],
      tempo: 112,
      createdAt: '2026-11-29T14:15:00.000Z',
    },
    {
      id: 'seed-track-violet-nebula',
      title: 'Whispers of the Violet Nebula',
      artist: 'Nova Dreamer',
      genre: 'Lo-Fi Nebula',
      subGenres: ['Chillhop', 'Study Beats', 'Electric Keys'],
      description:
        'Warm floating electric keys and gentle cosmic dust harmonics for late-night stargazing sessions.',
      uploaderId: 'seed-user-nova',
      uploaderUsername: 'nova_dreamer',
      seedLikes: 15,
      seedDislikes: 0,
      durationSec: 16,
      chords: [
        [293.66, 349.23, 440.0, 523.25],
        [196.0, 246.94, 329.63, 392.0],
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 415.3],
      ],
      arpNotes: [587.33, 698.46, 880.0, 1046.5, 880.0, 698.46],
      tempo: 84,
      createdAt: '2026-11-30T09:45:00.000Z',
    },
  ];

  const tracks = seeds.map((s) => {
    const wavFilename = `${s.id}.wav`;
    const wavPath = path.join(UPLOADS_DIR, wavFilename);
    const wavBuf = generateCosmicWavBuffer(s);
    fs.writeFileSync(wavPath, wavBuf);
    return {
      id: s.id,
      title: s.title,
      artist: s.artist,
      genre: s.genre,
      subGenres: s.subGenres || [],
      description: s.description,
      uploaderId: s.uploaderId,
      uploaderUsername: s.uploaderUsername,
      allowedEditors: [],
      allowAnyoneToEdit: false,
      storedAudioFile: wavFilename,
      storedCoverFile: null,
      fileName: wavFilename,
      mimeType: 'audio/wav',
      fileSize: wavBuf.length,
      duration: s.durationSec,
      seedLikes: s.seedLikes,
      seedDislikes: s.seedDislikes,
      votes: {},
      createdAt: s.createdAt,
    };
  });

  const initialDb = {
    users: [],
    sessions: {},
    tracks,
    playlists: [
      {
        id: 'seed-playlist-stargazing',
        name: 'Midnight Stargazing',
        description:
          'A whimsical constellation of ambient pads, sapphire synthwave, and dreamy violet nebula keys.',
        ownerId: 'seed-user-celeste',
        ownerUsername: 'celeste_moon',
        isPublic: true,
        storedCoverFile: null,
        allowedEditors: [],
        allowAnyoneToEdit: false,
        semiPlaylists: [
          {
            id: 'seed-semi-nebula-dawn',
            name: 'Act I · Nebula Dawn',
            trackIds: tracks.slice(0, 2).map((t) => t.id),
          },
          {
            id: 'seed-semi-deep-orbit',
            name: 'Act II · Deep Orbit Drift',
            trackIds: tracks.slice(2).map((t) => t.id),
          },
        ],
        trackIds: tracks.map((t) => t.id),
        createdAt: '2026-11-30T10:00:00.000Z',
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
    ],
    posts: [...DEFAULT_STARTER_POSTS],
    requests: [...DEFAULT_STARTER_REQUESTS],
    patchNotes: [],
    globalStreamQueue: {
      queueTrackIds: [],
      startedAtMs: 0,
      updatedBy: 'System',
      updatedAt: new Date().toISOString(),
    },
  };

  fs.writeFileSync(DB_PATH, JSON.stringify(initialDb, null, 2));
  return initialDb;
}

export function createMusicApiApp() {
  const db = loadOrCreateDb();
  const saveDb = () => {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  };

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR, { acceptRanges: true }));

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').replace(/[^.a-z0-9]/gi, '') || '.bin';
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 100 * 1024 * 1024 },
  });

  function getSessionUser(req) {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return null;
    const token = auth.slice(7).trim();
    const userId = db.sessions[token];
    if (!userId) return null;
    return db.users.find((u) => u.id === userId) || null;
  }

  function checkDevHeader(req, res) {
    const devHeader = req.headers['x-dev-passcode'];
    if (devHeader && String(devHeader).trim() !== '') {
      const valid = verifyDevPasscodeServer(String(devHeader));
      if (!valid) {
        res.status(403).json({ error: 'Invalid Developer Mode passcode.' });
        return { hasHeader: true, valid: false, handled: true };
      }
      return { hasHeader: true, valid: true };
    }
    const sessionUser = getSessionUser(req);
    if (sessionUser && sessionUser.isDeveloper === true) {
      return { hasHeader: false, valid: true };
    }
    return { hasHeader: false, valid: false };
  }

  function isUserPlaylistEditor(pl, user) {
    if (!user) return false;
    if (pl.ownerId === user.id) return true;
    if (pl.allowAnyoneToEdit) return true;
    return (pl.allowedEditors || []).some(
      (u) => u.toLowerCase() === user.username.toLowerCase()
    );
  }

  function serializeTrack(rec, currentUserId) {
    let likes = rec.seedLikes || 0;
    let dislikes = rec.seedDislikes || 0;
    for (const val of Object.values(rec.votes || {})) {
      if (val === 'like') likes++;
      else if (val === 'dislike') dislikes++;
    }
    return {
      id: rec.id,
      title: rec.title,
      artist: rec.artist,
      genre: rec.genre,
      subGenres: normalizeSubGenresServer(rec.subGenres),
      description: rec.description,
      lyrics: typeof rec.lyrics === 'string' ? rec.lyrics : '',
      uploaderId: rec.uploaderId,
      uploaderUsername: rec.uploaderUsername,
      allowedEditors: rec.allowedEditors || [],
      allowAnyoneToEdit: Boolean(rec.allowAnyoneToEdit),
      excludeFromGlobalStream: Boolean(rec.excludeFromGlobalStream),
      audioUrl: `./uploads/${rec.storedAudioFile}`,
      coverUrl: rec.storedCoverFile ? `./uploads/${rec.storedCoverFile}` : undefined,
      fileName: rec.fileName,
      mimeType: rec.mimeType,
      fileSize: rec.fileSize,
      duration: rec.duration,
      likes,
      dislikes,
      userVote: currentUserId && rec.votes ? rec.votes[currentUserId] || null : null,
      createdAt: rec.createdAt,
    };
  }

  function serializePlaylist(pl) {
    const normalized = normalizePlaylistStructureServer(pl.semiPlaylists, pl.trackIds);
    return {
      id: pl.id,
      name: pl.name,
      description: pl.description || '',
      ownerId: pl.ownerId,
      ownerUsername: pl.ownerUsername,
      isPublic: pl.isPublic !== false,
      coverUrl: pl.storedCoverFile ? `./uploads/${pl.storedCoverFile}` : undefined,
      allowedEditors: pl.allowedEditors || [],
      allowAnyoneToEdit: Boolean(pl.allowAnyoneToEdit),
      semiPlaylists: normalized.semiPlaylists,
      trackIds: normalized.trackIds,
      createdAt: pl.createdAt,
      updatedAt: pl.updatedAt,
    };
  }

  function serializePost(rec, currentUserId) {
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

  function serializeRequest(rec, currentUserId) {
    const upvotedBy = rec.upvotedBy || [];
    return {
      id: rec.id,
      title: rec.title,
      artist: rec.artist,
      genre: rec.genre || 'Cosmic',
      notes: rec.notes || '',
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

  function serializeUser(u) {
    const avatarUrl = u.storedAvatarFile
      ? `./uploads/${u.storedAvatarFile}`
      : u.avatarDataUrl || undefined;
    return {
      id: u.id,
      username: u.username,
      ...(avatarUrl ? { avatarUrl } : {}),
      bio: typeof u.bio === 'string' ? u.bio : '',
      ...(u.pinnedTrackId ? { pinnedTrackId: u.pinnedTrackId } : {}),
      favouriteTrackIds: Array.isArray(u.favouriteTrackIds)
        ? u.favouriteTrackIds
        : [],
      isDeveloper: Boolean(u.isDeveloper),
      createdAt: u.createdAt,
    };
  }

  function serializePublicUserProfile(u) {
    const avatarUrl = u.storedAvatarFile
      ? `./uploads/${u.storedAvatarFile}`
      : u.avatarDataUrl || undefined;
    return {
      id: u.id,
      username: u.username,
      ...(avatarUrl ? { avatarUrl } : {}),
      bio: typeof u.bio === 'string' ? u.bio : '',
      ...(u.pinnedTrackId ? { pinnedTrackId: u.pinnedTrackId } : {}),
      createdAt: u.createdAt,
    };
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'server', serverNowMs: Date.now() });
  });

  app.get('/api/stream/sync', (_req, res) => {
    res.json({ serverNowMs: Date.now() });
  });

  app.get('/api/users/avatars', (_req, res) => {
    const avatars = {};
    for (const u of db.users || []) {
      const avatarUrl = u.storedAvatarFile
        ? `./uploads/${u.storedAvatarFile}`
        : u.avatarDataUrl || '';
      const key = (u.usernameLower || u.username || '').toLowerCase();
      if (key && avatarUrl) {
        avatars[key] = avatarUrl;
      }
    }
    res.json({ avatars });
  });

  app.get('/api/users/profiles', (_req, res) => {
    const sorted = [...(db.users || [])].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    res.json({
      profiles: sorted.map((u) => serializePublicUserProfile(u)),
    });
  });

  app.put('/api/auth/profile', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      return res
        .status(401)
        .json({ error: 'Please sign in to edit your profile.' });
    }
    if (typeof req.body?.bio === 'string') {
      user.bio = req.body.bio.trim().slice(0, 280);
    }
    if (parseMaybeBool(req.body?.clearPinnedTrack) === true) {
      user.pinnedTrackId = null;
    } else if (typeof req.body?.pinnedTrackId === 'string') {
      user.pinnedTrackId = req.body.pinnedTrackId.trim() || null;
    }
    saveDb();
    res.json({ user: serializeUser(user) });
  });

  app.put('/api/auth/favourites', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      return res
        .status(401)
        .json({ error: 'Please sign in to sync favourites.' });
    }
    const raw = Array.isArray(req.body?.favouriteTrackIds)
      ? req.body.favouriteTrackIds
      : [];
    const seen = new Set();
    const cleaned = [];
    for (const item of raw) {
      const id = String(item || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      cleaned.push(id);
      if (cleaned.length >= 2000) break;
    }
    user.favouriteTrackIds = cleaned;
    saveDb();
    res.json({ favouriteTrackIds: cleaned });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.json({ user: null });
    res.json({
      user: serializeUser(user),
    });
  });

  app.put('/api/auth/avatar', upload.single('avatar'), (req, res) => {
    const user = getSessionUser(req);
    const avatarFile = req.file;
    if (!user) {
      if (avatarFile) fs.unlink(avatarFile.path, () => {});
      return res
        .status(401)
        .json({ error: 'Please sign in to change your profile picture.' });
    }

    const removeAvatar = parseMaybeBool(req.body?.removeAvatar) === true;
    const rawDataUrl =
      typeof req.body?.avatarDataUrl === 'string'
        ? req.body.avatarDataUrl.trim()
        : '';

    const oldAvatarFile = user.storedAvatarFile || null;

    if (removeAvatar) {
      if (avatarFile) fs.unlink(avatarFile.path, () => {});
      user.storedAvatarFile = null;
      user.avatarDataUrl = null;
    } else if (avatarFile) {
      user.storedAvatarFile = avatarFile.filename;
      user.avatarDataUrl = null;
    } else if (rawDataUrl) {
      if (!rawDataUrl.startsWith('data:image/')) {
        return res
          .status(400)
          .json({ error: 'Profile picture preset must be a valid image data URI.' });
      }
      user.storedAvatarFile = null;
      user.avatarDataUrl = rawDataUrl;
    } else {
      return res
        .status(400)
        .json({ error: 'Please select an image or cosmic avatar preset.' });
    }

    saveDb();

    if (oldAvatarFile && oldAvatarFile !== user.storedAvatarFile) {
      fs.unlink(path.join(UPLOADS_DIR, oldAvatarFile), () => {});
    }

    res.json({ user: serializeUser(user) });
  });

  app.post('/api/auth/register', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password ?? '');
    if (!username) return res.status(400).json({ error: 'Please choose a username.' });
    if (!password) return res.status(400).json({ error: 'Please choose a password.' });
    const duplicate = db.users.find((u) => u.usernameLower === username.toLowerCase());
    if (duplicate) {
      return res
        .status(409)
        .json({ error: `Username "${username}" is already taken. Try another!` });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = sha256Hex(`astral-user-v1:${salt}:${password}`);
    const newUser = {
      id: `user-${crypto.randomBytes(10).toString('hex')}`,
      username,
      usernameLower: username.toLowerCase(),
      passwordSalt: salt,
      passwordHash,
      storedAvatarFile: null,
      avatarDataUrl: null,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = newUser.id;
    saveDb();

    res.status(201).json({
      token,
      user: serializeUser(newUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password ?? '');
    const user = db.users.find((u) => u.usernameLower === username.toLowerCase());
    if (!user) return res.status(401).json({ error: 'Invalid username or password.' });
    const computed = sha256Hex(`astral-user-v1:${user.passwordSalt}:${password}`);
    if (computed !== user.passwordHash) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = user.id;
    saveDb();

    res.json({
      token,
      user: serializeUser(user),
    });
  });

  function purgeUserAccountById(targetId) {
    const userIdx = (db.users || []).findIndex((u) => u.id === targetId);
    if (userIdx === -1) return null;

    const removedUser = db.users[userIdx];
    const usernameLower = (removedUser.usernameLower || removedUser.username || '').toLowerCase();
    db.users.splice(userIdx, 1);

    // Revoke all sessions belonging to the deleted user
    for (const [tok, uid] of Object.entries(db.sessions || {})) {
      if (uid === targetId) {
        delete db.sessions[tok];
      }
    }

    // Delete tracks uploaded by the user & remove physical uploaded files
    const removedTrackIds = new Set();
    const filesToUnlink = [];
    if (removedUser.storedAvatarFile) {
      filesToUnlink.push(removedUser.storedAvatarFile);
    }
    db.tracks = (db.tracks || []).filter((t) => {
      if (t.uploaderId === targetId) {
        removedTrackIds.add(t.id);
        if (t.storedAudioFile) filesToUnlink.push(t.storedAudioFile);
        if (t.storedCoverFile) filesToUnlink.push(t.storedCoverFile);
        return false;
      }
      if (t.votes && targetId in t.votes) {
        delete t.votes[targetId];
      }
      if (Array.isArray(t.allowedEditors)) {
        t.allowedEditors = t.allowedEditors.filter((e) => e !== usernameLower);
      }
      return true;
    });

    // Delete playlists owned by the user & scrub deleted tracks from remaining playlists
    db.playlists = (db.playlists || []).filter((pl) => {
      if (pl.ownerId === targetId) {
        if (pl.storedCoverFile) filesToUnlink.push(pl.storedCoverFile);
        return false;
      }
      const nextSemis = (pl.semiPlaylists || []).map((sp) => ({
        ...sp,
        trackIds: (sp.trackIds || []).filter((id) => !removedTrackIds.has(id)),
      }));
      const nextTrackIds = (pl.trackIds || []).filter((id) => !removedTrackIds.has(id));
      const normalized = normalizePlaylistStructureServer(nextSemis, nextTrackIds);
      pl.semiPlaylists = normalized.semiPlaylists;
      pl.trackIds = normalized.trackIds;
      if (Array.isArray(pl.allowedEditors)) {
        pl.allowedEditors = pl.allowedEditors.filter((e) => e !== usernameLower);
      }
      return true;
    });

    // Delete community posts by the user & scrub their comments/likes from remaining posts
    db.posts = (db.posts || []).filter((p) => {
      if (p.authorId === targetId) return false;
      if (Array.isArray(p.likedBy)) {
        p.likedBy = p.likedBy.filter((uid) => uid !== targetId);
      }
      if (Array.isArray(p.comments)) {
        p.comments = p.comments.filter((c) => c.authorId !== targetId);
      }
      if (p.attachedTrackId && removedTrackIds.has(p.attachedTrackId)) {
        p.attachedTrackId = null;
      }
      return true;
    });

    // Delete music requests by the user & scrub upvotes/fulfilled references
    db.requests = (db.requests || []).filter((r) => {
      if (r.requesterId === targetId) return false;
      if (Array.isArray(r.upvotedBy)) {
        r.upvotedBy = r.upvotedBy.filter((uid) => uid !== targetId);
      }
      if (r.fulfilledTrackId && removedTrackIds.has(r.fulfilledTrackId)) {
        r.fulfilledTrackId = null;
      }
      return true;
    });

    saveDb();

    for (const fname of filesToUnlink) {
      fs.unlink(path.join(UPLOADS_DIR, fname), () => {});
    }

    return removedUser;
  }

  app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      delete db.sessions[auth.slice(7).trim()];
      saveDb();
    }
    res.json({ ok: true });
  });

  app.put('/api/auth/dev-mode', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      return res
        .status(401)
        .json({ error: 'Please sign in to an account before unlocking Developer Mode.' });
    }
    const enable = req.body?.enable !== false;
    if (enable) {
      const devPasscode = String(req.body?.devPasscode || '').trim();
      if (!verifyDevPasscodeServer(devPasscode)) {
        return res.status(403).json({ error: 'Invalid Developer Mode passcode.' });
      }
      user.isDeveloper = true;
    } else {
      user.isDeveloper = false;
    }
    saveDb();
    res.json({ user: serializeUser(user) });
  });

  app.put('/api/auth/password', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      return res
        .status(401)
        .json({ error: 'Please sign in to change your password.' });
    }
    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');
    const computed = sha256Hex(`astral-user-v1:${user.passwordSalt}:${currentPassword}`);
    if (computed !== user.passwordHash) {
      return res.status(403).json({ error: 'Current password is incorrect.' });
    }
    if (!newPassword) {
      return res.status(400).json({ error: 'New password cannot be empty.' });
    }
    const newSalt = crypto.randomBytes(16).toString('hex');
    user.passwordSalt = newSalt;
    user.passwordHash = sha256Hex(`astral-user-v1:${newSalt}:${newPassword}`);

    const auth = req.headers.authorization || '';
    const activeToken = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    for (const [tok, uid] of Object.entries(db.sessions || {})) {
      if (uid === user.id && tok !== activeToken) {
        delete db.sessions[tok];
      }
    }
    saveDb();
    res.json({ ok: true });
  });

  app.delete('/api/auth/account', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      return res
        .status(401)
        .json({ error: 'Please sign in to delete your account.' });
    }
    const removed = purgeUserAccountById(user.id);
    if (!removed) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    res.json({
      ok: true,
      deletedUserId: removed.id,
      deletedUsername: removed.username,
    });
  });

  app.get('/api/tracks', (req, res) => {
    const user = getSessionUser(req);
    const sorted = [...db.tracks].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({
      tracks: sorted.map((t) => serializeTrack(t, user?.id || null)),
    });
  });

  app.post(
    '/api/tracks',
    upload.fields([
      { name: 'audio', maxCount: 1 },
      { name: 'cover', maxCount: 1 },
    ]),
    (req, res) => {
      const user = getSessionUser(req);
      const files = req.files || {};
      const audioFile = files.audio?.[0];
      const coverFile = files.cover?.[0];

      if (!user) {
        if (audioFile) fs.unlink(audioFile.path, () => {});
        if (coverFile) fs.unlink(coverFile.path, () => {});
        return res.status(401).json({ error: 'Please sign in to upload music.' });
      }
      if (!audioFile) {
        return res.status(400).json({ error: 'Please select an audio file to upload.' });
      }

      const title = String(req.body?.title || '').trim();
      if (!title) {
        fs.unlink(audioFile.path, () => {});
        if (coverFile) fs.unlink(coverFile.path, () => {});
        return res.status(400).json({ error: 'Please provide a track title.' });
      }

      const parsedEditors = normalizeEditors(parseMaybeJson(req.body?.allowedEditors));
      const parsedSubGenres = normalizeSubGenresServer(req.body?.subGenres);

      const rec = {
        id: `track-${crypto.randomBytes(10).toString('hex')}`,
        title,
        artist: String(req.body?.artist || '').trim() || user.username,
        genre: String(req.body?.genre || '').trim() || 'Cosmic',
        subGenres: parsedSubGenres,
        description: String(req.body?.description || '').trim(),
        lyrics: String(req.body?.lyrics || '').slice(0, 20000),
        uploaderId: user.id,
        uploaderUsername: user.username,
        allowedEditors: parsedEditors,
        allowAnyoneToEdit: parseMaybeBool(req.body?.allowAnyoneToEdit) === true,
        storedAudioFile: audioFile.filename,
        storedCoverFile: coverFile ? coverFile.filename : null,
        fileName: audioFile.originalname,
        mimeType: audioFile.mimetype || 'audio/mpeg',
        fileSize: audioFile.size,
        duration: Number(req.body?.duration || 0),
        seedLikes: 0,
        seedDislikes: 0,
        votes: {},
        createdAt: new Date().toISOString(),
      };

      db.tracks.push(rec);
      saveDb();

      res.status(201).json({ track: serializeTrack(rec, user.id) });
    }
  );

  app.post('/api/tracks/:id/vote', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to like or dislike tracks.' });
    const rec = db.tracks.find((t) => t.id === req.params.id);
    if (!rec) return res.status(404).json({ error: 'Track not found.' });
    const vote = req.body?.vote;
    rec.votes = rec.votes || {};
    if (vote === null || vote === '') {
      delete rec.votes[user.id];
    } else if (vote === 'like' || vote === 'dislike') {
      rec.votes[user.id] = vote;
    } else {
      return res.status(400).json({ error: 'Invalid vote option.' });
    }
    saveDb();
    res.json({ track: serializeTrack(rec, user.id) });
  });

  const handleUpdateTrack = (req, res) => {
    const rec = db.tracks.find((t) => t.id === req.params.id);
    const uploadedCover = req.files?.cover?.[0] || req.file || null;
    const uploadedAudio = req.files?.audio?.[0] || null;
    const cleanupUploaded = () => {
      if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
      if (uploadedAudio) fs.unlink(uploadedAudio.path, () => {});
    };

    if (!rec) {
      cleanupUploaded();
      return res.status(404).json({ error: 'Track not found.' });
    }

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) {
      cleanupUploaded();
      return;
    }
    const isDev = devCheck.valid;

    const user = getSessionUser(req);
    const isOwner = Boolean(user && user.id === rec.uploaderId);
    const isGrantedEditor = Boolean(
      user &&
        (rec.allowAnyoneToEdit ||
          (rec.allowedEditors || []).some(
            (u) => u.toLowerCase() === user.username.toLowerCase()
          ))
    );

    if (!isDev && !isOwner && !isGrantedEditor) {
      cleanupUploaded();
      return res
        .status(403)
        .json({ error: 'You do not have permission to edit this music file.' });
    }

    const cleanTitle = String(req.body?.title ?? '').trim();
    if (!cleanTitle) {
      cleanupUploaded();
      return res.status(400).json({ error: 'Track title cannot be empty.' });
    }

    const maybeExcludeGlobal = parseMaybeBool(req.body?.excludeFromGlobalStream);
    if (typeof maybeExcludeGlobal === 'boolean' && !isDev) {
      cleanupUploaded();
      return res.status(403).json({
        error: 'Developer Mode passcode required to change Global Stream visibility.',
      });
    }

    if (uploadedAudio && rec.fileSize > 0 && uploadedAudio.size >= rec.fileSize) {
      cleanupUploaded();
      return res.status(400).json({
        error: 'Compressed audio is not smaller than the current track file.',
      });
    }

    rec.title = cleanTitle;
    rec.artist = String(req.body?.artist ?? '').trim() || rec.uploaderUsername;
    rec.genre = String(req.body?.genre ?? '').trim() || 'Cosmic';
    if (req.body?.subGenres !== undefined) {
      rec.subGenres = normalizeSubGenresServer(req.body.subGenres);
    }
    if (typeof req.body?.description === 'string') {
      rec.description = req.body.description.trim();
    }
    if (typeof req.body?.lyrics === 'string') {
      rec.lyrics = req.body.lyrics.slice(0, 20000);
    }

    if (uploadedAudio) {
      if (rec.storedAudioFile) {
        fs.unlink(path.join(UPLOADS_DIR, rec.storedAudioFile), () => {});
      }
      rec.storedAudioFile = uploadedAudio.filename;
      rec.fileName = uploadedAudio.originalname || rec.fileName;
      rec.mimeType = uploadedAudio.mimetype || 'audio/mpeg';
      rec.fileSize = uploadedAudio.size;
      const incomingDur = Number(req.body?.duration);
      if (Number.isFinite(incomingDur) && incomingDur > 0) {
        rec.duration = incomingDur;
      }
    }

    if (uploadedCover) {
      if (rec.storedCoverFile) {
        fs.unlink(path.join(UPLOADS_DIR, rec.storedCoverFile), () => {});
      }
      rec.storedCoverFile = uploadedCover.filename;
    } else if (parseMaybeBool(req.body?.removeCover) === true) {
      if (rec.storedCoverFile) {
        fs.unlink(path.join(UPLOADS_DIR, rec.storedCoverFile), () => {});
      }
      rec.storedCoverFile = null;
    }

    if (isOwner || isDev) {
      const maybeEditors = parseMaybeJson(req.body?.allowedEditors);
      if (Array.isArray(maybeEditors)) {
        rec.allowedEditors = normalizeEditors(maybeEditors);
      }
      const maybeAllowAll = parseMaybeBool(req.body?.allowAnyoneToEdit);
      if (typeof maybeAllowAll === 'boolean') {
        rec.allowAnyoneToEdit = maybeAllowAll;
      }
    }
    if (isDev && typeof maybeExcludeGlobal === 'boolean') {
      rec.excludeFromGlobalStream = maybeExcludeGlobal;
    }
    saveDb();

    res.json({ track: serializeTrack(rec, user?.id || null) });
  };

  const trackEditUpload = upload.fields([
    { name: 'cover', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
  ]);
  app.patch('/api/tracks/:id', trackEditUpload, handleUpdateTrack);
  app.put('/api/tracks/:id', trackEditUpload, handleUpdateTrack);

  app.delete('/api/tracks/:id', (req, res) => {
    const recIdx = db.tracks.findIndex((t) => t.id === req.params.id);
    if (recIdx === -1) return res.status(404).json({ error: 'Track not found.' });
    const rec = db.tracks[recIdx];

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;

    if (!devCheck.valid) {
      const user = getSessionUser(req);
      if (!user || user.id !== rec.uploaderId) {
        return res
          .status(403)
          .json({ error: 'You can only delete music files that you uploaded.' });
      }
    }

    db.tracks.splice(recIdx, 1);
    for (const pl of db.playlists) {
      const hasTrack =
        (pl.trackIds || []).includes(rec.id) ||
        (pl.semiPlaylists || []).some((sp) => (sp.trackIds || []).includes(rec.id));
      if (hasTrack) {
        const cleanedSemis = (pl.semiPlaylists || []).map((sp) => ({
          ...sp,
          trackIds: (sp.trackIds || []).filter((id) => id !== rec.id),
        }));
        const cleanedTracks = (pl.trackIds || []).filter((id) => id !== rec.id);
        const normalized = normalizePlaylistStructureServer(cleanedSemis, cleanedTracks);
        pl.semiPlaylists = normalized.semiPlaylists;
        pl.trackIds = normalized.trackIds;
        pl.updatedAt = new Date().toISOString();
      }
    }
    saveDb();

    if (rec.storedAudioFile) {
      fs.unlink(path.join(UPLOADS_DIR, rec.storedAudioFile), () => {});
    }
    if (rec.storedCoverFile) {
      fs.unlink(path.join(UPLOADS_DIR, rec.storedCoverFile), () => {});
    }

    res.json({ ok: true });
  });

  // ================= PLAYLISTS ROUTES =================
  app.get('/api/playlists', (req, res) => {
    const user = getSessionUser(req);
    const list = db.playlists
      .filter((p) => p.isPublic !== false || isUserPlaylistEditor(p, user))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((p) => serializePlaylist(p));
    res.json({ playlists: list });
  });

  app.post('/api/playlists', upload.single('cover'), (req, res) => {
    const user = getSessionUser(req);
    const uploadedCover = req.file || null;
    if (!user) {
      if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
      return res.status(401).json({ error: 'Please sign in to create playlists.' });
    }
    const name = String(req.body?.name || '').trim();
    if (!name) {
      if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
      return res.status(400).json({ error: 'Please enter a playlist name.' });
    }

    const now = new Date().toISOString();
    const parsedInitArray = parseMaybeJson(req.body?.initialTrackIds);
    const initialIds = Array.from(
      new Set([
        ...(Array.isArray(parsedInitArray) ? parsedInitArray.map(String) : []),
        ...(req.body?.initialTrackId ? [String(req.body.initialTrackId)] : []),
      ])
    ).filter(Boolean);

    const parsedSemis = parseMaybeJson(req.body?.semiPlaylists);
    const normalized = normalizePlaylistStructureServer(parsedSemis, initialIds);
    const parsedEditors = normalizeEditors(parseMaybeJson(req.body?.allowedEditors));
    const parsedIsPublic = parseMaybeBool(req.body?.isPublic);

    const pl = {
      id: `pl-${crypto.randomBytes(10).toString('hex')}`,
      name,
      description: String(req.body?.description || '').trim(),
      ownerId: user.id,
      ownerUsername: user.username,
      isPublic: parsedIsPublic !== false,
      storedCoverFile: uploadedCover ? uploadedCover.filename : null,
      allowedEditors: parsedEditors,
      allowAnyoneToEdit: parseMaybeBool(req.body?.allowAnyoneToEdit) === true,
      semiPlaylists: normalized.semiPlaylists,
      trackIds: normalized.trackIds,
      createdAt: now,
      updatedAt: now,
    };
    db.playlists.push(pl);
    saveDb();
    res.status(201).json({ playlist: serializePlaylist(pl) });
  });

  const handleUpdatePlaylist = (req, res) => {
    const pl = db.playlists.find((p) => p.id === req.params.id);
    const uploadedCover = req.file || null;
    if (!pl) {
      if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
      return res.status(404).json({ error: 'Playlist not found.' });
    }

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) {
      if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
      return;
    }
    const isDev = devCheck.valid;
    const user = getSessionUser(req);
    const isOwner = Boolean(user && user.id === pl.ownerId);
    const canEdit = isDev || isUserPlaylistEditor(pl, user);

    if (!canEdit) {
      if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
      return res
        .status(403)
        .json({ error: 'You do not have permission to edit this playlist.' });
    }

    if (req.body?.name !== undefined) {
      const cleanName = String(req.body.name || '').trim();
      if (!cleanName) {
        if (uploadedCover) fs.unlink(uploadedCover.path, () => {});
        return res.status(400).json({ error: 'Playlist name cannot be empty.' });
      }
      pl.name = cleanName;
    }
    if (typeof req.body?.description === 'string') {
      pl.description = req.body.description.trim();
    }

    if (uploadedCover) {
      if (pl.storedCoverFile) {
        fs.unlink(path.join(UPLOADS_DIR, pl.storedCoverFile), () => {});
      }
      pl.storedCoverFile = uploadedCover.filename;
    } else if (parseMaybeBool(req.body?.removeCover) === true) {
      if (pl.storedCoverFile) {
        fs.unlink(path.join(UPLOADS_DIR, pl.storedCoverFile), () => {});
      }
      pl.storedCoverFile = null;
    }

    if (isOwner || isDev) {
      const maybePublic = parseMaybeBool(req.body?.isPublic);
      if (typeof maybePublic === 'boolean') pl.isPublic = maybePublic;

      const maybeEditors = parseMaybeJson(req.body?.allowedEditors);
      if (Array.isArray(maybeEditors)) pl.allowedEditors = normalizeEditors(maybeEditors);

      const maybeAllowAll = parseMaybeBool(req.body?.allowAnyoneToEdit);
      if (typeof maybeAllowAll === 'boolean') pl.allowAnyoneToEdit = maybeAllowAll;
    }

    const maybeSemis = parseMaybeJson(req.body?.semiPlaylists);
    const maybeTrackIds = parseMaybeJson(req.body?.trackIds);
    if (maybeSemis !== undefined || maybeTrackIds !== undefined) {
      const normalized = normalizePlaylistStructureServer(
        maybeSemis !== undefined ? maybeSemis : pl.semiPlaylists,
        maybeTrackIds !== undefined ? maybeTrackIds : pl.trackIds
      );
      pl.semiPlaylists = normalized.semiPlaylists;
      pl.trackIds = normalized.trackIds;
    }

    pl.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ playlist: serializePlaylist(pl) });
  };

  app.patch('/api/playlists/:id', upload.single('cover'), handleUpdatePlaylist);
  app.put('/api/playlists/:id', upload.single('cover'), handleUpdatePlaylist);

  app.post('/api/playlists/:id/tracks', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    if (!devCheck.valid && !user) return res.status(401).json({ error: 'Please sign in.' });

    const pl = db.playlists.find((p) => p.id === req.params.id);
    if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
    if (!devCheck.valid && !isUserPlaylistEditor(pl, user)) {
      return res
        .status(403)
        .json({ error: 'You do not have permission to edit this playlist.' });
    }

    const incomingIds = Array.isArray(req.body?.trackIds)
      ? req.body.trackIds.map(String)
      : req.body?.trackId
      ? [String(req.body.trackId)]
      : [];
    const semiPlaylistId = req.body?.semiPlaylistId ? String(req.body.semiPlaylistId) : null;

    let nextSemis = (pl.semiPlaylists || []).map((sp) => ({
      ...sp,
      trackIds: [...(sp.trackIds || [])],
    }));
    let nextTracks = [...(pl.trackIds || [])];

    if (semiPlaylistId) {
      const foundSemi = nextSemis.find((sp) => sp.id === semiPlaylistId);
      if (foundSemi) {
        nextSemis = nextSemis.map((sp) =>
          sp.id === semiPlaylistId
            ? {
                ...sp,
                trackIds: Array.from(new Set([...sp.trackIds, ...incomingIds.filter(Boolean)])),
              }
            : {
                ...sp,
                trackIds: sp.trackIds.filter((id) => !incomingIds.includes(id)),
              }
        );
      }
    } else {
      for (const id of incomingIds) {
        if (id && !nextTracks.includes(id)) {
          nextTracks.push(id);
        }
      }
    }

    const normalized = normalizePlaylistStructureServer(nextSemis, nextTracks);
    pl.semiPlaylists = normalized.semiPlaylists;
    pl.trackIds = normalized.trackIds;
    pl.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ playlist: serializePlaylist(pl) });
  });

  app.put('/api/playlists/:id/tracks', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    if (!devCheck.valid && !user) return res.status(401).json({ error: 'Please sign in.' });

    const pl = db.playlists.find((p) => p.id === req.params.id);
    if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
    if (!devCheck.valid && !isUserPlaylistEditor(pl, user)) {
      return res
        .status(403)
        .json({ error: 'You do not have permission to edit this playlist.' });
    }

    if (Array.isArray(req.body?.trackIds)) {
      const normalized = normalizePlaylistStructureServer(
        pl.semiPlaylists,
        req.body.trackIds.map(String)
      );
      pl.semiPlaylists = normalized.semiPlaylists;
      pl.trackIds = normalized.trackIds;
      pl.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ playlist: serializePlaylist(pl) });
  });

  app.delete('/api/playlists/:id/tracks/:trackId', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    if (!devCheck.valid && !user) return res.status(401).json({ error: 'Please sign in.' });

    const pl = db.playlists.find((p) => p.id === req.params.id);
    if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
    if (!devCheck.valid && !isUserPlaylistEditor(pl, user)) {
      return res
        .status(403)
        .json({ error: 'You do not have permission to edit this playlist.' });
    }

    const cleanedSemis = (pl.semiPlaylists || []).map((sp) => ({
      ...sp,
      trackIds: (sp.trackIds || []).filter((id) => id !== req.params.trackId),
    }));
    const cleanedTracks = (pl.trackIds || []).filter((id) => id !== req.params.trackId);
    const normalized = normalizePlaylistStructureServer(cleanedSemis, cleanedTracks);
    pl.semiPlaylists = normalized.semiPlaylists;
    pl.trackIds = normalized.trackIds;
    pl.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ playlist: serializePlaylist(pl) });
  });

  app.delete('/api/playlists/:id', (req, res) => {
    const idx = db.playlists.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Playlist not found.' });
    const pl = db.playlists[idx];

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;

    if (!devCheck.valid) {
      const user = getSessionUser(req);
      if (!user || user.id !== pl.ownerId) {
        return res.status(403).json({ error: 'You can only delete your own playlists.' });
      }
    }

    db.playlists.splice(idx, 1);
    if (pl.storedCoverFile) {
      fs.unlink(path.join(UPLOADS_DIR, pl.storedCoverFile), () => {});
    }
    saveDb();
    res.json({ ok: true });
  });

  // ================= COMMUNITY POSTS ROUTES =================
  app.get('/api/posts', (req, res) => {
    const user = getSessionUser(req);
    const list = [...(db.posts || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ posts: list.map((p) => serializePost(p, user?.id || null)) });
  });

  app.post('/api/posts', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to publish a post.' });
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: 'Post message cannot be empty.' });
    const post = {
      id: `post-${crypto.randomBytes(10).toString('hex')}`,
      title: String(req.body?.title || '').trim() || 'Cosmic Thought',
      body,
      category: String(req.body?.category || '').trim() || 'General',
      attachedTrackId: req.body?.attachedTrackId ? String(req.body.attachedTrackId) : null,
      authorId: user.id,
      authorUsername: user.username,
      seedLikes: 0,
      likedBy: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };
    db.posts = db.posts || [];
    db.posts.push(post);
    saveDb();
    res.status(201).json({ post: serializePost(post, user.id) });
  });

  app.post('/api/posts/:id/like', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to like posts.' });
    const post = (db.posts || []).find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    const set = new Set(post.likedBy || []);
    if (set.has(user.id)) set.delete(user.id);
    else set.add(user.id);
    post.likedBy = Array.from(set);
    saveDb();
    res.json({ post: serializePost(post, user.id) });
  });

  app.post('/api/posts/:id/comments', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to comment.' });
    const post = (db.posts || []).find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: 'Comment cannot be empty.' });
    post.comments = post.comments || [];
    post.comments.push({
      id: `cmt-${crypto.randomBytes(8).toString('hex')}`,
      authorId: user.id,
      authorUsername: user.username,
      body,
      createdAt: new Date().toISOString(),
    });
    saveDb();
    res.json({ post: serializePost(post, user.id) });
  });

  app.delete('/api/posts/:id', (req, res) => {
    const idx = (db.posts || []).findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Post not found.' });
    const post = db.posts[idx];

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;

    if (!devCheck.valid) {
      const user = getSessionUser(req);
      if (!user || user.id !== post.authorId) {
        return res.status(403).json({ error: 'You can only delete your own posts.' });
      }
    }
    db.posts.splice(idx, 1);
    saveDb();
    res.json({ ok: true });
  });

  app.delete('/api/posts/:id/comments/:commentId', (req, res) => {
    const post = (db.posts || []).find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    const target = (post.comments || []).find((c) => c.id === req.params.commentId);
    if (!target) return res.status(404).json({ error: 'Comment not found.' });

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;

    const user = getSessionUser(req);
    if (!devCheck.valid && (!user || user.id !== target.authorId)) {
      return res.status(403).json({ error: 'You can only delete your own comments.' });
    }
    post.comments = post.comments.filter((c) => c.id !== req.params.commentId);
    saveDb();
    res.json({ post: serializePost(post, user?.id || null) });
  });

  // ================= MUSIC NEEDED / REQUESTS ROUTES =================
  app.get('/api/requests', (req, res) => {
    const user = getSessionUser(req);
    const list = [...(db.requests || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ requests: list.map((r) => serializeRequest(r, user?.id || null)) });
  });

  app.post('/api/requests', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to request music.' });
    const title = String(req.body?.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Song or album title is required.' });
    const rec = {
      id: `req-${crypto.randomBytes(10).toString('hex')}`,
      title,
      artist: String(req.body?.artist || '').trim() || 'Unknown Artist',
      genre: String(req.body?.genre || '').trim() || 'Cosmic',
      notes: String(req.body?.notes || '').trim(),
      requesterId: user.id,
      requesterUsername: user.username,
      seedUpvotes: 0,
      upvotedBy: [user.id],
      status: 'open',
      fulfilledTrackId: null,
      fulfilledByUsername: null,
      createdAt: new Date().toISOString(),
    };
    db.requests = db.requests || [];
    db.requests.push(rec);
    saveDb();
    res.status(201).json({ request: serializeRequest(rec, user.id) });
  });

  app.post('/api/requests/:id/upvote', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in to upvote.' });
    const rec = (db.requests || []).find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ error: 'Request not found.' });
    const set = new Set(rec.upvotedBy || []);
    if (set.has(user.id)) set.delete(user.id);
    else set.add(user.id);
    rec.upvotedBy = Array.from(set);
    saveDb();
    res.json({ request: serializeRequest(rec, user.id) });
  });

  app.post('/api/requests/:id/fulfill', (req, res) => {
    const rec = (db.requests || []).find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ error: 'Request not found.' });

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    if (!devCheck.valid && !user) {
      return res.status(401).json({ error: 'Please sign in to mark music as added.' });
    }

    rec.status = 'added';
    rec.fulfilledTrackId = req.body?.fulfilledTrackId ? String(req.body.fulfilledTrackId) : null;
    rec.fulfilledByUsername = user?.username || 'Developer';
    saveDb();
    res.json({ request: serializeRequest(rec, user?.id || null) });
  });

  app.post('/api/requests/:id/reopen', (req, res) => {
    const rec = (db.requests || []).find((r) => r.id === req.params.id);
    if (!rec) return res.status(404).json({ error: 'Request not found.' });

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    if (!devCheck.valid && (!user || user.id !== rec.requesterId)) {
      return res.status(403).json({ error: 'Only the requester or Developer Mode can reopen.' });
    }

    rec.status = 'open';
    rec.fulfilledTrackId = null;
    rec.fulfilledByUsername = null;
    saveDb();
    res.json({ request: serializeRequest(rec, user?.id || null) });
  });

  app.delete('/api/requests/:id', (req, res) => {
    const idx = (db.requests || []).findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Request not found.' });
    const rec = db.requests[idx];

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    if (!devCheck.valid && (!user || user.id !== rec.requesterId)) {
      return res.status(403).json({ error: 'You can only delete your own music requests.' });
    }

    db.requests.splice(idx, 1);
    saveDb();
    res.json({ ok: true });
  });

  // ================= DEVELOPER MODERATION ROUTES =================
  app.get('/api/dev/users', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    if (!devCheck.valid) {
      return res.status(403).json({ error: 'Developer Mode passcode required.' });
    }

    const sorted = [...(db.users || [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    res.json({
      users: sorted.map((u) => serializeUser(u)),
    });
  });

  app.delete('/api/dev/users/:id', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    if (!devCheck.valid) {
      return res.status(403).json({ error: 'Developer Mode authorization required.' });
    }

    const removedUser = purgeUserAccountById(req.params.id);
    if (!removedUser) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    res.json({
      ok: true,
      deletedUserId: removedUser.id,
      deletedUsername: removedUser.username,
    });
  });

  app.get('/api/dev/storage', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    if (!devCheck.valid) {
      return res.status(403).json({ error: 'Developer Mode passcode required.' });
    }

    let audioBytes = 0;
    let coverBytes = 0;
    try {
      const files = fs.readdirSync(UPLOADS_DIR);
      for (const fname of files) {
        const st = fs.statSync(path.join(UPLOADS_DIR, fname));
        if (!st.isFile()) continue;
        if (/\.(png|jpe?g|webp|gif|svg|avif)$/i.test(fname)) {
          coverBytes += st.size;
        } else {
          audioBytes += st.size;
        }
      }
    } catch {
      // ignore
    }

    let databaseBytes = 0;
    try {
      databaseBytes = fs.statSync(DB_PATH).size;
    } catch {
      databaseBytes = 0;
    }

    const totalUsedBytes = audioBytes + coverBytes + databaseBytes;
    let remainingBytes = Math.max(0, 1073741824 - totalUsedBytes);
    let totalQuotaBytes = totalUsedBytes + remainingBytes;

    try {
      const fsStats = fs.statfsSync(DATA_DIR);
      remainingBytes = Number(fsStats.bavail) * Number(fsStats.bsize);
      totalQuotaBytes = totalUsedBytes + remainingBytes;
    } catch {
      // fallback to 1 GB cap if statfs unavailable
    }

    const usedPercent =
      totalQuotaBytes > 0
        ? Math.round((totalUsedBytes / totalQuotaBytes) * 10000) / 100
        : 0;

    res.json({
      stats: {
        mode: 'server',
        totalUsedBytes,
        totalQuotaBytes,
        remainingBytes,
        usedPercent,
        audioBytes,
        coverBytes,
        databaseBytes,
        databaseQuotaBytes: null,
        trackCount: (db.tracks || []).length,
        estimatedSongsRemaining: Math.floor(remainingBytes / (2.2 * 1024 * 1024)),
        quotaLabel: 'Server Disk Storage',
      },
    });
  });

  app.get('/api/patch-notes', (_req, res) => {
    const notes = [...(db.patchNotes || [])].sort((a, b) =>
      String(b.releasedAt || '').localeCompare(String(a.releasedAt || ''))
    );
    res.json({ patchNotes: notes });
  });

  app.post('/api/patch-notes', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    if (!devCheck.valid) {
      return res.status(403).json({
        error: 'Developer Mode passcode required to publish patch notes.',
      });
    }

    const version = String(req.body?.version || '').trim();
    const title = String(req.body?.title || '').trim();
    const summary = String(req.body?.summary || '').trim();
    const authorUsername =
      String(req.body?.authorUsername || '').trim() || 'Developer';

    if (!version || !title) {
      return res
        .status(400)
        .json({ error: 'Version and title are required for a patch note.' });
    }

    const highlights = Array.isArray(req.body?.highlights)
      ? req.body.highlights
          .map((h) => String(h || '').trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    const validCategories = new Set([
      'feature',
      'improvement',
      'cloud',
      'developer',
    ]);
    const changes = Array.isArray(req.body?.changes)
      ? req.body.changes
          .map((item) => ({
            category: validCategories.has(item?.category)
              ? item.category
              : 'feature',
            text: String(item?.text || '').trim(),
          }))
          .filter((item) => item.text.length > 0)
      : [];

    const note = {
      id: `patch-${crypto.randomBytes(8).toString('hex')}`,
      version,
      title,
      summary,
      highlights,
      changes,
      authorUsername,
      releasedAt: new Date().toISOString(),
    };

    if (!Array.isArray(db.patchNotes)) db.patchNotes = [];
    db.patchNotes.unshift(note);
    saveDb();
    res.status(201).json({ patchNote: note });
  });

  app.delete('/api/patch-notes/:id', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    if (!devCheck.valid) {
      return res.status(403).json({
        error: 'Developer Mode passcode required to delete patch notes.',
      });
    }

    const noteId = String(req.params.id || '');
    if (!Array.isArray(db.patchNotes)) db.patchNotes = [];
    const idx = db.patchNotes.findIndex((n) => n.id === noteId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Patch note not found.' });
    }
    db.patchNotes.splice(idx, 1);
    saveDb();
    res.json({ deleted: true });
  });

  function ensureGlobalStreamHub() {
    if (!db.globalStreamQueue || typeof db.globalStreamQueue !== 'object') {
      db.globalStreamQueue = {
        queueTrackIds: [],
        startedAtMs: 0,
        updatedBy: 'System',
        updatedAt: new Date().toISOString(),
        chatMessages: [],
        recentReactions: [],
        activeListeners: {},
        voteRoundKey: '',
        nextSongVotes: {},
        lockedRoundKey: '',
      };
    }
    const q = db.globalStreamQueue;
    if (!Array.isArray(q.queueTrackIds)) q.queueTrackIds = [];
    if (!Array.isArray(q.chatMessages)) q.chatMessages = [];
    if (!Array.isArray(q.recentReactions)) q.recentReactions = [];
    if (!q.activeListeners || typeof q.activeListeners !== 'object') {
      q.activeListeners = {};
    }
    if (!q.nextSongVotes || typeof q.nextSongVotes !== 'object') {
      q.nextSongVotes = {};
    }
    if (typeof q.voteRoundKey !== 'string') q.voteRoundKey = '';
    if (typeof q.lockedRoundKey !== 'string') q.lockedRoundKey = '';
    return q;
  }

  function pruneAndSerializeGlobalStreamHub() {
    const q = ensureGlobalStreamHub();
    const nowMs = Date.now();
    const nextListeners = {};
    for (const [cid, entry] of Object.entries(q.activeListeners || {})) {
      if (
        entry &&
        typeof entry === 'object' &&
        Number(entry.lastSeenMs || 0) > nowMs - 25000
      ) {
        nextListeners[cid] = entry;
      }
    }
    q.activeListeners = nextListeners;
    q.recentReactions = (q.recentReactions || [])
      .filter((r) => Number(r?.createdAtMs || 0) > nowMs - 25000)
      .slice(-40);
    q.chatMessages = (q.chatMessages || []).slice(-80);

    return {
      queueTrackIds: Array.isArray(q.queueTrackIds) ? q.queueTrackIds : [],
      startedAtMs: Number(q.startedAtMs || 0),
      updatedBy: String(q.updatedBy || 'Developer'),
      updatedAt: String(q.updatedAt || new Date().toISOString()),
      chatMessages: q.chatMessages,
      recentReactions: q.recentReactions,
      activeListeners: Object.values(q.activeListeners),
      voteRoundKey: q.voteRoundKey || '',
      nextSongVotes: { ...(q.nextSongVotes || {}) },
      lockedRoundKey: q.lockedRoundKey || '',
    };
  }

  app.get('/api/stream/queue', (_req, res) => {
    const hub = pruneAndSerializeGlobalStreamHub();
    res.json({
      queue: {
        queueTrackIds: hub.queueTrackIds,
        startedAtMs: hub.startedAtMs,
        updatedBy: hub.updatedBy,
        updatedAt: hub.updatedAt,
      },
    });
  });

  app.put('/api/stream/queue', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    if (!devCheck.valid) {
      return res.status(403).json({
        error: 'Developer Mode passcode required to control the Global Stream queue.',
      });
    }

    const rawIds = Array.isArray(req.body?.queueTrackIds)
      ? req.body.queueTrackIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
          .slice(0, 200)
      : [];
    const startedAtMs = Math.max(0, Math.round(Number(req.body?.startedAtMs || 0)));
    const updatedBy = String(req.body?.updatedBy || '').trim() || 'Developer';

    const q = ensureGlobalStreamHub();
    q.queueTrackIds = rawIds;
    q.startedAtMs = rawIds.length > 0 ? startedAtMs : 0;
    q.updatedBy = updatedBy;
    q.updatedAt = new Date().toISOString();
    saveDb();
    res.json({
      queue: {
        queueTrackIds: q.queueTrackIds,
        startedAtMs: q.startedAtMs,
        updatedBy: q.updatedBy,
        updatedAt: q.updatedAt,
      },
    });
  });

  app.get('/api/stream/hub', (_req, res) => {
    res.json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  app.post('/api/stream/heartbeat', (req, res) => {
    const q = ensureGlobalStreamHub();
    const clientId = String(req.body?.clientId || '')
      .trim()
      .slice(0, 64);
    const leaving = parseMaybeBool(req.body?.leaving) === true;
    if (clientId) {
      if (leaving) {
        delete q.activeListeners[clientId];
      } else {
        const sessionUser = getSessionUser(req);
        const serializedSession = sessionUser ? serializeUser(sessionUser) : null;
        const username =
          serializedSession?.username ||
          String(req.body?.username || '').trim().slice(0, 24) ||
          undefined;
        const avatarUrl =
          serializedSession?.avatarUrl ||
          String(req.body?.avatarUrl || '').trim() ||
          undefined;
        q.activeListeners[clientId] = {
          clientId,
          ...(username ? { username } : {}),
          ...(avatarUrl ? { avatarUrl } : {}),
          tunedIn: parseMaybeBool(req.body?.tunedIn) !== false,
          lastSeenMs: Date.now(),
        };
      }
    }
    res.json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  app.post('/api/stream/chat', (req, res) => {
    const body = String(req.body?.body || '')
      .trim()
      .slice(0, 280);
    if (!body) {
      return res.status(400).json({ error: 'Chat message cannot be empty.' });
    }
    const q = ensureGlobalStreamHub();
    const user = getSessionUser(req);
    const serialized = user ? serializeUser(user) : null;
    const clientId = String(req.body?.clientId || 'anon')
      .trim()
      .slice(0, 32);
    const guestName =
      String(req.body?.guestName || '')
        .trim()
        .slice(0, 24) || 'Stargazer';

    const msg = {
      id: `gmsg-${crypto.randomBytes(6).toString('hex')}`,
      authorId: serialized ? serialized.id : `guest:${clientId}`,
      authorUsername: serialized ? serialized.username : guestName,
      ...(serialized?.avatarUrl ? { avatarUrl: serialized.avatarUrl } : {}),
      isGuest: !serialized,
      body,
      createdAt: new Date().toISOString(),
    };
    q.chatMessages.push(msg);
    q.chatMessages = q.chatMessages.slice(-80);
    saveDb();
    res.status(201).json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  app.delete('/api/stream/chat', (req, res) => {
    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const isDev = devCheck.valid;
    const user = getSessionUser(req);
    const clearAll = parseMaybeBool(req.body?.clearAll) === true;
    const messageId = String(req.body?.messageId || '').trim();
    const q = ensureGlobalStreamHub();

    if (clearAll) {
      if (!isDev) {
        return res
          .status(403)
          .json({ error: 'Developer Mode required to clear Global Stream chat.' });
      }
      q.chatMessages = [];
      saveDb();
      return res.json({ hub: pruneAndSerializeGlobalStreamHub() });
    }

    q.chatMessages = q.chatMessages.filter((m) => {
      if (m.id !== messageId) return true;
      if (isDev || (user && m.authorId === user.id)) return false;
      return true;
    });
    saveDb();
    res.json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  app.post('/api/stream/reaction', (req, res) => {
    const q = ensureGlobalStreamHub();
    const emoji = String(req.body?.emoji || '✨')
      .trim()
      .slice(0, 8);
    const user = getSessionUser(req);
    const username =
      user?.username ||
      String(req.body?.username || '')
        .trim()
        .slice(0, 24) ||
      undefined;
    q.recentReactions.push({
      id: `rxn-${crypto.randomBytes(5).toString('hex')}`,
      emoji: emoji || '✨',
      ...(username ? { username } : {}),
      createdAtMs: Date.now(),
    });
    q.recentReactions = q.recentReactions.slice(-40);
    res.json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  app.post('/api/stream/vote', (req, res) => {
    const q = ensureGlobalStreamHub();
    const clientId = String(req.body?.clientId || '')
      .trim()
      .slice(0, 64);
    const roundKey = String(req.body?.roundKey || '')
      .trim()
      .slice(0, 140);
    const trackId = String(req.body?.trackId || '').trim();
    if (!clientId || !roundKey) {
      return res.status(400).json({ error: 'Invalid vote parameters.' });
    }
    if (q.voteRoundKey !== roundKey) {
      q.voteRoundKey = roundKey;
      q.nextSongVotes = {};
    }
    if (!trackId || q.nextSongVotes[clientId] === trackId) {
      delete q.nextSongVotes[clientId];
    } else {
      q.nextSongVotes[clientId] = trackId;
    }
    saveDb();
    res.json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  app.post('/api/stream/promote-winner', (req, res) => {
    const q = ensureGlobalStreamHub();
    const roundKey = String(req.body?.roundKey || '').trim();
    const currentTrackId = String(req.body?.currentTrackId || '').trim();
    const currentStartedAtMs = Math.max(
      0,
      Math.round(Number(req.body?.currentStartedAtMs || 0))
    );
    const candidateIds = Array.isArray(req.body?.candidateIds)
      ? req.body.candidateIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];

    if (!roundKey || q.lockedRoundKey === roundKey || q.voteRoundKey !== roundKey) {
      return res.json({ hub: pruneAndSerializeGlobalStreamHub() });
    }

    let winner = null;
    let bestCount = 0;
    for (const cand of candidateIds) {
      const cnt = Object.values(q.nextSongVotes || {}).filter(
        (v) => v === cand
      ).length;
      if (cnt > bestCount) {
        bestCount = cnt;
        winner = cand;
      }
    }

    if (winner && bestCount > 0 && currentTrackId) {
      q.queueTrackIds = [currentTrackId, winner];
      q.startedAtMs = currentStartedAtMs;
      q.updatedBy = 'Community Vote';
      q.updatedAt = new Date().toISOString();
      q.lockedRoundKey = roundKey;
      saveDb();
    }
    res.json({ hub: pruneAndSerializeGlobalStreamHub() });
  });

  // ================= EPHEMERAL CONSTELLATION LISTENING ROOMS (0 DISK BYTES) =================
  const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
  const MAX_ACTIVE_ROOMS = 25;
  const constellationRooms = new Map();

  function normalizeRoomSlug(rawSlug) {
    const cleaned = String(rawSlug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/(^-+|-+$)/g, '')
      .slice(0, 48);
    return cleaned || `room-${crypto.randomBytes(3).toString('hex')}`;
  }

  function pruneConstellationRooms() {
    const now = Date.now();
    for (const [slug, room] of constellationRooms.entries()) {
      if (now - room.updatedAtMs > ROOM_TTL_MS) {
        constellationRooms.delete(slug);
      }
    }
    if (constellationRooms.size > MAX_ACTIVE_ROOMS) {
      const oldestFirst = Array.from(constellationRooms.values()).sort(
        (a, b) => a.updatedAtMs - b.updatedAtMs
      );
      while (constellationRooms.size > MAX_ACTIVE_ROOMS && oldestFirst.length > 0) {
        const victim = oldestFirst.shift();
        if (victim) constellationRooms.delete(victim.slug);
      }
    }
  }

  function serializeConstellationRoom(room, includeHub = true) {
    const now = Date.now();
    const activeListeners = [];
    for (const [cid, entry] of Object.entries(room.activeListeners || {})) {
      if (now - Number(entry.lastSeenMs || 0) <= 25000) {
        activeListeners.push({
          clientId: cid,
          username: entry.username || undefined,
          avatarUrl: entry.avatarUrl || undefined,
          tunedIn: Boolean(entry.tunedIn),
          lastSeenMs: Number(entry.lastSeenMs || now),
        });
      } else {
        delete room.activeListeners[cid];
      }
    }
    activeListeners.sort((a, b) => b.lastSeenMs - a.lastSeenMs);

    room.recentReactions = (room.recentReactions || []).filter(
      (r) => now - Number(r.createdAtMs || 0) <= 15000
    );

    const summary = {
      slug: room.slug,
      name: room.name,
      vibeTag: room.vibeTag || 'Cosmic Chill',
      isPrivate: Boolean(room.isPrivate),
      hasAccessCode: Boolean(room.accessCode),
      allowGuestDj: Boolean(room.allowGuestDj),
      hostClientId: room.hostClientId,
      hostUsername: room.hostUsername || 'Stargazer',
      queueTrackIds: Array.isArray(room.queueTrackIds) ? room.queueTrackIds : [],
      startedAtMs: Number(room.startedAtMs || 0),
      isPaused: Boolean(room.isPaused),
      pausedOffsetSec: Number(room.pausedOffsetSec || 0),
      listenerCount: activeListeners.length,
      activeListeners,
      updatedAt: new Date(room.updatedAtMs).toISOString(),
      expiresAt: new Date(room.updatedAtMs + ROOM_TTL_MS).toISOString(),
    };

    if (!includeHub) return summary;
    return {
      ...summary,
      chatMessages: room.chatMessages || [],
      recentReactions: room.recentReactions || [],
    };
  }

  function verifyRoomAccessCode(room, clientId, user, providedCode) {
    if (!room.accessCode) return true;
    if (room.hostClientId === clientId) return true;
    if (user && room.hostUserId && user.id === room.hostUserId) return true;
    return String(providedCode || '').trim() === room.accessCode;
  }

  app.get('/api/rooms', (_req, res) => {
    pruneConstellationRooms();
    const publicRooms = Array.from(constellationRooms.values())
      .filter((r) => !r.isPrivate)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .map((r) => serializeConstellationRoom(r, false));
    res.json({ rooms: publicRooms });
  });

  app.post('/api/rooms', (req, res) => {
    pruneConstellationRooms();
    const user = getSessionUser(req);
    const clientId = String(req.body?.clientId || '').trim().slice(0, 64);
    const name = String(req.body?.name || '').trim().slice(0, 60);
    if (!clientId) return res.status(400).json({ error: 'clientId is required.' });
    if (!name) return res.status(400).json({ error: 'Room name is required.' });

    const slug = normalizeRoomSlug(req.body?.slug || name);
    const existing = constellationRooms.get(slug);
    if (
      existing &&
      existing.hostClientId !== clientId &&
      (!user || existing.hostUserId !== user.id)
    ) {
      return res.status(409).json({
        error: 'A Constellation Room with that invite slug is already active.',
      });
    }

    const now = Date.now();
    const hostUsername =
      user?.username ||
      String(req.body?.guestName || '').trim().slice(0, 24) ||
      'Stargazer';
    const hostAvatar = user ? serializeUser(user).avatarUrl : undefined;
    const accessCode = String(req.body?.accessCode || '').trim().slice(0, 32) || null;
    const queueTrackIds = Array.isArray(req.body?.queueTrackIds)
      ? req.body.queueTrackIds.map((id) => String(id || '').trim()).filter(Boolean)
      : existing?.queueTrackIds || [];

    const room = existing || {
      slug,
      hostClientId: clientId,
      hostUserId: user?.id || null,
      hostUsername,
      isPaused: false,
      pausedOffsetSec: 0,
      activeListeners: {},
      chatMessages: [],
      recentReactions: [],
    };

    room.name = name;
    room.vibeTag =
      String(req.body?.vibeTag || '').trim().slice(0, 32) || 'Cosmic Chill';
    room.isPrivate = Boolean(req.body?.isPrivate);
    room.accessCode = accessCode;
    room.allowGuestDj =
      req.body?.allowGuestDj === undefined ? true : Boolean(req.body.allowGuestDj);
    room.queueTrackIds = queueTrackIds;
    room.startedAtMs =
      Number(req.body?.startedAtMs) > 0
        ? Math.round(Number(req.body.startedAtMs))
        : existing?.startedAtMs || now;
    room.updatedAtMs = now;
    room.activeListeners[clientId] = {
      clientId,
      username: hostUsername,
      avatarUrl: hostAvatar,
      tunedIn: true,
      lastSeenMs: now,
    };

    constellationRooms.set(slug, room);
    pruneConstellationRooms();
    res.status(existing ? 200 : 201).json({
      room: serializeConstellationRoom(room, true),
    });
  });

  app.post('/api/rooms/:slug/heartbeat', (req, res) => {
    pruneConstellationRooms();
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const room = constellationRooms.get(slug);
    if (!room) {
      return res
        .status(404)
        .json({ error: 'Constellation Room not found or has dissolved.' });
    }

    const user = getSessionUser(req);
    const clientId = String(req.body?.clientId || '').trim().slice(0, 64);
    if (!verifyRoomAccessCode(room, clientId, user, req.body?.accessCode)) {
      return res.status(403).json({
        error: 'PASSCODE_REQUIRED:This Constellation Room requires an invite code.',
      });
    }

    const now = Date.now();
    if (clientId) {
      if (req.body?.leaving) {
        delete room.activeListeners[clientId];
      } else {
        room.activeListeners[clientId] = {
          clientId,
          username:
            user?.username ||
            String(req.body?.guestName || '').trim().slice(0, 24) ||
            undefined,
          avatarUrl: user ? serializeUser(user).avatarUrl : undefined,
          tunedIn: req.body?.tunedIn !== false,
          lastSeenMs: now,
        };
        room.updatedAtMs = now;
      }
    }

    res.json({ room: serializeConstellationRoom(room, true) });
  });

  app.put('/api/rooms/:slug/playback', (req, res) => {
    pruneConstellationRooms();
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const room = constellationRooms.get(slug);
    if (!room) return res.status(404).json({ error: 'Constellation Room not found.' });

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    const clientId = String(req.body?.clientId || '').trim().slice(0, 64);
    const isHost =
      room.hostClientId === clientId ||
      Boolean(user && room.hostUserId && user.id === room.hostUserId);

    if (!isHost && !devCheck.valid) {
      if (!verifyRoomAccessCode(room, clientId, user, req.body?.accessCode)) {
        return res.status(403).json({ error: 'Invalid room invite code.' });
      }
      if (!room.allowGuestDj) {
        return res
          .status(403)
          .json({ error: 'Only the Room Host can control playback right now.' });
      }
    }

    if (Array.isArray(req.body?.queueTrackIds)) {
      room.queueTrackIds = req.body.queueTrackIds
        .map((id) => String(id || '').trim())
        .filter(Boolean);
    }
    if (req.body?.startedAtMs !== undefined) {
      room.startedAtMs = Math.max(0, Math.round(Number(req.body.startedAtMs) || 0));
    }
    if (typeof req.body?.isPaused === 'boolean') {
      room.isPaused = req.body.isPaused;
    }
    if (req.body?.pausedOffsetSec !== undefined) {
      room.pausedOffsetSec = Math.max(0, Number(req.body.pausedOffsetSec) || 0);
    }
    if ((isHost || devCheck.valid) && typeof req.body?.allowGuestDj === 'boolean') {
      room.allowGuestDj = req.body.allowGuestDj;
    }
    room.updatedAtMs = Date.now();

    res.json({ room: serializeConstellationRoom(room, true) });
  });

  app.post('/api/rooms/:slug/chat', (req, res) => {
    pruneConstellationRooms();
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const room = constellationRooms.get(slug);
    if (!room) return res.status(404).json({ error: 'Constellation Room not found.' });

    const user = getSessionUser(req);
    const clientId = String(req.body?.clientId || '').trim().slice(0, 64);
    if (!verifyRoomAccessCode(room, clientId, user, req.body?.accessCode)) {
      return res.status(403).json({ error: 'Invalid room invite code.' });
    }

    const body = String(req.body?.body || '').trim().slice(0, 240);
    if (!body) return res.status(400).json({ error: 'Message cannot be empty.' });

    const msg = {
      id: crypto.randomUUID(),
      authorId: user?.id || `guest:${clientId || 'anon'}`,
      authorUsername:
        user?.username ||
        String(req.body?.guestName || '').trim().slice(0, 24) ||
        'Stargazer',
      avatarUrl: user ? serializeUser(user).avatarUrl : undefined,
      isGuest: !user,
      body,
      createdAt: new Date().toISOString(),
    };

    room.chatMessages = [...(room.chatMessages || []).slice(-29), msg];
    room.updatedAtMs = Date.now();
    res.status(201).json({ room: serializeConstellationRoom(room, true) });
  });

  app.post('/api/rooms/:slug/reaction', (req, res) => {
    pruneConstellationRooms();
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const room = constellationRooms.get(slug);
    if (!room) return res.status(404).json({ error: 'Constellation Room not found.' });

    const user = getSessionUser(req);
    const clientId = String(req.body?.clientId || '').trim().slice(0, 64);
    if (!verifyRoomAccessCode(room, clientId, user, req.body?.accessCode)) {
      return res.status(403).json({ error: 'Invalid room invite code.' });
    }

    const emoji = String(req.body?.emoji || '').trim();
    if (!['✨', '🪐', '🔥', '💜', '🌙', '🎵'].includes(emoji)) {
      return res.status(400).json({ error: 'Unsupported reaction.' });
    }

    const now = Date.now();
    room.recentReactions = [
      ...(room.recentReactions || [])
        .filter((r) => now - Number(r.createdAtMs || 0) <= 15000)
        .slice(-29),
      {
        id: crypto.randomUUID(),
        emoji,
        username: String(req.body?.username || '').trim().slice(0, 24) || undefined,
        createdAtMs: now,
      },
    ];
    room.updatedAtMs = now;
    res.json({ room: serializeConstellationRoom(room, true) });
  });

  app.delete('/api/rooms/:slug', (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const room = constellationRooms.get(slug);
    if (!room) return res.json({ ok: true });

    const devCheck = checkDevHeader(req, res);
    if (devCheck.handled) return;
    const user = getSessionUser(req);
    const clientId = String(req.query?.clientId || req.body?.clientId || '')
      .trim()
      .slice(0, 64);
    const isHost =
      room.hostClientId === clientId ||
      Boolean(user && room.hostUserId && user.id === room.hostUserId);

    if (!isHost && !devCheck.valid) {
      return res.status(403).json({
        error: 'Only the Room Host or Developer Mode can dissolve this room.',
      });
    }

    constellationRooms.delete(slug);
    res.json({ ok: true });
  });

  return app;
}

async function startServer() {
  const app = createMusicApiApp();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Astral Radiance Music server listening on http://0.0.0.0:${port}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer();
}
