import React, { useEffect, useState } from 'react';
import { Pencil, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Track, UpdateTrackInput } from '../types';

interface EditTrackModalProps {
  track: Track | null;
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
  asDevMode,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (track) {
      setTitle(track.title);
      setArtist(track.artist);
      setGenre(track.genre || 'Cosmic');
      setDescription(track.description || '');
      setError(null);
    }
  }, [track]);

  if (!track) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Song title cannot be empty.');
      return;
    }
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
        },
        asDevMode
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
              {asDevMode ? 'Developer Free Edit Track' : 'Edit Your Music Track'}
            </h2>
            <p className="text-xs text-purple-200/75">
              Uploaded by <span className="font-semibold text-sky-200">@{track.uploaderUsername}</span>
              {asDevMode ? ' · Editing with Developer Mode privileges' : ''}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-purple-100">
              Song Title *
            </label>
            <input
              type="text"
              required
              autoFocus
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
