import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clapperboard,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  Edit3,
  Film,
  FolderOpen,
  HardDrive,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  MAX_PROJECT_TITLE_LENGTH,
  type ProjectStatus,
  type SavedProjectSummary,
} from '../types/project';
import { hasProjectVideoBlob } from '../utils/mediaStore';

interface MyProjectsDashboardProps {
  ownerUid: string;
  projects: SavedProjectSummary[];
  currentProjectId: string | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onBackToEditor: () => void;
  onNewProject: () => void;
  onOpenProject: (project: SavedProjectSummary) => Promise<void> | void;
  onRenameProject: (projectId: string, newTitle: string) => Promise<void>;
  onDuplicateProject: (projectId: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onToggleStatus: (projectId: string, nextStatus: ProjectStatus) => Promise<void>;
}

function formatDate(ms: number): string {
  if (!ms || ms <= 0) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

function formatRelative(ms: number): string {
  if (!ms || ms <= 0) return 'Just now';
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDate(ms);
}

function formatDuration(sec: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const MyProjectsDashboard: React.FC<MyProjectsDashboardProps> = ({
  ownerUid,
  projects,
  currentProjectId,
  loading,
  error,
  onRefresh,
  onBackToEditor,
  onNewProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onToggleStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [localMediaMap, setLocalMediaMap] = useState<Record<string, boolean>>({});
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedProjectSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Check browser IndexedDB availability for local-upload projects without blocking list rendering
  useEffect(() => {
    let cancelled = false;
    const localProjects = projects.filter((p) => p.mediaType === 'local-upload');
    if (localProjects.length === 0) {
      setLocalMediaMap({});
      return;
    }
    Promise.all(
      localProjects.map(async (p) => {
        const exists = await hasProjectVideoBlob(ownerUid, p.id);
        return [p.id, exists] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, boolean> = {};
      for (const [id, exists] of entries) {
        next[id] = exists;
      }
      setLocalMediaMap(next);
    });
    return () => {
      cancelled = true;
    };
  }, [ownerUid, projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q && !p.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [projects, searchQuery, statusFilter]);

  const startRename = (project: SavedProjectSummary) => {
    setActionError(null);
    setRenamingId(project.id);
    setRenameDraft(project.title);
  };

  const commitRename = async () => {
    if (!renamingId) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setActionError('Project name cannot be empty.');
      return;
    }
    setRenameSaving(true);
    setActionError(null);
    try {
      await onRenameProject(renamingId, trimmed);
      setRenamingId(null);
      setRenameDraft('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to rename project.');
    } finally {
      setRenameSaving(false);
    }
  };

  const handleOpen = async (project: SavedProjectSummary) => {
    setOpeningId(project.id);
    setActionError(null);
    try {
      await onOpenProject(project);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to open project.');
    } finally {
      setOpeningId(null);
    }
  };

  const handleDuplicate = async (projectId: string) => {
    setDuplicatingId(projectId);
    setActionError(null);
    try {
      await onDuplicateProject(projectId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to duplicate project.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleToggleStatus = async (project: SavedProjectSummary) => {
    const next: ProjectStatus = project.status === 'completed' ? 'editing' : 'completed';
    setStatusUpdatingId(project.id);
    setActionError(null);
    try {
      await onToggleStatus(project.id, next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await onDeleteProject(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete project.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-white/[0.08]">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBackToEditor}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Editor
          </button>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-400/30 text-violet-200">
              <FolderOpen className="w-4.5 h-4.5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                My Projects
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400">
                Autosaved edits synced privately to your Google account.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            title="Refresh projects list"
            className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-md shadow-violet-950/40 transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>
      </div>

      {/* Search + Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 py-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by name..."
            className="w-full rounded-xl border border-white/10 bg-[#101018] pl-9 pr-8 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#101018] p-1 w-fit">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'editing', label: 'Editing' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="sm:ml-auto text-xs text-zinc-500">
          {filteredProjects.length} {filteredProjects.length === 1 ? 'project' : 'projects'}
        </div>
      </div>

      {/* Inline error notice */}
      {(error || actionError) && (
        <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
            <span>{actionError || error}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              if (error) onRefresh();
            }}
            className="text-xs font-semibold text-rose-100 underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            {error ? 'Retry' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Honest cloud video storage status note */}
      {projects.some(
        (p) => p.mediaType === 'local-upload' && p.mediaUploadStatus !== 'uploaded'
      ) && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/[0.07] px-4 py-3 text-xs text-amber-100/95">
          <HardDrive className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-semibold text-amber-200">Editing data syncs across devices</span> via Firestore,
            but permanent cloud storage for uploaded video files requires enabling{' '}
            <span className="font-semibold text-white">Cloud Storage for Firebase (Blaze plan)</span> on this project.
            Until enabled, uploaded videos are cached locally in this browser only and will require re-uploading on a new device.
          </p>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && projects.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-white/[0.08] bg-[#101018] overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-white/[0.04]" />
              <div className="p-4 space-y-3">
                <div className="h-4 w-2/3 rounded bg-white/[0.06]" />
                <div className="h-3 w-1/2 rounded bg-white/[0.04]" />
                <div className="h-8 w-full rounded-xl bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        /* Empty State */
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#101018]/70 px-6 py-16 text-center flex flex-col items-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 border border-violet-400/25 text-violet-300 mb-4">
            <Clapperboard className="w-7 h-7" />
          </span>
          <h2 className="text-lg font-semibold text-white mb-1.5">
            No projects yet. Start creating your first video.
          </h2>
          <p className="text-sm text-zinc-400 max-w-md mb-6">
            Upload a video or pick a template — your edits will automatically save every couple of seconds so you can pick up anytime.
          </p>
          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/40 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Project
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#101018] px-6 py-12 text-center">
          <p className="text-sm text-zinc-400">
            No projects match your current search or filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="mt-3 text-xs font-semibold text-violet-300 hover:text-violet-200 underline underline-offset-4 cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        /* Project Cards Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredProjects.map((project) => {
            const isCurrent = project.id === currentProjectId;
            const isCloudUploaded = project.mediaUploadStatus === 'uploaded';
            const isLocalMissing =
              project.mediaType === 'local-upload' &&
              !isCloudUploaded &&
              localMediaMap[project.id] === false;
            const isLocalOnly =
              project.mediaType === 'local-upload' &&
              !isCloudUploaded &&
              localMediaMap[project.id] !== false &&
              project.mediaUploadStatus !== 'failed';
            const isUploadFailed =
              project.mediaType === 'local-upload' &&
              project.mediaUploadStatus === 'failed';
            const durationText = formatDuration(project.mediaDuration);

            return (
              <article
                key={project.id}
                className={`group flex flex-col rounded-2xl border bg-[#101018] overflow-hidden transition-colors ${
                  isCurrent
                    ? 'border-violet-400/55 shadow-lg shadow-violet-950/30'
                    : 'border-white/[0.08] hover:border-white/20'
                }`}
              >
                {/* Thumbnail Preview */}
                <button
                  type="button"
                  onClick={() => void handleOpen(project)}
                  className="relative aspect-video w-full bg-[#09090D] overflow-hidden cursor-pointer text-left"
                >
                  {project.thumbnailDataUrl ? (
                    <img
                      src={project.thumbnailDataUrl}
                      alt={project.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#141422] to-[#0C0C14] text-zinc-500">
                      <Film className="w-8 h-8 opacity-60" />
                      <span className="text-[11px] font-medium">
                        {project.aspectRatio || '9:16'}
                      </span>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    {isCurrent && (
                      <span className="rounded-md bg-violet-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Open
                      </span>
                    )}
                    <span className="rounded-md bg-black/65 border border-white/15 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200">
                      {project.aspectRatio || '9:16'}
                    </span>
                  </div>

                  {durationText && (
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {durationText}
                    </span>
                  )}

                  {isCloudUploaded && (
                    <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-emerald-500/90 px-2 py-0.5 text-[10px] font-semibold text-black">
                      <Cloud className="w-3 h-3" />
                      Cloud video
                    </div>
                  )}

                  {!isCloudUploaded && project.mediaType === 'template-url' && (
                    <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-cyan-500/85 px-2 py-0.5 text-[10px] font-semibold text-black">
                      <Cloud className="w-3 h-3" />
                      Template
                    </div>
                  )}

                  {isUploadFailed && !isLocalMissing && (
                    <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-rose-500/90 px-2 py-0.5 text-[10px] font-semibold text-white">
                      <CloudOff className="w-3 h-3" />
                      Upload failed
                    </div>
                  )}

                  {isLocalOnly && !isUploadFailed && (
                    <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-black/75 border border-amber-400/40 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      <HardDrive className="w-3 h-3 text-amber-300" />
                      Local only
                    </div>
                  )}

                  {isLocalMissing && (
                    <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-amber-500/90 px-2 py-0.5 text-[10px] font-semibold text-black">
                      <AlertTriangle className="w-3 h-3" />
                      Re-upload video
                    </div>
                  )}
                </button>

                {/* Card Content */}
                <div className="flex flex-1 flex-col p-4 gap-3">
                  <div className="flex items-start justify-between gap-2">
                    {renamingId === project.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void commitRename();
                        }}
                        className="flex items-center gap-1.5 w-full"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          maxLength={MAX_PROJECT_TITLE_LENGTH}
                          autoFocus
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setRenamingId(null);
                              setRenameDraft('');
                            }
                          }}
                          className="flex-1 min-w-0 rounded-lg border border-violet-400/50 bg-[#09090D] px-2.5 py-1 text-sm text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={renameSaving}
                          className="rounded-lg bg-violet-600 hover:bg-violet-500 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                        >
                          {renameSaving ? '...' : 'Save'}
                        </button>
                      </form>
                    ) : (
                      <>
                        <h3 className="text-sm font-semibold text-white line-clamp-2 leading-snug">
                          {project.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(project)}
                          disabled={statusUpdatingId === project.id}
                          title={`Click to mark as ${
                            project.status === 'completed' ? 'Editing' : 'Completed'
                          }`}
                          className={`shrink-0 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                            project.status === 'completed'
                              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              : 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                          }`}
                        >
                          {statusUpdatingId === project.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : project.status === 'completed' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Edit3 className="w-3 h-3" />
                          )}
                          {project.status === 'completed' ? 'Completed' : 'Editing'}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Metadata */}
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Clapperboard className="w-3 h-3 text-violet-300 shrink-0" />
                      {project.captionCount} captions
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Film className="w-3 h-3 text-cyan-300 shrink-0" />
                      {project.brollCount} B-roll
                    </span>
                    <span className="inline-flex items-center gap-1 truncate" title={`Created ${formatDate(project.createdAtMs)}`}>
                      <Calendar className="w-3 h-3 text-zinc-500 shrink-0" />
                      {formatDate(project.createdAtMs)}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate" title={`Last edited ${formatDate(project.updatedAtMs)}`}>
                      <Clock className="w-3 h-3 text-zinc-500 shrink-0" />
                      {formatRelative(project.updatedAtMs)}
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="mt-auto pt-2 border-t border-white/[0.06] flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleOpen(project)}
                      disabled={openingId === project.id}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/30 px-3 py-1.5 text-xs font-semibold text-violet-100 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {openingId === project.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FolderOpen className="w-3.5 h-3.5" />
                      )}
                      {openingId === project.id ? 'Opening...' : 'Open'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startRename(project)}
                      title="Rename project"
                      aria-label={`Rename ${project.title}`}
                      className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.09] text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(project.id)}
                      disabled={duplicatingId === project.id}
                      title="Duplicate project"
                      aria-label={`Duplicate ${project.title}`}
                      className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.09] text-zinc-300 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {duplicatingId === project.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(project)}
                      title="Delete project"
                      aria-label={`Delete ${project.title}`}
                      className="inline-flex items-center justify-center h-8 w-8 rounded-xl border border-rose-400/20 bg-rose-500/[0.06] hover:bg-rose-500/20 text-rose-300 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#12121B] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-300">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h2 id="delete-project-title" className="text-base font-semibold text-white">
                  Delete project?
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <span className="text-white font-medium">"{deleteTarget.title}"</span>? This removes its saved captions, styles, timeline settings, and local cached video from this browser.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {deleting ? 'Deleting...' : 'Delete Project'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
