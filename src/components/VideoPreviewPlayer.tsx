import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  Smartphone,
  Pencil,
  Check,
  X,
  AudioLines,
  Move,
  Layers,
  BringToFront,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type {
  CaptionDepthLayer,
  CaptionSegment,
  CaptionStyleConfig,
  CaptionWord,
  VideoMetadata,
} from '../types/caption';
import {
  formatTimecode,
  hexToRgba,
  splitTwoTierWords,
  splitEmojiAndText,
  resolveEffectiveWordDepth,
  getDefaultVerticalOffset,
  getDefaultHorizontalOffset,
  offsetPctToPx,
  DEFAULT_REFERENCE_WIDTH,
  DEFAULT_REFERENCE_HEIGHT,
} from '../utils/formatters';
import { loadGoogleFont } from '../utils/fontLoader';
import { computeFittedVideoSize } from '../utils/previewLayout';
import {
  getSfxLabel,
  playCaptionSfx,
  resolveSfxForCaption,
  resolveSfxForCaptionSegment,
  resolveWordTickSfx,
  resumeSharedSfxContext,
} from '../utils/soundEffects';
import {
  getSubjectSegmenterStatus,
  initSubjectSegmenter,
  renderSubjectCutoutToCanvas,
  type SegmenterStatus,
} from '../utils/subjectSegmenter';
import { VideoReelFxOverlay } from './VideoReelFxOverlay';

interface VideoPreviewPlayerProps {
  video: VideoMetadata;
  captions: CaptionSegment[];
  styleConfig: CaptionStyleConfig;
  currentTime: number;
  isPlaying: boolean;
  selectedCaptionId: string | null;
  selectedCaptionIds?: string[];
  onTimeUpdate: (time: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onSeekRequest: number | null;
  onSelectCaption: (id: string) => void;
  onUpdateCaptionText: (id: string, newText: string) => void;
  onUpdateCaptionPosition?: (id: string, verticalOffset: number, horizontalOffset: number) => void;
  onSetCaptionDepthLayer?: (id: string, layer: CaptionDepthLayer) => void;
  onBatchSetCaptionDepthLayer?: (ids: string[], layer: CaptionDepthLayer) => void;
  onApplyDepthToAll?: (layer: 'behind' | 'front') => void;
  onVideoMetadataLoaded: (duration: number, width: number, height: number) => void;
  onReplaceVideo?: () => void;
  onUpdateStyle?: (patch: Partial<CaptionStyleConfig>) => void;
  videoThumbnails?: string[];
  onOpenReelFx?: () => void;
  onBeginPositionEdit?: () => void;
}

export const VideoPreviewPlayer: React.FC<VideoPreviewPlayerProps> = ({
  video,
  captions,
  styleConfig,
  currentTime,
  isPlaying,
  selectedCaptionId,
  selectedCaptionIds,
  onTimeUpdate,
  onPlayStateChange,
  onSeekRequest,
  onSelectCaption,
  onUpdateCaptionText,
  onUpdateCaptionPosition,
  onSetCaptionDepthLayer,
  onBatchSetCaptionDepthLayer,
  onApplyDepthToAll,
  onVideoMetadataLoaded,
  onReplaceVideo,
  onUpdateStyle,
  videoThumbnails,
  onOpenReelFx,
  onBeginPositionEdit,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const subjectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedSubjectRef = useRef({ centerX: 0.5, shoulderY: 0.3, active: false });
  const lastSfxCaptionIdRef = useRef<string | null>(null);
  const lastSfxWordKeyRef = useRef<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [stageWidth, setStageWidth] = useState(540);
  const [canvasBounds, setCanvasBounds] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isMoveDragging, setIsMoveDragging] = useState(false);
  const isMoveDraggingRef = useRef(false);
  const [maskStatus, setMaskStatus] = useState<SegmenterStatus>(() => getSubjectSegmenterStatus());

  // Measure the pure preview canvas wrapper so the fitted video stage stays dead-center
  // across 9:16, 16:9, 1:1, 4:5, and window/panel resizes without stretching or cropping.
  useEffect(() => {
    const el = previewCanvasRef.current;
    if (!el) return;
    const updateBounds = (rect?: DOMRectReadOnly) => {
      const w = rect ? rect.width : el.clientWidth;
      const h = rect ? rect.height : el.clientHeight;
      if (w > 0 && h > 0) {
        setCanvasBounds((prev) =>
          Math.abs(prev.width - w) < 0.5 && Math.abs(prev.height - h) < 0.5
            ? prev
            : { width: w, height: h }
        );
      }
    };
    updateBounds();
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateBounds(entry.contentRect);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fittedStageSize = computeFittedVideoSize(
    Math.max(0, canvasBounds.width - 16),
    Math.max(0, canvasBounds.height - 16),
    video.width,
    video.height
  );

  // Sync proportional caption font scale to the actual rendered video stage width
  useEffect(() => {
    if (fittedStageSize.width > 0) {
      setStageWidth(fittedStageSize.width);
    } else if (stageRef.current?.clientWidth) {
      setStageWidth(stageRef.current.clientWidth);
    }
  }, [fittedStageSize.width]);

  useEffect(() => {
    loadGoogleFont(styleConfig.fontFamily);
    if (styleConfig.kickerFontFamily) {
      loadGoogleFont(styleConfig.kickerFontFamily);
    }
  }, [styleConfig.fontFamily, styleConfig.kickerFontFamily]);

  // Global playback shortcuts (Spacebar play/pause, Left/Right seek)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        const vid = videoRef.current;
        if (!vid || editingId) return;
        if (vid.paused) {
          resumeSharedSfxContext();
          vid.play().catch(() => {});
        } else {
          vid.pause();
        }
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? -0.1 : -1;
        const vid = videoRef.current;
        if (vid) {
          const next = Math.max(0, vid.currentTime + step);
          vid.currentTime = next;
          onTimeUpdate(next);
        }
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 0.1 : 1;
        const vid = videoRef.current;
        if (vid) {
          const next = Math.min(vid.duration || 0, vid.currentTime + step);
          vid.currentTime = next;
          onTimeUpdate(next);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingId]);

  // Handle external seek requests (timeline click, caption list click)
  useEffect(() => {
    if (onSeekRequest !== null && videoRef.current) {
      videoRef.current.currentTime = Math.max(0, Math.min(onSeekRequest, video.duration || 99999));
      onTimeUpdate(videoRef.current.currentTime);
    }
  }, [onSeekRequest, video.duration]);

  // Smooth RAF time sync while playing for crisp word-level karaoke highlighting
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      if (videoRef.current && !videoRef.current.paused) {
        onTimeUpdate(videoRef.current.currentTime);
        rafId = requestAnimationFrame(tick);
      }
    };
    if (isPlaying) {
      rafId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const activeCaptions = captions.filter(
    (c) => currentTime >= c.startTime && currentTime <= c.endTime
  );
  const activeCaption = activeCaptions[0];
  const activeReelFx = styleConfig.reelFx;
  const fxReplacesPlainText =
    Boolean(activeCaption) &&
    (activeReelFx === 'stacked-word' ||
      activeReelFx === 'photo-text' ||
      activeReelFx === 'map-card');

  // Crisp one-shot zoom-blur punch directly on the real <video> element without unmounting it
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || activeReelFx !== 'zoom-blur' || !activeCaption?.id) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      vid.animate(
        [
          { transform: 'scale(1.26)', filter: 'blur(6px) brightness(1.16) saturate(1.25)' },
          { transform: 'scale(1.04)', filter: 'blur(0px) brightness(1.02) saturate(1.08)', offset: 0.42 },
          { transform: 'scale(1)', filter: 'blur(0px) brightness(1) saturate(1)' },
        ],
        { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    } catch {
      // ignore if browser blocks WAAPI filter animation
    }
  }, [activeReelFx, activeCaption?.id]);

