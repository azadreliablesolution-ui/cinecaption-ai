import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Captions,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileVideo,
  Film,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TutorialChapter } from '../data/tutorialData';

interface TutorialVideoPlayerProps {
  chapter: TutorialChapter;
  onTriggerFeature?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const TutorialVideoPlayer: React.FC<TutorialVideoPlayerProps> = ({
  chapter,
  onTriggerFeature,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localPreviewName, setLocalPreviewName] = useState<string | null>(null);
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const activeVideoSrc = localPreviewUrl || (!videoLoadFailed ? chapter.videoUrl : undefined);
  const hasRealVideo = Boolean(activeVideoSrc);

  // Reset player state when switching chapters
  useEffect(() => {
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setLocalPreviewName(null);
    setVideoLoadFailed(false);
    setIsPlaying(false);
    setIsEnded(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setPlaybackRate(1);
    setShowScript(false);
    setCopiedScript(false);
  }, [chapter.id]);

  // Revoke object URL on unmount
  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  // Track fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Apply subtitle visibility when track exists
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks || v.textTracks.length === 0) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = captionsOn ? 'showing' : 'hidden';
    }
  }, [captionsOn, activeVideoSrc]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.ended) {
      v.currentTime = 0;
      setIsEnded(false);
      void v.play();
      return;
    }
    if (v.paused) {
      void v.play();
    } else {
      v.pause();
    }
  };

  const handleReplay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    setCurrentTime(0);
    setIsEnded(false);
    void v.play();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    const v = videoRef.current;
    if (!v || !Number.isFinite(val)) return;
    v.currentTime = val;
    setCurrentTime(val);
    if (val < duration - 0.1) setIsEnded(false);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    const muted = val === 0;
    setIsMuted(muted);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = muted;
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
      if (!nextMuted && volume === 0) {
        setVolume(0.8);
        videoRef.current.volume = 0.8;
      }
    }
  };

  const cycleSpeed = () => {
    const nextIdx = (SPEED_OPTIONS.indexOf(playbackRate) + 1) % SPEED_OPTIONS.length;
    const nextRate = SPEED_OPTIONS[nextIdx];
    setPlaybackRate(nextRate);
    if (videoRef.current) videoRef.current.playbackRate = nextRate;
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const handleLocalFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    const url = URL.createObjectURL(file);
    setLocalPreviewUrl(url);
    setLocalPreviewName(file.name);
    setVideoLoadFailed(false);
    setIsEnded(false);
    setCurrentTime(0);
    setDuration(0);
  };

  const handleCopyScript = async () => {
    if (!chapter.recordingScript) return;
    const text = [
      `CineCaption AI — Chapter ${chapter.number}: ${chapter.title} (${chapter.targetDuration || '2–5 min'})`,
      `Target File: public/tutorials/${chapter.expectedFilename || `0${chapter.number}-${chapter.id}.mp4`}`,
      `Format: 1920x1080 Full HD (16:9), Hindi/Hinglish voice narration + subtitles`,
      '',
      chapter.recordingScript
        .map((line) => `[${line.time}] ${line.visual}\nVoice (Hinglish): "${line.narration}"`)
        .join('\n\n'),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const playedPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={handleLocalFile}
      />

      {hasRealVideo ? (
        <div
          ref={containerRef}
          className="rounded-2xl overflow-hidden border border-white/[0.12] bg-[#06060A] shadow-xl flex flex-col"
        >
          {/* 16:9 Responsive Video Stage */}
          <div className="relative w-full aspect-video bg-black group">
            <video
              ref={videoRef}
              src={activeVideoSrc}
              playsInline
              preload="metadata"
              onClick={togglePlay}
              onPlay={() => {
                setIsPlaying(true);
                setIsEnded(false);
              }}
              onPause={() => setIsPlaying(false)}
              onEnded={() => {
                setIsPlaying(false);
                setIsEnded(true);
              }}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                setDuration(e.currentTarget.duration || 0);
                e.currentTarget.playbackRate = playbackRate;
                e.currentTarget.volume = isMuted ? 0 : volume;
              }}
              onProgress={(e) => {
                const v = e.currentTarget;
                if (v.buffered.length > 0) {
                  setBufferedEnd(v.buffered.end(v.buffered.length - 1));
                }
              }}
              onError={() => {
                if (!localPreviewUrl) setVideoLoadFailed(true);
              }}
              className="w-full h-full object-contain cursor-pointer"
            >
              {chapter.subtitleUrl && !localPreviewUrl && (
                <track
                  kind="subtitles"
                  src={chapter.subtitleUrl}
                  srcLang="hi"
                  label="Hindi / Hinglish"
                  default
                />
              )}
            </video>

            {/* Centered Play / Replay Overlay */}
            {(!isPlaying || isEnded) && (
              <button
                type="button"
                onClick={isEnded ? handleReplay : togglePlay}
                aria-label={isEnded ? 'Replay tutorial video' : 'Play tutorial video'}
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/35 hover:bg-black/45 transition-colors cursor-pointer"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-2xl shadow-black/70 ring-4 ring-white/15 transition-transform hover:scale-105">
                  {isEnded ? (
                    <RotateCcw className="w-7 h-7" />
                  ) : (
                    <Play className="w-7 h-7 ml-1" />
                  )}
                </span>
                <span className="rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">
                  {isEnded ? 'Replay Tutorial' : 'Play Tutorial'}
                </span>
              </button>
            )}

            {localPreviewName && (
              <div className="absolute top-3 left-3 flex items-center gap-2 rounded-lg bg-black/75 border border-violet-400/35 px-2.5 py-1 text-[10px] font-medium text-violet-200 backdrop-blur-sm">
                <FileVideo className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[200px]">Local preview: {localPreviewName}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
                    setLocalPreviewUrl(null);
                    setLocalPreviewName(null);
                  }}
                  className="text-zinc-300 hover:text-white underline cursor-pointer ml-1"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Custom Video Control Bar */}
          <div className="bg-[#0E0E16] border-t border-white/[0.08] px-3 sm:px-4 py-2.5 space-y-2">
            {/* Progress Bar */}
            <div className="relative h-4 flex items-center">
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden relative">
                <div
                  className="absolute inset-y-0 left-0 bg-white/20"
                  style={{ width: `${bufferedPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-violet-500 to-cyan-400"
                  style={{ width: `${playedPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                aria-label="Tutorial video progress"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>

            {/* Buttons Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600/25 hover:bg-violet-600/40 text-white border border-violet-400/30 transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={handleReplay}
                  title="Replay from start"
                  aria-label="Replay tutorial"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <span className="text-[11px] font-mono-tabular text-zinc-300 whitespace-nowrap px-1">
                  <span className="text-white">{formatTime(currentTime)}</span>
                  <span className="text-zinc-500 mx-1">/</span>
                  <span>{formatTime(duration)}</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Volume */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    aria-label="Volume"
                    className="hidden sm:block w-16 accent-violet-400 cursor-pointer"
                  />
                </div>

                {/* Playback Speed */}
                <button
                  type="button"
                  onClick={cycleSpeed}
                  title="Change playback speed"
                  aria-label="Playback speed"
                  className="h-8 px-2 rounded-lg text-xs font-semibold font-mono-tabular text-zinc-200 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer"
                >
                  {playbackRate}x
                </button>

                {/* Subtitles toggle */}
                {chapter.subtitleUrl && !localPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setCaptionsOn((v) => !v)}
                    title="Toggle subtitles"
                    aria-label="Toggle subtitles"
                    className={`flex h-8 px-2 items-center gap-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      captionsOn
                        ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                        : 'bg-white/[0.04] border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Captions className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">CC</span>
                  </button>
                )}

                {/* Fullscreen */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Honest Recording Not Yet Uploaded Card (NO fake video or stock footage) */
        <div className="rounded-2xl border border-dashed border-violet-400/30 bg-[radial-gradient(circle_at_20%_15%,rgba(124,58,237,0.12),transparent_55%),#0F0F17] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 border border-violet-400/30 text-violet-300 shrink-0">
              <Film className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-bold text-white">
                  Screen Recording Not Uploaded Yet
                </h4>
                <span className="rounded-md bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[10px] font-mono-tabular text-zinc-300">
                  1920×1080 · 16:9
                </span>
                {chapter.targetDuration && (
                  <span className="rounded-md bg-violet-500/15 border border-violet-400/25 px-2 py-0.5 text-[10px] font-medium text-violet-200">
                    Target {chapter.targetDuration}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">
                This player is ready for your real CineCaption AI screen recording with
                Hindi/Hinglish voiceover and subtitles. No fake or stock video is shown. Once you
                record this chapter, save it as{' '}
                <code className="rounded bg-black/45 px-1.5 py-0.5 text-[11px] font-mono-tabular text-cyan-200">
                  public/tutorials/{chapter.expectedFilename || `0${chapter.number}-${chapter.id}.mp4`}
                </code>{' '}
                (with optional{' '}
                <code className="rounded bg-black/45 px-1.5 py-0.5 text-[11px] font-mono-tabular text-cyan-200">
                  {chapter.expectedSubtitleFilename || `0${chapter.number}-${chapter.id}.vtt`}
                </code>
                ) — or load your local recording below to preview it right now.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-cyan-300" />
              Load Local Video to Preview
            </button>

            {chapter.recordingScript && chapter.recordingScript.length > 0 && (
              <button
                type="button"
                onClick={() => setShowScript((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 px-3 py-2 text-xs font-semibold text-violet-100 transition-colors cursor-pointer"
              >
                {showScript ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                {showScript ? 'Hide Recording Script' : 'View Hindi/Hinglish Recording Script'}
              </button>
            )}
          </div>

          {showScript && chapter.recordingScript && (
            <div className="rounded-xl border border-white/10 bg-[#09090D] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                  Shot List & Hindi/Hinglish Narration Script
                </span>
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 cursor-pointer"
                >
                  {copiedScript ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy Script
                    </>
                  )}
                </button>
              </div>
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {chapter.recordingScript.map((cue) => (
                  <div
                    key={cue.time}
                    className="rounded-lg border border-white/[0.07] bg-white/[0.025] p-2.5 space-y-1"
                  >
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-mono-tabular font-bold text-cyan-300">{cue.time}</span>
                      <span className="text-zinc-300 font-medium">{cue.visual}</span>
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed italic">
                      “{cue.narration}”
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Chapter Title, Description & Open Feature Action Strip */}
      <div className="rounded-xl border border-white/[0.08] bg-[#101018] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-bold text-white truncate">
            Chapter {chapter.number}: {chapter.title}
          </div>
          <p className="text-[11px] text-zinc-400 leading-snug mt-0.5">{chapter.subtitle}</p>
        </div>
        {chapter.tryIt && onTriggerFeature && (
          <button
            type="button"
            onClick={onTriggerFeature}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 py-2 text-xs font-semibold text-white shrink-0 cursor-pointer whitespace-nowrap"
          >
            <span>{chapter.tryIt.label}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
