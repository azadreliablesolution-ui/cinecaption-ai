import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  BROLL_EXPORT_DIR,
  BROLL_MEDIA_DIR,
  createBrollRouter,
  getExportQueueLength,
} from './server/brollRoutes.js';
import {
  collectSystemMetrics,
  createRateLimiter,
  metricsMiddleware,
  requireAuth,
  requireOwner,
  securityHeadersMiddleware,
  serverMetrics,
} from './server/security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
const UPLOAD_DIR = '/tmp/cinecaption-uploads';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface UploadedVideoRecord {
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

const uploadedVideos = new Map<string, UploadedVideoRecord>();

// Periodic cleanup of temporary uploads older than 2 hours
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, record] of uploadedVideos.entries()) {
    if (record.createdAt < cutoff) {
      fs.promises.unlink(record.filePath).catch(() => {});
      uploadedVideos.delete(id);
    }
  }
}, 15 * 60 * 1000).unref();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeVideoMimeType(mimeType: string, originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  if (mimeType === 'video/mp4' || ext === '.mp4') return 'video/mp4';
  if (mimeType === 'video/quicktime' || ext === '.mov') return 'video/quicktime';
  if (mimeType === 'video/webm' || ext === '.webm') return 'video/webm';
  return mimeType || 'video/mp4';
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ['.mp4', '.mov', '.webm', '.m4v', '.mkv', '.avi', '.3gp'];
    if (file.mimetype.startsWith('video/') || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported video format. Please upload MP4, MOV, or WebM files.'));
    }
  },
});

function buildLanguageInstruction(lang: string): string {
  switch (lang) {
    case 'hindi':
      return 'Hindi in clean Devanagari script (हिंदी), preserving natural spoken vocabulary.';
    case 'hinglish':
      return 'Hinglish (natural Hindi + English mixed speech written in Latin/Roman script, e.g., "Aaj hum ek naya reel shoot kar rahe hain").';
    case 'gujarati':
      return 'Gujarati in clean Gujarati script (ગુજરાતી), preserving natural spoken vocabulary.';
    case 'english':
      return 'English with accurate punctuation and natural casing.';
    default:
      return 'Auto-detect the exact spoken language among Hindi (Devanagari script), Hinglish (Romanized Hindi+English mixed speech), English, or Gujarati (Gujarati script). Preserve the exact spoken words and script best suited to how it is spoken.';
  }
}

function buildPacingInstruction(pacing: string): string {
  switch (pacing) {
    case 'reel':
      return 'Short, punchy viral Reel chunks of 2 to 5 words per caption segment so kinetic typography pops rapidly.';
    case 'cinematic':
      return 'Cinematic film subtitle pacing of 6 to 12 words per caption segment at natural breath and clause boundaries.';
    default:
      return 'Balanced subtitle pacing of 4 to 8 words per caption segment at natural phrase breaks.';
  }
}

