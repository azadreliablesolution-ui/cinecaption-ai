import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Upload,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Download,
  RefreshCw,
  Trash2,
  Music,
  Film,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Maximize2,
  PictureInPicture2,
  Plus,
  X,
  Captions,
  Wand2,
  Clapperboard,
  SlidersHorizontal,
} from 'lucide-react';
import type { CaptionSegment, CaptionStyleConfig, VideoMetadata } from '../types/caption';
import {
  BROLL_ASPECT_OPTIONS,
  BROLL_MODE_OPTIONS,
  BROLL_MOTION_OPTIONS,
  BROLL_STYLE_OPTIONS,
  BROLL_TRANSITION_OPTIONS,
  type BrollAnalysisResult,
  type BrollAspectRatio,
  type BrollClip,
  type BrollDisplayMode,
  type BrollExportJob,
  type BrollExportResolution,
  type BrollMotionPreset,
  type BrollMusicTrack,
  type BrollStockResult,
  type BrollStyle,
  type BrollTransition,
} from '../types/broll';
import { BRollTimeline } from './BRollTimeline';
import {
  computeFittedVideoSize,
  resolvePreviewAspectDimensions,
} from '../utils/previewLayout';
import { apiFetch } from '../lib/apiClient';
import { useAuth } from '../contexts/AuthContext';

interface BRollStudioViewProps {
  video: VideoMetadata | null;
  videoId: string | null;
  captions: CaptionSegment[];
  activeStyle: CaptionStyleConfig;
  videoThumbnails: string[];
  waveformPeaks: number[];
  onUploadVideoClick: () => void;
  onGenerateCaptionsClick: () => void;
  onBackToCaptions: () => void;
  onVideoMetadataLoaded: (duration: number, width: number, height: number) => void;
  clips: BrollClip[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSetClips: (updater: (prev: BrollClip[]) => BrollClip[], recordHistory?: boolean) => void;
  analysis: BrollAnalysisResult | null;
  onSetAnalysis: (analysis: BrollAnalysisResult | null) => void;
  musicTrack: BrollMusicTrack | null;
  onSetMusicTrack: (track: BrollMusicTrack | null) => void;
  aspectRatio: BrollAspectRatio;
  onSetAspectRatio: (ratio: BrollAspectRatio) => void;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}

function getPreviewAspectClass(ratio: BrollAspectRatio, srcW: number, srcH: number): string {
  if (ratio === '9:16') return 'aspect-[9/16] max-h-[54vh]';
  if (ratio === '16:9') return 'aspect-[16/9] max-h-[52vh] w-full max-w-[780px]';
  if (ratio === '1:1') return 'aspect-square max-h-[52vh]';
  if (ratio === '4:5') return 'aspect-[4/5] max-h-[54vh]';
  if (srcW > 0 && srcH > 0) {
    return srcW >= srcH
      ? 'aspect-[16/9] max-h-[52vh] w-full max-w-[780px]'
      : 'aspect-[9/16] max-h-[54vh]';
  }
  return 'aspect-[9/16] max-h-[54vh]';
}

function getKenBurnsTransform(preset: BrollMotionPreset, progress: number): string {
  const p = Math.max(0, Math.min(1, progress));
  switch (preset) {
    case 'zoom-out':
      return `scale(${(1.16 - p * 0.14).toFixed(3)})`;
    case 'pan-left':
      return `scale(1.12) translateX(${(4 - p * 8).toFixed(2)}%)`;
    case 'pan-right':
      return `scale(1.12) translateX(${(-4 + p * 8).toFixed(2)}%)`;
    case 'drift':
      return `scale(${(1.06 + p * 0.08).toFixed(3)}) translate(${(-2 + p * 4).toFixed(2)}%, ${(1.5 - p * 3).toFixed(2)}%)`;
    case 'zoom-in':
    default:
      return `scale(${(1.02 + p * 0.14).toFixed(3)})`;
  }
}

export const BRollStudioView: React.FC<BRollStudioViewProps> = ({
  video,
  videoId,
  captions,
  activeStyle,
  videoThumbnails,
  waveformPeaks,
  onUploadVideoClick,
  onGenerateCaptionsClick,
  onBackToCaptions,
  onVideoMetadataLoaded,
  clips,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSetClips,
  analysis,
  onSetAnalysis,
  musicTrack,
  onSetMusicTrack,
  aspectRatio,
  onSetAspectRatio,
}) => {
  const { trackFeatureUsage } = useAuth();
  const mainVideoRef = useRef<HTMLVideoElement | null>(null);
  const brollCanvasRef = useRef<HTMLDivElement | null>(null);
  const brollVideoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const replaceClipInputRef = useRef<HTMLInputElement | null>(null);
  const addClipInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);

  const [brollCanvasBounds, setBrollCanvasBounds] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [origMuted, setOrigMuted] = useState(false);
  const [origVolume, setOrigVolume] = useState(1);

  const [preferredStyle, setPreferredStyle] = useState<BrollStyle>('cinematic');
  const [placementMode, setPlacementMode] = useState<'auto' | 'manual'>('auto');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [rightInspectorTab, setRightInspectorTab] = useState<'clip' | 'stock' | 'audio'>('clip');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  // Stock video search state (free multi-provider: Wikimedia Commons, NASA, optional Pixabay)
  const [pixabayConfigured, setPixabayConfigured] = useState(false);
  const [stockProvider, setStockProvider] = useState<'auto' | 'wikimedia' | 'nasa' | 'pixabay'>('auto');
  const [stockQuery, setStockQuery] = useState('');
  const [stockResults, setStockResults] = useState<BrollStockResult[]>([]);
  const [stockLoading, setStockLoading] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [importingStockId, setImportingStockId] = useState<string | null>(null);
  const [previewStockItem, setPreviewStockItem] = useState<BrollStockResult | null>(null);
  const [isAutoFillingStock, setIsAutoFillingStock] = useState(false);

  // Export modal state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportResolution, setExportResolution] = useState<BrollExportResolution>('1080p');
  const [burnCaptions, setBurnCaptions] = useState(true);
  const [exportJob, setExportJob] = useState<BrollExportJob | null>(null);
  const exportPollRef = useRef<number | null>(null);