  const getSegmentWordList = (cap: CaptionSegment): CaptionWord[] =>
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

  const hasAnyBehindClip =
    Boolean(styleConfig.behindSubject) ||
    captions.some(
      (c) =>
        c.depthLayer === 'behind' ||
        c.words.some((w) => w.depthLayer === 'behind')
    );

  const activeHasBehindWords =
    activeCaptions.length > 0
      ? activeCaptions.some((cap) =>
          getSegmentWordList(cap).some(
            (w) =>
              resolveEffectiveWordDepth(
                w.depthLayer,
                cap.depthLayer,
                styleConfig.behindSubject
              ) === 'behind'
          )
        )
      : Boolean(styleConfig.behindSubject);

  const targetDockCap =
    (selectedCaptionId ? captions.find((c) => c.id === selectedCaptionId) : undefined) ??
    activeCaption ??
    null;
  const targetDockCapIdx = targetDockCap
    ? captions.findIndex((c) => c.id === targetDockCap.id)
    : -1;
  const targetDockWords = targetDockCap ? getSegmentWordList(targetDockCap) : [];
  const targetHasBehind = targetDockWords.some(
    (w) =>
      resolveEffectiveWordDepth(
        w.depthLayer,
        targetDockCap?.depthLayer,
        styleConfig.behindSubject
      ) === 'behind'
  );
  const targetHasFront = targetDockWords.some(
    (w) =>
      resolveEffectiveWordDepth(
        w.depthLayer,
        targetDockCap?.depthLayer,
        styleConfig.behindSubject
      ) === 'front'
  );
  const targetDepthState: 'behind' | 'front' | 'mixed' | 'none' = !targetDockCap
    ? 'none'
    : targetHasBehind && targetHasFront
      ? 'mixed'
      : targetHasBehind
        ? 'behind'
        : 'front';

  const activeMotionTracking =
    activeHasBehindWords &&
    (Boolean(styleConfig.autoSubjectMotion) ||
      activeCaptions.some(
        (cap) =>
          cap.depthLayer === 'behind' ||
          cap.words.some((w) => w.depthLayer === 'behind')
      ));

  const applyMotionTransforms = (deltaX: number, deltaY: number) => {
    if (isMoveDraggingRef.current) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const els = stageEl.querySelectorAll<HTMLElement>('[data-caption-motion="true"]');
    els.forEach((el) => {
      el.style.transform = `translate3d(${deltaX.toFixed(1)}px, ${deltaY.toFixed(1)}px, 0)`;
    });
  };

