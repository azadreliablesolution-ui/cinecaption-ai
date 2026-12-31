import type { BrollAspectRatio } from '../types/broll';

export interface FittedSize {
  width: number;
  height: number;
}

/**
 * Computes the largest rectangle matching (aspectWidth : aspectHeight) that
 * fits strictly inside (containerWidth x containerHeight) without cropping,
 * stretching, or overflowing.
 */
export function computeFittedVideoSize(
  containerWidth: number,
  containerHeight: number,
  aspectWidth: number,
  aspectHeight: number
): FittedSize {
  const safeBoxW = Math.max(0, Math.floor(containerWidth));
  const safeBoxH = Math.max(0, Math.floor(containerHeight));
  if (safeBoxW === 0 || safeBoxH === 0) {
    return { width: 0, height: 0 };
  }

  const ratio =
    Number.isFinite(aspectWidth) &&
    Number.isFinite(aspectHeight) &&
    aspectWidth > 0 &&
    aspectHeight > 0
      ? aspectWidth / aspectHeight
      : 16 / 9;

  let width = safeBoxW;
  let height = width / ratio;

  if (height > safeBoxH) {
    height = safeBoxH;
    width = height * ratio;
  }

  return {
    width: Math.max(1, Math.floor(width)),
    height: Math.max(1, Math.floor(height)),
  };
}

/**
 * Resolves the target aspect ratio dimensions for preview framing.
 */
export function resolvePreviewAspectDimensions(
  ratio: BrollAspectRatio,
  sourceWidth: number,
  sourceHeight: number
): { width: number; height: number } {
  switch (ratio) {
    case '9:16':
      return { width: 9, height: 16 };
    case '16:9':
      return { width: 16, height: 9 };
    case '1:1':
      return { width: 1, height: 1 };
    case '4:5':
      return { width: 4, height: 5 };
    case 'original':
    default:
      if (sourceWidth > 0 && sourceHeight > 0) {
        return { width: sourceWidth, height: sourceHeight };
      }
      return { width: 16, height: 9 };
  }
}
