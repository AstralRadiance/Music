import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Hash,
  Layers,
  Mic2,
  Music2,
  Plus,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Track, User } from '../types';
import {
  canUserEditTrack,
  normalizeEditorUsernames,
} from '../utils/clientFavourites';
import { GENRE_PRESETS, normalizeSubGenres } from '../utils/genreTaxonomy';
import { SubGenreTagInput } from './SubGenreTagInput';

export type SubGenreMassMode = 'add' | 'remove' | 'replace';
export type EditorsMassMode = 'keep' | 'add' | 'remove' | 'replace';
export type OpenEditMassMode = 'keep' | 'enable' | 'disable';

export interface BulkEditTracksChanges {
  updateGenre: boolean;
  genre: string;

  updateSubGenres: boolean;
  subGenreMode: SubGenreMassMode;
  subGenres: string[];

  updateComposer: boolean;
  composer: string;

  updatePermissions: boolean;
  openEditMode: OpenEditMassMode;
  editorsMode: EditorsMassMode;
  editors: string[];
}

type MassEditTab = 'genre' | 'subgenres' | 'composer' | 'permissions';

interface BulkEditTracksModalProps {
  isOpen: boolean;
  selectedTracks: Track[];
  allTracks: Track[];
  currentUser: User | null;
  isDevMode: boolean;
  initialTab?: MassEditTab;
  onClose: () => void;
  onApplyBulkEdit: (
    changes: BulkEditTracksChanges,
    onProgress: (done: number, total: number) => void
  ) => Promise<void>;
}

