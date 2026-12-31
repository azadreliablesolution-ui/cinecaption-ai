import React, { useRef, useState } from 'react';
import { X, Download, Film, FileText, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { CaptionSegment, CaptionStyleConfig, VideoMetadata } from '../types/caption';
import { buildSrt, buildVtt, downloadTextFile } from '../utils/formatters';
import { renderCaptionedVideoWebM } from '../utils/videoExporter';

interface ExportModalProps {
  isOpen: boolean;
  video: VideoMetadata | null;
  captions: CaptionSegment[];
  styleConfig: CaptionStyleConfig;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  video,
  captions,
  styleConfig,
  onClose,
}) => {
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderDone, setRenderDone] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!isOpen) return null;

  const baseName = video ? video.name.replace(/\.[^.]+$/, '') : 'cinecaption';

  const handleRenderVideo = async () => {
    if (!video) return;
    setIsRendering(true);
    setRenderProgress(0);
    setRenderDone(false);
    setRenderError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await renderCaptionedVideoWebM({
        videoUrl: video.objectUrl,
        width: video.width,
        height: video.height,
        captions,
        style: styleConfig,
        filename: video.name,
        onProgress: setRenderProgress,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setRenderDone(true);
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted) {
        setRenderError(err instanceof Error ? err.message : 'Video export failed.');
      }
    } finally {
      setIsRendering(false);
      abortRef.current = null;
    }
  };

  const handleCancelRender = () => {
    abortRef.current?.abort();
    setIsRendering(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => {
        if (!isRendering) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl glass-panel border border-white/15 p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Export Captions & Video</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Download burned-in styled video or clean subtitle files
            </p>
          </div>
          <button
            type="button"
            disabled={isRendering}
            onClick={onClose}
            aria-label="Close export modal"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Burned-in Video Render */}
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
                <Film className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Export Video with Burned-In Captions (.webm)
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                  Renders your active "{styleConfig.name}" style
                  {styleConfig.sfxPreset !== 'none' ? ' + synced text sound effects' : ''} directly
                  onto the video.
                </p>
              </div>
            </div>
          </div>

          {isRendering ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-violet-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Rendering frames...
                </span>
                <span className="font-mono-tabular text-white">{renderProgress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-[width] duration-150"
                  style={{ width: `${renderProgress}%` }}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCancelRender}
                  className="text-xs text-zinc-400 hover:text-white"
                >
                  Cancel Render
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!video || captions.length === 0}
              onClick={handleRenderVideo}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-45 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white transition-all"
            >
              <Download className="w-4 h-4" />
              Render & Download Video
            </button>
          )}

          {renderDone && (
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>Video rendered and downloaded!</span>
            </div>
          )}

          {renderError && (
            <div className="flex items-center gap-2 text-xs text-red-300">
              <AlertCircle className="w-4 h-4 text-red-400" />
              <span>{renderError}</span>
            </div>
          )}
        </div>

        {/* Subtitle Text Formats */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Subtitle Track Files
          </h3>
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={captions.length === 0}
              onClick={() => downloadTextFile(buildSrt(captions), `${baseName}.srt`, 'text/plain')}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-40 p-3 text-center transition-colors"
            >
              <FileText className="w-4 h-4 text-violet-300" />
              <span className="text-xs font-semibold text-white">.SRT</span>
              <span className="text-[11px] text-zinc-400">Premiere / Reels</span>
            </button>

            <button
              type="button"
              disabled={captions.length === 0}
              onClick={() => downloadTextFile(buildVtt(captions), `${baseName}.vtt`, 'text/vtt')}
              className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-40 p-3 text-center transition-colors"
            >
              <FileText className="w-4 h-4 text-blue-300" />
              <span className="text-xs font-semibold text-white">.VTT</span>
              <span className="text-[11px] text-zinc-400">Web Video</span>
            </button>

            <button
              type="button"
              disabled={captions.length === 0}
              onClick={() =>
                downloadTextFile(
                  JSON.stringify({ style: styleConfig, captions }, null, 2),
                  `${baseName}_project.json`,
                  'application/json'
                )
              }
              className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] disabled:opacity-40 p-3 text-center transition-colors"
            >
              <FileText className="w-4 h-4 text-indigo-300" />
              <span className="text-xs font-semibold text-white">.JSON</span>
              <span className="text-[11px] text-zinc-400">Word Timings</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
