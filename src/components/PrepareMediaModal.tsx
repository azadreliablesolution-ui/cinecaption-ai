import React, { useRef, useState } from 'react';
import {
  X,
  Play,
  Pause,
  Languages,
  Volume2,
  Smile,
  Captions,
  Upload,
  Sparkles,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import type {
  CaptionSegment,
  CaptionStyleConfig,
  LanguageOption,
  TargetLanguage,
  VideoMetadata,
  WritingScript,
} from '../types/caption';
import { CINEMATIC_CAPTION_STYLES } from '../data/captionStyles';
import { hexToRgba } from '../utils/formatters';
import { parseSubtitleFile } from '../utils/srtParser';

interface PrepareMediaModalProps {
  isOpen: boolean;
  video: VideoMetadata;
  uploadProgress: number;
  uploadStatus: 'idle' | 'uploading' | 'ready' | 'error';
  sourceLanguage: LanguageOption;
  writingScript: WritingScript;
  translateTo: 'none' | TargetLanguage;
  audioEnhancement: boolean;
  includeEmojis: boolean;
  secondaryCaptionsEnabled: boolean;
  secondaryLanguage: TargetLanguage;
  isGenerating: boolean;
  generationError: string | null;
  activeStyle: CaptionStyleConfig;
  onSelectStyleTemplate: (preset: CaptionStyleConfig) => void;
  onClose: () => void;
  onSourceLanguageChange: (lang: LanguageOption) => void;
  onWritingScriptChange: (script: WritingScript) => void;
  onTranslateToChange: (lang: 'none' | TargetLanguage) => void;
  onAudioEnhancementChange: (enabled: boolean) => void;
  onIncludeEmojisChange: (enabled: boolean) => void;
  onApplyEmojisNow?: () => void;
  hasExistingCaptions?: boolean;
  onSecondaryCaptionsChange: (enabled: boolean) => void;
  onSecondaryLanguageChange: (lang: TargetLanguage) => void;
  onImportSrtCaptions: (captions: CaptionSegment[]) => void;
  onGenerateCaptions: () => void;
}

const LANGUAGE_CHOICES = [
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
  { value: '__custom__', label: 'Other / Custom Language...' },
];

const SCRIPT_CHOICES: Array<{ value: WritingScript; label: string }> = [
  { value: 'auto', label: 'Auto / Natural Script' },
  { value: 'devanagari', label: 'Devanagari (देवनागरी)' },
  { value: 'latin', label: 'Latin / Romanized (Hinglish)' },
  { value: 'gujarati', label: 'Gujarati (ગુજરાતી)' },
  { value: 'native', label: 'Native Language Script' },
];

const TARGET_LANGUAGES = [
  { value: 'english', label: 'English' },
  { value: 'hindi', label: 'Hindi (हिंदी)' },
  { value: 'hinglish', label: 'Hinglish (Romanized)' },
  { value: 'gujarati', label: 'Gujarati (ગુજરાતી)' },
  { value: 'Marathi', label: 'Marathi (मराठी)' },
  { value: 'Punjabi', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { value: 'Spanish', label: 'Spanish (Español)' },
  { value: 'French', label: 'French (Français)' },
  { value: 'Arabic', label: 'Arabic (العربية)' },
];

export const PrepareMediaModal: React.FC<PrepareMediaModalProps> = ({
  isOpen,
  video,
  uploadProgress,
  uploadStatus,
  sourceLanguage,
  writingScript,
  translateTo,
  audioEnhancement,
  includeEmojis,
  secondaryCaptionsEnabled,
  secondaryLanguage,
  isGenerating,
  generationError,
  activeStyle,
  onSelectStyleTemplate,
  onClose,
  onSourceLanguageChange,
  onWritingScriptChange,
  onTranslateToChange,
  onAudioEnhancementChange,
  onIncludeEmojisChange,
  onApplyEmojisNow,
  hasExistingCaptions = false,
  onSecondaryCaptionsChange,
  onSecondaryLanguageChange,
  onImportSrtCaptions,
  onGenerateCaptions,
}) => {
  const miniVideoRef = useRef<HTMLVideoElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const [miniPlaying, setMiniPlaying] = useState(false);
  const [srtError, setSrtError] = useState<string | null>(null);

  const isPresetSource = LANGUAGE_CHOICES.some(
    (o) => o.value !== '__custom__' && o.value === sourceLanguage
  );
  const [useCustomSource, setUseCustomSource] = useState(!isPresetSource);

  if (!isOpen) return null;

  const toggleMiniPlay = () => {
    const el = miniVideoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setMiniPlaying(true);
    } else {
      el.pause();
      setMiniPlaying(false);
    }
  };

  const handleSrtUpload = async (file: File | undefined) => {
    if (!file) return;
    setSrtError(null);
    try {
      const text = await file.text();
      const parsed = parseSubtitleFile(text);
      if (parsed.length === 0) {
        setSrtError('No valid subtitle cues found in this .srt / .vtt file.');
        return;
      }
      onImportSrtCaptions(parsed);
      onClose();
    } catch {
      setSrtError('Could not read the subtitle file.');
    }
  };

  const translationEnabled = translateTo !== 'none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 md:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[#141419] border border-white/12 shadow-2xl p-5 md:p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Prepare Your Media</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Select a language and options to transcribe your media.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mini Video Thumbnail Preview */}
        <div className="flex flex-col items-center gap-2">
          <div
            onClick={toggleMiniPlay}
            className="relative w-64 aspect-video rounded-xl overflow-hidden bg-black border border-white/10 cursor-pointer group"
          >
            <video
              ref={miniVideoRef}
              src={video.objectUrl}
              playsInline
              onEnded={() => setMiniPlaying(false)}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/25 flex items-center justify-center transition-opacity group-hover:bg-black/40">
              <div className="h-10 w-10 rounded-xl bg-black/70 border border-white/15 flex items-center justify-center text-white">
                {miniPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5" />
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {uploadStatus === 'uploading' ? (
              <span className="inline-flex items-center gap-1.5 text-violet-300 font-mono-tabular">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Uploading media ({uploadProgress}%)...
              </span>
            ) : uploadStatus === 'ready' ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Ready for processing
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-red-300">
                <AlertCircle className="w-3.5 h-3.5" />
                Upload failed — check file and retry
              </span>
            )}
          </div>
        </div>

        {/* Language Settings */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-400/20 flex items-center justify-center text-emerald-400 shrink-0">
              <Languages className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Language Settings</h3>
              <p className="text-xs text-zinc-400">
                Configure the source language and writing system
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="prep-lang" className="block text-xs text-zinc-300">
                What language is spoken?
              </label>
              <select
                id="prep-lang"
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
                className="w-full rounded-xl bg-[#1B1B23] border border-emerald-500/40 px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
              >
                {LANGUAGE_CHOICES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prep-script" className="block text-xs text-zinc-300">
                Writing system used?
              </label>
              <select
                id="prep-script"
                value={writingScript}
                onChange={(e) => onWritingScriptChange(e.target.value as WritingScript)}
                className="w-full rounded-xl bg-[#1B1B23] border border-white/12 px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
              >
                {SCRIPT_CHOICES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {useCustomSource && (
            <input
              type="text"
              value={sourceLanguage}
              onChange={(e) => onSourceLanguageChange(e.target.value)}
              placeholder="Enter any language (e.g. Bhojpuri, Malayalam, Indonesian)"
              className="w-full rounded-xl bg-[#1B1B23] border border-violet-400/50 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
            />
          )}
        </div>

        {/* Upload .srt / .vtt directly */}
        <div className="flex items-center justify-between gap-3 py-2 border-y border-white/[0.08]">
          <p className="text-xs text-zinc-400">
            Already have subtitles? Import your own caption file instead.
          </p>
          <input
            ref={srtInputRef}
            type="file"
            accept=".srt,.vtt"
            className="hidden"
            onChange={(e) => {
              handleSrtUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => srtInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload .srt
          </button>
        </div>

        {srtError && (
          <p className="text-xs text-red-300">{srtError}</p>
        )}

        {/* Feature Toggles */}
        <div className="space-y-2.5">
          {/* Translation */}
          <div className="rounded-xl bg-[#1B1B23] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">Translation</div>
                  <div className="text-[11px] text-zinc-400">
                    Automatically translate your captions
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={translationEnabled}
                onClick={() =>
                  onTranslateToChange(translationEnabled ? 'none' : 'english')
                }
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                  translationEnabled ? 'bg-violet-600' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    translationEnabled ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {translationEnabled && (
              <select
                value={translateTo}
                onChange={(e) => onTranslateToChange(e.target.value)}
                className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400"
              >
                {TARGET_LANGUAGES.map((t) => (
                  <option key={t.value} value={t.value}>
                    Translate to {t.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Audio Enhancement */}
          <div className="rounded-xl bg-[#1B1B23] border border-white/[0.08] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                <Volume2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Audio Enhancement</div>
                <div className="text-[11px] text-zinc-400">
                  Focus on speech over background music for higher accuracy
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={audioEnhancement}
              onClick={() => onAudioEnhancementChange(!audioEnhancement)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                audioEnhancement ? 'bg-violet-600' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  audioEnhancement ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Emojis */}
          <div className="rounded-xl bg-[#1B1B23] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Smile className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <span>Emojis</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-normal">
                      Reels Style
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Add engaging, context-matched emojis to your captions
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeEmojis}
                onClick={() => onIncludeEmojisChange(!includeEmojis)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 cursor-pointer ${
                  includeEmojis ? 'bg-violet-600' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    includeEmojis ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {includeEmojis && (
              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs select-none">
                  <span className="text-[11px] text-zinc-400">Preview:</span>
                  <span className="tracking-wide">🔥 🚀 💡 💰 🎯 ✨ 👀 🏠</span>
                </div>
                {hasExistingCaptions && onApplyEmojisNow && (
                  <button
                    type="button"
                    onClick={onApplyEmojisNow}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 px-2.5 py-1 text-[11px] font-medium text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Apply to All Lines Now</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Secondary Captions (Dual Language) */}
          <div className="rounded-xl bg-[#1B1B23] border border-white/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0">
                  <Captions className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">Secondary Captions</div>
                  <div className="text-[11px] text-zinc-400">
                    Show dual-language subtitles below primary text
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={secondaryCaptionsEnabled}
                onClick={() => onSecondaryCaptionsChange(!secondaryCaptionsEnabled)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                  secondaryCaptionsEnabled ? 'bg-violet-600' : 'bg-zinc-700'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    secondaryCaptionsEnabled ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {secondaryCaptionsEnabled && (
              <select
                value={secondaryLanguage}
                onChange={(e) => onSecondaryLanguageChange(e.target.value)}
                className="w-full rounded-lg bg-black/40 border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400"
              >
                {TARGET_LANGUAGES.map((t) => (
                  <option key={t.value} value={t.value}>
                    Secondary line in {t.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Caption Template Selector inside Generator */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Choose Caption Template
            </h3>
            <span className="text-[11px] text-violet-300 font-medium">
              {activeStyle.name}
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
            {CINEMATIC_CAPTION_STYLES.map((preset) => {
              const selected = activeStyle.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectStyleTemplate({ ...preset })}
                  className={`shrink-0 w-32 rounded-xl p-2 border text-left transition-all cursor-pointer space-y-1.5 ${
                    selected
                      ? 'border-violet-400 bg-violet-500/15'
                      : 'border-white/10 bg-[#1B1B23] hover:border-white/25'
                  }`}
                >
                  <div className="h-9 rounded-lg bg-[#08080C] px-1.5 flex items-center justify-center overflow-hidden">
                    <span
                      className="text-[11px] truncate"
                      style={{
                        fontFamily: preset.fontFamily,
                        fontWeight: preset.fontWeight,
                        color: preset.textColor,
                        fontStyle: preset.italic ? 'italic' : 'normal',
                        textTransform: preset.uppercase ? 'uppercase' : 'none',
                        backgroundColor: preset.highlightBoxEnabled
                          ? preset.highlightBoxColor
                          : preset.backgroundEnabled
                            ? hexToRgba(preset.backgroundColor, preset.backgroundOpacity)
                            : 'transparent',
                        padding: preset.highlightBoxEnabled || preset.backgroundEnabled ? '2px 5px' : undefined,
                        borderRadius: '4px',
                      }}
                    >
                      {preset.previewSample}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-white truncate">
                    {preset.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {generationError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-950/40 p-3 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{generationError}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors whitespace-nowrap"
          >
            Skip to Editor
          </button>
          <button
            type="button"
            disabled={uploadStatus !== 'ready' || isGenerating}
            onClick={onGenerateCaptions}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/40 transition-all whitespace-nowrap"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating Captions...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>✨ Generate Cinematic Captions</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
