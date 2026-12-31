import type {
  BrollAnalysisResult,
  BrollAspectRatio,
  BrollClip,
  BrollMusicTrack,
} from './broll';
import type {
  CaptionPacing,
  CaptionSegment,
  CaptionStyleConfig,
  LanguageOption,
  TargetLanguage,
  WritingScript,
} from './caption';

export type ProjectStatus = 'editing' | 'completed';
export type ProjectMediaType = 'none' | 'local-upload' | 'template-url';
export type MediaUploadStatus =
  | 'none'
  | 'pending'
  | 'uploading'
  | 'uploaded'
  | 'failed'
  | 'unconfigured';
export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';

export const MAX_PROJECT_TITLE_LENGTH = 160;
export const MAX_STATE_JSON_CHARS = 750_000;
export const MAX_THUMBNAIL_DATA_URL_CHARS = 120_000;
export const MAX_MEDIA_TEMPLATE_URL_CHARS = 1024;
export const MAX_MEDIA_NAME_CHARS = 240;
export const MAX_STORAGE_PATH_CHARS = 512;
export const MAX_MEDIA_ASSETS_JSON_CHARS = 32_000;
export const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024;

export interface ProjectMediaAssetRecord {
  id: string;
  kind: 'original-video' | 'broll-video' | 'broll-image' | 'music-audio';
  storagePath: string;
  name: string;
  mimeType: string;
  size: number;
  sha256?: string;
  status: MediaUploadStatus;
  uploadedAt?: number;
}

export interface ProjectMediaMetadata {
  mediaType: ProjectMediaType;
  mediaName: string;
  mediaMimeType: string;
  mediaSize: number;
  mediaDuration: number;
  mediaWidth: number;
  mediaHeight: number;
  mediaTemplateUrl: string;
  storagePath?: string;
  mediaUploadStatus?: MediaUploadStatus;
  mediaUploadedAt?: number;
  mediaSha256?: string;
  mediaAssets?: ProjectMediaAssetRecord[];
}

export interface ProjectStateSnapshot {
  captions: CaptionSegment[];
  activeStyle: CaptionStyleConfig;
  activeVideoTemplateId?: string | null;
  brollClips: BrollClip[];
  brollAnalysis: BrollAnalysisResult | null;
  brollMusicTrack: BrollMusicTrack | null;
  brollAspectRatio: BrollAspectRatio;
  workspaceMode: 'captions' | 'broll';
  selectedCaptionId: string | null;
  selectedCaptionIds: string[];
  sourceLanguage: LanguageOption;
  writingScript: WritingScript;
  translateTo: 'none' | TargetLanguage;
  pacing: CaptionPacing;
  audioEnhancement: boolean;
  includeEmojis: boolean;
  secondaryCaptionsEnabled: boolean;
  secondaryLanguage: TargetLanguage;
  detectedLanguage: string | null;
  rightStyleSubTab?: 'templates' | 'video-templates' | 'text';
  currentTime?: number;
}

export interface SavedProjectSummary {
  id: string;
  ownerUid: string;
  title: string;
  status: ProjectStatus;
  aspectRatio: string;
  captionCount: number;
  brollCount: number;
  thumbnailDataUrl: string;
  mediaType: ProjectMediaType;
  mediaName: string;
  mediaMimeType: string;
  mediaSize: number;
  mediaDuration: number;
  mediaWidth: number;
  mediaHeight: number;
  mediaTemplateUrl: string;
  storagePath: string;
  mediaUploadStatus: MediaUploadStatus;
  mediaUploadedAt: number;
  mediaSha256: string;
  mediaAssetsJson: string;
  version: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SavedProjectDoc extends SavedProjectSummary {
  stateJson: string;
}

export interface SerializedStateResult {
  json: string;
  length: number;
  tooLarge: boolean;
}

export function clampProjectTitle(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Untitled Project';
  return cleaned.slice(0, MAX_PROJECT_TITLE_LENGTH);
}

export function deriveProjectTitleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'Untitled Project';
  return clampProjectTitle(base);
}

