// Client-based Favourite System, Layout Preferences, Collaborator Permissions,
// and Semi-Playlist Ordering Helpers

import { Playlist, SemiPlaylist, Track, User } from '../types';

const FAVOURITES_STORAGE_KEY = 'astral_client_favourites_v1';
const EDIT_PERMS_DEFAULTS_PREFIX = 'astral_default_edit_perms_v1:';
const FILES_PER_ROW_STORAGE_KEY = 'astral_files_per_row_v1';

export type FilesPerRowOption = 1 | 2 | 3 | 4 | 5 | 6;

export interface DefaultEditPermissionConfig {
  defaultAllowedEditors: string[];
  defaultAllowAnyoneToEdit: boolean;
}

export function loadClientFavourites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVOURITES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map(String));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

export function saveClientFavourites(ids: Set<string>): void {
  try {
    localStorage.setItem(FAVOURITES_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadFilesPerRow(): FilesPerRowOption {
  try {
    const raw = Number(localStorage.getItem(FILES_PER_ROW_STORAGE_KEY));
    if (raw === 1 || raw === 2 || raw === 3 || raw === 4 || raw === 5 || raw === 6) {
      return raw;
    }
    return 4;
  } catch {
    return 4;
  }
}

export function saveFilesPerRow(cols: FilesPerRowOption): void {
  try {
    localStorage.setItem(FILES_PER_ROW_STORAGE_KEY, String(cols));
  } catch {
    // ignore
  }
}

export function normalizeEditorUsernames(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const cleaned = item.trim().replace(/^@+/, '');
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(cleaned);
    }
  }
  return out;
}

export function canUserEditTrack(
  track: Track,
  currentUser: User | null,
  isDevMode: boolean
): { canEdit: boolean; canConfigurePermissions: boolean; asDevOnly: boolean } {
  const isOwner = Boolean(currentUser && currentUser.id === track.uploaderId);
  if (isOwner) {
    return { canEdit: true, canConfigurePermissions: true, asDevOnly: false };
  }

  const isGrantedCollaborator = Boolean(
    currentUser &&
      (track.allowAnyoneToEdit ||
        (track.allowedEditors || []).some(
          (u) => u.toLowerCase() === currentUser.username.toLowerCase()
        ))
  );

  if (isGrantedCollaborator) {
    return {
      canEdit: true,
      canConfigurePermissions: isDevMode,
      asDevOnly: false,
    };
  }

  if (isDevMode) {
    return { canEdit: true, canConfigurePermissions: true, asDevOnly: true };
  }

  return { canEdit: false, canConfigurePermissions: false, asDevOnly: false };
}

export function canUserEditPlaylist(
  playlist: Playlist,
  currentUser: User | null,
  isDevMode: boolean
): {
  canEdit: boolean;
  isOwner: boolean;
  canConfigurePermissions: boolean;
  canDelete: boolean;
  asDevOnly: boolean;
} {
  const isOwner = Boolean(currentUser && currentUser.id === playlist.ownerId);
  if (isOwner) {
    return {
      canEdit: true,
      isOwner: true,
      canConfigurePermissions: true,
      canDelete: true,
      asDevOnly: false,
    };
  }

  const isGrantedCollaborator = Boolean(
    currentUser &&
      (playlist.allowAnyoneToEdit ||
        (playlist.allowedEditors || []).some(
          (u) => u.toLowerCase() === currentUser.username.toLowerCase()
        ))
  );

  if (isGrantedCollaborator) {
    return {
      canEdit: true,
      isOwner: false,
      canConfigurePermissions: isDevMode,
      canDelete: isDevMode,
      asDevOnly: false,
    };
  }

  if (isDevMode) {
    return {
      canEdit: true,
      isOwner: false,
      canConfigurePermissions: true,
      canDelete: true,
      asDevOnly: true,
    };
  }

  return {
    canEdit: false,
    isOwner: false,
    canConfigurePermissions: false,
    canDelete: false,
    asDevOnly: false,
  };
}

/**
 * Ensures semiPlaylists and trackIds stay in exact playback order:
 * 1) Each semi-playlist in semiPlaylists order, with its songs in semi.trackIds order
 * 2) Followed by any remaining ungrouped playlist songs in their existing order.
 */
export function normalizePlaylistStructure(
  rawSemiPlaylists: SemiPlaylist[] | undefined,
  rawTrackIds: string[] | undefined
): { semiPlaylists: SemiPlaylist[]; trackIds: string[]; ungroupedTrackIds: string[] } {
  const seenInSemi = new Set<string>();
  const semiPlaylists: SemiPlaylist[] = [];

  for (const sp of rawSemiPlaylists || []) {
    if (!sp || typeof sp !== 'object') continue;
    const cleanName = String(sp.name || '').trim() || 'Semi-Playlist';
    const cleanId =
      String(sp.id || '').trim() ||
      `semi-${Math.random().toString(36).slice(2, 10)}`;
    const spTracks: string[] = [];
    for (const tid of Array.isArray(sp.trackIds) ? sp.trackIds : []) {
      const cleanTid = String(tid || '').trim();
      if (cleanTid && !seenInSemi.has(cleanTid)) {
        seenInSemi.add(cleanTid);
        spTracks.push(cleanTid);
      }
    }
    semiPlaylists.push({
      id: cleanId,
      name: cleanName,
      trackIds: spTracks,
    });
  }

  const ungroupedTrackIds: string[] = [];
  const seenUngrouped = new Set<string>();
  for (const tid of Array.isArray(rawTrackIds) ? rawTrackIds : []) {
    const cleanTid = String(tid || '').trim();
    if (cleanTid && !seenInSemi.has(cleanTid) && !seenUngrouped.has(cleanTid)) {
      seenUngrouped.add(cleanTid);
      ungroupedTrackIds.push(cleanTid);
    }
  }

  const trackIds = [
    ...semiPlaylists.flatMap((sp) => sp.trackIds),
    ...ungroupedTrackIds,
  ];

  return { semiPlaylists, trackIds, ungroupedTrackIds };
}

export function getPlaylistUngroupedTrackIds(playlist: Playlist): string[] {
  return normalizePlaylistStructure(playlist.semiPlaylists, playlist.trackIds)
    .ungroupedTrackIds;
}

export function loadDefaultEditPermissions(
  userId: string | null
): DefaultEditPermissionConfig {
  if (!userId) {
    return { defaultAllowedEditors: [], defaultAllowAnyoneToEdit: false };
  }
  try {
    const raw = localStorage.getItem(`${EDIT_PERMS_DEFAULTS_PREFIX}${userId}`);
    if (!raw) {
      return { defaultAllowedEditors: [], defaultAllowAnyoneToEdit: false };
    }
    const parsed = JSON.parse(raw) as Partial<DefaultEditPermissionConfig>;
    return {
      defaultAllowedEditors: normalizeEditorUsernames(
        Array.isArray(parsed.defaultAllowedEditors)
          ? parsed.defaultAllowedEditors.map(String)
          : []
      ),
      defaultAllowAnyoneToEdit: Boolean(parsed.defaultAllowAnyoneToEdit),
    };
  } catch {
    return { defaultAllowedEditors: [], defaultAllowAnyoneToEdit: false };
  }
}

export function saveDefaultEditPermissions(
  userId: string,
  config: DefaultEditPermissionConfig
): void {
  try {
    localStorage.setItem(
      `${EDIT_PERMS_DEFAULTS_PREFIX}${userId}`,
      JSON.stringify({
        defaultAllowedEditors: normalizeEditorUsernames(config.defaultAllowedEditors),
        defaultAllowAnyoneToEdit: Boolean(config.defaultAllowAnyoneToEdit),
      })
    );
  } catch {
    // ignore
  }
}
