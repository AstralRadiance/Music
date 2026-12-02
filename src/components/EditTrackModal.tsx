import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { Track, UpdateTrackInput, User } from '../types';
import {
  canUserEditTrack,
  normalizeEditorUsernames,
} from '../utils/clientFavourites';
import { formatFileSize, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import {
  AudioCompressionPreset,
  compressCoverImageFile,
  evaluateLowerRatePresetsForTrack,
  recompressExistingTrackAudio,
} from '../utils/audioCompressor';
import { GENRE_PRESETS, normalizeSubGenres } from '../utils/genreTaxonomy';
import { SubGenreTagInput } from './SubGenreTagInput';

interface EditTrackModalProps {
  track: Track | null;
  allTracks?: Track[];
  currentUser: User | null;
  isDevMode: boolean;
  asDevMode: boolean;
  onClose: () => void;
  onSave: (
    trackId: string,
    input: UpdateTrackInput,
    asDevMode: boolean,
    customToast?: string
  ) => Promise<Track>;
}

export const EditTrackModal: React.FC<EditTrackModalProps> = ({
  track,
  allTracks = [],
  currentUser,
  isDevMode,
  asDevMode,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [genre, setGenre] = useState('');
  const [subGenres, setSubGenres] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [lyrics, setLyrics] = useState('');

  // Song profile picture editing
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);

  // Edit permissions (owner / Dev Mode)
  const [allowedEditors, setAllowedEditors] = useState<string[]>([]);
  const [allowAnyoneToEdit, setAllowAnyoneToEdit] = useState(false);
  const [editorInput, setEditorInput] = useState('');

  // Developer-only Global Live Stream exclusion toggle
  const [excludeFromGlobalStream, setExcludeFromGlobalStream] = useState(false);

  // Lower-rate audio recompression state
  const [selectedCompression, setSelectedCompression] = useState<
    'keep' | AudioCompressionPreset
  >('keep');
  const [compressingAudio, setCompressingAudio] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [compressionStatus, setCompressionStatus] = useState<{
    tone: 'success' | 'info';
    text: string;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);

  // Populate form when opening modal for a track
  useEffect(() => {
    if (track) {
      setTitle(track.title);
      setArtist(track.artist);
      setGenre(track.genre || 'Cosmic');
      setSubGenres(track.subGenres || []);
      setDescription(track.description || '');
      setLyrics(track.lyrics || '');
      setAllowedEditors(track.allowedEditors || []);
      setAllowAnyoneToEdit(Boolean(track.allowAnyoneToEdit));
      setExcludeFromGlobalStream(Boolean(track.excludeFromGlobalStream));
      setEditorInput('');
      setCoverFile(null);
      setRemoveCover(false);
      setCoverPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setSelectedCompression('keep');
      setCompressingAudio(false);
      setCompressionProgress(0);
      setCompressionStatus(null);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.id]);

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  const rateAnalysis = useMemo(() => {
    if (!track) {
      return {
        currentKbps: null,
        alreadyAtMinimumRate: false,
        options: [],
      };
    }
    return evaluateLowerRatePresetsForTrack(track.fileSize, track.duration);
  }, [track]);

  if (!track) return null;

  const perms = canUserEditTrack(track, currentUser, isDevMode);
  const canConfigurePerms = perms.canConfigurePermissions || asDevMode;
  const isOwner = Boolean(currentUser && currentUser.id === track.uploaderId);

  const applyCoverFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (
      !file.type.startsWith('image/') &&
      !/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(file.name)
    ) {
      setError('Song profile picture must be an image file (PNG, JPG, WebP, GIF).');
      return;
    }
    const optimized = await compressCoverImageFile(file);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(optimized);
    setCoverPreview(URL.createObjectURL(optimized));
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

  const buildMetadataPayload = (): UpdateTrackInput => {
    const finalEditors = editorInput.trim()
      ? normalizeEditorUsernames([...allowedEditors, editorInput])
      : allowedEditors;

    return {
      title: title.trim() || track.title,
      artist: artist.trim(),
      genre: genre.trim() || 'Cosmic',
      subGenres: normalizeSubGenres(subGenres),
      description: description.trim(),
      lyrics: lyrics.trim(),
      coverFile,
      removeCover,
      ...(canConfigurePerms
        ? {
            allowedEditors: finalEditors,
            allowAnyoneToEdit,
          }
        : {}),
      ...(isDevMode &&
      excludeFromGlobalStream !== Boolean(track.excludeFromGlobalStream)
        ? {
            excludeFromGlobalStream,
          }
        : {}),
    };
  };

  const handleCompressAudioNow = async () => {
    if (selectedCompression === 'keep') return;
    if (!title.trim()) {
      setError('Song title cannot be empty.');
      return;
    }

    setCompressingAudio(true);
    setCompressionProgress(0.02);
    setCompressionStatus(null);
    setError(null);

    try {
      const result = await recompressExistingTrackAudio(
        track,
        selectedCompression,
        (fraction) => setCompressionProgress(fraction)
      );

      const isSmaller =
        result.wasCompressed &&
        (track.fileSize === 0 || result.finalBytes < track.fileSize);

      if (!isSmaller) {
        setSelectedCompression('keep');
        setCompressionStatus({
          tone: 'info',
          text: `Already compact (${result.summaryNote}) — kept existing audio untouched.`,
        });
        return;
      }

      const savedLabel = `${formatFileSize(result.originalBytes)} → ${formatFileSize(
        result.finalBytes
      )} (-${result.savedPercent}%)`;

      const payload = buildMetadataPayload();
      await onSave(
        track.id,
        {
          ...payload,
          audioFile: result.file,
          duration: result.durationSec || track.duration,
        },
        asDevMode || perms.asDevOnly,
        `Compressed "${payload.title}" (${savedLabel} saved)!`
      );

      setCoverFile(null);
      setRemoveCover(false);
      setSelectedCompression('keep');
      setCompressionStatus({
        tone: 'success',
        text: `Compressed & saved! ${savedLabel} (${result.summaryNote})`,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not compress track audio.'
      );
    } finally {
      setCompressingAudio(false);
      setCompressionProgress(0);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Song title cannot be empty.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = buildMetadataPayload();
      let customToast: string | undefined;

      if (selectedCompression !== 'keep') {
        setCompressingAudio(true);
        setCompressionProgress(0.02);
        const result = await recompressExistingTrackAudio(
          track,
          selectedCompression,
          (fraction) => setCompressionProgress(fraction)
        );
        setCompressingAudio(false);

        const isSmaller =
          result.wasCompressed &&
          (track.fileSize === 0 || result.finalBytes < track.fileSize);

        if (isSmaller) {
          payload.audioFile = result.file;
          payload.duration = result.durationSec || track.duration;
          customToast = `Updated & compressed "${payload.title}" (${formatFileSize(
            result.originalBytes
          )} → ${formatFileSize(result.finalBytes)}, -${result.savedPercent}%)!`;
        } else {
          customToast = `Updated "${payload.title}" (audio already optimal: ${result.summaryNote}).`;
        }
      }

      await onSave(
        track.id,
        payload,
        asDevMode || perms.asDevOnly,
        customToast
      );
      onClose();
    } catch (err) {
      setCompressingAudio(false);
      setError(err instanceof Error ? err.message : 'Could not update track.');
    } finally {
      setSaving(false);
      setCompressionProgress(0);
    }
  };

  const isBusy = saving || compressingAudio;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={isBusy}
          aria-label="Close edit track modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white disabled:opacity-40"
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
                  disabled={isBusy}
                  onClick={() => coverInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-sky-300" />
                  <span>Change Picture</span>
                </button>

                {hasCustomCover && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      if (coverPreview) URL.revokeObjectURL(coverPreview);
                      setCoverPreview(null);
                      setCoverFile(null);
                      setRemoveCover(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-purple-400/30 bg-purple-500/10 px-2.5 py-1.5 text-xs font-medium text-purple-200 hover:bg-purple-500/20 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset to Galaxy Art</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Compress Audio to Lower Rate Panel */}
          <div className="space-y-2.5 rounded-2xl border border-sky-400/25 bg-[#0b0722]/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                <Zap className="h-3.5 w-3.5 text-sky-300" />
                Compress Audio to Lower Rate
              </span>

              <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-purple-100">
                {track.fileSize > 0 ? formatFileSize(track.fileSize) : 'Built-in Synth'}
                {rateAnalysis.currentKbps !== null
                  ? ` · ~${rateAnalysis.currentKbps} kbps`
                  : ''}
              </span>
            </div>

            {rateAnalysis.alreadyAtMinimumRate ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  This track is already at the lowest ~64 kbps rate (
                  {formatFileSize(track.fileSize)}) — no further bitrate reduction needed.
                </span>
              </div>
            ) : (
              <p className="text-[11px] leading-relaxed text-purple-200/80">
                Shrinks this track only if it isn’t already at or below the selected bitrate, replacing the stored file to free backend space.
              </p>
            )}

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setSelectedCompression('keep')}
                className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
                  selectedCompression === 'keep'
                    ? 'border-sky-400/60 bg-sky-500/20 text-white'
                    : 'border-purple-400/20 bg-[#0c0824]/75 text-purple-200/80 hover:border-purple-300/40'
                }`}
              >
                <span className="text-[11px] font-bold">Keep Current Audio</span>
                <span className="text-[10px] text-purple-300/75">
                  No recompression
                </span>
              </button>

              {rateAnalysis.options.map((opt) => {
                const disabled = isBusy || !opt.isLowerThanCurrent;
                const active = selectedCompression === opt.preset.id;
                const shortLabel =
                  opt.preset.kbps !== null
                    ? `${opt.preset.kbps} kbps MP3`
                    : 'Strip ID3 Bloat Only';

                return (
                  <button
                    key={opt.preset.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedCompression(opt.preset.id)}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-sky-400/60 bg-sky-500/20 text-white'
                        : !opt.isLowerThanCurrent
                          ? 'cursor-not-allowed border-purple-400/10 bg-[#08051a]/60 text-purple-400/45'
                          : 'border-purple-400/20 bg-[#0c0824]/75 text-purple-200/85 hover:border-purple-300/40'
                    }`}
                  >
                    <span className="text-[11px] font-bold">{shortLabel}</span>
                    <span className="text-[10px] text-purple-300/75">
                      {!opt.isLowerThanCurrent
                        ? opt.disabledReason
                        : opt.estimatedTargetBytes &&
                            track.fileSize > opt.estimatedTargetBytes
                          ? `Est. ~${formatFileSize(opt.estimatedTargetBytes)}`
                          : opt.preset.kbps === null
                            ? 'Lossless tag cleanup'
                            : opt.preset.approxMbPerMin}
                    </span>
                  </button>
                );
              })}
            </div>

            {compressingAudio && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-sky-200">
                  <span>Compressing & verifying audio playback...</span>
                  <span>{Math.round(compressionProgress * 100)}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#08051a]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 via-indigo-500 to-sky-400 transition-all duration-150"
                    style={{
                      width: `${Math.max(4, Math.round(compressionProgress * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {compressionStatus && (
              <div
                className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                  compressionStatus.tone === 'success'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                }`}
              >
                {compressionStatus.text}
              </div>
            )}

            {selectedCompression !== 'keep' && !compressingAudio && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] text-sky-200/80">
                  Will also apply if you click Save Changes below.
                </span>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleCompressAudioNow}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-100 hover:bg-sky-500/35 disabled:opacity-50"
                >
                  <Zap className="h-3.5 w-3.5 text-sky-300" />
                  <span>Compress Audio Now</span>
                </button>
              </div>
            )}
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
              Primary Genre / Cosmic Vibe
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {Array.from(
                new Set([
                  ...allTracks.map((t) => t.genre).filter(Boolean),
                  ...GENRE_PRESETS,
                ])
              )
                .slice(0, 14)
                .map((preset) => (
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

          <SubGenreTagInput
            genre={genre}
            value={subGenres}
            onChange={setSubGenres}
            allTracks={allTracks}
            disabled={isBusy}
          />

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

          <div className="space-y-1.5 rounded-2xl border border-purple-400/20 bg-[#0b0722]/85 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                <FileText className="h-3.5 w-3.5 text-indigo-300" />
                Observatory Lyrics / Synced .LRC
              </label>
              <input
                ref={lrcInputRef}
                type="file"
                accept=".lrc,.txt,text/plain"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  const txt = await f.text();
                  setLyrics(txt.slice(0, 20000));
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => lrcInputRef.current?.click()}
                className="rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-[10px] font-bold text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-40"
              >
                Import .LRC / .TXT
              </button>
            </div>
            <textarea
              rows={4}
              value={lyrics}
              onChange={(e) => setLyrics(e.target.value)}
              placeholder="Paste plain lyrics or [00:12.50] timestamped .lrc lines for Observatory Mode..."
              className="w-full resize-y rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 font-mono text-xs text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {/* Edit Permissions Config (Owner or Dev Mode) */}
          {canConfigurePerms && (
            <div className="space-y-2.5 rounded-2xl border border-purple-400/25 bg-[#0b0722]/85 p-3.5">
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
                  disabled={!editorInput.trim() || isBusy}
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
                            prev.filter(
                              (item) => item.toLowerCase() !== u.toLowerCase()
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

          {/* Developer-Only Global Live Stream Broadcast Visibility */}
          {isDevMode && (
            <div className="rounded-2xl border border-amber-400/30 bg-[#0b0722]/90 p-3.5">
              <label className="flex cursor-pointer items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                    {excludeFromGlobalStream ? (
                      <Ban className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <Radio className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                    <span>Never Appear on Global Live Stream</span>
                    <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                      Dev Only
                    </span>
                  </span>
                  <p className="text-[11px] leading-relaxed text-purple-200/75">
                    When enabled, this song is permanently skipped by the Global Live Synced Stream for all listeners while remaining playable in Discover, Playlists, and Personal Streams.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={isBusy}
                  checked={excludeFromGlobalStream}
                  onChange={(e) => setExcludeFromGlobalStream(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400/40 accent-amber-400"
                />
              </label>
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
              disabled={isBusy}
              className="rounded-xl border border-purple-400/25 px-4 py-2.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/15 disabled:opacity-40 sm:text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 sm:text-sm"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {compressingAudio
                  ? 'Compressing Audio...'
                  : saving
                    ? 'Saving...'
                    : selectedCompression !== 'keep'
                      ? 'Compress & Save Changes'
                      : 'Save Changes'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
