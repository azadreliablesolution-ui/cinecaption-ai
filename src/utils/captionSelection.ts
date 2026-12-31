import type { CaptionSegment } from '../types/caption';
import { cloneCaptions } from './formatters';

export interface SelectionModifiers {
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export interface SelectionResult {
  nextIds: string[];
  nextAnchorId: string | null;
  primaryId: string | null;
}

export interface BaseCaptionTiming {
  id: string;
  startTime: number;
  endTime: number;
}

/**
 * Computes Premiere Pro style multi-selection for captions using unique IDs.
 * - Normal click: select only clicked caption.
 * - Shift + Click: continuous range between anchor caption and clicked caption.
 * - Ctrl/Cmd + Click: toggle individual caption without clearing other selections.
 */
export function computeCaptionSelection(
  captions: CaptionSegment[],
  currentIds: string[],
  anchorId: string | null,
  clickedId: string,
  modifiers: SelectionModifiers = {}
): SelectionResult {
  const validIdSet = new Set(captions.map((c) => c.id));
  if (!validIdSet.has(clickedId)) {
    const filtered = Array.from(new Set(currentIds.filter((id) => validIdSet.has(id))));
    return {
      nextIds: filtered,
      nextAnchorId: anchorId && validIdSet.has(anchorId) ? anchorId : filtered[0] ?? null,
      primaryId: filtered[filtered.length - 1] ?? null,
    };
  }

  const cleanCurrent = Array.from(new Set(currentIds.filter((id) => validIdSet.has(id))));
  const isToggle = Boolean(modifiers.ctrlKey || modifiers.metaKey);
  const isRange = Boolean(modifiers.shiftKey);

  if (isRange) {
    const effectiveAnchor =
      (anchorId && validIdSet.has(anchorId) ? anchorId : null) ??
      cleanCurrent[0] ??
      clickedId;
    const anchorIdx = captions.findIndex((c) => c.id === effectiveAnchor);
    const clickedIdx = captions.findIndex((c) => c.id === clickedId);
    if (anchorIdx >= 0 && clickedIdx >= 0) {
      const start = Math.min(anchorIdx, clickedIdx);
      const end = Math.max(anchorIdx, clickedIdx);
      const rangeIds = captions.slice(start, end + 1).map((c) => c.id);
      return {
        nextIds: rangeIds,
        nextAnchorId: effectiveAnchor,
        primaryId: clickedId,
      };
    }
  }

  if (isToggle) {
    const exists = cleanCurrent.includes(clickedId);
    const nextIds = exists
      ? cleanCurrent.filter((id) => id !== clickedId)
      : [...cleanCurrent, clickedId];
    const primaryId = exists ? nextIds[nextIds.length - 1] ?? null : clickedId;
    return {
      nextIds,
      nextAnchorId: nextIds.length > 0 ? (exists ? primaryId : clickedId) : null,
      primaryId,
    };
  }

  return {
    nextIds: [clickedId],
    nextAnchorId: clickedId,
    primaryId: clickedId,
  };
}

/**
 * Moves multiple selected captions along the timeline together while clamping
 * as a single group so relative timing offsets between selected captions are
 * strictly preserved. Does not modify X/Y position, styles, or depth layers.
 */
export function computeBatchTimingMove(
  captions: CaptionSegment[],
  baseTimings: BaseCaptionTiming[],
  deltaSeconds: number,
  maxDuration: number,
  rebuildWords: (
    text: string,
    startTime: number,
    endTime: number,
    existing?: CaptionSegment['words']
  ) => CaptionSegment['words']
): CaptionSegment[] {
  if (baseTimings.length === 0) return captions;
  const safeMax = Math.max(10, maxDuration || 30);
  const baseMap = new Map(baseTimings.map((b) => [b.id, b]));
  const targets = captions.filter((c) => baseMap.has(c.id));
  if (targets.length === 0) return captions;

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const b of baseTimings) {
    if (!captions.some((c) => c.id === b.id)) continue;
    if (b.startTime < minStart) minStart = b.startTime;
    if (b.endTime > maxEnd) maxEnd = b.endTime;
  }
  if (!Number.isFinite(minStart) || !Number.isFinite(maxEnd)) return captions;

  const clampedDelta = Math.max(-minStart, Math.min(safeMax - maxEnd, deltaSeconds));

