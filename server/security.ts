import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export const OWNER_ADMIN_EMAIL = 'azad.reliablesolution@gmail.com';

const MEDIA_SIGNING_SECRET =
  (process.env.MEDIA_SIGNING_SECRET && process.env.MEDIA_SIGNING_SECRET.trim().length >= 16
    ? process.env.MEDIA_SIGNING_SECRET.trim()
    : '') || crypto.randomBytes(32).toString('hex');

const DEFAULT_MEDIA_TOKEN_TTL_SEC = 60 * 60 * 3; // 3 hours

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
  isOwner: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedProjectId: string | null = null;
let firebaseAuthInitialized = false;

function loadFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (
      parsed.projectId &&
      parsed.projectId !== 'remixed-project-id' &&
      parsed.firestoreDatabaseId !== 'remixed-firestore-database-id'
    ) {
      cachedProjectId = parsed.projectId;
      return cachedProjectId;
    }
  }
  const envProj = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '';
  if (envProj) {
    cachedProjectId = envProj;
    return cachedProjectId;
  }
  throw new Error('Firebase projectId is not configured. Complete Firebase setup first.');
}

function getFirebaseAdminAuth() {
  if (!firebaseAuthInitialized) {
    const projectId = loadFirebaseProjectId();
    if (!getApps().length) {
      // Token verification with verifyIdToken(token) requires NO IAM role and works on Starter Tier.
      initializeApp({ projectId });
    }
    firebaseAuthInitialized = true;
  }
  return getAuth(getApp());
}

export function isVerifiedOwnerToken(decoded: DecodedIdToken): boolean {
  return (
    decoded.email_verified === true &&
    typeof decoded.email === 'string' &&
    decoded.email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase()
  );
}

// Lightweight in-memory metrics store (exposed strictly on owner-only /api/admin/metrics)
const startedAtMs = Date.now();
const latencySamples: number[] = [];
const MAX_LATENCY_SAMPLES = 500;

export const serverMetrics = {
  totalRequests: 0,
  apiRequests: 0,
  authFailures: 0,
  rateLimitHits: 0,
  serverErrors: 0,
  uploadsCount: 0,
  captionsGenerated: 0,
  translationsCompleted: 0,
  brollAnalyzed: 0,
  brollImagesGenerated: 0,
  exportJobsQueued: 0,
  exportJobsActive: 0,
  exportJobsCompleted: 0,
  exportJobsFailed: 0,
  exportJobsRejected: 0,
};

export function recordRequestLatency(ms: number) {
  latencySamples.push(ms);
  if (latencySamples.length > MAX_LATENCY_SAMPLES) {
    latencySamples.shift();
  }
}

export function metricsMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const start = Date.now();
  serverMetrics.totalRequests++;
  if (req.path.startsWith('/api/')) {
    serverMetrics.apiRequests++;
  }
  res.on('finish', () => {
    const elapsed = Date.now() - start;
    if (req.path.startsWith('/api/')) {
      recordRequestLatency(elapsed);
    }
    if (res.statusCode >= 500) {
      serverMetrics.serverErrors++;
    }
  });
  next();
}

export function securityHeadersMiddleware(
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Do NOT set X-Frame-Options: DENY so the AI Studio preview iframe continues to function.
  next();
}

