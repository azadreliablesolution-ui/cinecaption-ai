import {
  MAX_THUMBNAIL_DATA_URL_CHARS,
  sanitizeThumbnailDataUrl,
} from '../types/project';

const DB_NAME = 'CineCaptionMediaDB';
const DB_VERSION = 1;
const STORE_NAME = 'projectMedia';

export interface StoredProjectMedia {
  key: string;
  ownerUid: string;
  projectId: string;
  blob: Blob;
  name: string;
  mimeType: string;
  size: number;
  updatedAt: number;
}

function makeMediaKey(ownerUid: string, projectId: string): string {
  return `${ownerUid}::${projectId}`;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveProjectVideoBlob(
  ownerUid: string,
  projectId: string,
  fileOrBlob: Blob,
  metadata: { name: string; mimeType?: string; size?: number }
): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  const record: StoredProjectMedia = {
    key: makeMediaKey(ownerUid, projectId),
    ownerUid,
    projectId,
    blob: fileOrBlob,
    name: metadata.name,
    mimeType: metadata.mimeType || fileOrBlob.type || 'video/mp4',
    size: typeof metadata.size === 'number' ? metadata.size : fileOrBlob.size,
    updatedAt: Date.now(),
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      tx.oncomplete = () => db.close();
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getProjectVideoBlob(
  ownerUid: string,
  projectId: string
): Promise<StoredProjectMedia | null> {
  const db = await openMediaDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(makeMediaKey(ownerUid, projectId));
      req.onsuccess = () => {
        const result = req.result as StoredProjectMedia | undefined;
        if (result && result.ownerUid === ownerUid && result.blob instanceof Blob) {
          resolve(result);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function hasProjectVideoBlob(
  ownerUid: string,
  projectId: string
): Promise<boolean> {
  const record = await getProjectVideoBlob(ownerUid, projectId);
  return record !== null;
}

export async function duplicateProjectVideoBlob(
  ownerUid: string,
  sourceProjectId: string,
  targetProjectId: string
): Promise<boolean> {
  const existing = await getProjectVideoBlob(ownerUid, sourceProjectId);
  if (!existing) return false;
  return saveProjectVideoBlob(ownerUid, targetProjectId, existing.blob, {
    name: existing.name,
    mimeType: existing.mimeType,
    size: existing.size,
  });
}

export async function deleteProjectVideoBlob(
  ownerUid: string,
  projectId: string
): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(makeMediaKey(ownerUid, projectId));
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Generates a compact JPEG thumbnail data URL from a video Blob or URL.
 * Always stays strictly under MAX_THUMBNAIL_DATA_URL_CHARS for Firestore safety.
 */
export async function captureVideoThumbnail(
  source: string | Blob,
  maxWidth = 320
): Promise<string> {
  if (typeof document === 'undefined') return '';
  let tempUrl: string | null = null;
  let videoEl: HTMLVideoElement | null = null;

  try {
    const src =
      typeof source === 'string'
        ? source
        : ((tempUrl = URL.createObjectURL(source)), tempUrl);

    videoEl = document.createElement('video');
    videoEl.crossOrigin = 'anonymous';
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.preload = 'metadata';

    const loaded = await new Promise<boolean>((resolve) => {
      if (!videoEl) return resolve(false);
      const timer = window.setTimeout(() => resolve(false), 6000);
      videoEl.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      videoEl.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      videoEl.src = src;
    });

    if (!loaded || !videoEl.videoWidth || !videoEl.videoHeight) {
      return '';
    }

    const duration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;
    const targetTime = duration > 1 ? Math.min(0.6, duration * 0.15) : 0.1;

    await new Promise<void>((resolve) => {
      if (!videoEl) return resolve();
      const timer = window.setTimeout(() => resolve(), 4000);
      videoEl.onseeked = () => {
        window.clearTimeout(timer);
        resolve();
      };
      videoEl.onerror = () => {
        window.clearTimeout(timer);
        resolve();
      };
      try {
        videoEl.currentTime = targetTime;
      } catch {
        window.clearTimeout(timer);
        resolve();
      }
    });

    const render = (widthLimit: number, quality: number): string => {
      if (!videoEl) return '';
      const scale = Math.min(1, widthLimit / videoEl.videoWidth);
      const w = Math.max(1, Math.round(videoEl.videoWidth * scale));
      const h = Math.max(1, Math.round(videoEl.videoHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.drawImage(videoEl, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    };

    let dataUrl = render(maxWidth, 0.62);
    if (dataUrl.length > MAX_THUMBNAIL_DATA_URL_CHARS) {
      dataUrl = render(240, 0.45);
    }
    return sanitizeThumbnailDataUrl(dataUrl);
  } catch {
    return '';
  } finally {
    if (videoEl) {
      videoEl.removeAttribute('src');
      videoEl.load();
    }
    if (tempUrl) {
      URL.revokeObjectURL(tempUrl);
    }
  }
}
