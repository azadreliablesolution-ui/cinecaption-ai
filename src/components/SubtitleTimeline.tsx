import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Scissors,
  Merge,
  Trash2,
  ZoomIn,
  ZoomOut,
  Check,
  X,
  Undo2,
  Redo2,
  ChevronsLeft,
  ChevronsRight,
  Film,
  Volume2,
  Layers,
  BringToFront,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Copy,
} from 'lucide-react';
import type { CaptionDepthLayer, CaptionSegment, CaptionWord } from '../types/caption';
import { formatClock, formatTimecode, resolveEffectiveWordDepth } from '../utils/formatters';
import type { BaseCaptionTiming, SelectionModifiers } from '../utils/captionSelection';

interface SubtitleTimelineProps {
  duration: number;
  currentTime: number;
  captions: CaptionSegment[];
  waveformPeaks: number[];
  videoThumbnails: string[];
  selectedCaptionId: string | null;
  selectedCaptionIds?: string[];
  globalBehindSubject?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onShiftAll: (deltaSeconds: number) => void;
  onSeek: (time: number) => void;
  onSelectCaption: (id: string) => void;
  onSelectCaptionWithModifiers?: (id: string, modifiers: SelectionModifiers) => void;
  onClearSelection?: () => void;
  onBeginTimingEdit?: () => void;
  onUpdateTiming: (id: string, startTime: number, endTime: number) => void;
  onBatchMoveTiming?: (baseTimings: BaseCaptionTiming[], deltaSeconds: number) => void;
  onUpdateText: (id: string, text: string) => void;
  onSetCaptionDepthLayer: (id: string, layer: CaptionDepthLayer) => void;
  onBatchSetCaptionDepthLayer?: (ids: string[], layer: CaptionDepthLayer) => void;
  onSetWordDepthLayer: (id: string, wordIndex: number, layer: CaptionDepthLayer) => void;
  onAddCaptionAtPlayhead: (defaultDepthLayer?: CaptionDepthLayer) => void;
  onSplitSelected: () => void;
  onMergeSelected: () => void;
  onDuplicateSelected?: () => void;
  onDeleteSelected: () => void;
}

type DragMode = 'move' | 'trim-start' | 'trim-end';
type TimelineMode = 'word' | 'line';

