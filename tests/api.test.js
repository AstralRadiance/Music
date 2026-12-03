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
  server.keepAliveTimeout = 60000;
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

  // 10b. Developer Delete Account endpoint (DELETE /api/dev/users/:id)
  const charlieRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'charlie_temp', password: 'password123' }),
  });
  assert.equal(charlieRegRes.status, 201);
  const charlie = await charlieRegRes.json();

  const charlieForm = new FormData();
  charlieForm.append('title', 'Charlie Ephemeral Synth');
  charlieForm.append('artist', 'Charlie');
  charlieForm.append('genre', 'Ambient');
  charlieForm.append(
    'audio',
    new Blob([new Uint8Array(256)], { type: 'audio/mpeg' }),
    'charlie.mp3'
  );
  const charlieUpRes = await fetch(`${baseUrl}/api/tracks`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${charlie.token}` },
    body: charlieForm,
  });
  assert.equal(charlieUpRes.status, 201);
  const { track: charlieTrack } = await charlieUpRes.json();

  // Rejects unauthenticated or wrong dev passcode
  const unauthDelUser = await fetch(`${baseUrl}/api/dev/users/${charlie.user.id}`, {
    method: 'DELETE',
  });
  assert.equal(unauthDelUser.status, 403);

  const wrongPassDelUser = await fetch(`${baseUrl}/api/dev/users/${charlie.user.id}`, {
    method: 'DELETE',
    headers: { 'X-Dev-Passcode': 'wrong-passcode' },
  });
  assert.equal(wrongPassDelUser.status, 403);

  // Deletes account, revokes session, and removes uploaded tracks with valid dev passcode
  const okDelUser = await fetch(`${baseUrl}/api/dev/users/${charlie.user.id}`, {
    method: 'DELETE',
    headers: { 'X-Dev-Passcode': unitTestDevSecret },
  });
  assert.equal(okDelUser.status, 200);

  const usersAfterDel = await (
    await fetch(`${baseUrl}/api/dev/users`, {
      headers: { 'X-Dev-Passcode': unitTestDevSecret },
    })
  ).json();
  assert.equal(
    usersAfterDel.users.some((u) => u.id === charlie.user.id),
    false,
    'Deleted account should no longer appear in registered users'
  );

  const charlieMeAfterDel = await (
    await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${charlie.token}` },
    })
  ).json();
  assert.equal(charlieMeAfterDel.user, null, 'Deleted account session should be revoked');

  const tracksAfterUserDel = await (await fetch(`${baseUrl}/api/tracks`)).json();
  assert.equal(
    tracksAfterUserDel.tracks.some((t) => t.id === charlieTrack.id),
    false,
    'Deleted user tracks should be removed'
  );

  // Username is freed up for re-registration
  const charlieReReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'charlie_temp', password: 'password456' }),
  });
  assert.equal(charlieReReg.status, 201);
  const charlie2 = await charlieReReg.json();

  // 10c. Edit Track lower-rate audio recompression replacement & never-larger guard
  const uncompressedForm = new FormData();
  uncompressedForm.append('title', 'High Bitrate Nebula');
  uncompressedForm.append('artist', 'Charlie');
  uncompressedForm.append('genre', 'Cosmic Synthwave');
  uncompressedForm.append('duration', '180');
  uncompressedForm.append(
    'audio',
    new Blob([new Uint8Array(8192)], { type: 'audio/mpeg' }),
    'high_rate.mp3'
  );
  const highTrackRes = await fetch(`${baseUrl}/api/tracks`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${charlie2.token}` },
    body: uncompressedForm,
  });
  assert.equal(highTrackRes.status, 201);
  const { track: highTrack } = await highTrackRes.json();
  assert.equal(highTrack.fileSize, 8192);

  // Attempting to replace with an equal/larger file is rejected (400)
  const largerEditForm = new FormData();
  largerEditForm.append('title', 'High Bitrate Nebula');
  largerEditForm.append('artist', 'Charlie');
  largerEditForm.append('genre', 'Cosmic Synthwave');
  largerEditForm.append(
    'audio',
    new Blob([new Uint8Array(9000)], { type: 'audio/mpeg' }),
    'bigger.mp3'
  );
  const rejectLargerRes = await fetch(`${baseUrl}/api/tracks/${highTrack.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${charlie2.token}` },
    body: largerEditForm,
  });
  assert.equal(rejectLargerRes.status, 400);

  // Replacing via Edit menu with a smaller compressed MP3 succeeds and updates fileSize
  const smallerEditForm = new FormData();
  smallerEditForm.append('title', 'Compact Bitrate Nebula');
  smallerEditForm.append('artist', 'Charlie');
  smallerEditForm.append('genre', 'Cosmic Synthwave');
  smallerEditForm.append('duration', '180');
  smallerEditForm.append(
    'audio',
    new Blob([new Uint8Array(2048)], { type: 'audio/mpeg' }),
    'compact_96.mp3'
  );
  const okRecompressRes = await fetch(`${baseUrl}/api/tracks/${highTrack.id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${charlie2.token}` },
    body: smallerEditForm,
  });
  assert.equal(okRecompressRes.status, 200);
  const { track: shrunkTrack } = await okRecompressRes.json();
  assert.equal(shrunkTrack.title, 'Compact Bitrate Nebula');
  assert.equal(shrunkTrack.fileSize, 2048);
  assert.notEqual(shrunkTrack.audioUrl, highTrack.audioUrl);

  // 10d. Developer-only Global Stream exclusion (excludeFromGlobalStream)
  // Even the uploader cannot toggle excludeFromGlobalStream without Developer Mode passcode
  const nonDevExcludeRes = await fetch(`${baseUrl}/api/tracks/${shrunkTrack.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${charlie2.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: shrunkTrack.title,
      artist: shrunkTrack.artist,
      genre: shrunkTrack.genre,
      excludeFromGlobalStream: true,
    }),
  });
  assert.equal(nonDevExcludeRes.status, 403);

  // Developer Mode passcode CAN exclude track from Global Live Stream
  const devExcludeRes = await fetch(`${baseUrl}/api/tracks/${shrunkTrack.id}`, {
    method: 'PATCH',
    headers: {
      'X-Dev-Passcode': unitTestDevSecret,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: shrunkTrack.title,
      artist: shrunkTrack.artist,
      genre: shrunkTrack.genre,
      excludeFromGlobalStream: true,
    }),
  });
  assert.equal(devExcludeRes.status, 200);
  const { track: excludedTrack } = await devExcludeRes.json();
  assert.equal(excludedTrack.excludeFromGlobalStream, true);

  // Verify computeGlobalSyncedStreamState NEVER selects or queues excluded tracks across cycles
  const { computeGlobalSyncedStreamState } = await import(
    '../src/utils/galaxyStreamSync.ts'
  );
  const catalogRes = await (await fetch(`${baseUrl}/api/tracks`)).json();
  for (let step = 0; step < 200; step++) {
    const snap = computeGlobalSyncedStreamState(
      catalogRes.tracks,
      1_790_000_000_000 + step * 7_000
    );
    assert.ok(snap, 'Global stream should stay active while non-excluded tracks exist');
    assert.notEqual(
      snap.currentTrack.id,
      excludedTrack.id,
      'Excluded track must never play on Global Stream'
    );
    assert.equal(
      snap.upNextTracks.some((t) => t.id === excludedTrack.id),
      false,
      'Excluded track must never appear in Global Stream Up Next queue'
    );
  }
  assert.equal(
    computeGlobalSyncedStreamState(
      catalogRes.tracks.map((t) => ({ ...t, excludeFromGlobalStream: true })),
      1_790_000_000_000
    ),
    null,
    'Returns null cleanly when every track is excluded from Global Stream'
  );

  // 10e. Sub-Genre Tags upload, edit, normalization & filter organisation
  const {
    normalizeSubGenres,
    getSuggestedSubGenres,
    trackMatchesSubGenreFilter,
  } = await import('../src/utils/genreTaxonomy.ts');

  assert.deepEqual(
    normalizeSubGenres(['#Battle Theme', ' battle  theme ', 'Chiptune, #Chapter 2']),
    ['Battle Theme', 'Chiptune', 'Chapter 2']
  );
  const ostSuggestions = getSuggestedSubGenres('Deltarune', ['Secret Boss']);
  assert.equal(ostSuggestions[0], 'Secret Boss');
  assert.ok(ostSuggestions.includes('Battle Theme'));

  assert.equal(
    trackMatchesSubGenreFilter(['Battle Theme', 'Chapter 2'], ['battle theme'], 'any', false),
    true
  );
  assert.equal(
    trackMatchesSubGenreFilter(['Battle Theme'], ['Battle Theme', 'Chapter 2'], 'all', false),
    false
  );
  assert.equal(
    trackMatchesSubGenreFilter([], [], 'any', true),
    true
  );
  assert.equal(
    trackMatchesSubGenreFilter(['Outrun'], [], 'any', true),
    false
  );

  const subGenreUploadForm = new FormData();
  subGenreUploadForm.append('title', 'Rude Buster Remix');
  subGenreUploadForm.append('artist', 'Charlie');
  subGenreUploadForm.append('genre', 'Deltarune');
  subGenreUploadForm.append(
    'subGenres',
    JSON.stringify(['#Battle Theme', 'Chapter 1', 'battle theme'])
  );
  subGenreUploadForm.append('description', 'Energetic battle theme');
  subGenreUploadForm.append('duration', '95');
  subGenreUploadForm.append(
    'audio',
    new Blob([new Uint8Array(1024)], { type: 'audio/mpeg' }),
    'rude_buster.mp3'
  );
  const subGenreUploadRes = await fetch(`${baseUrl}/api/tracks`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${charlie2.token}` },
    body: subGenreUploadForm,
  });
  assert.equal(subGenreUploadRes.status, 201);
  const { track: taggedTrack } = await subGenreUploadRes.json();
  assert.deepEqual(taggedTrack.subGenres, ['Battle Theme', 'Chapter 1']);

  const subGenrePatchRes = await fetch(`${baseUrl}/api/tracks/${taggedTrack.id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${charlie2.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: taggedTrack.title,
      artist: taggedTrack.artist,
      genre: taggedTrack.genre,
      subGenres: ['Battle Theme', 'Boss Theme', 'Synth'],
    }),
  });
  assert.equal(subGenrePatchRes.status, 200);
  const { track: retaggedTrack } = await subGenrePatchRes.json();
  assert.deepEqual(retaggedTrack.subGenres, ['Battle Theme', 'Boss Theme', 'Synth']);

  // 10f. Multi-select mass edit across multiple tracks (Main Genre, Composer, Sub-Genres, Edit Permissions)
  const massTargets = [shrunkTrack, retaggedTrack];
  const massUpdatedTracks = await Promise.all(
    massTargets.map(async (t) => {
      const res = await fetch(`${baseUrl}/api/tracks/${t.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${charlie2.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: t.title,
          artist: 'Toby Fox',
          genre: 'Deltarune OST',
          subGenres: Array.from(new Set([...(t.subGenres || []), 'Chapter 2'])),
          description: t.description,
          allowedEditors: ['@bob_nebula'],
          allowAnyoneToEdit: false,
        }),
      });
      assert.equal(res.status, 200);
      const json = await res.json();
      return json.track;
    })
  );

  for (const ut of massUpdatedTracks) {
    assert.equal(ut.genre, 'Deltarune OST');
    assert.equal(ut.artist, 'Toby Fox');
    assert.ok(ut.subGenres.includes('Chapter 2'));
    assert.deepEqual(ut.allowedEditors, ['bob_nebula']);
    assert.equal(ut.allowAnyoneToEdit, false);
  }

  // Verify mass-granted collaborator (@bob) can now edit the mass-updated track's metadata
  const bobEditAfterMassRes = await fetch(
    `${baseUrl}/api/tracks/${massUpdatedTracks[0].id}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${bob.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: massUpdatedTracks[0].title,
        artist: 'Toby Fox & Bob',
        genre: 'Deltarune OST',
        subGenres: massUpdatedTracks[0].subGenres,
      }),
    }
  );
  assert.equal(bobEditAfterMassRes.status, 200);
  const { track: bobEditedTrack } = await bobEditAfterMassRes.json();
  assert.equal(bobEditedTrack.artist, 'Toby Fox & Bob');

  // 11. MP3 compression playability & audible-signal regression tests across all presets/rates
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const {
    pickEncoderSampleRate,
    validateEncodedMp3Bitstream,
    detectAudioContainer,
    stripMp3MetadataBloat,
    evaluateLowerRatePresetsForTrack,
  } = await import('../src/utils/audioCompressor.ts');

  // Verify evaluateLowerRatePresetsForTrack only enables strictly lower lossy bitrates
  {
    const at320 = evaluateLowerRatePresetsForTrack(7_200_000, 180); // ~320 kbps
    assert.equal(at320.currentKbps, 320);
    assert.equal(at320.alreadyAtMinimumRate, false);
    assert.equal(
      at320.options.find((o) => o.preset.id === 'high-128').isLowerThanCurrent,
      true
    );
    assert.equal(
      at320.options.find((o) => o.preset.id === 'compact-96').isLowerThanCurrent,
      true
    );
    assert.equal(
      at320.options.find((o) => o.preset.id === 'ultra-64').isLowerThanCurrent,
      true
    );

    const at96 = evaluateLowerRatePresetsForTrack(2_160_000, 180); // ~96 kbps
    assert.equal(at96.currentKbps, 96);
    assert.equal(at96.alreadyAtMinimumRate, false);
    assert.equal(
      at96.options.find((o) => o.preset.id === 'high-128').isLowerThanCurrent,
      false
    );
    assert.equal(
      at96.options.find((o) => o.preset.id === 'compact-96').isLowerThanCurrent,
      false
    );
    assert.equal(
      at96.options.find((o) => o.preset.id === 'ultra-64').isLowerThanCurrent,
      true
    );

    const at64 = evaluateLowerRatePresetsForTrack(1_440_000, 180); // ~64 kbps
    assert.equal(at64.currentKbps, 64);
    assert.equal(at64.alreadyAtMinimumRate, true);
    assert.equal(
      at64.options.find((o) => o.preset.id === 'ultra-64').isLowerThanCurrent,
      false
    );
  }

  // 11a. Regression guard: prove validator catches @breezystack/lamejs's broken internal
  // resampler when 44.1kHz stereo is passed at 96 kbps without pre-resampling to 32kHz
  {
    const brokenEnc = new Mp3Encoder(2, 44100, 96);
    const len = 44100 * 2;
    const l = new Int16Array(len);
    const r = new Int16Array(len);
    for (let i = 0; i < len; i++) {
      l[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / 44100) * 22000);
      r[i] = Math.round(Math.cos((2 * Math.PI * 554 * i) / 44100) * 22000);
    }
    const rawA = new Uint8Array(brokenEnc.encodeBuffer(l, r));
    const rawB = new Uint8Array(brokenEnc.flush());
    const mergedBroken = new Uint8Array(rawA.byteLength + rawB.byteLength);
    mergedBroken.set(rawA, 0);
    mergedBroken.set(rawB, rawA.byteLength);
    const brokenCheck = validateEncodedMp3Bitstream(mergedBroken, undefined, true);
    assert.equal(
      brokenCheck.valid,
      false,
      'Validator must reject silent MP3 frames produced by lamejs internal resampler bug'
    );
  }

  // 11b. Verify pickEncoderSampleRate + multi-chunk encoding produces intact, audible MP3s
  // across ALL presets (64, 96, 128 kbps), stereo & mono, and 48kHz/44.1kHz/32kHz/22.05kHz inputs
  for (const [channels, inputRate, kbps] of [
    [2, 48000, 64],
    [2, 44100, 64],
    [2, 48000, 96],
    [2, 44100, 96],
    [2, 32000, 96],
    [2, 48000, 128],
    [2, 44100, 128],
    [2, 22050, 96],
    [1, 48000, 96],
    [1, 44100, 64],
    [1, 44100, 128],
  ]) {
    const targetRate = pickEncoderSampleRate(inputRate, channels, kbps);
    const durationSec = 3;
    const totalSamples = targetRate * durationSec;
    const leftPcm = new Int16Array(totalSamples);
    const rightPcm = new Int16Array(totalSamples);
    for (let i = 0; i < totalSamples; i++) {
      const t = i / targetRate;
      leftPcm[i] = Math.round(
        (Math.sin(2 * Math.PI * 261.63 * t) * 0.45 +
          Math.sin(2 * Math.PI * 440 * t) * 0.4) *
          24000
      );
      rightPcm[i] = Math.round(
        (Math.sin(2 * Math.PI * 329.63 * t) * 0.45 +
          Math.sin(2 * Math.PI * 554.37 * t) * 0.4) *
          24000
      );
    }

    const enc = new Mp3Encoder(channels, targetRate, kbps);
    const parts = [];
    let byteCount = 0;
    const chunk = 1152 * 16;
    for (let off = 0; off < totalSamples; off += chunk) {
      const n = Math.min(chunk, totalSamples - off);
      const out =
        channels === 2
          ? enc.encodeBuffer(
              leftPcm.subarray(off, off + n),
              rightPcm.subarray(off, off + n)
            )
          : enc.encodeBuffer(leftPcm.subarray(off, off + n));
      if (out.length > 0) {
        const copy = new Uint8Array(out);
        parts.push(copy);
        byteCount += copy.byteLength;
      }
    }
    const tail = enc.flush();
    if (tail.length > 0) {
      const copy = new Uint8Array(tail);
      parts.push(copy);
      byteCount += copy.byteLength;
    }

    const merged = new Uint8Array(byteCount);
    let cursor = 0;
    for (const p of parts) {
      merged.set(p, cursor);
      cursor += p.byteLength;
    }

    const check = validateEncodedMp3Bitstream(merged, targetRate, true);
    assert.equal(
      check.valid,
      true,
      `Preset (${channels}ch, ${inputRate}->${targetRate}Hz, ${kbps}kbps) failed validation: ${check.reason}`
    );
    assert.equal(check.sampleRate, targetRate);
    assert.equal(check.hasAudiblePayload, true);

    if (channels === 2 && kbps === 96) {
      const rawWavSizeBytes = 44 + totalSamples * 4;
      assert.ok(
        merged.byteLength < rawWavSizeBytes * 0.25,
        `96 kbps stereo MP3 (${merged.byteLength}B) should shrink WAV (${rawWavSizeBytes}B) >75%`
      );
    }

    // Also verify detectAudioContainer + stripMp3MetadataBloat preserve valid MP3 frames
    // when wrapped in an ID3v2 header + zero padding + ID3v1 TAG trailer
    const fakeId3BodySize = 512;
    const id3Header = new Uint8Array(10 + fakeId3BodySize);
    id3Header.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x04, 0x00], 0);
    const zeroPad = new Uint8Array(64); // post-ID3 zero padding before first MPEG frame
    const id3v1Trailer = new Uint8Array(128);
    id3v1Trailer.set([0x54, 0x41, 0x47], 0); // "TAG"

    const bloated = new Uint8Array(
      id3Header.byteLength + zeroPad.byteLength + merged.byteLength + id3v1Trailer.byteLength
    );
    bloated.set(id3Header, 0);
    bloated.set(zeroPad, id3Header.byteLength);
    bloated.set(merged, id3Header.byteLength + zeroPad.byteLength);
    bloated.set(id3v1Trailer, id3Header.byteLength + zeroPad.byteLength + merged.byteLength);

    const container = detectAudioContainer(bloated, { name: 'song.mp3', type: 'audio/mpeg' });
    assert.equal(container.isGenuineMp3, true);

    const stripped = stripMp3MetadataBloat(bloated);
    assert.equal(stripped.byteLength, merged.byteLength);
    const strippedCheck = validateEncodedMp3Bitstream(stripped, targetRate, true);
    assert.equal(strippedCheck.valid, true);
  }

  // 11c. Verify misnamed converter files (.m4a and .webm named .mp3) are NOT treated as raw MP3s
  const fakeM4aAsMp3 = new Uint8Array([
    0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0xff, 0xfb, 0x90, 0x04,
  ]);
  const m4aDetected = detectAudioContainer(fakeM4aAsMp3, {
    name: 'youtube_rip.mp3',
    type: 'audio/mpeg',
  });
  assert.equal(m4aDetected.isGenuineMp3, false);
  assert.equal(m4aDetected.mime, 'audio/mp4');
  assert.equal(m4aDetected.ext, 'm4a');

  const fakeWebmAsMp3 = new Uint8Array([
    0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0xff, 0xfb, 0x90, 0x04,
  ]);
  const webmDetected = detectAudioContainer(fakeWebmAsMp3, {
    name: 'converter_download.mp3',
    type: 'audio/mpeg',
  });
  assert.equal(webmDetected.isGenuineMp3, false);
  assert.equal(webmDetected.mime, 'audio/webm');
  assert.equal(webmDetected.ext, 'webm');

  // 12. Developer passcode cryptographic verifier works accurately
  const testSalt = 'unit-test-salt';
  const testSecret = 'test-cosmic-secret-123';
  const testHash = crypto
    .createHash('sha256')
    .update(`${testSalt}:${testSecret}`)
    .digest('hex');
  assert.equal(verifyDevPasscodeServer(testSecret, testHash, testSalt), true);
  assert.equal(verifyDevPasscodeServer('wrong', testHash, testSalt), false);

  // 13. Patch Notes API (public read, Developer-protected publish & delete) + Built-in Patch Notes
  const { BUILT_IN_PATCH_NOTES } = await import(
    '../src/data/patchNotesHistory.ts'
  );
  assert.ok(
    Array.isArray(BUILT_IN_PATCH_NOTES) && BUILT_IN_PATCH_NOTES.length >= 14,
    'Should include built-in release history v1.0 through v2.3'
  );
  assert.equal(BUILT_IN_PATCH_NOTES[0].version, 'v2.3');

  const initPatchRes = await fetch(`${baseUrl}/api/patch-notes`);
  assert.equal(initPatchRes.status, 200);
  const initPatchData = await initPatchRes.json();
  assert.deepEqual(initPatchData.patchNotes, []);

  // Unauthorized publish rejected with 403
  const unauthPatchRes = await fetch(`${baseUrl}/api/patch-notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      version: 'v1.9',
      title: 'Unauthorized Release',
      summary: 'Should fail',
      changes: [{ category: 'feature', text: 'Nope' }],
    }),
  });
  assert.equal(unauthPatchRes.status, 403);

  // Authorized Developer publish succeeds
  const createPatchRes = await fetch(`${baseUrl}/api/patch-notes`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-Passcode': unitTestDevSecret,
    },
    body: JSON.stringify({
      version: 'v1.9',
      title: 'Supernova Acoustics Update',
      summary: 'Adds extra celestial reverb options.',
      highlights: ['Celestial Reverb', 'Studio Polish'],
      changes: [
        { category: 'feature', text: 'Added Supernova reverb toggle.' },
        { category: 'improvement', text: 'Smoother artist pill transitions.' },
      ],
      authorUsername: 'Astral Dev',
    }),
  });
  assert.equal(createPatchRes.status, 201);
  const { patchNote: createdNote } = await createPatchRes.json();
  assert.equal(createdNote.version, 'v1.9');
  assert.equal(createdNote.changes.length, 2);

  const afterCreatePatchRes = await fetch(`${baseUrl}/api/patch-notes`);
  const afterCreatePatchData = await afterCreatePatchRes.json();
  assert.equal(afterCreatePatchData.patchNotes.length, 1);
  assert.equal(afterCreatePatchData.patchNotes[0].id, createdNote.id);

  // Delete custom patch note as Developer
  const delPatchRes = await fetch(
    `${baseUrl}/api/patch-notes/${createdNote.id}`,
    {
      method: 'DELETE',
      headers: { 'X-Dev-Passcode': unitTestDevSecret },
    }
  );
  assert.equal(delPatchRes.status, 200);

  const afterDelPatchRes = await fetch(`${baseUrl}/api/patch-notes`);
  const afterDelPatchData = await afterDelPatchRes.json();
  assert.equal(afterDelPatchData.patchNotes.length, 0);

  // 14. Developer Global Stream Forced Queue API & Sync Engine
  const initStreamQueueRes = await fetch(`${baseUrl}/api/stream/queue`);
  assert.equal(initStreamQueueRes.status, 200);
  const { queue: initStreamQueue } = await initStreamQueueRes.json();
  assert.deepEqual(initStreamQueue.queueTrackIds, []);

  // Unauthorized queue update rejected with 403
  const unauthQueueRes = await fetch(`${baseUrl}/api/stream/queue`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      queueTrackIds: ['t-1', 't-2'],
      startedAtMs: 1000000,
    }),
  });
  assert.equal(unauthQueueRes.status, 403);

  // Authorized Developer queue update succeeds
  const setQueueRes = await fetch(`${baseUrl}/api/stream/queue`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-Passcode': unitTestDevSecret,
    },
    body: JSON.stringify({
      queueTrackIds: ['track-b', 'track-c'],
      startedAtMs: 500000,
      updatedBy: 'Astral Dev',
    }),
  });
  assert.equal(setQueueRes.status, 200);
  const { queue: savedQueue } = await setQueueRes.json();
  assert.deepEqual(savedQueue.queueTrackIds, ['track-b', 'track-c']);
  assert.equal(savedQueue.startedAtMs, 500000);
  assert.equal(savedQueue.updatedBy, 'Astral Dev');

  // Verify deterministic forced-queue Global Stream math
  const {
    buildForcePlayNowQueue,
    buildUpdatedUpcomingGlobalQueue,
  } = await import('../src/utils/galaxyStreamSync.ts');

  const mockTracks = [
    {
      id: 'track-a',
      title: 'Aurora Overture',
      artist: 'Nova',
      genre: 'Ambient',
      duration: 60,
      uploaderId: 'u1',
      uploaderUsername: 'nova',
      audioUrl: '/a.mp3',
      likesCount: 0,
      dislikesCount: 0,
      userVote: 0,
      createdAt: '2026-11-30T00:00:00Z',
    },
    {
      id: 'track-b',
      title: 'Nebula Waltz',
      artist: 'Lyra',
      genre: 'Synthwave',
      duration: 90,
      uploaderId: 'u1',
      uploaderUsername: 'nova',
      audioUrl: '/b.mp3',
      likesCount: 0,
      dislikesCount: 0,
      userVote: 0,
      createdAt: '2026-11-30T00:01:00Z',
    },
    {
      id: 'track-c',
      title: 'Starlight Finale',
      artist: 'Orion',
      genre: 'Electronic',
      duration: 120,
      uploaderId: 'u1',
      uploaderUsername: 'nova',
      audioUrl: '/c.mp3',
      likesCount: 0,
      dislikesCount: 0,
      userVote: 0,
      createdAt: '2026-11-30T00:02:00Z',
    },
  ];

  // Force track-c to play NOW while preserving upcoming forced tracks
  const forcedNow = buildForcePlayNowQueue('track-c', mockTracks, 1_000_000, {
    queueTrackIds: ['track-a', 'track-b'],
    startedAtMs: 990_000, // 10s into track-a, so track-b is upcoming
    updatedAt: '2026-11-30T00:00:00Z',
  });
  assert.deepEqual(forcedNow.queueTrackIds, ['track-c', 'track-b']);
  assert.equal(forcedNow.startedAtMs, 1_000_000);

  // Check snapshot 30s after force-play-now: should be 30s into track-c, with track-b queued +1
  const snapAt30s = computeGlobalSyncedStreamState(mockTracks, 1_030_000, {
    ...forcedNow,
    updatedAt: '2026-11-30T00:00:00Z',
  });
  assert.ok(snapAt30s);
  assert.equal(snapAt30s.currentTrack.id, 'track-c');
  assert.equal(Math.round(snapAt30s.offsetSec), 30);
  assert.equal(snapAt30s.isForcedNow, true);
  assert.equal(snapAt30s.upNextItems[0].track.id, 'track-b');
  assert.equal(snapAt30s.upNextItems[0].isForced, true);

  // Check snapshot 135s after force-play-now: track-c (120s) finished -> 15s into track-b!
  const snapAt135s = computeGlobalSyncedStreamState(mockTracks, 1_135_000, {
    ...forcedNow,
    updatedAt: '2026-11-30T00:00:00Z',
  });
  assert.ok(snapAt135s);
  assert.equal(snapAt135s.currentTrack.id, 'track-b');
  assert.equal(Math.round(snapAt135s.offsetSec), 15);
  assert.equal(snapAt135s.isForcedNow, true);

  // Check snapshot 250s after force-play-now (beyond 120+90=210s): seamlessly resumes automatic rotation
  const snapAfterQueue = computeGlobalSyncedStreamState(mockTracks, 1_250_000, {
    ...forcedNow,
    updatedAt: '2026-11-30T00:00:00Z',
  });
  assert.ok(snapAfterQueue);
  assert.equal(snapAfterQueue.isForcedNow, false);

  // Queueing a next song while automatic rotation is playing keeps current song at its live offset!
  const baseAutoSnap = computeGlobalSyncedStreamState(mockTracks, 2_000_000, null);
  assert.ok(baseAutoSnap);
  const queuedNext = buildUpdatedUpcomingGlobalQueue(
    (prev) => ['track-b', ...prev],
    mockTracks,
    2_000_000,
    null
  );
  const afterQueueNextSnap = computeGlobalSyncedStreamState(mockTracks, 2_000_000, {
    ...queuedNext,
    updatedAt: '2026-11-30T00:00:00Z',
  });
  assert.ok(afterQueueNextSnap);
  assert.equal(afterQueueNextSnap.currentTrack.id, baseAutoSnap.currentTrack.id);
  assert.equal(
    Math.round(afterQueueNextSnap.offsetSec),
    Math.round(baseAutoSnap.offsetSec)
  );
  assert.equal(afterQueueNextSnap.upNextItems[0].track.id, 'track-b');
  assert.equal(afterQueueNextSnap.upNextItems[0].isForced, true);

  // 15. User Profile Picture Upload, Cosmic Preset & Removal API
  const unauthAvatarRes = await fetch(`${baseUrl}/api/auth/avatar`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      avatarDataUrl: 'data:image/svg+xml;utf8,<svg></svg>',
    }),
  });
  assert.equal(unauthAvatarRes.status, 401);

  // Upload custom image file as Alice
  const avatarForm = new FormData();
  avatarForm.append(
    'avatar',
    new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x01, 0x02])], {
      type: 'image/webp',
    }),
    'alice-avatar.webp'
  );
  const uploadAvatarRes = await fetch(`${baseUrl}/api/auth/avatar`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${alice.token}` },
    body: avatarForm,
  });
  assert.equal(uploadAvatarRes.status, 200);
  const { user: aliceWithFileAvatar } = await uploadAvatarRes.json();
  assert.ok(
    aliceWithFileAvatar.avatarUrl &&
      aliceWithFileAvatar.avatarUrl.startsWith('./uploads/'),
    'Uploaded avatar should resolve to ./uploads/<file>'
  );

  // Public user avatars directory reflects Alice's avatar case-insensitively
  const publicAvatarsRes = await fetch(`${baseUrl}/api/users/avatars`);
  assert.equal(publicAvatarsRes.status, 200);
  const { avatars: publicAvatars1 } = await publicAvatarsRes.json();
  assert.equal(
    publicAvatars1['alice star ✨'],
    aliceWithFileAvatar.avatarUrl
  );

  // /api/auth/me also returns avatarUrl
  const meWithAvatarRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  const { user: meWithAvatar } = await meWithAvatarRes.json();
  assert.equal(meWithAvatar.avatarUrl, aliceWithFileAvatar.avatarUrl);

  // Switch Alice to a Cosmic Galaxy SVG Avatar preset (replaces uploaded file cleanly)
  const cosmicPresetUri =
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  const presetAvatarRes = await fetch(`${baseUrl}/api/auth/avatar`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ avatarDataUrl: cosmicPresetUri }),
  });
  assert.equal(presetAvatarRes.status, 200);
  const { user: aliceWithPreset } = await presetAvatarRes.json();
  assert.equal(aliceWithPreset.avatarUrl, cosmicPresetUri);

  // Remove Alice's custom profile picture -> reverts to undefined
  const removeAvatarRes = await fetch(`${baseUrl}/api/auth/avatar`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ removeAvatar: true }),
  });
  assert.equal(removeAvatarRes.status, 200);
  const { user: aliceRemovedAvatar } = await removeAvatarRes.json();
  assert.equal(aliceRemovedAvatar.avatarUrl, undefined);

  const publicAvatarsAfterRemoveRes = await fetch(`${baseUrl}/api/users/avatars`);
  const { avatars: publicAvatars2 } = await publicAvatarsAfterRemoveRes.json();
  assert.equal('alice star ✨' in publicAvatars2, false);

  // 16. v2.1 Stargazer Profiles, Cloud Favourites, Track Lyrics, Global Stream Hub & Utilities
  const {
    parseLyrics,
    findActiveLyricIndex,
    buildDeepLinkUrl,
    parseDeepLinkSearch,
  } = await import('../src/utils/lyricsAndShare.ts');
  const { computeStargazerStatsAndBadges } = await import(
    '../src/utils/cosmicBadges.ts'
  );
  const { detectDuplicateTracks } = await import(
    '../src/utils/audioCompressor.ts'
  );

  // 16a. .LRC timestamped & plain lyrics parser + active line lookup
  const parsedSynced = parseLyrics(
    '[ti:Nebula]\n[00:05.50] First starlight\n[00:12.00][00:24.25] Chorus in orbit'
  );
  assert.equal(parsedSynced.isSynced, true);
  assert.equal(parsedSynced.lines.length, 3);
  assert.equal(parsedSynced.lines[0].timeSec, 5.5);
  assert.equal(parsedSynced.lines[2].timeSec, 24.25);
  assert.equal(findActiveLyricIndex(parsedSynced.lines, 4.0), -1);
  assert.equal(findActiveLyricIndex(parsedSynced.lines, 6.0), 0);
  assert.equal(findActiveLyricIndex(parsedSynced.lines, 25.0), 2);

  // 16b. Deep-Link URL builder & parser
  const builtShare = buildDeepLinkUrl(
    { trackId: 'trk-99', timeSec: 42.8, username: '@alice' },
    'https://astralradiance.github.io/Music/'
  );
  const parsedDeep = parseDeepLinkSearch(new URL(builtShare).search);
  assert.ok(parsedDeep);
  assert.equal(parsedDeep.trackId, 'trk-99');
  assert.equal(parsedDeep.timeSec, 42);
  assert.equal(parsedDeep.username, 'alice');

  // 16c. Duplicate Song Detector
  const dupMatches = detectDuplicateTracks(
    { title: 'Aurora Overture (Official Audio)', artist: 'Nova', durationSec: 60 },
    [
      {
        id: 't1',
        title: 'Aurora Overture',
        artist: 'Nova',
        fileName: 'aurora.mp3',
        duration: 60,
        uploaderUsername: 'nova',
      },
    ]
  );
  assert.equal(dupMatches.length, 1);
  assert.equal(dupMatches[0].trackId, 't1');

  // 16d. Stargazer Profile Bio & Pinned Song + Cloud Favourites Sync
  const profileUpdateRes = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      bio: 'Synthwave explorer across Andromeda.',
      pinnedTrackId: 'track-star-1',
    }),
  });
  assert.equal(profileUpdateRes.status, 200);
  const { user: updatedAliceProfile } = await profileUpdateRes.json();
  assert.equal(updatedAliceProfile.bio, 'Synthwave explorer across Andromeda.');
  assert.equal(updatedAliceProfile.pinnedTrackId, 'track-star-1');

  const syncFavsRes = await fetch(`${baseUrl}/api/auth/favourites`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ favouriteTrackIds: ['fav-1', 'fav-2', 'fav-1'] }),
  });
  assert.equal(syncFavsRes.status, 200);
  const { favouriteTrackIds: syncedFavs } = await syncFavsRes.json();
  assert.deepEqual(syncedFavs, ['fav-1', 'fav-2']);

  const pubProfilesRes = await fetch(`${baseUrl}/api/users/profiles`);
  assert.equal(pubProfilesRes.status, 200);
  const { profiles: pubProfiles } = await pubProfilesRes.json();
  const alicePub = pubProfiles.find((p) => p.id === alice.user.id);
  assert.ok(alicePub);
  assert.equal(alicePub.bio, 'Synthwave explorer across Andromeda.');
  assert.equal(alicePub.pinnedTrackId, 'track-star-1');

  // 16e. Track Upload & Update with Lyrics + Unlockable Cosmic Badges
  const lyricUploadForm = new FormData();
  lyricUploadForm.append('title', 'Celestial Karaoke');
  lyricUploadForm.append('artist', 'Alice Star');
  lyricUploadForm.append('genre', 'Cosmic Synthwave');
  lyricUploadForm.append('lyrics', '[00:01.00] Singing among nebulae');
  lyricUploadForm.append('duration', '18');
  lyricUploadForm.append(
    'audio',
    new Blob([new Uint8Array([0xff, 0xfb, 0x90, 0x64])], { type: 'audio/mpeg' }),
    'karaoke.mp3'
  );
  const lyricTrackRes = await fetch(`${baseUrl}/api/tracks`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${alice.token}` },
    body: lyricUploadForm,
  });
  assert.equal(lyricTrackRes.status, 201);
  const { track: lyricTrack } = await lyricTrackRes.json();
  assert.equal(lyricTrack.lyrics, '[00:01.00] Singing among nebulae');

  const badgeCheck = computeStargazerStatsAndBadges({
    username: alice.user.username,
    tracks: [lyricTrack],
    playlists: [],
    communityPosts: [],
    musicRequests: [],
    profile: { bio: alicePub.bio, pinnedTrackId: alicePub.pinnedTrackId },
  });
  assert.ok(
    badgeCheck.badges.some((b) => b.id === 'first-transmission'),
    'Should unlock First Transmission'
  );
  assert.ok(
    badgeCheck.badges.some((b) => b.id === 'lyric-scribe'),
    'Should unlock Lyric Scribe'
  );
  assert.ok(
    badgeCheck.badges.some((b) => b.id === 'signature-star'),
    'Should unlock Signature Star'
  );

  // 16f. Global Stream Hub: Presence Heartbeat, Live Chat, Reactions & Democracy Vote Promotion
  const hbRes = await fetch(`${baseUrl}/api/stream/heartbeat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ clientId: 'sg-test-alice', tunedIn: true }),
  });
  assert.equal(hbRes.status, 200);
  const { hub: hubAfterHb } = await hbRes.json();
  assert.equal(hubAfterHb.activeListeners.length, 1);
  assert.equal(hubAfterHb.activeListeners[0].tunedIn, true);

  const chatRes = await fetch(`${baseUrl}/api/stream/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      clientId: 'sg-test-alice',
      body: 'Loving this cosmic synthwave set!',
    }),
  });
  assert.equal(chatRes.status, 201);
  const { hub: hubAfterChat } = await chatRes.json();
  assert.equal(hubAfterChat.chatMessages.length, 1);
  assert.equal(
    hubAfterChat.chatMessages[0].body,
    'Loving this cosmic synthwave set!'
  );

  const rxnRes = await fetch(`${baseUrl}/api/stream/reaction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: 'sg-test-alice',
      emoji: '🪐',
      username: 'Alice',
    }),
  });
  assert.equal(rxnRes.status, 200);
  const { hub: hubAfterRxn } = await rxnRes.json();
  assert.equal(hubAfterRxn.recentReactions.length, 1);
  assert.equal(hubAfterRxn.recentReactions[0].emoji, '🪐');

  // Democracy Vote + Auto-Promote Winner
  const voteRes = await fetch(`${baseUrl}/api/stream/vote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: 'sg-test-alice',
      roundKey: 'round:7:track-a',
      trackId: lyricTrack.id,
    }),
  });
  assert.equal(voteRes.status, 200);
  const { hub: hubAfterVote } = await voteRes.json();
  assert.equal(hubAfterVote.nextSongVotes['sg-test-alice'], lyricTrack.id);

  const promoteRes = await fetch(`${baseUrl}/api/stream/promote-winner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      roundKey: 'round:7:track-a',
      currentTrackId: 'track-a',
      currentStartedAtMs: 777000,
      candidateIds: ['track-b', lyricTrack.id],
    }),
  });
  assert.equal(promoteRes.status, 200);
  const { hub: hubAfterPromote } = await promoteRes.json();
  assert.deepEqual(hubAfterPromote.queueTrackIds, ['track-a', lyricTrack.id]);
  assert.equal(hubAfterPromote.updatedBy, 'Community Vote');

  // 14. v2.2 Ephemeral Constellation Listening Rooms + ?room=... Deep Links + Trial 5 Harmonic DJ Flow
  const {
    buildDeepLinkUrl: buildLinkV22,
    parseDeepLinkSearch: parseLinkV22,
  } = await import('../src/utils/lyricsAndShare.ts');
  const { computeConstellationRoomSnapshot } = await import(
    '../src/utils/galaxyStreamSync.ts'
  );
  const {
    analyzePcmForBpmKeyEnergy,
    sortTracksByHarmonicFlow,
  } = await import('../src/utils/harmonicAnalyzer.ts');

  const roomShareUrl = buildLinkV22(
    { roomSlug: 'LoFi Observatory!!' },
    'https://astralradiance.github.io/Music/'
  );
  assert.equal(
    roomShareUrl,
    'https://astralradiance.github.io/Music/?room=lofi-observatory'
  );
  const parsedRoomLink = parseLinkV22('?room=lofi-observatory');
  assert.equal(parsedRoomLink?.roomSlug, 'lofi-observatory');

  // Create passcode-protected Constellation Room
  const createRoomRes = await fetch(`${baseUrl}/api/rooms`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${alice.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      slug: 'Midnight Study Nebula',
      name: 'Midnight Study Nebula',
      vibeTag: 'Study Nebula',
      isPrivate: false,
      accessCode: 'starlight7',
      allowGuestDj: false,
      clientId: 'sg-host-alice',
      queueTrackIds: [lyricTrack.id],
      startedAtMs: 1_800_000_000_000,
    }),
  });
  assert.equal(createRoomRes.status, 201);
  const { room: createdRoom } = await createRoomRes.json();
  assert.equal(createdRoom.slug, 'midnight-study-nebula');
  assert.equal(createdRoom.hasAccessCode, true);
  assert.equal(createdRoom.hostUsername, alice.user.username);

  // Public room directory lists public rooms without leaking accessCode
  const listRoomsRes = await fetch(`${baseUrl}/api/rooms`);
  assert.equal(listRoomsRes.status, 200);
  const { rooms: publicRooms } = await listRoomsRes.json();
  assert.equal(publicRooms.length, 1);
  assert.equal(publicRooms[0].slug, 'midnight-study-nebula');
  assert.equal(publicRooms[0].accessCode, undefined);

  // Joining without passcode returns PASSCODE_REQUIRED
  const joinNoCodeRes = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula/heartbeat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'sg-guest-bob',
        guestName: 'Bob',
        tunedIn: true,
      }),
    }
  );
  assert.equal(joinNoCodeRes.status, 403);
  const joinNoCodeBody = await joinNoCodeRes.json();
  assert.ok(String(joinNoCodeBody.error).startsWith('PASSCODE_REQUIRED:'));

  // Joining with valid passcode succeeds
  const joinWithCodeRes = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula/heartbeat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'sg-guest-bob',
        guestName: 'Bob',
        accessCode: 'starlight7',
        tunedIn: true,
      }),
    }
  );
  assert.equal(joinWithCodeRes.status, 200);
  const { room: joinedRoom } = await joinWithCodeRes.json();
  assert.equal(joinedRoom.listenerCount, 2);

  // Guest cannot hijack playback when allowGuestDj is false, but Host can pause/update
  const guestBlockedPlayback = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula/playback`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'sg-guest-bob',
        accessCode: 'starlight7',
        isPaused: true,
        pausedOffsetSec: 18,
      }),
    }
  );
  assert.equal(guestBlockedPlayback.status, 403);

  const hostPauseRes = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula/playback`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${alice.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clientId: 'sg-host-alice',
        isPaused: true,
        pausedOffsetSec: 11.5,
      }),
    }
  );
  assert.equal(hostPauseRes.status, 200);
  const { room: pausedRoom } = await hostPauseRes.json();
  assert.equal(pausedRoom.isPaused, true);
  const roomSnap = computeConstellationRoomSnapshot(
    [lyricTrack],
    pausedRoom,
    1_800_000_090_000
  );
  assert.equal(roomSnap?.currentTrack.id, lyricTrack.id);
  assert.equal(roomSnap?.offsetSec, 11.5);

  // Room chat & floating reaction
  const roomChatRes = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula/chat`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'sg-guest-bob',
        guestName: 'Bob',
        accessCode: 'starlight7',
        body: 'Synced in the study nebula!',
      }),
    }
  );
  assert.equal(roomChatRes.status, 201);
  const { room: chattedRoom } = await roomChatRes.json();
  assert.equal(chattedRoom.chatMessages.length, 1);
  assert.equal(chattedRoom.chatMessages[0].body, 'Synced in the study nebula!');

  const roomRxnRes = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula/reaction`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: 'sg-guest-bob',
        username: 'Bob',
        accessCode: 'starlight7',
        emoji: '✨',
      }),
    }
  );
  assert.equal(roomRxnRes.status, 200);
  const { room: reactedRoom } = await roomRxnRes.json();
  assert.equal(reactedRoom.recentReactions.length, 1);

  // Host dissolves room -> zero residual rooms
  const dissolveRes = await fetch(
    `${baseUrl}/api/rooms/midnight-study-nebula`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${alice.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ clientId: 'sg-host-alice' }),
    }
  );
  assert.equal(dissolveRes.status, 200);
  const listAfterDissolve = await (await fetch(`${baseUrl}/api/rooms`)).json();
  assert.equal(listAfterDissolve.rooms.length, 0);

  // Trial 5: Synthetic 120 BPM (2 Hz pulses) 440 Hz A-minor triad PCM analysis + Harmonic DJ ordering
  const sr = 8000;
  const synthSamples = new Float32Array(sr * 10);
  for (let i = 0; i < synthSamples.length; i++) {
    const tSec = i / sr;
    const beatPhase = (tSec * 2) % 1; // 2 beats/sec = 120 BPM
    const env = Math.exp(-beatPhase * 6);
    const tone =
      0.55 * Math.sin(2 * Math.PI * 220 * tSec) +
      0.3 * Math.sin(2 * Math.PI * 261.63 * tSec) +
      0.25 * Math.sin(2 * Math.PI * 329.63 * tSec);
    synthSamples[i] = env * tone;
  }
  const detectedSig = analyzePcmForBpmKeyEnergy(synthSamples, sr);
  assert.ok(
    Math.abs(detectedSig.bpm - 120) <= 4,
    `Expected ~120 BPM, got ${detectedSig.bpm}`
  );
  assert.ok(/^\d{1,2}[AB]$/.test(detectedSig.camelot));

  const mockAnchor = { ...lyricTrack, id: 'anchor-8a' };
  const mockClashing = { ...lyricTrack, id: 'clash-2b' };
  const mockCompatible = { ...lyricTrack, id: 'match-9a' };
  const orderedDj = sortTracksByHarmonicFlow(
    [mockClashing, mockCompatible],
    {
      'anchor-8a': {
        bpm: 120,
        keyName: 'A Minor',
        shortKey: 'Am',
        camelot: '8A',
        energy: 'groove',
      },
      'clash-2b': {
        bpm: 162,
        keyName: 'F# Major',
        shortKey: 'F#',
        camelot: '2B',
        energy: 'high',
      },
      'match-9a': {
        bpm: 122,
        keyName: 'E Minor',
        shortKey: 'Em',
        camelot: '9A',
        energy: 'groove',
      },
    },
    mockAnchor
  );
  assert.equal(
    orderedDj[0].id,
    'match-9a',
    'Harmonic DJ Flow prioritizes adjacent Camelot key (8A -> 9A) and matching BPM over clashing key/tempo'
  );

  // ================= v2.3 VERIFICATION: FIREFLY THEME, PATCH NOTE DATES & CHRONOLOGICAL SORT, OBSERVATORY DEFAULT & BIO PAGINATION =================
  const {
    SANCTUARY_THEMES,
    getSanctuaryPalette,
  } = await import('../src/utils/sanctuaryTheme.ts');
  const fireflyTheme = SANCTUARY_THEMES.find(
    (th) => th.id === 'firefly-starlight'
  );
  assert.ok(fireflyTheme, 'Firefly (HSR) Sanctuary Theme must be registered');
  assert.ok(
    fireflyTheme.name.toLowerCase().includes('firefly'),
    'Firefly theme name should reference Firefly'
  );
  assert.deepEqual(
    getSanctuaryPalette('firefly-starlight').swatches,
    ['#2dd4bf', '#fbbf24', '#f8fafc'],
    'Firefly palette swatches should include seafoam-teal, solar amber-gold, and silver-pearl'
  );

  const {
    BUILT_IN_PATCH_NOTES: v23PatchNotes,
    LATEST_APP_VERSION,
    mergeAndSortPatchNotes,
    formatPatchNoteDate,
  } = await import('../src/data/patchNotesHistory.ts');
  assert.equal(LATEST_APP_VERSION, 'v2.3');
  assert.equal(v23PatchNotes[0].version, 'v2.3');

  // Every built-in note must be ordered strictly newest -> oldest and have real Nov 30 - Dec 3, 2026 UTC dates
  for (let i = 0; i < v23PatchNotes.length; i++) {
    const ts = Date.parse(v23PatchNotes[i].releasedAt);
    assert.ok(Number.isFinite(ts), 'Valid ISO timestamp on built-in patch note');
    assert.ok(
      ts >= Date.parse('2026-11-30T00:00:00.000Z'),
      `${v23PatchNotes[i].version} must not predate Nov 30, 2026 launch`
    );
    if (i > 0) {
      const prevTs = Date.parse(v23PatchNotes[i - 1].releasedAt);
      assert.ok(
        prevTs > ts,
        `Expected ${v23PatchNotes[i - 1].version} to be newer than ${v23PatchNotes[i].version}`
      );
    }
  }

  // Custom DB dev note interleaves chronologically rather than pinning above newer releases
  const midReleaseCustomNote = {
    id: 'custom-dev-note-dec2',
    version: '(Dev Note)',
    title: 'Mid-day note',
    summary: '',
    highlights: [],
    changes: [{ category: 'developer', text: 'Checking crossfade' }],
    authorUsername: 'Developer',
    releasedAt: '2026-12-02T23:03:00.950Z',
  };
  const mergedTimeline = mergeAndSortPatchNotes([midReleaseCustomNote]);
  assert.equal(mergedTimeline[0].version, 'v2.3');
  assert.equal(mergedTimeline[1].version, 'v2.2');
  assert.equal(mergedTimeline[2].id, 'custom-dev-note-dec2');
  assert.equal(mergedTimeline[3].version, 'v2.1');
  assert.ok(
    formatPatchNoteDate('2026-12-02T23:55:20.000Z').includes('Dec 2, 2026') &&
      formatPatchNoteDate('2026-12-02T23:55:20.000Z').includes('23:55 UTC')
  );

  // Verify ObservatoryModal defaults showLyrics to false and StargazerProfileModal paginates uploads
  const observatorySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ObservatoryModal.tsx'),
    'utf8'
  );
  assert.ok(
    observatorySrc.includes('useState(false)') &&
      !observatorySrc.includes('const [showLyrics, setShowLyrics] = useState(true)'),
    'ObservatoryModal must default showLyrics to false'
  );

  const profileModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StargazerProfileModal.tsx'),
    'utf8'
  );
  assert.ok(
    profileModalSrc.includes('UPLOADS_PER_PAGE') &&
      profileModalSrc.includes('totalUploadPages') &&
      profileModalSrc.includes('setUploadsPage'),
    'StargazerProfileModal must paginate Uploaded Songs'
  );

  const galaxyStreamsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/GalaxyStreamsView.tsx'),
    'utf8'
  );
  const roomsIdx = galaxyStreamsSrc.indexOf('<ConstellationRoomsSection');
  const devDirectorIdx = galaxyStreamsSrc.indexOf(
    'Developer Global Stream Queue & Rotation Director'
  );
  assert.ok(
    roomsIdx > -1 && devDirectorIdx > roomsIdx,
    'Developer Global Stream box must render below Custom Constellation Listening Rooms'
  );

  // Verify Scarlet & Violet, Phainon & Mydei (HSR), and Wicked (Pink+Green+Black) themes + legacy migration
  const scarletVioletTheme = SANCTUARY_THEMES.find(
    (th) => th.id === 'scarlet-violet'
  );
  assert.ok(scarletVioletTheme, 'Scarlet & Violet theme must be registered');
  assert.equal(getSanctuaryPalette('crimson-supernova').id, 'scarlet-violet');

  const phainonMydeiTheme = SANCTUARY_THEMES.find(
    (th) => th.id === 'phainon-mydei'
  );
  assert.ok(
    phainonMydeiTheme &&
      phainonMydeiTheme.name.includes('Phainon') &&
      phainonMydeiTheme.name.includes('Mydei') &&
      phainonMydeiTheme.badge === 'HSR',
    'Phainon & Mydei HSR theme must replace Golden Eclipse'
  );
  assert.equal(getSanctuaryPalette('golden-eclipse').id, 'phainon-mydei');

  const wickedTheme = SANCTUARY_THEMES.find(
    (th) => th.id === 'wicked-spellbound'
  );
  assert.ok(
    wickedTheme &&
      wickedTheme.name.includes('Wicked') &&
      wickedTheme.badge === 'WICKED',
    'Wicked pink+green+black theme must replace Emerald Aurora'
  );
  assert.deepEqual(wickedTheme.swatches, ['#ec4899', '#10b981', '#050507']);
  assert.equal(getSanctuaryPalette('emerald-aurora').id, 'wicked-spellbound');

  // Verify "Trial" label removed from Auto-BPM & Key UI buttons
  const navbarSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/Navbar.tsx'),
    'utf8'
  );
  const queueDrawerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/QueueDrawer.tsx'),
    'utf8'
  );
  assert.ok(
    navbarSrc.includes('Auto-BPM &amp; Key') &&
      !navbarSrc.includes('Trial 5 · Auto-BPM'),
    'Navbar Auto-BPM & Key button must not include Trial label'
  );
  assert.ok(
    queueDrawerSrc.includes('Auto-BPM, Key &amp; Harmonic DJ') &&
      !queueDrawerSrc.includes('Trial: Auto-BPM') &&
      !queueDrawerSrc.includes('Trial ON'),
    'QueueDrawer Auto-BPM & Key toggle must not include Trial label'
  );

  // ================= DEV PANEL USER BIOS, ACCOUNT-LINKED DEV MODE, PASSWORD CHANGE & 5-STEP SELF-DELETE =================
  {
    const regDev = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'dev_account_sync', password: 'initial-dev-pw' }),
  });
  assert.equal(regDev.status, 201);
  const devSessionDevice1 = await regDev.json();
  assert.equal(devSessionDevice1.user.isDeveloper, false);

  const regOther = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'stargazer_bio_tester', password: 'old-password-123' }),
  });
  assert.equal(regOther.status, 201);
  const otherSession1 = await regOther.json();

  // Set a bio on stargazer_bio_tester
  const bioRes = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherSession1.token}`,
    },
    body: JSON.stringify({
      bio: 'Ambient space-pop composer & midnight stargazer across Orion.',
    }),
  });
  assert.equal(bioRes.status, 200);

  // 2. Account-dependent Developer Mode: unauthenticated & wrong passcode fail; right passcode persists on account
  const unauthDevMode = await fetch(`${baseUrl}/api/auth/dev-mode`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enable: true, devPasscode: unitTestDevSecret }),
  });
  assert.equal(unauthDevMode.status, 401);

  const wrongDevMode = await fetch(`${baseUrl}/api/auth/dev-mode`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${devSessionDevice1.token}`,
    },
    body: JSON.stringify({ enable: true, devPasscode: 'wrong-passcode' }),
  });
  assert.equal(wrongDevMode.status, 403);

  const enableDevMode = await fetch(`${baseUrl}/api/auth/dev-mode`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${devSessionDevice1.token}`,
    },
    body: JSON.stringify({ enable: true, devPasscode: unitTestDevSecret }),
  });
  assert.equal(enableDevMode.status, 200);
  const enabledData = await enableDevMode.json();
  assert.equal(enabledData.user.isDeveloper, true);

  // Simulate logging into the SAME account on a brand-new second device (no X-Dev-Passcode anywhere!)
  const loginDevice2 = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'dev_account_sync', password: 'initial-dev-pw' }),
  });
  assert.equal(loginDevice2.status, 200);
  const devSessionDevice2 = await loginDevice2.json();
  assert.equal(
    devSessionDevice2.user.isDeveloper,
    true,
    'Logging into the account on a second device must automatically restore isDeveloper=true'
  );

  // Verify GET /api/auth/me also preserves isDeveloper=true
  const meDevice2 = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${devSessionDevice2.token}` },
  });
  assert.equal(meDevice2.status, 200);
  const meDevice2Data = await meDevice2.json();
  assert.equal(meDevice2Data.user.isDeveloper, true);

  // Verify Device 2 can inspect all registered users AND see existing user bios WITHOUT X-Dev-Passcode header!
  const devUsersFromDevice2 = await fetch(`${baseUrl}/api/dev/users`, {
    headers: { Authorization: `Bearer ${devSessionDevice2.token}` },
  });
  assert.equal(devUsersFromDevice2.status, 200);
  const devUsersPayload = await devUsersFromDevice2.json();
  const bioTesterInDevPanel = devUsersPayload.users.find(
    (u) => u.username === 'stargazer_bio_tester'
  );
  assert.ok(bioTesterInDevPanel, 'Registered user must appear in Dev Panel');
  assert.equal(
    bioTesterInDevPanel.bio,
    'Ambient space-pop composer & midnight stargazer across Orion.',
    'Dev Panel user list must include existing user bios'
  );

  // Verify Device 2 can also read storage stats & manage Global Stream queue WITHOUT X-Dev-Passcode
  const devStorageFromDevice2 = await fetch(`${baseUrl}/api/dev/storage`, {
    headers: { Authorization: `Bearer ${devSessionDevice2.token}` },
  });
  assert.equal(devStorageFromDevice2.status, 200);

  // Verify a non-developer account CANNOT access dev endpoints with its Bearer token
  const nonDevAttempt = await fetch(`${baseUrl}/api/dev/users`, {
    headers: { Authorization: `Bearer ${otherSession1.token}` },
  });
  assert.equal(nonDevAttempt.status, 403);

  // Verify removing Dev Mode from the account revokes cross-device Dev access immediately
  const disableDevMode = await fetch(`${baseUrl}/api/auth/dev-mode`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${devSessionDevice2.token}`,
    },
    body: JSON.stringify({ enable: false }),
  });
  assert.equal(disableDevMode.status, 200);
  const disabledData = await disableDevMode.json();
  assert.equal(disabledData.user.isDeveloper, false);

  const afterRevokeAttempt = await fetch(`${baseUrl}/api/dev/users`, {
    headers: { Authorization: `Bearer ${devSessionDevice1.token}` },
  });
  assert.equal(afterRevokeAttempt.status, 403);

  // 3. Password change: create a second session on stargazer_bio_tester, verify wrong current password fails, then update password
  const otherLoginSecondDevice = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'stargazer_bio_tester',
      password: 'old-password-123',
    }),
  });
  assert.equal(otherLoginSecondDevice.status, 200);
  const otherSession2 = await otherLoginSecondDevice.json();

  const badCurrentPw = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherSession1.token}`,
    },
    body: JSON.stringify({
      currentPassword: 'wrong-old-password',
      newPassword: 'brand-new-cosmic-password!',
    }),
  });
  assert.equal(badCurrentPw.status, 403);

  const emptyNewPw = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherSession1.token}`,
    },
    body: JSON.stringify({
      currentPassword: 'old-password-123',
      newPassword: '',
    }),
  });
  assert.equal(emptyNewPw.status, 400);

  const okPwChange = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${otherSession1.token}`,
    },
    body: JSON.stringify({
      currentPassword: 'old-password-123',
      newPassword: 'brand-new-cosmic-password!',
    }),
  });
  assert.equal(okPwChange.status, 200);

  // Old password no longer logs in; new password logs in; active session stays valid while other sessions are revoked
  const loginWithOldPw = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'stargazer_bio_tester',
      password: 'old-password-123',
    }),
  });
  assert.equal(loginWithOldPw.status, 401);

  const activeSessionStillValid = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${otherSession1.token}` },
  });
  assert.equal(activeSessionStillValid.status, 200);

  const otherOldSessionRevoked = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${otherSession2.token}` },
  });
  const otherOldMe = await otherOldSessionRevoked.json();
  assert.equal(otherOldMe.user, null);

  const loginWithNewPw = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'stargazer_bio_tester',
      password: 'brand-new-cosmic-password!',
    }),
  });
  assert.equal(loginWithNewPw.status, 200);
  const refreshedOtherSession = await loginWithNewPw.json();

  // 4. Manual self-service account deletion + UI verification of 5 separate confirmations at bottom of own bio
  const postCreate = await fetch(`${baseUrl}/api/posts`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${refreshedOtherSession.token}`,
    },
    body: JSON.stringify({
      title: 'Ephemeral Cosmic Note',
      body: 'Testing cascade purge on manual self-delete!',
      category: 'General',
    }),
  });
  assert.equal(postCreate.status, 201);
  const createdPost = (await postCreate.json()).post;

  const unauthSelfDelete = await fetch(`${baseUrl}/api/auth/account`, {
    method: 'DELETE',
  });
  assert.equal(unauthSelfDelete.status, 401);

  const selfDeleteRes = await fetch(`${baseUrl}/api/auth/account`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${refreshedOtherSession.token}` },
  });
  assert.equal(selfDeleteRes.status, 200);
  const selfDeleteBody = await selfDeleteRes.json();
  assert.equal(selfDeleteBody.deletedUsername, 'stargazer_bio_tester');

  const loginAfterDelete = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'stargazer_bio_tester',
      password: 'brand-new-cosmic-password!',
    }),
  });
  assert.equal(loginAfterDelete.status, 401);

  const postsAfterDelete = await (await fetch(`${baseUrl}/api/posts`)).json();
  assert.ok(
    !postsAfterDelete.posts.some((p) => p.id === createdPost.id),
    'Self-deleting an account must also purge its authored posts'
  );

  // Verify DevModeModal renders User Bio inspection block and StargazerProfileModal has 5 separate confirmations at bottom of own bio
  const devModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/DevModeModal.tsx'),
    'utf8'
  );
  assert.ok(
    devModalSrc.includes('User Bio') && devModalSrc.includes('resolveUserBio'),
    'DevModeModal must render existing user bios in the Registered Users tab'
  );

  const profileModalSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StargazerProfileModal.tsx'),
    'utf8'
  );
  for (const label of [
    'Confirmation 1 of 5',
    'Confirmation 2 of 5',
    'Confirmation 3 of 5',
    'Confirmation 4 of 5',
    'Final Confirmation (5 of 5)',
  ]) {
    assert.ok(
      profileModalSrc.includes(label),
      `StargazerProfileModal must include separate confirmation prompt "${label}"`
    );
  }
  const uploadsSectionIdx = profileModalSrc.indexOf('<span>Uploaded Songs (');
  const manualDeleteIdx = profileModalSrc.indexOf('<span>Manual Account Deletion</span>');
  assert.ok(
    uploadsSectionIdx > -1 && manualDeleteIdx > uploadsSectionIdx,
    'Manual Account Deletion must appear at the bottom of your own bio below Uploaded Songs & Playlists'
  );
  }
});