  // Initialize MediaPipe AI Subject Segmenter when any clip/word or global style uses Behind-Subject mode
  useEffect(() => {
    if (!hasAnyBehindClip) {
      const canvas = subjectCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    let cancelled = false;
    if (getSubjectSegmenterStatus() !== 'ready') {
      setMaskStatus('loading');
    }
    initSubjectSegmenter()
      .then(() => {
        if (!cancelled) setMaskStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setMaskStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [hasAnyBehindClip]);

  // Reset behind-layer subject tracking delta when disabled or paused
  useEffect(() => {
    if (!activeMotionTracking || !isPlaying) {
      smoothedSubjectRef.current.active = false;
      applyMotionTransforms(0, 0);
    }
  }, [activeMotionTracking, isPlaying, stageWidth, activeCaptions.length]);

  // Render real-time foreground subject cutout above z-20 behind-subject layer and below z-[28] front layer
  useEffect(() => {
    const canvas = subjectCanvasRef.current;
    if (!activeHasBehindWords) {
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }
    if (maskStatus !== 'ready') return;

    const vid = videoRef.current;
    if (!vid || !canvas) return;

    const syncCanvasSize = () => {
      const vw = vid.videoWidth || video.width || 720;
      const vh = vid.videoHeight || video.height || 1280;
      if (vw > 0 && vh > 0) {
        const targetW = Math.min(540, vw);
        const targetH = Math.round(targetW * (vh / vw));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }
    };

    const drawMaskFrame = () => {
      syncCanvasSize();
      const metrics = renderSubjectCutoutToCanvas(vid, canvas, {
        threshold: styleConfig.subjectMaskThreshold ?? 0.48,
        softness: styleConfig.subjectMaskSoftness ?? 1.5,
      });

      const stageW = stageRef.current?.clientWidth || stageWidth;
      const stageH = stageRef.current?.clientHeight || Math.round(stageW * 1.35);

      if (activeMotionTracking && isPlaying && metrics?.hasSubject) {
        const smooth = smoothedSubjectRef.current;
        const alpha = smooth.active ? 0.16 : 1;
        smooth.centerX = smooth.centerX + (metrics.centerX - smooth.centerX) * alpha;
        smooth.shoulderY = smooth.shoulderY + (metrics.shoulderY - smooth.shoulderY) * alpha;
        smooth.active = true;

        const deltaX = Math.max(-0.22, Math.min(0.22, smooth.centerX - 0.5)) * stageW;
        const deltaY = Math.max(-0.07, Math.min(0.07, (smooth.shoulderY - 0.3) * 0.55)) * stageH;
        applyMotionTransforms(deltaX, deltaY);
      } else {
        smoothedSubjectRef.current.active = false;
        applyMotionTransforms(0, 0);
      }
    };

    drawMaskFrame();

    const onSeeked = () => drawMaskFrame();
    vid.addEventListener('seeked', onSeeked);
    vid.addEventListener('loadeddata', onSeeked);

    let rafId = 0;
    const loop = () => {
      if (vid && !vid.paused && !vid.ended) {
        drawMaskFrame();
        rafId = requestAnimationFrame(loop);
      }
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      vid.removeEventListener('seeked', onSeeked);
      vid.removeEventListener('loadeddata', onSeeked);
      cancelAnimationFrame(rafId);
    };
  }, [
    activeHasBehindWords,
    activeMotionTracking,
    styleConfig.horizontalOffset,
    styleConfig.subjectMaskThreshold,
    styleConfig.subjectMaskSoftness,
    maskStatus,
    isPlaying,
    currentTime,
    stageWidth,
    video.width,
    video.height,
  ]);

  // Sync context-aware caption text + video sound effects while playing
  useEffect(() => {
    const vid = videoRef.current;
    if (!isPlaying || isMuted || vid?.seeking || styleConfig.sfxPreset === 'none') {
      lastSfxCaptionIdRef.current = null;
      lastSfxWordKeyRef.current = null;
      return;
    }

    resumeSharedSfxContext();

    const activeMatches = captions.filter(
      (c) => currentTime >= c.startTime && currentTime <= c.endTime
    );
    const active = activeMatches[activeMatches.length - 1];
    if (!active) {
      lastSfxCaptionIdRef.current = null;
      lastSfxWordKeyRef.current = null;
      return;
    }

    const activeIdx = captions.findIndex((c) => c.id === active.id);
    const sfxKind = resolveSfxForCaptionSegment(active, styleConfig, activeIdx, {
      duration: video.duration,
      width: video.width,
      height: video.height,
      name: video.name,
    });
    if (sfxKind === 'none') return;
    const volume = styleConfig.sfxVolume ?? 0.65;
    const triggerMode = styleConfig.sfxTrigger ?? 'line';

    if (active.id !== lastSfxCaptionIdRef.current) {
      lastSfxCaptionIdRef.current = active.id;
      const wIdx = active.words.findIndex(
        (w) => currentTime >= w.startTime && currentTime <= w.endTime
      );
      lastSfxWordKeyRef.current = wIdx >= 0 ? `${active.id}:${wIdx}` : null;
      playCaptionSfx(sfxKind, volume, false);
    } else if (triggerMode === 'word' && active.words.length > 0) {
      const wIdx = active.words.findIndex(
        (w) => currentTime >= w.startTime && currentTime <= w.endTime
      );
      if (wIdx > 0) {
        const wordKey = `${active.id}:${wIdx}`;
        if (wordKey !== lastSfxWordKeyRef.current) {
          lastSfxWordKeyRef.current = wordKey;
          const tickKind = resolveWordTickSfx(
            active.words[wIdx]?.word || '',
            sfxKind,
            styleConfig
          );
          playCaptionSfx(tickKind, volume, true);
        }
      }
    }
  }, [isPlaying, isMuted, currentTime, captions, styleConfig, video.duration, video.width, video.height, video.name]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (editingId) return;
    if (vid.paused) {
      resumeSharedSfxContext();
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const skipBy = (delta: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const next = Math.max(0, Math.min((vid.duration || 0), vid.currentTime + delta));
    vid.currentTime = next;
    onTimeUpdate(next);
  };

  const cycleSpeed = () => {
    const speeds = [0.75, 1, 1.25, 1.5];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const startInlineEdit = (caption: CaptionSegment) => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    onSelectCaption(caption.id);
    setEditingId(caption.id);
    setDraftText(caption.text);
  };

  const commitInlineEdit = () => {
    if (editingId && draftText.trim()) {
      onUpdateCaptionText(editingId, draftText.trim());
    }
    setEditingId(null);
  };

  const cancelInlineEdit = () => {
    setEditingId(null);
    setDraftText('');
  };

  const scale = Math.max(0.55, Math.min(1.25, stageWidth / 460));

  const buildTextShadow = () => {
    const parts: string[] = [];
    if (styleConfig.outlineWidth > 0) {
      const w = styleConfig.outlineWidth;
      const c = styleConfig.outlineColor;
      parts.push(
        `-${w}px -${w}px 0 ${c}`,
        `${w}px -${w}px 0 ${c}`,
        `-${w}px ${w}px 0 ${c}`,
        `${w}px ${w}px 0 ${c}`,
        `0 -${w}px 0 ${c}`,
        `0 ${w}px 0 ${c}`,
        `-${w}px 0 0 ${c}`,
        `${w}px 0 0 ${c}`
      );
    }
    if (styleConfig.shadowBlur > 0) {
      parts.push(`0 3px ${styleConfig.shadowBlur}px ${styleConfig.shadowColor}`);
    }
    return parts.length > 0 ? parts.join(', ') : 'none';
  };

  const duration = video.duration || 0.01;
  const progressPct = Math.min(100, Math.max(0, (currentTime / duration) * 100));

  return (
    <div className="flex flex-col h-full w-full min-h-0 min-w-0 items-center justify-between gap-2.5 p-2.5 md:p-3.5 overflow-hidden">
      {/* Cinema Video Viewport + Side Tool Dock (Separated so video stays mathematically centered) */}
      <div className="relative flex-1 w-full min-h-[260px] lg:min-h-0 flex flex-col sm:flex-row items-stretch overflow-hidden rounded-2xl bg-[#050508] border border-white/[0.08]">
        <div
          ref={previewCanvasRef}
          className="relative flex-1 min-w-0 min-h-[260px] sm:min-h-0 w-full h-full flex items-center justify-center overflow-hidden p-2 bg-[#050508]"
        >
          <div
            ref={stageRef}
            className="relative flex items-center justify-center overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/[0.08] shrink-0"
            style={
              fittedStageSize.width > 0 && fittedStageSize.height > 0
                ? {
                    width: `${fittedStageSize.width}px`,
                    height: `${fittedStageSize.height}px`,
                  }
                : {
                    aspectRatio:
                      video.width && video.height ? `${video.width} / ${video.height}` : '16 / 9',
                    maxHeight: '100%',
                    maxWidth: '100%',
                  }
            }
          >
            <video
              ref={videoRef}
              src={video.objectUrl}
              playsInline
              muted={isMuted}
              onClick={togglePlay}
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                onVideoMetadataLoaded(el.duration || 0, el.videoWidth || 0, el.videoHeight || 0);
              }}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onPlay={() => onPlayStateChange(true)}
              onPause={() => onPlayStateChange(false)}
              onEnded={() => onPlayStateChange(false)}
              className={`w-full h-full object-contain cursor-pointer bg-black transition-[filter] duration-300 ${
                activeReelFx === 'bw-cards' ? 'grayscale contrast-125 brightness-75' : ''
              }`}
            />

          {/* Live Reel FX Visual Layer (01–10) */}
          {activeReelFx && (
            <VideoReelFxOverlay
              reelFx={activeReelFx}
              activeCaption={activeCaption}
              fallbackText={styleConfig.previewSample}
              currentTime={currentTime}
              videoThumbnails={videoThumbnails}
              isPlaying={isPlaying}
              stageWidth={stageWidth}
              verticalOffset={
                activeCaption && typeof activeCaption.verticalOffset === 'number'
                  ? activeCaption.verticalOffset
                  : styleConfig.verticalOffset
              }
              horizontalOffset={
                activeCaption && typeof activeCaption.horizontalOffset === 'number'
                  ? activeCaption.horizontalOffset
                  : (styleConfig.horizontalOffset ?? 0)
              }
              isDragging={isMoveDragging}
              onCaptionPointerDown={(e) => {
                e.stopPropagation();
                if (!activeCaption || !onUpdateCaptionPosition) return;
                const draggedCapId = activeCaption.id;
                onSelectCaption(draggedCapId);
                const stageEl = stageRef.current;
                if (!stageEl) return;
                const rect = stageEl.getBoundingClientRect();
                const startVert =
                  typeof activeCaption.verticalOffset === 'number'
                    ? activeCaption.verticalOffset
                    : getDefaultVerticalOffset(styleConfig);
                const startHoriz =
                  typeof activeCaption.horizontalOffset === 'number'
                    ? activeCaption.horizontalOffset
                    : getDefaultHorizontalOffset(styleConfig);
                const capCenterX = rect.left + ((50 + startHoriz) / 100) * rect.width;
                const capCenterY = rect.top + (startVert / 100) * rect.height;
                const grabOffsetX = e.clientX - capCenterX;
                const grabOffsetY = e.clientY - capCenterY;
                const startClientX = e.clientX;
                const startClientY = e.clientY;
                let pushedHistory = false;

                isMoveDraggingRef.current = true;
                setIsMoveDragging(true);
                const onPointerMove = (moveEvent: PointerEvent) => {
                  const movedDist = Math.hypot(
                    moveEvent.clientX - startClientX,
                    moveEvent.clientY - startClientY
                  );
                  if (movedDist < 2 && !pushedHistory) return;
                  if (!pushedHistory) {
                    pushedHistory = true;
                    onBeginPositionEdit?.();
                  }
                  const nextCenterX = moveEvent.clientX - grabOffsetX;
                  const nextCenterY = moveEvent.clientY - grabOffsetY;
                  const yRel = nextCenterY - rect.top;
                  const xRel = nextCenterX - rect.left;
                  const pctY = Number(
                    Math.max(4, Math.min(96, (yRel / rect.height) * 100)).toFixed(2)
                  );
                  const pctX = Number(
                    Math.max(-48, Math.min(48, (xRel / rect.width) * 100 - 50)).toFixed(2)
                  );
                  onUpdateCaptionPosition(draggedCapId, pctY, pctX);
                };
                const onPointerUp = () => {
                  isMoveDraggingRef.current = false;
                  setIsMoveDragging(false);
                  window.removeEventListener('pointermove', onPointerMove);
                  window.removeEventListener('pointerup', onPointerUp);
                  window.removeEventListener('pointercancel', onPointerUp);
                };
                window.addEventListener('pointermove', onPointerMove);
                window.addEventListener('pointerup', onPointerUp);
                window.addEventListener('pointercancel', onPointerUp);
              }}
            />
          )}

          {/* Optional Reel Safe-Zone Overlay */}
          {showSafeZone && (
            <div className="pointer-events-none absolute inset-0 border-2 border-dashed border-violet-400/40">
              <div className="absolute inset-x-0 top-[14%] bottom-[22%] border-y border-blue-400/35 bg-blue-500/[0.03]" />
              <div className="absolute right-3 bottom-[24%] w-10 h-32 rounded-lg border border-dashed border-white/20" />
            </div>
          )}

          {/* Render Helper for Both Behind (z-20) and Front (z-[28]) Layers Around Subject Cutout (z-[25]) */}
          {(() => {
            if (fxReplacesPlainText) return null;
            const renderCaptionLayerPass = (pass: 'behind' | 'front') =>
              activeCaptions.map((cap) => {
                if (editingId === cap.id) return null;
                const wordList = getSegmentWordList(cap);
                const wordDepths = wordList.map((w) =>
                  resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, styleConfig.behindSubject)
                );
                const hasWordsInPass = wordDepths.some((d) => d === pass);
                if (!hasWordsInPass) return null;

                const hasBehindInCap = wordDepths.some((d) => d === 'behind');
                const hasFrontInCap = wordDepths.some((d) => d === 'front');
                const isPrimaryPass =
                  pass === 'front' || !hasFrontInCap;
                const showChromeInPass =
                  pass === 'behind' || !hasBehindInCap;

                const effVert =
                  typeof cap.verticalOffset === 'number'
                    ? cap.verticalOffset
                    : getDefaultVerticalOffset(styleConfig);
                const effHoriz =
                  typeof cap.horizontalOffset === 'number'
                    ? cap.horizontalOffset
                    : getDefaultHorizontalOffset(styleConfig);
                const effScale =
                  typeof cap.scale === 'number' && Number.isFinite(cap.scale) ? cap.scale : 1;
                const effRotation =
                  typeof cap.rotation === 'number' && Number.isFinite(cap.rotation)
                    ? cap.rotation
                    : 0;
                const effAlign = cap.textAlign ?? 'center';
                const effFontSize = Math.round(
                  (typeof cap.fontSize === 'number' ? cap.fontSize : styleConfig.fontSize) *
                    scale *
                    0.72
                );
                const effFontFamily = cap.fontFamily ?? styleConfig.fontFamily;
                const effFontWeight =
                  typeof cap.fontWeight === 'number' ? cap.fontWeight : styleConfig.fontWeight;
                const effTextColor = cap.textColor ?? styleConfig.textColor;
                const effHighlightColor = cap.highlightColor ?? styleConfig.highlightColor;
                const effAnimation = cap.animation ?? styleConfig.animation;
                const effUppercase =
                  typeof cap.uppercase === 'boolean' ? cap.uppercase : styleConfig.uppercase;
                const effItalic =
                  typeof cap.italic === 'boolean' ? cap.italic : styleConfig.italic;
                const refW =
                  video.width && video.width > 0 ? video.width : DEFAULT_REFERENCE_WIDTH;
                const refH =
                  video.height && video.height > 0 ? video.height : DEFAULT_REFERENCE_HEIGHT;
                const pxCoords = offsetPctToPx(effHoriz, effVert, refW, refH);

                const capAnimClass =
                  effAnimation === 'pop'
                    ? 'animate-caption-pop'
                    : effAnimation === 'slide-up'
                      ? 'animate-caption-slide-up'
                      : effAnimation === 'kinetic-scale'
                        ? 'animate-caption-kinetic'
                        : effAnimation === 'fade'
                          ? 'animate-caption-fade'
                          : '';
                const capIsBehindEmerge = effAnimation === 'behind-emerge';

                const capElapsed = Math.max(0, currentTime - cap.startTime);
                const capDuration = Math.min(
                  0.42,
                  Math.max(0.16, (cap.endTime - cap.startTime) * 0.55)
                );
                const capRawT = Math.min(1, capElapsed / capDuration);
                const capEase = 1 - Math.pow(1 - capRawT, 3);
                const capScale = capIsBehindEmerge ? 0.68 + 0.32 * capEase : 1;
                const capShiftY = capIsBehindEmerge ? (1 - capEase) * 22 : 0;
                const capOpacity = capIsBehindEmerge ? Math.min(1, capRawT * 2.4) : 1;

                const renderWordSpan = (
                  w: CaptionWord,
                  idx: number,
                  total: number,
                  defaultColor: string
                ) => {
                  const wordDepth = resolveEffectiveWordDepth(
                    w.depthLayer,
                    cap.depthLayer,
                    styleConfig.behindSubject
                  );
                  const isVisibleInPass = wordDepth === pass;
                  const isWordActive =
                    (effAnimation === 'karaoke' ||
                      effAnimation === 'pop' ||
                      effAnimation === 'kinetic-scale' ||
                      capIsBehindEmerge) &&
                    currentTime >= w.startTime &&
                    currentTime <= w.endTime;
                  const hasWordBox = Boolean(
                    isVisibleInPass && isWordActive && styleConfig.highlightBoxEnabled
                  );
                  const { text, emoji } = splitEmojiAndText(w.word);

                  const wordElapsed = capIsBehindEmerge
                    ? Math.max(0, currentTime - (w.startTime - 0.05))
                    : 1;
                  const wordT = capIsBehindEmerge ? Math.min(1, wordElapsed / 0.16) : 1;
                  const wordEase = 1 - Math.pow(1 - wordT, 3);
                  const wordTransform = capIsBehindEmerge
                    ? `translateY(${((1 - wordEase) * 10).toFixed(1)}px) scale(${(
                        (0.82 + 0.18 * wordEase) *
                        (isWordActive ? 1.04 : 1)
                      ).toFixed(3)})`
                    : activeReelFx === 'word-pop' && isWordActive
                      ? 'scale(1.18) translateY(-4px) rotate(-2deg)'
                      : isWordActive && effAnimation === 'pop'
                        ? 'scale(1.08)'
                        : 'scale(1)';

                  return (
                    <span
                      key={`${w.word}-${idx}`}
                      className={`inline-block transition-transform duration-100 ${
                        isVisibleInPass ? '' : 'opacity-0 pointer-events-none select-none'
                      }`}
                      style={{
                        color: isWordActive ? effHighlightColor : defaultColor,
                        backgroundColor: hasWordBox
                          ? styleConfig.highlightBoxColor ?? '#7C3AED'
                          : 'transparent',
                        padding: hasWordBox ? '0.04em 0.22em' : undefined,
                        borderRadius: hasWordBox ? '0.2em' : undefined,
                        transform: wordTransform,
                        opacity: isVisibleInPass
                          ? capIsBehindEmerge
                            ? 0.15 + 0.85 * wordEase
                            : 1
                          : 0,
                        marginRight: idx < total - 1 ? '0.26em' : 0,
                      }}
                    >
                      {text}
                      {emoji && (
                        <span
                          className="inline-block select-none"
                          style={{
                            fontStyle: 'normal',
                            textTransform: 'none',
                            marginLeft: text ? '0.18em' : 0,
                          }}
                        >
                          {emoji}
                        </span>
                      )}
                    </span>
                  );
                };

                const startCaptionDrag = (e: React.PointerEvent<HTMLElement>) => {
                  e.stopPropagation();
                  const draggedCapId = cap.id;
                  const activeMulti =
                    selectedCaptionIds &&
                    selectedCaptionIds.length > 1 &&
                    selectedCaptionIds.includes(draggedCapId);
                  if (!activeMulti) {
                    onSelectCaption(draggedCapId);
                  }
                  if (!onUpdateCaptionPosition) return;
                  const stageEl = stageRef.current;
                  if (!stageEl) return;
                  const rect = stageEl.getBoundingClientRect();
                  const capCenterX = rect.left + ((50 + effHoriz) / 100) * rect.width;
                  const capCenterY = rect.top + (effVert / 100) * rect.height;
                  const grabOffsetX = e.clientX - capCenterX;
                  const grabOffsetY = e.clientY - capCenterY;
                  const startClientX = e.clientX;
                  const startClientY = e.clientY;
                  let pushedHistory = false;

                  isMoveDraggingRef.current = true;
                  setIsMoveDragging(true);

                  const onPointerMove = (moveEvent: PointerEvent) => {
                    const movedDist = Math.hypot(
                      moveEvent.clientX - startClientX,
                      moveEvent.clientY - startClientY
                    );
                    if (movedDist < 2 && !pushedHistory) return;
                    if (!pushedHistory) {
                      pushedHistory = true;
                      onBeginPositionEdit?.();
                    }
                    const nextCenterX = moveEvent.clientX - grabOffsetX;
                    const nextCenterY = moveEvent.clientY - grabOffsetY;
                    const yRel = nextCenterY - rect.top;
                    const xRel = nextCenterX - rect.left;
                    const pctY = Number(
                      Math.max(4, Math.min(96, (yRel / rect.height) * 100)).toFixed(2)
                    );
                    const pctX = Number(
                      Math.max(-48, Math.min(48, (xRel / rect.width) * 100 - 50)).toFixed(2)
                    );
                    onUpdateCaptionPosition(draggedCapId, pctY, pctX);
                  };
                  const onPointerUp = () => {
                    isMoveDraggingRef.current = false;
                    setIsMoveDragging(false);
                    window.removeEventListener('pointermove', onPointerMove);
                    window.removeEventListener('pointerup', onPointerUp);
                    window.removeEventListener('pointercancel', onPointerUp);
                  };
                  window.addEventListener('pointermove', onPointerMove);
                  window.addEventListener('pointerup', onPointerUp);
                  window.addEventListener('pointercancel', onPointerUp);
                };

                const shouldTrackMotion =
                  pass === 'behind' || (hasBehindInCap && hasFrontInCap);

                return (
                  <div
                    key={`${cap.id}-${pass}`}
                    data-caption-id={cap.id}
                    data-caption-layer={pass}
                    data-caption-x={String(pxCoords.x)}
                    data-caption-y={String(pxCoords.y)}
                    style={{
                      position: 'absolute',
                      left: `${(50 + effHoriz).toFixed(2)}%`,
                      top: `${effVert.toFixed(2)}%`,
                      transform: 'translate3d(-50%, -50%, 0)',
                      maxWidth: `${styleConfig.maxWidthPct ?? 92}%`,
                    }}
                    className={`pointer-events-none ${
                      pass === 'behind' ? 'z-20' : 'z-[28]'
                    } ${capAnimClass}`}
                  >
                    {/* Dedicated motion-tracking delta wrapper — NEVER overwrites caption X/Y/scale/rotation */}
                    <div
                      data-caption-motion={shouldTrackMotion ? 'true' : 'false'}
                      style={{ willChange: shouldTrackMotion ? 'transform' : undefined }}
                    >
                      <div
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startInlineEdit(cap);
                        }}
                        onPointerDown={startCaptionDrag}
                        title={`Drag to move "${cap.text}" independently (X: ${pxCoords.x}, Y: ${pxCoords.y}). Double-click to edit text.`}
                        className={`group pointer-events-auto relative cursor-grab active:cursor-grabbing select-none touch-none transition-shadow duration-150 ${
                          isMoveDragging &&
                          (selectedCaptionIds?.includes(cap.id) || selectedCaptionId === cap.id)
                            ? 'ring-2 ring-emerald-400/80 rounded-xl shadow-2xl bg-emerald-500/10'
                            : isPrimaryPass
                              ? selectedCaptionIds && selectedCaptionIds.length > 1 && selectedCaptionIds.includes(cap.id)
                                ? 'ring-2 ring-amber-300/90 rounded-lg'
                                : selectedCaptionId === cap.id
                                  ? hasBehindInCap && !hasFrontInCap
                                    ? 'ring-1 ring-cyan-400/85 rounded-lg'
                                    : 'ring-1 ring-violet-400/85 rounded-lg'
                                  : 'hover:ring-1 hover:ring-violet-400/60 rounded-lg'
                              : ''
                        }`}
                        style={{
                          textAlign: effAlign,
                          fontFamily: effFontFamily,
                          fontSize: `${effFontSize}px`,
                          fontWeight: effFontWeight,
                          lineHeight: styleConfig.lineHeight,
                          letterSpacing: `${styleConfig.letterSpacing}em`,
                          fontStyle: effItalic ? 'italic' : 'normal',
                          textTransform: effUppercase ? 'uppercase' : 'none',
                          whiteSpace: 'pre-wrap',
                          backgroundColor:
                            showChromeInPass && styleConfig.backgroundEnabled
                              ? hexToRgba(styleConfig.backgroundColor, styleConfig.backgroundOpacity)
                              : 'transparent',
                          backgroundImage:
                            showChromeInPass && styleConfig.glassAccentColor
                              ? `radial-gradient(circle at 75% 50%, ${hexToRgba(styleConfig.glassAccentColor, 0.28)}, transparent 68%)`
                              : undefined,
                          border:
                            showChromeInPass && styleConfig.glassAccentColor
                              ? `1px solid ${hexToRgba(styleConfig.glassAccentColor, 0.48)}`
                              : undefined,
                          boxShadow:
                            showChromeInPass && styleConfig.glassAccentColor
                              ? `0 12px 32px ${hexToRgba(styleConfig.glassAccentColor, 0.26)}`
                              : undefined,
                          backdropFilter:
                            showChromeInPass && styleConfig.glassAccentColor ? 'blur(12px)' : undefined,
                          padding: styleConfig.backgroundEnabled
                            ? `${Math.round(styleConfig.backgroundPaddingY * scale * 0.7)}px ${Math.round(
                                styleConfig.backgroundPaddingX * scale * 0.7
                              )}px`
                            : '4px 8px',
                          borderRadius: `${styleConfig.borderRadius}px`,
                          textShadow: buildTextShadow(),
                          transform: `translate3d(0, ${capShiftY.toFixed(1)}px, 0) scale(${(
                            effScale * capScale
                          ).toFixed(3)}) rotate(${effRotation.toFixed(1)}deg)`,
                          transformOrigin: 'center center',
                          opacity: capIsBehindEmerge ? capOpacity : undefined,
                        }}
                      >
                        {(() => {
                          if (wordList.length === 0) {
                            return (
                              <span style={{ color: effTextColor }}>{cap.text}</span>
                            );
                          }

                          if (styleConfig.twoTierStyle && wordList.length > 1) {
                            const { kickerWords, mainWords } = splitTwoTierWords(
                              wordList,
                              styleConfig.twoTierStyle
                            );
                            const isCozy = styleConfig.twoTierStyle === 'serif-cursive-cozy';
                            const isRedGlow = styleConfig.twoTierStyle === 'red-badge-glow';
                            const isAgencyLime = styleConfig.twoTierStyle === 'agency-lime-stack';
                            const isPodcastAmber =
                              styleConfig.twoTierStyle === 'podcast-amber-italic';
                            const kickerSize = Math.max(
                              12,
                              Math.round(
                                effFontSize *
                                  (isCozy
                                    ? 0.64
                                    : isPodcastAmber
                                      ? 0.45
                                      : isAgencyLime
                                        ? 0.42
                                        : 0.44)
                              )
                            );

                            return (
                              <div
                                className={`flex flex-col items-center ${
                                  isAgencyLime || isPodcastAmber ? '-space-y-1' : 'gap-1'
                                }`}
                              >
                                {kickerWords.length > 0 && (
                                  <div
                                    className="inline-flex flex-wrap items-center justify-center z-10"
                                    style={{
                                      fontFamily:
                                        styleConfig.kickerFontFamily || effFontFamily,
                                      fontSize: `${kickerSize}px`,
                                      fontWeight: isPodcastAmber
                                        ? 500
                                        : isCozy || isAgencyLime
                                          ? 600
                                          : 800,
                                      fontStyle: isPodcastAmber ? 'italic' : 'normal',
                                      textTransform: styleConfig.kickerUppercase
                                        ? 'uppercase'
                                        : 'none',
                                      letterSpacing: styleConfig.kickerUppercase
                                        ? '0.08em'
                                        : isAgencyLime || isPodcastAmber
                                          ? '-0.02em'
                                          : '0.01em',
                                      backgroundColor: showChromeInPass
                                        ? styleConfig.kickerBgColor || 'transparent'
                                        : 'transparent',
                                      padding: styleConfig.kickerBgColor ? '2px 10px' : undefined,
                                      borderRadius: styleConfig.kickerBgColor ? '4px' : undefined,
                                      boxShadow:
                                        showChromeInPass && isRedGlow
                                          ? '0 0 18px rgba(220,38,38,0.85)'
                                          : undefined,
                                      textShadow: styleConfig.kickerBgColor
                                        ? 'none'
                                        : '0 2px 10px rgba(0,0,0,0.9)',
                                    }}
                                  >
                                    {kickerWords.map((w, idx) =>
                                      renderWordSpan(
                                        w,
                                        idx,
                                        kickerWords.length,
                                        styleConfig.kickerColor || '#FFFFFF'
                                      )
                                    )}
                                  </div>
                                )}
                                <div
                                  className="flex flex-wrap items-center justify-center"
                                  style={
                                    isPodcastAmber
                                      ? {
                                          textShadow: 'none',
                                          filter:
                                            'drop-shadow(0 3px 12px rgba(0,0,0,0.85)) drop-shadow(0 0 16px rgba(245,158,11,0.42))',
                                        }
                                      : undefined
                                  }
                                >
                                  {mainWords.map((w, idx) => {
                                    if (isPodcastAmber) {
                                      const { text, emoji } = splitEmojiAndText(w.word);
                                      const wordDepth = resolveEffectiveWordDepth(
                                        w.depthLayer,
                                        cap.depthLayer,
                                        styleConfig.behindSubject
                                      );
                                      const isVisibleInPass = wordDepth === pass;
                                      return (
                                        <span
                                          key={`${w.word}-${idx}`}
                                          className={`inline-block ${
                                            isVisibleInPass
                                              ? ''
                                              : 'opacity-0 pointer-events-none select-none'
                                          }`}
                                          style={{
                                            marginRight:
                                              idx < mainWords.length - 1 ? '0.24em' : 0,
                                          }}
                                        >
                                          {text && (
                                            <span
                                              style={{
                                                backgroundImage:
                                                  'linear-gradient(180deg, #FDE047 0%, #F59E0B 56%, #D97706 100%)',
                                                WebkitBackgroundClip: 'text',
                                                WebkitTextFillColor: 'transparent',
                                                color: effTextColor,
                                              }}
                                            >
                                              {text}
                                            </span>
                                          )}
                                          {emoji && (
                                            <span
                                              className="inline-block select-none"
                                              style={{
                                                WebkitTextFillColor: 'initial',
                                                fontStyle: 'normal',
                                                textTransform: 'none',
                                                marginLeft: text ? '0.2em' : 0,
                                              }}
                                            >
                                              {emoji}
                                            </span>
                                          )}
                                        </span>
                                      );
                                    }
                                    return renderWordSpan(
                                      w,
                                      idx,
                                      mainWords.length,
                                      effTextColor
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          }

                          return wordList.map((w, idx) =>
                            renderWordSpan(w, idx, wordList.length, effTextColor)
                          );
                        })()}

                        {showChromeInPass && cap.secondaryText && (
                          <div
                            className="mt-1.5 font-medium opacity-90"
                            style={{
                              fontSize: `${Math.max(11, Math.round(effFontSize * 0.58))}px`,
                              color: '#E2E8F0',
                              textTransform: 'none',
                              fontStyle: 'normal',
                              textShadow: '0 2px 8px rgba(0,0,0,0.95)',
                            }}
                          >
                            {cap.secondaryText}
                          </div>
                        )}

                        {isPrimaryPass && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startInlineEdit(cap);
                            }}
                            aria-label="Edit caption text on video"
                            className="opacity-70 group-hover:opacity-100 absolute -top-3 -right-3 flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white shadow-md transition-opacity cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              });

            return (
              <>
                {renderCaptionLayerPass('behind')}

                {/* Foreground Subject Cutout Layer (z-[25]) so Speaker/Subject sits in front of Behind-Subject words and behind In-Front words */}
                {activeHasBehindWords && (
                  <canvas
                    ref={subjectCanvasRef}
                    className="pointer-events-none absolute inset-0 w-full h-full z-[25]"
                  />
                )}

                {renderCaptionLayerPass('front')}
              </>
            );
          })()}

          {/* Direct On-Video Caption Inline Editor */}
          {editingId && (() => {
            const editedCap = captions.find((c) => c.id === editingId);
            const editVert =
              editedCap && typeof editedCap.verticalOffset === 'number'
                ? editedCap.verticalOffset
                : getDefaultVerticalOffset(styleConfig);
            const editHoriz =
              editedCap && typeof editedCap.horizontalOffset === 'number'
                ? editedCap.horizontalOffset
                : getDefaultHorizontalOffset(styleConfig);
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: `${Math.max(8, Math.min(92, 50 + editHoriz)).toFixed(2)}%`,
                  top: `${Math.max(12, Math.min(88, editVert)).toFixed(2)}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute w-[90%] max-w-md z-30 flex justify-center"
              >
                <div className="w-full max-w-md rounded-xl glass-panel border border-violet-400/50 p-3 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs text-zinc-300">
                  <span className="font-medium">Edit Caption Text</span>
                  <span className="text-zinc-400 font-mono-tabular">
                    {formatTimecode(
                      captions.find((c) => c.id === editingId)?.startTime ?? 0
                    )}
                  </span>
                </div>
                <textarea
                  autoFocus
                  rows={2}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      commitInlineEdit();
                    } else if (e.key === 'Escape') {
                      cancelInlineEdit();
                    }
                  }}
                  placeholder="Type Hindi, Hinglish, English, or Gujarati..."
                  className="w-full rounded-lg bg-black/60 border border-white/15 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400 resize-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={cancelInlineEdit}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={commitInlineEdit}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Save Edit
                  </button>
                </div>
              </div>
              </div>
            );
          })()}
          </div>
        </div>

        {/* Side Tool Dock (Dedicated rail separated by hairline divider — never shifts video center) */}
        <div className="order-first sm:order-none w-full sm:w-[164px] shrink-0 min-w-0 overflow-y-auto overflow-x-hidden flex flex-row sm:flex-col flex-wrap sm:flex-nowrap items-center sm:items-stretch justify-center sm:justify-start gap-1.5 border-b sm:border-b-0 sm:border-l border-white/[0.08] bg-[#0B0B12] p-2">
          {onReplaceVideo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReplaceVideo();
              }}
              className="sm:w-full min-w-0 inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Replace</span>
            </button>
          )}

          {onUpdateStyle && (
            <div className="w-full min-w-0 overflow-hidden rounded-lg bg-[#14141F] border border-amber-400/25 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-1 min-w-0 text-[10px]">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-200 truncate">
                  <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {activeReelFx ? activeReelFx.replace('-', ' ').toUpperCase() : 'Reel FX'}
                  </span>
                </span>
                {activeReelFx && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateStyle({ reelFx: undefined });
                    }}
                    title="Remove active Reel FX"
                    className="text-zinc-400 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {onOpenReelFx && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReelFx();
                  }}
                  className="w-full rounded-md border border-amber-400/30 bg-amber-500/12 hover:bg-amber-500/22 px-2 py-1 text-[10px] font-semibold text-amber-100 transition-colors cursor-pointer truncate"
                >
                  {activeReelFx ? 'Change FX (01–10)' : 'Apply FX (01–10)'}
                </button>
              )}
            </div>
          )}

          {onSetCaptionDepthLayer && (
            <div className="w-full min-w-0 overflow-hidden rounded-lg bg-[#14141F] border border-white/10 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-1 min-w-0 text-[10px]">
                <span className="font-semibold text-zinc-200 truncate">
                  {selectedCaptionIds && selectedCaptionIds.length > 1
                    ? `${selectedCaptionIds.length} clips`
                    : targetDockCap
                      ? `Clip #${targetDockCapIdx + 1}`
                      : 'Clip Layer'}
                </span>
                {activeHasBehindWords && maskStatus === 'loading' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-cyan-300 shrink-0" />
                ) : targetDepthState !== 'none' ? (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none shrink-0 ${
                      targetDepthState === 'behind'
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : targetDepthState === 'mixed'
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-violet-500/20 text-violet-200'
                    }`}
                  >
                    {targetDepthState === 'behind'
                      ? 'Peeche'
                      : targetDepthState === 'mixed'
                        ? 'Mix'
                        : 'Aage'}
                  </span>
                ) : null}
              </div>

              {targetDockCap ? (
                <>
                  <p className="hidden sm:block w-full min-w-0 text-[10px] text-zinc-400 truncate leading-tight">
                    {selectedCaptionIds && selectedCaptionIds.length > 1
                      ? `${selectedCaptionIds.length} selected captions`
                      : `“${targetDockCap.text}”`}
                  </p>
                  <div className="grid grid-cols-2 gap-1 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          selectedCaptionIds &&
                          selectedCaptionIds.length > 1 &&
                          onBatchSetCaptionDepthLayer
                        ) {
                          onBatchSetCaptionDepthLayer(selectedCaptionIds, 'behind');
                        } else {
                          onSetCaptionDepthLayer(targetDockCap.id, 'behind');
                        }
                      }}
                      title="Move selected caption(s) behind the speaker (Shortcut: B)"
                      className={`min-w-0 inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                        targetDepthState === 'behind'
                          ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                          : 'bg-white/[0.04] hover:bg-cyan-500/20 border-cyan-400/25 text-cyan-200'
                      }`}
                    >
                      <Layers className="w-3 h-3 shrink-0" />
                      <span className="truncate">Behind</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          selectedCaptionIds &&
                          selectedCaptionIds.length > 1 &&
                          onBatchSetCaptionDepthLayer
                        ) {
                          onBatchSetCaptionDepthLayer(selectedCaptionIds, 'front');
                        } else {
                          onSetCaptionDepthLayer(targetDockCap.id, 'front');
                        }
                      }}
                      title="Bring selected caption(s) in front (aage) (Shortcut: F)"
                      className={`min-w-0 inline-flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                        targetDepthState === 'front'
                          ? 'bg-violet-600 border-violet-400 text-white'
                          : 'bg-white/[0.04] hover:bg-violet-500/20 border-violet-400/25 text-violet-200'
                      }`}
                    >
                      <BringToFront className="w-3 h-3 shrink-0" />
                      <span className="truncate">Front</span>
                    </button>
                  </div>
                  {(() => {
                    const dockRefW =
                      video.width && video.width > 0 ? video.width : DEFAULT_REFERENCE_WIDTH;
                    const dockRefH =
                      video.height && video.height > 0 ? video.height : DEFAULT_REFERENCE_HEIGHT;
                    const dockX =
                      typeof targetDockCap.horizontalOffset === 'number'
                        ? targetDockCap.horizontalOffset
                        : getDefaultHorizontalOffset(styleConfig);
                    const dockY =
                      typeof targetDockCap.verticalOffset === 'number'
                        ? targetDockCap.verticalOffset
                        : getDefaultVerticalOffset(styleConfig);
                    const dockPx = offsetPctToPx(dockX, dockY, dockRefW, dockRefH);
                    const dockScale = Math.round(
                      (typeof targetDockCap.scale === 'number' ? targetDockCap.scale : 1) * 100
                    );
                    const dockRot = Math.round(
                      typeof targetDockCap.rotation === 'number' ? targetDockCap.rotation : 0
                    );
                    return (
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-1 border-t border-white/[0.06] text-[9px] font-mono-tabular text-zinc-400">
                        <span className="truncate">X: <strong className="text-zinc-200">{dockPx.x}</strong>px</span>
                        <span className="truncate">Y: <strong className="text-zinc-200">{dockPx.y}</strong>px</span>
                        <span className="truncate">S: <strong className="text-zinc-200">{dockScale}%</strong></span>
                        <span className="truncate">R: <strong className="text-zinc-200">{dockRot}°</strong></span>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <p className="text-[10px] text-zinc-500 leading-tight">
                  Select a clip to layer
                </p>
              )}

              {onApplyDepthToAll && captions.length > 0 && (
                <div className="pt-1.5 border-t border-white/[0.07] flex items-center justify-between gap-1 min-w-0 text-[9px] text-zinc-400">
                  <span className="shrink-0">All:</span>
                  <div className="flex items-center gap-1 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplyDepthToAll('behind');
                      }}
                      title="Move ALL captions behind subject"
                      className="rounded px-1.5 py-0.5 bg-white/[0.05] hover:bg-cyan-500/25 text-cyan-200 cursor-pointer whitespace-nowrap"
                    >
                      Behind
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onApplyDepthToAll('front');
                      }}
                      title="Bring ALL captions in front"
                      className="rounded px-1.5 py-0.5 bg-white/[0.05] hover:bg-violet-500/25 text-violet-200 cursor-pointer whitespace-nowrap"
                    >
                      Front
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div
            title="Move Tool active: Click and drag the caption box anywhere on screen to reposition"
            className="sm:w-full min-w-0 inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 whitespace-nowrap cursor-default"
          >
            <Move className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">Move Tool</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowSafeZone((s) => !s);
            }}
            className={`sm:w-full min-w-0 inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showSafeZone
                ? 'bg-violet-600/80 border-violet-400 text-white'
                : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/12 text-zinc-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Safe zone</span>
          </button>

          {video.width > 0 && video.height > 0 && (
            <span className="sm:w-full min-w-0 inline-flex items-center justify-center rounded-lg bg-black/50 border border-white/10 px-2.5 py-1.5 text-[11px] font-mono-tabular text-amber-300 whitespace-nowrap">
              {video.width}×{video.height}
            </span>
          )}
        </div>
      </div>

      {/* Transport & Playback Bar */}
      <div className="relative w-full shrink-0 glass-surface rounded-xl px-3.5 py-2 flex flex-col gap-1.5">
        {showShortcuts && (
          <div className="absolute right-2 bottom-14 z-30 w-64 rounded-xl glass-panel border border-white/15 p-3 shadow-2xl text-xs space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-white pb-1 border-b border-white/10">
              <span>Studio Shortcuts</span>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Play / Pause</span>
              <span className="font-mono-tabular text-violet-300">Space</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Step ±1s (±0.1s Shift)</span>
              <span className="font-mono-tabular text-violet-300">← / →</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Undo / Redo Edit</span>
              <span className="font-mono-tabular text-violet-300">Ctrl+Z / Y</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Select Prev / Next Text</span>
              <span className="font-mono-tabular text-cyan-300">[ / ]</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Selected Text Behind (Peeche)</span>
              <span className="font-mono-tabular text-cyan-300">B</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Selected Text In Front (Aage)</span>
              <span className="font-mono-tabular text-violet-300">F</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Switch Word / Line Timeline</span>
              <span className="font-mono-tabular text-violet-300">W</span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Edit Caption on Video</span>
              <span className="font-mono-tabular text-violet-300">Double-Click</span>
            </div>
          </div>
        )}

        <div
          className="relative h-1.5 w-full rounded-full bg-white/10 cursor-pointer group"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const target = ratio * (video.duration || 0);
            if (videoRef.current) {
              videoRef.current.currentTime = target;
              onTimeUpdate(target);
            }
          }}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500 transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => skipBy(-5)}
              title="Back 5 seconds"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white shadow-md transition-all"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={() => skipBy(5)}
              title="Forward 5 seconds"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            <div className="ml-2 text-xs text-zinc-300 font-mono-tabular whitespace-nowrap">
              <span className="text-white font-medium">{formatTimecode(currentTime)}</span>
              <span className="text-zinc-500 mx-1">/</span>
              <span className="text-zinc-400">{formatTimecode(video.duration)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(activeCaption || captions.find((c) => c.id === selectedCaptionId)) && (
              <button
                type="button"
                onClick={() => {
                  const target =
                    activeCaption || captions.find((c) => c.id === selectedCaptionId);
                  if (target) startInlineEdit(target);
                }}
                title="Edit active caption on video"
                className="flex h-8 items-center gap-1.5 px-2.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/30 text-xs font-medium text-violet-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit Line</span>
              </button>
            )}
            <button
              type="button"
              onClick={cycleSpeed}
              title="Playback speed"
              className="px-2.5 h-8 rounded-lg text-xs font-medium font-mono-tabular text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              {playbackRate}x
            </button>
            <button
              type="button"
              onClick={() => setShowSafeZone((s) => !s)}
              title="Toggle Reel 9:16 Safe Zone"
              className={`flex h-8 items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                showSafeZone
                  ? 'bg-violet-500/20 text-violet-300 border border-violet-400/30'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Safe Zone</span>
            </button>
            {onUpdateStyle && (
              <button
                type="button"
                onClick={() => {
                  const isOff = styleConfig.sfxPreset === 'none';
                  const nextPreset = isOff ? 'auto' : 'none';
                  onUpdateStyle({ sfxPreset: nextPreset });
                  if (isOff) {
                    resumeSharedSfxContext();
                    const previewKind = resolveSfxForCaption(
                      activeCaption?.text || styleConfig.previewSample,
                      { ...styleConfig, sfxPreset: 'auto' },
                      0,
                      {
                        duration: video.duration,
                        width: video.width,
                        height: video.height,
                        name: video.name,
                      }
                    );
                    playCaptionSfx(previewKind, styleConfig.sfxVolume ?? 0.65, false);
                  }
                }}
                title="Toggle Caption Text Sound Effects"
                className={`flex h-8 items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  styleConfig.sfxPreset !== 'none'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/25'
                    : 'text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
              >
                <AudioLines className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {styleConfig.sfxPreset === 'none'
                    ? 'SFX Off'
                    : activeCaption
                      ? getSfxLabel(
                          resolveSfxForCaptionSegment(activeCaption, styleConfig, 0, {
                            duration: video.duration,
                            width: video.width,
                            height: video.height,
                            name: video.name,
                          })
                        ).split(' ')[0]
                      : styleConfig.sfxPreset && styleConfig.sfxPreset !== 'auto'
                        ? getSfxLabel(styleConfig.sfxPreset).split(' ')[0]
                        : 'SFX Auto'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowShortcuts((s) => !s)}
              title="Keyboard shortcuts"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              ?
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
