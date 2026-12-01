import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Use isolated temp data dir for test suite
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astral-music-test-'));
process.env.ASTRAL_DATA_DIR = tmpDataDir;

const { createMusicApiApp, verifyDevPasscodeServer } = await import('../server/index.js');

test('Astral Radiance Music API — accounts, uploads, votes, playlists, owner & dev deletion', async (t) => {
  const app = createMusicApiApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(() => {
    server.close();
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
  });

  // 1. Seeded galaxy tracks exist initially
  const initRes = await fetch(`${baseUrl}/api/tracks`);
  const initData = await initRes.json();
  assert.equal(initRes.status, 200);
  assert.ok(initData.tracks.length >= 3, 'Should seed starter cosmic tracks');

  // 2. Freedom to create accounts with any username and password
  const regAlice = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Alice Star ✨', password: 'pw1' }),
  });
  assert.equal(regAlice.status, 201);
  const alice = await regAlice.json();
  assert.equal(alice.user.username, 'Alice Star ✨');

  const regBob = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'bob_nebula', password: 'b' }),
  });
  assert.equal(regBob.status, 201);
  const bob = await regBob.json();

  // 3. Upload a music file as Alice
  const form = new FormData();
  form.append('title', 'Violet Supernova Waltz');
  form.append('artist', 'Alice Star');
  form.append('genre', 'Cosmic Synthwave');
  form.append('description', 'Dreamy purple & blue synth waltz');
  form.append('duration', '42');
  form.append(
    'audio',
    new Blob([Buffer.from('RIFF0000WAVEfmt ')], { type: 'audio/wav' }),
    'supernova.wav'
  );

  const upRes = await fetch(`${baseUrl}/api/tracks`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${alice.token}` },
    body: form,
  });
  assert.equal(upRes.status, 201);
  const { track: aliceTrack } = await upRes.json();
  assert.equal(aliceTrack.title, 'Violet Supernova Waltz');
  assert.equal(aliceTrack.uploaderUsername, 'Alice Star ✨');

  // 4. Likes & Dislikes toggling per user
  const likeRes = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}/vote`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bob.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ vote: 'like' }),
  });
  const liked = (await likeRes.json()).track;
  assert.equal(liked.likes, 1);
  assert.equal(liked.dislikes, 0);
  assert.equal(liked.userVote, 'like');

  const switchDislikeRes = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}/vote`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bob.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ vote: 'dislike' }),
  });
  const disliked = (await switchDislikeRes.json()).track;
  assert.equal(disliked.likes, 0);
  assert.equal(disliked.dislikes, 1);
  assert.equal(disliked.userVote, 'dislike');

  // 5. Playlist creation & multi-select batch adding tracks
  const seedIds = initData.tracks.map((tr) => tr.id);
  const plRes = await fetch(`${baseUrl}/api/playlists`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bob.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Bob Galaxy Favorites',
      description: 'Best tracks in the nebula',
      isPublic: true,
      initialTrackIds: [aliceTrack.id, seedIds[0]],
    }),
  });
  assert.equal(plRes.status, 201);
  const { playlist: bobPlaylist } = await plRes.json();
  assert.deepEqual(bobPlaylist.trackIds, [aliceTrack.id, seedIds[0]]);

  // Multi-select batch add (including deduplication of already-included track)
  const batchAddRes = await fetch(`${baseUrl}/api/playlists/${bobPlaylist.id}/tracks`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bob.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      trackIds: [seedIds[0], seedIds[1], seedIds[2]],
    }),
  });
  assert.equal(batchAddRes.status, 200);
  const { playlist: batchUpdatedPl } = await batchAddRes.json();
  assert.deepEqual(batchUpdatedPl.trackIds, [
    aliceTrack.id,
    seedIds[0],
    seedIds[1],
    seedIds[2],
  ]);

  // 6. Track metadata editing: Uploader can edit own title/artist/genre; non-owner blocked
  const forbiddenEdit = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${bob.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Hacked Title',
      artist: 'Bob',
      genre: 'Rock',
    }),
  });
  assert.equal(forbiddenEdit.status, 403);

  const badDevEdit = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'PATCH',
    headers: {
      'X-Dev-Passcode': 'wrong-passcode',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Hacked Title',
      artist: 'Bob',
      genre: 'Rock',
    }),
  });
  assert.equal(badDevEdit.status, 403);

  const ownerEdit = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Violet Supernova Waltz (Extended Celestial Edition)',
      artist: 'Alice Star Orchestra',
      genre: 'Celestial Ambient',
    }),
  });
  assert.equal(ownerEdit.status, 200);
  const { track: editedAliceTrack } = await ownerEdit.json();
  assert.equal(
    editedAliceTrack.title,
    'Violet Supernova Waltz (Extended Celestial Edition)'
  );
  assert.equal(editedAliceTrack.artist, 'Alice Star Orchestra');
  assert.equal(editedAliceTrack.genre, 'Celestial Ambient');

  // Synced stream clock endpoint returns serverNowMs
  const syncRes = await fetch(`${baseUrl}/api/stream/sync`);
  assert.equal(syncRes.status, 200);
  const syncBody = await syncRes.json();
  assert.equal(typeof syncBody.serverNowMs, 'number');

  // 7. Strict ownership: Bob CANNOT delete Alice's uploaded track
  const forbiddenDel = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${bob.token}` },
  });
  assert.equal(forbiddenDel.status, 403);

  // Wrong developer passcode CANNOT delete any track
  const badDevDel = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'DELETE',
    headers: { 'X-Dev-Passcode': 'wrong-passcode' },
  });
  assert.equal(badDevDel.status, 403);

  // 7. Alice CAN delete her own upload, and playlists clean up deleted track ID
  const ownerDel = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  assert.equal(ownerDel.status, 200);

  const plCheck = await (await fetch(`${baseUrl}/api/playlists`)).json();
  const updatedBobPl = plCheck.playlists.find((p) => p.id === bobPlaylist.id);
  assert.deepEqual(updatedBobPl.trackIds, [seedIds[0], seedIds[1], seedIds[2]]);

  // 8. Developer passcode cryptographic verifier works accurately
  const testSalt = 'unit-test-salt';
  const testSecret = 'test-cosmic-secret-123';
  const testHash = crypto
    .createHash('sha256')
    .update(`${testSalt}:${testSecret}`)
    .digest('hex');
  assert.equal(verifyDevPasscodeServer(testSecret, testHash, testSalt), true);
  assert.equal(verifyDevPasscodeServer('wrong', testHash, testSalt), false);
});