async function ensureGeminiActiveFile(ai: GoogleGenAI, record: UploadedVideoRecord): Promise<{ uri: string; mimeType: string }> {
  if (record.geminiFileUri && record.geminiFileName) {
    try {
      const existing = await ai.files.get({ name: record.geminiFileName });
      if (existing.state === 'ACTIVE' && existing.uri) {
        return { uri: existing.uri, mimeType: existing.mimeType || record.mimeType };
      }
    } catch {
      // Re-upload if expired or not found
    }
  }

  const uploaded = await ai.files.upload({
    file: record.filePath,
    config: {
      mimeType: record.mimeType,
      displayName: record.originalName,
    },
  });

  if (!uploaded.name) {
    throw new Error('Failed to upload video file to AI processing pipeline.');
  }

  let fileState = uploaded;
  const maxAttempts = 60;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (fileState.state === 'ACTIVE' && fileState.uri) {
      record.geminiFileName = fileState.name;
      record.geminiFileUri = fileState.uri;
      return {
        uri: fileState.uri,
        mimeType: fileState.mimeType || record.mimeType,
      };
    }
    if (fileState.state === 'FAILED') {
      throw new Error('Video processing failed on the AI server. Please try another video or re-encode to MP4.');
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
    fileState = await ai.files.get({ name: uploaded.name });
  }

  throw new Error('Timed out waiting for video media processing to finish.');
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(metricsMiddleware);
  app.use(express.json({ limit: '10mb' }));

  const healthLimiter = createRateLimiter({
    name: 'health',
    windowMs: 60 * 1000,
    max: 600,
    keyBy: 'ip',
  });
  const uploadLimiter = createRateLimiter({
    name: 'video-upload',
    windowMs: 60 * 1000,
    max: 20,
  });
  const aiCaptionsLimiter = createRateLimiter({
    name: 'captions-ai',
    windowMs: 60 * 1000,
    max: 15,
  });
  const adminLimiter = createRateLimiter({
    name: 'admin-metrics',
    windowMs: 60 * 1000,
    max: 60,
  });

  // Minimal Cloud Run liveness/readiness endpoint (no PII, no secrets, no internal stats)
  app.get('/api/health', healthLimiter, (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Owner-only server monitoring & queue metrics
  app.get('/api/admin/metrics', requireAuth, requireOwner, adminLimiter, async (_req, res) => {
    try {
      const owners = new Set<string>();
      for (const rec of uploadedVideos.values()) {
        owners.add(rec.ownerUid);
      }
      const metrics = await collectSystemMetrics({
        uploadsDir: UPLOAD_DIR,
        brollMediaDir: BROLL_MEDIA_DIR,
        brollExportDir: BROLL_EXPORT_DIR,
        activeUploadRecords: uploadedVideos.size,
        uniqueActiveOwners: owners.size,
        exportQueueLength: getExportQueueLength(),
      });
      return res.json(metrics);
    } catch (err) {
      console.error('Metrics error:', err);
      return res.status(500).json({ error: 'Unable to collect system metrics.' });
    }
  });

  // Verify caller identity & owner status securely via backend Firebase ID token verification
  app.get('/api/auth/session', requireAuth, (req, res) => {
    return res.json({
      uid: req.user!.uid,
      email: req.user!.email,
      isOwner: req.user!.isOwner,
      emailVerified: req.user!.emailVerified,
    });
  });

  app.post('/api/videos/upload', requireAuth, uploadLimiter, (req, res) => {
    upload.single('video')(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: 'Video file exceeds the 100 MB maximum upload limit.',
          });
        }
        const message = err instanceof Error ? err.message : 'Failed to upload video.';
        return res.status(400).json({ error: message });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No video file was provided.' });
      }

      const id = crypto.randomUUID();
      const mimeType = normalizeVideoMimeType(req.file.mimetype, req.file.originalname);
      const record: UploadedVideoRecord = {
        id,
        ownerUid: req.user!.uid,
        filePath: req.file.path,
        originalName: req.file.originalname,
        mimeType,
        size: req.file.size,
        createdAt: Date.now(),
      };
      uploadedVideos.set(id, record);
      serverMetrics.uploadsCount++;

      return res.json({
        videoId: id,
        originalName: record.originalName,
        size: record.size,
        mimeType: record.mimeType,
      });
    });
  });

function rebuildWordTimingsServer(text: string, startTime: number, endTime: number) {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDur = Math.max(0.15, endTime - startTime);
  const totalWeight = tokens.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = startTime;
  return tokens.map((word, idx) => {
    const weight = Math.max(1, word.length);
    const slice = idx === tokens.length - 1 ? endTime - cursor : (weight / totalWeight) * totalDur;
    const wStart = Number(cursor.toFixed(2));
    const wEnd = Number((cursor + slice).toFixed(2));
    cursor += slice;
    return {
      word,
      startTime: wStart,
      endTime: Math.max(wStart + 0.05, wEnd),
    };
  });
}

