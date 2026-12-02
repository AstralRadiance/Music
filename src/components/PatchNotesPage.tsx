import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  FileText,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CreatePatchNoteInput,
  PatchNoteCategory,
  PatchNoteChangeItem,
  PatchNoteEntry,
} from '../types';

interface PatchNotesPageProps {
  patchNotes: PatchNoteEntry[];
  isDeveloper: boolean;
  currentUsername?: string;
  onCreatePatchNote: (input: CreatePatchNoteInput) => Promise<void>;
  onDeletePatchNote: (noteId: string) => Promise<void>;
}

const CATEGORY_META: Record<
  PatchNoteCategory,
  {
    label: string;
    badgeClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  feature: {
    label: 'New Feature',
    badgeClass:
      'bg-fuchsia-500/15 border-fuchsia-400/40 text-fuchsia-200',
    icon: Sparkles,
  },
  improvement: {
    label: 'Improvement',
    badgeClass: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200',
    icon: Wrench,
  },
  cloud: {
    label: 'Cloud & Audio',
    badgeClass:
      'bg-indigo-500/15 border-indigo-400/40 text-indigo-200',
    icon: Cloud,
  },
  developer: {
    label: 'Developer',
    badgeClass: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
    icon: Shield,
  },
};

export const PatchNotesPage: React.FC<PatchNotesPageProps> = ({
  patchNotes,
  isDeveloper,
  currentUsername,
  onCreatePatchNote,
  onDeletePatchNote,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | PatchNoteCategory
  >('all');
  const [copiedAll, setCopiedAll] = useState(false);

  // Developer composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [version, setVersion] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [highlightsInput, setHighlightsInput] = useState('');
  const [draftChanges, setDraftChanges] = useState<PatchNoteChangeItem[]>([
    { category: 'feature', text: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patchNotes
      .map((note) => {
        const matchingChanges =
          categoryFilter === 'all'
            ? note.changes
            : note.changes.filter((c) => c.category === categoryFilter);

        if (categoryFilter !== 'all' && matchingChanges.length === 0) {
          return null;
        }

        if (q) {
          const matchesHeader =
            note.version.toLowerCase().includes(q) ||
            note.title.toLowerCase().includes(q) ||
            note.summary.toLowerCase().includes(q) ||
            note.highlights.some((h) => h.toLowerCase().includes(q));
          const changesFilteredByText = matchingChanges.filter((c) =>
            c.text.toLowerCase().includes(q)
          );
          if (!matchesHeader && changesFilteredByText.length === 0) {
            return null;
          }
          return {
            ...note,
            changes: matchesHeader ? matchingChanges : changesFilteredByText,
          };
        }

        return {
          ...note,
          changes: matchingChanges,
        };
      })
      .filter((n): n is PatchNoteEntry => n !== null);
  }, [patchNotes, searchQuery, categoryFilter]);

  const totalChangesCount = useMemo(
    () => patchNotes.reduce((sum, n) => sum + n.changes.length, 0),
    [patchNotes]
  );

  const latestVersion = patchNotes[0]?.version || 'v1.8';

  const handleCopyMarkdown = async () => {
    const md = patchNotes
      .map((note) => {
        const dateLabel = new Date(note.releasedAt).toLocaleDateString(
          undefined,
          { year: 'numeric', month: 'short', day: 'numeric' }
        );
        const lines = [
          `## ${note.version} — ${note.title} (${dateLabel})`,
          note.summary ? `${note.summary}` : '',
          ...note.changes.map(
            (c) => `- **[${CATEGORY_META[c.category].label}]** ${c.text}`
          ),
        ].filter(Boolean);
        return lines.join('\n');
      })
      .join('\n\n');

    try {
      await navigator.clipboard.writeText(
        `# Astral Radiance — Official Patch Notes\n\n${md}\n`
      );
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddChangeRow = () => {
    setDraftChanges((prev) => [...prev, { category: 'feature', text: '' }]);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanChanges = draftChanges
      .map((c) => ({ category: c.category, text: c.text.trim() }))
      .filter((c) => c.text.length > 0);

    if (!version.trim() || !title.trim()) {
      setError('Please enter both a version tag (e.g. v1.9) and a title.');
      return;
    }
    if (cleanChanges.length === 0) {
      setError('Please add at least one change bullet.');
      return;
    }

    setSubmitting(true);
    try {
      const highlights = highlightsInput
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean)
        .slice(0, 8);
      await onCreatePatchNote({
        version: version.trim(),
        title: title.trim(),
        summary: summary.trim(),
        highlights,
        changes: cleanChanges,
        authorUsername: currentUsername || 'Developer',
      });
      setVersion('');
      setTitle('');
      setSummary('');
      setHighlightsInput('');
      setDraftChanges([{ category: 'feature', text: '' }]);
      setComposerOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to publish patch note.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Cosmic Patch Notes Header */}
      <div className="relative overflow-hidden rounded-3xl border border-violet-400/25 bg-gradient-to-br from-indigo-950/80 via-purple-950/65 to-slate-950/90 p-6 sm:p-8 shadow-2xl shadow-purple-950/50">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/10 px-3 py-1 text-xs font-medium text-fuchsia-200 mb-3">
              <FileText className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>Cosmic Observatory Changelog</span>
              <span className="px-2 py-0.5 rounded-full bg-fuchsia-400/25 text-white font-semibold">
                Latest {latestVersion}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Astral Radiance{' '}
              <span className="bg-gradient-to-r from-fuchsia-300 via-violet-300 to-cyan-300 bg-clip-text text-transparent">
                Patch Notes
              </span>
            </h1>
            <p className="mt-1.5 text-sm text-indigo-200/80 max-w-2xl">
              Every feature, audio upgrade, cloud synchronization milestone, and
              cosmic UI refinement added to Astral Radiance from launch to today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-2xl border border-indigo-400/25 bg-indigo-950/60 px-3.5 py-2 text-center">
              <div className="text-base font-bold text-white">
                {patchNotes.length}
              </div>
              <div className="text-[11px] text-indigo-300/80">Releases</div>
            </div>
            <div className="rounded-2xl border border-indigo-400/25 bg-indigo-950/60 px-3.5 py-2 text-center">
              <div className="text-base font-bold text-cyan-200">
                {totalChangesCount}
              </div>
              <div className="text-[11px] text-indigo-300/80">Updates Logged</div>
            </div>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-950/70 hover:bg-indigo-900/70 px-3.5 py-2.5 text-xs font-semibold text-indigo-100 transition cursor-pointer"
              title="Copy full patch notes as Markdown"
            >
              {copiedAll ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span className="text-emerald-200">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Copy Notes</span>
                </>
              )}
            </button>

            {isDeveloper && (
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:from-amber-400 hover:to-fuchsia-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-amber-900/30 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{composerOpen ? 'Close Publisher' : 'Publish Patch Note'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="relative mt-6 pt-5 border-t border-indigo-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['all', 'All Updates'],
                ['feature', 'New Features'],
                ['improvement', 'Improvements'],
                ['cloud', 'Cloud & Audio'],
                ['developer', 'Developer'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  categoryFilter === key
                    ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-md shadow-purple-900/40'
                    : 'bg-indigo-950/60 border border-indigo-400/20 text-indigo-200/80 hover:text-white hover:border-indigo-400/45'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-indigo-300/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search versions or features..."
              className="w-full rounded-xl bg-slate-950/75 border border-indigo-400/30 pl-8 pr-8 py-1.5 text-xs text-white placeholder-indigo-300/45 focus:outline-none focus:border-cyan-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-300/70 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Developer Live Patch Note Composer */}
      {isDeveloper && composerOpen && (
        <form
          onSubmit={handlePublish}
          className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-amber-950/35 via-indigo-950/80 to-slate-950/90 p-6 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-200 font-semibold text-sm">
              <Shield className="w-4 h-4 text-amber-300" />
              <span>Publish Live Patch Note (Synced to Backend)</span>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-indigo-300/70 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-indigo-200 mb-1">
                Version *
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="e.g. v1.9"
                className="w-full rounded-xl bg-slate-950/80 border border-indigo-400/30 px-3 py-2 text-sm text-white placeholder-indigo-300/40 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-indigo-200 mb-1">
                Release Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Nebula Visualizer Presets & Custom Profiles"
                className="w-full rounded-xl bg-slate-950/80 border border-indigo-400/30 px-3 py-2 text-sm text-white placeholder-indigo-300/40 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-indigo-200 mb-1">
                Summary
              </label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Short overview of what changed in this release..."
                className="w-full rounded-xl bg-slate-950/80 border border-indigo-400/30 px-3 py-2 text-sm text-white placeholder-indigo-300/40 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-indigo-200 mb-1">
                Highlight Badges (comma-separated)
              </label>
              <input
                type="text"
                value={highlightsInput}
                onChange={(e) => setHighlightsInput(e.target.value)}
                placeholder="e.g. Visualizer, Profiles, Performance"
                className="w-full rounded-xl bg-slate-950/80 border border-indigo-400/30 px-3 py-2 text-sm text-white placeholder-indigo-300/40 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-indigo-200">
                Changelog Bullets *
              </label>
              <button
                type="button"
                onClick={handleAddChangeRow}
                className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Bullet</span>
              </button>
            </div>
            {draftChanges.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={item.category}
                  onChange={(e) =>
                    setDraftChanges((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? {
                              ...row,
                              category: e.target.value as PatchNoteCategory,
                            }
                          : row
                      )
                    )
                  }
                  className="rounded-xl bg-slate-950/90 border border-indigo-400/30 px-2.5 py-2 text-xs text-indigo-100 focus:outline-none focus:border-amber-400"
                >
                  <option value="feature">New Feature</option>
                  <option value="improvement">Improvement</option>
                  <option value="cloud">Cloud & Audio</option>
                  <option value="developer">Developer</option>
                </select>
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) =>
                    setDraftChanges((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, text: e.target.value } : row
                      )
                    )
                  }
                  placeholder="Describe what was added or improved..."
                  className="flex-1 rounded-xl bg-slate-950/80 border border-indigo-400/30 px-3 py-2 text-xs text-white placeholder-indigo-300/40 focus:outline-none focus:border-amber-400"
                />
                {draftChanges.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraftChanges((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="p-2 rounded-xl text-rose-300/80 hover:text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2 rounded-xl border border-indigo-400/30 text-xs text-indigo-200 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 text-xs font-semibold text-white shadow-lg disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Release Note'}
            </button>
          </div>
        </form>
      )}

      {/* Timeline of Releases */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-3xl border border-indigo-400/20 bg-indigo-950/35 p-10 text-center text-sm text-indigo-200/75">
          No patch notes match your current filter.
        </div>
      ) : (
        <div className="relative space-y-5 before:hidden sm:before:block before:absolute before:left-[23px] before:top-6 before:bottom-6 before:w-px before:bg-gradient-to-b before:from-fuchsia-400/50 before:via-indigo-400/30 before:to-transparent">
          {filteredNotes.map((note, idx) => {
            const formattedDate = new Date(note.releasedAt).toLocaleDateString(
              undefined,
              {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              }
            );
            const isLatest = idx === 0 && categoryFilter === 'all' && !searchQuery;

            return (
              <article
                key={note.id}
                className="relative sm:pl-14 group"
              >
                {/* Timeline node */}
                <div
                  className={`hidden sm:flex absolute left-2.5 top-6 w-6 h-6 rounded-full items-center justify-center border ${
                    isLatest
                      ? 'bg-fuchsia-500/30 border-fuchsia-300 shadow-lg shadow-fuchsia-500/40'
                      : 'bg-indigo-950 border-indigo-400/45'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isLatest ? 'bg-fuchsia-200 animate-pulse' : 'bg-cyan-300/80'
                    }`}
                  />
                </div>

                <div
                  className={`rounded-3xl border p-5 sm:p-6 transition ${
                    isLatest
                      ? 'border-fuchsia-400/40 bg-gradient-to-br from-indigo-950/85 via-purple-950/60 to-slate-950/90 shadow-xl shadow-purple-950/40'
                      : 'border-indigo-400/20 bg-slate-950/75 hover:border-indigo-400/35'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-purple-600/80 to-cyan-600/80 text-white text-xs font-bold tracking-wide">
                          {note.version}
                        </span>
                        {isLatest && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-medium">
                            Latest Release
                          </span>
                        )}
                        <span className="text-xs text-indigo-300/75">
                          {formattedDate} · by {note.authorUsername}
                        </span>
                      </div>

                      <h2 className="text-lg sm:text-xl font-bold text-white">
                        {note.title}
                      </h2>

                      {note.summary && (
                        <p className="text-xs sm:text-sm text-indigo-200/80 leading-relaxed">
                          {note.summary}
                        </p>
                      )}
                    </div>

                    {isDeveloper && !note.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => onDeletePatchNote(note.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-950/40 hover:bg-rose-900/50 px-2.5 py-1.5 text-xs text-rose-200 transition cursor-pointer"
                        title="Delete custom patch note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  {note.highlights.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {note.highlights.map((hl) => (
                        <span
                          key={hl}
                          className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/25 text-[11px] font-medium text-cyan-200"
                        >
                          ✦ {hl}
                        </span>
                      ))}
                    </div>
                  )}

                  <ul className="mt-4 space-y-2.5 border-t border-indigo-400/15 pt-4">
                    {note.changes.map((change, cIdx) => {
                      const meta =
                        CATEGORY_META[change.category] || CATEGORY_META.feature;
                      const Icon = meta.icon;
                      return (
                        <li
                          key={cIdx}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-indigo-100/90 leading-relaxed"
                        >
                          <span
                            className={`mt-0.5 shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wide ${meta.badgeClass}`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{meta.label}</span>
                          </span>
                          <span>{change.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
