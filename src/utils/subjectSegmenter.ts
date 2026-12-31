import { FilesetResolver, ImageSegmenter, type ImageSegmenterResult } from '@mediapipe/tasks-vision';

export type SegmenterStatus = 'idle' | 'loading' | 'ready' | 'error';

let segmenterPromise: Promise<ImageSegmenter> | null = null;
let segmenterInstance: ImageSegmenter | null = null;
let segmenterStatus: SegmenterStatus = 'idle';
let lastMonotonicTimestampMs = 0;

// Reusable offscreen buffers to prevent per-frame GC churn
let alphaCanvas: HTMLCanvasElement | null = null;
let alphaCtx: CanvasRenderingContext2D | null = null;
let alphaImageData: ImageData | null = null;

export function getSubjectSegmenterStatus(): SegmenterStatus {
  return segmenterStatus;
}

export async function initSubjectSegmenter(): Promise<ImageSegmenter> {
  if (segmenterInstance) {
    segmenterStatus = 'ready';
    return segmenterInstance;
  }
  if (segmenterPromise) {
    return segmenterPromise;
  }

  segmenterStatus = 'loading';
  segmenterPromise = (async () => {
    try {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm');
      let instance: ImageSegmenter;
      try {
        instance = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/models/selfie_segmenter.tflite',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      } catch {
        // Fallback to CPU delegate if WebGL2/GPU context is unavailable
        instance = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/models/selfie_segmenter.tflite',
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
      }
      segmenterInstance = instance;
      segmenterStatus = 'ready';
      return instance;
    } catch (err) {
      segmenterStatus = 'error';
      segmenterPromise = null;
      throw err;
    }
  })();

  return segmenterPromise;
}

export interface SubjectMaskOptions {
  threshold?: number; // 0.2 .. 0.85, default 0.48
  softness?: number;  // 0 .. 6 px blur, default 1.5
}

export interface SubjectCutoutMetrics {
  drawn: boolean;
  centerX: number;
  shoulderY: number;
  hasSubject: boolean;
}

/**
 * Segments the foreground person/subject from the current video frame,
 * composites ONLY the subject pixels onto `outputCanvas`, and returns subject motion metrics.
 */
export function renderSubjectCutoutToCanvas(
  video: HTMLVideoElement,
  outputCanvas: HTMLCanvasElement,
  options: SubjectMaskOptions = {}
): SubjectCutoutMetrics | null {
  if (!segmenterInstance || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const outW = outputCanvas.width;
  const outH = outputCanvas.height;
  if (outW <= 0 || outH <= 0) return null;

  const outCtx = outputCanvas.getContext('2d');
  if (!outCtx) return null;

  const threshold = options.threshold ?? 0.48;
  const softness = options.softness ?? 1.5;

  // Monotonically increasing timestamp prevents MediaPipe timestamp errors when scrubbing/looping
  const nowMs = Math.round(performance.now());
  const ts = nowMs > lastMonotonicTimestampMs ? nowMs : lastMonotonicTimestampMs + 16;
  lastMonotonicTimestampMs = ts;

  let metrics: SubjectCutoutMetrics | null = null;

  segmenterInstance.segmentForVideo(video, ts, (result: ImageSegmenterResult) => {
    const masks = result.confidenceMasks;
    if (!masks || masks.length === 0) return;

    // Binary segmentation in MediaPipe ImageSegmenter may return [bg, fg] or [fg]
    const fgMask = masks.length > 1 ? masks[1] : masks[0];
    const mW = fgMask.width;
    const mH = fgMask.height;
    const conf = fgMask.getAsFloat32Array();
    if (!conf || conf.length === 0 || mW <= 0 || mH <= 0) return;

    if (!alphaCanvas) {
      alphaCanvas = document.createElement('canvas');
      alphaCtx = alphaCanvas.getContext('2d');
    }
    if (!alphaCtx) return;

    if (alphaCanvas.width !== mW || alphaCanvas.height !== mH) {
      alphaCanvas.width = mW;
      alphaCanvas.height = mH;
      alphaImageData = alphaCtx.createImageData(mW, mH);
    } else if (!alphaImageData) {
      alphaImageData = alphaCtx.createImageData(mW, mH);
    }

    const data = alphaImageData.data;
    const edgeBand = 0.14;
    const low = Math.max(0.02, threshold - edgeBand);
    const high = Math.min(0.98, threshold + edgeBand);
    const span = Math.max(0.01, high - low);

    let sumX = 0;
    let fgCount = 0;
    let minY = mH;
    let maxY = 0;

    for (let i = 0; i < conf.length; i++) {
      const c = conf[i];
      let alpha = 0;
      if (c >= high) {
        alpha = 255;
      } else if (c > low) {
        // Smoothstep ramp for crisp, natural hair & shoulder edges
        const t = (c - low) / span;
        alpha = Math.round(t * t * (3 - 2 * t) * 255);
      }

      if (c >= threshold) {
        const x = i % mW;
        const y = (i / mW) | 0;
        sumX += x;
        fgCount++;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }

      const p = i * 4;
      data[p] = 0;
      data[p + 1] = 0;
      data[p + 2] = 0;
      data[p + 3] = alpha;
    }

    alphaCtx.putImageData(alphaImageData, 0, 0);

    outCtx.clearRect(0, 0, outW, outH);
    outCtx.save();
    if (softness > 0) {
      outCtx.filter = `blur(${softness}px)`;
    }
    outCtx.drawImage(alphaCanvas, 0, 0, outW, outH);
    outCtx.filter = 'none';
    outCtx.globalCompositeOperation = 'source-in';
    outCtx.drawImage(video, 0, 0, outW, outH);
    outCtx.restore();

    const hasSubject = fgCount > mW * mH * 0.012 && maxY > minY;
    const centerX = hasSubject ? Math.max(0.2, Math.min(0.8, sumX / fgCount / mW)) : 0.5;
    const subjectHeight = hasSubject ? (maxY - minY) / mH : 0.6;
    const shoulderY = hasSubject
      ? Math.max(0.18, Math.min(0.62, minY / mH + subjectHeight * 0.18))
      : 0.3;

    metrics = {
      drawn: true,
      centerX,
      shoulderY,
      hasSubject,
    };
  });

  return metrics;
}