interface RawGeminiSegment {
  startTime: number;
  endTime: number;
  text: string;
  originalText?: string;
  secondaryText?: string;
}

function safeParseCaptionsPayload(rawText: string): {
  detectedLanguage?: string;
  captions: RawGeminiSegment[];
  wasTruncated: boolean;
} {
  try {
    const parsed = JSON.parse(rawText) as {
      detectedLanguage?: string;
      captions?: RawGeminiSegment[];
    };
    return {
      detectedLanguage: parsed.detectedLanguage,
      captions: Array.isArray(parsed.captions) ? parsed.captions : [],
      wasTruncated: false,
    };
  } catch {
    // Salvage complete caption objects if JSON output was cut off mid-stream
    const langMatch = rawText.match(/"detectedLanguage"\s*:\s*"([^"]+)"/);
    const arrStart = rawText.indexOf('"captions"');
    const bracketIdx = arrStart >= 0 ? rawText.indexOf('[', arrStart) : rawText.indexOf('[');
    const salvaged: RawGeminiSegment[] = [];

    if (bracketIdx >= 0) {
      let inString = false;
      let escaped = false;
      let depth = 0;
      let objStart = -1;

      for (let i = bracketIdx + 1; i < rawText.length; i++) {
        const ch = rawText[i];
        if (escaped) {
          escaped = false;
          continue;
        }
        if (ch === '\\' && inString) {
          escaped = true;
          continue;
        }
        if (ch === '"') {
          inString = !inString;
          continue;
        }
        if (inString) continue;

        if (ch === '{') {
          if (depth === 0) objStart = i;
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0 && objStart >= 0) {
            const slice = rawText.slice(objStart, i + 1);
            try {
              const obj = JSON.parse(slice) as RawGeminiSegment;
              if (obj && typeof obj.text === 'string' && obj.text.trim()) {
                salvaged.push(obj);
              }
            } catch {
              // ignore malformed object
            }
            objStart = -1;
          }
        }
      }
    }

    if (salvaged.length === 0) {
      throw new Error('AI returned incomplete caption data. Please try generating again.');
    }

    return {
      detectedLanguage: langMatch?.[1],
      captions: salvaged,
      wasTruncated: true,
    };
  }
}

  app.post('/api/captions/generate', requireAuth, aiCaptionsLimiter, async (req, res) => {
    try {
      const {
        videoId,
        videoDuration = 0,
        sourceLanguage = 'auto',
        writingScript = 'auto',
        translateTo = 'none',
        pacing = 'balanced',
        audioEnhancement = true,
        includeEmojis = false,
        secondaryCaptionsEnabled = false,
        secondaryLanguage = 'english',
      } = req.body ?? {};
      if (!videoId || typeof videoId !== 'string') {
        return res.status(400).json({ error: 'Missing videoId. Please upload a video first.' });
      }

      const record = uploadedVideos.get(videoId);
      if (!record || !fs.existsSync(record.filePath)) {
        return res.status(404).json({ error: 'Uploaded video session expired. Please re-upload your video.' });
      }
      if (record.ownerUid !== req.user!.uid && !req.user!.isOwner) {
        return res.status(403).json({ error: 'You do not have permission to access this video.' });
      }

      const ai = getGeminiClient();
      const activeFile = await ensureGeminiActiveFile(ai, record);

      const knownDuration =
        typeof videoDuration === 'number' && Number.isFinite(videoDuration) && videoDuration > 0
          ? videoDuration
          : 0;

      const scriptInstruction =
        writingScript === 'devanagari'
          ? 'Writing script requirement: Write the transcription/captions in clean Devanagari script (देवनागरी).'
          : writingScript === 'latin'
            ? 'Writing script requirement: Write the spoken words in natural Romanized Latin script (e.g. Hinglish / Romanized Hindi or Gujarati in English letters).'
            : writingScript === 'gujarati'
              ? 'Writing script requirement: Write the transcription/captions in clean Gujarati script (ગુજરાતી).'
              : writingScript === 'native'
                ? 'Writing script requirement: Write in the standard native script of the spoken language.'
                : 'Writing script requirement: Choose the most natural native script (or Romanized Hinglish when Hindi & English are mixed conversationally).';

      const isTranslating = translateTo && translateTo !== 'none';

      const captionResponseSchema = {
        type: Type.OBJECT,
        properties: {
          detectedLanguage: {
            type: Type.STRING,
            description:
              'Detected primary spoken language name (e.g. Hindi, Hinglish, English, Gujarati, Punjabi, Spanish, etc.).',
          },
          captions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                startTime: {
                  type: Type.NUMBER,
                  description: 'Segment start time in total seconds from video start.',
                },
                endTime: {
                  type: Type.NUMBER,
                  description: 'Segment end time in total seconds from video start.',
                },
                text: { type: Type.STRING, description: 'Primary displayed caption text.' },
                originalText: { type: Type.STRING, description: 'Original spoken words.' },
                secondaryText: {
                  type: Type.STRING,
                  description: 'Optional dual-language secondary caption line.',
                },
              },
              required: ['startTime', 'endTime', 'text', 'originalText'],
            },
          },
        },
        required: ['detectedLanguage', 'captions'],
      };

      const runTranscriptionPass = async (rangeStart: number, rangeEnd: number, isRetrySensitive = false) => {
        const rangeLabel =
          rangeEnd > 0
            ? `${rangeStart.toFixed(1)}s to ${rangeEnd.toFixed(1)}s (total video duration: ${rangeEnd.toFixed(1)}s)`
            : `${rangeStart.toFixed(1)}s through the very final second of the video`;

        const promptLines = [
          audioEnhancement
            ? 'Audio Enhancement mode ON: Listen closely and isolate foreground spoken dialogue, voiceover, or vocals from background music, noise, or echo.'
            : 'Listen carefully to the spoken audio track and vocals in this video.',
          `CRITICAL FULL-VIDEO COVERAGE RULE: Transcribe ALL speech, voiceover, dialogue, and audible vocals from ${rangeLabel}.`,
          rangeStart > 0
            ? `CONTINUATION RANGE: Output ONLY caption segments starting at or after ${rangeStart.toFixed(2)} seconds up to the end of the video. Do NOT repeat lines already spoken before ${rangeStart.toFixed(2)}s, keep timestamps absolute from 0.00 (do NOT reset timestamps back to 0), and NEVER stop early after a pause or music break.`
            : 'NEVER stop early after an intro, pause, scene cut, or music break — continue transcribing through every single spoken word all the way until the final second of the video.',
          isRetrySensitive
            ? 'HIGH SENSITIVITY MODE: Capture even soft, fast, whispered, or music-backed speech or lyrics across the entire timeline.'
            : '',
          'All timestamps ("startTime" and "endTime") MUST be in absolute total seconds from 0.00 (for example: 1 minute 15 seconds = 75.0, NOT 1.15).',
          `Source language guidance: ${buildLanguageInstruction(sourceLanguage)}`,
          scriptInstruction,
          `Segment pacing: ${buildPacingInstruction(pacing)}`,
          isTranslating
            ? `Translation requirement: Keep "originalText" in the exact spoken language/script, and set "text" to a natural, expressive translation in ${buildLanguageInstruction(translateTo)}`
            : 'Set both "text" and "originalText" to the exact spoken transcription.',
          includeEmojis
            ? 'Emoji styling ON: Add 1 or 2 relevant, expressive emojis (e.g. 🔥, 🚀, 💡, 💰, 🎯, ✨, 👀, 🏠, 📈, etc.) at the end of every "text" caption line matching the sentence topic or emotion. Make captions pop for reels!'
            : 'Do NOT add emojis unless explicitly spoken.',
          secondaryCaptionsEnabled
            ? `Secondary Captions ON: Also populate "secondaryText" for every segment with a concise, natural subtitle translation in ${buildLanguageInstruction(secondaryLanguage)}.`
            : 'Set "secondaryText" to an empty string "".',
          'Do not invent dialogue during pure silence. If there is no speech at all in this range, return an empty captions array [].',
        ].filter(Boolean);

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  fileData: {
                    fileUri: activeFile.uri,
                    mimeType: activeFile.mimeType,
                  },
                },
                { text: promptLines.join('\n') },
              ],
            },
          ],
          config: {
            systemInstruction:
              'You are an expert universal multilingual cinema subtitler fluent in all world and Indian languages—including Hindi (Devanagari), Hinglish (Romanized Hindi-English), English, Gujarati (ગુજરાતી), Marathi, Punjabi, Tamil, Telugu, Bengali, Urdu, Spanish, French, Arabic, Japanese, Korean, and more. You ALWAYS transcribe the complete video from beginning to end without truncating or skipping sections.',
            responseMimeType: 'application/json',
            responseSchema: captionResponseSchema,
          },
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          return {
            detectedLanguage: undefined,
            captions: [] as RawGeminiSegment[],
            wasTruncated: false,
            finishReason: response.candidates?.[0]?.finishReason,
          };
        }

        const parsed = safeParseCaptionsPayload(rawText);
        return {
          ...parsed,
          finishReason: response.candidates?.[0]?.finishReason,
        };
      };

      const pass1 = await runTranscriptionPass(0, knownDuration);
      let detectedLang = pass1.detectedLanguage || 'English';
      const collected: RawGeminiSegment[] = [...pass1.captions];
      let lastWasTruncated = pass1.wasTruncated || pass1.finishReason === 'MAX_TOKENS';

      // Sensitive retry if first pass returned empty on a video with duration
      if (collected.length === 0 && knownDuration > 1) {
        const retryPass = await runTranscriptionPass(0, knownDuration, true);
        if (retryPass.detectedLanguage) detectedLang = retryPass.detectedLanguage;
        collected.push(...retryPass.captions);
        lastWasTruncated = retryPass.wasTruncated || retryPass.finishReason === 'MAX_TOKENS';
      }

      // Automatic full-video continuation passes if transcription stopped early or hit token limit
      const maxContinuations = 1;
      for (let step = 0; step < maxContinuations; step++) {
        if (collected.length === 0) break;
        const maxEnd = Math.max(...collected.map((c) => Number(c.endTime) || 0));
        const needsMore =
          (knownDuration > 4 && maxEnd < knownDuration - 2.5) || lastWasTruncated;

        if (!needsMore) break;
        if (knownDuration > 0 && maxEnd >= knownDuration - 2.0) break;

        const cursorStart = Number(Math.max(0, maxEnd - 0.25).toFixed(2));
        const nextPass = await runTranscriptionPass(cursorStart, knownDuration);
        lastWasTruncated = nextPass.wasTruncated || nextPass.finishReason === 'MAX_TOKENS';
        const fresh = nextPass.captions.filter((item) => {
          const itemStart = Number(item.startTime) || 0;
          const itemEnd = Number(item.endTime) || 0;
          if (!item.text || !item.text.trim()) return false;
          if (itemEnd <= cursorStart + 0.35) return false;
          const duplicate = collected.some(
            (existing) =>
              Math.abs((Number(existing.startTime) || 0) - itemStart) < 0.4 &&
              existing.text.trim().toLowerCase() === item.text.trim().toLowerCase()
          );
          return !duplicate;
        });

        if (fresh.length === 0) break;
        collected.push(...fresh);

        const newMaxEnd = Math.max(...fresh.map((c) => Number(c.endTime) || 0));
        if (newMaxEnd <= maxEnd + 0.3) break;
      }

      const rawSanitized = collected
        .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
        .map((item) => {
          const rawStart = Math.max(0, Number(item.startTime) || 0);
          const boundedStart = knownDuration > 0 ? Math.min(rawStart, Math.max(0, knownDuration - 0.25)) : rawStart;
          const rawEnd = Math.max(boundedStart + 0.25, Number(item.endTime) || boundedStart + 1.4);
          const boundedEnd = knownDuration > 0 ? Math.min(knownDuration, rawEnd) : rawEnd;
          const text = item.text.trim();
          return {
            startTime: Number(boundedStart.toFixed(2)),
            endTime: Number(Math.max(boundedStart + 0.25, boundedEnd).toFixed(2)),
            text,
            originalText: (item.originalText ?? text).trim(),
            secondaryText:
              secondaryCaptionsEnabled && item.secondaryText?.trim()
                ? item.secondaryText.trim()
                : undefined,
          };
        })
        .sort((a, b) => a.startTime - b.startTime);

      // Remove overlaps and deduplicate consecutive identical lines
      const sanitizedCaptions = rawSanitized.reduce<
        Array<{
          id: string;
          startTime: number;
          endTime: number;
          text: string;
          originalText: string;
          secondaryText?: string;
          words: Array<{ word: string; startTime: number; endTime: number }>;
        }>
      >((acc, item, idx) => {
        const prev = acc[acc.length - 1];
        if (
          prev &&
          Math.abs(prev.startTime - item.startTime) < 0.35 &&
          prev.text.toLowerCase() === item.text.toLowerCase()
        ) {
          return acc;
        }
        let start = item.startTime;
        let end = item.endTime;
        if (prev && start < prev.endTime) {
          if (start >= prev.startTime + 0.25) {
            prev.endTime = Number(Math.max(prev.startTime + 0.2, start - 0.02).toFixed(2));
            prev.words = rebuildWordTimingsServer(prev.text, prev.startTime, prev.endTime);
          } else {
            start = Number((prev.endTime + 0.02).toFixed(2));
            if (knownDuration > 0 && start >= knownDuration - 0.1) return acc;
            end = Math.max(start + 0.25, end);
          }
        }
        acc.push({
          id: `cap-${Date.now()}-${idx}`,
          startTime: start,
          endTime: end,
          text: item.text,
          originalText: item.originalText,
          secondaryText: item.secondaryText,
          words: rebuildWordTimingsServer(item.text, start, end),
        });
        return acc;
      }, []);

      const enrichWithSmartEmojisServer = (items: typeof sanitizedCaptions) => {
        const pool = ['🚀', '🔥', '💡', '💰', '✨', '🎯', '📈', '⚡', '🏆', '👀', '💪', '🏠', '📸', '⭐', '👏', '💥'];
        return items.map((cap, idx) => {
          if (/[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u.test(cap.text)) {
            return cap;
          }
          const lower = cap.text.toLowerCase();
          let chosen = pool[idx % pool.length];
          if (/money|cash|profit|lakh|crore|price|rent|sale|rich|earn|income|payment|rupee|dollar|कमा|पैसे|पैसा|લાખ|રૂપિયા/i.test(lower)) chosen = '💰';
          else if (/house|home|room|kitchen|suite|yard|rental|property|apartment|villa|flat|bhk|ghar|मकान|घर/i.test(lower)) chosen = '🏠';
          else if (/view|see|look|watch|camera|shoot|video|photo|pic|film|dekho|dekh|देखो|જુઓ/i.test(lower)) chosen = '👀';
          else if (/grow|scale|fast|speed|viral|success|win|boost|trending|super|जीत|ગ્રોથ/i.test(lower)) chosen = '🚀';
          else if (/fire|hot|power|best|top|amazing|insane|killer|blast|धमाका/i.test(lower)) chosen = '🔥';
          else if (/ai|tech|smart|code|future|secret|tip|trick|idea|brain|mind/i.test(lower)) chosen = '💡';
          else if (/tour|visit|go|chalo|start|join|step|action|plan|चल/i.test(lower)) chosen = '🎯';
          const nextText = `${cap.text.trim()} ${chosen}`;
          return {
            ...cap,
            text: nextText,
            words: rebuildWordTimingsServer(nextText, cap.startTime, cap.endTime),
          };
        });
      };

      const finalCaptions = includeEmojis ? enrichWithSmartEmojisServer(sanitizedCaptions) : sanitizedCaptions;

      serverMetrics.captionsGenerated++;
      return res.json({
        detectedLanguage: detectedLang,
        captions: finalCaptions,
      });
    } catch (error: unknown) {
      console.error('Caption generation error:', error);
      const message = error instanceof Error ? error.message : 'Failed to generate captions.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/captions/translate', requireAuth, aiCaptionsLimiter, async (req, res) => {
    try {
      const { captions, targetLanguage } = req.body ?? {};
      if (!Array.isArray(captions) || captions.length === 0) {
        return res.status(400).json({ error: 'No captions provided for translation.' });
      }
      if (!targetLanguage || typeof targetLanguage !== 'string') {
        return res.status(400).json({ error: 'Target language is required.' });
      }

      const ai = getGeminiClient();
      const inputList = captions.map((c: { id: string; text: string; startTime: number; endTime: number }) => ({
        id: c.id,
        startTime: c.startTime,
        endTime: c.endTime,
        text: c.text,
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: [
                  `Translate each caption segment naturally into: ${buildLanguageInstruction(targetLanguage)}`,
                  'Preserve the exact id, startTime, and endTime of every segment, and return crisp subtitle-length translations.',
                  `Input captions JSON:\n${JSON.stringify(inputList)}`,
                ].join('\n\n'),
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            'You are a cinematic subtitle translator fluent in all world and Indian languages including Hindi (Devanagari), Hinglish (Romanized Hindi+English), English, Gujarati (ગુજરાતી), Marathi, Punjabi, Tamil, Telugu, Bengali, Urdu, Spanish, French, Arabic, and more. Keep translations concise and timed for on-screen reading.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ['id', 'text'],
                },
              },
            },
            required: ['translations'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as {
        translations?: Array<{ id: string; text: string }>;
      };

      const map = new Map((parsed.translations ?? []).map((t) => [t.id, t.text]));
      const updated = captions.map((c: { id: string; startTime: number; endTime: number; text: string; originalText?: string }) => {
        const translatedText = (map.get(c.id) ?? c.text).trim();
        const wordsArr = translatedText.split(/\s+/).filter(Boolean);
        const dur = Math.max(0.2, c.endTime - c.startTime);
        const step = wordsArr.length > 0 ? dur / wordsArr.length : dur;
        return {
          ...c,
          originalText: c.originalText ?? c.text,
          text: translatedText,
          words: wordsArr.map((w, i) => ({
            word: w,
            startTime: Number((c.startTime + i * step).toFixed(2)),
            endTime: Number((c.startTime + (i + 1) * step).toFixed(2)),
          })),
        };
      });

      serverMetrics.translationsCompleted++;
      return res.json({ captions: updated });
    } catch (error: unknown) {
      console.error('Translation error:', error);
      const message = error instanceof Error ? error.message : 'Failed to translate captions.';
      return res.status(500).json({ error: message });
    }
  });

  // AI B-Roll Studio routes (analysis, generation, uploads, optional stock, FFmpeg export)
  app.use(
    '/api/broll',
    createBrollRouter({
      getGeminiClient,
      getVideoRecord: (id: string) => uploadedVideos.get(id),
      ensureGeminiActiveFile,
    })
  );

  // Explicit JSON error handler for all /api endpoints to prevent HTML error leak
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API Error handler caught:', err);
    if (!res.headersSent) {
      const status = (err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number')
        ? (err as { status: number }).status
        : 500;
      const message = err instanceof Error ? err.message : 'Internal server error processing request.';
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`CineCaption AI server running on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
