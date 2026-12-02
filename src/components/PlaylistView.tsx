import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  CheckSquare,
  DownloadCloud,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Layers,
  ListMusic,
  ListPlus,
  Lock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  Shuffle,
  Sparkles,
  Star,
  Tag,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CreatePlaylistInput,
  Playlist,
  SemiPlaylist,
  Track,
  UpdatePlaylistInput,
  User,
} from '../types';
import { formatDuration, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import {
  buildDeepLinkUrl,
  copyShareUrlToClipboard,
} from '../utils/lyricsAndShare';
import { UserAvatar } from './UserAvatar';
import {
  canUserEditPlaylist,
  getPlaylistUngroupedTrackIds,
  normalizeEditorUsernames,
  normalizePlaylistStructure,
} from '../utils/clientFavourites';

interface PlaylistViewProps {
  playlists: Playlist[];
  tracks: Track[];
  currentUser: User | null;
  userAvatars?: Record<string, string>;
  isDevMode: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  favouriteTrackIds: Set<string>;
  onToggleFavourite: (trackId: string) => void;
  onCreatePlaylist: (input: CreatePlaylistInput) => Promise<Playlist>;
  onUpdatePlaylist: (
    playlistId: string,
    input: UpdatePlaylistInput,
    asDev: boolean
  ) => Promise<Playlist>;
  onPlayPlaylist: (playlist: Playlist, shuffle?: boolean, startTrackId?: string) => void;
  onRemoveTrack: (playlistId: string, trackId: string) => Promise<void>;
  onDeletePlaylist: (playlistId: string, asDev?: boolean) => Promise<void>;
  onAddTracksToPlaylist: (
    playlistId: string,
    trackIds: string[],
    semiPlaylistId?: string | null
  ) => Promise<void>;
  initialSelectedPlaylistId?: string | null;
  onOpenUserProfile?: (username: string) => void;
  offlineCachedIds?: Set<string>;
  onCachePlaylistOffline?: (playlist: Playlist) => Promise<void>;
  onRequireAuth: () => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  playlists,
  tracks,
  currentUser,
  userAvatars = {},
  isDevMode,
  currentTrackId,
  isPlaying,
  favouriteTrackIds,
  onToggleFavourite,
  onCreatePlaylist,
  onUpdatePlaylist,
  onPlayPlaylist,
  onRemoveTrack,
  onDeletePlaylist,
  onAddTracksToPlaylist,
  initialSelectedPlaylistId = null,
  onOpenUserProfile,
  offlineCachedIds = new Set<string>(),
  onCachePlaylistOffline,
  onRequireAuth,
}) => {
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    initialSelectedPlaylistId || playlists[0]?.id || null
  );
  const [copiedPlaylistLink, setCopiedPlaylistLink] = useState(false);

  useEffect(() => {
    if (initialSelectedPlaylistId) {
      setSelectedPlaylistId(initialSelectedPlaylistId);
    }
  }, [initialSelectedPlaylistId]);

  // Create Playlist state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [createCoverFile, setCreateCoverFile] = useState<File | null>(null);
  const [createCoverPreview, setCreateCoverPreview] = useState<string | null>(null);
  const [createAllowedEditors, setCreateAllowedEditors] = useState<string[]>([]);
  const [createAllowAnyone, setCreateAllowAnyone] = useState(false);
  const [createEditorInput, setCreateEditorInput] = useState('');
  const [createSelectedIds, setCreateSelectedIds] = useState<Set<string>>(new Set());
  const [createSearch, setCreateSearch] = useState('');
  const [createGenreFilter, setCreateGenreFilter] = useState<string>('All');
  const [creating, setCreating] = useState(false);

  const createCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Edit Existing Playlist panel state
  const [editPanelOpen, setEditPanelOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);
  const [editCoverPreview, setEditCoverPreview] = useState<string | null>(null);
  const [editRemoveCover, setEditRemoveCover] = useState(false);
  const [editAllowedEditors, setEditAllowedEditors] = useState<string[]>([]);
  const [editAllowAnyone, setEditAllowAnyone] = useState(false);
  const [editEditorInput, setEditEditorInput] = useState('');
  const [savingPlaylistEdit, setSavingPlaylistEdit] = useState(false);

  const editCoverInputRef = useRef<HTMLInputElement | null>(null);

  // Semi-playlist creation & inline rename state
  const [newSemiName, setNewSemiName] = useState('');
  const [renamingSemiId, setRenamingSemiId] = useState<string | null>(null);
  const [renamingSemiValue, setRenamingSemiValue] = useState('');

  // Multi-Select Track Picker inside an existing playlist (with Genre Tag Filter + Semi-Playlist Target)
  const [multiAddOpen, setMultiAddOpen] = useState(false);
  const [multiAddSearch, setMultiAddSearch] = useState('');
  const [multiAddGenreFilter, setMultiAddGenreFilter] = useState<string>('All');
  const [multiAddTargetSemiId, setMultiAddTargetSemiId] = useState<string>('');
  const [multiSelectedIds, setMultiSelectedIds] = useState<Set<string>>(new Set());
  const [addingBatch, setAddingBatch] = useState(false);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;

  // Genre tags across all tracks (used for song genre tag filtering when choosing songs for playlists)
  const allTrackGenres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tracks) {
      const g = t.genre || 'Cosmic';
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([genreName, count]) => ({
      genreName,
      count,
    }));
  }, [tracks]);

  const toggleSetItem = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openEditPlaylistPanel = (pl: Playlist) => {
    setEditName(pl.name);
    setEditDesc(pl.description || '');
    setEditIsPublic(pl.isPublic);
    setEditCoverFile(null);
    if (editCoverPreview) URL.revokeObjectURL(editCoverPreview);
    setEditCoverPreview(null);
    setEditRemoveCover(false);
    setEditAllowedEditors(pl.allowedEditors || []);
    setEditAllowAnyone(Boolean(pl.allowAnyoneToEdit));
    setEditEditorInput('');
    setEditPanelOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!name.trim()) return;
    const finalEditors = createEditorInput.trim()
      ? normalizeEditorUsernames([...createAllowedEditors, createEditorInput])
      : createAllowedEditors;

    setCreating(true);
    try {
      const created = await onCreatePlaylist({
        name: name.trim(),
        description: description.trim(),
        isPublic,
        coverFile: createCoverFile,
        allowedEditors: finalEditors,
        allowAnyoneToEdit: createAllowAnyone,
        initialTrackIds: Array.from(createSelectedIds),
      });
      setName('');
      setDescription('');
      setCreateCoverFile(null);
      if (createCoverPreview) URL.revokeObjectURL(createCoverPreview);
      setCreateCoverPreview(null);
      setCreateAllowedEditors([]);
      setCreateAllowAnyone(false);
      setCreateEditorInput('');
      setCreateSelectedIds(new Set());
      setCreateSearch('');
      setCreateGenreFilter('All');
      setShowCreateForm(false);
      setSelectedPlaylistId(created.id);
    } finally {
      setCreating(false);
    }
  };

  const handleSavePlaylistSettings = async (
    pl: Playlist,
    asDev: boolean,
    canConfigurePerms: boolean,
    e: React.FormEvent
  ) => {
    e.preventDefault();
    if (!editName.trim()) return;
    const finalEditors = editEditorInput.trim()
      ? normalizeEditorUsernames([...editAllowedEditors, editEditorInput])
      : editAllowedEditors;

    setSavingPlaylistEdit(true);
    try {
      await onUpdatePlaylist(
        pl.id,
        {
          name: editName.trim(),
          description: editDesc.trim(),
          coverFile: editCoverFile,
          removeCover: editRemoveCover,
          ...(canConfigurePerms
            ? {
                isPublic: editIsPublic,
                allowedEditors: finalEditors,
                allowAnyoneToEdit: editAllowAnyone,
              }
            : {}),
        },
        asDev
      );
      setEditPanelOpen(false);
    } finally {
      setSavingPlaylistEdit(false);
    }
  };

  // Semi-playlist & track structure helpers
  const persistStructure = async (
    pl: Playlist,
    nextSemis: SemiPlaylist[],
    nextUngrouped: string[],
    asDev: boolean
  ) => {
    const normalized = normalizePlaylistStructure(nextSemis, nextUngrouped);
    await onUpdatePlaylist(
      pl.id,
      {
        semiPlaylists: normalized.semiPlaylists,
        trackIds: normalized.trackIds,
      },
      asDev
    );
  };

  const handleCreateSemiPlaylist = async (
    pl: Playlist,
    asDev: boolean,
    e: React.FormEvent
  ) => {
    e.preventDefault();
    const clean = newSemiName.trim();
    if (!clean) return;
    const ungrouped = getPlaylistUngroupedTrackIds(pl);
    const nextSemis: SemiPlaylist[] = [
      ...(pl.semiPlaylists || []),
      {
        id: `semi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: clean,
        trackIds: [],
      },
    ];
    setNewSemiName('');
    await persistStructure(pl, nextSemis, ungrouped, asDev);
  };

  const handleMoveSemiPlaylist = async (
    pl: Playlist,
    semiIdx: number,
    direction: -1 | 1,
    asDev: boolean
  ) => {
    const semis = [...(pl.semiPlaylists || [])];
    const targetIdx = semiIdx + direction;
    if (targetIdx < 0 || targetIdx >= semis.length) return;
    const [moved] = semis.splice(semiIdx, 1);
    semis.splice(targetIdx, 0, moved);
    const ungrouped = getPlaylistUngroupedTrackIds(pl);
    await persistStructure(pl, semis, ungrouped, asDev);
  };

  const handleRenameSemiPlaylist = async (
    pl: Playlist,
    semiId: string,
    nextTitle: string,
    asDev: boolean
  ) => {
    const clean = nextTitle.trim();
    if (!clean) return;
    const semis = (pl.semiPlaylists || []).map((sp) =>
      sp.id === semiId ? { ...sp, name: clean } : sp
    );
    const ungrouped = getPlaylistUngroupedTrackIds(pl);
    setRenamingSemiId(null);
    await persistStructure(pl, semis, ungrouped, asDev);
  };

  const handleDissolveSemiPlaylist = async (
    pl: Playlist,
    semiId: string,
    keepSongsInPlaylist: boolean,
    asDev: boolean
  ) => {
    const target = (pl.semiPlaylists || []).find((sp) => sp.id === semiId);
    const remainingSemis = (pl.semiPlaylists || []).filter((sp) => sp.id !== semiId);
    const ungrouped = getPlaylistUngroupedTrackIds(pl);
    const nextUngrouped =
      keepSongsInPlaylist && target ? [...ungrouped, ...target.trackIds] : ungrouped;
    await persistStructure(pl, remainingSemis, nextUngrouped, asDev);
  };

  const handleMoveSongInsideSemi = async (
    pl: Playlist,
    semiId: string,
    songIdx: number,
    direction: -1 | 1,
    asDev: boolean
  ) => {
    const semis = (pl.semiPlaylists || []).map((sp) => {
      if (sp.id !== semiId) return sp;
      const arr = [...sp.trackIds];
      const targetIdx = songIdx + direction;
      if (targetIdx < 0 || targetIdx >= arr.length) return sp;
      const [item] = arr.splice(songIdx, 1);
      arr.splice(targetIdx, 0, item);
      return { ...sp, trackIds: arr };
    });
    const ungrouped = getPlaylistUngroupedTrackIds(pl);
    await persistStructure(pl, semis, ungrouped, asDev);
  };

  const handleMoveUngroupedSong = async (
    pl: Playlist,
    songIdx: number,
    direction: -1 | 1,
    asDev: boolean
  ) => {
    const ungrouped = [...getPlaylistUngroupedTrackIds(pl)];
    const targetIdx = songIdx + direction;
    if (targetIdx < 0 || targetIdx >= ungrouped.length) return;
    const [item] = ungrouped.splice(songIdx, 1);
    ungrouped.splice(targetIdx, 0, item);
    await persistStructure(pl, pl.semiPlaylists || [], ungrouped, asDev);
  };

  const handleReassignSongSection = async (
    pl: Playlist,
    trackId: string,
    destinationSemiId: string,
    asDev: boolean
  ) => {
    let semis = (pl.semiPlaylists || []).map((sp) => ({
      ...sp,
      trackIds: sp.trackIds.filter((id) => id !== trackId),
    }));
    let ungrouped = getPlaylistUngroupedTrackIds(pl).filter((id) => id !== trackId);

    if (destinationSemiId === '__ungrouped__') {
      ungrouped = [...ungrouped, trackId];
    } else {
      semis = semis.map((sp) =>
        sp.id === destinationSemiId
          ? { ...sp, trackIds: [...sp.trackIds, trackId] }
          : sp
      );
    }
    await persistStructure(pl, semis, ungrouped, asDev);
  };

  const filteredCreateTracks = useMemo(() => {
    const q = createSearch.trim().toLowerCase();
    return tracks.filter((t) => {
      if (createGenreFilter !== 'All' && (t.genre || 'Cosmic') !== createGenreFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.genre || '').toLowerCase().includes(q) ||
        t.uploaderUsername.toLowerCase().includes(q)
      );
    });
  }, [tracks, createSearch, createGenreFilter]);

  const getPlaylistCover = (pl: Playlist) =>
    pl.coverUrl || generateGalaxyCoverSvg(`playlist:${pl.id}:${pl.name}`);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-2xl font-bold text-white sm:text-3xl">
            Cosmic Playlists & Semi-Playlists
          </h2>
          <p className="text-xs text-purple-200/75 sm:text-sm">
            Custom playlist profile pictures, collaborator edit sharing, genre-tag song filtering, and ordered semi-playlists.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth();
              return;
            }
            setShowCreateForm((prev) => !prev);
          }}
          className="galaxy-btn-primary inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>New Playlist</span>
        </button>
      </div>

      {/* Create Playlist Form with Custom Profile Picture, Collaborators & Genre-Filtered Song Picker */}
      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="galaxy-glass space-y-4 rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-base font-bold text-white sm:text-lg">
              Create a New Constellation Playlist
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-purple-300/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <input
            ref={createCoverInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                if (createCoverPreview) URL.revokeObjectURL(createCoverPreview);
                setCreateCoverFile(file);
                setCreateCoverPreview(URL.createObjectURL(file));
              }
              e.target.value = '';
            }}
            className="hidden"
          />

          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            {/* Custom Playlist Profile Picture Picker */}
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => createCoverInputRef.current?.click()}
                className="group relative h-24 w-24 overflow-hidden rounded-2xl border border-purple-300/35 bg-[#0c0824] shadow-md"
                title="Upload custom playlist profile picture"
              >
                <img
                  src={
                    createCoverPreview ||
                    generateGalaxyCoverSvg(`playlist:new:${name || 'Astral'}`)
                  }
                  alt="Playlist cover preview"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#08051b]/65 opacity-0 transition group-hover:opacity-100">
                  <ImageIcon className="h-4 w-4 text-sky-300" />
                  <span className="mt-0.5 text-[10px] font-semibold text-white">
                    Custom Pic
                  </span>
                </div>
              </button>
              <span className="mt-1 text-[10px] text-purple-300/70">
                {createCoverFile ? 'Custom picture' : 'Optional picture'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-100">
                  Playlist Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Deep Space Synthwave"
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-100">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What journey or mood is this playlist for?"
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-sm text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
                />
              </div>

              {/* Collaborator Access on Create */}
              <div className="sm:col-span-2 rounded-2xl border border-purple-400/20 bg-[#0b0722]/80 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                    <UserCheck className="h-3.5 w-3.5 text-sky-300" />
                    Grant Playlist Edit Access (Optional)
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-sky-200">
                    <input
                      type="checkbox"
                      checked={createAllowAnyone}
                      onChange={(e) => setCreateAllowAnyone(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-purple-400/40 accent-sky-400"
                    />
                    <span>Allow any signed-in user to collaborate</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={createEditorInput}
                    onChange={(e) => setCreateEditorInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && createEditorInput.trim()) {
                        e.preventDefault();
                        setCreateAllowedEditors((prev) =>
                          normalizeEditorUsernames([...prev, createEditorInput])
                        );
                        setCreateEditorInput('');
                      }
                    }}
                    placeholder="Add collaborator @username..."
                    className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!createEditorInput.trim()}
                    onClick={() => {
                      setCreateAllowedEditors((prev) =>
                        normalizeEditorUsernames([...prev, createEditorInput])
                      );
                      setCreateEditorInput('');
                    }}
                    className="rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                  >
                    Add @User
                  </button>
                </div>

                {createAllowedEditors.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {createAllowedEditors.map((u) => (
                      <span
                        key={u}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-100"
                      >
                        @{u}
                        <button
                          type="button"
                          onClick={() =>
                            setCreateAllowedEditors((prev) =>
                              prev.filter((item) => item.toLowerCase() !== u.toLowerCase())
                            )
                          }
                          className="text-sky-200/70 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Multi-Select Initial Tracks WITH Song Genre Tag Filter */}
          {tracks.length > 0 && (
            <div className="rounded-2xl border border-purple-400/20 bg-[#0b0722]/80 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-purple-100">
                  Choose Songs to Include ({createSelectedIds.size} selected)
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setCreateSelectedIds((prev) => {
                        const next = new Set(prev);
                        filteredCreateTracks.forEach((t) => next.add(t.id));
                        return next;
                      })
                    }
                    className="font-medium text-sky-300 hover:underline"
                  >
                    Select Shown ({filteredCreateTracks.length})
                  </button>
                  {createSelectedIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setCreateSelectedIds(new Set())}
                      className="text-purple-300/75 hover:text-white"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Song Genre Tag Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300/80">
                  <Tag className="h-3 w-3 text-sky-300" />
                  Genre Tags:
                </span>
                <button
                  type="button"
                  onClick={() => setCreateGenreFilter('All')}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    createGenreFilter === 'All'
                      ? 'border-sky-400/60 bg-sky-500/25 text-white'
                      : 'border-purple-400/20 bg-[#120d31] text-purple-200/75 hover:text-white'
                  }`}
                >
                  All Genres ({tracks.length})
                </button>
                {allTrackGenres.map(({ genreName, count }) => (
                  <button
                    key={genreName}
                    type="button"
                    onClick={() => setCreateGenreFilter(genreName)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      createGenreFilter === genreName
                        ? 'border-sky-400/60 bg-sky-500/25 text-white'
                        : 'border-purple-400/20 bg-[#120d31] text-purple-200/75 hover:text-white'
                    }`}
                  >
                    {genreName} ({count})
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                <input
                  type="text"
                  value={createSearch}
                  onChange={(e) => setCreateSearch(e.target.value)}
                  placeholder="Search songs by title, artist, genre, or @uploader..."
                  className="w-full rounded-xl border border-purple-400/20 bg-[#120d31] py-1.5 pl-8 pr-3 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div className="grid max-h-44 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredCreateTracks.map((track) => {
                  const checked = createSelectedIds.has(track.id);
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => toggleSetItem(setCreateSelectedIds, track.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${
                        checked
                          ? 'border-sky-400/60 bg-sky-500/20 text-white'
                          : 'border-purple-400/15 bg-[#120c2e]/70 text-purple-200 hover:border-purple-300/35'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{track.title}</p>
                        <p className="truncate text-[10px] text-purple-300/75">
                          {track.genre || 'Cosmic'} · @{track.uploaderUsername}
                        </p>
                      </div>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-sky-300 bg-sky-400 text-[#09061d]'
                            : 'border-purple-300/40'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  isPublic
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                    : 'border-purple-400/20 text-purple-300/70'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Public to Community
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                  !isPublic
                    ? 'border-purple-400/60 bg-purple-500/25 text-purple-100'
                    : 'border-purple-400/20 text-purple-300/70'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Personal / Shared Only
              </button>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="galaxy-btn-primary rounded-xl px-5 py-2 text-xs font-bold text-white sm:text-sm"
            >
              {creating
                ? 'Creating...'
                : createSelectedIds.size > 0
                ? `Create Playlist (${createSelectedIds.size} Tracks)`
                : 'Create Playlist'}
            </button>
          </div>
        </form>
      )}

      {playlists.length === 0 ? (
        <div className="galaxy-card rounded-3xl p-10 text-center">
          <ListMusic className="mx-auto mb-3 h-10 w-10 text-purple-300/60" />
          <p className="font-heading text-lg font-semibold text-white">
            No playlists yet
          </p>
          <p className="mt-1 text-xs text-purple-200/70">
            Click &ldquo;New Playlist&rdquo; above or use Multi-Select on the Galaxy Feed!
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[310px_1fr]">
          {/* Playlist Sidebar List */}
          <div className="space-y-2.5">
            {playlists.map((pl) => {
              const validCount = pl.trackIds.filter((id) => trackMap.has(id)).length;
              const semiCount = (pl.semiPlaylists || []).length;
              const isSelected = activePlaylist?.id === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(pl.id);
                    setMultiSelectedIds(new Set());
                    setMultiAddSearch('');
                    setMultiAddGenreFilter('All');
                    setEditPanelOpen(false);
                    setRenamingSemiId(null);
                  }}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-3 text-left transition ${
                    isSelected
                      ? 'border-sky-400/60 bg-gradient-to-r from-purple-900/60 to-indigo-900/60 shadow-lg'
                      : 'border-purple-400/20 bg-[#120c2e]/70 hover:border-purple-300/40'
                  }`}
                >
                  <img
                    src={getPlaylistCover(pl)}
                    alt={pl.name}
                    className="h-14 w-14 shrink-0 rounded-xl border border-purple-300/25 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-heading truncate text-sm font-bold text-white">
                        {pl.name}
                      </h4>
                      {!pl.isPublic && (
                        <Lock className="h-3 w-3 shrink-0 text-purple-300/70" />
                      )}
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-purple-200/70">
                      <UserAvatar
                        username={pl.ownerUsername}
                        avatarUrl={
                          userAvatars[pl.ownerUsername.toLowerCase()] || null
                        }
                        sizeClass="h-4 w-4 text-[8px]"
                      />
                      <span className="truncate">
                        by @{pl.ownerUsername} · {validCount}{' '}
                        {validCount === 1 ? 'track' : 'tracks'}
                      </span>
                    </p>
                    {semiCount > 0 && (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-sky-300">
                        <Layers className="h-2.5 w-2.5" />
                        {semiCount}{' '}
                        {semiCount === 1 ? 'semi-playlist' : 'semi-playlists'}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Playlist Detail Panel */}
          {activePlaylist && (
            <div className="galaxy-glass rounded-3xl p-5 sm:p-7">
              {(() => {
                const access = canUserEditPlaylist(
                  activePlaylist,
                  currentUser,
                  isDevMode
                );
                const resolvedAllTracks = activePlaylist.trackIds
                  .map((id) => trackMap.get(id))
                  .filter((t): t is Track => Boolean(t));
                const totalDuration = resolvedAllTracks.reduce(
                  (acc, t) => acc + (t.duration || 0),
                  0
                );

                const semiPlaylists = activePlaylist.semiPlaylists || [];
                const ungroupedIds = getPlaylistUngroupedTrackIds(activePlaylist);
                const ungroupedTracks = ungroupedIds
                  .map((id) => trackMap.get(id))
                  .filter((t): t is Track => Boolean(t));

                const availableToAdd = tracks.filter(
                  (t) => !activePlaylist.trackIds.includes(t.id)
                );

                // Genre counts specifically among availableToAdd songs
                const availableGenreCounts = new Map<string, number>();
                for (const t of availableToAdd) {
                  const g = t.genre || 'Cosmic';
                  availableGenreCounts.set(g, (availableGenreCounts.get(g) || 0) + 1);
                }

                const qAdd = multiAddSearch.trim().toLowerCase();
                const filteredAvailable = availableToAdd.filter((t) => {
                  if (
                    multiAddGenreFilter !== 'All' &&
                    (t.genre || 'Cosmic') !== multiAddGenreFilter
                  ) {
                    return false;
                  }
                  if (!qAdd) return true;
                  return (
                    t.title.toLowerCase().includes(qAdd) ||
                    t.artist.toLowerCase().includes(qAdd) ||
                    (t.genre || '').toLowerCase().includes(qAdd) ||
                    t.uploaderUsername.toLowerCase().includes(qAdd)
                  );
                });

                // Map each trackId to its exact 1-based playback sequence index
                const globalOrderMap = new Map<string, number>();
                resolvedAllTracks.forEach((t, idx) => {
                  globalOrderMap.set(t.id, idx + 1);
                });

                const renderSongRow = (
                  track: Track,
                  localIdx: number,
                  localTotal: number,
                  containerSemiId: string | null
                ) => {
                  const active = currentTrackId === track.id;
                  const globalNum = globalOrderMap.get(track.id) || localIdx + 1;
                  const isFav = favouriteTrackIds.has(track.id);
                  const songCover =
                    track.coverUrl ||
                    generateGalaxyCoverSvg(
                      `${track.id}:${track.title}:${track.uploaderUsername}`
                    );

                  return (
                    <div
                      key={track.id}
                      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 transition ${
                        active
                          ? 'border-sky-400/50 bg-sky-500/15'
                          : 'border-purple-400/15 bg-[#0e0929]/75 hover:border-purple-300/35'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onPlayPlaylist(activePlaylist, false, track.id)
                          }
                          className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-purple-300/25 bg-[#0c0824]"
                        >
                          <img
                            src={songCover}
                            alt={track.title}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-[#09061d]/55 text-white">
                            {active && isPlaying ? (
                              <Pause className="h-4 w-4 fill-current text-sky-300" />
                            ) : (
                              <Play className="ml-0.5 h-4 w-4 fill-current" />
                            )}
                          </span>
                        </button>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white">
                            <span className="mr-1.5 text-xs font-bold text-sky-300/90 tabular-nums">
                              #{globalNum}
                            </span>
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-purple-300/75">
                            {track.artist} · @{track.uploaderUsername} ·{' '}
                            <span className="text-sky-200/80">
                              {track.genre || 'Cosmic'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleFavourite(track.id)}
                          title={
                            isFav ? 'Remove from Favourites' : 'Add to Favourites'
                          }
                          className={`rounded-lg p-1.5 transition ${
                            isFav
                              ? 'text-amber-300'
                              : 'text-purple-300/55 hover:text-amber-200'
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              isFav ? 'fill-amber-300 text-amber-300' : ''
                            }`}
                          />
                        </button>

                        <span className="mr-1 hidden text-xs tabular-nums text-purple-300/70 sm:inline">
                          {formatDuration(track.duration)}
                        </span>

                        {access.canEdit && (
                          <>
                            {semiPlaylists.length > 0 && (
                              <select
                                value={containerSemiId || '__ungrouped__'}
                                onChange={(e) =>
                                  handleReassignSongSection(
                                    activePlaylist,
                                    track.id,
                                    e.target.value,
                                    access.asDevOnly
                                  )
                                }
                                aria-label={`Move ${track.title} to semi-playlist`}
                                className="max-w-[130px] rounded-lg border border-purple-400/25 bg-[#120d31] px-2 py-1 text-[11px] text-purple-100 focus:border-sky-400 focus:outline-none"
                              >
                                <option value="__ungrouped__">Ungrouped</option>
                                {semiPlaylists.map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    ↳ {sp.name}
                                  </option>
                                ))}
                              </select>
                            )}

                            <button
                              type="button"
                              disabled={localIdx === 0}
                              onClick={() =>
                                containerSemiId
                                  ? handleMoveSongInsideSemi(
                                      activePlaylist,
                                      containerSemiId,
                                      localIdx,
                                      -1,
                                      access.asDevOnly
                                    )
                                  : handleMoveUngroupedSong(
                                      activePlaylist,
                                      localIdx,
                                      -1,
                                      access.asDevOnly
                                    )
                              }
                              className="rounded-lg p-1 text-purple-300/70 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                              title="Move song up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={localIdx === localTotal - 1}
                              onClick={() =>
                                containerSemiId
                                  ? handleMoveSongInsideSemi(
                                      activePlaylist,
                                      containerSemiId,
                                      localIdx,
                                      1,
                                      access.asDevOnly
                                    )
                                  : handleMoveUngroupedSong(
                                      activePlaylist,
                                      localIdx,
                                      1,
                                      access.asDevOnly
                                    )
                              }
                              className="rounded-lg p-1 text-purple-300/70 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                              title="Move song down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveTrack(activePlaylist.id, track.id)
                              }
                              className="rounded-lg p-1 text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
                              title="Remove from playlist"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                };

                return (
                  <>
                    {/* Playlist Header */}
                    <div className="flex flex-col justify-between gap-4 border-b border-purple-400/15 pb-5 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-4">
                        <img
                          src={getPlaylistCover(activePlaylist)}
                          alt={activePlaylist.name}
                          className="h-20 w-20 shrink-0 rounded-2xl border border-purple-300/35 object-cover shadow-lg sm:h-24 sm:w-24"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-purple-200">
                              {activePlaylist.isPublic
                                ? 'Public Playlist'
                                : 'Personal / Shared'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenUserProfile?.(activePlaylist.ownerUsername)
                              }
                              className="text-xs text-purple-300/80 hover:text-sky-300 hover:underline"
                            >
                              by @{activePlaylist.ownerUsername}
                            </button>
                            {(activePlaylist.allowAnyoneToEdit ||
                              (activePlaylist.allowedEditors &&
                                activePlaylist.allowedEditors.length > 0)) && (
                              <span
                                className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200"
                                title={
                                  activePlaylist.allowAnyoneToEdit
                                    ? 'Anyone signed in can collaborate'
                                    : `Collaborators: @${activePlaylist.allowedEditors.join(', @')}`
                                }
                              >
                                <Users className="h-3 w-3" />
                                {activePlaylist.allowAnyoneToEdit
                                  ? 'Open Collaboration'
                                  : `${activePlaylist.allowedEditors.length} Collaborator${
                                      activePlaylist.allowedEditors.length === 1
                                        ? ''
                                        : 's'
                                    }`}
                              </span>
                            )}
                          </div>
                          <h3 className="font-heading mt-1 break-words text-xl font-bold text-white sm:text-2xl">
                            {activePlaylist.name}
                          </h3>
                          {activePlaylist.description && (
                            <p className="mt-0.5 text-xs text-purple-200/75">
                              {activePlaylist.description}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-sky-200/80">
                            {resolvedAllTracks.length}{' '}
                            {resolvedAllTracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                            {semiPlaylists.length > 0
                              ? `${semiPlaylists.length} semi-playlist${
                                  semiPlaylists.length === 1 ? '' : 's'
                                } · `
                              : ''}
                            {formatDuration(totalDuration)} total
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={resolvedAllTracks.length === 0}
                          onClick={() => onPlayPlaylist(activePlaylist, false)}
                          className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-40 sm:text-sm"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Play In Order</span>
                        </button>

                        <button
                          type="button"
                          disabled={resolvedAllTracks.length < 2}
                          onClick={() => onPlayPlaylist(activePlaylist, true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-purple-500/15 px-3.5 py-2 text-xs font-semibold text-purple-100 hover:bg-purple-500/25 disabled:opacity-40 sm:text-sm"
                        >
                          <Shuffle className="h-4 w-4 text-sky-300" />
                          <span>Shuffle</span>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyShareUrlToClipboard(
                              buildDeepLinkUrl({ playlistId: activePlaylist.id })
                            );
                            if (ok) {
                              setCopiedPlaylistLink(true);
                              window.setTimeout(
                                () => setCopiedPlaylistLink(false),
                                2000
                              );
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-purple-300/30 bg-[#120c31]/80 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:border-sky-400/50 hover:text-white sm:text-sm"
                          title="Copy Shareable Playlist Deep Link (?playlist=...)"
                        >
                          {copiedPlaylistLink ? (
                            <>
                              <Check className="h-4 w-4 text-emerald-300" />
                              <span className="text-emerald-200">Link Copied!</span>
                            </>
                          ) : (
                            <>
                              <Share2 className="h-4 w-4" />
                              <span>Share</span>
                            </>
                          )}
                        </button>

                        {onCachePlaylistOffline && resolvedAllTracks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void onCachePlaylistOffline(activePlaylist)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:border-emerald-300/60 hover:bg-emerald-500/25 sm:text-sm"
                            title="Save all songs in this playlist into your device's Offline Starlight Vault (0 cloud storage)"
                          >
                            {resolvedAllTracks.every((t) => offlineCachedIds.has(t.id)) ? (
                              <>
                                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                                <span>Saved Offline ({resolvedAllTracks.length})</span>
                              </>
                            ) : (
                              <>
                                <DownloadCloud className="h-4 w-4 text-emerald-300" />
                                <span>
                                  Keep Offline (
                                  {
                                    resolvedAllTracks.filter((t) =>
                                      offlineCachedIds.has(t.id)
                                    ).length
                                  }
                                  /{resolvedAllTracks.length})
                                </span>
                              </>
                            )}
                          </button>
                        )}

                        {access.canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              editPanelOpen
                                ? setEditPanelOpen(false)
                                : openEditPlaylistPanel(activePlaylist)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              editPanelOpen
                                ? 'border-sky-400/60 bg-sky-500/25 text-white'
                                : 'border-purple-300/35 bg-purple-500/15 text-purple-100 hover:bg-purple-500/25'
                            }`}
                          >
                            <Pencil className="h-3.5 w-3.5 text-sky-300" />
                            <span>Edit Playlist</span>
                          </button>
                        )}

                        {access.canEdit && availableToAdd.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMultiAddTargetSemiId('');
                              setMultiAddOpen((p) => !p);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                              multiAddOpen
                                ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                                : 'border-sky-300/35 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25'
                            }`}
                          >
                            <CheckSquare className="h-4 w-4 text-sky-300" />
                            <span>Add Songs</span>
                          </button>
                        )}

                        {access.isOwner && (
                          <button
                            type="button"
                            onClick={() => onDeletePlaylist(activePlaylist.id, false)}
                            title="Delete playlist"
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        )}

                        {isDevMode && !access.isOwner && (
                          <button
                            type="button"
                            onClick={() => onDeletePlaylist(activePlaylist.id, true)}
                            title="Developer Mode: Delete playlist"
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            <span>Dev Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Edit Playlist Picture, Details & Collaborator Access Panel */}
                    {access.canEdit && editPanelOpen && (
                      <form
                        onSubmit={(e) =>
                          handleSavePlaylistSettings(
                            activePlaylist,
                            access.asDevOnly,
                            access.canConfigurePermissions,
                            e
                          )
                        }
                        className="mt-4 space-y-4 rounded-2xl border border-sky-400/35 bg-[#0b0722]/90 p-4"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-heading text-sm font-bold text-white">
                            Edit Playlist Profile Picture, Details & Collaborators
                          </h4>
                          <button
                            type="button"
                            onClick={() => setEditPanelOpen(false)}
                            className="text-purple-300/70 hover:text-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <input
                          ref={editCoverInputRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              if (editCoverPreview) URL.revokeObjectURL(editCoverPreview);
                              setEditCoverFile(f);
                              setEditCoverPreview(URL.createObjectURL(f));
                              setEditRemoveCover(false);
                            }
                            e.target.value = '';
                          }}
                          className="hidden"
                        />

                        <div className="flex flex-wrap items-center gap-4">
                          <img
                            src={
                              editCoverPreview
                                ? editCoverPreview
                                : editRemoveCover
                                ? generateGalaxyCoverSvg(
                                    `playlist:${activePlaylist.id}:${editName || activePlaylist.name}`
                                  )
                                : getPlaylistCover(activePlaylist)
                            }
                            alt={editName}
                            className="h-20 w-20 shrink-0 rounded-2xl border border-purple-300/35 object-cover shadow"
                          />
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-white">
                              Custom Playlist Profile Picture
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => editCoverInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30"
                              >
                                <ImageIcon className="h-3.5 w-3.5 text-sky-300" />
                                <span>Upload Picture</span>
                              </button>

                              {(editCoverPreview ||
                                (!editRemoveCover && activePlaylist.coverUrl)) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editCoverPreview)
                                      URL.revokeObjectURL(editCoverPreview);
                                    setEditCoverPreview(null);
                                    setEditCoverFile(null);
                                    setEditRemoveCover(true);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-purple-500/10 px-2.5 py-1.5 text-xs text-purple-200 hover:bg-purple-500/20"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Reset Galaxy Art</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-purple-100">
                              Playlist Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none sm:text-sm"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-purple-100">
                              Description
                            </label>
                            <input
                              type="text"
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none sm:text-sm"
                            />
                          </div>
                        </div>

                        {access.canConfigurePermissions && (
                          <div className="rounded-2xl border border-purple-400/20 bg-[#110b2e]/85 p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                                <UserCheck className="h-3.5 w-3.5 text-sky-300" />
                                Who Can Edit This Playlist
                              </span>
                              <div className="flex flex-wrap items-center gap-3">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-purple-200">
                                  <input
                                    type="checkbox"
                                    checked={editIsPublic}
                                    onChange={(e) => setEditIsPublic(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded accent-sky-400"
                                  />
                                  <span>Publicly visible</span>
                                </label>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-sky-200">
                                  <input
                                    type="checkbox"
                                    checked={editAllowAnyone}
                                    onChange={(e) =>
                                      setEditAllowAnyone(e.target.checked)
                                    }
                                    className="h-3.5 w-3.5 rounded accent-sky-400"
                                  />
                                  <span>Any signed-in user can edit</span>
                                </label>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={editEditorInput}
                                onChange={(e) => setEditEditorInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && editEditorInput.trim()) {
                                    e.preventDefault();
                                    setEditAllowedEditors((prev) =>
                                      normalizeEditorUsernames([
                                        ...prev,
                                        editEditorInput,
                                      ])
                                    );
                                    setEditEditorInput('');
                                  }
                                }}
                                placeholder="Grant @username access to edit playlist & semi-playlists..."
                                className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={!editEditorInput.trim()}
                                onClick={() => {
                                  setEditAllowedEditors((prev) =>
                                    normalizeEditorUsernames([
                                      ...prev,
                                      editEditorInput,
                                    ])
                                  );
                                  setEditEditorInput('');
                                }}
                                className="rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                              >
                                Add @User
                              </button>
                            </div>

                            {editAllowedEditors.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {editAllowedEditors.map((u) => (
                                  <span
                                    key={u}
                                    className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-100"
                                  >
                                    @{u}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditAllowedEditors((prev) =>
                                          prev.filter(
                                            (item) =>
                                              item.toLowerCase() !== u.toLowerCase()
                                          )
                                        )
                                      }
                                      className="text-sky-200/70 hover:text-white"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditPanelOpen(false)}
                            className="rounded-xl px-3.5 py-1.5 text-xs text-purple-300 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingPlaylistEdit}
                            className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-45"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>
                              {savingPlaylistEdit ? 'Saving...' : 'Save Playlist'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Multi-Select Song Picker WITH Genre Tag Filters & Semi-Playlist Target */}
                    {access.canEdit && multiAddOpen && availableToAdd.length > 0 && (
                      <div className="mt-4 space-y-3 rounded-2xl border border-sky-400/30 bg-[#0b0722]/85 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-100">
                            <ListPlus className="h-4 w-4 text-sky-300" />
                            Choose Songs to Add ({multiSelectedIds.size} selected)
                          </span>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {semiPlaylists.length > 0 && (
                              <select
                                value={multiAddTargetSemiId}
                                onChange={(e) =>
                                  setMultiAddTargetSemiId(e.target.value)
                                }
                                aria-label="Target semi-playlist"
                                className="rounded-xl border border-sky-400/35 bg-[#120d31] px-2.5 py-1 text-xs text-sky-100 focus:outline-none"
                              >
                                <option value="">Add to: Main / Ungrouped</option>
                                {semiPlaylists.map((sp) => (
                                  <option key={sp.id} value={sp.id}>
                                    Add to Semi-Playlist: {sp.name}
                                  </option>
                                ))}
                              </select>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setMultiSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  filteredAvailable.forEach((t) => next.add(t.id));
                                  return next;
                                })
                              }
                              className="font-semibold text-sky-300 hover:underline"
                            >
                              Select Shown ({filteredAvailable.length})
                            </button>
                            {multiSelectedIds.size > 0 && (
                              <button
                                type="button"
                                onClick={() => setMultiSelectedIds(new Set())}
                                className="text-purple-300/75 hover:text-white"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Genre Tag Filter Pills */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-300/80">
                            <Tag className="h-3 w-3 text-sky-300" />
                            Genre Filter:
                          </span>
                          <button
                            type="button"
                            onClick={() => setMultiAddGenreFilter('All')}
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                              multiAddGenreFilter === 'All'
                                ? 'border-sky-400/60 bg-sky-500/25 text-white'
                                : 'border-purple-400/20 bg-[#120d31] text-purple-200/75 hover:text-white'
                            }`}
                          >
                            All Genres ({availableToAdd.length})
                          </button>
                          {Array.from(availableGenreCounts.entries()).map(
                            ([gName, count]) => (
                              <button
                                key={gName}
                                type="button"
                                onClick={() => setMultiAddGenreFilter(gName)}
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                                  multiAddGenreFilter === gName
                                    ? 'border-sky-400/60 bg-sky-500/25 text-white'
                                    : 'border-purple-400/20 bg-[#120d31] text-purple-200/75 hover:text-white'
                                }`}
                              >
                                {gName} ({count})
                              </button>
                            )
                          )}
                        </div>

                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-purple-300/60" />
                          <input
                            type="text"
                            value={multiAddSearch}
                            onChange={(e) => setMultiAddSearch(e.target.value)}
                            placeholder="Search available songs by title, artist, genre, or @uploader..."
                            className="w-full rounded-xl border border-purple-400/25 bg-[#120d31] py-1.5 pl-8 pr-3 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                          />
                        </div>

                        <div className="grid max-h-48 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                          {filteredAvailable.map((t) => {
                            const checked = multiSelectedIds.has(t.id);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => toggleSetItem(setMultiSelectedIds, t.id)}
                                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                                  checked
                                    ? 'border-sky-400/65 bg-sky-500/20 text-white'
                                    : 'border-purple-400/15 bg-[#130d33]/75 text-purple-200 hover:border-purple-300/40'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold">{t.title}</p>
                                  <p className="truncate text-[11px] text-purple-300/70">
                                    {t.genre || 'Cosmic'} · {t.artist} · @
                                    {t.uploaderUsername}
                                  </p>
                                </div>
                                <span
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    checked
                                      ? 'border-sky-300 bg-sky-400 text-[#09061d]'
                                      : 'border-purple-300/40'
                                  }`}
                                >
                                  {checked && <Check className="h-3 w-3 stroke-[3]" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setMultiAddOpen(false);
                              setMultiSelectedIds(new Set());
                            }}
                            className="rounded-xl px-3 py-1.5 text-xs text-purple-300 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={addingBatch || multiSelectedIds.size === 0}
                            onClick={async () => {
                              setAddingBatch(true);
                              try {
                                await onAddTracksToPlaylist(
                                  activePlaylist.id,
                                  Array.from(multiSelectedIds),
                                  multiAddTargetSemiId || null
                                );
                                setMultiSelectedIds(new Set());
                                setMultiAddOpen(false);
                              } finally {
                                setAddingBatch(false);
                              }
                            }}
                            className="galaxy-btn-primary rounded-xl px-4 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                          >
                            {addingBatch
                              ? 'Adding...'
                              : `Add ${multiSelectedIds.size} Selected ${
                                  multiSelectedIds.size === 1 ? 'Song' : 'Songs'
                                }`}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Create Semi-Playlist Bar (Creator, Collaborator, or Dev Mode) */}
                    {access.canEdit && (
                      <form
                        onSubmit={(e) =>
                          handleCreateSemiPlaylist(
                            activePlaylist,
                            access.asDevOnly,
                            e
                          )
                        }
                        className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-purple-400/20 bg-[#100a2c]/80 p-3"
                      >
                        <Layers className="h-4 w-4 shrink-0 text-sky-300" />
                        <input
                          type="text"
                          value={newSemiName}
                          onChange={(e) => setNewSemiName(e.target.value)}
                          placeholder="Create a semi-playlist section (e.g. Act I · Opening Nebula)..."
                          className="min-w-[180px] flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!newSemiName.trim()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3.5 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                          <span>Add Semi-Playlist</span>
                        </button>
                      </form>
                    )}

                    {/* Ordered Semi-Playlists + Ordered Songs Inside Each */}
                    <div className="mt-5 space-y-4">
                      {semiPlaylists.map((sp, spIdx) => {
                        const semiTracks = sp.trackIds
                          .map((id) => trackMap.get(id))
                          .filter((t): t is Track => Boolean(t));
                        const semiDur = semiTracks.reduce(
                          (sum, t) => sum + (t.duration || 0),
                          0
                        );

                        return (
                          <div
                            key={sp.id}
                            className="space-y-2.5 rounded-2xl border border-indigo-400/30 bg-[#0b0724]/85 p-3.5 sm:p-4"
                          >
                            {/* Semi-Playlist Header (No extra profile picture needed) */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-400/15 pb-2.5">
                              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-gradient-to-br from-purple-600/70 to-sky-600/70 px-2 text-xs font-bold text-white">
                                  §{spIdx + 1}
                                </span>

                                {renamingSemiId === sp.id ? (
                                  <div className="flex flex-1 items-center gap-1.5">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={renamingSemiValue}
                                      onChange={(e) =>
                                        setRenamingSemiValue(e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleRenameSemiPlaylist(
                                            activePlaylist,
                                            sp.id,
                                            renamingSemiValue,
                                            access.asDevOnly
                                          );
                                        }
                                      }}
                                      className="min-w-0 flex-1 rounded-lg border border-sky-400/50 bg-[#0c0824] px-2.5 py-1 text-xs font-semibold text-white focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRenameSemiPlaylist(
                                          activePlaylist,
                                          sp.id,
                                          renamingSemiValue,
                                          access.asDevOnly
                                        )
                                      }
                                      className="rounded-lg bg-sky-500/30 px-2.5 py-1 text-[11px] font-bold text-white"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRenamingSemiId(null)}
                                      className="px-1.5 text-[11px] text-purple-300"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <div className="min-w-0">
                                    <h4 className="font-heading truncate text-sm font-bold text-sky-100 sm:text-base">
                                      {sp.name}
                                    </h4>
                                    <p className="text-[11px] text-purple-300/70">
                                      Semi-Playlist #{spIdx + 1} · {semiTracks.length}{' '}
                                      {semiTracks.length === 1 ? 'song' : 'songs'} ·{' '}
                                      {formatDuration(semiDur)}
                                    </p>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                {semiTracks.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPlayPlaylist(
                                        activePlaylist,
                                        false,
                                        semiTracks[0].id
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-100 hover:bg-sky-500/25"
                                    title="Play starting from this semi-playlist in order"
                                  >
                                    <Play className="h-3 w-3 fill-current" />
                                    <span>Play</span>
                                  </button>
                                )}

                                {access.canEdit && (
                                  <>
                                    {availableToAdd.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setMultiAddTargetSemiId(sp.id);
                                          setMultiAddOpen(true);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-xl border border-purple-300/30 bg-purple-500/15 px-2.5 py-1 text-[11px] font-medium text-purple-100 hover:bg-purple-500/25"
                                        title={`Add songs into ${sp.name}`}
                                      >
                                        <Plus className="h-3 w-3" />
                                        <span>Add Songs</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenamingSemiId(sp.id);
                                        setRenamingSemiValue(sp.name);
                                      }}
                                      className="rounded-lg p-1 text-purple-300/75 hover:bg-purple-500/20 hover:text-white"
                                      title="Rename semi-playlist"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      disabled={spIdx === 0}
                                      onClick={() =>
                                        handleMoveSemiPlaylist(
                                          activePlaylist,
                                          spIdx,
                                          -1,
                                          access.asDevOnly
                                        )
                                      }
                                      className="rounded-lg p-1 text-purple-300/75 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                                      title="Move semi-playlist earlier in order"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      disabled={spIdx === semiPlaylists.length - 1}
                                      onClick={() =>
                                        handleMoveSemiPlaylist(
                                          activePlaylist,
                                          spIdx,
                                          1,
                                          access.asDevOnly
                                        )
                                      }
                                      className="rounded-lg p-1 text-purple-300/75 hover:bg-purple-500/20 hover:text-white disabled:opacity-30"
                                      title="Move semi-playlist later in order"
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDissolveSemiPlaylist(
                                          activePlaylist,
                                          sp.id,
                                          true,
                                          access.asDevOnly
                                        )
                                      }
                                      className="rounded-lg p-1 text-rose-300/80 hover:bg-rose-500/20 hover:text-rose-200"
                                      title="Remove semi-playlist header (keeps songs in Ungrouped)"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {semiTracks.length === 0 ? (
                              <p className="py-3 text-center text-xs text-purple-300/65">
                                Empty semi-playlist — click &ldquo;Add Songs&rdquo; or move tracks below into &ldquo;{sp.name}&rdquo;.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {semiTracks.map((track, idx) =>
                                  renderSongRow(
                                    track,
                                    idx,
                                    semiTracks.length,
                                    sp.id
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Ungrouped / Main Playlist Songs */}
                      {(semiPlaylists.length === 0 || ungroupedTracks.length > 0) && (
                        <div className="space-y-2">
                          {semiPlaylists.length > 0 && (
                            <div className="flex items-center justify-between px-1 pt-1">
                              <h4 className="font-heading text-xs font-bold uppercase tracking-wider text-purple-300/85">
                                Additional / Ungrouped Songs (Plays After Semi-Playlists)
                              </h4>
                              <span className="text-[11px] text-purple-300/65">
                                {ungroupedTracks.length}{' '}
                                {ungroupedTracks.length === 1 ? 'song' : 'songs'}
                              </span>
                            </div>
                          )}

                          {ungroupedTracks.length === 0 &&
                          semiPlaylists.length === 0 ? (
                            <p className="py-8 text-center text-xs text-purple-300/70">
                              This playlist has no songs yet. Click &ldquo;Add Songs&rdquo; above to filter by genre tags and pick tracks!
                            </p>
                          ) : (
                            ungroupedTracks.map((track, idx) =>
                              renderSongRow(
                                track,
                                idx,
                                ungroupedTracks.length,
                                null
                              )
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
