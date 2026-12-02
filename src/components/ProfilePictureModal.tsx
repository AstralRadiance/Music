import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  Move,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { UpdateProfilePictureInput, User } from '../types';
import { generateGalaxyCoverSvg } from '../utils/galaxyArt';
import { UserAvatar } from './UserAvatar';

interface ProfilePictureModalProps {
  isOpen: boolean;
  currentUser: User | null;
  onClose: () => void;
  onSaveProfilePicture: (input: UpdateProfilePictureInput) => Promise<void>;
}

const COSMIC_AVATAR_SEEDS = [
  { id: 'violet-supernova', label: 'Violet Nebula', seed: 'avatar-violet-supernova-01' },
  { id: 'sapphire-ring', label: 'Sapphire Ring', seed: 'avatar-sapphire-ringworld-02' },
  { id: 'crescent-orbit', label: 'Crescent Moon', seed: 'avatar-crescent-orbit-04' },
  { id: 'aurora-pulsar', label: 'Aurora Pulsar', seed: 'avatar-aurora-pulsar-07' },
  { id: 'starlight-halo', label: 'Starlight Halo', seed: 'avatar-starlight-halo-11' },
  { id: 'indigo-cosmos', label: 'Indigo Cosmos', seed: 'avatar-indigo-cosmos-15' },
  { id: 'amethyst-eclipse', label: 'Amethyst Eclipse', seed: 'avatar-amethyst-eclipse-19' },
  { id: 'celestial-drift', label: 'Celestial Drift', seed: 'avatar-celestial-drift-23' },
];

const OUTPUT_AVATAR_PX = 256;

