import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import express from 'express';
import multer from 'multer';
import type { GoogleGenAI } from '@google/genai';

import {
  authorizeMediaRequest,
  createRateLimiter,
  requireAuth,
  serverMetrics,
  signMediaToken,
} from './security.js';

export const BROLL_MEDIA_DIR = '/tmp/cinecaption-broll';
export const BROLL_EXPORT_DIR = '/tmp/cinecaption-broll-exports';
fs.mkdirSync(BROLL_MEDIA_DIR, { recursive: true });
fs.mkdirSync(BROLL_EXPORT_DIR, { recursive: true });

export interface UploadedVideoRef {
  id: string;
  ownerUid: string;
  filePath: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: number;
  geminiFileName?: string;
  geminiFileUri?: string;
}

export interface BrollRouterDeps {
  getGeminiClient: () => GoogleGenAI;
  getVideoRecord: (videoId: string) => UploadedVideoRef | undefined;
  ensureGeminiActiveFile: (
    ai: GoogleGenAI,
    record: UploadedVideoRef
  ) => Promise<{ uri: string; mimeType: string }>;
}

type BrollStyle = 'cinematic' | 'realistic' | 'commercial' | 'documentary' | 'social';
type BrollDisplayMode = 'fullscreen' | 'pip-br' | 'pip-bl' | 'pip-tr' | 'pip-tl';
type BrollTransition = 'crossfade' | 'fade-black' | 'zoom' | 'slide' | 'cut';
type BrollAspectRatio = 'original' | '9:16' | '16:9' | '1:1' | '4:5';
type BrollMotionPreset = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'drift';

interface ExportJobRecord {
  jobId: string;
  ownerUid: string;
  status: 'queued' | 'preparing' | 'compositing' | 'encoding' | 'done' | 'error';
  progress: number;
  stage: string;
  message: string;
  queuePosition?: number;
  downloadUrl?: string;
  filename?: string;
  sizeBytes?: number;
  error?: string;
  resolution: '1080p' | '4k';
  aspectRatio: BrollAspectRatio;
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
}

const exportJobs = new Map<string, ExportJobRecord>();
const mediaOwners = new Map<string, string>(); // filename -> ownerUid
const exportFileOwners = new Map<string, string>(); // filename -> ownerUid

// Bounded FIFO export queue so one heavy FFmpeg render never blocks or crashes the server
const MAX_CONCURRENT_EXPORTS = Math.max(1, Math.min(4, Number(process.env.MAX_CONCURRENT_EXPORTS) || 2));
const MAX_TOTAL_QUEUED_EXPORTS = 30;
const MAX_QUEUED_EXPORTS_PER_USER = 2;

interface QueuedExportTask {
  job: ExportJobRecord;
  sourceVideo: UploadedVideoRef;
  body: ExportRequestBody;
}

const exportQueue: QueuedExportTask[] = [];
let activeExportCount = 0;

export function getExportQueueLength(): number {
  return exportQueue.length;
}

function updateQueuePositions() {
  for (let i = 0; i < exportQueue.length; i++) {
    exportQueue[i].job.queuePosition = i + 1;
    exportQueue[i].job.message =
      i === 0
        ? 'Next in queue — waiting for available render slot...'
        : `Queued (#${i + 1}) — waiting for render slot...`;
  }
}

function drainExportQueue() {
  while (activeExportCount < MAX_CONCURRENT_EXPORTS && exportQueue.length > 0) {
    const task = exportQueue.shift()!;
    activeExportCount++;
    serverMetrics.exportJobsActive = activeExportCount;
    serverMetrics.exportJobsQueued = exportQueue.length;
    task.job.queuePosition = undefined;
    task.job.startedAt = Date.now();
    updateQueuePositions();

    runExportJob(task.job, task.sourceVideo, task.body)
      .then(() => {
        if (task.job.status === 'done') {
          serverMetrics.exportJobsCompleted++;
        } else if (task.job.status === 'error') {
          serverMetrics.exportJobsFailed++;
        }
      })
      .catch((e) => {
        serverMetrics.exportJobsFailed++;
        task.job.status = 'error';
        task.job.error = e instanceof Error ? e.message : 'Unexpected export failure.';
        task.job.message = task.job.error;
      })
      .finally(() => {
        task.job.finishedAt = Date.now();
        activeExportCount = Math.max(0, activeExportCount - 1);
        serverMetrics.exportJobsActive = activeExportCount;
        drainExportQueue();
      });
  }
}

// Periodic cleanup for generated/uploaded media & exports older than 3 hours
setInterval(() => {
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  for (const [dir, ownersMap] of [
    [BROLL_MEDIA_DIR, mediaOwners],
    [BROLL_EXPORT_DIR, exportFileOwners],
  ] as const) {
    fs.promises
      .readdir(dir)
      .then((files) => {
        for (const f of files) {
          const full = path.join(dir, f);
          fs.promises
            .stat(full)
            .then((st) => {
              if (st.mtimeMs < cutoff) {
                ownersMap.delete(f);
                fs.promises.unlink(full).catch(() => {});
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }
  for (const [id, job] of exportJobs.entries()) {
    if (job.createdAt < cutoff) exportJobs.delete(id);
  }
}, 20 * 60 * 1000).unref();

const STYLE_PROMPT_SUFFIX: Record<BrollStyle, string> = {
  cinematic:
    'cinematic 35mm film still, anamorphic lens bokeh, shallow depth of field, moody volumetric lighting, rich cinema color grading, ultra sharp, photorealistic, no text, no watermarks, no logos',
  realistic:
    'photorealistic DSLR candid photograph, natural daylight, authentic real-world textures, accurate tones, crisp lens sharpness, no text, no watermarks, no logos',
  commercial:
    'high-end commercial advertising hero shot, crisp studio rim lighting, spotless composition, vibrant balanced colors, agency quality, no text, no watermarks, no logos',
  documentary:
    'award-winning documentary photography, authentic atmospheric environment, subtle natural grain, editorial storytelling framing, no text, no watermarks, no logos',
  social:
    'eye-catching viral social media reel shot, vibrant high-contrast modern aesthetic, dynamic framing, crisp energetic lighting, no text, no watermarks, no logos',
};

const VALID_FILENAME_RE = /^[a-f0-9-]{36}\.(mp4|mov|webm|m4v|jpg|jpeg|png|webp|mp3|wav|m4a|aac|ogg)$/i;

function resolveConfinedPath(baseDir: string, filename: string): string | null {
  if (!filename || typeof filename !== 'string') return null;
  const clean = path.basename(filename);
  if (!VALID_FILENAME_RE.test(clean)) return null;
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, clean);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) return null;
  return resolvedTarget;
}

function getSafeMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.mov': 'video/quicktime',
    '.webm': 'video/webm',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.ogg': 'audio/ogg',
  };
  return map[ext] || 'application/octet-stream';
}

function streamMediaWithRanges(req: express.Request, res: express.Response, filePath: string) {
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Media file not found.' });
  }
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const contentType = getSafeMimeType(filePath);
  const range = req.headers.range;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const match = range.match(/^bytes=(\d*)-(\d*)$/);
    if (!match) {
      return res.status(416).end();
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
      res.setHeader('Content-Range', `bytes */${total}`);
      return res.status(416).end();
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.setHeader('Content-Length', String(total));
    fs.createReadStream(filePath).pipe(res);
  }
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === '::1' || norm === '::' || norm.startsWith('fc') || norm.startsWith('fd') || norm.startsWith('fe80')) {
      return true;
    }
    if (norm.startsWith('::ffff:')) {
      return isPrivateIp(norm.slice(7));
    }
  }
  return false;
}

async function assertSafeStockUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS stock media URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHosts = new Set([
    'pixabay.com',
    'cdn.pixabay.com',
    'upload.wikimedia.org',
    'images-assets.nasa.gov',
  ]);
  const isAllowedSubdomain = host.endsWith('.pixabay.com');
  if (!allowedHosts.has(host) && !isAllowedSubdomain) {
    throw new Error('Blocked untrusted media host.');
  }
  const lookups = await dns.lookup(host, { all: true });
  for (const addr of lookups) {
    if (isPrivateIp(addr.address)) {
      throw new Error('Blocked private network address.');
    }
  }
  return parsed;
}