// Verify Firebase ID token via Authorization: Bearer <token>
export async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    serverMetrics.authFailures++;
    return res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length < 20 || token.length > 8192) {
    serverMetrics.authFailures++;
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    if (!decoded.uid) {
      serverMetrics.authFailures++;
      return res.status(401).json({ error: 'Invalid authenticated identity.' });
    }
    // Reject anonymous Firebase sign-in tokens completely
    if (decoded.firebase?.sign_in_provider === 'anonymous') {
      serverMetrics.authFailures++;
      return res.status(403).json({ error: 'Anonymous access is not allowed. Please sign in with Google.' });
    }
    const email = typeof decoded.email === 'string' ? decoded.email : '';
    if (!email || decoded.email_verified !== true) {
      serverMetrics.authFailures++;
      return res.status(403).json({ error: 'A verified Google email account is required.' });
    }

    req.user = {
      uid: decoded.uid,
      email,
      emailVerified: decoded.email_verified === true,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
      isOwner: isVerifiedOwnerToken(decoded),
    };
    return next();
  } catch {
    serverMetrics.authFailures++;
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireOwner(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  if (!req.user) {
    serverMetrics.authFailures++;
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!req.user.isOwner || !req.user.emailVerified) {
    serverMetrics.authFailures++;
    return res.status(403).json({ error: 'Access restricted to the verified owner administrator.' });
  }
  return next();
}

// HMAC-signed short-lived media/export tokens for <img>, <video>, <audio>, and download links
export function signMediaToken(
  filename: string,
  uid: string,
  ttlSeconds = DEFAULT_MEDIA_TOKEN_TTL_SEC
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${filename}.${uid}.${exp}`;
  const sig = crypto
    .createHmac('sha256', MEDIA_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return `${exp}.${sig}`;
}

export function verifyMediaToken(
  filename: string,
  ownerUid: string,
  token: unknown
): boolean {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const payload = `${filename}.${ownerUid}.${exp}`;
  const expectedSig = crypto
    .createHmac('sha256', MEDIA_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

// Check either Authorization header (Bearer token matching owner) OR signed media token (?token=...)
export async function authorizeMediaRequest(
  req: express.Request,
  filename: string,
  ownerUid: string | undefined
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!ownerUid) {
    return { ok: false, status: 404, error: 'Media asset not found or expired.' };
  }

  // 1) Check HMAC query token (used by <video>, <img>, <audio>, <a download>)
  const queryToken = req.query?.token;
  if (typeof queryToken === 'string' && queryToken.length > 0) {
    if (verifyMediaToken(filename, ownerUid, queryToken)) {
      return { ok: true, status: 200 };
    }
    serverMetrics.authFailures++;
    return { ok: false, status: 403, error: 'Invalid or expired media access link.' };
  }

  // 2) Fallback to Bearer ID token header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = await getFirebaseAdminAuth().verifyIdToken(authHeader.slice(7).trim());
      if (decoded.uid === ownerUid || isVerifiedOwnerToken(decoded)) {
        return { ok: true, status: 200 };
      }
      serverMetrics.authFailures++;
      return { ok: false, status: 403, error: 'You do not have permission to access this file.' };
    } catch {
      serverMetrics.authFailures++;
      return { ok: false, status: 401, error: 'Invalid authentication token.' };
    }
  }

  serverMetrics.authFailures++;
  return { ok: false, status: 401, error: 'Authentication required to access this media.' };
}

// Sliding-window rate limiter (bounded memory with periodic cleanup)
interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) rateBuckets.delete(k);
  }
}, 2 * 60 * 1000).unref();

export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  keyBy?: 'uid-or-ip' | 'ip';
}) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
    const principal =
      options.keyBy === 'ip' ? clientIp : req.user?.uid ? `uid:${req.user.uid}` : `ip:${clientIp}`;
    const key = `${options.name}:${principal}`;

    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      rateBuckets.set(key, bucket);
    }

    bucket.count++;
    const remaining = Math.max(0, options.max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (bucket.count > options.max) {
      serverMetrics.rateLimitHits++;
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
      });
    }
    return next();
  };
}

// Disk directory usage helper for admin monitoring
async function getDirStats(dirPath: string): Promise<{ files: number; bytes: number }> {
  try {
    const entries = await fs.promises.readdir(dirPath);
    let bytes = 0;
    let files = 0;
    await Promise.all(
      entries.slice(0, 2000).map(async (name) => {
        try {
          const st = await fs.promises.stat(path.join(dirPath, name));
          if (st.isFile()) {
            files++;
            bytes += st.size;
          }
        } catch {
          // ignore race
        }
      })
    );
    return { files, bytes };
  } catch {
    return { files: 0, bytes: 0 };
  }
}

export async function collectSystemMetrics(dirs: {
  uploadsDir: string;
  brollMediaDir: string;
  brollExportDir: string;
  activeUploadRecords: number;
  uniqueActiveOwners: number;
  exportQueueLength: number;
}) {
  const mem = process.memoryUsage();
  const sorted = [...latencySamples].sort((a, b) => a - b);
  const avgMs =
    sorted.length > 0
      ? Math.round(sorted.reduce((sum, n) => sum + n, 0) / sorted.length)
      : 0;
  const p95Ms =
    sorted.length > 0
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
      : 0;

  const [uploadsStats, mediaStats, exportStats] = await Promise.all([
    getDirStats(dirs.uploadsDir),
    getDirStats(dirs.brollMediaDir),
    getDirStats(dirs.brollExportDir),
  ]);

  return {
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
    nodeVersion: process.version,
    cpu: {
      cores: os.cpus().length,
      loadAvg1m: Number(os.loadavg()[0].toFixed(2)),
      loadAvg5m: Number(os.loadavg()[1].toFixed(2)),
      userMicros: process.cpuUsage().user,
      systemMicros: process.cpuUsage().system,
    },
    memory: {
      rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
      heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
      heapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1)),
      externalMb: Number((mem.external / (1024 * 1024)).toFixed(1)),
      systemTotalMb: Number((os.totalmem() / (1024 * 1024)).toFixed(0)),
      systemFreeMb: Number((os.freemem() / (1024 * 1024)).toFixed(0)),
    },
    latency: {
      sampleCount: sorted.length,
      avgMs,
      p95Ms,
    },
    counters: {
      ...serverMetrics,
      activeUploadRecords: dirs.activeUploadRecords,
      uniqueActiveOwners: dirs.uniqueActiveOwners,
      exportQueueLength: dirs.exportQueueLength,
      activeRateLimitBuckets: rateBuckets.size,
    },
    storage: {
      uploadsFiles: uploadsStats.files,
      uploadsMb: Number((uploadsStats.bytes / (1024 * 1024)).toFixed(1)),
      brollMediaFiles: mediaStats.files,
      brollMediaMb: Number((mediaStats.bytes / (1024 * 1024)).toFixed(1)),
      exportsFiles: exportStats.files,
      exportsMb: Number((exportStats.bytes / (1024 * 1024)).toFixed(1)),
      totalTempMb: Number(
        ((uploadsStats.bytes + mediaStats.bytes + exportStats.bytes) / (1024 * 1024)).toFixed(1)
      ),
    },
  };
}
