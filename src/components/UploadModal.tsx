import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  FileAudio,
  FileText,
  FolderOpen,
  Headphones,
  Image as ImageIcon,
  ListPlus,
  Pause,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { MusicRequest, Track, UploadTrackInput, User } from '../types';
import { extractAudioDuration, parseFilenameMetadata } from '../utils/cosmicAudio';
import {
  scanDroppedDataTransfer,
  scanSelectedFileList,
  ScannedMusicBatch,
} from '../utils/folderMusicScanner';
import { formatDuration, formatFileSize, generateGalaxyCoverSvg } from '../utils/galaxyArt';
import {
  loadDefaultEditPermissions,
  normalizeEditorUsernames,
} from '../utils/clientFavourites';
import {
  AUDIO_COMPRESSION_PRESETS,
  AudioCompressionPreset,
  compressAudioFileForUpload,
  compressCoverImageFile,
  detectDuplicateTracks,
  loadSavedCompressionPreset,
  saveCompressionPreset,
} from '../utils/audioCompressor';
import { GENRE_PRESETS, normalizeSubGenres } from '../utils/genreTaxonomy';
import { SubGenreTagInput } from './SubGenreTagInput';

export interface QueuedAudioItem {
  localId: string;
  file: File;
  title: string;
  artist: string;
  duration: number;
}

export interface BatchUploadOptions {
  createPlaylistName?: string;
  fulfillRequestId?: string;
  savedBytesTotal?: number;
}

