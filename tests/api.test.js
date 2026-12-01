import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Use isolated temp data dir and synthetic unit-test dev hash for test suite
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astral-music-test-'));
const unitTestDevSalt = 'unit-test-salt';
const unitTestDevSecret = 'unit-test-dev-secret-999';
const unitTestDevHash = crypto
  .createHash('sha256')
  .update(`${unitTestDevSalt}:${unitTestDevSecret}`)
  .digest('hex');

process.env.ASTRAL_DATA_DIR = tmpDataDir;
process.env.ASTRAL_DEV_SALT = unitTestDevSalt;
process.env.ASTRAL_DEV_HASH = unitTestDevHash;

const { createMusicApiApp, verifyDevPasscodeServer } = await import('../server/index.js');

test('Astral Radiance Music API — accounts, uploads, cover art, edit permissions, playlists, semi-playlists, community & requests', async (t) => {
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

  // Case-insensitive duplicate username rejection
  const regDup = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'BOB_NEBULA', password: 'other' }),
  });
  assert.equal(regDup.status, 409);

  // Developer panel registered users endpoint requires valid Developer Passcode
  const unauthUsersRes = await fetch(`${baseUrl}/api/dev/users`);
  assert.equal(unauthUsersRes.status, 403);

  const wrongDevUsersRes = await fetch(`${baseUrl}/api/dev/users`, {
    headers: { 'X-Dev-Passcode': 'wrong-passcode' },
  });
  assert.equal(wrongDevUsersRes.status, 403);

  const devUsersRes = await fetch(`${baseUrl}/api/dev/users`, {
    headers: { 'X-Dev-Passcode': unitTestDevSecret },
  });
  assert.equal(devUsersRes.status, 200);
  const { users: listedUsers } = await devUsersRes.json();
  assert.equal(listedUsers.length, 2);
  assert.deepEqual(
    listedUsers.map((u) => u.username).sort(),
    ['Alice Star ✨', 'bob_nebula'].sort()
  );
  assert.equal('passwordHash' in listedUsers[0], false, 'Never expose password hashes');

  // 3. Upload a music file as Alice (initially private edit permissions)
  const form = new FormData();
  form.append('title', 'Violet Supernova Waltz');
  form.append('artist', 'Alice Star');
  form.append('genre', 'Cosmic Synthwave');
  form.append('description', 'Dreamy purple & blue synth waltz');
  form.append('duration', '42');
  form.append('allowedEditors', JSON.stringify([]));
  form.append('allowAnyoneToEdit', 'false');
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
  assert.equal(aliceTrack.coverUrl, undefined);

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

  // 5. Track metadata, custom song profile picture & collaborator edit permissions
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

  // Alice grants @bob_nebula edit access AND uploads a custom song profile picture
  const ownerGrantForm = new FormData();
  ownerGrantForm.append('title', 'Violet Supernova Waltz (Extended)');
  ownerGrantForm.append('artist', 'Alice Star Orchestra');
  ownerGrantForm.append('genre', 'Celestial Ambient');
  ownerGrantForm.append('allowedEditors', JSON.stringify(['@bob_nebula']));
  ownerGrantForm.append('allowAnyoneToEdit', 'false');
  ownerGrantForm.append(
    'cover',
    new Blob([Buffer.from('fake-png-bytes')], { type: 'image/png' }),
    'song-cover.png'
  );

  const ownerEdit = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${alice.token}` },
    body: ownerGrantForm,
  });
  assert.equal(ownerEdit.status, 200);
  const { track: grantedTrack } = await ownerEdit.json();
  assert.equal(grantedTrack.title, 'Violet Supernova Waltz (Extended)');
  assert.ok(
    grantedTrack.coverUrl && grantedTrack.coverUrl.includes('/uploads/'),
    'Track should now have custom song profile picture URL'
  );
  assert.deepEqual(grantedTrack.allowedEditors, ['bob_nebula']);

  // Bob (granted collaborator) CAN now edit title & replace/reset song cover,
  // while Bob CANNOT escalate allowedEditors permissions
  const collabForm = new FormData();
  collabForm.append('title', 'Violet Supernova Waltz (Bob Mastering)');
  collabForm.append('artist', 'Alice & Bob');
  collabForm.append('genre', 'Celestial Ambient');
  collabForm.append('removeCover', 'true');
  collabForm.append('allowAnyoneToEdit', 'true'); // should be ignored for non-owner collaborator

  const collabEdit = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${bob.token}` },
    body: collabForm,
  });
  assert.equal(collabEdit.status, 200);
  const { track: collabEditedTrack } = await collabEdit.json();
  assert.equal(collabEditedTrack.title, 'Violet Supernova Waltz (Bob Mastering)');
  assert.equal(collabEditedTrack.coverUrl, undefined, 'Collaborator can reset song cover art');
  assert.equal(
    collabEditedTrack.allowAnyoneToEdit,
    false,
    'Collaborator cannot alter owner permission flags'
  );

  // 6. Playlists with custom profile pictures, collaborator editing & ordered Semi-Playlists
  const seedIds = initData.tracks.map((tr) => tr.id);
  const plCreateForm = new FormData();
  plCreateForm.append('name', 'Bob Galaxy Odyssey');
  plCreateForm.append('description', 'Multi-act cosmic journey');
  plCreateForm.append('isPublic', 'true');
  plCreateForm.append('initialTrackIds', JSON.stringify([aliceTrack.id, seedIds[0]]));
  plCreateForm.append('allowedEditors', JSON.stringify(['Alice Star ✨']));
  plCreateForm.append(
    'cover',
    new Blob([Buffer.from('playlist-cover-png')], { type: 'image/png' }),
    'playlist-cover.png'
  );

  const plRes = await fetch(`${baseUrl}/api/playlists`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${bob.token}` },
    body: plCreateForm,
  });
  assert.equal(plRes.status, 201);
  const { playlist: bobPlaylist } = await plRes.json();
  assert.ok(
    bobPlaylist.coverUrl && bobPlaylist.coverUrl.includes('/uploads/'),
    'Playlist should save custom profile picture'
  );
  assert.deepEqual(bobPlaylist.allowedEditors, ['Alice Star ✨']);
  assert.deepEqual(bobPlaylist.trackIds, [aliceTrack.id, seedIds[0]]);

  // Alice (granted playlist collaborator) organizes the playlist into Semi-Playlists
  // Semi-playlist 1: [seedIds[2], seedIds[1]], Semi-playlist 2: [seedIds[0]], Ungrouped: [aliceTrack.id]
  const alicePlEdit = await fetch(`${baseUrl}/api/playlists/${bobPlaylist.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Bob & Alice Galaxy Odyssey',
      trackIds: [seedIds[2], seedIds[1], seedIds[0], aliceTrack.id],
      semiPlaylists: [
        {
          id: 'semi-opening',
          name: 'Act I: Nebula Dawn',
          trackIds: [seedIds[2], seedIds[1]],
        },
        {
          id: 'semi-finale',
          name: 'Act II: Starlight Finale',
          trackIds: [seedIds[0]],
        },
      ],
    }),
  });
  assert.equal(alicePlEdit.status, 200);
  const { playlist: structuredPl } = await alicePlEdit.json();
  assert.equal(structuredPl.name, 'Bob & Alice Galaxy Odyssey');
  assert.equal(structuredPl.semiPlaylists.length, 2);
  assert.equal(
    'coverUrl' in structuredPl.semiPlaylists[0],
    false,
    'Semi-playlists do not have extra profile pictures'
  );
  // Master playback order follows Semi-Playlist 1 -> Semi-Playlist 2 -> Ungrouped
  assert.deepEqual(structuredPl.trackIds, [
    seedIds[2],
    seedIds[1],
    seedIds[0],
    aliceTrack.id,
  ]);

  // 7. Community Posts API (posts, likes, comments)
  const postCreate = await fetch(`${baseUrl}/api/posts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Favorite synth pads for cosmic ambient?',
      body: 'Sharing tips on lush violet reverb tails!',
      category: 'Discussion',
      attachedTrackId: aliceTrack.id,
    }),
  });
  assert.equal(postCreate.status, 201);
  const { post: createdPost } = await postCreate.json();
  assert.equal(createdPost.authorUsername, 'Alice Star ✨');

  const postLike = await fetch(
    `${baseUrl}/api/posts/${createdPost.id}/like`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${bob.token}` },
    }
  );
  assert.equal(postLike.status, 200);
  assert.equal((await postLike.json()).post.likes, 1);

  const postComment = await fetch(
    `${baseUrl}/api/posts/${createdPost.id}/comments`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bob.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ body: 'Valhalla shimmer + chorus sounds celestial!' }),
    }
  );
  assert.equal(postComment.status, 200);
  assert.equal((await postComment.json()).post.comments.length, 1);

  // 8. Music Needed to Be Added API (requests, upvotes, fulfill)
  const reqCreate = await fetch(`${baseUrl}/api/requests`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bob.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Andromeda Lullaby',
      artist: 'Celestial Harpist',
      genre: 'Space Lofi',
      notes: 'Would love a harp ambient piece for late-night streams!',
    }),
  });
  assert.equal(reqCreate.status, 201);
  const { request: musicReq } = await reqCreate.json();
  assert.equal(musicReq.status, 'open');
  assert.equal(musicReq.upvotes, 1);

  const reqUpvote = await fetch(`${baseUrl}/api/requests/${musicReq.id}/upvote`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  assert.equal(reqUpvote.status, 200);
  assert.equal((await reqUpvote.json()).request.upvotes, 2);

  const reqFulfill = await fetch(`${baseUrl}/api/requests/${musicReq.id}/fulfill`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fulfilledTrackId: aliceTrack.id }),
  });
  assert.equal(reqFulfill.status, 200);
  const { request: fulfilledReq } = await reqFulfill.json();
  assert.equal(fulfilledReq.status, 'added');
  assert.equal(fulfilledReq.fulfilledTrackId, aliceTrack.id);

  // 9. Strict ownership for deletion: even collaborator Bob CANNOT delete Alice's uploaded track
  const forbiddenDel = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${bob.token}` },
  });
  assert.equal(forbiddenDel.status, 403);

  // Alice CAN delete her own upload, and playlists/semi-playlists clean up deleted track ID
  const ownerDel = await fetch(`${baseUrl}/api/tracks/${aliceTrack.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  assert.equal(ownerDel.status, 200);

  const plCheck = await (await fetch(`${baseUrl}/api/playlists`)).json();
  const updatedBobPl = plCheck.playlists.find((p) => p.id === bobPlaylist.id);
  assert.deepEqual(updatedBobPl.trackIds, [seedIds[2], seedIds[1], seedIds[0]]);

  // 10. Developer panel Backend Storage Space Left endpoint (/api/dev/storage)
  const unauthStorageRes = await fetch(`${baseUrl}/api/dev/storage`);
  assert.equal(unauthStorageRes.status, 403);

  const devStorageRes = await fetch(`${baseUrl}/api/dev/storage`, {
    headers: { 'X-Dev-Passcode': unitTestDevSecret },
  });
  assert.equal(devStorageRes.status, 200);
  const { stats: storageStats } = await devStorageRes.json();
  assert.equal(storageStats.mode, 'server');
  assert.ok(storageStats.remainingBytes > 0, 'Should report positive remaining space');
  assert.ok(storageStats.audioBytes > 0, 'Should count stored audio bytes');
  assert.ok(storageStats.coverBytes > 0, 'Should count stored playlist cover bytes');
  assert.ok(storageStats.estimatedSongsRemaining >= 0);

  // 11. MP3 encoder shrinks raw stereo PCM dramatically (>85% smaller than 16-bit WAV)
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const sampleRate = 44100;
  const durationSec = 2;
  const leftPcm = new Int16Array(sampleRate * durationSec);
  const rightPcm = new Int16Array(sampleRate * durationSec);
  for (let i = 0; i < leftPcm.length; i++) {
    leftPcm[i] = Math.round(Math.sin(i * 0.04) * 18000);
    rightPcm[i] = Math.round(Math.cos(i * 0.04) * 18000);
  }
  const rawWavSizeBytes = 44 + leftPcm.byteLength + rightPcm.byteLength;
  const mp3Encoder = new Mp3Encoder(2, sampleRate, 96);
  const partA = mp3Encoder.encodeBuffer(leftPcm, rightPcm);
  const partB = mp3Encoder.flush();
  const compressedMp3Bytes = partA.length + partB.length;
  assert.ok(compressedMp3Bytes > 0, 'Encoded MP3 should be non-empty');
  assert.ok(
    compressedMp3Bytes < rawWavSizeBytes * 0.2,
    `96 kbps MP3 (${compressedMp3Bytes}B) should be >80% smaller than raw stereo WAV (${rawWavSizeBytes}B)`
  );

  // 12. Developer passcode cryptographic verifier works accurately
  const testSalt = 'unit-test-salt';
  const testSecret = 'test-cosmic-secret-123';
  const testHash = crypto
    .createHash('sha256')
    .update(`${testSalt}:${testSecret}`)
    .digest('hex');
  assert.equal(verifyDevPasscodeServer(testSecret, testHash, testSalt), true);
  assert.equal(verifyDevPasscodeServer('wrong', testHash, testSalt), false);
});
