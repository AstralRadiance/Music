# Astral Radiance · Whimsical Galaxy Music Sanctuary

**Live GitHub Pages App:** [https://astralradiance.github.io/Music/](https://astralradiance.github.io/Music/)

A purple & blue whimsical galaxy music community web application where anyone can create an account, upload music files, discover tracks, rate uploads with likes & dislikes, build playlists, and moderate content via Developer Mode.

## Features

- **Open Freedom Accounts:** Anyone can sign up with complete freedom to choose their username and password (no forced email verification or rigid password rules; passwords are salted & cryptographically hashed).
- **Music File Uploads:** Upload MP3, WAV, FLAC, OGG, M4A, or AAC tracks with track title (*what the music is*), artist, cosmic genre, description, and optional custom cover artwork (or procedural ringed-planet galaxy art).
- **Uploader Attribution & Ownership:** Every track displays who uploaded it (`@username`), duration, and file format. Uploaders can delete **only** their own uploaded tracks.
- **Likes & Dislikes:** Interactive per-user like and dislike voting on every track and directly from the player bar.
- **Playlists & Cosmic Audio Player:** Create public or personal playlists, add/remove/reorder tracks, shuffle or loop playback, and enjoy a real-time Web Audio API purple/blue frequency visualizer.
- **Developer Moderation Mode:** Protected by a cryptographic salted SHA-256 hash so the repository owner can unlock Developer Mode and delete any music file or playlist on the page.

## Storage Modes

The app includes a 3-tier storage adapter (`src/services/storageAdapter.ts`):

1. **Supabase Cloud Mode (Global Shared Sync on GitHub Pages):**
   - Run [`supabase/schema.sql`](./supabase/schema.sql) in a free [Supabase](https://supabase.com) project's SQL Editor (creates tables, RPCs, and the `music-files` storage bucket).
   - Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Repository Settings → Secrets and variables → Actions → Variables** on GitHub (or connect directly via the in-app **Dev Mode → Supabase Cloud Sync** tab).
2. **Express Multi-User Server Mode:**
   - Run `npm run dev` (or `npm run build && npm start`) to launch the built-in Node/Express server (`server/index.js`) with shared disk uploads and REST endpoints.
3. **Instant Browser IndexedDB Fallback:**
   - Works out-of-the-box on static hosts with zero external setup, storing full binary audio blobs in IndexedDB alongside synthesized starter galaxy tracks.

## Local Development

```bash
npm install
npm run dev      # Starts unified Express + Vite server on http://0.0.0.0:3000
npm test         # Runs API & security unit/integration tests
npm run build    # Type-checks and builds static production bundle into dist/
```
