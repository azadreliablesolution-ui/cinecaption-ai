import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  buildDuplicateTitle,
  clampProjectTitle,
  MAX_MEDIA_NAME_CHARS,
  sanitizeSha256,
  sanitizeStoragePath,
  sanitizeTemplateUrl,
  sanitizeThumbnailDataUrl,
  serializeMediaAssets,
  serializeProjectState,
  type MediaUploadStatus,
  type ProjectMediaMetadata,
  type ProjectMediaType,
  type ProjectStateSnapshot,
  type ProjectStatus,
  type SavedProjectDoc,
  type SavedProjectSummary,
} from '../types/project';
import {
  deleteProjectVideoBlob,
  duplicateProjectVideoBlob,
} from '../utils/mediaStore';
import { deleteProjectMediaFromCloud } from './cloudMediaStorage';

function projectsCollectionPath(uid: string): string {
  return `users/${uid}/projects`;
}

function projectDocPath(uid: string, projectId: string): string {
  return `users/${uid}/projects/${projectId}`;
}

export function createProjectId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `proj_${Date.now()}_${randomPart}`;
}

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') return Number(fn.call(value)) || 0;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return 0;
}

function normalizeMediaType(val: unknown): ProjectMediaType {
  if (val === 'local-upload' || val === 'template-url' || val === 'none') return val;
  return 'none';
}

function normalizeMediaUploadStatus(val: unknown): MediaUploadStatus {
  if (
    val === 'none' ||
    val === 'pending' ||
    val === 'uploading' ||
    val === 'uploaded' ||
    val === 'failed' ||
    val === 'unconfigured'
  ) {
    return val;
  }
  return 'none';
}

function normalizeStatus(val: unknown): ProjectStatus {
  return val === 'completed' ? 'completed' : 'editing';
}

