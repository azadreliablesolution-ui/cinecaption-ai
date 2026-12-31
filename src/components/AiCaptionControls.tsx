import React, { useState } from 'react';
import {
  Sparkles,
  Languages,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  CaptionPacing,
  CaptionStyleConfig,
  LanguageOption,
  TargetLanguage,
  VideoMetadata,
} from '../types/caption';
import { CINEMATIC_CAPTION_STYLES } from '../data/captionStyles';
import { formatClock, formatFileSize } from '../utils/formatters';

interface AiCaptionControlsProps {
  video: VideoMetadata;
  uploadProgress: number;
  uploadStatus: 'idle' | 'uploading' | 'ready' | 'error';
  uploadError: string | null;
  sourceLanguage: LanguageOption;
  translateTo: 'none' | TargetLanguage;
  pacing: CaptionPacing;
  detectedLanguage: string | null;
  isGenerating: boolean;
  isTranslating: boolean;
  hasCaptions: boolean;
  generationError: string | null;
  activeStyle: CaptionStyleConfig;
  onSelectStyleTemplate: (preset: CaptionStyleConfig) => void;
  onSourceLanguageChange: (lang: LanguageOption) => void;
  onTranslateToChange: (lang: 'none' | TargetLanguage) => void;
  onPacingChange: (pacing: CaptionPacing) => void;
  onGenerateCaptions: () => void;
  onTranslateExisting: (target: TargetLanguage) => void;
  onReplaceVideo: () => void;
  onOpenPrepareModal: () => void;
}

const SOURCE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'auto', label: 'Auto-Detect (All Languages)' },
  { value: 'hinglish', label: 'Hinglish (Hindi + English)' },
  { value: 'hindi', label: 'Hindi (हिंदी)' },
  { value: 'english', label: 'English' },
  { value: 'gujarati', label: 'Gujarati (ગુજરાતી)' },
  { value: 'Marathi', label: 'Marathi (मराठी)' },
  { value: 'Punjabi', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { value: 'Tamil', label: 'Tamil (தமிழ்)' },
  { value: 'Telugu', label: 'Telugu (తెలుగు)' },
  { value: 'Bengali', label: 'Bengali (বাংলা)' },
  { value: 'Urdu', label: 'Urdu (اردو)' },
  { value: 'Spanish', label: 'Spanish (Español)' },
  { value: 'French', label: 'French (Français)' },
  { value: 'Arabic', label: 'Arabic (العربية)' },
  { value: 'German', label: 'German (Deutsch)' },
  { value: 'Japanese', label: 'Japanese (日本語)' },
  { value: 'Korean', label: 'Korean (한국어)' },
  { value: 'Portuguese', label: 'Portuguese (Português)' },
  { value: '__custom__', label: 'Other / Custom Language...' },
];

const TRANSLATE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'none', label: 'Keep Original Spoken Language' },
  { value: 'hindi', label: 'Hindi (हिंदी)' },
  { value: 'hinglish', label: 'Hinglish (Romanized)' },
  { value: 'english', label: 'English' },
  { value: 'gujarati', label: 'Gujarati (ગુજરાતી)' },
  { value: 'Marathi', label: 'Marathi (मराठी)' },
  { value: 'Punjabi', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { value: 'Tamil', label: 'Tamil (தமிழ்)' },
  { value: 'Telugu', label: 'Telugu (తెలుగు)' },
  { value: 'Bengali', label: 'Bengali (বাংলা)' },
  { value: 'Urdu', label: 'Urdu (اردو)' },
  { value: 'Spanish', label: 'Spanish (Español)' },
  { value: 'French', label: 'French (Français)' },
  { value: 'Arabic', label: 'Arabic (العربية)' },
  { value: 'German', label: 'German (Deutsch)' },
  { value: 'Japanese', label: 'Japanese (日本語)' },
  { value: 'Korean', label: 'Korean (한국어)' },
  { value: '__custom__', label: 'Other / Custom Language...' },
];

