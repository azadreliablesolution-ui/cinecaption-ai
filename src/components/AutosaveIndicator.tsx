import React from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  HardDrive,
  Loader2,
  RefreshCw,
  Save,
  UploadCloud,
} from 'lucide-react';
import type {
  AutosaveStatus,
  MediaUploadStatus,
  ProjectMediaType,
} from '../types/project';

interface AutosaveIndicatorProps {
  status: AutosaveStatus;
  mediaType: ProjectMediaType;
  mediaUploadStatus: MediaUploadStatus;
  mediaUploadProgress: number;
  mediaUploadError?: string | null;
  hasActiveProject: boolean;
  onManualSave: () => void;
  onRetry: () => void;
  onRetryVideoUpload: () => void;
  onReloadRemote: () => void;
  errorMessage?: string | null;
}

export const AutosaveIndicator: React.FC<AutosaveIndicatorProps> = ({
  status,
  mediaType,
  mediaUploadStatus,
  mediaUploadProgress,
  mediaUploadError,
  hasActiveProject,
  onManualSave,
  onRetry,
  onRetryVideoUpload,
  onReloadRemote,
  errorMessage,
}) => {
  if (!hasActiveProject) return null;

  const isLocalUpload = mediaType === 'local-upload';
  const isFullySaved =
    status === 'saved' && (!isLocalUpload || mediaUploadStatus === 'uploaded');

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {/* 1) Conflict state takes priority */}
      {status === 'conflict' && (
        <button
          type="button"
          onClick={onReloadRemote}
          title="This project was updated in another tab. Click to load the latest version."
          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors whitespace-nowrap cursor-pointer"
        >
          <AlertTriangle className="w-3 h-3 text-amber-300 shrink-0" />
          <RefreshCw className="w-3 h-3 text-amber-300 shrink-0" />
          <span className="hidden lg:inline">Reload latest</span>
        </button>
      )}

      {/* 2) Editing data save error */}
      {status === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          title={errorMessage || 'Editing data save failed — click to retry'}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 text-[11px] font-medium text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
        >
          <CloudOff className="w-3 h-3 text-rose-300 shrink-0" />
          <span className="hidden lg:inline">Save failed — Retry</span>
          <span className="lg:hidden">Retry</span>
        </button>
      )}

      {/* 3) Editing data currently saving */}
      {status === 'saving' && (
        <span
          role="status"
          aria-live="polite"
          className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-violet-400/25 bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-200 whitespace-nowrap"
        >
          <Loader2 className="w-3 h-3 animate-spin text-violet-300" />
          <span className="hidden lg:inline">Saving edits...</span>
        </span>
      )}

      {/* 4) Fully saved (BOTH edits AND video confirmed safe) */}
      {isFullySaved && (
        <span
          role="status"
          aria-live="polite"
          title={
            isLocalUpload
              ? 'Editing data saved and original video uploaded to cloud storage.'
              : 'Editing data saved to your account.'
          }
          className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 whitespace-nowrap"
        >
          <Check className="w-3 h-3 text-emerald-400" />
          {isLocalUpload && <Cloud className="w-3 h-3 text-emerald-400 hidden xl:inline" />}
          <span className="hidden xl:inline">
            {isLocalUpload ? 'Edits + Video saved' : 'Edits saved'}
          </span>
          <span className="hidden lg:inline xl:hidden">Saved</span>
        </span>
      )}

      {/* 5) Editing data saved, video still uploading / local-only / failed */}
      {status !== 'saving' &&
        status !== 'error' &&
        status !== 'conflict' &&
        isLocalUpload &&
        mediaUploadStatus === 'uploading' && (
          <span
            role="status"
            aria-live="polite"
            title="Editing data is saved. Uploading original video to cloud storage."
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-200 whitespace-nowrap"
          >
            <UploadCloud className="w-3 h-3 text-cyan-300 animate-pulse" />
            <span className="hidden lg:inline">
              Video {Math.max(0, Math.min(100, mediaUploadProgress))}%
            </span>
          </span>
        )}

      {status !== 'saving' &&
        status !== 'error' &&
        status !== 'conflict' &&
        isLocalUpload &&
        mediaUploadStatus === 'unconfigured' && (
          <span
            role="status"
            aria-live="polite"
            title={
              mediaUploadError ||
              'Editing data saved in Firestore. Original video is stored locally in this browser only until Firebase Storage (Blaze plan) is enabled.'
            }
            className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 whitespace-nowrap"
          >
            <HardDrive className="w-3 h-3 text-amber-300" />
            <span className="hidden xl:inline">Edits saved · Video local</span>
            <span className="hidden lg:inline xl:hidden">Local video</span>
          </span>
        )}

      {status !== 'saving' &&
        status !== 'error' &&
        status !== 'conflict' &&
        isLocalUpload &&
        mediaUploadStatus === 'failed' && (
          <button
            type="button"
            onClick={onRetryVideoUpload}
            title={mediaUploadError || 'Original video upload failed — click to retry'}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 text-[11px] font-medium text-rose-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <CloudOff className="w-3 h-3 text-rose-300 shrink-0" />
            <span className="hidden lg:inline">Video failed — Retry</span>
            <span className="lg:hidden">Retry</span>
          </button>
        )}

      <button
        type="button"
        onClick={onManualSave}
        disabled={status === 'saving'}
        title="Save Project now"
        aria-label="Save Project"
        className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-60 px-2.5 py-2 text-xs font-semibold text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Save className="w-3.5 h-3.5 text-violet-300" />
        <span className="hidden xl:inline">Save</span>
      </button>
    </div>
  );
};
