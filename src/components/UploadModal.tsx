import React, { useRef, useState } from 'react';
import { FileAudio, Image as ImageIcon, Sparkles, Upload, X } from 'lucide-react';
import { UploadTrackInput, User } from '../types';
import { extractAudioDuration, parseFilenameMetadata } from '../utils/cosmicAudio';
import { formatDuration, formatFileSize, generateGalaxyCoverSvg } from '../utils/galaxyArt';

interface UploadModalProps {
  isOpen: boolean;
  currentUser: User | null;
  onClose: () => void;
  onUpload: (input: UploadTrackInput) => Promise<void>;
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

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onUpload,
}) => {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('Cosmic Synthwave');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setAudioFile(null);
    setCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
    setTitle('');
    setArtist('');
    setGenre('Cosmic Synthwave');
    setDescription('');
    setDuration(0);
    setError(null);
  };

  const handleSelectAudio = async (file: File | undefined) => {
    if (!file) return;
    if (
      !file.type.startsWith('audio/') &&
      !/\.(mp3|wav|ogg|flac|m4a|aac|webm|opus)$/i.test(file.name)
    ) {
      setError('Please choose a valid music/audio file (MP3, WAV, OGG, FLAC, M4A, AAC).');
      return;
    }
    setError(null);
    setAudioFile(file);

    const parsed = parseFilenameMetadata(file.name);
    if (!title) setTitle(parsed.title);
    if (!artist) setArtist(parsed.artist || currentUser?.username || '');

    const detectedDuration = await extractAudioDuration(file);
    setDuration(detectedDuration);
  };

  const handleSelectCover = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Cover art must be an image file (PNG, JPG, WebP, GIF).');
      return;
    }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFile) {
      setError('Please select a music file from your device.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a title describing what the music is.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      await onUpload({
        title: title.trim(),
        artist: artist.trim() || currentUser?.username || 'Unknown Stargazer',
        genre: genre.trim() || 'Cosmic',
        description: description.trim(),
        audioFile,
        coverFile,
        duration,
      });
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const previewArtwork =
    coverPreview ||
    generateGalaxyCoverSvg(`${title || 'Astral'}:${currentUser?.username || 'star'}`);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/80 p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-8 w-full max-w-xl rounded-3xl p-6 sm:p-7">
        <button
          type="button"
          onClick={() => {
            resetForm();
            onClose();
          }}
          aria-label="Close upload modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-1 ring-purple-300/35">
            <Upload className="h-5 w-5 text-sky-200" />
          </div>
          <div>
            <h2 className="font-heading text-xl font-bold text-white">
              Upload Music to the Galaxy
            </h2>
            <p className="text-xs text-purple-200/75">
              Uploading as{' '}
              <span className="font-semibold text-sky-200">
                @{currentUser?.username}
              </span>{' '}
              · MP3, WAV, FLAC, OGG, M4A, AAC supported
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Audio Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleSelectAudio(e.dataTransfer.files?.[0]);
            }}
            onClick={() => audioInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${
              dragging
                ? 'border-sky-400 bg-sky-500/15'
                : audioFile
                ? 'border-purple-400/50 bg-purple-500/15'
                : 'border-purple-400/25 bg-[#0c0824]/70 hover:border-purple-300/50 hover:bg-purple-500/10'
            }`}
          >
            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus"
              onChange={(e) => handleSelectAudio(e.target.files?.[0])}
              className="hidden"
            />
            <FileAudio className="mx-auto mb-2 h-8 w-8 text-sky-300" />
            {audioFile ? (
              <div className="space-y-0.5">
                <p className="truncate text-sm font-semibold text-white">{audioFile.name}</p>
                <p className="text-xs text-purple-200/75">
                  {formatFileSize(audioFile.size)}
                  {duration > 0 ? ` · ${formatDuration(duration)}` : ''} · Click to replace
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-purple-100">
                  Drop your music file here, or click to browse
                </p>
                <p className="text-xs text-purple-300/65">
                  Supports MP3, WAV, OGG, FLAC, M4A & AAC audio files
                </p>
              </div>
            )}
          </div>

          {/* Title & Artist */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                Track Title (What the music is) *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Celestial Horizon"
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 text-sm text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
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
                placeholder={currentUser?.username || 'Artist name'}
                className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 text-sm text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Genre Selection */}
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
              placeholder="Or type any custom genre..."
              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 text-xs text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {/* Description + Optional Cover Image */}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                About This Track
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell listeners what this music is, instruments used, or the mood..."
                className="w-full resize-none rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 text-xs text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-col items-center justify-end">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleSelectCover(e.target.files?.[0])}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="group relative h-24 w-24 overflow-hidden rounded-2xl border border-purple-300/30 bg-[#0c0824]"
                title="Optional: Upload custom cover artwork"
              >
                <img
                  src={previewArtwork}
                  alt="Cover preview"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#08051a]/60 opacity-0 transition group-hover:opacity-100">
                  <ImageIcon className="h-4 w-4 text-sky-200" />
                  <span className="mt-0.5 text-[10px] font-medium text-white">
                    Cover Art
                  </span>
                </div>
              </button>
              <span className="mt-1 text-[10px] text-purple-300/60">
                {coverFile ? 'Custom cover' : 'Auto galaxy art'}
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="galaxy-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{uploading ? 'Launching Track into Orbit...' : 'Publish Music Track'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
