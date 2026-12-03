import type { PatchNoteEntry } from '../types';

export const BUILT_IN_PATCH_NOTES: PatchNoteEntry[] = [
  {
    id: 'builtin-v2-3',
    version: 'v2.3',
    title:
      "Interface & Compact Dropdown Overhaul, Firefly Sanctuary Theme, Profile Song Pagination, Observatory Default & Accurate Release Dates",
    summary:
      "Streamlines interface layouts and dropdown menus across desktop and mobile so panels stay compact and organized, adds the Firefly · Dream's Edge (Honkai: Star Rail) Sanctuary Theme, adds pagination to Uploaded Songs inside Stargazer Bio profiles, defaults Observatory Mode lyrics to closed on entry, and restores accurate UTC release dates and chronological ordering across all Patch Notes.",
    highlights: [
      'Compact Menus & Feed Layout',
      "Firefly (HSR) Theme",
      'Bio Uploads Pagination',
      'Observatory Lyrics Default Off',
      'Accurate Release Timeline',
    ],
    releasedAt: '2026-12-03T00:35:00.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'improvement',
        text: 'Redesigned interface layouts and dropdown menus across the Navbar (compact 2×2 Explore Bento + grouped Account Studio), Music Feed (unified 2-row Command Deck with collapsible Filters & compact Display menu), and searchable compact Track Pickers in Community, Music Needed, and Stargazer Profiles so dropdowns never sprawl across the screen.',
      },
      {
        category: 'improvement',
        text: 'Polished mobile ergonomics across phones (360px–430px): added safe viewport scroll caps and auto-collapsing dock popovers for the Celestial FX Rack and Queue Drawer, single-row scrollable Genre pills, mobile scrim dismissal, and 16px touch-safe inputs to prevent unwanted mobile browser zoom.',
      },
      {
        category: 'feature',
        text: "Added the Firefly · Dream's Edge Sanctuary Theme inspired by Firefly from Honkai: Star Rail (iridescent seafoam-teal wings, combustion jade glow, warm solar amber-gold accents, and silver-pearl starlight — stored locally with 0 cloud storage bytes).",
      },
      {
        category: 'feature',
        text: 'Added a clean Pages system (pagination, inline search, and sort switcher) to the Uploaded Songs section inside @username Stargazer Bio modals, paired with segmented Uploaded Songs / Public Playlists tabs.',
      },
      {
        category: 'improvement',
        text: 'Updated Full-Screen Observatory Mode so the Lyrics panel defaults to closed every time you enter Observatory Mode and opens on demand via the Lyrics toggle.',
      },
      {
        category: 'improvement',
        text: 'Corrected all Patch Notes release timestamps (v1.0–v2.3) to match exact UTC release dates (Nov 30 – Dec 3, 2026) and unified chronological sorting across custom Developer notes and built-in releases.',
      },
    ],
  },
  {
    id: 'builtin-v2-2',
    version: 'v2.2',
    title:
      'Dual-Deck Equal-Power Crossfade, Constellation Listening Rooms, Cosmic Wrapped, Sanctuary Themes, Offline Vault & Harmonic DJ Trial',
    summary:
      'Rebuilds song transitions with a seamless Ping-Pong Dual-Deck Web Audio Equal-Power Crossfade engine and ships five zero-cloud-storage-bloat Sanctuary expansions: Private & Invite-Only Ephemeral Constellation Listening Rooms (?room=...), Personal Cosmic Wrapped Listening Stats & Weekly Nebula Charts, 5 Custom Sanctuary Theme Palettes with Live Audio-Reactive Starfield Pulse, Selective Offline Starlight Vault PWA Caching on your device, and Toggleable Trial 5 Auto-BPM / Musical Key / Camelot Harmonic DJ Flow.',
    highlights: [
      'Dual-Deck Smooth Crossfade',
      'Constellation Listening Rooms',
      'Cosmic Wrapped & Nebula Charts',
      'Sanctuary Themes & Offline Vault',
      'Trial 5: Harmonic DJ BPM/Key',
    ],
    releasedAt: '2026-12-02T23:55:20.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'improvement',
        text: 'Replaced choppy mid-fade audio cloning with a persistent Ping-Pong Dual-Deck (<audio> Deck A + Deck B) engine featuring standby next-track prebuffering, sample-accurate Web Audio GainNode equal-power cos/sin curves routed through the shared 5-Band EQ & Cosmic Reverb chain, and smooth crossfades on both natural song endings and Next/Previous skips.',
      },
      {
        category: 'feature',
        text: 'Added Ephemeral Constellation Listening Rooms (?room=slug) on the Galaxy Streams page with public or invite-only visibility, optional room passcodes, Host & Co-DJ synced queue/pause/skip controls, room chat, floating reactions, and automatic 2-hour idle cleanup so cloud storage stays untouched.',
      },
      {
        category: 'feature',
        text: 'Added Personal Cosmic Wrapped & Weekly Nebula Charts — tracking your Minutes Tuned In, Day Streak, Cosmic Listener Archetype, Top Songs, Top Genres, and Top Artists locally on your device, plus a Main Page Trending This Week / Most Liked / My Rotation chart shelf.',
      },
      {
        category: 'feature',
        text: 'Added 5 switchable Sanctuary Theme Palettes (Violet & Sapphire Classic, Crimson Supernova, Emerald Aurora, Golden Eclipse, Midnight OLED) and subtle Live Audio Bass Reactivity on the cosmic starfield canvas.',
      },
      {
        category: 'feature',
        text: 'Added the Offline Starlight Vault (Selective PWA Cache Storage + Service Worker) with 1-click Keep Offline buttons on song cards, playlists, and Favourites — stored 100% on your own device with 0 cloud storage impact.',
      },
      {
        category: 'feature',
        text: 'Added Toggleable Trial 5: Client-Side Auto-BPM, Musical Key & Camelot Wheel (1A–12B) + Energy Detector with Tempo/Energy feed filters and 1-click Harmonic Mix queue ordering inside the Queue Drawer.',
      },
    ],
  },
  {
    id: 'builtin-v2-1',
    version: 'v2.1',
    title:
      'Live Broadcast Lounge, Democracy Voting, Celestial FX Rack, Observatory Mode & Stargazer Profiles',
    summary:
      'Transforms Astral Radiance into a full social & audiophile galaxy sanctuary: Live Global Stream Chat & Floating Starlight Reactions, Stargazers Tuned In Presence Bar, Listener Vote-Next-Song Democracy Mode, Real-Time Celestial Audio FX Rack (Slowed + Reverb, Nightcore, 5-Band EQ), Full-Screen Observatory Visualizer with Synced .LRC Lyrics & Sleep Timer, Interactive Up-Next Queue & Smooth Crossfade, @username Stargazer Profiles with Cloud-Synced Favourites & Unlockable Cosmic Badges, Shareable Deep Links, and Pre-Upload Silence Trimmer & Duplicate Song Detector.',
    highlights: [
      'Live Chat & Democracy Vote',
      'Celestial FX & Crossfade',
      'Observatory .LRC & Sleep Timer',
      'Stargazer Profiles & Badges',
    ],
    releasedAt: '2026-12-02T22:32:52.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added Live Global Stream Broadcast Lounge Chat, Floating Starlight Reactions (✨ 🪐 🔥 💜 🌙 🎵), Live "Stargazers Tuned In" Presence Bar, and Listener "Vote Next Song" Democracy Mode that automatically promotes the community-voted song.',
      },
      {
        category: 'feature',
        text: 'Added the real-time Web Audio Celestial FX Rack featuring Studio Pure, Slowed + Reverb, Nightcore Starlight, Nebula Bass, and Cosmic Cathedral presets plus custom Speed/Tape-Pitch, Stereo Shimmer Reverb, and 5-Band Equalizer.',
      },
      {
        category: 'feature',
        text: 'Added Full-Screen Observatory Mode with a 60fps reactive circular nebula spectrum visualizer, auto-scrolling clickable .LRC timestamped & plain lyrics, and a built-in Sleep Timer (15m / 30m / 45m / 60m / End of Song).',
      },
      {
        category: 'feature',
        text: 'Added an interactive Up-Next Priority Queue Drawer (Play Next, + Queue, reorder, jump, clear) and configurable Smooth Crossfade (0s–6s) between songs.',
      },
      {
        category: 'feature',
        text: 'Added dedicated @username Stargazer Profile modals with custom Bio, Pinned Signature Song, Uploaded Songs, Public Playlists, 9 Unlockable Cosmic Badges, and Shareable Deep Links (?track=...&t=..., ?playlist=..., ?stream=global, ?user=...).',
      },
      {
        category: 'improvement',
        text: 'Added Pre-Upload Leading/Trailing Silence Trimmer, Smooth Fade-In/Fade-Out DSP, Duplicate Song Detector warnings with 1-click Skip Duplicates, and Cloud-Synced Favourites across devices.',
      },
    ],
  },
  {
    id: 'builtin-v2-0',
    version: 'v2.0',
    title: 'Custom User Profile Pictures & Cosmic Avatar Studio',
    summary:
      'Allows every user to upload, frame, zoom, or randomize a custom profile picture that appears across the Cosmic Menu, song cards, playlists, Community posts & comments, Music Needed requests, and Developer user directories.',
    highlights: [
      'Custom Profile Pictures',
      'Interactive Photo Framing',
      'Cosmic Avatar Presets',
    ],
    releasedAt: '2026-12-02T21:13:11.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added the Profile Picture Studio accessible from the top-right Cosmic Menu, allowing signed-in users to upload any image with drag-to-frame & zoom controls (automatically compressed to crisp 256×256 WebP).',
      },
      {
        category: 'feature',
        text: 'Added 8 whimsical Cosmic Galaxy Avatar presets plus a 1-click "Randomize Planet" generator and 1-click picture removal.',
      },
      {
        category: 'cloud',
        text: 'Synced user profile pictures across Supabase Cloud, Express API, and Local storage so custom avatars appear live on Track Cards, Playlists, Community posts & comments, and Music Needed requests.',
      },
    ],
  },
  {
    id: 'builtin-v1-9',
    version: 'v1.9',
    title:
      'Explore Hub Menu, Pre-Play Volume Bar, Dev Global Queue Director & Mobile-Only UI',
    summary:
      'Adds a second hover/tap-expandable Explore Hub cosmic dropdown, a persistent Pre-Play Volume Dock to adjust volume before playing anything, Developer Global Stream forced queue & next-songs control, and a dedicated mobile-only layout that keeps every button crisp and unclipped without affecting desktop.',
    highlights: [
      'Explore Hub Menu',
      'Pre-Play Volume',
      'Dev Global Queue',
      'Mobile-Only UI',
    ],
    releasedAt: '2026-12-02T04:22:53.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added the hover/tap-expandable Explore Hub dropdown menu grouping Playlists, Community, Music Needed, Patch Notes, and My Uploads alongside the main Cosmic Menu.',
      },
      {
        category: 'feature',
        text: 'Added a persistent Pre-Play Volume Bar at the bottom of the screen so listeners can dial in or mute their preferred volume before starting any song or stream.',
      },
      {
        category: 'feature',
        text: 'Added the Developer Global Stream Queue Director allowing Developers to force songs or playlists live immediately, queue upcoming next songs (+1 / +Queue), reorder or remove queued tracks, and skip songs for all listeners in sync.',
      },
      {
        category: 'improvement',
        text: 'Designed a dedicated mobile-only responsive navbar, hero button grid, wrapping filter pills, and expandable mobile player drawer so buttons never clip on phones while leaving the desktop UI completely untouched.',
      },
    ],
  },
  {
    id: 'builtin-v1-8',
    version: 'v1.8',
    title: 'Artist Filtering, Patch Notes Log & Clean Sub-Genre Organiser',
    summary:
      'Introduces dedicated Artist / Composer filtering alongside search, an interactive Patch Notes log with live Developer publishing, and cleaner Sub-Genre bar visibility when browsing all music.',
    highlights: [
      'Artist Filter',
      'Patch Notes Feature',
      'Contextual Sub-Genre Bar',
    ],
    releasedAt: '2026-12-02T03:38:05.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added dedicated Artist / Composer filter pills in the Feed organiser bar plus clickable artist names on song cards, while keeping full artist search in the search bar.',
      },
      {
        category: 'feature',
        text: 'Added the Patch Notes page showcasing the complete release history of Astral Radiance Music, with category filtering, search, and Developer Mode live patch-note publishing.',
      },
      {
        category: 'improvement',
        text: 'Updated the #Sub-Genres organiser bar to stay hidden when viewing "All" music and appear contextually once a specific Main Genre is selected.',
      },
    ],
  },
  {
    id: 'builtin-v1-7',
    version: 'v1.7',
    title: 'Main Sanctuary Page, Expandable Top-Right Menu & Full Mass Edit',
    summary:
      'Adds a dedicated Main landing page, turns the top-right action bar into a hover/tap-expandable cosmic box, and upgrades Multi-Select to mass-edit Main Genres, Composers, Sub-Genres, and Edit Permissions.',
    highlights: [
      'Main Page',
      'Expandable Action Box',
      'Multi-Select Mass Edit',
    ],
    releasedAt: '2026-12-02T03:17:02.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Created a dedicated Main page containing the "Share & Stream Music Across the Violet & Sapphire Cosmos" box, live Global Stream status, sanctuary portals, and genre constellations.',
      },
      {
        category: 'improvement',
        text: 'Consolidated the top-right button row into a single cosmic menu box that smoothly expands on cursor hover (desktop) or a single tap (mobile) with all actions inside.',
      },
      {
        category: 'feature',
        text: 'Expanded Multi-Select Mass Edit to batch-change Main Genre tags, Sub-Genre tags, Composer / Artist names, and Song Edit Permissions across selected tracks simultaneously.',
      },
    ],
  },
  {
    id: 'builtin-v1-6',
    version: 'v1.6',
    title: 'Sub-Genre Tags & Global Live Stream Developer Rotation Control',
    summary:
      'Brings multi-tag #Sub-Genres organisation across uploads, edits, and streams, plus Developer controls to permanently exclude specific songs from the Global Live Stream.',
    highlights: [
      '#Sub-Genre Tags',
      'Global Stream Exclusions',
      'Personal Stream Tag Toggles',
    ],
    releasedAt: '2026-12-02T03:02:23.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added #Sub-Genre tags (up to 8 per song) with smart context-aware presets (including Game/OST sub-genres), Untagged track detection, and Match Any / Match All filtering.',
      },
      {
        category: 'feature',
        text: 'Added "Toggle by Sub-Genre Tag" controls in My Personal Stream to enable or disable entire sub-genres in custom shuffles.',
      },
      {
        category: 'developer',
        text: 'Allowed Developers to mark specific songs to never appear on the Global Live Synced Stream via Galaxy Streams, the Moderation Console, or the Edit Song modal.',
      },
    ],
  },
  {
    id: 'builtin-v1-5',
    version: 'v1.5',
    title: 'Supabase Cloud Sync, Smart MP3 Compression & Storage Telemetry',
    summary:
      'Connects Astral Radiance to live Supabase Cloud storage and PostgreSQL, adds automatic playability-verified MP3/cover compression, lower-bitrate recompression, and Developer account/storage management.',
    highlights: [
      'Supabase Cloud Sync',
      'MP3 Audio Compressor',
      'Backend Storage Gauge',
      'Edit-Menu Recompression',
    ],
    releasedAt: '2026-12-01T21:21:16.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'cloud',
        text: 'Provisioned and connected live Supabase Cloud database & storage bucket so accounts, uploaded songs, playlists, community posts, and requests sync globally across visitors.',
      },
      {
        category: 'cloud',
        text: 'Added automatic browser-side MP3 audio & WebP cover art compression on upload (64 / 96 / 128 kbps presets with OfflineAudioContext resampling and bitstream playability verification).',
      },
      {
        category: 'feature',
        text: 'Added lower-bitrate audio recompression inside the Edit Song modal with automatic guards preventing re-encoding tracks already at or below the target bitrate.',
      },
      {
        category: 'developer',
        text: 'Added a live Backend Storage Space Left gauge and Registered Users account deletion with storage cleanup inside the Developer Mode Console.',
      },
    ],
  },
  {
    id: 'builtin-v1-4',
    version: 'v1.4',
    title: 'Community Lounge, Music Needed Board & Ordered Semi-Playlists',
    summary:
      'Expands Astral Radiance into a collaborative music hub with community discussions, upvotable song requests, structured semi-playlists, and Developer user directory tools.',
    highlights: [
      'Community Page',
      'Music Needed Requests',
      'Ordered Semi-Playlists',
    ],
    releasedAt: '2026-12-01T08:04:33.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Built the Community Lounge for sharing cosmic thoughts, attaching playable songs to posts, liking posts, and commenting.',
      },
      {
        category: 'feature',
        text: 'Built the Music Needed board where users can request missing tracks, upvote requests, and fulfill requests directly via upload or existing catalog tracks.',
      },
      {
        category: 'feature',
        text: 'Upgraded Playlists with named, reorderable Semi-Playlists (Acts / Chapters) and drag-free track ordering controls.',
      },
      {
        category: 'developer',
        text: 'Added the Registered Users tab in Developer Mode showing account creation dates, upload/playlist counts, and uploader feed filtering.',
      },
    ],
  },
  {
    id: 'builtin-v1-3',
    version: 'v1.3',
    title: 'Song & Playlist Cover Art, Collaborator Permissions & Client Favourites',
    summary:
      'Introduces custom profile pictures for songs and playlists, granular @username collaborator edit permissions, randomized paginated feeds, and browser-saved ★ Favourites.',
    highlights: [
      'Custom Cover Art',
      'Collaborator Edit Access',
      'Client ★ Favourites',
      'Large-Catalog Pagination',
    ],
    releasedAt: '2026-12-01T01:34:06.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added custom cover image uploads (with procedural galaxy SVG fallbacks) for both individual songs and playlists.',
      },
      {
        category: 'feature',
        text: 'Added granular Edit Permissions allowing uploaders and playlist owners to grant edit rights to specific @usernames or any signed-in user.',
      },
      {
        category: 'feature',
        text: 'Added one-click ★ Browser Favourites with instant filtering, Play Favs queue launch, and Personal Stream preset integration.',
      },
      {
        category: 'improvement',
        text: 'Added configurable 1–6 files-per-row grid layout (defaulting to 4 per row with full-width song titles), randomized feed reshuffling, and smooth pagination for large catalogs.',
      },
    ],
  },
  {
    id: 'builtin-v1-2',
    version: 'v1.2',
    title: 'Dual Galaxy Streams: Global Live Synced Radio & Personal Custom Shuffle',
    summary:
      'Launches two ways to stream continuously: a UTC-synchronized Global Live Stream heard together by all listeners, and a customizable Personal Stream.',
    highlights: [
      'Global Live Synced Stream',
      'Personal Custom Stream',
      'Server Clock Calibration',
    ],
    releasedAt: '2026-12-01T00:39:17.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Created the Global Live Galaxy Stream using deterministic UTC cycle scheduling and server clock calibration so every listener hears the exact same song and timestamp together.',
      },
      {
        category: 'feature',
        text: 'Created My Personal Stream allowing each listener to toggle whole playlists, Favourites, or individual songs into a custom non-repeating randomized mix.',
      },
    ],
  },
  {
    id: 'builtin-v1-1',
    version: 'v1.1',
    title: 'Folder & Batch Music Uploads, Pre-Upload Preview & Multi-Select Playlists',
    summary:
      'Streamlines uploading entire albums or folders at once with an interactive pre-upload audio previewer and multi-track playlist batching.',
    highlights: [
      'Folder & Batch Uploads',
      'Pre-Upload Audio Preview',
      'Multi-Select to Playlist',
    ],
    releasedAt: '2026-12-01T00:16:45.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Added drag-and-drop and directory-picker support for uploading entire music folders or multi-file batches with automatic filename metadata parsing and optional auto-playlist creation.',
      },
      {
        category: 'feature',
        text: 'Added a built-in pre-upload audio preview player inside the Upload Modal so creators can audition queued files before publishing.',
      },
      {
        category: 'feature',
        text: 'Added Multi-Select mode on the music grid to add multiple tracks to existing or brand-new playlists in a single click.',
      },
    ],
  },
  {
    id: 'builtin-v1-0',
    version: 'v1.0',
    title: 'Astral Radiance Launch — Whimsical Violet & Sapphire Music Sanctuary',
    summary:
      'Initial launch featuring open account creation, @uploader attribution, like/dislike voting, persistent cosmic audio visualizer player, and cryptographic Developer Mode.',
    highlights: [
      'Open Account Creation',
      'Persistent Cosmic Player',
      'Likes & Dislikes',
      'Developer Mode',
    ],
    releasedAt: '2026-11-30T23:54:25.000Z',
    authorUsername: 'Astral Radiance Team',
    isBuiltIn: true,
    changes: [
      {
        category: 'feature',
        text: 'Designed the whimsical purple, indigo, and sapphire galaxy UI with animated starfield canvas, mobile-responsive controls, and persistent bottom audio player + visualizer.',
      },
      {
        category: 'feature',
        text: 'Implemented open account registration with case-insensitive duplicate username protection, @uploader attribution on every song, and like/dislike voting.',
      },
      {
        category: 'developer',
        text: 'Implemented cryptographic SHA-256 salted Developer Mode authentication unlocking site-wide moderation without exposing secrets in the public repository.',
      },
    ],
  },
];

export const LATEST_APP_VERSION = BUILT_IN_PATCH_NOTES[0]?.version || 'v2.3';

/**
 * Merges custom developer patch notes with built-in release notes in strict
 * reverse-chronological order (newest `releasedAt` first).
 */
export function mergeAndSortPatchNotes(
  customNotes: PatchNoteEntry[],
  builtInNotes: PatchNoteEntry[] = BUILT_IN_PATCH_NOTES
): PatchNoteEntry[] {
  return [...customNotes, ...builtInNotes].sort((a, b) => {
    const ta = Date.parse(a.releasedAt);
    const tb = Date.parse(b.releasedAt);
    const safeA = Number.isFinite(ta) ? ta : 0;
    const safeB = Number.isFinite(tb) ? tb : 0;
    return safeB - safeA;
  });
}

/**
 * Formats a patch note release timestamp consistently in UTC so release dates
 * and multi-release days always match the official changelog timeline.
 */
export function formatPatchNoteDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const datePart = date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${datePart} · ${hh}:${mm} UTC`;
}