export const ProfilePictureModal: React.FC<ProfilePictureModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onSaveProfilePicture,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [mode, setMode] = useState<'current' | 'upload' | 'preset'>('current');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0); // -1 .. 1 normalized offset
  const [panY, setPanY] = useState(0); // -1 .. 1 normalized offset

  const [selectedPresetSeed, setSelectedPresetSeed] = useState<string>('');
  const [customRandomSeed, setCustomRandomSeed] = useState<string>('');

  const [dragActive, setDragActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset modal state whenever opened
  useEffect(() => {
    if (!isOpen) return;
    setMode('current');
    setSelectedFile(null);
    setImageReady(false);
    loadedImageRef.current = null;
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setSelectedPresetSeed('');
    setCustomRandomSeed('');
    setError(null);
  }, [isOpen]);

  const presetItems = useMemo(() => {
    const base = COSMIC_AVATAR_SEEDS.map((p) => ({
      ...p,
      dataUrl: generateGalaxyCoverSvg(
        `${p.seed}:${currentUser?.username || 'stargazer'}`
      ),
    }));
    if (customRandomSeed) {
      base.unshift({
        id: 'custom-random',
        label: 'Custom Roll',
        seed: customRandomSeed,
        dataUrl: generateGalaxyCoverSvg(customRandomSeed),
      });
    }
    return base;
  }, [currentUser?.username, customRandomSeed]);

  const selectedPresetDataUrl = useMemo(() => {
    if (!selectedPresetSeed) return null;
    const found = presetItems.find((p) => p.seed === selectedPresetSeed);
    return found ? found.dataUrl : generateGalaxyCoverSvg(selectedPresetSeed);
  }, [presetItems, selectedPresetSeed]);

  // Draw cropped image into 256x256 canvas whenever image, zoom, or pan changes
  const drawCroppedAvatarToCanvas = useCallback(
    (canvas: HTMLCanvasElement) => {
      const img = loadedImageRef.current;
      if (!img) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = OUTPUT_AVATAR_PX;
      canvas.height = OUTPUT_AVATAR_PX;
      ctx.clearRect(0, 0, OUTPUT_AVATAR_PX, OUTPUT_AVATAR_PX);

      const iw = img.naturalWidth || OUTPUT_AVATAR_PX;
      const ih = img.naturalHeight || OUTPUT_AVATAR_PX;

      // Cover scale fills the 256x256 square completely at zoom = 1
      const baseScale = Math.max(OUTPUT_AVATAR_PX / iw, OUTPUT_AVATAR_PX / ih);
      const scale = baseScale * zoom;
      const drawW = iw * scale;
      const drawH = ih * scale;

      const maxOffsetX = Math.max(0, (drawW - OUTPUT_AVATAR_PX) / 2);
      const maxOffsetY = Math.max(0, (drawH - OUTPUT_AVATAR_PX) / 2);

      const dx = (OUTPUT_AVATAR_PX - drawW) / 2 + panX * maxOffsetX;
      const dy = (OUTPUT_AVATAR_PX - drawH) / 2 + panY * maxOffsetY;

      ctx.drawImage(img, dx, dy, drawW, drawH);
    },
    [zoom, panX, panY]
  );

  useEffect(() => {
    if (mode !== 'upload' || !imageReady || !previewCanvasRef.current) return;
    drawCroppedAvatarToCanvas(previewCanvasRef.current);
  }, [mode, imageReady, drawCroppedAvatarToCanvas]);

  const handleLoadImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (PNG, JPG, WebP, GIF, or SVG).');
      return;
    }
    setError(null);
    setSelectedFile(file);
    setImageReady(false);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setMode('upload');

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      loadedImageRef.current = img;
      setImageReady(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      loadedImageRef.current = null;
      setError('Could not decode that image file. Try a PNG, JPG, or WebP image.');
    };
    img.src = objectUrl;
  };

  if (!isOpen || !currentUser) return null;

  const exportCanvasAsFile = async (): Promise<File> => {
    const offscreen = document.createElement('canvas');
    drawCroppedAvatarToCanvas(offscreen);

    return new Promise<File>((resolve) => {
      offscreen.toBlob(
        (blob) => {
          if (!blob) {
            resolve(selectedFile || new File([], 'avatar.webp', { type: 'image/webp' }));
            return;
          }
          resolve(new File([blob], 'profile-avatar.webp', { type: 'image/webp' }));
        },
        'image/webp',
        0.86
      );
    });
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    try {
      if (mode === 'upload' && selectedFile && imageReady) {
        const croppedFile = await exportCanvasAsFile();
        await onSaveProfilePicture({ avatarFile: croppedFile });
        onClose();
      } else if (mode === 'preset' && selectedPresetDataUrl) {
        await onSaveProfilePicture({ avatarDataUrl: selectedPresetDataUrl });
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update profile picture.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setSaving(true);
    try {
      await onSaveProfilePicture({ removeAvatar: true });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not remove profile picture.'
      );
    } finally {
      setSaving(false);
    }
  };

  const canSave =
    (mode === 'upload' && Boolean(selectedFile) && imageReady) ||
    (mode === 'preset' && Boolean(selectedPresetDataUrl));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile picture studio"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="mb-5 flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-1 ring-purple-300/35">
            <Camera className="h-5 w-5 text-sky-200" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              Change Profile Picture
            </h2>
            <p className="text-xs text-purple-200/75">
              Customize how <strong className="text-sky-200">@{currentUser.username}</strong> appears across songs, playlists & community posts.
            </p>
          </div>
        </div>

        {/* Live Circular Avatar Preview Stage */}
        <div className="mb-5 flex flex-col items-center rounded-2xl border border-purple-400/25 bg-[#0c0824]/90 p-4">
          <div className="relative">
            {mode === 'upload' && imageReady ? (
              <div
                onPointerDown={(e) => {
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                  dragStartRef.current = {
                    pointerId: e.pointerId,
                    startX: e.clientX,
                    startY: e.clientY,
                    origPanX: panX,
                    origPanY: panY,
                  };
                }}
                onPointerMove={(e) => {
                  const st = dragStartRef.current;
                  if (!st || st.pointerId !== e.pointerId) return;
                  const deltaX = (e.clientX - st.startX) / 60;
                  const deltaY = (e.clientY - st.startY) / 60;
                  setPanX(Math.max(-1, Math.min(1, st.origPanX + deltaX)));
                  setPanY(Math.max(-1, Math.min(1, st.origPanY + deltaY)));
                }}
                onPointerUp={() => {
                  dragStartRef.current = null;
                }}
                onPointerCancel={() => {
                  dragStartRef.current = null;
                }}
                className="relative h-28 w-28 cursor-grab touch-none overflow-hidden rounded-full ring-2 ring-sky-400/70 shadow-xl shadow-purple-950/80 active:cursor-grabbing"
                title="Drag to reposition your photo inside the circle"
              >
                <canvas
                  ref={previewCanvasRef}
                  width={OUTPUT_AVATAR_PX}
                  height={OUTPUT_AVATAR_PX}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : mode === 'preset' && selectedPresetDataUrl ? (
              <UserAvatar
                username={currentUser.username}
                avatarUrl={selectedPresetDataUrl}
                sizeClass="h-28 w-28 text-3xl"
                className="ring-2 ring-sky-400/70 shadow-xl shadow-purple-950/80"
              />
            ) : (
              <UserAvatar
                username={currentUser.username}
                avatarUrl={currentUser.avatarUrl}
                sizeClass="h-28 w-28 text-3xl"
                className="ring-2 ring-purple-400/50 shadow-xl shadow-purple-950/80"
              />
            )}
          </div>

          <p className="mt-2.5 text-xs font-bold text-white">
            @{currentUser.username}
          </p>
          <p className="text-[11px] text-purple-300/75">
            {mode === 'upload' && imageReady
              ? 'Drag circle to center · Auto-compressed to crisp 256×256 WebP'
              : mode === 'preset' && selectedPresetDataUrl
              ? 'Cosmic Galaxy Avatar Preset Selected'
              : currentUser.avatarUrl
              ? 'Current Custom Profile Picture'
              : 'Default Constellation Initial Badge'}
          </p>

          {/* Zoom Control when framing an uploaded photo */}
          {mode === 'upload' && imageReady && (
            <div className="mt-3 flex w-full max-w-xs items-center gap-2.5 rounded-xl border border-purple-400/20 bg-[#140e36]/85 px-3 py-2">
              <ZoomIn className="h-4 w-4 shrink-0 text-sky-300" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.02}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom profile picture"
                className="galaxy-range h-1.5 w-full"
              />
              <span className="w-10 shrink-0 text-right text-[11px] font-semibold tabular-nums text-sky-200">
                {zoom.toFixed(1)}×
              </span>
              {(zoom !== 1 || panX !== 0 || panY !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPanX(0);
                    setPanY(0);
                  }}
                  className="shrink-0 text-[10px] font-semibold text-purple-300 hover:text-white"
                  title="Reset zoom and position"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          {mode === 'upload' && imageReady && (
            <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-purple-300/70">
              <Move className="h-3 w-3 text-sky-300" />
              Drag inside the circle to frame your photo
            </span>
          )}
        </div>

        {/* Upload Dropzone / Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleLoadImageFile(file);
          }}
          className={`mb-4 rounded-2xl border-2 border-dashed p-4 text-center transition ${
            dragActive
              ? 'border-sky-400 bg-sky-500/15'
              : 'border-purple-400/30 bg-[#110b2c]/70 hover:border-sky-400/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleLoadImageFile(file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow hover:brightness-110"
          >
            <ImagePlus className="h-4 w-4 text-sky-200" />
            <span>Upload Photo from Device</span>
          </button>
          <p className="mt-1.5 text-[11px] text-purple-300/75">
            Supports PNG, JPG, WebP, GIF, or drag &amp; drop an image here
          </p>
        </div>

        {/* Whimsical Cosmic Galaxy Avatar Presets */}
        <div className="mb-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-100">
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              Or Choose a Cosmic Galaxy Avatar
            </span>
            <button
              type="button"
              onClick={() => {
                const nextSeed = `cosmic-roll-${currentUser.username}-${Date.now()}-${Math.floor(
                  Math.random() * 10000
                )}`;
                setCustomRandomSeed(nextSeed);
                setSelectedPresetSeed(nextSeed);
                setMode('preset');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Randomize Planet</span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 sm:grid-cols-4">
            {presetItems.slice(0, 8).map((preset) => {
              const isChosen =
                mode === 'preset' && selectedPresetSeed === preset.seed;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setSelectedPresetSeed(preset.seed);
                    setMode('preset');
                    setError(null);
                  }}
                  className={`group flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition ${
                    isChosen
                      ? 'border-sky-400/75 bg-sky-500/20 shadow-md shadow-sky-950/60'
                      : 'border-purple-400/20 bg-[#0d0826]/80 hover:border-purple-300/45 hover:bg-purple-500/15'
                  }`}
                >
                  <div className="relative h-11 w-11 overflow-hidden rounded-full ring-1 ring-purple-300/35">
                    <img
                      src={preset.dataUrl}
                      alt={preset.label}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                    {isChosen && (
                      <span className="absolute inset-0 flex items-center justify-center bg-[#08051b]/45 text-white">
                        <Check className="h-4 w-4 stroke-[3] text-sky-300" />
                      </span>
                    )}
                  </div>
                  <span className="w-full truncate text-[10px] font-semibold text-purple-100">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-400/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-400/15 pt-4">
          {currentUser.avatarUrl ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleRemove}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove Picture</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-purple-400/25 bg-[#120d31] px-4 py-2 text-xs font-semibold text-purple-200 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || !canSave}
              onClick={handleSave}
              className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Profile Picture'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
