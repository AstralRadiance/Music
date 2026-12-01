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

const DEV_PASSCODE_SALT = '04803f7afd880d2c9b708b9bd831e00a';
const DEV_PASSCODE_HASH =
  'dac49a7ec9daec469e5a5a9c23a4d78e49edc42eb375356ef3a3e78b6346d9d0';

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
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

function loadOrCreateDb() {
  if (fs.existsSync(DB_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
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
      description: s.description,
      uploaderId: s.uploaderId,
      uploaderUsername: s.uploaderUsername,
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
        trackIds: tracks.map((t) => t.id),
        createdAt: '2026-11-30T10:00:00.000Z',
        updatedAt: '2026-11-30T10:00:00.000Z',
      },
    ],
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
    limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB audio file limit
  });

  function getSessionUser(req) {
    const auth = req.headers.authorization || '';
    if (!auth.startsWith('Bearer ')) return null;
    const token = auth.slice(7).trim();
    const userId = db.sessions[token];
    if (!userId) return null;
    return db.users.find((u) => u.id === userId) || null;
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
      description: rec.description,
      uploaderId: rec.uploaderId,
      uploaderUsername: rec.uploaderUsername,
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

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'server', serverNowMs: Date.now() });
  });

  app.get('/api/stream/sync', (_req, res) => {
    res.json({ serverNowMs: Date.now() });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.json({ user: null });
    res.json({
      user: { id: user.id, username: user.username, createdAt: user.createdAt },
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password ?? '');
    if (!username) {
      return res.status(400).json({ error: 'Please choose a username.' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Please choose a password.' });
    }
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
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = newUser.id;
    saveDb();

    res.status(201).json({
      token,
      user: { id: newUser.id, username: newUser.username, createdAt: newUser.createdAt },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password ?? '');
    const user = db.users.find((u) => u.usernameLower === username.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    const computed = sha256Hex(`astral-user-v1:${user.passwordSalt}:${password}`);
    if (computed !== user.passwordHash) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.sessions[token] = user.id;
    saveDb();

    res.json({
      token,
      user: { id: user.id, username: user.username, createdAt: user.createdAt },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      delete db.sessions[auth.slice(7).trim()];
      saveDb();
    }
    res.json({ ok: true });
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

      const rec = {
        id: `track-${crypto.randomBytes(10).toString('hex')}`,
        title,
        artist: String(req.body?.artist || '').trim() || user.username,
        genre: String(req.body?.genre || '').trim() || 'Cosmic',
        description: String(req.body?.description || '').trim(),
        uploaderId: user.id,
        uploaderUsername: user.username,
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
    if (!user) {
      return res.status(401).json({ error: 'Please sign in to like or dislike tracks.' });
    }
    const rec = db.tracks.find((t) => t.id === req.params.id);
    if (!rec) {
      return res.status(404).json({ error: 'Track not found.' });
    }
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
    if (!rec) {
      return res.status(404).json({ error: 'Track not found.' });
    }
    const devHeader = req.headers['x-dev-passcode'];
    let isDev = false;
    if (devHeader) {
      isDev = verifyDevPasscodeServer(String(devHeader));
      if (!isDev) {
        return res.status(403).json({ error: 'Invalid Developer Mode passcode.' });
      }
    }

    const user = getSessionUser(req);
    if (!isDev) {
      if (!user || user.id !== rec.uploaderId) {
        return res
          .status(403)
          .json({ error: 'You can only edit music files that you uploaded.' });
      }
    }

    const cleanTitle = String(req.body?.title ?? '').trim();
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Track title cannot be empty.' });
    }

    rec.title = cleanTitle;
    rec.artist = String(req.body?.artist ?? '').trim() || rec.uploaderUsername;
    rec.genre = String(req.body?.genre ?? '').trim() || 'Cosmic';
    if (typeof req.body?.description === 'string') {
      rec.description = req.body.description.trim();
    }
    saveDb();

    res.json({ track: serializeTrack(rec, user?.id || null) });
  };

  app.patch('/api/tracks/:id', handleUpdateTrack);
  app.put('/api/tracks/:id', handleUpdateTrack);

  app.delete('/api/tracks/:id', (req, res) => {
    const recIdx = db.tracks.findIndex((t) => t.id === req.params.id);
    if (recIdx === -1) {
      return res.status(404).json({ error: 'Track not found.' });
    }
    const rec = db.tracks[recIdx];
    const devHeader = req.headers['x-dev-passcode'];
    let isDev = false;
    if (devHeader) {
      isDev = verifyDevPasscodeServer(String(devHeader));
      if (!isDev) {
        return res.status(403).json({ error: 'Invalid Developer Mode passcode.' });
      }
    }

    if (!isDev) {
      const user = getSessionUser(req);
      if (!user || user.id !== rec.uploaderId) {
        return res
          .status(403)
          .json({ error: 'You can only delete music files that you uploaded.' });
      }
    }

    db.tracks.splice(recIdx, 1);
    for (const pl of db.playlists) {
      if (pl.trackIds.includes(rec.id)) {
        pl.trackIds = pl.trackIds.filter((id) => id !== rec.id);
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

  app.get('/api/playlists', (req, res) => {
    const user = getSessionUser(req);
    const list = db.playlists
      .filter((p) => p.isPublic || (user && p.ownerId === user.id))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    res.json({ playlists: list });
  });

  app.post('/api/playlists', (req, res) => {
    const user = getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please sign in to create playlists.' });
    }
    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Please enter a playlist name.' });
    }
    const now = new Date().toISOString();
    const initialIds = Array.from(
      new Set([
        ...(Array.isArray(req.body?.initialTrackIds)
          ? req.body.initialTrackIds.map(String)
          : []),
        ...(req.body?.initialTrackId ? [String(req.body.initialTrackId)] : []),
      ])
    ).filter(Boolean);
    const pl = {
      id: `pl-${crypto.randomBytes(10).toString('hex')}`,
      name,
      description: String(req.body?.description || '').trim(),
      ownerId: user.id,
      ownerUsername: user.username,
      isPublic: req.body?.isPublic !== false,
      trackIds: initialIds,
      createdAt: now,
      updatedAt: now,
    };
    db.playlists.push(pl);
    saveDb();
    res.status(201).json({ playlist: pl });
  });

  app.post('/api/playlists/:id/tracks', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in.' });
    const pl = db.playlists.find((p) => p.id === req.params.id);
    if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
    if (pl.ownerId !== user.id) {
      return res.status(403).json({ error: 'You can only edit your own playlists.' });
    }
    const incomingIds = Array.isArray(req.body?.trackIds)
      ? req.body.trackIds.map(String)
      : req.body?.trackId
      ? [String(req.body.trackId)]
      : [];
    let changed = false;
    for (const id of incomingIds) {
      if (id && !pl.trackIds.includes(id)) {
        pl.trackIds.push(id);
        changed = true;
      }
    }
    if (changed) {
      pl.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ playlist: pl });
  });

  app.put('/api/playlists/:id/tracks', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in.' });
    const pl = db.playlists.find((p) => p.id === req.params.id);
    if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
    if (pl.ownerId !== user.id) {
      return res.status(403).json({ error: 'You can only edit your own playlists.' });
    }
    if (Array.isArray(req.body?.trackIds)) {
      pl.trackIds = req.body.trackIds.map(String);
      pl.updatedAt = new Date().toISOString();
      saveDb();
    }
    res.json({ playlist: pl });
  });

  app.delete('/api/playlists/:id/tracks/:trackId', (req, res) => {
    const user = getSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Please sign in.' });
    const pl = db.playlists.find((p) => p.id === req.params.id);
    if (!pl) return res.status(404).json({ error: 'Playlist not found.' });
    if (pl.ownerId !== user.id) {
      return res.status(403).json({ error: 'You can only edit your own playlists.' });
    }
    pl.trackIds = pl.trackIds.filter((id) => id !== req.params.trackId);
    pl.updatedAt = new Date().toISOString();
    saveDb();
    res.json({ playlist: pl });
  });

  app.delete('/api/playlists/:id', (req, res) => {
    const idx = db.playlists.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Playlist not found.' });
    const pl = db.playlists[idx];

    const devHeader = req.headers['x-dev-passcode'];
    let isDev = false;
    if (devHeader) {
      isDev = verifyDevPasscodeServer(String(devHeader));
      if (!isDev) return res.status(403).json({ error: 'Invalid Developer Mode passcode.' });
    }

    if (!isDev) {
      const user = getSessionUser(req);
      if (!user || user.id !== pl.ownerId) {
        return res.status(403).json({ error: 'You can only delete your own playlists.' });
      }
    }

    db.playlists.splice(idx, 1);
    saveDb();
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