  return captions
    .map((cap) => {
      const base = baseMap.get(cap.id);
      if (!base) return cap;
      const len = Math.max(0.2, base.endTime - base.startTime);
      const nextStart = Number(Math.max(0, base.startTime + clampedDelta).toFixed(2));
      const nextEnd = Number(Math.max(nextStart + 0.2, base.startTime + clampedDelta + len).toFixed(2));
      return {
        ...cap,
        startTime: nextStart,
        endTime: nextEnd,
        words: rebuildWords(cap.text, nextStart, nextEnd, cap.words),
      };
    })
    .sort((a, b) => a.startTime - b.startTime);
}

/**
 * Moves multiple selected captions in preview X/Y space together while clamping
 * as a single group so relative X/Y positions stay locked.
 */
export function computeBatchPositionMove(
  captions: CaptionSegment[],
  selectedIds: string[],
  deltaX: number,
  deltaY: number,
  resolveDefaultX: () => number,
  resolveDefaultY: () => number
): CaptionSegment[] {
  const idSet = new Set(selectedIds);
  const targets = captions.filter((c) => idSet.has(c.id));
  if (targets.length === 0) return captions;

  let minDx = -Infinity;
  let maxDx = Infinity;
  let minDy = -Infinity;
  let maxDy = Infinity;

  for (const cap of targets) {
    const curX = typeof cap.horizontalOffset === 'number' ? cap.horizontalOffset : resolveDefaultX();
    const curY = typeof cap.verticalOffset === 'number' ? cap.verticalOffset : resolveDefaultY();
    minDx = Math.max(minDx, -48 - curX);
    maxDx = Math.min(maxDx, 48 - curX);
    minDy = Math.max(minDy, 4 - curY);
    maxDy = Math.min(maxDy, 96 - curY);
  }

  const clampedDx = Math.max(minDx, Math.min(maxDx, deltaX));
  const clampedDy = Math.max(minDy, Math.min(maxDy, deltaY));

  return captions.map((cap) => {
    if (!idSet.has(cap.id)) return cap;
    const curX = typeof cap.horizontalOffset === 'number' ? cap.horizontalOffset : resolveDefaultX();
    const curY = typeof cap.verticalOffset === 'number' ? cap.verticalOffset : resolveDefaultY();
    const nextX = Number(Math.max(-48, Math.min(48, curX + clampedDx)).toFixed(2));
    const nextY = Number(Math.max(4, Math.min(96, curY + clampedDy)).toFixed(2));
    return {
      ...cap,
      horizontalOffset: nextX,
      verticalOffset: nextY,
      words: cap.words.map((w) => ({ ...w })),
    };
  });
}

/**
 * Duplicates one or more selected captions with unique IDs, preserving each
 * caption's independent X/Y position, scale, rotation, alignment, font, size,
 * color, animation, SFX, and Behind Subject / In Front layer settings.
 */
export function computeBatchDuplicate(
  captions: CaptionSegment[],
  selectedIds: string[],
  maxDuration: number,
  makeId: (origId: string, idx: number) => string
): { nextCaptions: CaptionSegment[]; duplicatedIds: string[] } {
  const idSet = new Set(selectedIds);
  const targets = cloneCaptions(captions.filter((c) => idSet.has(c.id)));
  if (targets.length === 0) {
    return { nextCaptions: captions, duplicatedIds: [] };
  }

  const minStart = Math.min(...targets.map((c) => c.startTime));
  const maxEnd = Math.max(...targets.map((c) => c.endTime));
  const safeMax = maxDuration > maxEnd ? maxDuration : maxEnd;
  const preferredShift = maxEnd - minStart + 0.15;
  const maxAllowedShift = Math.max(0, safeMax - maxEnd);
  const shift = maxAllowedShift >= 0.25 ? Math.min(preferredShift, maxAllowedShift) : 0;

  const duplicates: CaptionSegment[] = targets.map((cap, idx) => {
    const newId = makeId(cap.id, idx);
    const nextStart = Number((cap.startTime + shift).toFixed(2));
    const nextEnd = Number((cap.endTime + shift).toFixed(2));
    return {
      ...cap,
      id: newId,
      startTime: nextStart,
      endTime: nextEnd,
      words: cap.words.map((w) => ({
        ...w,
        startTime: Number((w.startTime + shift).toFixed(2)),
        endTime: Number((w.endTime + shift).toFixed(2)),
      })),
    };
  });

  const nextCaptions = [...cloneCaptions(captions), ...duplicates].sort(
    (a, b) => a.startTime - b.startTime
  );
  return {
    nextCaptions,
    duplicatedIds: duplicates.map((d) => d.id),
  };
}
