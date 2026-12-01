import React, { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { Track, UpdateTrackInput, User } from '../types';
import {
  canUserEditTrack,
  normalizeEditorUsernames,
} from '../utils/clientFavourites';
import { generateGalaxyCoverSvg } from '../utils/galaxyArt';

interface EditTrackModalProps {
  track: Track | null;
  currentUser: User | null;
  isDevMode: boolean;
  asDevMode: boolean;
  onClose: () => void;
  onSave: (
    trackId: string,
    input: UpdateTrackInput,
    asDevMode: boolean
  ) => Promise<void>;
}

const GENRE_PRESETS = [
  'Cosmic Synthwave',
  'Celestial Ambient',
  'Lo-Fi Nebula',
  'Electronic',
  'Pop',
  'Indie',
  'Hip-Hop',
  'Rock',
  'Classical',
  'Soundtrack',
];

export const EditTrackModal: React.FC<EditTrackModalProps> = ({
  track,
  currentUser,
  isDevMode,
  asDevMode,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('');
  const [description, setDescription] = useState('');

  // Song profile picture editing
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);

  // Edit permissions (owner / Dev Mode)
  const [allowedEditors, setAllowedEditors] = useState<string[]>([]);
  const [allowAnyoneToEdit, setAllowAnyoneToEdit] = useState(false);
  const [editorInput, setEditorInput] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (track) {
      setTitle(track.title);
      setArtist(track.artist);
      setGenre(track.genre || 'Cosmic');
      setDescription(track.description || '');
      setAllowedEditors(track.allowedEditors || []);
      setAllowAnyoneToEdit(Boolean(track.allowAnyoneToEdit));
      setEditorInput('');
      setCoverFile(null);
      setRemoveCover(false);
      setCoverPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setError(null);
    }
  }, [track]);

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  if (!track) return null;

  const perms = canUserEditTrack(track, currentUser, isDevMode);
  const canConfigurePerms = perms.canConfigurePermissions || asDevMode;
  const isOwner = Boolean(currentUser && currentUser.id === track.uploaderId);

  const applyCoverFile = (file: File | undefined | null) => {
    if (!file) return;
    if (
      !file.type.startsWith('image/') &&
      !/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(file.name)
    ) {
      setError('Song profile picture must be an image file (PNG, JPG, WebP, GIF).');
      return;
    }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
    setRemoveCover(false);
    setError(null);
  };

  const addEditor = () => {
    if (!editorInput.trim()) return;
    setAllowedEditors((prev) => normalizeEditorUsernames([...prev, editorInput]));
    setEditorInput('');
  };

  const autoGalaxyFallback = generateGalaxyCoverSvg(
    `${track.id}:${title || track.title}:${track.uploaderUsername}`
  );
  const effectiveCoverSrc = coverPreview
    ? coverPreview
    : removeCover
    ? autoGalaxyFallback
    : track.coverUrl || autoGalaxyFallback;
  const hasCustomCover = Boolean(coverPreview || (!removeCover && track.coverUrl));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Song title cannot be empty.');
      return;
    }

    const finalEditors = editorInput.trim()
      ? normalizeEditorUsernames([...allowedEditors, editorInput])
      : allowedEditors;

    setSaving(true);
    setError(null);
    try {
      await onSave(
        track.id,
        {
          title: title.trim(),
          artist: artist.trim(),
          genre: genre.trim() || 'Cosmic',
          description: description.trim(),
          coverFile,
          removeCover,
          ...(canConfigurePerms
            ? {
                allowedEditors: finalEditors,
                allowAnyoneToEdit,
              }
            : {}),
        },
        asDevMode || perms.asDevOnly
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update track.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close edit track modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 flex items-center gap-3 pr-8">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${
              asDevMode
                ? 'bg-sky-500/25 ring-sky-400/50'
                : 'bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-purple-300/35'
            }`}
          >
            {asDevMode ? (
              <ShieldCheck className="h-5 w-5 text-sky-300" />
            ) : (
              <Pencil className="h-5 w-5 text-purple-200" />
            )}
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              {asDevMode
                ? 'Developer Free Edit Track'
                : isOwner
                ? 'Edit Your Music Track'
                : 'Collaborator Edit Track'}
            </h2>
            <p className="text-xs text-purple-200/75">
              Uploaded by{' '}
              <span className="font-semibold text-sky-200">
                @{track.uploaderUsername}
              </span>
              {asDevMode
                ? ' · Developer Mode'
                : !isOwner
                ? ' · Shared Edit Access'
                : ''}
            </p>
          </div>
        </div>

        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            applyCoverFile(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Individual Song Profile Picture Editor */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-purple-400/25 bg-[#0b0722]/85 p-3.5">
            <img
              src={effectiveCoverSrc}
              alt={title || track.title}
              className="h-20 w-20 shrink-0 rounded-2xl border border-purple-300/35 object-cover shadow-md"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-xs font-bold text-white">
                  Song Profile Picture
                </p>
                <p className="text-[11px] text-purple-300/75">
                  {coverFile
                    ? `New image selected: ${coverFile.name}`
                    : hasCustomCover
                    ? 'Using custom uploaded song picture'
                    : 'Using procedural cosmic galaxy artwork'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-sky-300" />
                  <span>Change Picture</span>
                </button>

                {hasCustomCover && (
                  <button
                    type="button"
                    onClick={() => {
                      if (coverPreview) URL.revokeObjectURL(coverPreview);
                      setCoverPreview(null);
                      setCoverFile(null);
                      setRemoveCover(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-purple-500/10 px-2.5 py-1.5 text-xs font-medium text-purple-200 hover:bg-purple-500/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset to Galaxy Art</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-100">
              Song Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Song title..."
              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2.5 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-100">
              Artist / Composer
            </label>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder={track.uploaderUsername}
              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2.5 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-purple-100">
              Genre / Cosmic Vibe
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {GENRE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGenre(preset)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    genre === preset
                      ? 'border-sky-400/60 bg-sky-500/25 text-sky-100'
                      : 'border-purple-400/20 bg-[#0c0824]/70 text-purple-200/75 hover:border-purple-300/40'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Custom genre..."
              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-100">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional track description..."
              className="w-full resize-none rounded-xl border border-purple-400/25 bg-[#0c0824] px-3.5 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
            />
          </div>

          {/* Edit Permissions Config (Owner or Dev Mode) */}
          {canConfigurePerms && (
            <div className="rounded-2xl border border-purple-400/25 bg-[#0b0722]/85 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                  <UserCheck className="h-3.5 w-3.5 text-sky-300" />
                  Who Else Can Edit This Song
                </span>

                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-sky-200">
                  <input
                    type="checkbox"
                    checked={allowAnyoneToEdit}
                    onChange={(e) => setAllowAnyoneToEdit(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-purple-400/40 accent-sky-400"
                  />
                  <span>Any signed-in user</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editorInput}
                  onChange={(e) => setEditorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEditor();
                    }
                  }}
                  placeholder="Grant @username edit access..."
                  className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addEditor}
                  disabled={!editorInput.trim()}
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {allowedEditors.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {allowedEditors.map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-100"
                    >
                      @{u}
                      <button
                        type="button"
                        onClick={() =>
                          setAllowedEditors((prev) =>
                            prev.filter((item) => item.toLowerCase() !== u.toLowerCase())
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

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-purple-400/25 px-4 py-2.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/15 sm:text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 sm:text-sm"
            >
              <Sparkles className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
