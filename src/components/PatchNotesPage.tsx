import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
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
import {
  formatPatchNoteDate,
  LATEST_APP_VERSION,
} from '../data/patchNotesHistory';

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
    badgeClass: 'bg-fuchsia-500/15 border-fuchsia-400/40 text-fuchsia-200',
    icon: Sparkles,
  },
  improvement: {
    label: 'Improvement',
    badgeClass: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200',
    icon: Wrench,
  },
  cloud: {
    label: 'Cloud & Audio',
    badgeClass: 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200',
    icon: Cloud,
  },
  developer: {
    label: 'Developer',
    badgeClass: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
    icon: Shield,
  },
};

const NOTES_PER_PAGE = 5;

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
  const [page, setPage] = useState(1);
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

  useEffect(() => {
    setPage(1);
  }, [searchQuery, categoryFilter]);

  const sortedNotes = useMemo(
    () =>
      [...patchNotes].sort((a, b) => {
        const ta = Date.parse(a.releasedAt);
        const tb = Date.parse(b.releasedAt);
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      }),
    [patchNotes]
  );

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedNotes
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
  }, [sortedNotes, searchQuery, categoryFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredNotes.length / NOTES_PER_PAGE)
  );
  const safePage = Math.min(page, totalPages);
  const paginatedNotes = useMemo(() => {
    const start = (safePage - 1) * NOTES_PER_PAGE;
    return filteredNotes.slice(start, start + NOTES_PER_PAGE);
  }, [filteredNotes, safePage]);

  const totalChangesCount = useMemo(
    () => sortedNotes.reduce((sum, n) => sum + n.changes.length, 0),
    [sortedNotes]
  );

  const latestVersion =
    sortedNotes.find((n) => n.isBuiltIn)?.version ||
    sortedNotes[0]?.version ||
    LATEST_APP_VERSION;

  const handleCopyMarkdown = async () => {
    const md = sortedNotes
      .map((note) => {
        const dateLabel = formatPatchNoteDate(note.releasedAt);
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
      setError('Please enter both a version tag (e.g. v2.4) and a title.');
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
    <section className="space-y-5">
      {/* Cosmic Patch Notes Header */}
      <div className="galaxy-glass relative overflow-hidden rounded-3xl border border-violet-400/25 p-5 shadow-2xl sm:p-7">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-fuchsia-400/35 bg-fuchsia-500/10 px-3 py-1 text-xs font-medium text-fuchsia-200">
              <FileText className="h-3.5 w-3.5 text-fuchsia-300" />
              <span>Cosmic Observatory Changelog</span>
              <span className="rounded-full bg-fuchsia-400/25 px-2 py-0.5 font-semibold text-white">
                Latest {latestVersion}
              </span>
            </div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Astral Radiance{' '}
              <span className="bg-gradient-to-r from-fuchsia-300 via-violet-300 to-cyan-300 bg-clip-text text-transparent">
                Patch Notes
              </span>
            </h1>
            <p className="mt-1 max-w-2xl text-xs text-indigo-200/80 sm:text-sm">
              Complete UTC release timeline from launch (Nov 30, 2026) through{' '}
              {latestVersion}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-2xl border border-indigo-400/25 bg-indigo-950/60 px-3 py-1.5 text-center">
              <div className="text-sm font-bold text-white sm:text-base">
                {sortedNotes.length}
              </div>
              <div className="text-[10px] text-indigo-300/80">Entries</div>
            </div>
            <div className="rounded-2xl border border-indigo-400/25 bg-indigo-950/60 px-3 py-1.5 text-center">
              <div className="text-sm font-bold text-cyan-200 sm:text-base">
                {totalChangesCount}
              </div>
              <div className="text-[10px] text-indigo-300/80">Changes</div>
            </div>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-950/70 px-3.5 py-2 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-900/70"
              title="Copy full patch notes as Markdown"
            >
              {copiedAll ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="text-emerald-200">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Copy Notes</span>
                </>
              )}
            </button>

            {isDeveloper && (
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-amber-900/30 transition hover:from-amber-400 hover:to-fuchsia-500"
              >
                <Plus className="h-4 w-4" />
                <span>{composerOpen ? 'Close' : 'Publish Note'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="relative mt-4 flex flex-col justify-between gap-2.5 border-t border-indigo-400/20 pt-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All'],
                ['feature', 'Features'],
                ['improvement', 'Improvements'],
                ['cloud', 'Cloud & Audio'],
                ['developer', 'Developer'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCategoryFilter(key)}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                  categoryFilter === key
                    ? 'bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow-md shadow-purple-900/40'
                    : 'border border-indigo-400/20 bg-indigo-950/60 text-indigo-200/80 hover:border-indigo-400/45 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-indigo-300/70" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search versions or features..."
              className="w-full rounded-xl border border-indigo-400/30 bg-slate-950/75 py-1.5 pl-8 pr-8 text-base text-white placeholder-indigo-300/45 focus:border-cyan-400 focus:outline-none sm:text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-300/70 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Developer Live Patch Note Composer */}
      {isDeveloper && composerOpen && (
        <form
          onSubmit={handlePublish}
          className="space-y-4 rounded-3xl border border-amber-400/35 bg-gradient-to-br from-amber-950/35 via-indigo-950/80 to-slate-950/90 p-5 shadow-xl sm:p-6"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
              <Shield className="h-4 w-4 text-amber-300" />
              <span>Publish Live Patch Note (Synced to Backend)</span>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-indigo-300/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-indigo-200">
                Version *
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="e.g. v2.4 or (Dev Note)"
                className="w-full rounded-xl border border-indigo-400/30 bg-slate-950/80 px-3 py-2 text-base text-white placeholder-indigo-300/40 focus:border-amber-400 focus:outline-none sm:text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-indigo-200">
                Release Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Nebula Visualizer Presets & Custom Profiles"
                className="w-full rounded-xl border border-indigo-400/30 bg-slate-950/80 px-3 py-2 text-base text-white placeholder-indigo-300/40 focus:border-amber-400 focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-indigo-200">
                Summary
              </label>
              <input
                type="text"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Short overview of what changed in this release..."
                className="w-full rounded-xl border border-indigo-400/30 bg-slate-950/80 px-3 py-2 text-base text-white placeholder-indigo-300/40 focus:border-amber-400 focus:outline-none sm:text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-indigo-200">
                Highlight Badges (comma-separated)
              </label>
              <input
                type="text"
                value={highlightsInput}
                onChange={(e) => setHighlightsInput(e.target.value)}
                placeholder="e.g. Visualizer, Profiles, Performance"
                className="w-full rounded-xl border border-indigo-400/30 bg-slate-950/80 px-3 py-2 text-base text-white placeholder-indigo-300/40 focus:border-amber-400 focus:outline-none sm:text-sm"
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
                className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Bullet</span>
              </button>
            </div>
            {draftChanges.map((item, idx) => (
              <div key={idx} className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                  className="rounded-xl border border-indigo-400/30 bg-slate-950/90 px-2.5 py-2 text-xs text-indigo-100 focus:border-amber-400 focus:outline-none"
                >
                  <option value="feature">New Feature</option>
                  <option value="improvement">Improvement</option>
                  <option value="cloud">Cloud &amp; Audio</option>
                  <option value="developer">Developer</option>
                </select>
                <div className="flex flex-1 items-center gap-2">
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
                    className="flex-1 rounded-xl border border-indigo-400/30 bg-slate-950/80 px-3 py-2 text-base text-white placeholder-indigo-300/40 focus:border-amber-400 focus:outline-none sm:text-xs"
                  />
                  {draftChanges.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftChanges((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="rounded-xl p-2 text-rose-300/80 hover:bg-rose-500/15 hover:text-rose-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="rounded-xl border border-indigo-400/30 px-4 py-2 text-xs text-indigo-200 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 px-5 py-2 text-xs font-semibold text-white shadow-lg disabled:opacity-50"
            >
              {submitting ? 'Publishing...' : 'Publish Release Note'}
            </button>
          </div>
        </form>
      )}

      {/* Timeline of Releases */}
      {paginatedNotes.length === 0 ? (
        <div className="rounded-3xl border border-indigo-400/20 bg-indigo-950/35 p-10 text-center text-sm text-indigo-200/75">
          No patch notes match your current filter.
        </div>
      ) : (
        <div className="relative space-y-4 before:hidden sm:before:absolute sm:before:bottom-6 sm:before:left-[23px] sm:before:top-6 sm:before:block sm:before:w-px sm:before:bg-gradient-to-b sm:before:from-fuchsia-400/50 sm:before:via-indigo-400/30 sm:before:to-transparent">
          {paginatedNotes.map((note, idx) => {
            const globalIndex = (safePage - 1) * NOTES_PER_PAGE + idx;
            const formattedDate = formatPatchNoteDate(note.releasedAt);
            const isLatest =
              globalIndex === 0 && categoryFilter === 'all' && !searchQuery;

            return (
              <article key={note.id} className="group relative sm:pl-14">
                {/* Timeline node */}
                <div
                  className={`absolute left-2.5 top-6 hidden h-6 w-6 items-center justify-center rounded-full border sm:flex ${
                    isLatest
                      ? 'border-fuchsia-300 bg-fuchsia-500/30 shadow-lg shadow-fuchsia-500/40'
                      : 'border-indigo-400/45 bg-indigo-950'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isLatest ? 'animate-pulse bg-fuchsia-200' : 'bg-cyan-300/80'
                    }`}
                  />
                </div>

                <div
                  className={`galaxy-card rounded-3xl border p-4 transition sm:p-6 ${
                    isLatest
                      ? 'border-fuchsia-400/45 shadow-xl shadow-purple-950/40'
                      : 'border-indigo-400/20 hover:border-indigo-400/35'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-purple-600/85 to-cyan-600/85 px-2.5 py-0.5 text-xs font-bold tracking-wide text-white">
                          {note.version}
                        </span>
                        {isLatest && (
                          <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-200">
                            Latest Release
                          </span>
                        )}
                        {!note.isBuiltIn && (
                          <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                            Live Dev Note
                          </span>
                        )}
                        <span className="text-xs text-indigo-200/85">
                          {formattedDate} · by {note.authorUsername}
                        </span>
                      </div>

                      <h2 className="font-heading text-base font-bold text-white sm:text-xl">
                        {note.title}
                      </h2>

                      {note.summary && (
                        <p className="text-xs leading-relaxed text-indigo-200/80 sm:text-sm">
                          {note.summary}
                        </p>
                      )}
                    </div>

                    {isDeveloper && !note.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => onDeletePatchNote(note.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-950/40 px-2.5 py-1.5 text-xs text-rose-200 transition hover:bg-rose-900/50"
                        title="Delete custom patch note"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  {note.highlights.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {note.highlights.map((hl) => (
                        <span
                          key={hl}
                          className="rounded-full border border-indigo-400/25 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-cyan-200"
                        >
                          ✦ {hl}
                        </span>
                      ))}
                    </div>
                  )}

                  <ul className="mt-3.5 space-y-2 border-t border-indigo-400/15 pt-3.5">
                    {note.changes.map((change, cIdx) => {
                      const meta =
                        CATEGORY_META[change.category] || CATEGORY_META.feature;
                      const Icon = meta.icon;
                      return (
                        <li
                          key={cIdx}
                          className="flex flex-col items-start gap-1.5 text-xs leading-relaxed text-indigo-100/90 sm:flex-row sm:items-start sm:gap-2.5 sm:text-sm"
                        >
                          <span
                            className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${meta.badgeClass}`}
                          >
                            <Icon className="h-3 w-3" />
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

      {/* Compact Patch Notes Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-3 py-1.5 text-xs font-semibold text-purple-100 hover:border-sky-400/50 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Newer</span>
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setPage(num)}
              className={`h-8 min-w-8 rounded-xl border px-2.5 text-xs font-bold transition ${
                safePage === num
                  ? 'border-sky-400/65 bg-gradient-to-r from-purple-600 to-cyan-600 text-white shadow'
                  : 'border-purple-400/20 bg-[#0c0824]/85 text-purple-200 hover:border-purple-300/45 hover:text-white'
              }`}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-400/25 bg-[#120d31]/85 px-3 py-1.5 text-xs font-semibold text-purple-100 hover:border-sky-400/50 disabled:opacity-40"
          >
            <span>Older</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