  const replaceTargetIdRef = useRef<string | null>(null);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) || null,
    [clips, selectedClipId]
  );

  const activeBrollClip = useMemo(() => {
    return (
      clips.find(
        (c) =>
          c.status === 'ready' &&
          c.mediaUrl &&
          currentTime >= c.startTime &&
          currentTime <= c.endTime
      ) || null
    );
  }, [clips, currentTime]);

  const activeCaption = useMemo(() => {
    return captions.find((c) => currentTime >= c.startTime && currentTime <= c.endTime) || null;
  }, [captions, currentTime]);

  const readyClipsCount = useMemo(
    () => clips.filter((c) => c.status === 'ready' && c.mediaUrl).length,
    [clips]
  );

  // Check free stock providers (Wikimedia + NASA always work with no API key)
  useEffect(() => {
    apiFetch('/api/broll/stock/status')
      .then((r) => r.json())
      .then((d: { pixabayConfigured?: boolean }) =>
        setPixabayConfigured(Boolean(d.pixabayConfigured))
      )
      .catch(() => setPixabayConfigured(false));
  }, []);

  // Cleanup export polling
  useEffect(() => {
    return () => {
      if (exportPollRef.current) window.clearInterval(exportPollRef.current);
    };
  }, []);

  // Measure the available B-Roll preview canvas so the fitted video stays perfectly centered
  // across Original, 9:16, 16:9, 1:1, and 4:5 without overlapping controls or the timeline.
  useEffect(() => {
    if (!video) return;
    const el = brollCanvasRef.current;
    if (!el) return;
    const updateBounds = (rect?: DOMRectReadOnly) => {
      const w = rect ? rect.width : el.clientWidth;
      const h = rect ? rect.height : el.clientHeight;
      if (w > 0 && h > 0) {
        setBrollCanvasBounds((prev) =>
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
  }, [Boolean(video)]);

  const targetAspectDims = resolvePreviewAspectDimensions(
    aspectRatio,
    video?.width || 0,
    video?.height || 0
  );
  const fittedPreviewSize = computeFittedVideoSize(
    Math.max(0, brollCanvasBounds.width - 24),
    Math.max(0, brollCanvasBounds.height - 24),
    targetAspectDims.width,
    targetAspectDims.height
  );

  // Sync original video volume/mute state
  useEffect(() => {
    const vid = mainVideoRef.current;
    if (!vid) return;
    vid.muted = origMuted;
    vid.volume = Math.max(0, Math.min(1, origVolume));
  }, [origMuted, origVolume, video?.objectUrl]);

  // Sync background music with play/pause/volume
  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio || !musicTrack) return;
    audio.volume = Math.max(0, Math.min(1, musicTrack.volume));
    audio.loop = musicTrack.loop;
    if (isPlaying) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isPlaying, musicTrack]);

  // Sync active video B-roll overlay with main playback
  useEffect(() => {
    const brVid = brollVideoRef.current;
    if (!brVid || !activeBrollClip) return;
    const isVideo =
      activeBrollClip.sourceType === 'uploaded-video' ||
      activeBrollClip.sourceType === 'stock-video';
    if (!isVideo) return;
    brVid.muted = activeBrollClip.muted;
    brVid.volume = activeBrollClip.muted ? 0 : Math.max(0, Math.min(1, activeBrollClip.volume));
    const desiredLocal = Math.max(0, currentTime - activeBrollClip.startTime);
    if (brVid.duration > 0 && Number.isFinite(brVid.duration)) {
      const wrapped = desiredLocal % brVid.duration;
      if (Math.abs(brVid.currentTime - wrapped) > 0.35) {
        brVid.currentTime = wrapped;
      }
    }
    if (isPlaying) {
      brVid.play().catch(() => {});
    } else {
      brVid.pause();
    }
  }, [activeBrollClip, isPlaying, currentTime]);

  const seekTo = (time: number) => {
    const safeMax = video?.duration || 9999;
    const clamped = Math.max(0, Math.min(safeMax, time));
    setCurrentTime(clamped);
    if (mainVideoRef.current) {
      mainVideoRef.current.currentTime = clamped;
    }
    if (musicAudioRef.current && musicTrack && musicAudioRef.current.duration > 0) {
      musicAudioRef.current.currentTime = clamped % musicAudioRef.current.duration;
    }
  };

  const togglePlay = () => {
    const vid = mainVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const handleAnalyzeVideo = async () => {
    if (!videoId || !video) {
      setAnalyzeError('Please wait for your video to finish uploading to the server first.');
      return;
    }
    setIsAnalyzing(true);
    setAnalyzeError(null);
    setActionMessage(null);
    try {
      const res = await apiFetch('/api/broll/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId,
          videoDuration: video.duration || 30,
          preferredStyle,
          captions: captions.map((c) => ({
            startTime: c.startTime,
            endTime: c.endTime,
            text: c.text,
          })),
        }),
      });
      const rawBody = await res.text();
      let data: { analysis?: BrollAnalysisResult; error?: string } = {};
      try {
        data = rawBody ? (JSON.parse(rawBody) as { analysis?: BrollAnalysisResult; error?: string }) : {};
      } catch {
        throw new Error(
          res.ok
            ? 'Server returned an unexpected response.'
            : `Video analysis request failed (HTTP ${res.status}).`
        );
      }
      if (!res.ok || !data.analysis) {
        throw new Error(data.error || `Video analysis failed (HTTP ${res.status}).`);
      }
      void trackFeatureUsage('brollAnalyzed');
      onSetAnalysis(data.analysis);

      if (placementMode === 'auto' && data.analysis.suggestions.length > 0) {
        const newClips: BrollClip[] = data.analysis.suggestions.map((s, idx) => ({
          id: `broll-${Date.now()}-${idx}`,
          startTime: s.startTime,
          endTime: s.endTime,
          topic: s.topic,
          category: s.category,
          dialogueExcerpt: s.dialogueExcerpt,
          sceneDescription: s.sceneDescription,
          reason: s.reason,
          visualPrompt: s.visualPrompt,
          stockQuery: s.stockQuery,
          style: s.suggestedStyle || preferredStyle,
          mode: s.suggestedMode || 'fullscreen',
          transition: s.suggestedTransition || 'crossfade',
          transitionDuration: 0.4,
          motionPreset: s.motionPreset || 'zoom-in',
          muted: true,
          volume: 0.35,
          pipScale: 0.34,
          opacity: 1,
          sourceType: 'ai-motion',
          status: 'suggested',
          placementType: 'auto',
        }));
        onSetClips(() => newClips, true);
        setSelectedClipId(newClips[0]?.id ?? null);
        setActionMessage({
          type: 'info',
          text: `Found ${newClips.length} story-matched B-roll moments! Click "Generate All" or customize individual clips.`,
        });
      }
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : 'Unable to analyze video.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const generateSingleClip = async (clip: BrollClip): Promise<boolean> => {
    onSetClips(
      (prev) =>
        prev.map((c) =>
          c.id === clip.id ? { ...c, status: 'generating', errorMessage: undefined } : c
        ),
      false
    );
    try {
      const res = await apiFetch('/api/broll/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clip.visualPrompt || clip.sceneDescription || clip.topic,
          style: clip.style,
          aspectRatio,
          sourceWidth: video?.width || 1080,
          sourceHeight: video?.height || 1920,
        }),
      });
      const rawBody = await res.text();
      let data: {
        mediaUrl?: string;
        mediaFilename?: string;
        mediaMimeType?: string;
        error?: string;
      } = {};
      try {
        data = rawBody ? JSON.parse(rawBody) : {};
      } catch {
        throw new Error(
          res.ok
            ? 'Server returned an unexpected response.'
            : `B-roll generation failed (HTTP ${res.status}).`
        );
      }
      if (!res.ok || !data.mediaUrl || !data.mediaFilename) {
        throw new Error(data.error || `B-roll generation failed (HTTP ${res.status}).`);
      }
      void trackFeatureUsage('brollImagesGenerated');
      onSetClips(
        (prev) =>
          prev.map((c) =>
            c.id === clip.id
              ? {
                  ...c,
                  mediaUrl: data.mediaUrl,
                  mediaFilename: data.mediaFilename,
                  mediaMimeType: data.mediaMimeType || 'image/png',
                  sourceType: 'ai-motion',
                  status: 'ready',
                  errorMessage: undefined,
                }
              : c
          ),
        true
      );
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Generation failed.';
      onSetClips(
        (prev) =>
          prev.map((c) =>
            c.id === clip.id ? { ...c, status: 'error', errorMessage: msg } : c
          ),
        false
      );
      return false;
    }
  };

  const handleGenerateAll = async () => {
    const targets = clips.filter((c) => c.status !== 'ready' || !c.mediaUrl);
    if (targets.length === 0) return;
    setIsBatchGenerating(true);
    setActionMessage(null);
    let okCount = 0;
    for (let i = 0; i < targets.length; i++) {
      setBatchProgressText(`Generating ${i + 1} of ${targets.length}: ${targets[i].topic}`);
      const ok = await generateSingleClip(targets[i]);
      if (ok) okCount++;
    }
    setBatchProgressText(null);
    setIsBatchGenerating(false);
    setActionMessage({
      type: okCount === targets.length ? 'info' : 'error',
      text:
        okCount === targets.length
          ? `Generated ${okCount} AI motion B-roll clip(s)! Preview them live or export in 1080p/4K.`
          : `Generated ${okCount}/${targets.length} clips. Check highlighted clips for details.`,
    });
  };

  const handleAddManualClip = () => {
    const maxDur = video?.duration || 30;
    const start = Math.max(0, Math.min(maxDur - 1.5, currentTime));
    const end = Math.min(maxDur, start + 3);
    const clip: BrollClip = {
      id: `broll-manual-${Date.now()}`,
      startTime: Number(start.toFixed(2)),
      endTime: Number(end.toFixed(2)),
      topic: 'Custom B-Roll',
      category: 'Manual',
      dialogueExcerpt: '',
      sceneDescription: 'Custom visual cutaway placed manually on timeline',
      reason: 'Manual placement',
      visualPrompt: 'Cinematic aerial city skyline at golden hour, dramatic clouds, shallow depth of field',
      style: preferredStyle,
      mode: 'fullscreen',
      transition: 'crossfade',
      transitionDuration: 0.4,
      motionPreset: 'zoom-in',
      muted: true,
      volume: 0.35,
      pipScale: 0.34,
      opacity: 1,
      sourceType: 'ai-motion',
      status: 'suggested',
      placementType: 'manual',
    };
    onSetClips((prev) => [...prev, clip].sort((a, b) => a.startTime - b.startTime), true);
    setSelectedClipId(clip.id);
    setRightInspectorTab('clip');
  };

  const handleUploadBrollFile = async (file: File, targetClipId: string | null) => {
    try {
      setActionMessage({ type: 'info', text: `Uploading ${file.name}...` });
      const fd = new FormData();
      fd.append('clip', file);
      const res = await apiFetch('/api/broll/upload-clip', { method: 'POST', body: fd });
      const data = (await res.json()) as {
        mediaUrl?: string;
        mediaFilename?: string;
        mediaMimeType?: string;
        sourceType?: 'uploaded-video' | 'uploaded-image';
        originalName?: string;
        error?: string;
      };
      if (!res.ok || !data.mediaUrl || !data.mediaFilename) {
        throw new Error(data.error || 'Clip upload failed.');
      }

      if (targetClipId) {
        onSetClips(
          (prev) =>
            prev.map((c) =>
              c.id === targetClipId
                ? {
                    ...c,
                    mediaUrl: data.mediaUrl,
                    mediaFilename: data.mediaFilename,
                    mediaMimeType: data.mediaMimeType,
                    sourceType: data.sourceType || 'uploaded-video',
                    status: 'ready',
                    errorMessage: undefined,
                  }
                : c
            ),
          true
        );
      } else {
        const maxDur = video?.duration || 30;
        const start = Math.max(0, Math.min(maxDur - 1.5, currentTime));
        const end = Math.min(maxDur, start + 3.5);
        const newClip: BrollClip = {
          id: `broll-up-${Date.now()}`,
          startTime: Number(start.toFixed(2)),
          endTime: Number(end.toFixed(2)),
          topic: file.name.replace(/\.[^.]+$/, '').slice(0, 28),
          category: 'Uploaded',
          dialogueExcerpt: '',
          sceneDescription: `Uploaded clip: ${file.name}`,
          reason: 'Manual media upload',
          visualPrompt: '',
          style: preferredStyle,
          mode: 'fullscreen',
          transition: 'crossfade',
          transitionDuration: 0.35,
          motionPreset: 'zoom-in',
          muted: true,
          volume: 0.35,
          pipScale: 0.34,
          opacity: 1,
          mediaUrl: data.mediaUrl,
          mediaFilename: data.mediaFilename,
          mediaMimeType: data.mediaMimeType,
          sourceType: data.sourceType || 'uploaded-video',
          status: 'ready',
          placementType: 'manual',
        };
        onSetClips((prev) => [...prev, newClip].sort((a, b) => a.startTime - b.startTime), true);
        setSelectedClipId(newClip.id);
      }
      setActionMessage({ type: 'info', text: `Loaded "${file.name}" onto B-roll timeline.` });
    } catch (err: unknown) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to upload B-roll clip.',
      });
    }
  };

  const handleUploadMusicFile = async (file: File) => {
    try {
      const fd = new FormData();
      fd.append('music', file);
      const res = await apiFetch('/api/broll/upload-music', { method: 'POST', body: fd });
      const data = (await res.json()) as {
        url?: string;
        filename?: string;
        mimeType?: string;
        name?: string;
        duration?: number;
        error?: string;
      };
      if (!res.ok || !data.url || !data.filename) {
        throw new Error(data.error || 'Music upload failed.');
      }
      onSetMusicTrack({
        name: data.name || file.name,
        url: data.url,
        filename: data.filename,
        mimeType: data.mimeType || 'audio/mpeg',
        duration: data.duration || 0,
        volume: 0.22,
        loop: true,
      });
      setActionMessage({ type: 'info', text: `Background music "${file.name}" added.` });
    } catch (err: unknown) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to upload background music.',
      });
    }
  };

  const handleStockSearch = async (overrideQuery?: string, overrideProvider?: 'auto' | 'wikimedia' | 'nasa' | 'pixabay') => {
    const q = (overrideQuery ?? stockQuery).trim();
    if (!q) return;
    const prov = overrideProvider ?? stockProvider;
    setStockLoading(true);
    setStockError(null);
    try {
      const res = await apiFetch('/api/broll/stock/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, provider: prov, perPage: 10 }),
      });
      const data = (await res.json()) as {
        results?: BrollStockResult[];
        error?: string;
        pixabayConfigured?: boolean;
      };
      if (typeof data.pixabayConfigured === 'boolean') {
        setPixabayConfigured(data.pixabayConfigured);
      }
      if (!res.ok) {
        throw new Error(data.error || 'Stock search failed.');
      }
      const list = data.results || [];
      setStockResults(list);
      if (list.length === 0) {
        setStockError('No matching free stock videos found for that phrase. Try a shorter keyword (e.g., "ocean", "city", "forest", "earth").');
      }
    } catch (err: unknown) {
      setStockError(err instanceof Error ? err.message : 'Unable to search stock footage.');
    } finally {
      setStockLoading(false);
    }
  };

  const handleImportStock = async (
    item: BrollStockResult,
    targetClipId?: string | null
  ): Promise<boolean> => {
    const resolvedTarget = targetClipId !== undefined ? targetClipId : selectedClipId;
    setImportingStockId(item.id);
    setStockError(null);
    try {
      const res = await apiFetch('/api/broll/stock/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ downloadUrl: item.downloadUrl }),
      });
      const data = (await res.json()) as {
        mediaUrl?: string;
        mediaFilename?: string;
        mediaMimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.mediaUrl || !data.mediaFilename) {
        throw new Error(data.error || 'Failed to import stock video.');
      }
      const provLabel =
        item.provider === 'pixabay'
          ? 'Pixabay'
          : item.provider === 'nasa'
          ? 'NASA Public Domain'
          : 'Wikimedia Commons';

      if (resolvedTarget) {
        onSetClips(
          (prev) =>
            prev.map((c) =>
              c.id === resolvedTarget
                ? {
                    ...c,
                    mediaUrl: data.mediaUrl,
                    mediaFilename: data.mediaFilename,
                    mediaMimeType: data.mediaMimeType || 'video/mp4',
                    sourceType: 'stock-video',
                    status: 'ready',
                    errorMessage: undefined,
                  }
                : c
            ),
          true
        );
      } else {
        const maxDur = video?.duration || 30;
        const start = Math.max(0, Math.min(maxDur - 1.5, currentTime));
        const end = Math.min(maxDur, start + Math.min(4, item.duration || 3));
        const newClip: BrollClip = {
          id: `broll-stock-${Date.now()}`,
          startTime: Number(start.toFixed(2)),
          endTime: Number(end.toFixed(2)),
          topic: item.title.slice(0, 26),
          category: 'Stock',
          dialogueExcerpt: '',
          sceneDescription: `${provLabel} video by ${item.author}`,
          reason: 'Free stock video import',
          visualPrompt: item.title,
          style: preferredStyle,
          mode: 'fullscreen',
          transition: 'crossfade',
          transitionDuration: 0.35,
          motionPreset: 'zoom-in',
          muted: true,
          volume: 0.35,
          pipScale: 0.34,
          opacity: 1,
          mediaUrl: data.mediaUrl,
          mediaFilename: data.mediaFilename,
          mediaMimeType: data.mediaMimeType || 'video/mp4',
          sourceType: 'stock-video',
          status: 'ready',
          placementType: 'manual',
        };
        onSetClips((prev) => [...prev, newClip].sort((a, b) => a.startTime - b.startTime), true);
        setSelectedClipId(newClip.id);
      }
      setPreviewStockItem(null);
      setActionMessage({
        type: 'info',
        text: `Inserted free ${provLabel} video onto the B-roll timeline!`,
      });
      return true;
    } catch (err: unknown) {
      setStockError(err instanceof Error ? err.message : 'Stock import failed.');
      return false;
    } finally {
      setImportingStockId(null);
    }
  };

  const handleAutoFillStock = async () => {
    const unfilled = clips.filter((c) => c.status !== 'ready' || !c.mediaUrl);
    if (unfilled.length === 0) {
      setStockError('All B-roll timeline clips already have media loaded.');
      return;
    }
    setIsAutoFillingStock(true);
    setStockError(null);
    let filled = 0;
    for (let i = 0; i < unfilled.length; i++) {
      const clip = unfilled[i];
      const rawQuery = (clip.stockQuery || clip.topic || clip.category || 'nature').trim();
      const keyword = rawQuery.split(/[\s,/]+/).filter(Boolean).slice(0, 3).join(' ');
      setBatchProgressText(`Finding stock clip ${i + 1}/${unfilled.length}: "${keyword}"`);
      try {
        const res = await apiFetch('/api/broll/stock/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: keyword, provider: 'auto', perPage: 4 }),
        });
        const data = (await res.json()) as { results?: BrollStockResult[] };
        const candidate = data.results?.[0];
        if (candidate) {
          const ok = await handleImportStock(candidate, clip.id);
          if (ok) filled++;
        }
      } catch {
        // continue to next clip
      }
    }
    setBatchProgressText(null);
    setIsAutoFillingStock(false);
    setActionMessage({
      type: filled > 0 ? 'info' : 'error',
      text:
        filled > 0
          ? `Auto-inserted ${filled} of ${unfilled.length} free stock video clip(s) onto your timeline!`
          : 'No matching stock clips could be auto-fetched. Try manual search or AI Generate.',
    });
  };

  const handleStartExport = async () => {
    if (!videoId) {
      setExportJob({
        jobId: '',
        status: 'error',
        progress: 0,
        stage: 'Not ready',
        message: 'Please wait for video upload to finish before exporting.',
        error: 'Missing server videoId.',
        resolution: exportResolution,
        aspectRatio,
      });
      return;
    }

    if (exportPollRef.current) window.clearInterval(exportPollRef.current);
    setExportJob({
      jobId: '',
      status: 'queued',
      progress: 4,
      stage: 'Queued',
      message: 'Starting FFmpeg server rendering...',
      resolution: exportResolution,
      aspectRatio,
    });

    try {
      const readyPayloadClips = clips
        .filter((c) => c.status === 'ready' && c.mediaFilename)
        .map((c) => ({
          id: c.id,
          startTime: c.startTime,
          endTime: c.endTime,
          mediaFilename: c.mediaFilename!,
          mode: c.mode,
          transition: c.transition,
          transitionDuration: c.transitionDuration,
          motionPreset: c.motionPreset,
          muted: c.muted,
          volume: c.volume,
          pipScale: c.pipScale,
          opacity: c.opacity,
        }));

      const res = await apiFetch('/api/broll/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId,
          aspectRatio,
          resolution: exportResolution,
          burnCaptions,
          captions: captions.map((c) => ({
            startTime: c.startTime,
            endTime: c.endTime,
            text: c.text,
          })),
          captionStyle: {
            fontSize: activeStyle.fontSize,
            textColor: activeStyle.textColor,
            outlineColor: activeStyle.outlineColor,
            outlineWidth: activeStyle.outlineWidth,
            position: activeStyle.position,
            backgroundEnabled: activeStyle.backgroundEnabled,
            backgroundColor: activeStyle.backgroundColor,
            backgroundOpacity: activeStyle.backgroundOpacity,
            uppercase: activeStyle.uppercase,
            verticalOffset: activeStyle.verticalOffset,
          },
          clips: readyPayloadClips,
          music: musicTrack
            ? {
                filename: musicTrack.filename,
                volume: musicTrack.volume,
                loop: musicTrack.loop,
              }
            : null,
        }),
      });
      const startData = (await res.json()) as { jobId?: string; error?: string };
      if (!res.ok || !startData.jobId) {
        throw new Error(startData.error || 'Failed to launch export job.');
      }

      const jobId = startData.jobId;
      exportPollRef.current = window.setInterval(async () => {
        try {
          const pr = await apiFetch(`/api/broll/export/${jobId}`);
          const job = (await pr.json()) as BrollExportJob;
          setExportJob(job);
          if (job.status === 'done' || job.status === 'error') {
            if (job.status === 'done') {
              void trackFeatureUsage('exportsCompleted');
            }
            if (exportPollRef.current) {
              window.clearInterval(exportPollRef.current);
              exportPollRef.current = null;
            }
          }
        } catch {
          // keep polling briefly
        }
      }, 1000);
    } catch (err: unknown) {
      setExportJob({
        jobId: '',
        status: 'error',
        progress: 0,
        stage: 'Error',
        message: err instanceof Error ? err.message : 'Export failed.',
        error: err instanceof Error ? err.message : 'Export failed.',
        resolution: exportResolution,
        aspectRatio,
      });
    }
  };

  // Compute live visual transition styles for the active B-roll overlay
  const activeOverlayStyle = useMemo<React.CSSProperties>(() => {
    if (!activeBrollClip) return {};
    const dur = Math.max(0.2, activeBrollClip.endTime - activeBrollClip.startTime);
    const localT = Math.max(0, currentTime - activeBrollClip.startTime);
    const prog = Math.min(1, localT / dur);
    const tDur = Math.max(0.05, Math.min(dur / 2.2, activeBrollClip.transitionDuration || 0.35));
    const inAmt = Math.min(1, localT / tDur);
    const outAmt = Math.min(1, (dur - localT) / tDur);
    const edgeAlpha =
      activeBrollClip.transition === 'cut' ? 1 : Math.max(0, Math.min(inAmt, outAmt));

    const style: React.CSSProperties = {
      opacity: edgeAlpha * (activeBrollClip.opacity ?? 1),
    };

    if (activeBrollClip.mode === 'fullscreen') {
      if (activeBrollClip.transition === 'slide' && inAmt < 1) {
        style.transform = `translateX(${((1 - inAmt) * 100).toFixed(1)}%)`;
      } else if (activeBrollClip.transition === 'zoom' && inAmt < 1) {
        style.transform = `scale(${(1.12 - inAmt * 0.12).toFixed(3)})`;
      }
      if (
        activeBrollClip.sourceType === 'ai-motion' ||
        activeBrollClip.sourceType === 'uploaded-image'
      ) {
        style.willChange = 'transform, opacity';
      }
    }
    void prog;
    return style;
  }, [activeBrollClip, currentTime]);

  const activeMediaTransform = useMemo(() => {
    if (!activeBrollClip) return undefined;
    const isImg =
      activeBrollClip.sourceType === 'ai-motion' ||
      activeBrollClip.sourceType === 'uploaded-image';
    if (!isImg) return undefined;
    const dur = Math.max(0.2, activeBrollClip.endTime - activeBrollClip.startTime);
    const prog = (currentTime - activeBrollClip.startTime) / dur;
    return getKenBurnsTransform(activeBrollClip.motionPreset, prog);
  }, [activeBrollClip, currentTime]);

  const pipPositionClass = (mode: BrollDisplayMode) => {
    switch (mode) {
      case 'pip-bl':
        return 'bottom-[15%] left-[4%]';
      case 'pip-tr':
        return 'top-[6%] right-[4%]';
      case 'pip-tl':
        return 'top-[6%] left-[4%]';
      case 'pip-br':
      default:
        return 'bottom-[15%] right-[4%]';
    }
  };

  if (!video) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16 bg-[#09090D]">
        <div className="max-w-xl w-full rounded-2xl border border-white/[0.08] bg-[#0F0F17] p-8 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-600/25 border border-cyan-400/30">
            <Clapperboard className="w-7 h-7 text-cyan-300" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">AI B-Roll Studio</h1>
          <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed">
            Upload your video (up to 100 MB) to analyze dialogue, scenes, and emotions with Gemini,
            auto-place synchronized B-roll on a multi-track timeline, edit alongside captions, and
            export real 1080p or 4K MP4 videos via FFmpeg.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onUploadVideoClick}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-950/40 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload Video (up to 100 MB)
            </button>
            <button
              type="button"
              onClick={onBackToCaptions}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-medium text-zinc-200 cursor-pointer"
            >
              Back to Captions
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 lg:flex-none flex flex-col min-h-0 lg:h-[calc(100vh-3.5rem)] lg:overflow-hidden bg-[#09090D]">
      {/* Hidden File Inputs */}
      <input
        ref={replaceClipInputRef}
        type="file"
        accept="video/*,image/*,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadBrollFile(f, replaceTargetIdRef.current);
          e.target.value = '';
        }}
      />
      <input
        ref={addClipInputRef}
        type="file"
        accept="video/*,image/*,.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadBrollFile(f, null);
          e.target.value = '';
        }}
      />
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadMusicFile(f);
          e.target.value = '';
        }}
      />
      {musicTrack && <audio ref={musicAudioRef} src={musicTrack.url} preload="auto" />}

      {/* Compact Connected Workflow Strip */}
      <div className="shrink-0 px-4 py-2 border-b border-white/[0.07] bg-[#0C0C13] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] overflow-x-auto">
          {[
            { label: '1. Video', done: Boolean(videoId) },
            { label: '2. Captions', done: captions.length > 0, action: onGenerateCaptionsClick },
            { label: '3. AI Analysis', done: Boolean(analysis) },
            { label: '4. B-Roll', done: readyClipsCount > 0 },
            { label: '5. Export', done: exportJob?.status === 'done' },
          ].map((step) => (
            <button
              key={step.label}
              type="button"
              onClick={step.action}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium whitespace-nowrap border transition-colors ${
                step.done
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                  : 'bg-white/[0.03] border-white/[0.08] text-zinc-400'
              } ${step.action ? 'cursor-pointer hover:border-violet-400/50' : 'cursor-default'}`}
            >
              {step.done && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
              {step.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToCaptions}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-[11px] font-medium text-zinc-200 cursor-pointer"
          >
            <Captions className="w-3.5 h-3.5 text-violet-400" />
            Edit Captions
          </button>
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 px-3.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export 1080p / 4K
          </button>
        </div>
      </div>

      {/* Main 3-Pane Premiere-Style Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(280px,330px)_minmax(0,1fr)_minmax(280px,320px)] min-h-0 overflow-hidden">
        {/* LEFT PANE: AI Analysis & B-Roll Queue */}
        <aside className="order-2 lg:order-none border-t lg:border-t-0 lg:border-r border-white/[0.08] bg-[#0C0C12] flex flex-col min-h-0 max-h-[520px] lg:max-h-none overflow-hidden">
          <div className="p-3.5 border-b border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                AI Video Analysis
              </h2>
              <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#14141F] p-0.5 text-[10px]">
                {(['auto', 'manual'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPlacementMode(m)}
                    className={`px-2 py-0.5 rounded-md font-semibold capitalize cursor-pointer ${
                      placementMode === m ? 'bg-cyan-500/25 text-cyan-200' : 'text-zinc-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 text-[10px] font-medium text-zinc-400">
                B-Roll Visual Style
                <select
                  value={preferredStyle}
                  onChange={(e) => setPreferredStyle(e.target.value as BrollStyle)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                >
                  {BROLL_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={handleAnalyzeVideo}
              disabled={isAnalyzing || !videoId}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 px-3 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing Scenes & Dialogue...
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5" />
                  Analyze Video for Smart B-Roll
                </>
              )}
            </button>

            {!videoId && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 px-2.5 py-2 text-[10px] text-amber-200 flex items-center justify-between gap-2">
                <span className="leading-snug">
                  Upload video to the server to unlock AI Analysis and MP4 export.
                </span>
                <button
                  type="button"
                  onClick={onUploadVideoClick}
                  className="shrink-0 rounded-md bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/40 px-2 py-1 text-[10px] font-semibold text-amber-100 cursor-pointer"
                >
                  Re-upload
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleGenerateAll}
                disabled={isBatchGenerating || clips.length === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/35 border border-violet-400/35 disabled:opacity-40 px-2.5 py-1.5 text-[11px] font-semibold text-violet-100 cursor-pointer"
              >
                {isBatchGenerating ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                Generate All
              </button>
              <button
                type="button"
                onClick={() => addClipInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Upload Clip
              </button>
            </div>

            <p className="text-[10px] leading-snug text-zinc-400">
              AI generates high-resolution cinematic visuals animated with smooth camera motion.
              Upload MP4/MOV/WebM clips anytime to mix real video footage.
            </p>

            {batchProgressText && (
              <div className="rounded-lg bg-violet-500/15 border border-violet-400/30 px-2.5 py-1.5 text-[11px] text-violet-200 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="truncate">{batchProgressText}</span>
              </div>
            )}
            {analyzeError && (
              <div className="rounded-lg bg-rose-500/15 border border-rose-400/35 px-2.5 py-2 text-[11px] text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{analyzeError}</span>
              </div>
            )}
            {actionMessage && (
              <div
                className={`rounded-lg px-2.5 py-1.5 text-[11px] border ${
                  actionMessage.type === 'error'
                    ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                    : 'bg-cyan-500/15 border-cyan-400/30 text-cyan-100'
                }`}
              >
                {actionMessage.text}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {analysis && (
              <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/15 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                    Scene Intelligence
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {analysis.dominantMood} · {analysis.sceneCount} scenes
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">{analysis.videoSummary}</p>
                {analysis.detectedThemes.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {analysis.detectedThemes.slice(0, 5).map((t) => (
                      <span
                        key={t}
                        className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-zinc-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Timeline B-Roll Clips ({clips.length})
              </span>
              <button
                type="button"
                onClick={handleAddManualClip}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Manual Slot
              </button>
            </div>

            {clips.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                No B-roll clips placed yet. Run AI Video Analysis or add a clip manually.
              </div>
            ) : (
              clips.map((clip) => {
                const isSelected = clip.id === selectedClipId;
                const isReady = clip.status === 'ready' && Boolean(clip.mediaUrl);
                const isVideo =
                  clip.sourceType === 'uploaded-video' || clip.sourceType === 'stock-video';

                return (
                  <div
                    key={clip.id}
                    onClick={() => {
                      setSelectedClipId(clip.id);
                      setRightInspectorTab('clip');
                      seekTo(clip.startTime + 0.05);
                    }}
                    className={`rounded-xl border p-2.5 transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'border-cyan-400/70 bg-cyan-950/25 shadow-md shadow-cyan-950/30'
                        : 'border-white/[0.08] bg-[#12121B] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-16 h-12 rounded-lg overflow-hidden bg-black/50 border border-white/10 shrink-0 flex items-center justify-center relative">
                        {isReady && clip.mediaUrl ? (
                          isVideo ? (
                            <video
                              src={clip.mediaUrl}
                              className="w-full h-full object-cover"
                              muted
                            />
                          ) : (
                            <img
                              src={clip.mediaUrl}
                              alt={clip.topic}
                              className="w-full h-full object-cover"
                            />
                          )
                        ) : clip.status === 'generating' ? (
                          <Loader2 className="w-4 h-4 text-violet-300 animate-spin" />
                        ) : (
                          <Film className="w-4 h-4 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-white truncate">
                            {clip.topic}
                          </span>
                          <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                            {clip.startTime.toFixed(1)}s–{clip.endTime.toFixed(1)}s
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 line-clamp-2 mt-0.5">
                          {clip.dialogueExcerpt || clip.sceneDescription}
                        </p>
                      </div>
                    </div>

                    {clip.errorMessage && (
                      <p className="text-[10px] text-rose-300 bg-rose-950/40 rounded px-2 py-1">
                        {clip.errorMessage}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-1.5 pt-0.5">
                      <span className="text-[9px] uppercase tracking-wider font-semibold text-zinc-400">
                        {clip.mode === 'fullscreen' ? 'Full Screen' : 'PiP'} · {clip.style}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            generateSingleClip(clip);
                          }}
                          disabled={clip.status === 'generating'}
                          className="inline-flex items-center gap-1 rounded-md bg-violet-600/25 hover:bg-violet-600/40 px-2 py-0.5 text-[10px] font-semibold text-violet-100 cursor-pointer disabled:opacity-40"
                        >
                          <RefreshCw className="w-2.5 h-2.5" />
                          {isReady ? 'Regen' : 'Generate'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            replaceTargetIdRef.current = clip.id;
                            replaceClipInputRef.current?.click();
                          }}
                          className="rounded-md bg-white/[0.06] hover:bg-white/[0.12] px-2 py-0.5 text-[10px] font-medium text-zinc-200 cursor-pointer"
                        >
                          Replace
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER PANE: Live Preview Window */}
        <section className="order-1 lg:order-none flex flex-col bg-[#07070C] min-w-0 min-h-0 overflow-hidden">
          {/* Aspect Ratio Bar */}
          <div className="shrink-0 px-4 py-2 border-b border-white/[0.07] bg-[#0B0B12] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {BROLL_ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetAspectRatio(opt.id)}
                  title={opt.subtitle}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    aspectRatio === opt.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-zinc-400 hover:text-white border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="text-[11px] text-zinc-400 font-mono">
              {readyClipsCount}/{clips.length} ready
            </div>
          </div>

          {/* Preview Canvas */}
          <div
            ref={brollCanvasRef}
            className="flex-1 min-h-[300px] sm:min-h-[360px] lg:min-h-0 flex items-center justify-center p-3 overflow-hidden relative w-full bg-[#050508]"
          >
            <div
              style={
                fittedPreviewSize.width > 0 && fittedPreviewSize.height > 0
                  ? {
                      width: `${fittedPreviewSize.width}px`,
                      height: `${fittedPreviewSize.height}px`,
                    }
                  : undefined
              }
              className={`relative bg-black rounded-2xl overflow-hidden border border-white/10 shadow-2xl shadow-black/80 flex items-center justify-center shrink-0 ${
                fittedPreviewSize.width > 0 && fittedPreviewSize.height > 0
                  ? ''
                  : getPreviewAspectClass(aspectRatio, video.width, video.height)
              }`}
            >
              {/* Main Original Video */}
              <video
                ref={mainVideoRef}
                src={video.objectUrl}
                playsInline
                muted={origMuted}
                onLoadedMetadata={(e) => {
                  const el = e.currentTarget;
                  onVideoMetadataLoaded(el.duration, el.videoWidth, el.videoHeight);
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                onClick={togglePlay}
                className="w-full h-full object-contain cursor-pointer"
              />

              {/* Active B-Roll Overlay */}
              {activeBrollClip && activeBrollClip.mediaUrl && (() => {
                const isPip = activeBrollClip.mode !== 'fullscreen';
                const pipPct = `${Math.round(Math.max(0.2, Math.min(0.6, activeBrollClip.pipScale || 0.34)) * 100)}%`;
                const outerStyle: React.CSSProperties = isPip
                  ? { ...activeOverlayStyle, width: pipPct, height: pipPct }
                  : activeOverlayStyle;

                return (
                  <div
                    style={outerStyle}
                    className={`pointer-events-none absolute overflow-hidden z-10 ${
                      !isPip
                        ? 'inset-0'
                        : `${pipPositionClass(activeBrollClip.mode)} rounded-xl border-2 border-white/30 shadow-2xl`
                    }`}
                  >
                    <div className="w-full h-full overflow-hidden">
                      {activeBrollClip.sourceType === 'uploaded-video' ||
                      activeBrollClip.sourceType === 'stock-video' ? (
                        <video
                          key={activeBrollClip.id}
                          ref={brollVideoRef}
                          src={activeBrollClip.mediaUrl}
                          loop
                          playsInline
                          muted={activeBrollClip.muted}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          key={activeBrollClip.id}
                          src={activeBrollClip.mediaUrl}
                          alt={activeBrollClip.topic}
                          style={{ transform: activeMediaTransform }}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Synced Caption Overlay */}
              {activeCaption && (
                <div
                  className={`pointer-events-none absolute left-4 right-4 flex justify-center text-center z-20 ${
                    activeStyle.position === 'top'
                      ? 'top-[10%]'
                      : activeStyle.position === 'center'
                      ? 'top-1/2 -translate-y-1/2'
                      : 'bottom-[12%]'
                  }`}
                >
                  <span
                    style={{
                      color: activeStyle.textColor || '#FFFFFF',
                      fontFamily: activeStyle.fontFamily,
                      fontWeight: activeStyle.fontWeight || 800,
                      textTransform: activeStyle.uppercase ? 'uppercase' : 'none',
                      textShadow: '0 2px 12px rgba(0,0,0,0.9)',
                      backgroundColor: activeStyle.backgroundEnabled
                        ? 'rgba(0,0,0,0.65)'
                        : 'transparent',
                    }}
                    className="px-2.5 py-1 rounded-lg text-sm md:text-base leading-snug max-w-[92%]"
                  >
                    {activeCaption.text}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Playback Transport Bar */}
          <div className="shrink-0 h-12 px-4 border-t border-white/[0.07] bg-[#0B0B12] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => seekTo(currentTime - 3)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                title="Back 3s"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="h-8 w-8 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => seekTo(currentTime + 3)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                title="Forward 3s"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <span className="ml-2 text-xs font-mono text-zinc-300">
                {formatTimecode(currentTime)}{' '}
                <span className="text-zinc-500">/ {formatTimecode(video.duration)}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOrigMuted((m) => !m)}
                title={origMuted ? 'Unmute original audio' : 'Mute original audio'}
                className="p-1.5 rounded-lg text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
              >
                {origMuted ? (
                  <VolumeX className="w-4 h-4 text-rose-300" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-300" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={origMuted ? 0 : origVolume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setOrigVolume(v);
                  setOrigMuted(v === 0);
                  if (mainVideoRef.current) mainVideoRef.current.volume = v;
                }}
                className="w-16 accent-emerald-400 cursor-pointer"
              />
            </div>
          </div>
        </section>

        {/* RIGHT PANE: Inspector / Stock / Background Music */}
        <aside className="order-3 lg:order-none border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#0D0D14] flex flex-col min-h-0 max-h-[520px] lg:max-h-none overflow-hidden">
          <div className="grid grid-cols-3 gap-1 p-2 border-b border-white/[0.07]">
            {(
              [
                { id: 'clip', label: 'Clip', icon: SlidersHorizontal },
                { id: 'stock', label: 'Stock', icon: Search },
                { id: 'audio', label: 'Music', icon: Music },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightInspectorTab(tab.id)}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    rightInspectorTab === tab.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {rightInspectorTab === 'clip' && (
              <>
                {!selectedClip ? (
                  <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-zinc-500">
                    Select any B-roll clip on the left queue or timeline to customize timing, style,
                    PiP mode, transitions, audio mute, and motion.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-white truncate">
                        {selectedClip.topic}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          onSetClips((prev) => prev.filter((c) => c.id !== selectedClip.id), true);
                          setSelectedClipId(null);
                        }}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        title="Delete B-roll clip"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <label className="block text-[10px] font-medium text-zinc-400">
                      Topic Label
                      <input
                        type="text"
                        value={selectedClip.topic}
                        onChange={(e) =>
                          onSetClips(
                            (prev) =>
                              prev.map((c) =>
                                c.id === selectedClip.id ? { ...c, topic: e.target.value } : c
                              ),
                            false
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-medium text-zinc-400">
                        Start (s)
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          max={video.duration || 999}
                          value={selectedClip.startTime}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? {
                                        ...c,
                                        startTime: Math.max(
                                          0,
                                          Math.min(c.endTime - 0.5, Number(e.target.value) || 0)
                                        ),
                                      }
                                    : c
                                ),
                              false
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2 py-1 text-xs text-white"
                        />
                      </label>
                      <label className="text-[10px] font-medium text-zinc-400">
                        End (s)
                        <input
                          type="number"
                          step={0.1}
                          min={selectedClip.startTime + 0.5}
                          max={video.duration || 999}
                          value={selectedClip.endTime}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? {
                                        ...c,
                                        endTime: Math.max(
                                          c.startTime + 0.5,
                                          Math.min(
                                            video.duration || 999,
                                            Number(e.target.value) || c.endTime
                                          )
                                        ),
                                      }
                                    : c
                                ),
                              false
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2 py-1 text-xs text-white"
                        />
                      </label>
                    </div>

                    <label className="block text-[10px] font-medium text-zinc-400">
                      AI Visual Prompt
                      <textarea
                        rows={3}
                        value={selectedClip.visualPrompt}
                        onChange={(e) =>
                          onSetClips(
                            (prev) =>
                              prev.map((c) =>
                                c.id === selectedClip.id
                                  ? { ...c, visualPrompt: e.target.value }
                                  : c
                              ),
                            false
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-cyan-400 resize-none"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => generateSingleClip(selectedClip)}
                        disabled={selectedClip.status === 'generating'}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-cyan-600 px-2.5 py-2 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-40"
                      >
                        {selectedClip.status === 'generating' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        Generate AI
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          replaceTargetIdRef.current = selectedClip.id;
                          replaceClipInputRef.current?.click();
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] px-2.5 py-2 text-[11px] font-semibold text-zinc-200 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Replace File
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-medium text-zinc-400">
                        Style
                        <select
                          value={selectedClip.style}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, style: e.target.value as BrollStyle }
                                    : c
                                ),
                              true
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2 py-1.5 text-[11px] text-white"
                        >
                          {BROLL_STYLE_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-[10px] font-medium text-zinc-400">
                        Display Mode
                        <select
                          value={selectedClip.mode}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, mode: e.target.value as BrollDisplayMode }
                                    : c
                                ),
                              true
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2 py-1.5 text-[11px] text-white"
                        >
                          {BROLL_MODE_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="flex items-center gap-2 text-[10px] text-zinc-400">
                      {selectedClip.mode === 'fullscreen' ? (
                        <Maximize2 className="w-3.5 h-3.5 text-cyan-300" />
                      ) : (
                        <PictureInPicture2 className="w-3.5 h-3.5 text-cyan-300" />
                      )}
                      <span>
                        {selectedClip.mode === 'fullscreen'
                          ? 'Full-screen cutaway'
                          : 'Picture-in-picture overlay'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {selectedClip.mode !== 'fullscreen' && (
                        <label className="text-[10px] font-medium text-zinc-400">
                          PiP Size ({Math.round((selectedClip.pipScale || 0.34) * 100)}%)
                          <input
                            type="range"
                            min={0.22}
                            max={0.55}
                            step={0.02}
                            value={selectedClip.pipScale || 0.34}
                            onChange={(e) =>
                              onSetClips(
                                (prev) =>
                                  prev.map((c) =>
                                    c.id === selectedClip.id
                                      ? { ...c, pipScale: Number(e.target.value) }
                                      : c
                                  ),
                                false
                              )
                            }
                            className="mt-2 w-full accent-cyan-400 cursor-pointer"
                          />
                        </label>
                      )}
                      <label className={`text-[10px] font-medium text-zinc-400 ${selectedClip.mode === 'fullscreen' ? 'col-span-2' : ''}`}>
                        Opacity ({Math.round((selectedClip.opacity ?? 1) * 100)}%)
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={selectedClip.opacity ?? 1}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, opacity: Number(e.target.value) }
                                    : c
                                ),
                              false
                            )
                          }
                          className="mt-2 w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-medium text-zinc-400">
                        Transition
                        <select
                          value={selectedClip.transition}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, transition: e.target.value as BrollTransition }
                                    : c
                                ),
                              true
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2 py-1.5 text-[11px] text-white"
                        >
                          {BROLL_TRANSITION_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-[10px] font-medium text-zinc-400">
                        Trans. Dur ({selectedClip.transitionDuration.toFixed(2)}s)
                        <input
                          type="range"
                          min={0.1}
                          max={1.2}
                          step={0.05}
                          value={selectedClip.transitionDuration}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, transitionDuration: Number(e.target.value) }
                                    : c
                                ),
                              false
                            )
                          }
                          className="mt-2 w-full accent-cyan-400 cursor-pointer"
                        />
                      </label>
                    </div>

                    <label className="block text-[10px] font-medium text-zinc-400">
                      Camera Motion (AI / Image Clips)
                      <select
                        value={selectedClip.motionPreset}
                        onChange={(e) =>
                          onSetClips(
                            (prev) =>
                              prev.map((c) =>
                                c.id === selectedClip.id
                                  ? { ...c, motionPreset: e.target.value as BrollMotionPreset }
                                  : c
                              ),
                            true
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-white/10 bg-[#14141F] px-2 py-1.5 text-[11px] text-white"
                      >
                        {BROLL_MOTION_OPTIONS.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="rounded-lg border border-white/[0.08] bg-[#12121B] p-2.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-zinc-200">
                          B-Roll Audio Mute
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id ? { ...c, muted: !c.muted } : c
                                ),
                              true
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                            selectedClip.muted
                              ? 'bg-rose-500/20 text-rose-200'
                              : 'bg-emerald-500/20 text-emerald-200'
                          }`}
                        >
                          {selectedClip.muted ? (
                            <>
                              <VolumeX className="w-3 h-3" /> Muted
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" /> Active
                            </>
                          )}
                        </button>
                      </div>
                      {!selectedClip.muted && (
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={selectedClip.volume}
                          onChange={(e) =>
                            onSetClips(
                              (prev) =>
                                prev.map((c) =>
                                  c.id === selectedClip.id
                                    ? { ...c, volume: Number(e.target.value) }
                                    : c
                                ),
                              false
                            )
                          }
                          className="w-full accent-emerald-400 cursor-pointer"
                        />
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {rightInspectorTab === 'stock' && (
              <div className="space-y-3">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={stockQuery}
                    onChange={(e) => setStockQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleStockSearch()}
                    placeholder="Search ocean, city, earth, nature..."
                    className="flex-1 rounded-lg border border-white/10 bg-[#14141F] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleStockSearch()}
                    disabled={stockLoading}
                    className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  >
                    {stockLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
                  </button>
                </div>

                {/* Source selector */}
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'auto', label: 'All Free' },
                      { id: 'wikimedia', label: 'Wikimedia' },
                      { id: 'nasa', label: 'NASA' },
                      { id: 'pixabay', label: pixabayConfigured ? 'Pixabay ✓' : 'Pixabay' },
                    ] as const
                  ).map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setStockProvider(src.id);
                        if (stockQuery.trim()) handleStockSearch(stockQuery, src.id);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                        stockProvider === src.id
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>

                {/* Quick search topics */}
                <div className="flex flex-wrap gap-1">
                  {selectedClip?.stockQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setStockQuery(selectedClip.stockQuery!);
                        handleStockSearch(selectedClip.stockQuery!);
                      }}
                      className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-semibold text-cyan-200 cursor-pointer"
                    >
                      Match: {selectedClip.stockQuery}
                    </button>
                  )}
                  {['Travel', 'Nature', 'City', 'Ocean', 'Space', 'Technology'].map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        setStockQuery(topic.toLowerCase());
                        handleStockSearch(topic.toLowerCase());
                      }}
                      className="px-2 py-0.5 rounded-full bg-white/[0.05] hover:bg-white/[0.12] text-[10px] text-zinc-300 cursor-pointer"
                    >
                      {topic}
                    </button>
                  ))}
                </div>

                {/* One-click Auto-Fill timeline slots */}
                {clips.some((c) => c.status !== 'ready' || !c.mediaUrl) && (
                  <button
                    type="button"
                    onClick={handleAutoFillStock}
                    disabled={isAutoFillingStock}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 py-1.5 text-[11px] font-semibold text-emerald-100 cursor-pointer disabled:opacity-50"
                  >
                    {isAutoFillingStock ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Auto-Filling Timeline...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Auto-Fill Empty Slots with Free Stock
                      </>
                    )}
                  </button>
                )}

                <p className="text-[10px] text-zinc-400 leading-snug">
                  Free stock video works with zero API keys via <strong>Wikimedia Commons</strong>{' '}
                  &amp; <strong>NASA</strong>.{' '}
                  {pixabayConfigured
                    ? 'Pixabay HD is also active!'
                    : 'Optional: add PIXABAY_API_KEY in server secrets for extra HD footage.'}
                </p>

                {stockError && (
                  <div className="rounded-lg bg-rose-500/15 border border-rose-400/30 p-2.5 text-[11px] text-rose-200">
                    {stockError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {stockResults.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg overflow-hidden border border-white/10 bg-[#14141F] flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewStockItem(item)}
                        className="relative w-full h-24 bg-black/70 overflow-hidden group cursor-pointer"
                        title="Preview video"
                      >
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <video
                            src={`${item.previewUrl || item.downloadUrl}#t=0.5`}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/30 group-hover:bg-black/50 flex items-center justify-center transition-colors">
                          <span className="h-7 w-7 rounded-full bg-white/90 text-black flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 ml-0.5" />
                          </span>
                        </div>
                        <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[8px] font-bold uppercase text-cyan-200">
                          {item.provider}
                        </span>
                      </button>
                      <div className="p-1.5 space-y-1 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-[10px] font-medium text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[9px] text-zinc-400 truncate">
                            {item.duration}s · {item.author}
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewStockItem(item)}
                            className="rounded bg-white/[0.08] hover:bg-white/[0.16] px-1.5 py-1 text-[10px] text-zinc-200 cursor-pointer"
                            title="Preview"
                          >
                            <Play className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleImportStock(item)}
                            disabled={importingStockId === item.id}
                            className="flex-1 rounded bg-cyan-600 hover:bg-cyan-500 py-1 text-[10px] font-semibold text-white cursor-pointer disabled:opacity-50"
                          >
                            {importingStockId === item.id
                              ? 'Adding...'
                              : selectedClipId
                              ? 'Replace'
                              : 'Insert'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rightInspectorTab === 'audio' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-white/[0.08] bg-[#12121B] p-3 space-y-2.5">
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-amber-400" />
                    Background Music
                  </h3>
                  {musicTrack ? (
                    <>
                      <div className="text-[11px] text-amber-100 truncate font-medium">
                        {musicTrack.name}
                      </div>
                      <label className="block text-[10px] text-zinc-400">
                        Volume ({Math.round(musicTrack.volume * 100)}%)
                        <input
                          type="range"
                          min={0.02}
                          max={1}
                          step={0.02}
                          value={musicTrack.volume}
                          onChange={(e) =>
                            onSetMusicTrack({ ...musicTrack, volume: Number(e.target.value) })
                          }
                          className="mt-1.5 w-full accent-amber-400 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={musicTrack.loop}
                          onChange={(e) =>
                            onSetMusicTrack({ ...musicTrack, loop: e.target.checked })
                          }
                          className="accent-amber-400"
                        />
                        Loop automatically to video length
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => musicInputRef.current?.click()}
                          className="rounded-lg border border-white/10 bg-white/[0.05] py-1.5 text-[11px] font-medium text-zinc-200 cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => onSetMusicTrack(null)}
                          className="rounded-lg border border-rose-400/30 bg-rose-500/15 py-1.5 text-[11px] font-medium text-rose-200 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-[11px] text-zinc-400 leading-relaxed">
                        Upload an MP3, WAV, M4A, AAC, or OGG track to blend beneath your original
                        dialogue audio in both preview and FFmpeg export.
                      </p>
                      <button
                        type="button"
                        onClick={() => musicInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 py-2 text-xs font-semibold text-amber-100 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Background Music
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Multi-Track B-Roll Timeline */}
      <BRollTimeline
        duration={video.duration}
        currentTime={currentTime}
        clips={clips}
        captions={captions}
        musicTrack={musicTrack}
        videoThumbnails={videoThumbnails}
        waveformPeaks={waveformPeaks}
        selectedClipId={selectedClipId}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        onSeek={seekTo}
        onSelectClip={(id) => {
          setSelectedClipId(id);
          if (id) setRightInspectorTab('clip');
        }}
        onUpdateClipTiming={(id, startTime, endTime, commit) =>
          onSetClips(
            (prev) =>
              prev.map((c) => (c.id === id ? { ...c, startTime, endTime } : c)),
            Boolean(commit)
          )
        }
        onAddManualClip={handleAddManualClip}
        onDeleteClip={(id) => {
          onSetClips((prev) => prev.filter((c) => c.id !== id), true);
          if (selectedClipId === id) setSelectedClipId(null);
        }}
        onToggleClipMute={(id) =>
          onSetClips(
            (prev) => prev.map((c) => (c.id === id ? { ...c, muted: !c.muted } : c)),
            true
          )
        }
        onUploadMusicClick={() => musicInputRef.current?.click()}
        onRemoveMusic={() => onSetMusicTrack(null)}
      />

      {/* FFmpeg 1080p / 4K Export Modal */}
      {isExportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#101018] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Export B-Roll MP4 (FFmpeg)</h2>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="text-[11px] font-medium text-zinc-400">Output Resolution</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: '1080p', label: '1080p Full HD', sub: 'Fast H.264 MP4' },
                      { id: '4k', label: '4K Ultra HD', sub: 'High-bitrate MP4' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setExportResolution(opt.id)}
                      className={`rounded-xl border p-2.5 text-left cursor-pointer ${
                        exportResolution === opt.id
                          ? 'border-cyan-400 bg-cyan-500/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-zinc-300'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[10px] text-zinc-400">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-medium text-zinc-400">Aspect Ratio</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {BROLL_ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetAspectRatio(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        aspectRatio === opt.id
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                          : 'border-white/10 text-zinc-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={burnCaptions}
                  onChange={(e) => setBurnCaptions(e.target.checked)}
                  className="accent-cyan-400"
                />
                Burn synced captions into exported video ({captions.length} segments)
              </label>

              <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-3 py-2 text-[11px] text-zinc-300">
                Ready B-roll clips: <strong>{readyClipsCount}</strong> · Background music:{' '}
                <strong>{musicTrack ? musicTrack.name : 'None'}</strong>
              </div>
            </div>

            {exportJob && (
              <div className="rounded-xl border border-white/10 bg-[#151520] p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{exportJob.stage}</span>
                  <span className="font-mono text-cyan-300">{exportJob.progress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${exportJob.progress}%` }}
                    className={`h-full transition-all duration-300 ${
                      exportJob.status === 'error'
                        ? 'bg-rose-500'
                        : exportJob.status === 'done'
                        ? 'bg-emerald-400'
                        : 'bg-gradient-to-r from-cyan-400 to-violet-500'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-zinc-300 break-words">{exportJob.message}</p>
                {exportJob.status === 'done' && exportJob.downloadUrl && (
                  <a
                    href={exportJob.downloadUrl}
                    download={`cinecaption-${exportJob.resolution}.mp4`}
                    className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2 text-xs font-bold text-black"
                  >
                    <Download className="w-4 h-4" />
                    Download MP4 Video
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleStartExport}
              disabled={
                exportJob?.status === 'queued' ||
                exportJob?.status === 'preparing' ||
                exportJob?.status === 'compositing' ||
                exportJob?.status === 'encoding'
              }
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 disabled:opacity-50 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              {exportJob?.status === 'queued' ||
              exportJob?.status === 'preparing' ||
              exportJob?.status === 'compositing' ||
              exportJob?.status === 'encoding' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Rendering with FFmpeg...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Start {exportResolution.toUpperCase()} MP4 Export
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Live Free Stock Video Preview Modal */}
      {previewStockItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewStockItem(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#101018] overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">{previewStockItem.title}</h3>
                <p className="text-[11px] text-zinc-400 truncate">
                  {previewStockItem.provider.toUpperCase()} · {previewStockItem.author} ·{' '}
                  {previewStockItem.license || 'Free License'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewStockItem(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[55vh] overflow-hidden">
              <video
                src={previewStockItem.previewUrl || previewStockItem.downloadUrl}
                controls
                autoPlay
                loop
                playsInline
                className="w-full max-h-[55vh] object-contain"
              />
            </div>
            <div className="px-4 py-3 flex items-center justify-between gap-3 border-t border-white/[0.08]">
              <span className="text-[11px] font-mono text-zinc-400">
                {previewStockItem.width}×{previewStockItem.height} · {previewStockItem.duration}s
              </span>
              <button
                type="button"
                onClick={() => handleImportStock(previewStockItem)}
                disabled={importingStockId === previewStockItem.id}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 hover:from-cyan-400 hover:to-violet-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {importingStockId === previewStockItem.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Inserting...
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    {selectedClipId ? 'Replace Selected Clip' : 'Insert onto Timeline'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