export const BulkEditTracksModal: React.FC<BulkEditTracksModalProps> = ({
  isOpen,
  selectedTracks,
  allTracks,
  currentUser,
  isDevMode,
  initialTab = 'genre',
  onClose,
  onApplyBulkEdit,
}) => {
  const [activeTab, setActiveTab] = useState<MassEditTab>(initialTab);

  // 1. Main Genre state
  const [updateGenre, setUpdateGenre] = useState(false);
  const [genre, setGenre] = useState('');

  // 2. Sub-Genre Tags state
  const [updateSubGenres, setUpdateSubGenres] = useState(false);
  const [subGenreMode, setSubGenreMode] = useState<SubGenreMassMode>('add');
  const [subGenres, setSubGenres] = useState<string[]>([]);
  const [removeSubGenreSet, setRemoveSubGenreSet] = useState<Set<string>>(
    new Set()
  );

  // 3. Composer / Artist state
  const [updateComposer, setUpdateComposer] = useState(false);
  const [composer, setComposer] = useState('');

  // 4. Edit Permissions state
  const [updatePermissions, setUpdatePermissions] = useState(false);
  const [openEditMode, setOpenEditMode] = useState<OpenEditMassMode>('keep');
  const [editorsMode, setEditorsMode] = useState<EditorsMassMode>('keep');
  const [editors, setEditors] = useState<string[]>([]);
  const [editorDraft, setEditorDraft] = useState('');
  const [removeEditorsSet, setRemoveEditorsSet] = useState<Set<string>>(
    new Set()
  );

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setUpdateGenre(false);
      setGenre('');
      setUpdateSubGenres(false);
      setSubGenreMode('add');
      setSubGenres([]);
      setRemoveSubGenreSet(new Set());
      setUpdateComposer(false);
      setComposer('');
      setUpdatePermissions(false);
      setOpenEditMode('keep');
      setEditorsMode('keep');
      setEditors([]);
      setEditorDraft('');
      setRemoveEditorsSet(new Set());
      setProgress(null);
      setError(null);
    }
  }, [isOpen, initialTab]);

  // Tracks editable for metadata (owner, granted collaborator, or Developer Mode)
  const metadataEditableTracks = useMemo(
    () =>
      selectedTracks.filter(
        (t) => canUserEditTrack(t, currentUser, isDevMode).canEdit
      ),
    [selectedTracks, currentUser, isDevMode]
  );

  // Tracks editable for permissions (owner or Developer Mode only)
  const permissionEditableTracks = useMemo(
    () =>
      selectedTracks.filter(
        (t) =>
          isDevMode || Boolean(currentUser && currentUser.id === t.uploaderId)
      ),
    [selectedTracks, currentUser, isDevMode]
  );

  // Dominant genre among selected tracks for smart sub-genre suggestions
  const dominantGenre = useMemo(() => {
    if (updateGenre && genre.trim()) return genre.trim();
    const counts = new Map<string, number>();
    for (const t of metadataEditableTracks) {
      const g = t.genre || 'Cosmic';
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    let best = 'Cosmic';
    let bestCount = 0;
    counts.forEach((cnt, g) => {
      if (cnt > bestCount) {
        best = g;
        bestCount = cnt;
      }
    });
    return best;
  }, [metadataEditableTracks, updateGenre, genre]);

  // Existing primary genres across the catalog
  const genreSuggestions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of allTracks) {
      if (t.genre) counts.set(t.genre, (counts.get(t.genre) || 0) + 1);
    }
    const sortedCatalog = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([g]) => g);
    return Array.from(new Set([...sortedCatalog, ...GENRE_PRESETS])).slice(
      0,
      16
    );
  }, [allTracks]);

  // Existing composer/artist names across the catalog
  const composerSuggestions = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const t of allTracks) {
      const a = (t.artist || '').trim();
      if (!a) continue;
      const lower = a.toLowerCase();
      const prev = counts.get(lower);
      counts.set(lower, {
        label: prev ? prev.label : a,
        count: (prev?.count || 0) + 1,
      });
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 12);
  }, [allTracks]);

  // Existing sub-genres across selected editable tracks (for Remove mode)
  const existingSubGenresOnSelection = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const t of metadataEditableTracks) {
      for (const sg of t.subGenres || []) {
        const lower = sg.toLowerCase();
        const prev = map.get(lower);
        map.set(lower, {
          label: prev ? prev.label : sg,
          count: (prev?.count || 0) + 1,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  }, [metadataEditableTracks]);

  // Existing collaborators across permission-editable tracks (for Remove mode)
  const existingCollaboratorsOnSelection = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const t of permissionEditableTracks) {
      for (const u of t.allowedEditors || []) {
        const lower = u.toLowerCase();
        const prev = map.get(lower);
        map.set(lower, {
          label: prev ? prev.label : u,
          count: (prev?.count || 0) + 1,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  }, [permissionEditableTracks]);

  if (!isOpen) return null;

  const commitEditorDraft = () => {
    const clean = normalizeEditorUsernames([...editors, editorDraft]);
    setEditors(clean);
    setEditorDraft('');
    if (editorsMode === 'keep') setEditorsMode('add');
    setUpdatePermissions(true);
  };

  const activeChangeCount =
    (updateGenre ? 1 : 0) +
    (updateSubGenres ? 1 : 0) +
    (updateComposer ? 1 : 0) +
    (updatePermissions ? 1 : 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Include any uncommitted @username draft in permissions
    const finalAddedEditors = editorDraft.trim()
      ? normalizeEditorUsernames([...editors, editorDraft])
      : editors;

    if (activeChangeCount === 0) {
      setError(
        'Configure at least one change (Main Genre, Sub-Genres, Composer, or Edit Permissions) before applying.'
      );
      return;
    }

    if (updateGenre && !genre.trim()) {
      setActiveTab('genre');
      setError('Please enter or select a Main Genre name.');
      return;
    }

    const effectiveSubGenreList =
      subGenreMode === 'remove'
        ? Array.from(removeSubGenreSet)
        : normalizeSubGenres(subGenres);

    if (updateSubGenres) {
      if (subGenreMode === 'add' && effectiveSubGenreList.length === 0) {
        setActiveTab('subgenres');
        setError('Choose or type at least one sub-genre tag to add.');
        return;
      }
      if (subGenreMode === 'remove' && effectiveSubGenreList.length === 0) {
        setActiveTab('subgenres');
        setError('Select at least one existing sub-genre tag to remove.');
        return;
      }
    }

    if (updateComposer && !composer.trim()) {
      setActiveTab('composer');
      setError('Please enter or choose a Composer / Artist name.');
      return;
    }

    const effectiveEditorsList =
      editorsMode === 'remove'
        ? Array.from(removeEditorsSet)
        : finalAddedEditors;

    if (updatePermissions) {
      if (permissionEditableTracks.length === 0) {
        setActiveTab('permissions');
        setError(
          'Only track uploaders or Developer Mode can change edit permissions on selected songs.'
        );
        return;
      }
      if (openEditMode === 'keep' && editorsMode === 'keep') {
        setActiveTab('permissions');
        setError(
          'Choose an Open Editing setting or Collaborator change under Edit Permissions.'
        );
        return;
      }
      if (editorsMode === 'add' && effectiveEditorsList.length === 0) {
        setActiveTab('permissions');
        setError('Enter at least one @username to grant edit access.');
        return;
      }
      if (editorsMode === 'remove' && effectiveEditorsList.length === 0) {
        setActiveTab('permissions');
        setError('Select at least one existing @username to remove.');
        return;
      }
    }

    if (
      (updateGenre || updateSubGenres || updateComposer) &&
      metadataEditableTracks.length === 0
    ) {
      setError(
        'You do not have edit permission on any of the selected tracks.'
      );
      return;
    }

    setBusy(true);
    try {
      await onApplyBulkEdit(
        {
          updateGenre,
          genre: genre.trim(),
          updateSubGenres,
          subGenreMode,
          subGenres: effectiveSubGenreList,
          updateComposer,
          composer: composer.trim(),
          updatePermissions,
          openEditMode,
          editorsMode,
          editors: effectiveEditorsList,
        },
        (done, total) => setProgress({ done, total })
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Mass update failed.'
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const skippedMetadataCount =
    selectedTracks.length - metadataEditableTracks.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050311]/85 p-3 backdrop-blur-md sm:p-4"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="galaxy-glass relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close mass edit modal"
          className="absolute right-4 top-4 rounded-full p-2 text-purple-200/70 transition hover:bg-purple-500/20 hover:text-white disabled:opacity-40"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 via-indigo-500 to-sky-500 shadow-lg shadow-purple-900/50">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              Mass Edit Selected Songs ({selectedTracks.length})
            </h2>
            <p className="text-xs text-purple-200/75">
              Batch-update Main Genre, Sub-Genres, Composer names, or Edit Permissions at once
            </p>
          </div>
        </div>

        {skippedMetadataCount > 0 && (
          <div className="mb-3.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs text-amber-100">
            {metadataEditableTracks.length} of {selectedTracks.length} selected{' '}
            {selectedTracks.length === 1 ? 'song is' : 'songs are'} editable by you (
            {skippedMetadataCount} without edit access will be skipped).
          </div>
        )}

        {metadataEditableTracks.length === 0 &&
        permissionEditableTracks.length === 0 ? (
          <div className="rounded-2xl border border-purple-400/20 bg-[#0c0824]/80 p-6 text-center text-xs text-purple-200/80">
            You don&apos;t have edit permission on any of the selected songs. Select your own uploads, shared songs, or unlock Developer Mode to mass-edit tracks.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* 4-Category Selector Tabs */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-purple-400/25 bg-[#0a0720] p-1.5 sm:grid-cols-4">
              {(
                [
                  {
                    id: 'genre',
                    label: 'Main Genre',
                    icon: Music2,
                    configured: updateGenre,
                  },
                  {
                    id: 'subgenres',
                    label: 'Sub-Genres',
                    icon: Hash,
                    configured: updateSubGenres,
                  },
                  {
                    id: 'composer',
                    label: 'Composer',
                    icon: Mic2,
                    configured: updateComposer,
                  },
                  {
                    id: 'permissions',
                    label: 'Permissions',
                    icon: UserCheck,
                    configured: updatePermissions,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setError(null);
                    }}
                    className={`relative flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                      isActive
                        ? 'bg-gradient-to-r from-purple-600 to-sky-600 text-white shadow'
                        : 'text-purple-200/75 hover:bg-purple-500/15 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                    {tab.configured && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-emerald-300 ring-2 ring-emerald-400/30"
                        title="Staged for mass update"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* ================= TAB 1: MAIN GENRE ================= */}
            {activeTab === 'genre' && (
              <div className="space-y-3 rounded-2xl border border-purple-400/25 bg-[#0b0722]/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Mass Change Main Genre Tag
                    </h3>
                    <p className="text-[11px] text-purple-200/70">
                      Sets the primary genre on {metadataEditableTracks.length}{' '}
                      editable {metadataEditableTracks.length === 1 ? 'song' : 'songs'}.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-100">
                    <input
                      type="checkbox"
                      checked={updateGenre}
                      onChange={(e) => setUpdateGenre(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span>Apply Genre Change</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {genreSuggestions.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setGenre(preset);
                        setUpdateGenre(true);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        updateGenre && genre === preset
                          ? 'border-sky-400/70 bg-sky-500/25 text-sky-100 shadow-sm'
                          : 'border-purple-400/20 bg-[#0c0824]/80 text-purple-200/75 hover:border-purple-300/45 hover:text-white'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  disabled={busy}
                  value={genre}
                  onChange={(e) => {
                    setGenre(e.target.value);
                    setUpdateGenre(Boolean(e.target.value.trim()));
                  }}
                  placeholder="Type any main genre (e.g. Deltarune, Cosmic Synthwave, Soundtrack)..."
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2.5 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                />
              </div>
            )}

            {/* ================= TAB 2: SUB-GENRE TAGS ================= */}
            {activeTab === 'subgenres' && (
              <div className="space-y-3 rounded-2xl border border-purple-400/25 bg-[#0b0722]/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Mass Change Sub-Genre Tags
                    </h3>
                    <p className="text-[11px] text-purple-200/70">
                      Add, remove, or replace #sub-genre tags across{' '}
                      {metadataEditableTracks.length} editable{' '}
                      {metadataEditableTracks.length === 1 ? 'song' : 'songs'}.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-100">
                    <input
                      type="checkbox"
                      checked={updateSubGenres}
                      onChange={(e) => setUpdateSubGenres(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span>Apply Sub-Genre Change</span>
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-purple-400/20 bg-[#08051a] p-1">
                  {(
                    [
                      { id: 'add', label: 'Add Tags' },
                      { id: 'remove', label: 'Remove Tags' },
                      { id: 'replace', label: 'Replace All' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSubGenreMode(opt.id);
                        if (opt.id === 'replace') setUpdateSubGenres(true);
                        setError(null);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                        subGenreMode === opt.id
                          ? 'bg-purple-600/80 text-white'
                          : 'text-purple-200/75 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {subGenreMode === 'remove' ? (
                  <div className="space-y-2 rounded-xl border border-purple-400/15 bg-[#0c0824]/80 p-3">
                    {existingSubGenresOnSelection.length === 0 ? (
                      <p className="py-2 text-center text-xs text-purple-300/70">
                        None of the selected songs currently have sub-genre tags.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {existingSubGenresOnSelection.map(({ label, count }) => {
                          const checked = removeSubGenreSet.has(
                            label.toLowerCase()
                          );
                          return (
                            <button
                              key={label}
                              type="button"
                              onClick={() => {
                                setRemoveSubGenreSet((prev) => {
                                  const next = new Set(prev);
                                  const key = label.toLowerCase();
                                  if (next.has(key)) next.delete(key);
                                  else next.add(key);
                                  setUpdateSubGenres(next.size > 0);
                                  return next;
                                });
                              }}
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                                checked
                                  ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                                  : 'border-purple-400/25 bg-[#09061d] text-purple-200/80 hover:border-rose-300/45'
                              }`}
                            >
                              {checked ? (
                                <Check className="h-3 w-3 text-rose-300" />
                              ) : (
                                <Hash className="h-3 w-3 text-purple-300/70" />
                              )}
                              <span>{label}</span>
                              <span className="text-[10px] opacity-70">
                                ({count})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <SubGenreTagInput
                    genre={dominantGenre}
                    value={subGenres}
                    onChange={(next) => {
                      setSubGenres(next);
                      setUpdateSubGenres(
                        next.length > 0 || subGenreMode === 'replace'
                      );
                    }}
                    allTracks={allTracks}
                    disabled={busy}
                    label={
                      subGenreMode === 'add'
                        ? 'Sub-Genre Tags to Add'
                        : 'New Sub-Genre Tags (Replaces Existing)'
                    }
                    helperText={
                      subGenreMode === 'add'
                        ? 'Preserves existing sub-genre tags on each song and adds these.'
                        : 'Leave empty with Apply checked to clear all sub-genre tags on selected songs.'
                    }
                  />
                )}
              </div>
            )}

            {/* ================= TAB 3: COMPOSER / ARTIST ================= */}
            {activeTab === 'composer' && (
              <div className="space-y-3 rounded-2xl border border-purple-400/25 bg-[#0b0722]/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Mass Change Composer / Artist Name
                    </h3>
                    <p className="text-[11px] text-purple-200/70">
                      Sets the Composer / Artist credit across{' '}
                      {metadataEditableTracks.length} editable{' '}
                      {metadataEditableTracks.length === 1 ? 'song' : 'songs'}.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-100">
                    <input
                      type="checkbox"
                      checked={updateComposer}
                      onChange={(e) => setUpdateComposer(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span>Apply Composer Change</span>
                  </label>
                </div>

                {composerSuggestions.length > 0 && (
                  <div className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-purple-300/65">
                      Existing Composers / Artists in Catalog
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {composerSuggestions.map(({ label, count }) => (
                        <button
                          key={label}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setComposer(label);
                            setUpdateComposer(true);
                          }}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            updateComposer &&
                            composer.trim().toLowerCase() ===
                              label.toLowerCase()
                              ? 'border-sky-400/70 bg-sky-500/25 text-sky-100 shadow-sm'
                              : 'border-purple-400/20 bg-[#0c0824]/80 text-purple-200/75 hover:border-purple-300/45 hover:text-white'
                          }`}
                        >
                          <span>{label}</span>
                          <span className="ml-1 text-[10px] opacity-65">
                            ({count})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  disabled={busy}
                  value={composer}
                  onChange={(e) => {
                    setComposer(e.target.value);
                    setUpdateComposer(Boolean(e.target.value.trim()));
                  }}
                  placeholder="Enter Composer / Artist name (e.g. Toby Fox)..."
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2.5 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                />
              </div>
            )}

            {/* ================= TAB 4: EDIT PERMISSIONS ================= */}
            {activeTab === 'permissions' && (
              <div className="space-y-3.5 rounded-2xl border border-purple-400/25 bg-[#0b0722]/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Mass Change Song Edit Permissions
                    </h3>
                    <p className="text-[11px] text-purple-200/70">
                      Applies to {permissionEditableTracks.length} selected{' '}
                      {permissionEditableTracks.length === 1 ? 'song' : 'songs'}{' '}
                      where you are the uploader or in Developer Mode.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-100">
                    <input
                      type="checkbox"
                      checked={updatePermissions}
                      onChange={(e) => setUpdatePermissions(e.target.checked)}
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span>Apply Permission Change</span>
                  </label>
                </div>

                {permissionEditableTracks.length === 0 ? (
                  <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
                    Only the original uploader (or Developer Mode) can modify edit permissions on a song.
                  </div>
                ) : (
                  <>
                    {/* Open Community Editing */}
                    <div className="space-y-1.5">
                      <span className="block text-xs font-semibold text-purple-100">
                        Open Editing (Any Signed-In User)
                      </span>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                        {(
                          [
                            { id: 'keep', label: 'Keep Unchanged' },
                            { id: 'enable', label: 'Allow Anyone Signed In' },
                            { id: 'disable', label: 'Specific Users Only' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setOpenEditMode(opt.id);
                              if (opt.id !== 'keep') setUpdatePermissions(true);
                            }}
                            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                              openEditMode === opt.id
                                ? 'border-sky-400/65 bg-sky-500/25 text-sky-100'
                                : 'border-purple-400/20 bg-[#0c0824] text-purple-200/75 hover:border-purple-300/40 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Specific @username Collaborators */}
                    <div className="space-y-2 border-t border-purple-400/15 pt-3">
                      <span className="block text-xs font-semibold text-purple-100">
                        Collaborator @Usernames
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {(
                          [
                            { id: 'keep', label: 'Keep Unchanged' },
                            { id: 'add', label: 'Add @Users' },
                            { id: 'remove', label: 'Remove @Users' },
                            { id: 'replace', label: 'Replace List' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditorsMode(opt.id);
                              if (opt.id !== 'keep') setUpdatePermissions(true);
                              setError(null);
                            }}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                              editorsMode === opt.id
                                ? 'border-purple-400/70 bg-purple-600/40 text-white'
                                : 'border-purple-400/20 bg-[#0c0824] text-purple-200/75 hover:border-purple-300/40 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {editorsMode === 'remove' && (
                        <div className="rounded-xl border border-purple-400/15 bg-[#0c0824]/80 p-3">
                          {existingCollaboratorsOnSelection.length === 0 ? (
                            <p className="text-center text-xs text-purple-300/70">
                              No specific @username collaborators are set on the selected songs.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {existingCollaboratorsOnSelection.map(
                                ({ label, count }) => {
                                  const checked = removeEditorsSet.has(
                                    label.toLowerCase()
                                  );
                                  return (
                                    <button
                                      key={label}
                                      type="button"
                                      onClick={() => {
                                        setRemoveEditorsSet((prev) => {
                                          const next = new Set(prev);
                                          const key = label.toLowerCase();
                                          if (next.has(key)) next.delete(key);
                                          else next.add(key);
                                          setUpdatePermissions(true);
                                          return next;
                                        });
                                      }}
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                                        checked
                                          ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                                          : 'border-purple-400/25 bg-[#09061d] text-purple-200/80 hover:border-rose-300/45'
                                      }`}
                                    >
                                      <span>@{label}</span>
                                      <span className="text-[10px] opacity-70">
                                        ({count})
                                      </span>
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {(editorsMode === 'add' || editorsMode === 'replace') && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              disabled={busy}
                              value={editorDraft}
                              onChange={(e) => setEditorDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitEditorDraft();
                                }
                              }}
                              placeholder={
                                editorsMode === 'replace'
                                  ? 'Enter @username (leave list empty to clear all collaborators)...'
                                  : 'Enter @username to grant edit permission...'
                              }
                              className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-base text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy || !editorDraft.trim()}
                              onClick={commitEditorDraft}
                              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add</span>
                            </button>
                          </div>

                          {editors.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {editors.map((u) => (
                                <span
                                  key={u}
                                  className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/20 px-2.5 py-0.5 text-xs font-semibold text-sky-100"
                                >
                                  @{u}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditors((prev) =>
                                        prev.filter(
                                          (item) =>
                                            item.toLowerCase() !==
                                            u.toLowerCase()
                                        )
                                      )
                                    }
                                    className="text-sky-200/75 hover:text-white"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Staged Summary Strip */}
            {activeChangeCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100">
                <span className="font-bold text-emerald-300">
                  Staged Changes:
                </span>
                {updateGenre && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-semibold">
                    Genre → {genre || '...'}
                  </span>
                )}
                {updateSubGenres && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-semibold">
                    Sub-Genres ({subGenreMode})
                  </span>
                )}
                {updateComposer && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-semibold">
                    Composer → {composer || '...'}
                  </span>
                )}
                {updatePermissions && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-semibold">
                    Edit Permissions
                  </span>
                )}
              </div>
            )}

            {/* Progress Bar while Mass Updating */}
            {busy && progress && (
              <div className="space-y-1.5 rounded-xl border border-sky-400/35 bg-sky-500/10 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-sky-100">
                  <span>Applying changes across selected tracks...</span>
                  <span className="tabular-nums">
                    {progress.done} / {progress.total}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#08051a]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-sky-400 transition-all duration-200"
                    style={{
                      width: `${Math.round(
                        (progress.done / Math.max(1, progress.total)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="rounded-xl border border-purple-400/25 px-4 py-2.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/15 disabled:opacity-40 sm:text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 sm:text-sm"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Applying Mass Edit...'
                    : `Apply ${
                        activeChangeCount > 1
                          ? `${activeChangeCount} Changes`
                          : 'Changes'
                      }`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