export const AiCaptionControls: React.FC<AiCaptionControlsProps> = ({
  video,
  uploadProgress,
  uploadStatus,
  uploadError,
  sourceLanguage,
  translateTo,
  pacing,
  detectedLanguage,
  isGenerating,
  isTranslating,
  hasCaptions,
  generationError,
  activeStyle,
  onSelectStyleTemplate,
  onSourceLanguageChange,
  onTranslateToChange,
  onPacingChange,
  onGenerateCaptions,
  onTranslateExisting,
  onReplaceVideo,
  onOpenPrepareModal,
}) => {
  const isPresetSource = SOURCE_OPTIONS.some(
    (o) => o.value !== '__custom__' && o.value === sourceLanguage
  );
  const isPresetTranslate = TRANSLATE_OPTIONS.some(
    (o) => o.value !== '__custom__' && o.value === translateTo
  );

  const [useCustomSource, setUseCustomSource] = useState(!isPresetSource);
  const [useCustomTranslate, setUseCustomTranslate] = useState(!isPresetTranslate);
  const [quickTranslateTarget, setQuickTranslateTarget] = useState('Spanish');

  return (
    <aside className="flex flex-col gap-5 p-4 h-full overflow-y-auto">
      {/* Uploaded Video Details */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Source Media
          </h2>
          <button
            type="button"
            onClick={onReplaceVideo}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Change Video
          </button>
        </div>

        <div className="rounded-xl glass-surface p-3.5 space-y-2.5">
          <p className="text-sm font-medium text-white truncate" title={video.name}>
            {video.name}
          </p>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 font-mono-tabular">
            <span>{video.width > 0 ? `${video.width}×${video.height}` : 'Analyzing...'}</span>
            <span aria-hidden="true">·</span>
            <span>{video.duration > 0 ? formatClock(video.duration) : '--:--'}</span>
            <span aria-hidden="true">·</span>
            <span>{formatFileSize(video.size)}</span>
          </div>

          {uploadStatus === 'uploading' && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Uploading to studio...</span>
                <span className="font-mono-tabular text-violet-300 font-medium">
                  {uploadProgress}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-[width] duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {uploadStatus === 'ready' && (
            <div className="flex items-center gap-1.5 text-xs text-emerald-400 pt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Ready for AI transcription</span>
            </div>
          )}

          {uploadStatus === 'error' && uploadError && (
            <div className="flex items-start gap-2 text-xs text-red-300 pt-1">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>
      </section>

      <div className="h-px bg-white/[0.07]" />

      {/* AI Language & Pacing */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            AI Caption Engine
          </h2>
          {detectedLanguage && (
            <span className="text-xs text-violet-300 font-medium">
              Detected: {detectedLanguage}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="source-lang" className="block text-xs font-medium text-zinc-300">
            Spoken Language (All Supported)
          </label>
          <select
            id="source-lang"
            value={useCustomSource ? '__custom__' : sourceLanguage}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__custom__') {
                setUseCustomSource(true);
                onSourceLanguageChange('');
              } else {
                setUseCustomSource(false);
                onSourceLanguageChange(val);
              }
            }}
            className="w-full rounded-xl bg-[#161620] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
          >
            {SOURCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {useCustomSource && (
            <input
              type="text"
              value={sourceLanguage}
              onChange={(e) => onSourceLanguageChange(e.target.value)}
              placeholder="Type any language (e.g. Bhojpuri, Malayalam, Thai)"
              className="mt-1.5 w-full rounded-xl bg-[#161620] border border-violet-400/50 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
            />
          )}
        </div>

        <div className="space-y-1.5">
          <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
            Caption Rhythm & Pacing
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#161620] border border-white/10">
            {(
              [
                { id: 'reel', label: 'Viral Reel' },
                { id: 'balanced', label: 'Balanced' },
                { id: 'cinematic', label: 'Cinema' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPacingChange(opt.id)}
                className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  pacing === opt.id
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="translate-lang" className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <Languages className="w-3.5 h-3.5 text-zinc-400" />
            Translation Option
          </label>
          <select
            id="translate-lang"
            value={useCustomTranslate ? '__custom__' : translateTo}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__custom__') {
                setUseCustomTranslate(true);
                onTranslateToChange('');
              } else {
                setUseCustomTranslate(false);
                onTranslateToChange(val);
              }
            }}
            className="w-full rounded-xl bg-[#161620] border border-white/10 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
          >
            {TRANSLATE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {useCustomTranslate && (
            <input
              type="text"
              value={translateTo}
              onChange={(e) => onTranslateToChange(e.target.value)}
              placeholder="Translate to any language (e.g. Italian, Kannada)"
              className="mt-1.5 w-full rounded-xl bg-[#161620] border border-violet-400/50 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
            />
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="gen-template" className="block text-xs font-medium text-zinc-300">
            Caption Template
          </label>
          <select
            id="gen-template"
            value={activeStyle.id}
            onChange={(e) => {
              const found = CINEMATIC_CAPTION_STYLES.find((s) => s.id === e.target.value);
              if (found) onSelectStyleTemplate({ ...found });
            }}
            className="w-full rounded-xl bg-[#161620] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
          >
            {CINEMATIC_CAPTION_STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.category})
              </option>
            ))}
          </select>
        </div>

        {/* Open Prepare Media Settings Modal */}
        <button
          type="button"
          onClick={onOpenPrepareModal}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-violet-400" />
          <span>Prepare Media (Script, Emojis, .srt)</span>
        </button>

        {/* Primary Generate CTA */}
        <button
          type="button"
          onClick={onGenerateCaptions}
          disabled={uploadStatus !== 'ready' || isGenerating}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-all cursor-pointer whitespace-nowrap"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Transcribing & Syncing...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>✨ Generate Cinematic Captions</span>
            </>
          )}
        </button>

        {generationError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{generationError}</span>
          </div>
        )}
      </section>

      {/* Instant Translation Tool for Existing Captions */}
      {hasCaptions && (
        <>
          <div className="h-px bg-white/[0.07]" />
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Translate Existing Captions
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Convert your current timeline captions into any language while keeping timing intact.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'hindi', label: 'To Hindi (हिंदी)' },
                  { id: 'hinglish', label: 'To Hinglish' },
                  { id: 'english', label: 'To English' },
                  { id: 'gujarati', label: 'To Gujarati (ગુજ)' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isTranslating || isGenerating}
                  onClick={() => onTranslateExisting(item.id)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-violet-500/15 hover:border-violet-400/40 disabled:opacity-50 px-2.5 py-2 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
                >
                  {isTranslating ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Languages className="w-3 h-3 text-violet-400" />
                  )}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={quickTranslateTarget}
                onChange={(e) => setQuickTranslateTarget(e.target.value)}
                placeholder="Any other language..."
                className="flex-1 min-w-0 rounded-lg bg-[#161620] border border-white/10 px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
              />
              <button
                type="button"
                disabled={isTranslating || isGenerating || !quickTranslateTarget.trim()}
                onClick={() => onTranslateExisting(quickTranslateTarget.trim())}
                className="rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/30 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-violet-200 whitespace-nowrap"
              >
                Translate
              </button>
            </div>
          </section>
        </>
      )}
    </aside>
  );
};
