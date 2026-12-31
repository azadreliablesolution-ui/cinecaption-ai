import {
  deleteObject,
  getBlob,
  ref,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage';
import { storage, storageBucketName } from '../firebase';
import {
  MAX_VIDEO_UPLOAD_BYTES,
  sanitizeStoragePath,
  type MediaUploadStatus,
} from '../types/project';

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

const EXT_TO_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

export type CloudStorageFailureReason =
  | 'bucket-not-provisioned'
  | 'billing-required'
  | 'unauthorized'
  | 'canceled'
  | 'network'
  | 'invalid-file'
  | 'unknown';

export type CloudUploadResult =
  | {
      ok: true;
      storagePath: string;
      mimeType: string;
      size: number;
      sha256: string;
      uploadedAt: number;
      skippedDuplicate?: boolean;
    }
  | {
      ok: false;
      reason: CloudStorageFailureReason;
      status: MediaUploadStatus;
      message: string;
    };

export type CloudDownloadResult =
  | { ok: true; file: File }
  | { ok: false; reason: CloudStorageFailureReason; message: string };

export interface UploadProgressInfo {
  percent: number;
  bytesTransferred: number;
  totalBytes: number;
}

// Short cache for bucket availability probe so we avoid hanging on 404 retry loops
let cachedAvailability: { ok: boolean; reason?: CloudStorageFailureReason; checkedAt: number } | null = null;
const AVAILABILITY_TTL_MS = 60_000;

export function resetStorageAvailabilityCache(): void {
  cachedAvailability = null;
}

export function sanitizeStorageFilename(filename: string): string {
  const base = (filename || 'video.mp4')
    .replace(/[/\\]+/g, '_')
    .replace(/\.\.+/g, '_')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!base) return 'video.mp4';
  if (base.length <= 160) return base;
  const dot = base.lastIndexOf('.');
  if (dot > 0 && base.length - dot <= 10) {
    const ext = base.slice(dot);
    return `${base.slice(0, 160 - ext.length)}${ext}`;
  }
  return base.slice(0, 160);
}

export function buildOriginalVideoStoragePath(
  ownerUid: string,
  projectId: string,
  filename: string
): string {
  return `users/${ownerUid}/projects/${projectId}/original/${sanitizeStorageFilename(filename)}`;
}

export function buildProjectMediaAssetPath(
  ownerUid: string,
  projectId: string,
  assetId: string,
  filename: string
): string {
  const safeAssetId = assetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'asset';
  return `users/${ownerUid}/projects/${projectId}/media/${safeAssetId}/${sanitizeStorageFilename(filename)}`;
}

export function validateVideoFileForCloud(file: File): {
  ok: boolean;
  mimeType: string;
  error?: string;
} {
  if (!file || file.size <= 0) {
    return { ok: false, mimeType: '', error: 'Video file is empty.' };
  }
  if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
    return {
      ok: false,
      mimeType: '',
      error: `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 100 MB maximum limit.`,
    };
  }
  let mimeType = (file.type || '').toLowerCase();
  if (!ALLOWED_VIDEO_TYPES.has(mimeType)) {
    const lowerName = (file.name || '').toLowerCase();
    const matchedExt = Object.keys(EXT_TO_MIME).find((ext) => lowerName.endsWith(ext));
    if (matchedExt) {
      mimeType = EXT_TO_MIME[matchedExt];
    } else {
      return {
        ok: false,
        mimeType: '',
        error: 'Unsupported video format. Please upload MP4, MOV, or WebM files.',
      };
    }
  }
  return { ok: true, mimeType };
}

export async function computeFileSha256(file: Blob): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  try {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = new Uint8Array(hashBuffer);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  } catch {
    return '';
  }
}

