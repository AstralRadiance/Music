import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import supabaseSchemaSql from '../../supabase/schema.sql?raw';
import { CloudConfig, StorageMode, Track } from '../types';
import { formatFileSize } from '../utils/galaxyArt';
import { getSavedCloudConfig } from '../services/storageAdapter';

interface DevModeModalProps {
  isOpen: boolean;
  isDevMode: boolean;
  storageMode: StorageMode;
  tracks: Track[];
  onClose: () => void;
  onUnlockDevMode: (passcode: string) => Promise<boolean>;
  onLockDevMode: () => void;
  onEditTrackAsDev: (track: Track) => void;
  onDeleteTrackAsDev: (trackId: string) => Promise<void>;
  onRestoreStarterTracks?: () => Promise<void>;
  onApplyCloudConfig: (config: CloudConfig | null) => Promise<void>;
}

export const DevModeModal: React.FC<DevModeModalProps> = ({
  isOpen,
  isDevMode,
  storageMode,
  tracks,
  onClose,
  onUnlockDevMode,
  onLockDevMode,
  onEditTrackAsDev,
  onDeleteTrackAsDev,
  onRestoreStarterTracks,
  onApplyCloudConfig,
}) => {
  const existingCloud = getSavedCloudConfig();
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [tab, setTab] = useState<'moderation' | 'cloud'>('moderation');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [supabaseUrl, setSupabaseUrl] = useState(existingCloud?.supabaseUrl || '');
  const [supabaseKey, setSupabaseKey] = useState(existingCloud?.supabaseAnonKey || '');
  const [copiedSql, setCopiedSql] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    setUnlockError(null);
    try {
      const ok = await onUnlockDevMode(passcodeInput);
      if (!ok) {
        setUnlockError('Invalid Developer Passcode. Access denied.');
      } else {
        setPasscodeInput('');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(supabaseSchemaSql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleSaveCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    setCloudStatus('Connecting...');
    try {
      if (!supabaseUrl.trim() || !supabaseKey.trim()) {
        await onApplyCloudConfig(null);
        setCloudStatus('Cleared custom cloud credentials.');
      } else {
        await onApplyCloudConfig({
          supabaseUrl: supabaseUrl.trim(),
          supabaseAnonKey: supabaseKey.trim(),
        });
        setCloudStatus('Connected! Reloaded storage adapter.');
      }
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'Connection failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-3xl p-5 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close developer modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        {!isDevMode ? (
          <div>
            <div className="mb-5 flex items-center gap-3 pr-8">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500/25 to-purple-500/35 ring-1 ring-amber-300/35">
                <Shield className="h-5 w-5 text-amber-200" />
              </div>
              <div>
                <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
                  Developer Mode Access
                </h2>
                <p className="text-xs text-purple-200/75">
                  Enter your owner Developer Passcode to freely edit or delete any music file on the site.
                </p>
              </div>
            </div>

            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-purple-100">
                  Secret Developer Passcode
                </label>
                <div className="relative">
                  <input
                    type={showPasscode ? 'text' : 'password'}
                    required
                    autoFocus
                    value={passcodeInput}
                    onChange={(e) => setPasscodeInput(e.target.value)}
                    placeholder="Enter secret developer passcode..."
                    className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] py-2.5 pl-3.5 pr-10 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-300/60 hover:text-white"
                  >
                    {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {unlockError && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200">
                  {unlockError}
                </div>
              )}

              <button
                type="submit"
                disabled={verifying}
                className="galaxy-btn-primary w-full rounded-xl py-3 text-sm font-bold text-white"
              >
                {verifying ? 'Verifying Cryptographic Hash...' : 'Unlock Developer Mode'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-purple-400/15 pb-4 pr-8">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/20 ring-1 ring-sky-400/50">
                  <ShieldCheck className="h-5 w-5 text-sky-300" />
                </div>
                <div>
                  <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
                    Developer Moderation Console
                  </h2>
                  <p className="text-xs text-sky-200/80">
                    Owner privileges unlocked · Active backend:{' '}
                    <span className="font-semibold uppercase">{storageMode}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLockDevMode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Lock Dev Mode</span>
              </button>
            </div>

            {/* Console Tabs */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-purple-400/20 bg-[#0c0824] p-1">
              <button
                type="button"
                onClick={() => setTab('moderation')}
                className={`rounded-xl py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === 'moderation'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
                    : 'text-purple-200/75 hover:text-white'
                }`}
              >
                All Music ({tracks.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('cloud')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === 'cloud'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white'
                    : 'text-purple-200/75 hover:text-white'
                }`}
              >
                <Cloud className="h-4 w-4" />
                <span>Supabase Sync</span>
              </button>
            </div>

            {tab === 'moderation' ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-purple-200/75">
                  <span>
                    Freely edit or delete any music track below regardless of uploader.
                  </span>
                  {storageMode === 'local' && onRestoreStarterTracks && (
                    <button
                      type="button"
                      onClick={onRestoreStarterTracks}
                      className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Restore Starter Demo Tracks
                    </button>
                  )}
                </div>

                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {tracks.length === 0 ? (
                    <p className="rounded-2xl border border-purple-400/15 bg-[#0c0824]/60 py-8 text-center text-xs text-purple-300/70">
                      No music files exist on the page right now.
                    </p>
                  ) : (
                    tracks.map((track) => (
                      <div
                        key={track.id}
                        className="flex flex-col justify-between gap-2.5 rounded-2xl border border-purple-400/20 bg-[#0e0928]/85 px-3.5 py-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-1 text-sm font-semibold text-white">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-purple-300/75">
                            {track.artist} · @{track.uploaderUsername} · {track.genre} ·{' '}
                            {formatFileSize(track.fileSize)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onEditTrackAsDev(track);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/35"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={deletingId === track.id}
                            onClick={async () => {
                              setDeletingId(track.id);
                              try {
                                await onDeleteTrackAsDev(track.id);
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/35 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{deletingId === track.id ? '...' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl border border-indigo-400/25 bg-indigo-950/45 p-3.5 leading-relaxed text-purple-100">
                  <p className="font-semibold text-sky-200">
                    2-Minute Global Cloud Sync Setup (Supabase):
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-purple-200/85">
                    <li>
                      Create a free project at <strong>supabase.com</strong>, open the{' '}
                      <strong>SQL Editor</strong>, paste the SQL script below, and click{' '}
                      <strong>Run</strong>.
                    </li>
                    <li>
                      Add{' '}
                      <code className="rounded bg-black/40 px-1 py-0.5 text-sky-200">
                        VITE_SUPABASE_URL
                      </code>{' '}
                      and{' '}
                      <code className="rounded bg-black/40 px-1 py-0.5 text-sky-200">
                        VITE_SUPABASE_ANON_KEY
                      </code>{' '}
                      under GitHub Repo <strong>Settings → Secrets and variables → Actions → Variables</strong>{' '}
                      and re-run the Pages workflow — or test right away below!
                    </li>
                  </ol>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-purple-100">
                    Supabase SQL Setup Script (`supabase/schema.sql`)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    {copiedSql ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Copied SQL!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy SQL Script</span>
                      </>
                    )}
                  </button>
                </div>

                <form onSubmit={handleSaveCloud} className="space-y-3 border-t border-purple-400/15 pt-3">
                  <div>
                    <label className="mb-1 block font-semibold text-purple-100">
                      Supabase Project URL
                    </label>
                    <input
                      type="url"
                      value={supabaseUrl}
                      onChange={(e) => setSupabaseUrl(e.target.value)}
                      placeholder="https://your-project-id.supabase.co"
                      className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-purple-100">
                      Supabase Publishable / Anon Key
                    </label>
                    <input
                      type="text"
                      value={supabaseKey}
                      onChange={(e) => setSupabaseKey(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                      className="w-full rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-base text-white placeholder-purple-300/40 focus:border-sky-400 focus:outline-none sm:text-xs"
                    />
                  </div>
                  {cloudStatus && (
                    <p className="text-sky-200">{cloudStatus}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      className="galaxy-btn-primary rounded-xl px-4 py-2 font-bold text-white"
                    >
                      Save & Connect Supabase
                    </button>
                    {(supabaseUrl || supabaseKey) && (
                      <button
                        type="button"
                        onClick={async () => {
                          setSupabaseUrl('');
                          setSupabaseKey('');
                          await onApplyCloudConfig(null);
                          setCloudStatus('Disconnected custom cloud config.');
                        }}
                        className="rounded-xl border border-purple-400/25 px-3 py-2 text-purple-200 hover:bg-purple-500/15"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