interface UploadModalProps {
  isOpen: boolean;
  currentUser: User | null;
  allTracks?: Track[];
  prefillRequest?: MusicRequest | null;
  onClose: () => void;
  onPauseBackgroundPlayer?: () => void;
  onUploadBatch: (
    inputs: UploadTrackInput[],
    options?: BatchUploadOptions,
    onProgress?: (completed: number, total: number, currentTitle: string) => void
  ) => Promise<void>;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  currentUser,
  allTracks = [],
  prefillRequest,
  onClose,
  onPauseBackgroundPlayer,
  onUploadBatch,
}) => {
  const [queuedItems, setQueuedItems] = useState<QueuedAudioItem[]>([]);
  const [folderLabel, setFolderLabel] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const [defaultArtist, setDefaultArtist] = useState('');
  const [genre, setGenre] = useState('Cosmic Synthwave');
  const [subGenres, setSubGenres] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [lyrics, setLyrics] = useState('');

  // v2.1 Pre-Upload Silence Trimmer & Fade-In / Fade-Out DSP
  const [trimSilence, setTrimSilence] = useState(true);
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(0);

  // Per-upload Edit Permissions config (pre-populated from user defaults)
  const [allowedEditors, setAllowedEditors] = useState<string[]>([]);
  const [allowAnyoneToEdit, setAllowAnyoneToEdit] = useState(false);
  const [editorInput, setEditorInput] = useState('');

  const [autoCreatePlaylist, setAutoCreatePlaylist] = useState(false);
  const [playlistName, setPlaylistName] = useState('');
  const [compressionPreset, setCompressionPreset] =
    useState<AudioCompressionPreset>(() => loadSavedCompressionPreset());

  // Pre-upload audio preview player state
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlCacheRef = useRef<Map<string, string>>(new Map());

  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
    currentTitle: string;
    stageLabel?: string;
  } | null>(null);

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);

  const setFolderRef = useCallback((el: HTMLInputElement | null) => {
    folderInputRef.current = el;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
      el.setAttribute('mozdirectory', '');
    }
  }, []);

  const stopAndClearPreviewUrls = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.removeAttribute('src');
    }
    setPreviewPlaying(false);
    setPreviewItemId(null);
    setPreviewTime(0);
    setPreviewDuration(0);
    previewUrlCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlCacheRef.current.clear();
  }, []);

  useEffect(() => {
    return () => {
      stopAndClearPreviewUrls();
    };
  }, [stopAndClearPreviewUrls]);

  // Load user's saved default edit permissions & optional Music Needed prefill when opened
  useEffect(() => {
    if (!isOpen) return;
    const defaults = loadDefaultEditPermissions(currentUser?.id ?? null);
    setAllowedEditors(defaults.defaultAllowedEditors);
    setAllowAnyoneToEdit(defaults.defaultAllowAnyoneToEdit);
    setEditorInput('');

    if (prefillRequest) {
      setDefaultArtist(
        prefillRequest.artist && prefillRequest.artist !== 'Unknown Artist'
          ? prefillRequest.artist
          : currentUser?.username || ''
      );
      setGenre(prefillRequest.genre || 'Cosmic Synthwave');
      if (prefillRequest.notes) {
        setDescription(prefillRequest.notes);
      }
    }
  }, [isOpen, currentUser?.id, currentUser?.username, prefillRequest]);

  if (!isOpen) return null;

  const getOrCreatePreviewUrl = (item: QueuedAudioItem): string => {
    const existing = previewUrlCacheRef.current.get(item.localId);
    if (existing) return existing;
    const created = URL.createObjectURL(item.file);
    previewUrlCacheRef.current.set(item.localId, created);
    return created;
  };

  const togglePreviewItem = (item: QueuedAudioItem) => {
    const audio = previewAudioRef.current;
    if (!audio) return;

    if (previewItemId === item.localId) {
      if (previewPlaying) {
        audio.pause();
        setPreviewPlaying(false);
      } else {
        onPauseBackgroundPlayer?.();
        audio.play().catch(() => {});
        setPreviewPlaying(true);
      }
      return;
    }

    onPauseBackgroundPlayer?.();
    const url = getOrCreatePreviewUrl(item);
    audio.src = url;
    audio.currentTime = 0;
    setPreviewItemId(item.localId);
    setPreviewTime(0);
    setPreviewDuration(item.duration || 0);
    audio
      .play()
      .then(() => setPreviewPlaying(true))
      .catch(() => setPreviewPlaying(false));
  };

  const resetForm = () => {
    stopAndClearPreviewUrls();
    setQueuedItems([]);
    setFolderLabel(null);
    setCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
    setDefaultArtist('');
    setGenre('Cosmic Synthwave');
    setSubGenres([]);
    setDescription('');
    setLyrics('');
    setTrimSilence(true);
    setFadeInSec(0);
    setFadeOutSec(0);
    setAutoCreatePlaylist(false);
    setPlaylistName('');
    setEditorInput('');
    setError(null);
    setUploadProgress(null);
  };

  const applyCoverFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && !/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(file.name)) {
      setError('Cover art must be an image file (PNG, JPG, WebP, GIF).');
      return;
    }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const ingestScannedBatch = async (batch: ScannedMusicBatch) => {
    if (batch.audioFiles.length === 0) {
      setError(
        'No supported music files (MP3, WAV, FLAC, OGG, M4A, AAC, OPUS) were found in that selection.'
      );
      return;
    }

    setError(null);
    setScanning(true);

    try {
      if (batch.detectedFolderName) {
        setFolderLabel(batch.detectedFolderName);
        if (!playlistName) {
          setPlaylistName(batch.detectedFolderName);
        }
        if (batch.audioFiles.length > 1) {
          setAutoCreatePlaylist(true);
        }
      }

      if (batch.detectedCoverFile && !coverFile) {
        applyCoverFile(batch.detectedCoverFile);
      }

      const items: QueuedAudioItem[] = batch.audioFiles.map((file, idx) => {
        const parsed = parseFilenameMetadata(file.name);
        const usePrefillTitle =
          idx === 0 && batch.audioFiles.length === 1 && prefillRequest?.title;
        return {
          localId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          title: usePrefillTitle ? prefillRequest!.title : parsed.title,
          artist:
            usePrefillTitle &&
            prefillRequest?.artist &&
            prefillRequest.artist !== 'Unknown Artist'
              ? prefillRequest.artist
              : parsed.artist,
          duration: 0,
        };
      });

      setQueuedItems((prev) => {
        const merged = [...prev, ...items];
        if (!defaultArtist) {
          const firstDetectedArtist = merged.find((m) => m.artist)?.artist;
          setDefaultArtist(firstDetectedArtist || currentUser?.username || '');
        }
        if (prev.length === 0 && items.length > 0 && previewAudioRef.current) {
          const first = items[0];
          const url = getOrCreatePreviewUrl(first);
          previewAudioRef.current.src = url;
          setPreviewItemId(first.localId);
          setPreviewTime(0);
        }
        return merged;
      });

      const concurrency = 4;
      for (let i = 0; i < items.length; i += concurrency) {
        const slice = items.slice(i, i + concurrency);
        const durations = await Promise.all(slice.map((it) => extractAudioDuration(it.file)));
        setQueuedItems((prev) =>
          prev.map((existing) => {
            const matchIdx = slice.findIndex((s) => s.localId === existing.localId);
            if (matchIdx === -1) return existing;
            return { ...existing, duration: durations[matchIdx] };
          })
        );
      }
    } finally {
      setScanning(false);
    }
  };

  const handleFileInputChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const scanned = scanSelectedFileList(files);
    await ingestScannedBatch(scanned);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    setScanning(true);
    try {
      const scanned = await scanDroppedDataTransfer(e.dataTransfer);
      await ingestScannedBatch(scanned);
    } finally {
      setScanning(false);
    }
  };

  const updateItemField = (
    localId: string,
    field: 'title' | 'artist',
    value: string
  ) => {
    setQueuedItems((prev) =>
      prev.map((it) => (it.localId === localId ? { ...it, [field]: value } : it))
    );
  };

  const removeQueuedItem = (localId: string) => {
    if (previewItemId === localId) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      setPreviewPlaying(false);
      setPreviewItemId(null);
    }
    const cachedUrl = previewUrlCacheRef.current.get(localId);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      previewUrlCacheRef.current.delete(localId);
    }
    setQueuedItems((prev) => prev.filter((it) => it.localId !== localId));
  };

  const addCollaboratorUsername = () => {
    if (!editorInput.trim()) return;
    setAllowedEditors((prev) => normalizeEditorUsernames([...prev, editorInput]));
    setEditorInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (queuedItems.length === 0) {
      setError('Please select music files or a music folder to upload.');
      return;
    }

    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewPlaying(false);
    }

    const finalEditors = editorInput.trim()
      ? normalizeEditorUsernames([...allowedEditors, editorInput])
      : allowedEditors;

    const fallbackArtist = defaultArtist.trim() || currentUser?.username || 'Unknown Stargazer';

    setUploading(true);
    setError(null);
    setUploadProgress({
      done: 0,
      total: queuedItems.length,
      currentTitle: queuedItems[0].title,
      stageLabel: 'Compressing audio to save backend space',
    });

    try {
      const optimizedCover = coverFile
        ? await compressCoverImageFile(coverFile)
        : null;

      let totalSavedBytes =
        coverFile && optimizedCover
          ? Math.max(0, coverFile.size - optimizedCover.size)
          : 0;

      const inputs: UploadTrackInput[] = [];
      for (let i = 0; i < queuedItems.length; i++) {
        const item = queuedItems[i];
        const cleanTitle =
          item.title.trim() || item.file.name.replace(/\.[^/.]+$/, '');

        const compResult = await compressAudioFileForUpload(
          item.file,
          compressionPreset,
          item.duration,
          (frac) => {
            setUploadProgress({
              done: i + frac * 0.5,
              total: queuedItems.length,
              currentTitle: cleanTitle,
              stageLabel:
                trimSilence || fadeInSec > 0 || fadeOutSec > 0
                  ? 'Trimming silence & encoding MP3'
                  : compressionPreset === 'strip-tags-only'
                    ? 'Optimizing MP3 tags'
                    : 'Compressing MP3',
            });
          },
          {
            trimSilence,
            fadeInSec,
            fadeOutSec,
          }
        );

        totalSavedBytes += compResult.savedBytes;

        inputs.push({
          title: cleanTitle,
          artist: item.artist.trim() || fallbackArtist,
          genre: genre.trim() || 'Cosmic',
          subGenres: normalizeSubGenres(subGenres),
          description: description.trim(),
          ...(queuedItems.length === 1 && lyrics.trim()
            ? { lyrics: lyrics.trim() }
            : {}),
          audioFile: compResult.file,
          coverFile: optimizedCover,
          duration: compResult.durationSec || item.duration,
          allowedEditors: finalEditors,
          allowAnyoneToEdit,
        });
      }

      await onUploadBatch(
        inputs,
        {
          createPlaylistName:
            autoCreatePlaylist && playlistName.trim() ? playlistName.trim() : undefined,
          fulfillRequestId: prefillRequest?.id,
          savedBytesTotal: totalSavedBytes,
        },
        (done, total, currentTitle) => {
          setUploadProgress({
            done,
            total,
            currentTitle,
            stageLabel: 'Uploading compressed MP3',
          });
        }
      );
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const singleItem = queuedItems.length === 1 ? queuedItems[0] : null;
  const activePreviewItem =
    queuedItems.find((it) => it.localId === previewItemId) || singleItem || queuedItems[0] || null;
  const effectivePreviewDuration =
    previewDuration || activePreviewItem?.duration || 0;
  const totalSize = queuedItems.reduce((sum, it) => sum + it.file.size, 0);
  const totalDurationSec = queuedItems.reduce((sum, it) => sum + (it.duration || 0), 0);
  const activePresetInfo =
    AUDIO_COMPRESSION_PRESETS.find((p) => p.id === compressionPreset) ||
    AUDIO_COMPRESSION_PRESETS[1];
  const estimatedCompressedBytes =
    activePresetInfo.kbps && totalDurationSec > 0
      ? Math.min(totalSize, Math.round((totalDurationSec * activePresetInfo.kbps * 1000) / 8))
      : totalSize;
  const previewArtwork =
    coverPreview ||
    generateGalaxyCoverSvg(
      `${singleItem?.title || folderLabel || 'Astral'}:${currentUser?.username || 'star'}`
    );

  // Compute Duplicate Song Warnings across queued items
  const duplicateAlerts = queuedItems.flatMap((it) => {
    const matches = detectDuplicateTracks(
      {
        title: it.title,
        artist: it.artist || defaultArtist,
        fileName: it.file.name,
        durationSec: it.duration,
      },
      allTracks
    );
    if (matches.length === 0) return [];
    return [
      {
        localId: it.localId,
        queuedTitle: it.title || it.file.name,
        match: matches[0],
      },
    ];
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl p-5 sm:p-7">
        <audio
          ref={previewAudioRef}
          onTimeUpdate={(e) => setPreviewTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setPreviewDuration(e.currentTarget.duration);
            }
          }}
          onEnded={() => setPreviewPlaying(false)}
        />

        <button
          type="button"
          disabled={uploading}
          onClick={() => {
            resetForm();
            onClose();
          }}
          aria-label="Close upload modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white disabled:opacity-40"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-1 ring-purple-300/35">
            <Upload className="h-5 w-5 text-sky-200" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              Upload Music Files or Folders
            </h2>
            <p className="text-xs text-purple-200/75">
              Uploading as{' '}
              <span className="font-semibold text-sky-200">
                @{currentUser?.username}
              </span>{' '}
              · Preview audio & configure edit permissions below
            </p>
          </div>
        </div>

        {prefillRequest && (
          <div className="mb-4 rounded-2xl border border-emerald-400/40 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-100">
            Fulfilling community request:{' '}
            <strong>&ldquo;{prefillRequest.title}&rdquo;</strong> (requested by @
            {prefillRequest.requesterUsername}). Publishing will automatically mark it as Added!
          </div>
        )}

        {/* Hidden File & Folder Inputs */}
        <input
          ref={audioInputRef}
          type="file"
          multiple
          accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.webm"
          onChange={(e) => {
            handleFileInputChange(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={setFolderRef}
          type="file"
          multiple
          onChange={(e) => {
            handleFileInputChange(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={coverInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => applyCoverFile(e.target.files?.[0])}
          className="hidden"
        />

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Dropzone + Dual Buttons (Files OR Folder) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border-2 border-dashed p-4 sm:p-5 text-center transition ${
              dragging
                ? 'border-sky-400 bg-sky-500/15'
                : queuedItems.length > 0
                ? 'border-purple-400/45 bg-purple-500/10'
                : 'border-purple-400/25 bg-[#0c0824]/70 hover:border-purple-300/50'
            }`}
          >
            {queuedItems.length === 0 ? (
              <div className="space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-500/15 text-sky-300">
                  <FolderOpen className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-purple-50">
                    {scanning
                      ? 'Scanning folder for music files...'
                      : 'Drag & drop music files or a folder of tracks right here'}
                  </p>
                  <p className="text-xs text-purple-300/65">
                    Supports MP3, WAV, FLAC, OGG, M4A & AAC files (including nested subfolders)
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white sm:text-sm"
                  >
                    <FileAudio className="h-4 w-4" />
                    <span>Select Music Files</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-100 transition hover:border-sky-300/70 hover:bg-sky-500/25 sm:text-sm"
                  >
                    <FolderOpen className="h-4 w-4 text-sky-300" />
                    <span>Select Music Folder</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 text-left">
                <div>
                  <p className="text-sm font-bold text-white">
                    {folderLabel ? `Folder "${folderLabel}" · ` : ''}
                    {queuedItems.length}{' '}
                    {queuedItems.length === 1 ? 'Music File' : 'Music Files'} Ready
                  </p>
                  <p className="text-xs text-purple-200/75">
                    Total size: {formatFileSize(totalSize)}
                    {scanning ? ' · Reading track durations...' : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-xl border border-purple-300/30 bg-purple-500/15 px-2.5 py-1.5 text-xs font-medium text-purple-100 hover:bg-purple-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Files
                  </button>
                  <button
                    type="button"
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-300/30 bg-sky-500/15 px-2.5 py-1.5 text-xs font-medium text-sky-100 hover:bg-sky-500/25"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Add Folder
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Pre-Upload Audio Preview Player */}
          {activePreviewItem && (
            <div className="rounded-2xl border border-sky-400/35 bg-gradient-to-r from-[#13103a]/90 via-[#101942]/90 to-[#181042]/90 p-3.5 shadow-inner">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                  <Headphones className="h-3.5 w-3.5" />
                  Audio Preview (Listen Before Uploading)
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-purple-200/75">
                  <Volume2 className="h-3.5 w-3.5 text-purple-300" />
                  {queuedItems.length > 1 ? 'Click play on any track below to switch' : 'Local preview'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => togglePreviewItem(activePreviewItem)}
                  aria-label={
                    previewItemId === activePreviewItem.localId && previewPlaying
                      ? 'Pause upload preview'
                      : 'Play upload preview'
                  }
                  className="galaxy-btn-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                >
                  {previewItemId === activePreviewItem.localId && previewPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-xs font-bold text-white sm:text-sm">
                    {activePreviewItem.title || activePreviewItem.file.name}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-purple-200/80">
                    <span className="w-8 tabular-nums">
                      {formatDuration(
                        previewItemId === activePreviewItem.localId ? previewTime : 0
                      )}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={effectivePreviewDuration || 100}
                      step={0.1}
                      value={
                        previewItemId === activePreviewItem.localId
                          ? Math.min(previewTime, effectivePreviewDuration || 100)
                          : 0
                      }
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        if (previewItemId !== activePreviewItem.localId) {
                          togglePreviewItem(activePreviewItem);
                        }
                        setPreviewTime(next);
                        if (previewAudioRef.current) {
                          previewAudioRef.current.currentTime = next;
                        }
                      }}
                      aria-label="Scrub upload preview"
                      className="cosmic-slider flex-1"
                    />
                    <span className="w-8 text-right tabular-nums">
                      {formatDuration(effectivePreviewDuration)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Single-Track Metadata vs. Multi-Track / Folder Editable Queue */}
          {singleItem ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-100">
                  Track Title (What the music is) *
                </label>
                <input
                  type="text"
                  required
                  value={singleItem.title}
                  onChange={(e) =>
                    updateItemField(singleItem.localId, 'title', e.target.value)
                  }
                  placeholder="e.g. Celestial Horizon Over Andromeda"
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3.5 py-2.5 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-100">
                  Artist / Composer
                </label>
                <input
                  type="text"
                  value={singleItem.artist || defaultArtist}
                  onChange={(e) => {
                    updateItemField(singleItem.localId, 'artist', e.target.value);
                    setDefaultArtist(e.target.value);
                  }}
                  placeholder={currentUser?.username || 'Artist name'}
                  className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3.5 py-2.5 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-sm"
                />
              </div>
            </div>
          ) : queuedItems.length > 1 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-purple-100">
                  Queued Tracks ({queuedItems.length}) — Preview or edit titles & artists:
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-purple-300/75">Default Artist:</span>
                  <input
                    type="text"
                    value={defaultArtist}
                    onChange={(e) => setDefaultArtist(e.target.value)}
                    placeholder={currentUser?.username || 'Artist'}
                    className="w-40 rounded-lg border border-purple-400/25 bg-[#0c0824] px-2.5 py-1 text-xs text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-56 space-y-2 overflow-y-auto rounded-2xl border border-purple-400/20 bg-[#0a0720]/80 p-2.5">
                {queuedItems.map((item, idx) => {
                  const isItemPreviewing =
                    previewItemId === item.localId && previewPlaying;
                  return (
                    <div
                      key={item.localId}
                      className={`flex flex-col gap-2 rounded-xl border p-2.5 transition sm:flex-row sm:items-center ${
                        previewItemId === item.localId
                          ? 'border-sky-400/45 bg-sky-950/30'
                          : 'border-purple-400/15 bg-[#130e34]/75'
                      }`}
                    >
                      <div className="flex flex-1 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => togglePreviewItem(item)}
                          title={isItemPreviewing ? 'Pause preview' : 'Preview this track'}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                            isItemPreviewing
                              ? 'bg-sky-500 text-white'
                              : 'bg-purple-500/25 text-purple-100 hover:bg-purple-500/40'
                          }`}
                        >
                          {isItemPreviewing ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                          )}
                        </button>

                        <span className="w-5 shrink-0 text-center text-[11px] font-semibold text-purple-300/70">
                          {idx + 1}
                        </span>

                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) =>
                            updateItemField(item.localId, 'title', e.target.value)
                          }
                          placeholder="Track title"
                          aria-label={`Track ${idx + 1} title`}
                          className="min-w-0 flex-1 rounded-lg border border-purple-400/20 bg-[#0c0824] px-2.5 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-2 pl-10 sm:pl-0">
                        <input
                          type="text"
                          value={item.artist}
                          onChange={(e) =>
                            updateItemField(item.localId, 'artist', e.target.value)
                          }
                          placeholder={defaultArtist || currentUser?.username || 'Artist'}
                          aria-label={`Track ${idx + 1} artist`}
                          className="min-w-0 flex-1 rounded-lg border border-purple-400/20 bg-[#0c0824] px-2.5 py-1.5 text-xs text-purple-100 placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:w-36 sm:flex-initial"
                        />
                        <span className="shrink-0 text-[11px] tabular-nums text-purple-300/65">
                          {item.duration > 0
                            ? formatDuration(item.duration)
                            : formatFileSize(item.file.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeQueuedItem(item.localId)}
                          className="rounded-lg p-1 text-purple-300/60 hover:bg-rose-500/20 hover:text-rose-200"
                          title="Remove from batch"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optional Auto-Create Playlist from Folder/Batch */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/25 bg-sky-950/30 px-3.5 py-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-sky-100">
                  <input
                    type="checkbox"
                    checked={autoCreatePlaylist}
                    onChange={(e) => setAutoCreatePlaylist(e.target.checked)}
                    className="h-4 w-4 rounded border-purple-400/40 accent-sky-400"
                  />
                  <ListPlus className="h-4 w-4 shrink-0 text-sky-300" />
                  <span>Also create a playlist with these {queuedItems.length} tracks</span>
                </label>

                {autoCreatePlaylist && (
                  <input
                    type="text"
                    value={playlistName}
                    onChange={(e) => setPlaylistName(e.target.value)}
                    placeholder="Playlist name (e.g. Album / Folder name)"
                    className="min-w-[180px] flex-1 rounded-xl border border-sky-400/35 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none sm:max-w-xs"
                  />
                )}
              </div>
            </div>
          ) : null}

          {/* Genre Selection */}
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
              placeholder="Or type any custom genre..."
              className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
            />
          </div>

          {/* Sub-Genre Tags Selection */}
          <SubGenreTagInput
            genre={genre}
            value={subGenres}
            onChange={setSubGenres}
            allTracks={allTracks}
            disabled={uploading || scanning}
            label={
              queuedItems.length > 1
                ? `Shared Sub-Genre Tags for Batch (${queuedItems.length} tracks)`
                : 'Sub-Genre Tags (Optional)'
            }
          />

          {/* Description + Song Profile Picture */}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="mb-1 block text-xs font-semibold text-purple-100">
                {queuedItems.length > 1 ? 'Shared Album / Folder Description' : 'About This Track'}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell listeners what this music is, instruments used, or the mood..."
                className="w-full resize-none rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
              />
            </div>

            <div className="flex flex-col items-center justify-end">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="group relative h-24 w-24 overflow-hidden rounded-2xl border border-purple-300/30 bg-[#0c0824]"
                title="Optional: Upload custom song profile picture"
              >
                <img
                  src={previewArtwork}
                  alt="Cover preview"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#08051a]/60 opacity-0 transition group-hover:opacity-100">
                  <ImageIcon className="h-4 w-4 text-sky-200" />
                  <span className="mt-0.5 text-[10px] font-medium text-white">
                    Song Picture
                  </span>
                </div>
              </button>
              <span className="mt-1 text-[10px] text-purple-300/60">
                {coverFile ? 'Custom picture' : 'Auto galaxy art'}
              </span>
            </div>
          </div>

          {/* Duplicate Song Detector Alert */}
          {duplicateAlerts.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-amber-400/45 bg-amber-500/10 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-300" />
                  Duplicate Song Detector ({duplicateAlerts.length} potential match
                  {duplicateAlerts.length === 1 ? '' : 'es'})
                </span>
                {queuedItems.length > duplicateAlerts.length && (
                  <button
                    type="button"
                    onClick={() => {
                      const dupIds = new Set(
                        duplicateAlerts.map((d) => d.localId)
                      );
                      setQueuedItems((prev) =>
                        prev.filter((it) => !dupIds.has(it.localId))
                      );
                    }}
                    className="rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-100 hover:bg-amber-500/30"
                  >
                    Skip Duplicates
                  </button>
                )}
              </div>
              <ul className="space-y-1 text-[11px] text-amber-100/90">
                {duplicateAlerts.slice(0, 3).map((d) => (
                  <li key={d.localId} className="truncate">
                    • <span className="font-semibold">{d.queuedTitle}</span> matches{' '}
                    &ldquo;{d.match.title}&rdquo; by {d.match.artist} (@
                    {d.match.uploaderUsername} · {d.match.reason})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Pre-Upload Silence Trimmer & Smooth Fade-In/Out Studio */}
          <div className="space-y-2.5 rounded-2xl border border-sky-400/25 bg-[#0b0722]/85 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                <Scissors className="h-3.5 w-3.5 text-sky-300" />
                Pre-Upload Silence Trimmer &amp; Smooth Fades
              </span>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-sky-200">
                <input
                  type="checkbox"
                  checked={trimSilence}
                  onChange={(e) => setTrimSilence(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-purple-400/40 accent-sky-400"
                />
                <span>Auto-trim leading &amp; trailing dead-air silence</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-0.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-purple-200">
                  <span>Smooth Fade-In</span>
                  <span className="font-bold tabular-nums text-sky-300">
                    {fadeInSec <= 0 ? 'Off' : `${fadeInSec.toFixed(1)}s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.5}
                  value={fadeInSec}
                  onChange={(e) => setFadeInSec(Number(e.target.value))}
                  className="cosmic-slider w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-purple-200">
                  <span>Smooth Fade-Out</span>
                  <span className="font-bold tabular-nums text-sky-300">
                    {fadeOutSec <= 0 ? 'Off' : `${fadeOutSec.toFixed(1)}s`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.5}
                  value={fadeOutSec}
                  onChange={(e) => setFadeOutSec(Number(e.target.value))}
                  className="cosmic-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Optional Lyrics / Synced .LRC Input (Single Track Upload) */}
          {queuedItems.length <= 1 && (
            <div className="space-y-1.5 rounded-2xl border border-purple-400/20 bg-[#0b0722]/85 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                  <FileText className="h-3.5 w-3.5 text-indigo-300" />
                  Observatory Lyrics / Synced .LRC (Optional)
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
                  onClick={() => lrcInputRef.current?.click()}
                  className="rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-[10px] font-bold text-indigo-200 hover:bg-indigo-500/25"
                >
                  Import .LRC / .TXT File
                </button>
              </div>
              <textarea
                rows={3}
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                placeholder="Paste plain lyrics or [00:12.50] timestamped .lrc lines for auto-scrolling Observatory karaoke..."
                className="w-full resize-y rounded-xl border border-purple-400/25 bg-[#0c0824]/90 px-3 py-2 font-mono text-xs text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none"
              />
            </div>
          )}

          {/* Per-Upload Edit Permissions Configuration */}
          <div className="rounded-2xl border border-purple-400/20 bg-[#0b0722]/85 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                <UserCheck className="h-3.5 w-3.5 text-sky-300" />
                Edit Permissions for This Upload
              </span>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-sky-200">
                <input
                  type="checkbox"
                  checked={allowAnyoneToEdit}
                  onChange={(e) => setAllowAnyoneToEdit(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-purple-400/40 accent-sky-400"
                />
                <span>Allow any signed-in user to edit metadata & picture</span>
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
                    addCollaboratorUsername();
                  }
                }}
                placeholder="Grant specific @username edit permission..."
                className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-1.5 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={addCollaboratorUsername}
                disabled={!editorInput.trim()}
                className="rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
              >
                Add @User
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

          {/* Automatic MP3 Space-Saver Compression Setting */}
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-950/20 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100">
                <Zap className="h-3.5 w-3.5 text-emerald-300" />
                Automatic MP3 Space-Saver Compression
              </span>

              <select
                value={compressionPreset}
                onChange={(e) => {
                  const next = e.target.value as AudioCompressionPreset;
                  setCompressionPreset(next);
                  saveCompressionPreset(next);
                }}
                aria-label="MP3 upload compression level"
                className="rounded-xl border border-emerald-400/30 bg-[#0c0824] px-2.5 py-1 text-xs font-semibold text-emerald-100 focus:border-emerald-300 focus:outline-none"
              >
                {AUDIO_COMPRESSION_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[11px] leading-relaxed text-emerald-200/80">
              {activePresetInfo.description}{' '}
              <span className="font-semibold text-emerald-200">
                ({activePresetInfo.approxMbPerMin} · {activePresetInfo.songsPerGbEstimate})
              </span>
            </p>

            {queuedItems.length > 0 &&
              activePresetInfo.kbps !== null &&
              totalDurationSec > 0 &&
              estimatedCompressedBytes < totalSize * 0.95 && (
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-medium text-emerald-100">
                  Original size: <strong>{formatFileSize(totalSize)}</strong> → Est. compressed MP3:{' '}
                  <strong>~{formatFileSize(estimatedCompressedBytes)}</strong> (saves ~
                  {Math.round(((totalSize - estimatedCompressedBytes) / totalSize) * 100)}% backend storage!)
                </div>
              )}
          </div>

          {/* Live Batch Progress Bar */}
          {uploadProgress && (
            <div className="space-y-1.5 rounded-2xl border border-sky-400/30 bg-sky-950/40 p-3">
              <div className="flex items-center justify-between text-xs text-sky-100">
                <span className="truncate font-semibold">
                  {uploadProgress.stageLabel || 'Uploading'}{' '}
                  {Math.min(uploadProgress.total, Math.floor(uploadProgress.done) + 1)} of{' '}
                  {uploadProgress.total}: &ldquo;{uploadProgress.currentTitle}&rdquo;
                </span>
                <span className="tabular-nums">
                  {Math.round((uploadProgress.done / uploadProgress.total) * 100)}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-purple-950">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-500 to-sky-400 transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      6,
                      Math.round((uploadProgress.done / uploadProgress.total) * 100)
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

          <button
            type="submit"
            disabled={uploading || scanning || queuedItems.length === 0}
            className="galaxy-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {uploading
                ? 'Launching Music into Orbit...'
                : queuedItems.length > 1
                ? `Publish All ${queuedItems.length} Music Tracks`
                : 'Publish Music Track'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
