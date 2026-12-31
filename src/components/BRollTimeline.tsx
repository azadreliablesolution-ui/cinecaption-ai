import React, { useMemo, useRef, useState } from 'react';
import {
  Film,
  Sparkles,
  Captions,
  Volume2,
  VolumeX,
  Music,
  Plus,
  Trash2,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Loader2,
  Upload,
} from 'lucide-react';
import type { CaptionSegment } from '../types/caption';
import type { BrollClip, BrollMusicTrack } from '../types/broll';

interface BRollTimelineProps {
  duration: number;
  currentTime: number;
  clips: BrollClip[];
  captions: CaptionSegment[];
  musicTrack: BrollMusicTrack | null;
  videoThumbnails: string[];
  waveformPeaks: number[];
  selectedClipId: string | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSeek: (time: number) => void;
  onSelectClip: (id: string | null) => void;
  onUpdateClipTiming: (id: string, startTime: number, endTime: number, commit?: boolean) => void;
  onAddManualClip: () => void;
  onDeleteClip: (id: string) => void;
  onToggleClipMute: (id: string) => void;
  onUploadMusicClick: () => void;
  onRemoveMusic: () => void;
}

function formatShortTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const BRollTimeline: React.FC<BRollTimelineProps> = ({
  duration,
  currentTime,
  clips,
  captions,
  musicTrack,
  videoThumbnails,
  waveformPeaks,
  selectedClipId,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSeek,
  onSelectClip,
  onUpdateClipTiming,
  onAddManualClip,
  onDeleteClip,
  onToggleClipMute,
  onUploadMusicClick,
  onRemoveMusic,
}) => {
  const trackContainerRef = useRef<HTMLDivElement | null>(null);
  const [pxPerSecond, setPxPerSecond] = useState(56);
  const [dragState, setDragState] = useState<{
    id: string;
    mode: 'move' | 'trim-start' | 'trim-end';
    originX: number;
    origStart: number;
    origEnd: number;
  } | null>(null);

  const safeDuration = Math.max(duration || 12, 6);
  const timelineWidth = Math.max(720, Math.round(safeDuration * pxPerSecond));

  const rulerMarks = useMemo(() => {
    const step = pxPerSecond >= 85 ? 1 : pxPerSecond >= 42 ? 2 : 5;
    const marks: number[] = [];
    for (let t = 0; t <= safeDuration; t += step) {
      marks.push(t);
    }
    return marks;
  }, [safeDuration, pxPerSecond]);

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const calcTime = (clientX: number) => {
      const x = Math.max(0, Math.min(timelineWidth, clientX - rect.left));
      return (x / timelineWidth) * safeDuration;
    };
    onSeek(calcTime(e.clientX));

    const onMove = (ev: PointerEvent) => {
      onSeek(calcTime(ev.clientX));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startClipDrag = (
    e: React.PointerEvent,
    clip: BrollClip,
    mode: 'move' | 'trim-start' | 'trim-end'
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectClip(clip.id);
    const originX = e.clientX;
    const origStart = clip.startTime;
    const origEnd = clip.endTime;
    setDragState({ id: clip.id, mode, originX, origStart, origEnd });

    let latestStart = origStart;
    let latestEnd = origEnd;

    const onMove = (ev: PointerEvent) => {
      const deltaPx = ev.clientX - originX;
      const deltaSec = deltaPx / pxPerSecond;
      if (mode === 'move') {
        const len = origEnd - origStart;
        latestStart = Math.max(0, Math.min(safeDuration - len, origStart + deltaSec));
        latestEnd = latestStart + len;
      } else if (mode === 'trim-start') {
        latestStart = Math.max(0, Math.min(origEnd - 0.5, origStart + deltaSec));
        latestEnd = origEnd;
      } else {
        latestStart = origStart;
        latestEnd = Math.min(safeDuration, Math.max(origStart + 0.5, origEnd + deltaSec));
      }
      onUpdateClipTiming(
        clip.id,
        Number(latestStart.toFixed(2)),
        Number(latestEnd.toFixed(2)),
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragState(null);
      onUpdateClipTiming(
        clip.id,
        Number(latestStart.toFixed(2)),
        Number(latestEnd.toFixed(2)),
        true
      );
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const playheadLeft = Math.min(timelineWidth, Math.max(0, (currentTime / safeDuration) * timelineWidth));

  return (
    <section className="shrink-0 border-t border-white/[0.08] bg-[#0B0B11] select-none flex flex-col">
      {/* Timeline Toolbar */}
      <div className="min-h-11 py-1.5 px-3 md:px-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 bg-[#0E0E16]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
            Multi-Track Timeline
          </span>
          <span className="text-[11px] font-mono text-zinc-500">
            {formatShortTime(currentTime)} / {formatShortTime(safeDuration)}
          </span>
          <div className="h-4 w-px bg-white/10 mx-1" />
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-lg text-zinc-300 hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-lg text-zinc-300 hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onAddManualClip}
            className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add B-Roll
          </button>
          {selectedClipId && (
            <button
              type="button"
              onClick={() => onDeleteClip(selectedClipId)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 px-2.5 py-1 text-[11px] font-semibold text-rose-200 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Clip
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPxPerSecond((p) => Math.max(20, p - 12))}
            title="Zoom out timeline"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono text-zinc-500 w-10 text-center">
            {Math.round((pxPerSecond / 56) * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setPxPerSecond((p) => Math.min(160, p + 12))}
            title="Zoom in timeline"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tracks Grid */}
      <div className="flex min-h-[214px] max-h-[260px] overflow-hidden">
        {/* Track Labels Rail */}
        <div className="w-32 md:w-40 shrink-0 border-r border-white/[0.08] bg-[#0D0D14] flex flex-col">
          <div className="h-6 border-b border-white/[0.07] px-3 flex items-center text-[10px] font-mono text-zinc-500">
            TIMECODE
          </div>
          <div className="h-12 border-b border-white/[0.06] px-3 flex items-center gap-2 text-[11px] font-semibold text-cyan-200">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">B-Roll ({clips.length})</span>
          </div>
          <div className="h-11 border-b border-white/[0.06] px-3 flex items-center gap-2 text-[11px] font-semibold text-violet-200">
            <Captions className="w-3.5 h-3.5 text-violet-400 shrink-0" />
            <span className="truncate">Captions</span>
          </div>
          <div className="h-11 border-b border-white/[0.06] px-3 flex items-center gap-2 text-[11px] font-semibold text-zinc-200">
            <Film className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="truncate">Video 1</span>
          </div>
          <div className="h-8 border-b border-white/[0.06] px-3 flex items-center gap-2 text-[10px] font-medium text-emerald-300/90">
            <Volume2 className="w-3 h-3 shrink-0" />
            <span className="truncate">Orig. Audio</span>
          </div>
          <div className="h-9 px-2.5 flex items-center justify-between gap-1 text-[10px] font-medium text-amber-200/90">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Music className="w-3 h-3 shrink-0 text-amber-400" />
              <span className="truncate">{musicTrack ? 'Music' : 'BG Music'}</span>
            </span>
            {musicTrack ? (
              <button
                type="button"
                onClick={onRemoveMusic}
                title="Remove background music"
                className="text-zinc-500 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onUploadMusicClick}
                title="Upload background music"
                className="text-amber-300 hover:text-amber-100 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Track Area */}
        <div
          ref={trackContainerRef}
          onWheel={(e) => {
            const container = trackContainerRef.current;
            if (!container) return;

            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const zoomFactor = e.deltaY < 0 ? 1.12 : 0.88;
              const nextPx = Math.max(20, Math.min(180, pxPerSecond * zoomFactor));
              setPxPerSecond(nextPx);
            } else if (e.shiftKey) {
              e.preventDefault();
              container.scrollLeft += e.deltaY;
            } else {
              e.preventDefault();
              const delta = e.deltaX !== 0 ? e.deltaX : e.deltaY;
              container.scrollLeft += delta;
            }
          }}
          className="flex-1 overflow-x-auto overflow-y-hidden relative bg-[#09090F]"
        >
          <div style={{ width: timelineWidth }} className="relative flex flex-col">
            {/* Playhead */}
            <div
              style={{ left: playheadLeft }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-violet-400 z-30"
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] rounded-b-sm bg-violet-400 shadow-sm shadow-violet-500/80" />
            </div>

            {/* Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              className="h-6 border-b border-white/[0.08] bg-[#101019] relative cursor-ew-resize"
            >
              {rulerMarks.map((t) => (
                <div
                  key={t}
                  style={{ left: (t / safeDuration) * timelineWidth }}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center"
                >
                  <span className="text-[9px] font-mono text-zinc-400">{formatShortTime(t)}</span>
                </div>
              ))}
            </div>

            {/* B-ROLL TRACK */}
            <div
              className="h-12 border-b border-white/[0.06] relative bg-cyan-950/10"
              onClick={(e) => {
                if (e.button !== 0) return;
                onSelectClip(null);
              }}
            >
              {clips.length === 0 && (
                <div className="absolute inset-0 flex items-center px-4 text-[11px] text-zinc-500">
                  Run AI Video Analysis or click Add B-Roll to place clips on this track.
                </div>
              )}
              {clips.map((clip) => {
                const left = (clip.startTime / safeDuration) * timelineWidth;
                const width = Math.max(26, ((clip.endTime - clip.startTime) / safeDuration) * timelineWidth);
                const isSelected = clip.id === selectedClipId;
                const isDragging = dragState?.id === clip.id;
                const isReady = clip.status === 'ready' && Boolean(clip.mediaUrl);
                const isImg =
                  clip.sourceType === 'ai-motion' || clip.sourceType === 'uploaded-image';

                return (
                  <div
                    key={clip.id}
                    style={{ left, width }}
                    onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectClip(clip.id);
                    }}
                    className={`group absolute top-1 bottom-1 rounded-lg overflow-hidden border transition-shadow cursor-grab active:cursor-grabbing flex items-center ${
                      isSelected
                        ? 'border-cyan-300 ring-2 ring-cyan-400/50 z-20 shadow-lg shadow-cyan-950/60'
                        : isReady
                        ? 'border-cyan-500/50 hover:border-cyan-300/80 z-10'
                        : clip.status === 'error'
                        ? 'border-rose-500/70 z-10'
                        : 'border-amber-400/50 z-10'
                    } ${isDragging ? 'opacity-90' : ''}`}
                  >
                    {/* Thumbnail background */}
                    {isReady && isImg && clip.mediaUrl && (
                      <img
                        src={clip.mediaUrl}
                        alt={clip.topic}
                        className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                      />
                    )}
                    <div
                      className={`absolute inset-0 pointer-events-none ${
                        isReady
                          ? 'bg-gradient-to-r from-cyan-950/85 via-cyan-900/60 to-blue-950/85'
                          : clip.status === 'error'
                          ? 'bg-rose-950/80'
                          : clip.status === 'generating'
                          ? 'bg-violet-950/85'
                          : 'bg-amber-950/65'
                      }`}
                    />

                    {/* Left trim handle */}
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-start')}
                      title="Drag to trim start"
                      className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize bg-cyan-300/0 group-hover:bg-cyan-300/50 transition-colors z-30"
                    />
                    {/* Right trim handle */}
                    <div
                      onPointerDown={(e) => startClipDrag(e, clip, 'trim-end')}
                      title="Drag to trim end"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-cyan-300/0 group-hover:bg-cyan-300/50 transition-colors z-30"
                    />

                    <div className="relative z-10 px-2.5 flex items-center justify-between gap-1.5 w-full min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {clip.status === 'generating' && (
                          <Loader2 className="w-3 h-3 text-violet-300 animate-spin shrink-0" />
                        )}
                        <span className="text-[10px] font-semibold text-white truncate">
                          {clip.topic}
                        </span>
                      </div>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleClipMute(clip.id);
                        }}
                        title={clip.muted ? 'Unmute B-roll audio' : 'Mute B-roll audio'}
                        className="shrink-0 p-0.5 rounded bg-black/40 text-zinc-200 hover:text-white cursor-pointer"
                      >
                        {clip.muted ? (
                          <VolumeX className="w-2.5 h-2.5 text-zinc-400" />
                        ) : (
                          <Volume2 className="w-2.5 h-2.5 text-emerald-300" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* CAPTIONS TRACK */}
            <div className="h-11 border-b border-white/[0.06] relative bg-violet-950/10">
              {captions.map((cap) => {
                const left = (cap.startTime / safeDuration) * timelineWidth;
                const width = Math.max(18, ((cap.endTime - cap.startTime) / safeDuration) * timelineWidth);
                return (
                  <div
                    key={cap.id}
                    style={{ left, width }}
                    onClick={() => onSeek(cap.startTime + 0.05)}
                    title={cap.text}
                    className="absolute top-1.5 bottom-1.5 rounded-md bg-violet-600/35 border border-violet-400/40 px-2 flex items-center cursor-pointer hover:bg-violet-500/45 overflow-hidden"
                  >
                    <span className="text-[10px] font-medium text-violet-100 truncate">
                      {cap.text}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* ORIGINAL VIDEO FILMSTRIP TRACK */}
            <div
              className="h-11 border-b border-white/[0.06] relative flex overflow-hidden opacity-85 cursor-pointer"
              onPointerDown={handleRulerPointerDown}
            >
              {videoThumbnails.length > 0 ? (
                videoThumbnails.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt=""
                    className="h-full flex-1 object-cover border-r border-black/30 pointer-events-none"
                  />
                ))
              ) : (
                <div className="w-full h-full bg-gradient-to-r from-zinc-900 via-zinc-800/70 to-zinc-900 flex items-center px-4 text-[10px] text-zinc-500">
                  Original Video Track
                </div>
              )}
            </div>

            {/* ORIGINAL AUDIO WAVEFORM */}
            <div className="h-8 border-b border-white/[0.06] relative flex items-center gap-px px-1 bg-emerald-950/10">
              {waveformPeaks.length > 0 ? (
                waveformPeaks.map((peak, i) => (
                  <div
                    key={i}
                    style={{ height: `${Math.max(12, Math.min(92, peak * 100))}%` }}
                    className="flex-1 rounded-full bg-emerald-400/45"
                  />
                ))
              ) : (
                <div className="w-full h-px bg-emerald-500/30" />
              )}
            </div>

            {/* BACKGROUND MUSIC TRACK */}
            <div className="h-9 relative flex items-center px-2 bg-amber-950/10">
              {musicTrack ? (
                <div className="w-full h-6 rounded-md bg-amber-500/20 border border-amber-400/40 px-2.5 flex items-center justify-between text-[10px] text-amber-100">
                  <span className="truncate font-medium">
                    {musicTrack.name} · {Math.round(musicTrack.volume * 100)}% vol
                  </span>
                  <span className="text-amber-300/80 font-mono">
                    {musicTrack.loop ? 'LOOP' : '1×'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onUploadMusicClick}
                  className="text-[10px] text-zinc-500 hover:text-amber-200 transition-colors cursor-pointer"
                >
                  + Click to add background music track (MP3, WAV, M4A)
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
