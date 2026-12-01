import React, { useEffect, useState } from 'react';
import { Check, Plus, Sparkles, UserCheck, Users, X } from 'lucide-react';
import { Track, User } from '../types';
import {
  DefaultEditPermissionConfig,
  loadDefaultEditPermissions,
  normalizeEditorUsernames,
  saveDefaultEditPermissions,
} from '../utils/clientFavourites';

interface EditPermissionsModalProps {
  isOpen: boolean;
  currentUser: User | null;
  myUploadedTracks: Track[];
  onClose: () => void;
  onApplyToAllMyUploads: (config: DefaultEditPermissionConfig) => Promise<void>;
}

export const EditPermissionsModal: React.FC<EditPermissionsModalProps> = ({
  isOpen,
  currentUser,
  myUploadedTracks,
  onClose,
  onApplyToAllMyUploads,
}) => {
  const [allowedEditors, setAllowedEditors] = useState<string[]>([]);
  const [allowAnyoneToEdit, setAllowAnyoneToEdit] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [applyingAll, setApplyingAll] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen && currentUser) {
      const loaded = loadDefaultEditPermissions(currentUser.id);
      setAllowedEditors(loaded.defaultAllowedEditors);
      setAllowAnyoneToEdit(loaded.defaultAllowAnyoneToEdit);
      setUsernameInput('');
      setSavedNotice(false);
    }
  }, [isOpen, currentUser]);

  if (!isOpen || !currentUser) return null;

  const addEditor = () => {
    const cleaned = normalizeEditorUsernames([...allowedEditors, usernameInput]);
    setAllowedEditors(cleaned);
    setUsernameInput('');
  };

  const removeEditor = (target: string) => {
    setAllowedEditors((prev) =>
      prev.filter((u) => u.toLowerCase() !== target.toLowerCase())
    );
  };

  const handleSaveDefaults = (e: React.FormEvent) => {
    e.preventDefault();
    const finalEditors = usernameInput.trim()
      ? normalizeEditorUsernames([...allowedEditors, usernameInput])
      : allowedEditors;
    setAllowedEditors(finalEditors);
    setUsernameInput('');
    saveDefaultEditPermissions(currentUser.id, {
      defaultAllowedEditors: finalEditors,
      defaultAllowAnyoneToEdit: allowAnyoneToEdit,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSaveAndApplyAll = async () => {
    const finalEditors = usernameInput.trim()
      ? normalizeEditorUsernames([...allowedEditors, usernameInput])
      : allowedEditors;
    setAllowedEditors(finalEditors);
    setUsernameInput('');
    const cfg: DefaultEditPermissionConfig = {
      defaultAllowedEditors: finalEditors,
      defaultAllowAnyoneToEdit: allowAnyoneToEdit,
    };
    saveDefaultEditPermissions(currentUser.id, cfg);
    setApplyingAll(true);
    try {
      await onApplyToAllMyUploads(cfg);
      onClose();
    } finally {
      setApplyingAll(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04030d]/85 p-3 sm:p-4 backdrop-blur-md">
      <div className="galaxy-glass relative my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close edit permissions modal"
          className="absolute right-4 top-4 rounded-xl p-1.5 text-purple-300/70 hover:bg-purple-500/20 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 flex items-center gap-3 pr-8">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500/35 to-sky-500/35 ring-1 ring-purple-300/35">
            <UserCheck className="h-5 w-5 text-sky-200" />
          </div>
          <div>
            <h2 className="font-heading text-lg font-bold text-white sm:text-xl">
              Configure Music Edit Permissions
            </h2>
            <p className="text-xs text-purple-200/75">
              Choose who can edit metadata & song pictures on your uploads (@{currentUser.username})
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveDefaults} className="space-y-4">
          <div className="rounded-2xl border border-purple-400/20 bg-[#0b0722]/85 p-4 space-y-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs text-purple-100">
              <input
                type="checkbox"
                checked={allowAnyoneToEdit}
                onChange={(e) => setAllowAnyoneToEdit(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-purple-400/40 accent-sky-400"
              />
              <div>
                <span className="font-semibold text-white">
                  Open Community Editing (Any Signed-In User)
                </span>
                <p className="mt-0.5 text-[11px] text-purple-300/75">
                  Allow any signed-in community member to help refine titles, genres, descriptions, and song pictures. Only you can delete your files.
                </p>
              </div>
            </label>

            <div className="border-t border-purple-400/15 pt-3">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-purple-100">
                <Users className="h-3.5 w-3.5 text-sky-300" />
                Trusted Collaborators (@usernames)
              </label>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (usernameInput.trim()) addEditor();
                    }
                  }}
                  placeholder="Enter @username and click Add..."
                  className="min-w-0 flex-1 rounded-xl border border-purple-400/25 bg-[#0c0824] px-3 py-2 text-xs text-white placeholder-purple-300/45 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addEditor}
                  disabled={!usernameInput.trim()}
                  className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {allowedEditors.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {allowedEditors.map((u) => (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-100"
                    >
                      @{u}
                      <button
                        type="button"
                        onClick={() => removeEditor(u)}
                        className="text-sky-200/70 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-purple-300/65">
                  No specific collaborators added yet — only you (unless Open Editing is enabled above) can edit by default.
                </p>
              )}
            </div>
          </div>

          <p className="text-[11px] text-purple-300/75">
            These defaults pre-fill automatically on the Upload Music page, and you can also customize permissions per song anytime.
          </p>

          {savedNotice && (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200">
              <Check className="h-4 w-4 text-emerald-300" />
              Default upload edit permissions saved!
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/25"
            >
              Save Default for Future Uploads
            </button>

            {myUploadedTracks.length > 0 && (
              <button
                type="button"
                disabled={applyingAll}
                onClick={handleSaveAndApplyAll}
                className="galaxy-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {applyingAll
                    ? 'Applying...'
                    : `Save & Apply to All ${myUploadedTracks.length} Uploads`}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