export const SubtitleTimeline: React.FC<SubtitleTimelineProps> = ({
  duration,
  currentTime,
  captions,
  waveformPeaks,
  videoThumbnails,
  selectedCaptionId,
  selectedCaptionIds,
  globalBehindSubject = false,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onShiftAll,
  onSeek,
  onSelectCaption,
  onSelectCaptionWithModifiers,
  onClearSelection,
  onBeginTimingEdit,
  onUpdateTiming,
  onBatchMoveTiming,
  onUpdateText,
  onSetCaptionDepthLayer,
  onBatchSetCaptionDepthLayer,
  onSetWordDepthLayer,
  onAddCaptionAtPlayhead,
  onSplitSelected,
  onMergeSelected,
  onDuplicateSelected,
  onDeleteSelected,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const behindTrackRef = useRef<HTMLDivElement | null>(null);
  const frontTrackRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<TimelineMode>('word');
  const [zoom, setZoom] = useState(1.4);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [selectedWord, setSelectedWord] = useState<{
    capId: string;
    wordIndex: number;
  } | null>(null);
  const [editingWordKey, setEditingWordKey] = useState<{
    capId: string;
    wordIndex: number;
  } | null>(null);
  const [wordDraft, setWordDraft] = useState('');
  const [dragHoverLane, setDragHoverLane] = useState<'behind' | 'front' | null>(null);
  const [draggingWord, setDraggingWord] = useState<{
    capId: string;
    wordIndex: number;
    dx: number;
    dy: number;
  } | null>(null);

  const safeDuration = Math.max(10, duration || 30);
  const pxPerSecond = 56 * zoom;
  const trackWidth = Math.max(760, Math.ceil(safeDuration * pxPerSecond));

  const getSegmentWords = (cap: CaptionSegment): CaptionWord[] =>
    cap.words.length > 0
      ? cap.words
      : cap.text
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .map((word) => ({
            word,
            startTime: cap.startTime,
            endTime: cap.endTime,
          }));

  const effectiveSelectedIds =
    selectedCaptionIds && selectedCaptionIds.length > 0
      ? selectedCaptionIds
      : selectedCaptionId
        ? [selectedCaptionId]
        : [];
  const selectedIdSet = new Set(effectiveSelectedIds);
  const isMultiSelected = effectiveSelectedIds.length > 1;
  const selectedIdx = captions.findIndex((c) => c.id === selectedCaptionId);
  const selectedCaption = selectedIdx >= 0 ? captions[selectedIdx] : null;
  const selectedCapWords = selectedCaption ? getSegmentWords(selectedCaption) : [];
  const activeSelectedWordObj =
    mode === 'word' &&
    !isMultiSelected &&
    selectedCaption &&
    selectedWord?.capId === selectedCaption.id
      ? selectedCapWords[selectedWord.wordIndex] ?? null
      : null;
  const isTargetingWord = Boolean(
    mode === 'word' && !isMultiSelected && selectedCaption && activeSelectedWordObj
  );
  const effectiveSelectedDepth: 'behind' | 'front' =
    isTargetingWord && activeSelectedWordObj
      ? resolveEffectiveWordDepth(
          activeSelectedWordObj.depthLayer,
          selectedCaption?.depthLayer,
          globalBehindSubject
        )
      : resolveEffectiveWordDepth(undefined, selectedCaption?.depthLayer, globalBehindSubject);
  const canMerge = !isMultiSelected && selectedIdx >= 0 && selectedIdx < captions.length - 1;

  const selectWithModifiers = (id: string, modifiers: SelectionModifiers = {}) => {
    if (onSelectCaptionWithModifiers) {
      onSelectCaptionWithModifiers(id, modifiers);
    } else {
      onSelectCaption(id);
    }
  };

  const applyDepthToSelection = (layer: 'behind' | 'front') => {
    if (isMultiSelected && onBatchSetCaptionDepthLayer) {
      onBatchSetCaptionDepthLayer(effectiveSelectedIds, layer);
      return;
    }
    if (!selectedCaption) return;
    if (isTargetingWord && selectedWord) {
      onSetWordDepthLayer(selectedCaption.id, selectedWord.wordIndex, layer);
    } else {
      onSetCaptionDepthLayer(selectedCaption.id, layer);
    }
  };

  const tickStep = zoom >= 2 ? 1 : zoom >= 1 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= safeDuration; t += tickStep) {
    ticks.push(t);
  }

  const timelineSectionRef = useRef<HTMLElement | null>(null);

  const activeSelectedWord =
    mode === 'word' &&
    !isMultiSelected &&
    selectedCaption &&
    selectedWord?.capId === selectedCaption.id
      ? selectedWord
      : null;

  useEffect(() => {
    if (isMultiSelected) {
      setSelectedWord(null);
      return;
    }
    setSelectedWord((prev) =>
      prev && prev.capId !== selectedCaptionId ? null : prev
    );
  }, [selectedCaptionId, isMultiSelected]);

  const scrollTimelineToTime = (timeSeconds: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetPx = timeSeconds * pxPerSecond;
    const viewStart = container.scrollLeft;
    const viewWidth = container.clientWidth;
    if (targetPx < viewStart + 40 || targetPx > viewStart + viewWidth - 80) {
      container.scrollTo({
        left: Math.max(0, targetPx - viewWidth * 0.35),
        behavior: 'smooth',
      });
    }
  };

  const stepSelection = (direction: -1 | 1) => {
    if (captions.length === 0) return;

    if (mode === 'word') {
      const flatWords: Array<{ cap: CaptionSegment; wordIndex: number; word: CaptionWord }> = [];
      for (const cap of captions) {
        const words = getSegmentWords(cap);
        words.forEach((word, wordIndex) => {
          flatWords.push({ cap, wordIndex, word });
        });
      }
      if (flatWords.length === 0) return;

      let currentFlatIdx = -1;
      if (selectedWord) {
        currentFlatIdx = flatWords.findIndex(
          (item) =>
            item.cap.id === selectedWord.capId && item.wordIndex === selectedWord.wordIndex
        );
      } else if (selectedCaptionId) {
        currentFlatIdx = flatWords.findIndex((item) => item.cap.id === selectedCaptionId);
      }

      const nextIdx =
        currentFlatIdx === -1
          ? direction === 1
            ? 0
            : flatWords.length - 1
          : Math.max(0, Math.min(flatWords.length - 1, currentFlatIdx + direction));

      const target = flatWords[nextIdx];
      onSelectCaption(target.cap.id);
      setSelectedWord({ capId: target.cap.id, wordIndex: target.wordIndex });
      const seekT = Number(Math.min(target.word.endTime, target.word.startTime + 0.02).toFixed(2));
      onSeek(seekT);
      scrollTimelineToTime(target.word.startTime);
      return;
    }

    // Line mode: step between caption lines
    const baseIdx = selectedIdx >= 0 ? selectedIdx : -1;
    const nextCapIdx =
      baseIdx === -1
        ? direction === 1
          ? 0
          : captions.length - 1
        : Math.max(0, Math.min(captions.length - 1, baseIdx + direction));
    const targetCap = captions[nextCapIdx];
    setSelectedWord(null);
    onSelectCaption(targetCap.id);
    const seekT = Number(Math.min(targetCap.endTime, targetCap.startTime + 0.02).toFixed(2));
    onSeek(seekT);
    scrollTimelineToTime(targetCap.startTime);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        if (effectiveSelectedIds.length > 0 && onDuplicateSelected) {
          e.preventDefault();
          onDuplicateSelected();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();

      if (e.key === 'Escape' && effectiveSelectedIds.length > 0) {
        if (timelineSectionRef.current?.contains(document.activeElement)) {
          e.preventDefault();
          setSelectedWord(null);
          onClearSelection?.();
        }
        return;
      }
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        effectiveSelectedIds.length > 0 &&
        timelineSectionRef.current?.contains(document.activeElement)
      ) {
        e.preventDefault();
        onDeleteSelected();
        return;
      }
      if (e.key === '[' || e.key === ',') {
        if (captions.length === 0) return;
        e.preventDefault();
        stepSelection(-1);
        return;
      }
      if (e.key === ']' || e.key === '.') {
        if (captions.length === 0) return;
        e.preventDefault();
        stepSelection(1);
        return;
      }
      if (key === 'w') {
        e.preventDefault();
        setMode((m) => (m === 'word' ? 'line' : 'word'));
        return;
      }
      if (key === 'l' && isTargetingWord) {
        e.preventDefault();
        setSelectedWord(null);
        return;
      }
      if (key === 'b' || (e.key === 'ArrowUp' && timelineSectionRef.current?.contains(document.activeElement))) {
        if (effectiveSelectedIds.length === 0) return;
        e.preventDefault();
        applyDepthToSelection('behind');
        return;
      }
      if (key === 'f' || (e.key === 'ArrowDown' && timelineSectionRef.current?.contains(document.activeElement))) {
        if (effectiveSelectedIds.length === 0) return;
        e.preventDefault();
        applyDepthToSelection('front');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const didDragRef = useRef(false);
  const handledPointerDownRef = useRef(false);
  const pointerStartedOnClipRef = useRef(false);
  const resetPointerFlagsTimerRef = useRef<number | null>(null);
  const DRAG_DEADZONE_X = 5;
  const DRAG_DEADZONE_Y = 6;

  useEffect(() => {
    return () => {
      if (resetPointerFlagsTimerRef.current !== null) {
        window.clearTimeout(resetPointerFlagsTimerRef.current);
      }
    };
  }, []);

  const clearPendingPointerReset = () => {
    if (resetPointerFlagsTimerRef.current !== null) {
      window.clearTimeout(resetPointerFlagsTimerRef.current);
      resetPointerFlagsTimerRef.current = null;
    }
  };

  const schedulePointerFlagReset = () => {
    clearPendingPointerReset();
    resetPointerFlagsTimerRef.current = window.setTimeout(() => {
      pointerStartedOnClipRef.current = false;
      handledPointerDownRef.current = false;
      didDragRef.current = false;
      resetPointerFlagsTimerRef.current = null;
    }, 0);
  };

  const markClipPointerDown = () => {
    clearPendingPointerReset();
    pointerStartedOnClipRef.current = true;
    const onRelease = () => {
      schedulePointerFlagReset();
      window.removeEventListener('pointerup', onRelease);
      window.removeEventListener('pointercancel', onRelease);
    };
    window.addEventListener('pointerup', onRelease);
    window.addEventListener('pointercancel', onRelease);
  };

  const capturePointerSafely = (el: HTMLElement | null, pointerId: number) => {
    if (!el || typeof el.setPointerCapture !== 'function') return;
    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Ignore if pointer capture is unsupported or pointer is no longer active
    }
  };

  const releasePointerSafely = (el: HTMLElement | null, pointerId: number) => {
    if (!el || typeof el.releasePointerCapture !== 'function') return;
    try {
      if (el.hasPointerCapture?.(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore release errors when browser already released capture
    }
  };

  const focusTimelineSafely = () => {
    const section = timelineSectionRef.current;
    if (!section) return;
    if (document.activeElement !== section && !section.contains(document.activeElement)) {
      section.focus({ preventScroll: true });
    }
  };

  const detectHoverLane = (
    clientY: number,
    currentLane?: 'behind' | 'front'
  ): 'behind' | 'front' | null => {
    const behindRect = behindTrackRef.current?.getBoundingClientRect();
    const frontRect = frontTrackRef.current?.getBoundingClientRect();
    if (currentLane === 'front' && frontRect && clientY < frontRect.top - 4) {
      return 'behind';
    }
    if (currentLane === 'behind' && behindRect && clientY > behindRect.bottom + 4) {
      return 'front';
    }
    if (behindRect && clientY >= behindRect.top - 12 && clientY <= behindRect.bottom) {
      return 'behind';
    }
    if (frontRect && clientY >= frontRect.top && clientY <= frontRect.bottom + 12) {
      return 'front';
    }
    return null;
  };

  const startDragWord = (
    e: React.PointerEvent<HTMLElement>,
    cap: CaptionSegment,
    wordIndex: number,
    currentLane: 'behind' | 'front'
  ) => {
    // Only respond to primary Left Mouse Button (or touch/pen primary contact)
    if (e.button !== 0) return;
    e.stopPropagation();
    markClipPointerDown();
    focusTimelineSafely();
    didDragRef.current = false;
    handledPointerDownRef.current = true;

    const captureTarget = e.currentTarget;
    const activePointerId = e.pointerId;
    capturePointerSafely(captureTarget, activePointerId);

    // Premiere Pro Shift+Left Click (range) and Ctrl/Cmd+Left Click (toggle)
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      setSelectedWord(null);
      selectWithModifiers(cap.id, {
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
      });
      const finishModClick = (ev: PointerEvent) => {
        if (ev.pointerId !== activePointerId) return;
        releasePointerSafely(captureTarget, activePointerId);
        window.removeEventListener('pointerup', finishModClick);
        window.removeEventListener('pointercancel', finishModClick);
      };
      window.addEventListener('pointerup', finishModClick);
      window.addEventListener('pointercancel', finishModClick);
      return;
    }

    const isAlreadyInMulti = selectedIdSet.has(cap.id) && effectiveSelectedIds.length > 1;
    // Select immediately on Left Mouse Button press unless clicking inside an active multi-selection
    // (preserving the group for group-dragging; narrows to single clip on release if not dragged).
    if (!isAlreadyInMulti) {
      selectWithModifiers(cap.id, {});
      setSelectedWord({ capId: cap.id, wordIndex });
    }

    const isGroupDrag = isAlreadyInMulti;
    const batchIds = isGroupDrag ? [...effectiveSelectedIds] : [cap.id];
    const baseTimings: BaseCaptionTiming[] = isGroupDrag
      ? captions
          .filter((c) => selectedIdSet.has(c.id))
          .map((c) => ({ id: c.id, startTime: c.startTime, endTime: c.endTime }))
      : [{ id: cap.id, startTime: cap.startTime, endTime: cap.endTime }];

    const startX = e.clientX;
    const startY = e.clientY;
    const origStart = cap.startTime;
    const origEnd = cap.endTime;
    const len = Math.max(0.25, origEnd - origStart);
    const clickedWordStart = getSegmentWords(cap)[wordIndex]?.startTime ?? cap.startTime;
    let pushedUndo = false;
    let targetLane: 'behind' | 'front' | null = null;
    let lockedAxis: 'pending' | 'horizontal' | 'vertical' = 'pending';

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== activePointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.abs(dx) > DRAG_DEADZONE_X || Math.abs(dy) > DRAG_DEADZONE_Y) {
        didDragRef.current = true;
      }

      if (lockedAxis === 'pending') {
        if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
          lockedAxis = 'vertical';
        } else if (Math.abs(dx) > DRAG_DEADZONE_X && Math.abs(dx) > Math.abs(dy)) {
          lockedAxis = 'horizontal';
        }
      }

      if (lockedAxis === 'vertical') {
        const lane = detectHoverLane(moveEvent.clientY, currentLane);
        targetLane = lane;
        setDragHoverLane(lane && lane !== currentLane ? lane : null);
        setDraggingWord({
          capId: cap.id,
          wordIndex,
          dx: 0,
          dy: Math.max(-52, Math.min(52, dy)),
        });
      } else if (lockedAxis === 'horizontal') {
        targetLane = null;
        setDragHoverLane(null);
        setDraggingWord({ capId: cap.id, wordIndex, dx: 0, dy: 0 });
        if (!pushedUndo) {
          pushedUndo = true;
          onBeginTimingEdit?.();
        }
        const dt = dx / pxPerSecond;
        if (isGroupDrag && onBatchMoveTiming) {
          onBatchMoveTiming(baseTimings, dt);
        } else {
          const maxDur = duration || safeDuration;
          const nextStart = Math.max(0, Math.min(maxDur - len, origStart + dt));
          onUpdateTiming(
            cap.id,
            Number(nextStart.toFixed(2)),
            Number((nextStart + len).toFixed(2))
          );
        }
      }
    };

    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== activePointerId) return;
      releasePointerSafely(captureTarget, activePointerId);
      setDragHoverLane(null);
      setDraggingWord(null);
      if (didDragRef.current) {
        if (targetLane && targetLane !== currentLane) {
          if (isGroupDrag && onBatchSetCaptionDepthLayer) {
            onBatchSetCaptionDepthLayer(batchIds, targetLane);
          } else {
            onSelectCaption(cap.id);
            setSelectedWord({ capId: cap.id, wordIndex });
            onSetWordDepthLayer(cap.id, wordIndex, targetLane);
          }
        }
      } else {
        // Pure Left Click (no drag): if inside a multi-selection, narrow to this clip; always sync preview playhead.
        if (isAlreadyInMulti) {
          selectWithModifiers(cap.id, {});
          setSelectedWord({ capId: cap.id, wordIndex });
        }
        onSeek(clickedWordStart);
      }
      schedulePointerFlagReset();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const startDragBlock = (
    e: React.PointerEvent<HTMLElement>,
    cap: CaptionSegment,
    dragMode: DragMode,
    currentLane?: 'behind' | 'front'
  ) => {
    // Only respond to primary Left Mouse Button (or touch/pen primary contact)
    if (e.button !== 0) return;
    e.stopPropagation();
    markClipPointerDown();
    focusTimelineSafely();
    didDragRef.current = false;
    handledPointerDownRef.current = true;

    const captureTarget = e.currentTarget;
    const activePointerId = e.pointerId;
    capturePointerSafely(captureTarget, activePointerId);

    // Premiere Pro Shift+Left Click (range) and Ctrl/Cmd+Left Click (toggle)
    if (dragMode === 'move' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
      setSelectedWord(null);
      selectWithModifiers(cap.id, {
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
      });
      const finishModClick = (ev: PointerEvent) => {
        if (ev.pointerId !== activePointerId) return;
        releasePointerSafely(captureTarget, activePointerId);
        window.removeEventListener('pointerup', finishModClick);
        window.removeEventListener('pointercancel', finishModClick);
      };
      window.addEventListener('pointerup', finishModClick);
      window.addEventListener('pointercancel', finishModClick);
      return;
    }

    const isAlreadyInMulti =
      dragMode === 'move' && selectedIdSet.has(cap.id) && effectiveSelectedIds.length > 1;
    if (!isAlreadyInMulti) {
      setSelectedWord(null);
      selectWithModifiers(cap.id, {});
    }

    const isGroupDrag = isAlreadyInMulti;
    const batchIds = isGroupDrag ? [...effectiveSelectedIds] : [cap.id];
    const baseTimings: BaseCaptionTiming[] = isGroupDrag
      ? captions
          .filter((c) => selectedIdSet.has(c.id))
          .map((c) => ({ id: c.id, startTime: c.startTime, endTime: c.endTime }))
      : [{ id: cap.id, startTime: cap.startTime, endTime: cap.endTime }];

    let pushedUndo = false;

    const startX = e.clientX;
    const startY = e.clientY;
    const origStart = cap.startTime;
    const origEnd = cap.endTime;
    const minLen = 0.25;
    let targetLane: 'behind' | 'front' | null = null;
    let lockedAxis: 'pending' | 'horizontal' | 'vertical' =
      dragMode === 'move' ? 'pending' : 'horizontal';

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== activePointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.abs(dx) > DRAG_DEADZONE_X || Math.abs(dy) > DRAG_DEADZONE_Y) {
        didDragRef.current = true;
      }

      if (dragMode === 'move') {
        if (lockedAxis === 'pending') {
          if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
            lockedAxis = 'vertical';
          } else if (Math.abs(dx) > DRAG_DEADZONE_X && Math.abs(dx) > Math.abs(dy)) {
            lockedAxis = 'horizontal';
          }
        }

        if (lockedAxis === 'vertical' && currentLane) {
          if (isGroupDrag && onBatchMoveTiming) {
            onBatchMoveTiming(baseTimings, 0);
          } else {
            onUpdateTiming(cap.id, origStart, origEnd);
          }
          const lane = detectHoverLane(moveEvent.clientY, currentLane);
          targetLane = lane;
          setDragHoverLane(lane && lane !== currentLane ? lane : null);
          return;
        }

        if (lockedAxis === 'horizontal') {
          if (!pushedUndo) {
            pushedUndo = true;
            onBeginTimingEdit?.();
          }
          const dt = dx / pxPerSecond;
          if (isGroupDrag && onBatchMoveTiming) {
            onBatchMoveTiming(baseTimings, dt);
          } else {
            const len = origEnd - origStart;
            const nextStart = Math.max(0, Math.min(safeDuration - len, origStart + dt));
            onUpdateTiming(
              cap.id,
              Number(nextStart.toFixed(2)),
              Number((nextStart + len).toFixed(2))
            );
          }
          targetLane = null;
          setDragHoverLane(null);
        }
      } else if (dragMode === 'trim-start') {
        if (!pushedUndo && Math.abs(dx) > 2) {
          pushedUndo = true;
          onBeginTimingEdit?.();
        }
        const dt = dx / pxPerSecond;
        const nextStart = Math.max(0, Math.min(origEnd - minLen, origStart + dt));
        onUpdateTiming(cap.id, Number(nextStart.toFixed(2)), origEnd);
      } else if (dragMode === 'trim-end') {
        if (!pushedUndo && Math.abs(dx) > 2) {
          pushedUndo = true;
          onBeginTimingEdit?.();
        }
        const dt = dx / pxPerSecond;
        const nextEnd = Math.min(safeDuration, Math.max(origStart + minLen, origEnd + dt));
        onUpdateTiming(cap.id, origStart, Number(nextEnd.toFixed(2)));
      }
    };

    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== activePointerId) return;
      releasePointerSafely(captureTarget, activePointerId);
      setDragHoverLane(null);
      if (didDragRef.current) {
        if (dragMode === 'move' && targetLane && currentLane && targetLane !== currentLane) {
          if (isGroupDrag && onBatchSetCaptionDepthLayer) {
            onBatchSetCaptionDepthLayer(batchIds, targetLane);
          } else {
            onSetCaptionDepthLayer(cap.id, targetLane);
          }
        }
      } else if (dragMode === 'move') {
        // Pure Left Click (no drag): narrow multi-selection if needed and sync preview playhead.
        if (isAlreadyInMulti) {
          setSelectedWord(null);
          selectWithModifiers(cap.id, {});
        }
        onSeek(cap.startTime);
      }
      schedulePointerFlagReset();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const handleRulerSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const t = Math.max(0, Math.min(safeDuration, x / pxPerSecond));
    onSeek(Number(t.toFixed(2)));
  };

  const handleEmptyTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || pointerStartedOnClipRef.current) return;
    if (e.target === e.currentTarget) {
      setSelectedWord(null);
      onClearSelection?.();
    }
    handleRulerSeek(e);
  };

  const commitWordEdit = () => {
    if (!editingWordKey) return;
    const cap = captions.find((c) => c.id === editingWordKey.capId);
    if (cap) {
      const words = getSegmentWords(cap).map((w) => w.word);
      const cleaned = wordDraft.trim();
      if (cleaned) {
        words[editingWordKey.wordIndex] = cleaned;
        onUpdateText(cap.id, words.join(' '));
      }
    }
    setEditingWordKey(null);
    setWordDraft('');
  };

  const behindWordCount = captions.reduce(
    (sum, cap) =>
      sum +
      getSegmentWords(cap).filter(
        (w) => resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, globalBehindSubject) === 'behind'
      ).length,
    0
  );
  const frontWordCount = captions.reduce(
    (sum, cap) =>
      sum +
      getSegmentWords(cap).filter(
        (w) => resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, globalBehindSubject) === 'front'
      ).length,
    0
  );
  const behindLineCount = captions.filter((cap) =>
    getSegmentWords(cap).some(
      (w) => resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, globalBehindSubject) === 'behind'
    )
  ).length;
  const frontLineCount = captions.filter((cap) =>
    getSegmentWords(cap).some(
      (w) => resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, globalBehindSubject) === 'front'
    )
  ).length;

  const renderWordLane = (lane: 'behind' | 'front') => {
    const isBehindLane = lane === 'behind';
    const isDropHighlighted = dragHoverLane === lane;

    return (
      <div
        ref={isBehindLane ? behindTrackRef : frontTrackRef}
        onClick={handleEmptyTrackClick}
        className={`relative h-[44px] border-b border-white/[0.06] cursor-pointer transition-colors ${
          isDropHighlighted
            ? isBehindLane
              ? 'bg-cyan-500/20 ring-1 ring-inset ring-cyan-400/70'
              : 'bg-violet-500/20 ring-1 ring-inset ring-violet-400/70'
            : isBehindLane
              ? 'bg-[#071117]'
              : 'bg-[#0A0912]'
        }`}
      >
        {captions.length === 0 && (
          <div className="absolute inset-0 flex items-center px-4 text-[11px] text-zinc-500 pointer-events-none">
            {isBehindLane
              ? 'Behind Subject track — words here appear behind speaker'
              : 'In Front (Aage) track — words here appear in front of speaker'}
          </div>
        )}

        {captions.length > 0 &&
          ((isBehindLane && behindWordCount === 0) || (!isBehindLane && frontWordCount === 0)) && (
            <div className="absolute inset-0 flex items-center px-4 text-[11px] text-zinc-500/80 pointer-events-none">
              {isBehindLane
                ? 'Drag any word/clip UP here or click "↑ Peeche" to put it Behind Subject'
                : 'Drag any word/clip DOWN here or click "↓ Aage" to bring it In Front'}
            </div>
          )}

        {mode === 'word'
          ? captions.map((cap) => {
              const words = getSegmentWords(cap);
              return words.map((w, wIdx) => {
                const effDepth = resolveEffectiveWordDepth(
                  w.depthLayer,
                  cap.depthLayer,
                  globalBehindSubject
                );
                const left = w.startTime * pxPerSecond;
                const nextStart = words[wIdx + 1]?.startTime;
                const rawWidth = (w.endTime - w.startTime) * pxPerSecond - 2;
                const maxGapWidth =
                  typeof nextStart === 'number'
                    ? Math.max(18, (nextStart - w.startTime) * pxPerSecond - 2)
                    : Math.max(22, rawWidth);
                const width = Math.min(maxGapWidth, Math.max(20, rawWidth));
                const isThisWordSelected =
                  activeSelectedWord?.capId === cap.id &&
                  activeSelectedWord?.wordIndex === wIdx;

                // Render a 1-click opposite-lane move target directly above/below the selected word!
                if (effDepth !== lane) {
                  if (!isThisWordSelected) return null;
                  return (
                    <button
                      key={`${cap.id}-target-${wIdx}-${lane}`}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        if (e.button !== 0) return;
                        markClipPointerDown();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (e.button !== 0) return;
                        onSelectCaption(cap.id);
                        onSetWordDepthLayer(cap.id, wIdx, lane);
                      }}
                      title={
                        isBehindLane
                          ? `Move "${w.word}" behind subject`
                          : `Bring "${w.word}" in front (aage)`
                      }
                      style={{ left: `${left}px`, minWidth: `${Math.max(width, 76)}px` }}
                      className={`absolute top-1.5 h-[30px] rounded-md border border-dashed px-2 flex items-center justify-center gap-1 text-[10px] font-bold whitespace-nowrap z-20 cursor-pointer transition-all shadow-md ${
                        isBehindLane
                          ? 'bg-cyan-500/20 hover:bg-cyan-500/35 border-cyan-400/80 text-cyan-200'
                          : 'bg-violet-500/25 hover:bg-violet-500/40 border-violet-400/80 text-violet-100'
                      }`}
                    >
                      {isBehindLane ? (
                        <>
                          <ArrowUp className="w-3 h-3 shrink-0" />
                          <span>Peeche</span>
                        </>
                      ) : (
                        <>
                          <ArrowDown className="w-3 h-3 shrink-0" />
                          <span>Aage</span>
                        </>
                      )}
                    </button>
                  );
                }

                const isActiveWord = currentTime >= w.startTime && currentTime <= w.endTime;
                const isEditingThisWord =
                  editingWordKey?.capId === cap.id && editingWordKey?.wordIndex === wIdx;

                return (
                  <div
                    key={`${cap.id}-w-${wIdx}`}
                    onPointerDown={(e) => {
                      if (isEditingThisWord) return;
                      startDragWord(e, cap, wIdx, lane);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.button !== 0) return;
                      // Selection for real mouse/touch/pen gestures happens in onPointerDown.
                      // Only fall back here for bare synthetic click events with no preceding pointerdown.
                      if (handledPointerDownRef.current || didDragRef.current) return;
                      const hasMod = e.shiftKey || e.ctrlKey || e.metaKey;
                      selectWithModifiers(cap.id, {
                        shiftKey: e.shiftKey,
                        ctrlKey: e.ctrlKey,
                        metaKey: e.metaKey,
                      });
                      if (hasMod) {
                        setSelectedWord(null);
                      } else {
                        setSelectedWord({ capId: cap.id, wordIndex: wIdx });
                        onSeek(w.startTime);
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (didDragRef.current) return;
                      setEditingWordKey({ capId: cap.id, wordIndex: wIdx });
                      setWordDraft(w.word);
                    }}
                    data-caption-id={cap.id}
                    data-selected={selectedIdSet.has(cap.id) ? 'true' : 'false'}
                    title={`${w.word} (${formatTimecode(w.startTime)}) · ${
                      isBehindLane ? 'Behind Subject' : 'In Front (Aage)'
                    } — Shift+Click range, Ctrl+Click multi-select, drag to move`}
                    style={{
                      left: `${left}px`,
                      width: `${width}px`,
                      ...(draggingWord?.capId === cap.id && draggingWord?.wordIndex === wIdx
                        ? {
                            transform: `translate3d(${draggingWord.dx}px, ${draggingWord.dy}px, 0) scale(1.06)`,
                            zIndex: 40,
                          }
                        : {}),
                    }}
                    className={`absolute top-1.5 h-[30px] rounded-md border px-1.5 flex items-center transition-colors cursor-grab active:cursor-grabbing overflow-hidden touch-none ${
                      isThisWordSelected && !isMultiSelected
                        ? isBehindLane
                          ? 'ring-2 ring-cyan-300 bg-cyan-500/35 border-white text-white font-semibold z-20 shadow-md'
                          : 'ring-2 ring-violet-300 bg-violet-600/60 border-white text-white font-semibold z-20 shadow-md'
                        : selectedIdSet.has(cap.id)
                          ? isBehindLane
                            ? 'ring-2 ring-cyan-300/90 bg-cyan-500/30 border-cyan-100 text-white font-semibold z-10 shadow-sm'
                            : 'ring-2 ring-amber-300/90 bg-amber-500/35 border-amber-100 text-white font-semibold z-10 shadow-sm'
                          : isActiveWord
                            ? isBehindLane
                              ? 'bg-cyan-400 border-cyan-100 text-slate-950 font-semibold z-10 shadow-sm'
                              : 'bg-[#D6BE6E] border-amber-200 text-zinc-950 font-semibold z-10 shadow-sm'
                            : isBehindLane
                              ? 'bg-cyan-950/75 border-cyan-400/45 text-cyan-100 hover:bg-cyan-900/80'
                              : 'bg-[#74683E]/55 border-amber-400/30 text-zinc-100 hover:bg-[#8F7F48]/75'
                    }`}
                  >
                    {isEditingThisWord ? (
                      <input
                        autoFocus
                        value={wordDraft}
                        onClick={(e) => e.stopPropagation()}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => setWordDraft(e.target.value)}
                        onBlur={commitWordEdit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitWordEdit();
                          else if (e.key === 'Escape') setEditingWordKey(null);
                        }}
                        className="w-full min-w-[40px] bg-black/80 text-white text-[11px] px-1 rounded focus:outline-none"
                      />
                    ) : (
                      <span className="text-[11px] truncate leading-none">{w.word}</span>
                    )}
                  </div>
                );
              });
            })
          : captions.map((cap) => {
              const lineWords = getSegmentWords(cap);
              const wordsInLane = lineWords.filter(
                (w) =>
                  resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, globalBehindSubject) ===
                  lane
              );
              const hasWordsHere = wordsInLane.length > 0;
              const isMixedSegment =
                hasWordsHere && wordsInLane.length < lineWords.length;

              const left = cap.startTime * pxPerSecond;
              const width = Math.max(36, (cap.endTime - cap.startTime) * pxPerSecond);
              const isSelected = selectedIdSet.has(cap.id);
              const isPrimarySelected = selectedCaptionId === cap.id;
              const isActive = currentTime >= cap.startTime && currentTime <= cap.endTime;

              if (!hasWordsHere) {
                if (!isPrimarySelected || isMultiSelected) return null;
                return (
                  <button
                    key={`${cap.id}-line-target-${lane}`}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      if (e.button !== 0) return;
                      markClipPointerDown();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.button !== 0) return;
                      onSelectCaption(cap.id);
                      onSetCaptionDepthLayer(cap.id, lane);
                    }}
                    style={{ left: `${left}px`, width: `${Math.max(width, 110)}px` }}
                    className={`absolute top-1.5 h-[30px] rounded-md border border-dashed px-2 flex items-center justify-center gap-1 text-[10px] font-bold z-20 cursor-pointer transition-all ${
                      isBehindLane
                        ? 'bg-cyan-500/15 hover:bg-cyan-500/30 border-cyan-400/75 text-cyan-200'
                        : 'bg-violet-500/20 hover:bg-violet-500/35 border-violet-400/75 text-violet-100'
                    }`}
                  >
                    {isBehindLane ? (
                      <>
                        <ArrowUp className="w-3 h-3 shrink-0" />
                        <span>Move Behind Subject</span>
                      </>
                    ) : (
                      <>
                        <ArrowDown className="w-3 h-3 shrink-0" />
                        <span>Bring In Front (Aage)</span>
                      </>
                    )}
                  </button>
                );
              }

              const displayText = isMixedSegment
                ? wordsInLane.map((w) => w.word).join(' ')
                : cap.text;

              return (
                <div
                  key={`${cap.id}-line-${lane}`}
                  onPointerDown={(e) => {
                    if (inlineEditId === cap.id) return;
                    startDragBlock(e, cap, 'move', lane);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.button !== 0) return;
                    // Selection for real mouse/touch/pen gestures happens in onPointerDown.
                    // Only fall back here for bare synthetic click events with no preceding pointerdown.
                    if (handledPointerDownRef.current || didDragRef.current) return;
                    setSelectedWord(null);
                    const hasMod = e.shiftKey || e.ctrlKey || e.metaKey;
                    selectWithModifiers(cap.id, {
                      shiftKey: e.shiftKey,
                      ctrlKey: e.ctrlKey,
                      metaKey: e.metaKey,
                    });
                    if (!hasMod) {
                      onSeek(cap.startTime);
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (didDragRef.current) return;
                    setInlineEditId(cap.id);
                    setInlineDraft(cap.text);
                  }}
                  data-caption-id={cap.id}
                  data-selected={isSelected ? 'true' : 'false'}
                  title="Left-click to select, Shift+Click range, Ctrl+Click toggle, drag to move or switch lanes"
                  style={{ left: `${left}px`, width: `${width}px` }}
                  className={`group absolute top-1.5 h-[30px] rounded-md border transition-colors flex items-center px-2 cursor-grab active:cursor-grabbing touch-none ${
                    isSelected
                      ? isBehindLane
                        ? 'ring-2 ring-cyan-300 bg-cyan-500/40 border-cyan-100 shadow-lg shadow-cyan-950/50 z-10'
                        : 'ring-2 ring-amber-300 bg-violet-600/50 border-amber-100 shadow-lg shadow-violet-950/50 z-10'
                      : isActive
                        ? isBehindLane
                          ? 'bg-cyan-500/25 border-cyan-300/70'
                          : 'bg-amber-500/35 border-amber-300/70'
                        : isBehindLane
                          ? 'bg-cyan-950/60 border-cyan-500/35 hover:border-cyan-400/70'
                          : 'bg-[#1B1B28] border-white/15 hover:border-violet-400/50'
                  }`}
                >
                  <div
                    onPointerDown={(e) => startDragBlock(e, cap, 'trim-start')}
                    onClick={(e) => e.stopPropagation()}
                    title="Drag to adjust start time"
                    className="absolute left-0 top-0 bottom-0 w-1.5 z-20 cursor-ew-resize rounded-l-md hover:bg-violet-400/70"
                  />

                  {inlineEditId === cap.id ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 w-full z-20"
                    >
                      <input
                        autoFocus
                        value={inlineDraft}
                        onChange={(e) => setInlineDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (inlineDraft.trim()) onUpdateText(cap.id, inlineDraft.trim());
                            setInlineEditId(null);
                          } else if (e.key === 'Escape') {
                            setInlineEditId(null);
                          }
                        }}
                        className="w-full min-w-[90px] rounded bg-black/85 border border-violet-400 px-1.5 py-0.5 text-[11px] text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (inlineDraft.trim()) onUpdateText(cap.id, inlineDraft.trim());
                          setInlineEditId(null);
                        }}
                        className="p-0.5 rounded bg-violet-600 text-white"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlineEditId(null)}
                        className="p-0.5 rounded bg-zinc-700 text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1.5 min-w-0 w-full px-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        {isMixedSegment && (
                          <span
                            className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold uppercase leading-none ${
                              isBehindLane
                                ? 'bg-cyan-500/30 text-cyan-100'
                                : 'bg-violet-500/30 text-violet-100'
                            }`}
                          >
                            Mix
                          </span>
                        )}
                        <p className="text-[11px] font-medium text-white truncate">
                          {displayText}
                        </p>
                      </div>
                      {width >= 76 && (
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            if (e.button !== 0) return;
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (e.button !== 0) return;
                            onSelectCaption(cap.id);
                            onSetCaptionDepthLayer(cap.id, isBehindLane ? 'front' : 'behind');
                          }}
                          title={
                            isBehindLane
                              ? 'Bring ONLY this clip In Front (Aage)'
                              : 'Move ONLY this clip Behind Subject (Peeche)'
                          }
                          className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-bold leading-none transition-opacity cursor-pointer ${
                            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          } ${
                            isBehindLane
                              ? 'bg-violet-500/75 hover:bg-violet-500 text-white'
                              : 'bg-cyan-500/80 hover:bg-cyan-400 text-slate-950'
                          }`}
                        >
                          {isBehindLane ? '↓ Aage' : '↑ Peeche'}
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    onPointerDown={(e) => startDragBlock(e, cap, 'trim-end')}
                    onClick={(e) => e.stopPropagation()}
                    title="Drag to adjust end time"
                    className="absolute right-0 top-0 bottom-0 w-1.5 z-20 cursor-ew-resize rounded-r-md hover:bg-violet-400/70"
                  />
                </div>
              );
            })}
      </div>
    );
  };

  return (
    <section
      ref={timelineSectionRef}
      tabIndex={0}
      aria-label="Subtitle Timeline"
      className="w-full shrink-0 border-t border-white/[0.08] bg-[#0B0B10] flex flex-col select-none focus:outline-none"
    >
      {/* Pro Studio Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-white/[0.06] bg-[#101017]">
        <div className="flex items-center gap-2 flex-wrap">
          {/* WORD | LINE Segmented Toggle */}
          <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#09090D] border border-white/10">
            <button
              type="button"
              onClick={() => setMode('word')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'word'
                  ? 'bg-zinc-200 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Word
            </button>
            <button
              type="button"
              onClick={() => setMode('line')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'line'
                  ? 'bg-zinc-200 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Line
            </button>
          </div>

          <div className="h-4 w-px bg-white/10 mx-0.5" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            className="inline-flex items-center justify-center rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-35 disabled:pointer-events-none h-7 w-7 text-zinc-200 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
            className="inline-flex items-center justify-center rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-35 disabled:pointer-events-none h-7 w-7 text-zinc-200 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onAddCaptionAtPlayhead()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-amber-300" />
            {mode === 'word' ? 'Word' : 'Caption'}
          </button>

          <button
            type="button"
            disabled={!selectedCaptionId || isMultiSelected}
            onClick={onSplitSelected}
            title="Split selected caption"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-40 disabled:pointer-events-none px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" />
            Split
          </button>

          <button
            type="button"
            disabled={!canMerge}
            onClick={onMergeSelected}
            title="Merge with next caption"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-40 disabled:pointer-events-none px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
          >
            <Merge className="w-3.5 h-3.5" />
            Merge
          </button>

          {onDuplicateSelected && (
            <button
              type="button"
              disabled={effectiveSelectedIds.length === 0}
              onClick={onDuplicateSelected}
              title={
                isMultiSelected
                  ? `Duplicate ${effectiveSelectedIds.length} selected captions (Ctrl+D)`
                  : 'Duplicate selected caption (Ctrl+D)'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] disabled:opacity-40 disabled:pointer-events-none px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Duplicate
            </button>
          )}

          <button
            type="button"
            disabled={effectiveSelectedIds.length === 0}
            onClick={onDeleteSelected}
            title={
              isMultiSelected
                ? `Delete ${effectiveSelectedIds.length} selected captions (Delete)`
                : 'Delete selected caption (Delete)'
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.04] hover:bg-red-500/20 hover:text-red-200 disabled:opacity-40 disabled:pointer-events-none px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isMultiSelected ? `Delete (${effectiveSelectedIds.length})` : 'Delete'}
          </button>

          {/* Per-Word / Per-Clip Depth Layer Controls (Behind Subject vs In Front / Aage) + Shot Keys */}
          <div className="flex items-center gap-1 ml-1 pl-2 border-l border-white/10 flex-wrap">
            <div className="inline-flex items-center rounded-lg bg-[#09090D] border border-white/10 p-0.5">
              <button
                type="button"
                disabled={captions.length === 0}
                onClick={() => stepSelection(-1)}
                title="Select Previous text/word on timeline (Shortcut: [ or ,)"
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                <kbd className="text-[9px] text-zinc-400 font-mono-tabular">[</kbd>
              </button>
              <span className="px-1.5 text-[11px] text-zinc-200 font-medium max-w-[115px] truncate">
                {isMultiSelected
                  ? `${effectiveSelectedIds.length} selected`
                  : isTargetingWord && activeSelectedWordObj
                    ? `“${activeSelectedWordObj.word}”`
                    : selectedCaption
                      ? `Clip #${selectedIdx + 1}`
                      : 'Select'}
              </span>
              <button
                type="button"
                disabled={captions.length === 0}
                onClick={() => stepSelection(1)}
                title="Select Next text/word on timeline (Shortcut: ] or .)"
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <kbd className="text-[9px] text-zinc-400 font-mono-tabular">]</kbd>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              disabled={effectiveSelectedIds.length === 0}
              onClick={() => applyDepthToSelection('behind')}
              title={
                isMultiSelected
                  ? `Move all ${effectiveSelectedIds.length} selected captions behind subject (Shortcut: B)`
                  : 'Move ONLY the selected word or clip behind subject (Shortcut: B)'
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
                !isMultiSelected && selectedCaption && effectiveSelectedDepth === 'behind'
                  ? 'bg-cyan-500 text-slate-950 shadow-sm'
                  : 'bg-white/[0.05] hover:bg-cyan-500/20 text-cyan-200 border border-cyan-400/25'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Behind</span>
              <kbd
                className={`rounded px-1 text-[9px] font-mono-tabular ${
                  !isMultiSelected && selectedCaption && effectiveSelectedDepth === 'behind'
                    ? 'bg-black/20 text-slate-950'
                    : 'bg-white/10 text-cyan-200'
                }`}
              >
                B
              </kbd>
            </button>
            <button
              type="button"
              disabled={effectiveSelectedIds.length === 0}
              onClick={() => applyDepthToSelection('front')}
              title={
                isMultiSelected
                  ? `Bring all ${effectiveSelectedIds.length} selected captions in front (aage) (Shortcut: F)`
                  : 'Bring ONLY the selected word or clip in front (aage) (Shortcut: F)'
              }
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
                !isMultiSelected && selectedCaption && effectiveSelectedDepth === 'front'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'bg-white/[0.05] hover:bg-violet-500/25 text-violet-200 border border-violet-400/25'
              }`}
            >
              <BringToFront className="w-3.5 h-3.5" />
              <span>In Front</span>
              <kbd
                className={`rounded px-1 text-[9px] font-mono-tabular ${
                  !isMultiSelected && selectedCaption && effectiveSelectedDepth === 'front'
                    ? 'bg-black/25 text-white'
                    : 'bg-white/10 text-violet-200'
                }`}
              >
                F
              </kbd>
            </button>
            {isTargetingWord && selectedCaption && (
              <button
                type="button"
                onClick={() => setSelectedWord(null)}
                title="Switch to apply depth to the whole caption line (Shortcut: L)"
                className="rounded-md bg-white/[0.05] hover:bg-white/[0.12] px-1.5 py-1 text-[10px] font-medium text-zinc-400 hover:text-white cursor-pointer"
              >
                Whole Line [L]
              </button>
            )}
          </div>

          {captions.length > 0 && (
            <div className="hidden md:flex items-center gap-1 ml-1 pl-2 border-l border-white/10">
              <span className="text-[11px] text-zinc-500 mr-1">Sync:</span>
              <button
                type="button"
                onClick={() => onShiftAll(-0.25)}
                title="Shift all captions 0.25s earlier"
                className="inline-flex items-center gap-0.5 rounded-md bg-white/[0.04] hover:bg-white/[0.1] px-2 py-1 text-[11px] font-mono-tabular text-zinc-300"
              >
                <ChevronsLeft className="w-3 h-3" />
                0.25s
              </button>
              <button
                type="button"
                onClick={() => onShiftAll(0.25)}
                title="Shift all captions 0.25s later"
                className="inline-flex items-center gap-0.5 rounded-md bg-white/[0.04] hover:bg-white/[0.1] px-2 py-1 text-[11px] font-mono-tabular text-zinc-300"
              >
                0.25s
                <ChevronsRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4">
          <div className="text-xs font-mono-tabular text-zinc-300">
            <span className="text-violet-300 font-semibold">{formatTimecode(currentTime)}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.3).toFixed(1))))}
              aria-label="Zoom out timeline"
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={0.5}
              max={4}
              step={0.1}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Timeline zoom"
              className="w-20 accent-zinc-200 hidden sm:block"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.3).toFixed(1))))}
              aria-label="Zoom in timeline"
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Track Body: Fixed Left Track Labels + Scrollable Tracks */}
      <div className="flex min-w-0">
        {/* Track Labels Column */}
        <div className="w-[126px] sm:w-[144px] shrink-0 border-r border-white/[0.07] bg-[#0D0D13] flex flex-col">
          <div className="h-7 border-b border-white/[0.06] flex items-center px-2.5 text-[10px] font-medium text-zinc-500">
            Tracks
          </div>
          <div className="h-[44px] px-2 flex items-center justify-between gap-1 text-[11px] font-medium text-cyan-200 border-b border-white/[0.06] bg-cyan-950/20">
            <div className="flex items-center gap-1 min-w-0">
              <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">Behind</span>
              {captions.length > 0 && (
                <span className="rounded bg-cyan-500/20 px-1 py-0.5 text-[9px] font-mono-tabular text-cyan-200 shrink-0">
                  {mode === 'word' ? `${behindWordCount}w` : behindLineCount}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onAddCaptionAtPlayhead('behind')}
              title="Add new text clip on Behind Subject track"
              className="p-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <div className="h-[44px] px-2 flex items-center justify-between gap-1 text-[11px] font-medium text-violet-200 border-b border-white/[0.06] bg-violet-950/15">
            <div className="flex items-center gap-1 min-w-0">
              <BringToFront className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span className="truncate">In Front</span>
              {captions.length > 0 && (
                <span className="rounded bg-violet-500/20 px-1 py-0.5 text-[9px] font-mono-tabular text-violet-200 shrink-0">
                  {mode === 'word' ? `${frontWordCount}w` : frontLineCount}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onAddCaptionAtPlayhead('front')}
              title="Add new text clip on In Front (Aage) track"
              className="p-1 rounded bg-violet-500/20 hover:bg-violet-500/35 text-violet-200 shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <div className="h-[46px] px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-blue-200/80 border-b border-white/[0.05]">
            <Film className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="truncate">Video 1</span>
          </div>
          <div className="h-[34px] px-2.5 flex items-center gap-1.5 text-[11px] font-medium text-emerald-200/80">
            <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">Audio 1</span>
          </div>
        </div>

        {/* Scrollable Track Area */}
        <div
          ref={scrollContainerRef}
          onClick={(e) => {
            if (e.button !== 0 || pointerStartedOnClipRef.current) return;
            if (e.target === e.currentTarget) {
              setSelectedWord(null);
              onClearSelection?.();
            }
          }}
          onWheel={(e) => {
            const container = scrollContainerRef.current;
            if (!container) return;

            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const zoomFactor = e.deltaY < 0 ? 1.12 : 0.88;
              setZoom((z) => Math.max(0.5, Math.min(4, Number((z * zoomFactor).toFixed(2)))));
            } else if (e.shiftKey) {
              e.preventDefault();
              container.scrollLeft += e.deltaY;
            } else {
              e.preventDefault();
              const delta = e.deltaX !== 0 ? e.deltaX : e.deltaY;
              container.scrollLeft += delta;
            }
          }}
          className="flex-1 relative overflow-x-auto overflow-y-hidden"
        >
          <div className="relative" style={{ width: `${trackWidth}px` }}>
            {/* Time Ruler */}
            <div
              onClick={handleRulerSeek}
              className="relative h-7 border-b border-white/[0.06] bg-[#0F0F16] cursor-pointer"
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute top-0 bottom-0 flex flex-col justify-end pointer-events-none"
                  style={{ left: `${t * pxPerSecond}px` }}
                >
                  <span className="text-[10px] font-mono-tabular text-zinc-500 pl-1 pb-0.5">
                    {formatClock(t)}
                  </span>
                  <div className="w-px h-2 bg-white/15" />
                </div>
              ))}
            </div>

            {/* Track 1: Behind Subject (Peeche) */}
            {renderWordLane('behind')}

            {/* Track 2: In Front (Aage) */}
            {renderWordLane('front')}

            {/* Track 3: Video 1 Filmstrip */}
            <div
              onClick={handleEmptyTrackClick}
              className="relative h-[46px] border-b border-white/[0.05] bg-[#0B0B11] overflow-hidden cursor-pointer"
            >
              <div
                className="pointer-events-none h-full flex items-stretch border border-blue-500/30 rounded-sm overflow-hidden bg-[#121622]"
                style={{ width: `${(duration || safeDuration) * pxPerSecond}px` }}
              >
                {videoThumbnails.length > 0 ? (
                  videoThumbnails.map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt=""
                      draggable={false}
                      className="h-full flex-1 object-cover border-r border-black/30 last:border-r-0 pointer-events-none"
                    />
                  ))
                ) : (
                  <div className="flex items-center px-3 text-[11px] text-zinc-500">
                    Video Track
                  </div>
                )}
              </div>
            </div>

            {/* Track 4: Audio 1 Real Waveform */}
            <div
              onClick={handleEmptyTrackClick}
              className="relative h-[34px] bg-[#090A0F] flex items-center cursor-pointer"
            >
              {waveformPeaks.length > 0 ? (
                <div
                  className="pointer-events-none flex items-center justify-between h-[26px] gap-[1px] px-1 rounded-sm border border-emerald-500/25 bg-emerald-950/20"
                  style={{ width: `${(duration || safeDuration) * pxPerSecond}px` }}
                >
                  {waveformPeaks.map((peak, idx) => (
                    <div
                      key={idx}
                      className="flex-1 rounded-full bg-emerald-400/70"
                      style={{
                        height: `${Math.max(12, Math.round(peak * 90))}%`,
                      }}
                    />
                  ))}
                </div>
              ) : (
                <span className="text-[10px] text-zinc-600 pl-3 pointer-events-none">
                  Audio Waveform
                </span>
              )}
            </div>

            {/* Playhead Needle */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-20"
              style={{ left: `${currentTime * pxPerSecond}px` }}
            >
              <div className="w-2.5 h-2.5 -ml-[5px] bg-white rotate-45 rounded-[2px] shadow" />
              <div className="w-0.5 h-full -ml-[1px] bg-white/90" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