export function computeAspectRatioLabel(
  width: number,
  height: number,
  fallback = '9:16'
): string {
  if (!width || !height || width <= 0 || height <= 0) {
    return fallback.slice(0, 24);
  }
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9:16';
  if (Math.abs(ratio - 16 / 9) < 0.12) return '16:9';
  if (Math.abs(ratio - 1) < 0.08) return '1:1';
  if (Math.abs(ratio - 4 / 5) < 0.08) return '4:5';
  if (Math.abs(ratio - 4 / 3) < 0.08) return '4:3';
  return `${Math.round(ratio * 100) / 100}:1`.slice(0, 24);
}

function isSafePersistedUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('blob:')) return false;
  if (url.startsWith('data:')) return false;
  return url.startsWith('https://') || url.startsWith('/');
}

export function sanitizeTemplateUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.length > MAX_MEDIA_TEMPLATE_URL_CHARS) return '';
  if (/^(https:\/\/|\/)[^\s]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function sanitizeThumbnailDataUrl(dataUrl?: string): string {
  if (!dataUrl) return '';
  if (dataUrl.length > MAX_THUMBNAIL_DATA_URL_CHARS) return '';
  if (/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
    return dataUrl;
  }
  return '';
}

export function sanitizeStoragePath(
  path: string | undefined,
  ownerUid: string,
  projectId: string
): string {
  if (!path) return '';
  const trimmed = path.trim();
  if (trimmed.length > MAX_STORAGE_PATH_CHARS) return '';
  if (trimmed.includes('..')) return '';
  const prefix = `users/${ownerUid}/projects/${projectId}/`;
  if (!trimmed.startsWith(prefix)) return '';
  if (!/^users\/[^/\s]+\/projects\/[^/\s]+\/(original|media)\/[^\s]+$/.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function sanitizeSha256(hash?: string): string {
  if (!hash) return '';
  const trimmed = hash.trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(trimmed) ? trimmed : '';
}

export function serializeMediaAssets(
  assets?: ProjectMediaAssetRecord[],
  ownerUid?: string,
  projectId?: string
): string {
  if (!Array.isArray(assets) || assets.length === 0) return '';
  const sanitized = assets
    .map((a) => ({
      id: String(a.id || '').slice(0, 80),
      kind: a.kind,
      storagePath:
        ownerUid && projectId
          ? sanitizeStoragePath(a.storagePath, ownerUid, projectId)
          : String(a.storagePath || '').slice(0, MAX_STORAGE_PATH_CHARS),
      name: String(a.name || '').slice(0, MAX_MEDIA_NAME_CHARS),
      mimeType: String(a.mimeType || '').slice(0, 100),
      size: Math.max(0, Math.round(Number(a.size) || 0)),
      sha256: sanitizeSha256(a.sha256) || undefined,
      status: a.status,
      uploadedAt: typeof a.uploadedAt === 'number' ? a.uploadedAt : undefined,
    }))
    .filter((a) => a.id && a.name);

  const json = JSON.stringify(sanitized);
  if (json.length > MAX_MEDIA_ASSETS_JSON_CHARS) {
    return JSON.stringify(sanitized.slice(0, 20)).slice(0, MAX_MEDIA_ASSETS_JSON_CHARS);
  }
  return json;
}

export function deserializeMediaAssets(
  mediaAssetsJson?: string
): ProjectMediaAssetRecord[] {
  if (!mediaAssetsJson || typeof mediaAssetsJson !== 'string') return [];
  try {
    const parsed = JSON.parse(mediaAssetsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ProjectMediaAssetRecord =>
        Boolean(item) && typeof item === 'object' && typeof item.id === 'string'
    );
  } catch {
    return [];
  }
}

export function sanitizeProjectSnapshotForCloud(
  snapshot: ProjectStateSnapshot
): ProjectStateSnapshot {
  const sanitizedBrollClips: BrollClip[] = snapshot.brollClips.map((clip) => ({
    ...clip,
    mediaUrl: isSafePersistedUrl(clip.mediaUrl) ? clip.mediaUrl : undefined,
  }));

  const sanitizedMusicTrack: BrollMusicTrack | null = snapshot.brollMusicTrack
    ? {
        ...snapshot.brollMusicTrack,
        url: isSafePersistedUrl(snapshot.brollMusicTrack.url)
          ? snapshot.brollMusicTrack.url
          : '',
      }
    : null;

  return {
    ...snapshot,
    activeVideoTemplateId: snapshot.activeVideoTemplateId ?? null,
    brollClips: sanitizedBrollClips,
    brollMusicTrack: sanitizedMusicTrack,
    currentTime:
      typeof snapshot.currentTime === 'number' && Number.isFinite(snapshot.currentTime)
        ? Math.max(0, Math.round(snapshot.currentTime * 10) / 10)
        : 0,
  };
}

export function serializeProjectState(
  snapshot: ProjectStateSnapshot
): SerializedStateResult {
  const sanitized = sanitizeProjectSnapshotForCloud(snapshot);
  const json = JSON.stringify(sanitized);
  return {
    json,
    length: json.length,
    tooLarge: json.length > MAX_STATE_JSON_CHARS,
  };
}

export function deserializeProjectState(
  stateJson?: string
): ProjectStateSnapshot | null {
  if (!stateJson || typeof stateJson !== 'string') return null;
  try {
    const parsed = JSON.parse(stateJson) as Partial<ProjectStateSnapshot>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.captions) || !parsed.activeStyle) return null;
    return {
      captions: parsed.captions,
      activeStyle: parsed.activeStyle,
      activeVideoTemplateId:
        typeof parsed.activeVideoTemplateId === 'string'
          ? parsed.activeVideoTemplateId
          : null,
      brollClips: Array.isArray(parsed.brollClips) ? parsed.brollClips : [],
      brollAnalysis: parsed.brollAnalysis ?? null,
      brollMusicTrack: parsed.brollMusicTrack ?? null,
      brollAspectRatio: parsed.brollAspectRatio ?? 'original',
      workspaceMode: parsed.workspaceMode === 'broll' ? 'broll' : 'captions',
      selectedCaptionId: parsed.selectedCaptionId ?? null,
      selectedCaptionIds: Array.isArray(parsed.selectedCaptionIds)
        ? parsed.selectedCaptionIds
        : [],
      sourceLanguage: parsed.sourceLanguage ?? 'auto',
      writingScript: parsed.writingScript ?? 'auto',
      translateTo: parsed.translateTo ?? 'none',
      pacing: parsed.pacing ?? 'reel',
      audioEnhancement:
        typeof parsed.audioEnhancement === 'boolean' ? parsed.audioEnhancement : true,
      includeEmojis:
        typeof parsed.includeEmojis === 'boolean' ? parsed.includeEmojis : false,
      secondaryCaptionsEnabled:
        typeof parsed.secondaryCaptionsEnabled === 'boolean'
          ? parsed.secondaryCaptionsEnabled
          : false,
      secondaryLanguage: parsed.secondaryLanguage ?? 'english',
      detectedLanguage: parsed.detectedLanguage ?? null,
      rightStyleSubTab: parsed.rightStyleSubTab,
      currentTime:
        typeof parsed.currentTime === 'number' && Number.isFinite(parsed.currentTime)
          ? Math.max(0, parsed.currentTime)
          : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Computes a fast deterministic dual 32-bit FNV-1a fingerprint so identical
 * project states skip redundant Firestore writes.
 */
export function computeProjectFingerprint(
  title: string,
  status: ProjectStatus,
  media: ProjectMediaMetadata,
  snapshot: ProjectStateSnapshot
): string {
  const { json } = serializeProjectState({
    ...snapshot,
    // Ignore tiny playback scrubber ticks during autosave deduplication
    currentTime: 0,
  });
  const payload = JSON.stringify({
    title: clampProjectTitle(title),
    status,
    mediaType: media.mediaType,
    mediaName: media.mediaName,
    mediaSize: Math.round(media.mediaSize || 0),
    mediaTemplateUrl: media.mediaTemplateUrl,
    storagePath: media.storagePath || '',
    mediaUploadStatus: media.mediaUploadStatus || 'none',
    mediaSha256: media.mediaSha256 || '',
    json,
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}_${payload.length}`;
}

export function buildDuplicateTitle(sourceTitle: string): string {
  const base = sourceTitle.trim() || 'Untitled Project';
  const suffix = ' (Copy)';
  const maxBaseLen = MAX_PROJECT_TITLE_LENGTH - suffix.length;
  const trimmedBase = base.length > maxBaseLen ? base.slice(0, maxBaseLen).trim() : base;
  return `${trimmedBase}${suffix}`;
}