function mapDocToSummary(
  id: string,
  ownerUid: string,
  data: Record<string, unknown>
): SavedProjectSummary {
  return {
    id,
    ownerUid,
    title: typeof data.title === 'string' && data.title.trim() ? data.title : 'Untitled Project',
    status: normalizeStatus(data.status),
    aspectRatio: typeof data.aspectRatio === 'string' ? data.aspectRatio : '9:16',
    captionCount: typeof data.captionCount === 'number' ? data.captionCount : 0,
    brollCount: typeof data.brollCount === 'number' ? data.brollCount : 0,
    thumbnailDataUrl:
      typeof data.thumbnailDataUrl === 'string' ? data.thumbnailDataUrl : '',
    mediaType: normalizeMediaType(data.mediaType),
    mediaName: typeof data.mediaName === 'string' ? data.mediaName : '',
    mediaMimeType: typeof data.mediaMimeType === 'string' ? data.mediaMimeType : '',
    mediaSize: typeof data.mediaSize === 'number' ? data.mediaSize : 0,
    mediaDuration: typeof data.mediaDuration === 'number' ? data.mediaDuration : 0,
    mediaWidth: typeof data.mediaWidth === 'number' ? data.mediaWidth : 0,
    mediaHeight: typeof data.mediaHeight === 'number' ? data.mediaHeight : 0,
    mediaTemplateUrl:
      typeof data.mediaTemplateUrl === 'string' ? data.mediaTemplateUrl : '',
    storagePath: typeof data.storagePath === 'string' ? data.storagePath : '',
    mediaUploadStatus: normalizeMediaUploadStatus(data.mediaUploadStatus),
    mediaUploadedAt:
      typeof data.mediaUploadedAt === 'number' ? data.mediaUploadedAt : 0,
    mediaSha256: typeof data.mediaSha256 === 'string' ? data.mediaSha256 : '',
    mediaAssetsJson:
      typeof data.mediaAssetsJson === 'string' ? data.mediaAssetsJson : '',
    version:
      typeof data.version === 'number' && Number.isFinite(data.version) && data.version >= 1
        ? data.version
        : 1,
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

function mapDocToFull(
  id: string,
  ownerUid: string,
  data: Record<string, unknown>
): SavedProjectDoc {
  return {
    ...mapDocToSummary(id, ownerUid, data),
    stateJson: typeof data.stateJson === 'string' ? data.stateJson : '',
  };
}

export interface CreateProjectInput {
  id?: string;
  title: string;
  status?: ProjectStatus;
  aspectRatio: string;
  thumbnailDataUrl?: string;
  media: ProjectMediaMetadata;
  snapshot: ProjectStateSnapshot;
}

export type SaveProjectResult =
  | { ok: true; version: number; updatedAtMs: number }
  | { ok: false; reason: 'conflict'; remoteVersion: number }
  | { ok: false; reason: 'too-large' }
  | { ok: false; reason: 'error'; error: unknown };

export async function listUserProjects(uid: string): Promise<SavedProjectSummary[]> {
  const path = projectsCollectionPath(uid);
  try {
    const q = query(
      collection(db, 'users', uid, 'projects'),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) =>
      mapDocToSummary(d.id, uid, d.data() as Record<string, unknown>)
    );
    items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getUserProject(
  uid: string,
  projectId: string
): Promise<SavedProjectDoc | null> {
  const path = projectDocPath(uid, projectId);
  try {
    const ref = doc(db, 'users', uid, 'projects', projectId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.ownerUid !== uid) return null;
    return mapDocToFull(snap.id, uid, data);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProject(
  uid: string,
  input: CreateProjectInput
): Promise<SavedProjectSummary> {
  const projectId = input.id || createProjectId();
  const path = projectDocPath(uid, projectId);
  const serialized = serializeProjectState(input.snapshot);
  if (serialized.tooLarge) {
    throw new Error('Project data exceeds the maximum allowed cloud save size.');
  }

  const storagePath = sanitizeStoragePath(input.media.storagePath, uid, projectId);
  const mediaUploadStatus: MediaUploadStatus =
    input.media.mediaUploadStatus ??
    (input.media.mediaType === 'local-upload' ? 'pending' : 'none');
  const mediaUploadedAt =
    typeof input.media.mediaUploadedAt === 'number' && input.media.mediaUploadedAt > 0
      ? Math.round(input.media.mediaUploadedAt)
      : 0;
  const mediaSha256 = sanitizeSha256(input.media.mediaSha256);
  const mediaAssetsJson = serializeMediaAssets(
    input.media.mediaAssets,
    uid,
    projectId
  );

  const payload = {
    id: projectId,
    ownerUid: uid,
    title: clampProjectTitle(input.title),
    status: input.status ?? 'editing',
    aspectRatio: (input.aspectRatio || '9:16').slice(0, 24),
    captionCount: Math.min(100_000, Math.max(0, input.snapshot.captions.length)),
    brollCount: Math.min(10_000, Math.max(0, input.snapshot.brollClips.length)),
    thumbnailDataUrl: sanitizeThumbnailDataUrl(input.thumbnailDataUrl),
    mediaType: input.media.mediaType,
    mediaName: (input.media.mediaName || '').slice(0, MAX_MEDIA_NAME_CHARS),
    mediaMimeType: (input.media.mediaMimeType || '').slice(0, 100),
    mediaSize: Math.min(500_000_000, Math.max(0, Math.round(input.media.mediaSize || 0))),
    mediaDuration: Math.min(
      86_400,
      Math.max(0, Number.isFinite(input.media.mediaDuration) ? input.media.mediaDuration : 0)
    ),
    mediaWidth: Math.min(16_384, Math.max(0, Math.round(input.media.mediaWidth || 0))),
    mediaHeight: Math.min(16_384, Math.max(0, Math.round(input.media.mediaHeight || 0))),
    mediaTemplateUrl: sanitizeTemplateUrl(input.media.mediaTemplateUrl),
    storagePath,
    mediaUploadStatus,
    mediaUploadedAt,
    mediaSha256,
    mediaAssetsJson,
    version: 1,
    stateJson: serialized.json,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', uid, 'projects', projectId);
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      id: projectId,
      ownerUid: uid,
      title: payload.title,
      status: payload.status,
      aspectRatio: payload.aspectRatio,
      captionCount: payload.captionCount,
      brollCount: payload.brollCount,
      thumbnailDataUrl: payload.thumbnailDataUrl,
      mediaType: payload.mediaType,
      mediaName: payload.mediaName,
      mediaMimeType: payload.mediaMimeType,
      mediaSize: payload.mediaSize,
      mediaDuration: payload.mediaDuration,
      mediaWidth: payload.mediaWidth,
      mediaHeight: payload.mediaHeight,
      mediaTemplateUrl: payload.mediaTemplateUrl,
      storagePath: payload.storagePath,
      mediaUploadStatus: payload.mediaUploadStatus,
      mediaUploadedAt: payload.mediaUploadedAt,
      mediaSha256: payload.mediaSha256,
      mediaAssetsJson: payload.mediaAssetsJson,
      version: 1,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveUserProjectState(
  uid: string,
  projectId: string,
  patch: {
    title: string;
    status: ProjectStatus;
    aspectRatio: string;
    thumbnailDataUrl?: string;
    media: ProjectMediaMetadata;
    snapshot: ProjectStateSnapshot;
  },
  expectedVersion: number | null
): Promise<SaveProjectResult> {
  const serialized = serializeProjectState(patch.snapshot);
  if (serialized.tooLarge) {
    return { ok: false, reason: 'too-large' };
  }

  const ref = doc(db, 'users', uid, 'projects', projectId);
  try {
    const txResult = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Project not found.');
      }
      const existingData = snap.data() as Record<string, unknown>;
      if (existingData.ownerUid !== uid) {
        throw new Error('Permission denied.');
      }
      const remoteVersion =
        typeof existingData.version === 'number' && existingData.version >= 1
          ? existingData.version
          : 1;

      if (expectedVersion !== null && remoteVersion !== expectedVersion) {
        return { conflict: true as const, remoteVersion };
      }

      const nextVersion = remoteVersion + 1;
      const updateData: Record<string, unknown> = {
        title: clampProjectTitle(patch.title),
        status: patch.status,
        aspectRatio: (patch.aspectRatio || '9:16').slice(0, 24),
        captionCount: Math.min(100_000, Math.max(0, patch.snapshot.captions.length)),
        brollCount: Math.min(10_000, Math.max(0, patch.snapshot.brollClips.length)),
        mediaType: patch.media.mediaType,
        mediaName: (patch.media.mediaName || '').slice(0, MAX_MEDIA_NAME_CHARS),
        mediaMimeType: (patch.media.mediaMimeType || '').slice(0, 100),
        mediaSize: Math.min(
          500_000_000,
          Math.max(0, Math.round(patch.media.mediaSize || 0))
        ),
        mediaDuration: Math.min(
          86_400,
          Math.max(
            0,
            Number.isFinite(patch.media.mediaDuration) ? patch.media.mediaDuration : 0
          )
        ),
        mediaWidth: Math.min(16_384, Math.max(0, Math.round(patch.media.mediaWidth || 0))),
        mediaHeight: Math.min(
          16_384,
          Math.max(0, Math.round(patch.media.mediaHeight || 0))
        ),
        mediaTemplateUrl: sanitizeTemplateUrl(patch.media.mediaTemplateUrl),
        storagePath: sanitizeStoragePath(patch.media.storagePath, uid, projectId),
        mediaUploadStatus: patch.media.mediaUploadStatus ?? 'none',
        mediaUploadedAt:
          typeof patch.media.mediaUploadedAt === 'number' && patch.media.mediaUploadedAt > 0
            ? Math.round(patch.media.mediaUploadedAt)
            : 0,
        mediaSha256: sanitizeSha256(patch.media.mediaSha256),
        mediaAssetsJson: serializeMediaAssets(
          patch.media.mediaAssets,
          uid,
          projectId
        ),
        version: nextVersion,
        stateJson: serialized.json,
        updatedAt: serverTimestamp(),
      };

      if (typeof patch.thumbnailDataUrl === 'string' && patch.thumbnailDataUrl.length > 0) {
        updateData.thumbnailDataUrl = sanitizeThumbnailDataUrl(patch.thumbnailDataUrl);
      }

      tx.update(ref, updateData);
      return { conflict: false as const, nextVersion };
    });

    if (txResult.conflict) {
      return { ok: false, reason: 'conflict', remoteVersion: txResult.remoteVersion };
    }
    return {
      ok: true,
      version: txResult.nextVersion,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    return { ok: false, reason: 'error', error };
  }
}

export async function updateProjectMediaUploadMetadata(
  uid: string,
  projectId: string,
  patch: {
    storagePath: string;
    mediaUploadStatus: MediaUploadStatus;
    mediaUploadedAt?: number;
    mediaSha256?: string;
  }
): Promise<void> {
  const path = projectDocPath(uid, projectId);
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
      storagePath: sanitizeStoragePath(patch.storagePath, uid, projectId),
      mediaUploadStatus: patch.mediaUploadStatus,
      mediaUploadedAt:
        typeof patch.mediaUploadedAt === 'number' && patch.mediaUploadedAt > 0
          ? Math.round(patch.mediaUploadedAt)
          : 0,
      mediaSha256: sanitizeSha256(patch.mediaSha256),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameUserProject(
  uid: string,
  projectId: string,
  newTitle: string
): Promise<string> {
  const path = projectDocPath(uid, projectId);
  const safeTitle = clampProjectTitle(newTitle);
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
      title: safeTitle,
      updatedAt: serverTimestamp(),
    });
    return safeTitle;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProjectStatus(
  uid: string,
  projectId: string,
  status: ProjectStatus
): Promise<void> {
  const path = projectDocPath(uid, projectId);
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateUserProject(
  uid: string,
  sourceProjectId: string
): Promise<SavedProjectSummary> {
  const source = await getUserProject(uid, sourceProjectId);
  if (!source) {
    throw new Error('Source project could not be found.');
  }

  const newProjectId = createProjectId();
  const path = projectDocPath(uid, newProjectId);

  const payload = {
    id: newProjectId,
    ownerUid: uid,
    title: buildDuplicateTitle(source.title),
    status: 'editing' as ProjectStatus,
    aspectRatio: source.aspectRatio,
    captionCount: source.captionCount,
    brollCount: source.brollCount,
    thumbnailDataUrl: sanitizeThumbnailDataUrl(source.thumbnailDataUrl),
    mediaType: source.mediaType,
    mediaName: source.mediaName,
    mediaMimeType: source.mediaMimeType,
    mediaSize: source.mediaSize,
    mediaDuration: source.mediaDuration,
    mediaWidth: source.mediaWidth,
    mediaHeight: source.mediaHeight,
    mediaTemplateUrl: sanitizeTemplateUrl(source.mediaTemplateUrl),
    storagePath: '',
    mediaUploadStatus:
      source.mediaType === 'local-upload'
        ? ('pending' as MediaUploadStatus)
        : ('none' as MediaUploadStatus),
    mediaUploadedAt: 0,
    mediaSha256: source.mediaSha256,
    mediaAssetsJson: '',
    version: 1,
    stateJson: source.stateJson,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'projects', newProjectId), payload);
    if (source.mediaType === 'local-upload') {
      await duplicateProjectVideoBlob(uid, sourceProjectId, newProjectId);
    }
    const now = Date.now();
    return {
      ...source,
      id: newProjectId,
      title: payload.title,
      status: 'editing',
      storagePath: '',
      mediaUploadStatus: payload.mediaUploadStatus,
      mediaUploadedAt: 0,
      mediaAssetsJson: '',
      version: 1,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserProject(
  uid: string,
  projectId: string
): Promise<void> {
  const path = projectDocPath(uid, projectId);
  try {
    const existing = await getUserProject(uid, projectId);
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
    await deleteProjectVideoBlob(uid, projectId);
    if (existing?.storagePath) {
      await deleteProjectMediaFromCloud(uid, projectId, existing.storagePath);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