function runCommand(cmd: string, args: string[], onStderr?: (chunk: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderrTail = '';
    proc.stderr.on('data', (buf: Buffer) => {
      const text = buf.toString();
      stderrTail = (stderrTail + text).slice(-4000);
      if (onStderr) onStderr(text);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${cmd} exited with code ${code}: ${stderrTail.slice(-500)}`));
      }
    });
  });
}

interface MediaProbeInfo {
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  fps: number;
}

async function probeMedia(filePath: string): Promise<MediaProbeInfo> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'ffprobe',
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      { shell: false, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    let out = '';
    let errOut = '';
    proc.stdout.on('data', (buf: Buffer) => {
      out += buf.toString();
    });
    proc.stderr.on('data', (buf: Buffer) => {
      errOut += buf.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`ffprobe failed (${code}): ${errOut.slice(0, 200)}`));
      }
      try {
        const parsed = JSON.parse(out) as {
          format?: { duration?: string };
          streams?: Array<{
            codec_type?: string;
            width?: number;
            height?: number;
            avg_frame_rate?: string;
          }>;
        };
        const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
        const hasAudio = Boolean(parsed.streams?.some((s) => s.codec_type === 'audio'));
        let fps = 30;
        if (videoStream?.avg_frame_rate && videoStream.avg_frame_rate.includes('/')) {
          const [num, den] = videoStream.avg_frame_rate.split('/').map(Number);
          if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
            fps = Math.min(60, Math.max(15, Math.round(num / den)));
          }
        }
        resolve({
          duration: Math.max(0.5, Number(parsed.format?.duration) || 0),
          width: videoStream?.width || 1080,
          height: videoStream?.height || 1920,
          hasAudio,
          fps,
        });
      } catch (e) {
        reject(e);
      }
    });
  });
}

function getTargetDimensions(
  aspectRatio: BrollAspectRatio,
  resolution: '1080p' | '4k',
  sourceWidth: number,
  sourceHeight: number
): { width: number; height: number } {
  const is4k = resolution === '4k';
  const ensureEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

  switch (aspectRatio) {
    case '9:16':
      return is4k ? { width: 2160, height: 3840 } : { width: 1080, height: 1920 };
    case '16:9':
      return is4k ? { width: 3840, height: 2160 } : { width: 1920, height: 1080 };
    case '1:1':
      return is4k ? { width: 2160, height: 2160 } : { width: 1080, height: 1080 };
    case '4:5':
      return is4k ? { width: 2160, height: 2700 } : { width: 1080, height: 1350 };
    case 'original':
    default: {
      const ratio = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 9 / 16;
      const targetShort = is4k ? 2160 : 1080;
      if (ratio >= 1) {
        const h = targetShort;
        const w = ensureEven(h * ratio);
        return { width: Math.min(3840, w), height: ensureEven(h) };
      } else {
        const w = targetShort;
        const h = ensureEven(w / ratio);
        return { width: ensureEven(w), height: Math.min(3840, h) };
      }
    }
  }
}

function mapGeminiAspectRatio(ratio: BrollAspectRatio, sourceWidth: number, sourceHeight: number): string {
  if (ratio === '9:16' || ratio === '16:9' || ratio === '1:1' || ratio === '4:5') {
    return ratio;
  }
  const r = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 16 / 9;
  if (r < 0.72) return '9:16';
  if (r < 0.92) return '4:5';
  if (r <= 1.15) return '1:1';
  return '16:9';
}

function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe % 1) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function hexToAssColor(hex: string, alpha = 0): string {
  const clean = (hex || '#FFFFFF').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, 'F').slice(0, 6);
  const r = full.slice(0, 2);
  const g = full.slice(2, 4);
  const b = full.slice(4, 6);
  const aHex = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `&H${aHex}${b}${g}${r}`.toUpperCase();
}

function escapeAssText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\N');
}

interface ExportCaptionInput {
  startTime: number;
  endTime: number;
  text: string;
}

interface ExportStyleInput {
  fontSize?: number;
  textColor?: string;
  outlineColor?: string;
  outlineWidth?: number;
  position?: 'top' | 'center' | 'bottom';
  backgroundEnabled?: boolean;
  backgroundColor?: string;
  backgroundOpacity?: number;
  uppercase?: boolean;
  verticalOffset?: number;
}

function buildAssFileContent(
  captions: ExportCaptionInput[],
  width: number,
  height: number,
  style: ExportStyleInput
): string {
  const scaleFactor = Math.min(width, height) / 1080;
  const fontSize = Math.max(24, Math.round((style.fontSize || 38) * 1.45 * scaleFactor));
  const primary = hexToAssColor(style.textColor || '#FFFFFF', 0);
  const outline = hexToAssColor(style.outlineColor || '#000000', 0);
  const bgAlpha = style.backgroundEnabled ? Math.max(0, 1 - (style.backgroundOpacity ?? 0.6)) : 1;
  const backColor = hexToAssColor(style.backgroundColor || '#000000', bgAlpha);
  const borderStyle = style.backgroundEnabled ? 3 : 1;
  const outlineW = Math.max(1, Math.round((style.outlineWidth ?? 2.5) * 1.3 * scaleFactor));
  const alignment = style.position === 'top' ? 8 : style.position === 'center' ? 5 : 2;
  const baseMarginV =
    style.position === 'center'
      ? 20
      : Math.round(height * ((style.verticalOffset ?? 14) / 100));

  const lines = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,DejaVu Sans,${fontSize},${primary},${primary},${outline},${backColor},-1,0,0,0,100,100,0,0,${borderStyle},${outlineW},1,${alignment},${Math.round(width * 0.06)},${Math.round(width * 0.06)},${Math.max(20, baseMarginV)},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  for (const cap of captions) {
    if (!cap || typeof cap.text !== 'string' || !cap.text.trim()) continue;
    const txt = style.uppercase ? cap.text.trim().toUpperCase() : cap.text.trim();
    lines.push(
      `Dialogue: 0,${formatAssTime(cap.startTime)},${formatAssTime(cap.endTime)},Default,,0,0,0,,${escapeAssText(txt)}`
    );
  }
  return lines.join('\n');
}

function buildZoompanExpression(
  preset: BrollMotionPreset,
  totalFrames: number
): string {
  const denom = Math.max(1, totalFrames);
  switch (preset) {
    case 'zoom-out':
      return `z='if(lte(zoom,1.0),1.16,max(1.0,1.16-0.16*on/${denom}))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    case 'pan-left':
      return `z='1.12':x='(iw-iw/zoom)*(1-on/${denom})':y='ih/2-(ih/zoom/2)'`;
    case 'pan-right':
      return `z='1.12':x='(iw-iw/zoom)*(on/${denom})':y='ih/2-(ih/zoom/2)'`;
    case 'drift':
      return `z='1.06+0.08*on/${denom}':x='(iw-iw/zoom)*(0.25+0.5*on/${denom})':y='(ih-ih/zoom)*(0.4+0.15*on/${denom})'`;
    case 'zoom-in':
    default:
      return `z='min(zoom+0.16/${denom},1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
  }
}

function isImagePath(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
}

function parseFfmpegTimeSeconds(chunk: string): number | null {
  const match = chunk.match(/time=(\d{2}):(\d{2}):(\d{2}\.\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

interface ExportClipPayload {
  id: string;
  startTime: number;
  endTime: number;
  mediaFilename: string;
  mode: BrollDisplayMode;
  transition: BrollTransition;
  transitionDuration: number;
  motionPreset: BrollMotionPreset;
  muted: boolean;
  volume: number;
  pipScale: number;
  opacity: number;
}

interface ExportRequestBody {
  videoId: string;
  aspectRatio?: BrollAspectRatio;
  resolution?: '1080p' | '4k';
  burnCaptions?: boolean;
  captions?: ExportCaptionInput[];
  captionStyle?: ExportStyleInput;
  clips?: ExportClipPayload[];
  music?: {
    filename: string;
    volume?: number;
    loop?: boolean;
  } | null;
}

async function runExportJob(
  job: ExportJobRecord,
  sourceVideo: UploadedVideoRef,
  body: ExportRequestBody
) {
  const tempFiles: string[] = [];
  try {
    job.status = 'preparing';
    job.stage = 'Inspecting source video';
    job.progress = 8;
    job.message = 'Reading resolution, audio tracks, and duration...';

    const probe = await probeMedia(sourceVideo.filePath);
    const totalDuration = Math.max(0.5, probe.duration);
    const aspectRatio: BrollAspectRatio = body.aspectRatio || 'original';
    const resolution: '1080p' | '4k' = body.resolution === '4k' ? '4k' : '1080p';
    const target = getTargetDimensions(aspectRatio, resolution, probe.width, probe.height);
    const fps = Math.min(30, Math.max(24, probe.fps || 30));

    // Resolve and validate all ready B-roll clips
    const clipsInput = Array.isArray(body.clips) ? body.clips : [];
    const validClips: Array<{
      payload: ExportClipPayload;
      filePath: string;
      isImage: boolean;
      start: number;
      end: number;
      duration: number;
      hasAudio: boolean;
    }> = [];

    for (const c of clipsInput) {
      if (!c || typeof c.mediaFilename !== 'string') continue;
      const fp = resolveConfinedPath(BROLL_MEDIA_DIR, c.mediaFilename);
      if (!fp || !fs.existsSync(fp)) continue;
      const start = Math.max(0, Math.min(totalDuration - 0.1, Number(c.startTime) || 0));
      const end = Math.max(start + 0.2, Math.min(totalDuration, Number(c.endTime) || start + 2));
      const isImg = isImagePath(fp);
      let hasAudio = false;
      if (!isImg) {
        try {
          const cp = await probeMedia(fp);
          hasAudio = cp.hasAudio;
        } catch {
          hasAudio = false;
        }
      }
      validClips.push({
        payload: c,
        filePath: fp,
        isImage: isImg,
        start,
        end,
        duration: end - start,
        hasAudio,
      });
    }
    validClips.sort((a, b) => a.start - b.start);

    // Resolve optional background music
    let musicPath: string | null = null;
    if (body.music?.filename) {
      const candidate = resolveConfinedPath(BROLL_MEDIA_DIR, body.music.filename);
      if (candidate && fs.existsSync(candidate)) {
        musicPath = candidate;
      }
    }

    // Prepare ASS captions file if burning captions
    let assPath: string | null = null;
    if (body.burnCaptions && Array.isArray(body.captions) && body.captions.length > 0) {
      assPath = path.join(BROLL_EXPORT_DIR, `${crypto.randomUUID()}.ass`);
      const assText = buildAssFileContent(
        body.captions,
        target.width,
        target.height,
        body.captionStyle || {}
      );
      await fs.promises.writeFile(assPath, assText, 'utf-8');
      tempFiles.push(assPath);
    }

    job.status = 'compositing';
    job.stage = 'Rendering B-roll motion segments';
    job.progress = 18;
    job.message =
      validClips.length > 0
        ? `Preparing ${validClips.length} B-roll clip(s) at ${target.width}×${target.height}...`
        : `Preparing timeline at ${target.width}×${target.height}...`;

    // Pre-render each B-roll clip to a normalized video segment (handles Ken Burns zoompan cleanly!)
    const preparedSegments: Array<{
      segmentPath: string;
      clip: (typeof validClips)[number];
      segW: number;
      segH: number;
    }> = [];

    for (let i = 0; i < validClips.length; i++) {
      const clip = validClips[i];
      const isPip = clip.payload.mode !== 'fullscreen';
      const pipScale = Math.max(0.22, Math.min(0.55, Number(clip.payload.pipScale) || 0.34));
      const segW = isPip
        ? Math.max(2, Math.round((target.width * pipScale) / 2) * 2)
        : target.width;
      const segH = isPip
        ? Math.max(2, Math.round((target.height * pipScale) / 2) * 2)
        : target.height;
      const segPath = path.join(BROLL_EXPORT_DIR, `${crypto.randomUUID()}.mp4`);
      tempFiles.push(segPath);

      const dur = Math.max(0.3, clip.duration);
      const totalFrames = Math.max(10, Math.round(dur * fps));

      job.progress = 18 + Math.round(((i + 0.5) / Math.max(1, validClips.length)) * 28);
      job.message = `Preparing B-roll clip ${i + 1} of ${validClips.length}...`;

      if (clip.isImage) {
        const zpExpr = buildZoompanExpression(clip.payload.motionPreset || 'zoom-in', totalFrames);
        const upW = Math.min(3840, Math.max(segW, Math.round(segW * 1.15)));
        const upH = Math.min(3840, Math.max(segH, Math.round(segH * 1.15)));
        const vf = `scale=${upW}:${upH}:force_original_aspect_ratio=increase,crop=${upW}:${upH},${zpExpr}:d=${totalFrames}:s=${segW}x${segH}:fps=${fps},format=yuv420p`;
        await runCommand('ffmpeg', [
          '-y',
          '-loop',
          '1',
          '-t',
          dur.toFixed(3),
          '-i',
          clip.filePath,
          '-vf',
          vf,
          '-r',
          String(fps),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '21',
          '-an',
          segPath,
        ]);
      } else {
        const vf = `scale=${segW}:${segH}:force_original_aspect_ratio=increase,crop=${segW}:${segH},fps=${fps},format=yuv420p`;
        const args = [
          '-y',
          '-stream_loop',
          '-1',
          '-t',
          dur.toFixed(3),
          '-i',
          clip.filePath,
          '-vf',
          vf,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '21',
          '-an',
          segPath,
        ];
        await runCommand('ffmpeg', args);
      }
      preparedSegments.push({ segmentPath: segPath, clip, segW, segH });
    }

    job.status = 'encoding';
    job.stage = `Encoding final ${resolution.toUpperCase()} MP4`;
    job.progress = 50;
    job.message = 'Compositing original video, B-roll, audio, and captions...';

    const outFilename = `${crypto.randomUUID()}.mp4`;
    const outPath = path.join(BROLL_EXPORT_DIR, outFilename);

    const ffArgs: string[] = ['-y', '-i', sourceVideo.filePath];
    for (const seg of preparedSegments) {
      ffArgs.push('-i', seg.segmentPath);
    }
    const musicInputIdx = musicPath ? 1 + preparedSegments.length : -1;
    if (musicPath) {
      ffArgs.push('-stream_loop', '-1', '-i', musicPath);
    }

    // Track indices for optional unmuted video B-roll audio streams
    const brollAudioInputs: Array<{ inputIdx: number; clip: (typeof validClips)[number] }> = [];
    for (const seg of preparedSegments) {
      if (!seg.clip.isImage && seg.clip.hasAudio && !seg.clip.payload.muted && (seg.clip.payload.volume ?? 0) > 0.01) {
        const idx = 1 + preparedSegments.length + (musicPath ? 1 : 0) + brollAudioInputs.length;
        ffArgs.push('-stream_loop', '-1', '-t', seg.clip.duration.toFixed(3), '-i', seg.clip.filePath);
        brollAudioInputs.push({ inputIdx: idx, clip: seg.clip });
      }
    }

    const filterParts: string[] = [];
    // Base video stream scaled/cropped to target dimensions
    filterParts.push(
      `[0:v]scale=${target.width}:${target.height}:force_original_aspect_ratio=increase,crop=${target.width}:${target.height},fps=${fps},setpts=PTS-STARTPTS,format=yuva420p[base0]`
    );

    let lastV = 'base0';
    for (let i = 0; i < preparedSegments.length; i++) {
      const { clip, segW, segH } = preparedSegments[i];
      const inpIdx = 1 + i;
      const start = clip.start;
      const end = clip.end;
      const dur = Math.max(0.3, end - start);
      const transDur = Math.max(
        0,
        Math.min(dur / 2.2, Number(clip.payload.transitionDuration) || 0.35)
      );
      const opacity = Math.max(0.15, Math.min(1, Number(clip.payload.opacity) || 1));
      const nextV = `ov${i + 1}`;
      const prepLabel = `br${i}`;

      let brChain = `[${inpIdx}:v]format=yuva420p`;
      if (opacity < 0.99) {
        brChain += `,colorchannelmixer=aa=${opacity.toFixed(2)}`;
      }
      if (clip.payload.transition === 'crossfade' && transDur > 0.05) {
        const fadeOutStart = Math.max(0, dur - transDur);
        brChain += `,fade=t=in:st=0:d=${transDur.toFixed(3)}:alpha=1,fade=t=out:st=${fadeOutStart.toFixed(3)}:d=${transDur.toFixed(3)}:alpha=1`;
      } else if (clip.payload.transition === 'fade-black' && transDur > 0.05) {
        const fadeOutStart = Math.max(0, dur - transDur);
        brChain += `,fade=t=in:st=0:d=${transDur.toFixed(3)},fade=t=out:st=${fadeOutStart.toFixed(3)}:d=${transDur.toFixed(3)}`;
      } else if (clip.payload.transition === 'zoom' && transDur > 0.05) {
        const fadeOutStart = Math.max(0, dur - transDur);
        brChain += `,fade=t=in:st=0:d=${transDur.toFixed(3)}:alpha=1,fade=t=out:st=${fadeOutStart.toFixed(3)}:d=${transDur.toFixed(3)}:alpha=1`;
      }
      brChain += `,setpts=PTS+${start.toFixed(3)}/TB[${prepLabel}]`;
      filterParts.push(brChain);

      const margin = Math.round(Math.min(target.width, target.height) * 0.045);
      let xExpr = '0';
      let yExpr = '0';
      switch (clip.payload.mode) {
        case 'pip-br':
          xExpr = String(target.width - segW - margin);
          yExpr = String(target.height - segH - Math.round(target.height * 0.14));
          break;
        case 'pip-bl':
          xExpr = String(margin);
          yExpr = String(target.height - segH - Math.round(target.height * 0.14));
          break;
        case 'pip-tr':
          xExpr = String(target.width - segW - margin);
          yExpr = String(margin + Math.round(target.height * 0.05));
          break;
        case 'pip-tl':
          xExpr = String(margin);
          yExpr = String(margin + Math.round(target.height * 0.05));
          break;
        case 'fullscreen':
        default:
          if (clip.payload.transition === 'slide' && transDur > 0.05) {
            xExpr = `if(lt(t\\,${(start + transDur).toFixed(3)})\\,${target.width}*(1-(t-${start.toFixed(3)})/${transDur.toFixed(3)})\\,0)`;
          } else {
            xExpr = '0';
          }
          yExpr = '0';
          break;
      }

      filterParts.push(
        `[${lastV}][${prepLabel}]overlay=x=${xExpr}:y=${yExpr}:eof_action=pass:enable='between(t,${start.toFixed(3)},${end.toFixed(3)})'[${nextV}]`
      );
      lastV = nextV;
    }

    // Optional ASS captions burn-in on top of composited video
    if (assPath) {
      const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      filterParts.push(`[${lastV}]ass='${escapedAss}',format=yuv420p[vout]`);
    } else {
      filterParts.push(`[${lastV}]format=yuv420p[vout]`);
    }

    // Audio mixing: Original video audio + optional background music + optional unmuted B-roll audio
    const audioMixLabels: string[] = [];
    if (probe.hasAudio) {
      filterParts.push(`[0:a]aresample=48000,aformat=channel_layouts=stereo[aorig]`);
      audioMixLabels.push('[aorig]');
    }
    if (musicInputIdx >= 0 && body.music) {
      const musVol = Math.max(0.02, Math.min(1, Number(body.music.volume) || 0.2));
      const fadeStart = Math.max(0, totalDuration - 1.5);
      filterParts.push(
        `[${musicInputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${totalDuration.toFixed(3)},volume=${musVol.toFixed(2)},afade=t=out:st=${fadeStart.toFixed(3)}:d=1.5[amus]`
      );
      audioMixLabels.push('[amus]');
    }
    for (let i = 0; i < brollAudioInputs.length; i++) {
      const ba = brollAudioInputs[i];
      const vol = Math.max(0.05, Math.min(1, Number(ba.clip.payload.volume) || 0.35));
      const delayMs = Math.max(0, Math.round(ba.clip.start * 1000));
      filterParts.push(
        `[${ba.inputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${vol.toFixed(2)},adelay=${delayMs}|${delayMs}[abra${i}]`
      );
      audioMixLabels.push(`[abra${i}]`);
    }

    let finalAudioLabel: string | null = null;
    if (audioMixLabels.length === 1) {
      finalAudioLabel = audioMixLabels[0];
    } else if (audioMixLabels.length > 1) {
      filterParts.push(
        `${audioMixLabels.join('')}amix=inputs=${audioMixLabels.length}:duration=first:dropout_transition=2:normalize=0[aout]`
      );
      finalAudioLabel = '[aout]';
    }

    ffArgs.push('-filter_complex', filterParts.join(';'));
    ffArgs.push('-map', '[vout]');
    if (finalAudioLabel) {
      ffArgs.push('-map', finalAudioLabel, '-c:a', 'aac', '-b:a', '192k');
    } else {
      ffArgs.push('-an');
    }

    const crf = resolution === '4k' ? '22' : '20';
    ffArgs.push(
      '-t',
      totalDuration.toFixed(3),
      '-c:v',
      'libx264',
      '-preset',
      resolution === '4k' ? 'veryfast' : 'fast',
      '-crf',
      crf,
      '-movflags',
      '+faststart',
      '-pix_fmt',
      'yuv420p',
      outPath
    );

    await runCommand('ffmpeg', ffArgs, (stderrChunk) => {
      const t = parseFfmpegTimeSeconds(stderrChunk);
      if (t !== null && totalDuration > 0) {
        const pct = Math.min(97, 50 + Math.round((t / totalDuration) * 47));
        if (pct > job.progress) {
          job.progress = pct;
          job.message = `Encoding ${t.toFixed(1)}s / ${totalDuration.toFixed(1)}s...`;
        }
      }
    });

    const stat = await fs.promises.stat(outPath);
    exportFileOwners.set(outFilename, job.ownerUid);
    const signedToken = signMediaToken(outFilename, job.ownerUid);
    job.status = 'done';
    job.progress = 100;
    job.stage = 'Export ready';
    job.message = `${resolution.toUpperCase()} MP4 export complete (${(stat.size / (1024 * 1024)).toFixed(1)} MB)`;
    job.filename = outFilename;
    job.sizeBytes = stat.size;
    job.downloadUrl = `/api/broll/exports/${outFilename}?token=${encodeURIComponent(signedToken)}`;
  } catch (err: unknown) {
    console.error('B-roll FFmpeg export failed:', err);
    job.status = 'error';
    job.stage = 'Export failed';
    job.error = err instanceof Error ? err.message : 'Unable to encode video with FFmpeg.';
    job.message = job.error;
  } finally {
    for (const f of tempFiles) {
      fs.promises.unlink(f).catch(() => {});
    }
  }
}

export function createBrollRouter(deps: BrollRouterDeps): express.Router {
  const router = express.Router();

  const brollClipUpload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(BROLL_MEDIA_DIR, { recursive: true });
        cb(null, BROLL_MEDIA_DIR);
      },
      filename: (_req, file, cb) => {
        const rawExt = path.extname(file.originalname).toLowerCase();
        const allowed = ['.mp4', '.mov', '.webm', '.m4v', '.jpg', '.jpeg', '.png', '.webp'];
        const ext = allowed.includes(rawExt) ? rawExt : '.mp4';
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const allowed = ['.mp4', '.mov', '.webm', '.m4v', '.jpg', '.jpeg', '.png', '.webp'];
      if (
        file.mimetype.startsWith('video/') ||
        file.mimetype.startsWith('image/') ||
        allowed.includes(ext)
      ) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported B-roll file type. Upload MP4, MOV, WebM, JPG, PNG, or WebP.'));
      }
    },
  });

  const musicUpload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(BROLL_MEDIA_DIR, { recursive: true });
        cb(null, BROLL_MEDIA_DIR);
      },
      filename: (_req, file, cb) => {
        const rawExt = path.extname(file.originalname).toLowerCase();
        const allowed = ['.mp3', '.wav', '.m4a', '.aac', '.ogg'];
        const ext = allowed.includes(rawExt) ? rawExt : '.mp3';
        cb(null, `${crypto.randomUUID()}${ext}`);
      },
    }),
    limits: { fileSize: 35 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const allowed = ['.mp3', '.wav', '.m4a', '.aac', '.ogg'];
      if (file.mimetype.startsWith('audio/') || allowed.includes(ext)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported audio format. Upload MP3, WAV, M4A, AAC, or OGG.'));
      }
    },
  });

  const aiRateLimiter = createRateLimiter({
    name: 'broll-ai',
    windowMs: 60 * 1000,
    max: 12,
  });
  const uploadRateLimiter = createRateLimiter({
    name: 'broll-upload',
    windowMs: 60 * 1000,
    max: 25,
  });
  const stockRateLimiter = createRateLimiter({
    name: 'broll-stock',
    windowMs: 60 * 1000,
    max: 30,
  });
  const exportRateLimiter = createRateLimiter({
    name: 'broll-export',
    windowMs: 60 * 1000,
    max: 6,
  });

  // 1) AI Video Analysis using Gemini Interactions API (gemini-helium)
  router.post('/analyze', requireAuth, aiRateLimiter, async (req, res) => {
    try {
      const {
        videoId,
        videoDuration,
        preferredStyle = 'cinematic',
        captions = [],
        maxSuggestions = 6,
      } = req.body ?? {};

      if (!videoId || typeof videoId !== 'string') {
        return res.status(400).json({ error: 'videoId is required for AI video analysis.' });
      }
      const record = deps.getVideoRecord(videoId);
      if (!record) {
        return res.status(404).json({
          error: 'Uploaded video not found on server. Please re-upload your video and try again.',
        });
      }
      if (record.ownerUid !== req.user?.uid && !req.user?.isOwner) {
        return res.status(403).json({ error: 'You do not have permission to analyze this video.' });
      }

      const ai = deps.getGeminiClient();
      const mediaFile = await deps.ensureGeminiActiveFile(ai, record);
      const safeDuration = Number(videoDuration) > 0 ? Number(videoDuration) : 30;
      const styleSafe: BrollStyle =
        preferredStyle in STYLE_PROMPT_SUFFIX ? (preferredStyle as BrollStyle) : 'cinematic';
      const targetCount = Math.max(
        2,
        Math.min(12, Number(maxSuggestions) || Math.min(8, Math.max(3, Math.round(safeDuration / 7))))
      );

      const captionsSummary =
        Array.isArray(captions) && captions.length > 0
          ? `\n\nExisting synced transcript:\n${captions
              .slice(0, 60)
              .map(
                (c: { startTime?: number; endTime?: number; text?: string }) =>
                  `[${Number(c.startTime || 0).toFixed(1)}s-${Number(c.endTime || 0).toFixed(1)}s] ${String(c.text || '').trim()}`
              )
              .join('\n')}`
          : '';

      const prompt = [
        `You are a senior film editor and AI B-roll supervisor. Watch and analyze the entire uploaded video carefully (duration approximately ${safeDuration.toFixed(1)} seconds).`,
        'Understand the spoken dialogue (Hindi, Hinglish, English, Gujarati, or any language), meaning of each sentence, visible scenes, objects, people, actions, pacing, and emotional tone.',
        `Design ${targetCount} high-impact, story-driven B-roll placements across the timeline (between 0.5s and ${Math.max(1.5, safeDuration - 0.5).toFixed(1)}s).`,
        'STRICT RULES:',
        '- Every single B-roll suggestion MUST directly illustrate what is being said or felt at that exact timestamp. Never suggest random or generic footage.',
        '- Never overlap two B-roll placements.',
        '- Keep each B-roll clip between 1.8 and 5.5 seconds depending on natural sentence pacing.',
        '- Write vivid, concrete, camera-ready visualPrompt descriptions (subjects, environment, lighting, framing, mood, lens) with ZERO text/watermarks.',
        '- For each suggestion, also provide a concrete 2-4 word stockQuery optimised for stock video search (e.g., "person laptop night", "coffee notebook desk", "city skyline sunset", "ocean waves aerial") — avoid abstract words like "hook" or "gap".',
        `- Default visual style bias: "${styleSafe}".`,
        '- Mix "fullscreen" (for strong visual storytelling moments) and "pip-br"/"pip-tr" (when the speaker face/reaction should stay visible).',
        captionsSummary,
      ].join('\n');

      const candidateModels = ['gemini-helium', 'gemini-3.5-flash-lite'];

      let lastError: unknown = null;
      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;

      for (const modelId of candidateModels) {
        let attempt = 0;
        const maxAttempts = 2;
        let modelSuccess = false;

        while (attempt < maxAttempts && !modelSuccess) {
          attempt++;
          try {
            interaction = await ai.interactions.create({
              model: modelId,
              store: false,
              input: [
                {
                  type: 'video',
                  uri: mediaFile.uri,
                  mime_type: mediaFile.mimeType,
                },
                {
                  type: 'text',
                  text: prompt,
                },
              ],
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    videoSummary: { type: 'string' },
                    dominantMood: { type: 'string' },
                    detectedThemes: { type: 'array', items: { type: 'string' } },
                    detectedObjects: { type: 'array', items: { type: 'string' } },
                    detectedActions: { type: 'array', items: { type: 'string' } },
                    sceneCount: { type: 'integer' },
                    suggestions: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          startTime: { type: 'number' },
                          endTime: { type: 'number' },
                          topic: { type: 'string' },
                          category: { type: 'string' },
                          dialogueExcerpt: { type: 'string' },
                          sceneDescription: { type: 'string' },
                          reason: { type: 'string' },
                          visualPrompt: { type: 'string' },
                          stockQuery: { type: 'string' },
                          suggestedStyle: {
                            type: 'string',
                            enum: ['cinematic', 'realistic', 'commercial', 'documentary', 'social'],
                          },
                          suggestedMode: {
                            type: 'string',
                            enum: ['fullscreen', 'pip-br', 'pip-bl', 'pip-tr', 'pip-tl'],
                          },
                          suggestedTransition: {
                            type: 'string',
                            enum: ['crossfade', 'fade-black', 'zoom', 'slide', 'cut'],
                          },
                          motionPreset: {
                            type: 'string',
                            enum: ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift'],
                          },
                        },
                        required: [
                          'startTime',
                          'endTime',
                          'topic',
                          'category',
                          'dialogueExcerpt',
                          'sceneDescription',
                          'reason',
                          'visualPrompt',
                          'stockQuery',
                          'suggestedStyle',
                          'suggestedMode',
                          'suggestedTransition',
                          'motionPreset',
                        ],
                      },
                    },
                  },
                  required: [
                    'videoSummary',
                    'dominantMood',
                    'detectedThemes',
                    'detectedObjects',
                    'detectedActions',
                    'sceneCount',
                    'suggestions',
                  ],
                },
              },
            });
            modelSuccess = true;
          } catch (err: unknown) {
            lastError = err;
            const errStr = String(err);
            const isRateLimit = errStr.includes('429') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('rate limit');
            if (isRateLimit && attempt < maxAttempts) {
              const backoffMs = Math.pow(2, attempt) * 1200 + Math.random() * 500;
              await new Promise((resolve) => setTimeout(resolve, backoffMs));
              continue;
            }
            break; // Move to next model if non-retryable or max attempts reached for this model
          }
        }

        if (modelSuccess && interaction) break;
      }

      if (!interaction || !interaction.output_text) {
        const rawMsg =
          lastError instanceof Error ? lastError.message : String(lastError || 'Unknown error');
        const lower = rawMsg.toLowerCase();
        if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit') || lower.includes('quota')) {
          return res.status(429).json({
            error: `AI video analysis quota/rate limit reached. Please wait 30 seconds and try again. (${rawMsg})`,
          });
        }
        if (lower.includes('401') || lower.includes('403') || lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('unauthenticated')) {
          return res.status(403).json({
            error: `Gemini API key permission or billing issue. Check your key in Settings > Secrets. (${rawMsg})`,
          });
        }
        return res.status(502).json({
          error: `Video analysis failed on Gemini models: ${rawMsg}`,
        });
      }

      const rawText = (interaction.output_text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'Gemini returned an empty analysis response. Please try again.',
        });
      }

      const unfenced = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      let parsed: {
        videoSummary?: string;
        dominantMood?: string;
        detectedThemes?: string[];
        detectedObjects?: string[];
        detectedActions?: string[];
        sceneCount?: number;
        suggestions?: Array<Record<string, unknown>>;
      };
      try {
        parsed = JSON.parse(unfenced);
      } catch {
        const firstBrace = unfenced.indexOf('{');
        const lastBrace = unfenced.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
          parsed = JSON.parse(unfenced.slice(firstBrace, lastBrace + 1));
        } else {
          return res.status(502).json({
            error: 'AI returned an unreadable analysis format. Please try analyzing again.',
          });
        }
      }

      const rawSuggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
      // Clamp & de-overlap suggestions cleanly
      const cleaned = rawSuggestions
        .map((s) => {
          const start = Math.max(0, Math.min(safeDuration - 1, Number(s.startTime) || 0));
          const end = Math.max(
            start + 1.2,
            Math.min(safeDuration, Number(s.endTime) || start + 2.8)
          );
          return {
            startTime: Number(start.toFixed(2)),
            endTime: Number(end.toFixed(2)),
            topic: String(s.topic || 'Visual Cutaway').trim(),
            category: String(s.category || 'Story').trim(),
            dialogueExcerpt: String(s.dialogueExcerpt || '').trim(),
            sceneDescription: String(s.sceneDescription || '').trim(),
            reason: String(s.reason || 'Enhances storytelling at this beat').trim(),
            visualPrompt: String(s.visualPrompt || s.sceneDescription || s.topic || '').trim(),
            stockQuery: String(s.stockQuery || s.topic || '')
              .replace(/[^a-zA-Z0-9\s]/g, ' ')
              .trim()
              .split(/\s+/)
              .slice(0, 4)
              .join(' '),
            suggestedStyle: (['cinematic', 'realistic', 'commercial', 'documentary', 'social'].includes(
              String(s.suggestedStyle)
            )
              ? String(s.suggestedStyle)
              : styleSafe) as BrollStyle,
            suggestedMode: (['fullscreen', 'pip-br', 'pip-bl', 'pip-tr', 'pip-tl'].includes(
              String(s.suggestedMode)
            )
              ? String(s.suggestedMode)
              : 'fullscreen') as BrollDisplayMode,
            suggestedTransition: (['crossfade', 'fade-black', 'zoom', 'slide', 'cut'].includes(
              String(s.suggestedTransition)
            )
              ? String(s.suggestedTransition)
              : 'crossfade') as BrollTransition,
            motionPreset: (['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift'].includes(
              String(s.motionPreset)
            )
              ? String(s.motionPreset)
              : 'zoom-in') as BrollMotionPreset,
          };
        })
        .sort((a, b) => a.startTime - b.startTime);

      const nonOverlapping: typeof cleaned = [];
      let prevEnd = 0;
      for (const item of cleaned) {
        const start = Math.max(prevEnd + 0.15, item.startTime);
        if (start + 1.0 > safeDuration) continue;
        const end = Math.min(safeDuration, Math.max(start + 1.2, item.endTime));
        nonOverlapping.push({
          ...item,
          startTime: Number(start.toFixed(2)),
          endTime: Number(end.toFixed(2)),
        });
        prevEnd = end;
      }

      serverMetrics.brollAnalyzed++;
      return res.json({
        analysis: {
          videoSummary: String(parsed.videoSummary || 'Video analyzed successfully.'),
          dominantMood: String(parsed.dominantMood || 'Cinematic'),
          detectedThemes: Array.isArray(parsed.detectedThemes)
            ? parsed.detectedThemes.map(String).slice(0, 8)
            : [],
          detectedObjects: Array.isArray(parsed.detectedObjects)
            ? parsed.detectedObjects.map(String).slice(0, 10)
            : [],
          detectedActions: Array.isArray(parsed.detectedActions)
            ? parsed.detectedActions.map(String).slice(0, 10)
            : [],
          sceneCount: Number(parsed.sceneCount) || Math.max(1, nonOverlapping.length),
          analyzedAt: new Date().toISOString(),
          suggestions: nonOverlapping,
        },
      });
    } catch (err: unknown) {
      console.error('B-roll analyze error:', err);
      const message =
        err instanceof Error ? err.message : 'Failed to analyze video for B-roll suggestions.';
      return res.status(500).json({ error: message });
    }
  });

  // 2) Real AI B-Roll Visual Generation (gemini-3.1-flash-lite-image + Ken Burns motion)
  router.post('/generate-image', requireAuth, aiRateLimiter, async (req, res) => {
    try {
      const {
        prompt,
        style = 'cinematic',
        aspectRatio = 'original',
        sourceWidth = 1080,
        sourceHeight = 1920,
      } = req.body ?? {};

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'A visual prompt is required to generate B-roll.' });
      }
      const styleSafe: BrollStyle =
        style in STYLE_PROMPT_SUFFIX ? (style as BrollStyle) : 'cinematic';
      const geminiRatio = mapGeminiAspectRatio(
        aspectRatio as BrollAspectRatio,
        Number(sourceWidth) || 1080,
        Number(sourceHeight) || 1920
      );

      const fullPrompt = `${prompt.trim()}. ${STYLE_PROMPT_SUFFIX[styleSafe]}`;
      const ai = deps.getGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-3.1-flash-lite-image',
        store: false,
        input: fullPrompt,
        response_format: {
          type: 'image',
          aspect_ratio: geminiRatio,
        },
      });

      const img = interaction.output_image;
      if (!img?.data) {
        throw new Error(
          `Image model did not return visual data (status: ${interaction.status ?? 'unknown'}).`
        );
      }

      const mimeType = img.mime_type || 'image/png';
      const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? '.jpg' : '.png';
      const filename = `${crypto.randomUUID()}${ext}`;
      const filePath = path.join(BROLL_MEDIA_DIR, filename);
      const buffer = Buffer.from(img.data, 'base64');
      await fs.promises.writeFile(filePath, buffer);
      const ownerUid = req.user!.uid;
      mediaOwners.set(filename, ownerUid);
      serverMetrics.brollImagesGenerated++;
      const signedToken = signMediaToken(filename, ownerUid);

      return res.json({
        mediaUrl: `/api/broll/media/${filename}?token=${encodeURIComponent(signedToken)}`,
        mediaFilename: filename,
        mediaMimeType: mimeType,
        sourceType: 'ai-motion',
        sizeBytes: buffer.length,
      });
    } catch (err: unknown) {
      console.error('B-roll generate-image error:', err);
      return res.status(402).json({
        error: 'AI Image Generation is unavailable on the current free tier.',
      });
    }
  });

  // 3) Manual / Replacement B-Roll clip upload
  router.post('/upload-clip', requireAuth, uploadRateLimiter, (req, res) => {
    brollClipUpload.single('clip')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'B-roll clip exceeds 100 MB limit.' });
        }
        return res
          .status(400)
          .json({ error: err instanceof Error ? err.message : 'Failed to upload B-roll clip.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No B-roll file provided.' });
      }
      const filename = path.basename(req.file.path);
      const ownerUid = req.user!.uid;
      mediaOwners.set(filename, ownerUid);
      const signedToken = signMediaToken(filename, ownerUid);
      const isImg = isImagePath(req.file.path);
      return res.json({
        mediaUrl: `/api/broll/media/${filename}?token=${encodeURIComponent(signedToken)}`,
        mediaFilename: filename,
        mediaMimeType: getSafeMimeType(req.file.path),
        sourceType: isImg ? 'uploaded-image' : 'uploaded-video',
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
      });
    });
  });

  // 4) Background music upload
  router.post('/upload-music', requireAuth, uploadRateLimiter, (req, res) => {
    musicUpload.single('music')(req, res, async (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: 'Music file exceeds 35 MB limit.' });
        }
        return res
          .status(400)
          .json({ error: err instanceof Error ? err.message : 'Failed to upload music file.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No audio file provided.' });
      }
      const filename = path.basename(req.file.path);
      const ownerUid = req.user!.uid;
      mediaOwners.set(filename, ownerUid);
      const signedToken = signMediaToken(filename, ownerUid);
      let duration = 0;
      try {
        const probe = await probeMedia(req.file.path);
        duration = probe.duration;
      } catch {
        duration = 0;
      }
      return res.json({
        url: `/api/broll/media/${filename}?token=${encodeURIComponent(signedToken)}`,
        filename,
        mimeType: getSafeMimeType(req.file.path),
        name: req.file.originalname,
        duration,
      });
    });
  });

  // 5) Stream B-roll media safely with Range support & ownership verification
  router.get('/media/:filename', async (req, res) => {
    const cleanName = path.basename(req.params.filename || '');
    const filePath = resolveConfinedPath(BROLL_MEDIA_DIR, cleanName);
    if (!filePath) {
      return res.status(400).json({ error: 'Invalid media filename.' });
    }
    const authCheck = await authorizeMediaRequest(req, cleanName, mediaOwners.get(cleanName));
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    return streamMediaWithRanges(req, res, filePath);
  });

  // 6) Free multi-provider stock video search (optional Pixabay + keyless Wikimedia Commons + keyless NASA)
  interface NormalizedStockVideo {
    id: string;
    title: string;
    author: string;
    duration: number;
    width: number;
    height: number;
    thumbnailUrl: string;
    previewUrl: string;
    downloadUrl: string;
    pageUrl: string;
    provider: 'pixabay' | 'wikimedia' | 'nasa';
    license: string;
  }

  async function searchPixabayVideos(query: string, perPage: number): Promise<NormalizedStockVideo[]> {
    const apiKey = (process.env.PIXABAY_API_KEY || '').trim();
    if (!apiKey) return [];
    const url = new URL('https://pixabay.com/api/videos/');
    url.searchParams.set('key', apiKey);
    url.searchParams.set('q', query.trim().slice(0, 100));
    url.searchParams.set('per_page', String(Math.max(3, Math.min(12, perPage))));
    url.searchParams.set('safesearch', 'true');

    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      hits?: Array<{
        id: number;
        tags?: string;
        duration?: number;
        user?: string;
        pageURL?: string;
        videos?: {
          large?: { url?: string; width?: number; height?: number; thumbnail?: string };
          medium?: { url?: string; width?: number; height?: number; thumbnail?: string };
          small?: { url?: string; width?: number; height?: number; thumbnail?: string };
        };
      }>;
    };

    const out: NormalizedStockVideo[] = [];
    for (const hit of data.hits || []) {
      const best = hit.videos?.medium?.url
        ? hit.videos.medium
        : hit.videos?.large?.url
        ? hit.videos.large
        : hit.videos?.small;
      const preview = hit.videos?.small?.url ? hit.videos.small : best;
      if (!best?.url) continue;
      out.push({
        id: `pixabay-${hit.id}`,
        title: (hit.tags || query).split(',')[0].trim().slice(0, 42),
        author: hit.user || 'Pixabay Creator',
        duration: hit.duration || 8,
        width: best.width || 1280,
        height: best.height || 720,
        thumbnailUrl: best.thumbnail || preview?.thumbnail || '',
        previewUrl: (preview?.url || best.url).replace(/^http:\/\//i, 'https://'),
        downloadUrl: best.url.replace(/^http:\/\//i, 'https://'),
        pageUrl: hit.pageURL || 'https://pixabay.com/videos/',
        provider: 'pixabay',
        license: 'Pixabay Free License',
      });
    }
    return out;
  }

  async function searchWikimediaVideos(query: string, perPage: number): Promise<NormalizedStockVideo[]> {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrsearch', `filetype:video ${query.trim().slice(0, 80)}`);
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrlimit', String(Math.max(4, Math.min(10, perPage))));
    url.searchParams.set('prop', 'videoinfo');
    url.searchParams.set('viprop', 'url|size|mime|derivatives|extmetadata');
    url.searchParams.set('format', 'json');

    const res = await fetch(url, {
      headers: { 'User-Agent': 'CineCaptionAI/1.0 (https://cinecaption.app)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      error?: unknown;
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title?: string;
            videoinfo?: Array<{
              url?: string;
              size?: number;
              width?: number;
              height?: number;
              duration?: number;
              mime?: string;
              descriptionurl?: string;
              derivatives?: Array<{
                src?: string;
                type?: string;
                width?: number;
                height?: number;
              }>;
              extmetadata?: {
                Artist?: { value?: string };
                LicenseShortName?: { value?: string };
              };
            }>;
          }
        >;
      };
    };

    if (data.error || !data.query?.pages) return [];

    const out: NormalizedStockVideo[] = [];
    for (const page of Object.values(data.query.pages)) {
      const vi = page.videoinfo?.[0];
      if (!vi) continue;
      const derivs = (vi.derivatives || []).filter(
        (d) =>
          d.src &&
          typeof d.src === 'string' &&
          (d.type?.includes('webm') || d.type?.includes('mp4') || /\.webm$|\.mp4$/i.test(d.src))
      );
      const bestDeriv =
        derivs.find((d) => (d.height || 0) >= 360 && (d.height || 0) <= 720 && d.type?.includes('mp4')) ||
        derivs.find((d) => (d.height || 0) >= 360 && (d.height || 0) <= 720) ||
        derivs.find((d) => (d.height || 0) >= 480 && (d.height || 0) <= 1080) ||
        derivs.find((d) => d.type?.includes('mp4')) ||
        derivs[0];
      const playableUrl = (bestDeriv?.src || (vi.mime?.includes('webm') || vi.mime?.includes('mp4') ? vi.url : '') || '').replace(
        /^http:\/\//i,
        'https://'
      );
      if (!playableUrl || !playableUrl.startsWith('https://upload.wikimedia.org/')) continue;
      const previewDeriv = derivs.find((d) => (d.height || 0) <= 480) || bestDeriv;
      const previewUrl = (previewDeriv?.src || playableUrl).replace(/^http:\/\//i, 'https://');
      const rawTitle = (page.title || query).replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
      const artistRaw = vi.extmetadata?.Artist?.value || 'Wikimedia Commons';
      const author = artistRaw.replace(/<[^>]*>/g, '').trim().slice(0, 40) || 'Wikimedia Commons';

      out.push({
        id: `wikimedia-${page.pageid}`,
        title: rawTitle.slice(0, 48),
        author,
        duration: Math.max(1, Math.round(vi.duration || 10)),
        width: bestDeriv?.width || vi.width || 1280,
        height: bestDeriv?.height || vi.height || 720,
        thumbnailUrl: '',
        previewUrl,
        downloadUrl: playableUrl,
        pageUrl: vi.descriptionurl || 'https://commons.wikimedia.org/',
        provider: 'wikimedia',
        license: vi.extmetadata?.LicenseShortName?.value || 'Creative Commons',
      });
    }
    return out;
  }

  async function searchNasaVideos(query: string, perPage: number): Promise<NormalizedStockVideo[]> {
    const url = new URL('https://images-api.nasa.gov/search');
    url.searchParams.set('q', query.trim().slice(0, 80));
    url.searchParams.set('media_type', 'video');
    url.searchParams.set('page_size', String(Math.max(3, Math.min(8, perPage))));

    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      collection?: {
        items?: Array<{
          href?: string;
          data?: Array<{
            nasa_id?: string;
            title?: string;
            center?: string;
          }>;
          links?: Array<{ href?: string; rel?: string; render?: string }>;
        }>;
      };
    };

    const items = (data.collection?.items || []).slice(0, Math.min(6, perPage));
    const resolved = await Promise.all(
      items.map(async (item): Promise<NormalizedStockVideo | null> => {
        const meta = item.data?.[0];
        if (!meta?.nasa_id || !item.href) return null;
        const collectionUrl = item.href.replace(/^http:\/\//i, 'https://');
        if (!collectionUrl.startsWith('https://images-assets.nasa.gov/')) return null;
        try {
          const colRes = await fetch(collectionUrl, { signal: AbortSignal.timeout(5000) });
          if (!colRes.ok) return null;
          const assets = (await colRes.json()) as unknown[];
          const mp4s = assets
            .filter((u): u is string => typeof u === 'string' && /\.mp4$/i.test(u))
            .map((u) => u.replace(/^http:\/\//i, 'https://'))
            .filter((u) => u.startsWith('https://images-assets.nasa.gov/'));
          if (mp4s.length === 0) return null;
          const medium =
            mp4s.find((u) => u.includes('~medium.mp4')) ||
            mp4s.find((u) => u.includes('~small.mp4')) ||
            mp4s.find((u) => u.includes('~preview.mp4')) ||
            mp4s[0];
          const mobile =
            mp4s.find((u) => u.includes('~mobile.mp4')) ||
            mp4s.find((u) => u.includes('~small.mp4')) ||
            medium;
          const thumb =
            item.links?.find((l) => l.rel === 'preview' && l.href)?.href?.replace(/^http:\/\//i, 'https://') ||
            '';
          return {
            id: `nasa-${meta.nasa_id}`,
            title: (meta.title || query).slice(0, 48),
            author: meta.center ? `NASA ${meta.center}` : 'NASA Archive',
            duration: 12,
            width: 1280,
            height: 720,
            thumbnailUrl: thumb,
            previewUrl: mobile,
            downloadUrl: medium,
            pageUrl: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}`,
            provider: 'nasa',
            license: 'Public Domain (NASA)',
          };
        } catch {
          return null;
        }
      })
    );
    return resolved.filter((x): x is NormalizedStockVideo => x !== null);
  }

  router.get('/stock/status', requireAuth, (_req, res) => {
    const pixabayConfigured = Boolean(process.env.PIXABAY_API_KEY && process.env.PIXABAY_API_KEY.trim());
    const providers: Array<'pixabay' | 'wikimedia' | 'nasa'> = pixabayConfigured
      ? ['pixabay', 'wikimedia', 'nasa']
      : ['wikimedia', 'nasa'];
    return res.json({
      available: true,
      pixabayConfigured,
      providers,
    });
  });

  router.post('/stock/search', requireAuth, stockRateLimiter, async (req, res) => {
    try {
      const { query, provider = 'auto', perPage = 10 } = req.body ?? {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'Search query is required.' });
      }

      const rawQ = query.trim();
      const pixabayConfigured = Boolean(process.env.PIXABAY_API_KEY && process.env.PIXABAY_API_KEY.trim());
      const safeProvider = ['auto', 'pixabay', 'wikimedia', 'nasa'].includes(provider)
        ? (provider as 'auto' | 'pixabay' | 'wikimedia' | 'nasa')
        : 'auto';

      // Build fallback query variants (e.g. "person laptop night" -> ["person laptop night", "laptop night", "person", "nature", "city"])
      const cleanWords = rawQ
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2);

      const queriesToTry: string[] = [rawQ];
      if (cleanWords.length >= 2) {
        queriesToTry.push(cleanWords.slice(0, 2).join(' '));
        queriesToTry.push(cleanWords[cleanWords.length - 1]);
      }
      // Broad generic fallbacks if specific query is obscure
      queriesToTry.push('nature', 'city', 'technology', 'travel');

      const uniqueQueries = Array.from(new Set(queriesToTry)).slice(0, 4);
      const count = Math.max(4, Math.min(12, Number(perPage) || 10));

      let merged: NormalizedStockVideo[] = [];
      const seen = new Set<string>();

      for (const q of uniqueQueries) {
        if (merged.length >= count) break;
        const tasks: Array<Promise<NormalizedStockVideo[]>> = [];
        if (safeProvider === 'pixabay' || (safeProvider === 'auto' && pixabayConfigured)) {
          tasks.push(searchPixabayVideos(q, count).catch(() => []));
        }
        if (safeProvider === 'wikimedia' || safeProvider === 'auto') {
          tasks.push(searchWikimediaVideos(q, Math.max(3, Math.round(count / 2))).catch(() => []));
        }
        if (safeProvider === 'nasa' || safeProvider === 'auto') {
          tasks.push(searchNasaVideos(q, Math.max(2, Math.round(count / 3))).catch(() => []));
        }

        const batches = await Promise.all(tasks);
        for (const batch of batches) {
          for (const item of batch) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
        }
      }

      if (merged.length === 0) {
        return res.json({
          available: true,
          pixabayConfigured,
          results: [],
          error: 'No stock videos found for this query. Try a general topic like "nature", "city", or "technology".',
        });
      }

      return res.json({
        available: true,
        pixabayConfigured,
        results: merged.slice(0, 12),
      });
    } catch (err: unknown) {
      console.error('Stock search error:', err);
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Stock video search failed.',
      });
    }
  });

  router.post('/stock/import', requireAuth, stockRateLimiter, async (req, res) => {
    try {
      const { downloadUrl } = req.body ?? {};
      if (!downloadUrl || typeof downloadUrl !== 'string') {
        return res.status(400).json({ error: 'downloadUrl is required.' });
      }
      let parsed = await assertSafeStockUrl(downloadUrl);
      let upstream: Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        const resHop = await fetch(parsed, {
          redirect: 'manual',
          headers: { 'User-Agent': 'CineCaptionAI/1.0' },
          signal: AbortSignal.timeout(25000),
        });
        if (resHop.status >= 300 && resHop.status < 400) {
          const loc = resHop.headers.get('location');
          if (!loc) throw new Error('Stock media redirect missing location header.');
          parsed = await assertSafeStockUrl(new URL(loc, parsed).toString());
          continue;
        }
        upstream = resHop;
        break;
      }
      if (!upstream || !upstream.ok) {
        return res
          .status(502)
          .json({ error: `Failed to download stock video (HTTP ${upstream?.status ?? 'redirect'}).` });
      }
      const contentLen = Number(upstream.headers.get('content-length') || 0);
      if (contentLen > 60 * 1024 * 1024) {
        return res.status(413).json({ error: 'Selected stock clip exceeds 60 MB limit.' });
      }
      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length > 60 * 1024 * 1024) {
        return res.status(413).json({ error: 'Selected stock clip exceeds 60 MB limit.' });
      }
      const cType = (upstream.headers.get('content-type') || '').toLowerCase();
      const isWebm = cType.includes('webm') || parsed.pathname.toLowerCase().endsWith('.webm');
      const ext = isWebm ? '.webm' : '.mp4';
      const mimeType = isWebm ? 'video/webm' : 'video/mp4';
      const filename = `${crypto.randomUUID()}${ext}`;
      const outPath = path.join(BROLL_MEDIA_DIR, filename);
      await fs.promises.writeFile(outPath, buffer);
      const ownerUid = req.user!.uid;
      mediaOwners.set(filename, ownerUid);
      const signedToken = signMediaToken(filename, ownerUid);
      return res.json({
        mediaUrl: `/api/broll/media/${filename}?token=${encodeURIComponent(signedToken)}`,
        mediaFilename: filename,
        mediaMimeType: mimeType,
        sourceType: 'stock-video',
        sizeBytes: buffer.length,
      });
    } catch (err: unknown) {
      console.error('Stock import error:', err);
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to import stock clip.',
      });
    }
  });

  // 7) Real server-side FFmpeg 1080p / 4K Export (bounded FIFO queue + strict ownership checks)
  router.post('/export', requireAuth, exportRateLimiter, (req, res) => {
    const body = (req.body || {}) as ExportRequestBody;
    const callerUid = req.user!.uid;
    if (!body.videoId || typeof body.videoId !== 'string') {
      return res.status(400).json({ error: 'videoId is required to export.' });
    }
    const sourceVideo = deps.getVideoRecord(body.videoId);
    if (!sourceVideo || !fs.existsSync(sourceVideo.filePath)) {
      return res.status(404).json({
        error: 'Source video not found on server. Please re-upload your video first.',
      });
    }
    if (sourceVideo.ownerUid !== callerUid && !req.user!.isOwner) {
      return res.status(403).json({ error: 'You do not have permission to export this video.' });
    }

    // Verify caller owns every B-roll media clip and music track included in this render
    if (Array.isArray(body.clips)) {
      for (const clip of body.clips) {
        if (clip && typeof clip.mediaFilename === 'string') {
          const clean = path.basename(clip.mediaFilename);
          const owner = mediaOwners.get(clean);
          if (owner && owner !== callerUid && !req.user!.isOwner) {
            return res.status(403).json({ error: 'Unauthorized B-roll clip reference.' });
          }
        }
      }
    }
    if (body.music?.filename) {
      const cleanMusic = path.basename(body.music.filename);
      const owner = mediaOwners.get(cleanMusic);
      if (owner && owner !== callerUid && !req.user!.isOwner) {
        return res.status(403).json({ error: 'Unauthorized background audio reference.' });
      }
    }

    // Enforce queue limits so heavy exports cannot starve other users
    const userQueuedCount = exportQueue.filter((t) => t.job.ownerUid === callerUid).length;
    if (userQueuedCount >= MAX_QUEUED_EXPORTS_PER_USER) {
      serverMetrics.exportJobsRejected++;
      return res.status(429).json({
        error: `You already have ${userQueuedCount} exports waiting in queue. Please wait for them to finish.`,
      });
    }
    if (exportQueue.length >= MAX_TOTAL_QUEUED_EXPORTS) {
      serverMetrics.exportJobsRejected++;
      return res.status(503).json({
        error: 'The export queue is currently busy. Please retry in a few moments.',
      });
    }

    const jobId = crypto.randomUUID();
    const job: ExportJobRecord = {
      jobId,
      ownerUid: callerUid,
      status: 'queued',
      progress: 2,
      stage: 'Queued',
      message: 'Waiting for available render slot...',
      resolution: body.resolution === '4k' ? '4k' : '1080p',
      aspectRatio: body.aspectRatio || 'original',
      createdAt: Date.now(),
    };
    exportJobs.set(jobId, job);
    exportQueue.push({ job, sourceVideo, body });
    serverMetrics.exportJobsQueued = exportQueue.length;
    updateQueuePositions();
    drainExportQueue();

    return res.json({ jobId, status: job.status, queuePosition: job.queuePosition });
  });

  router.get('/export/:jobId', requireAuth, (req, res) => {
    const job = exportJobs.get(req.params.jobId);
    if (!job) {
      return res.status(404).json({ error: 'Export job not found.' });
    }
    if (job.ownerUid !== req.user!.uid && !req.user!.isOwner) {
      return res.status(403).json({ error: 'You do not have permission to view this export job.' });
    }
    return res.json(job);
  });

  router.get('/exports/:filename', async (req, res) => {
    const cleanName = path.basename(req.params.filename || '');
    const filePath = resolveConfinedPath(BROLL_EXPORT_DIR, cleanName);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Export file not found.' });
    }
    const authCheck = await authorizeMediaRequest(req, cleanName, exportFileOwners.get(cleanName));
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    res.setHeader('Content-Disposition', `attachment; filename="cinecaption-broll-export.mp4"`);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return fs.createReadStream(filePath).pipe(res);
  });

  return router;
}