export async function probeCloudStorageAvailability(
  force = false
): Promise<{ ok: boolean; reason?: CloudStorageFailureReason; message?: string }> {
  if (!storageBucketName) {
    return {
      ok: false,
      reason: 'bucket-not-provisioned',
      message: 'No Firebase Storage bucket is configured.',
    };
  }

  if (
    !force &&
    cachedAvailability &&
    Date.now() - cachedAvailability.checkedAt < AVAILABILITY_TTL_MS
  ) {
    return {
      ok: cachedAvailability.ok,
      reason: cachedAvailability.reason,
      message:
        cachedAvailability.reason === 'bucket-not-provisioned'
          ? 'Firebase Storage bucket is not enabled yet (requires Blaze plan).'
          : cachedAvailability.reason === 'billing-required'
            ? 'Firebase Storage requires an active Blaze billing plan.'
            : undefined,
    };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
        storageBucketName
      )}/o?maxResults=1`,
      { method: 'GET', signal: controller.signal }
    );
    window.clearTimeout(timer);

    if (res.status === 404) {
      cachedAvailability = {
        ok: false,
        reason: 'bucket-not-provisioned',
        checkedAt: Date.now(),
      };
      return {
        ok: false,
        reason: 'bucket-not-provisioned',
        message:
          'Firebase Storage bucket is not provisioned yet. Enable Cloud Storage on the Blaze plan to persist videos across devices.',
      };
    }

    if (res.status === 402) {
      cachedAvailability = {
        ok: false,
        reason: 'billing-required',
        checkedAt: Date.now(),
      };
      return {
        ok: false,
        reason: 'billing-required',
        message: 'Cloud Storage requires an active Firebase Blaze billing plan.',
      };
    }

    // 200 or 401/403 means the bucket EXISTS and enforces security rules!
    cachedAvailability = { ok: true, checkedAt: Date.now() };
    return { ok: true };
  } catch {
    return {
      ok: false,
      reason: 'network',
      message: 'Unable to reach cloud video storage. Check your internet connection.',
    };
  }
}

function mapStorageError(err: unknown): {
  reason: CloudStorageFailureReason;
  status: MediaUploadStatus;
  message: string;
} {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/no-default-bucket'
  ) {
    return {
      reason: 'bucket-not-provisioned',
      status: 'unconfigured',
      message:
        'Firebase Storage bucket is not enabled yet. Upgrading to the Blaze plan and creating the bucket enables cross-device video sync.',
    };
  }
  if (code === 'storage/quota-exceeded') {
    return {
      reason: 'billing-required',
      status: 'failed',
      message: 'Firebase Storage quota exceeded or billing upgrade required.',
    };
  }
  if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
    return {
      reason: 'unauthorized',
      status: 'failed',
      message: 'Cloud storage denied access. Confirm storage rules are deployed and you are signed in.',
    };
  }
  if (code === 'storage/canceled') {
    return {
      reason: 'canceled',
      status: 'failed',
      message: 'Video upload was canceled.',
    };
  }
  if (code === 'storage/retry-limit-exceeded') {
    return {
      reason: 'network',
      status: 'failed',
      message: 'Upload interrupted due to network issues. Click Retry to resume.',
    };
  }
  return {
    reason: 'unknown',
    status: 'failed',
    message: err instanceof Error ? err.message : 'Video upload failed.',
  };
}

export interface UploadOriginalVideoOptions {
  ownerUid: string;
  projectId: string;
  file: File;
  existingSha256?: string;
  existingStoragePath?: string;
  onProgress?: (info: UploadProgressInfo) => void;
  onTaskCreated?: (task: UploadTask) => void;
}

export async function uploadProjectVideoToCloud(
  options: UploadOriginalVideoOptions
): Promise<CloudUploadResult> {
  const {
    ownerUid,
    projectId,
    file,
    existingSha256,
    existingStoragePath,
    onProgress,
    onTaskCreated,
  } = options;

  const validation = validateVideoFileForCloud(file);
  if (!validation.ok) {
    return {
      ok: false,
      reason: 'invalid-file',
      status: 'failed',
      message: validation.error || 'Invalid video file.',
    };
  }

  // Fast pre-flight check so unprovisioned buckets fail cleanly without long hang times
  const availability = await probeCloudStorageAvailability();
  if (!availability.ok) {
    return {
      ok: false,
      reason: availability.reason || 'bucket-not-provisioned',
      status:
        availability.reason === 'bucket-not-provisioned'
          ? 'unconfigured'
          : 'failed',
      message:
        availability.message ||
        'Cloud video storage is not configured on this project yet.',
    };
  }

  const sha256 = await computeFileSha256(file);

  // Skip duplicate upload if the exact same file is already safely stored in cloud
  const safeExistingPath = sanitizeStoragePath(
    existingStoragePath,
    ownerUid,
    projectId
  );
  if (sha256 && existingSha256 && sha256 === existingSha256 && safeExistingPath) {
    onProgress?.({
      percent: 100,
      bytesTransferred: file.size,
      totalBytes: file.size,
    });
    return {
      ok: true,
      storagePath: safeExistingPath,
      mimeType: validation.mimeType,
      size: file.size,
      sha256,
      uploadedAt: Date.now(),
      skippedDuplicate: true,
    };
  }

  const storagePath = buildOriginalVideoStoragePath(
    ownerUid,
    projectId,
    file.name
  );
  const storageRef = ref(storage, storagePath);

  const task = uploadBytesResumable(storageRef, file, {
    contentType: validation.mimeType,
    customMetadata: {
      ownerUid,
      projectId,
      sha256,
      originalName: sanitizeStorageFilename(file.name),
    },
  });
  onTaskCreated?.(task);

  return new Promise<CloudUploadResult>((resolve) => {
    task.on(
      'state_changed',
      (snapshot) => {
        const total = snapshot.totalBytes || file.size || 1;
        const transferred = snapshot.bytesTransferred || 0;
        const percent = Math.min(100, Math.round((transferred / total) * 100));
        onProgress?.({
          percent,
          bytesTransferred: transferred,
          totalBytes: total,
        });
      },
      (error) => {
        const mapped = mapStorageError(error);
        resolve({
          ok: false,
          reason: mapped.reason,
          status: mapped.status,
          message: mapped.message,
        });
      },
      () => {
        onProgress?.({
          percent: 100,
          bytesTransferred: file.size,
          totalBytes: file.size,
        });
        resolve({
          ok: true,
          storagePath,
          mimeType: validation.mimeType,
          size: file.size,
          sha256,
          uploadedAt: Date.now(),
        });
      }
    );
  });
}

export async function downloadProjectVideoFromCloud(
  ownerUid: string,
  projectId: string,
  storagePath: string,
  fallbackName: string,
  fallbackMimeType: string
): Promise<CloudDownloadResult> {
  const safePath = sanitizeStoragePath(storagePath, ownerUid, projectId);
  if (!safePath) {
    return {
      ok: false,
      reason: 'unauthorized',
      message: 'Invalid or unauthorized video storage path.',
    };
  }

  try {
    const blob = await getBlob(ref(storage, safePath));
    const file = new File([blob], fallbackName || 'video.mp4', {
      type: blob.type || fallbackMimeType || 'video/mp4',
    });
    return { ok: true, file };
  } catch (err) {
    const mapped = mapStorageError(err);
    return {
      ok: false,
      reason: mapped.reason,
      message: mapped.message,
    };
  }
}

export async function deleteProjectMediaFromCloud(
  ownerUid: string,
  projectId: string,
  storagePath: string
): Promise<void> {
  const safePath = sanitizeStoragePath(storagePath, ownerUid, projectId);
  if (!safePath) return;
  try {
    await deleteObject(ref(storage, safePath));
  } catch {
    // Ignore missing object or unprovisioned bucket on delete cleanup
  }
}
