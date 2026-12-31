import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Film, Upload, FileVideo, CheckCircle2, Play } from 'lucide-react';
import { CINEMATIC_CAPTION_STYLES, VIDEO_TEMPLATE_PRESETS, type VideoTemplatePreset } from '../data/captionStyles';
import { hexToRgba, splitTwoTierWords } from '../utils/formatters';
import { loadGoogleFont } from '../utils/fontLoader';
import { ReelFxShowcase } from './ReelFxShowcase';

const MAX_BYTES = 100 * 1024 * 1024; // 100 MB
const ACCEPTED_EXTENSIONS = ['.mp4', '.mov', '.webm'];
const ACCEPTED_MIMES = ['video/mp4', 'video/quicktime', 'video/webm'];

interface VideoUploadZoneProps {
  onFileSelected: (file: File) => void;
  onSelectVideoTemplate?: (preset: VideoTemplatePreset) => void;
  onTryFxOnDemo?: (styleId: string, headline: string) => void;
  onUploadWithFx?: (styleId: string) => void;
  activeStyleId?: string;
  errorMessage: string | null;
  onClearError: () => void;
}

const SHOWCASE_PRESETS = [
  {
    styleId: 'podcast-amber-gold',
    label: 'Podcast Gold',
    sample: 'as emoções nas pessoas',
    lang: 'Italic + Gold',
  },
  {
    styleId: 'neon-agency-lime',
    label: 'Agency Lime',
    sample: 'If the Prospects',
    lang: 'Kinetic Stack',
  },
  {
    styleId: 'red-glass-alert',
    label: 'Alert Glass',
    sample: '⚠️ what to say?',
    lang: 'Red Card',
  },
  {
    styleId: 'tour-script-yellow',
    label: 'Tour',
    sample: 'how to STUDY SMARTER',
    lang: 'Creator Hook',
  },
  {
    styleId: 'strategist-red-glow',
    label: 'Strategist',
    sample: 'USE AI TO LEARN',
    lang: 'Red Glow',
  },
  {
    styleId: 'cozy-pastel-aesthetic',
    label: 'Cozy',
    sample: 'my sunday reset',
    lang: 'Pastel',
  },
  {
    styleId: 'vox-style-editorial',
    label: 'Vox-Style',
    sample: 'THE DAY OF Two Noons',
    lang: 'Editorial',
  },
  {
    styleId: 'hinglish-viral-reel',
    label: 'Hinglish Viral',
    sample: 'Yeh reel viral hone wali hai',
    lang: 'Hinglish',
  },
  {
    styleId: 'rozha-royal-hindi',
    label: 'Rozha Hindi',
    sample: 'कहानी वही जो दिल छू जाए',
    lang: 'Hindi',
  },
  {
    styleId: 'gujarati-neon-pop',
    label: 'Gujarati Pop',
    sample: 'આ રીલ શેર કરવાનું ભૂલશો નહીં',
    lang: 'Gujarati',
  },
];

export const VideoUploadZone: React.FC<VideoUploadZoneProps> = ({
  onFileSelected,
  onSelectVideoTemplate,
  onTryFxOnDemo,
  onUploadWithFx,
  activeStyleId,
  errorMessage,
  onClearError,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [showcaseIdx, setShowcaseIdx] = useState(0);
  const [customPreviewText, setCustomPreviewText] = useState(SHOWCASE_PRESETS[0].sample);
  const [activeWordIdx, setActiveWordIdx] = useState(0);

  const currentShowcase = SHOWCASE_PRESETS[showcaseIdx];
  const activeStyle =
    CINEMATIC_CAPTION_STYLES.find((s) => s.id === currentShowcase.styleId) ??
    CINEMATIC_CAPTION_STYLES[0];

  const previewWords = customPreviewText.trim().split(/\s+/).filter(Boolean);

  useEffect(() => {
    loadGoogleFont(activeStyle.fontFamily);
  }, [activeStyle.fontFamily]);

  useEffect(() => {
    if (previewWords.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveWordIdx((prev) => (prev + 1) % previewWords.length);
    }, 520);
    return () => window.clearInterval(timer);
  }, [previewWords.length]);

  const validateAndEmit = (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);
    onClearError();

    const lowerName = file.name.toLowerCase();
    const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ACCEPTED_MIMES.includes(file.type);

    if (!hasValidExt && !hasValidMime) {
      setLocalError('Unsupported format. Please upload an MP4, MOV, or WebM video file.');
      return;
    }

    if (file.size > MAX_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setLocalError(
        `File size (${sizeMb} MB) exceeds the 100 MB maximum limit. Please compress or trim the video under 100 MB.`
      );
      return;
    }

    onFileSelected(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateAndEmit(file);
  };

  const activeError = localError || errorMessage;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-10">
      {/* 2-Column Balanced Studio Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 md:gap-8 items-stretch">
        {/* Left: Headline + Dropzone */}
        <div className="flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-violet-300">
              AI Video Captioning Studio
            </p>
            <h1
              className="text-3xl md:text-5xl font-bold tracking-tight text-white leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Turn Every Word Into Cinema.
            </h1>
            <p className="text-sm md:text-base text-zinc-400 max-w-xl leading-relaxed">
              Upload raw footage or Instagram Reels up to 100 MB. Generate word-synced
              subtitles in Hindi, Hinglish, English, Gujarati, and any world language—then
              edit every frame directly on screen.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`flex-1 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all duration-200 p-8 text-center glass-panel cursor-pointer ${
              isDragging
                ? 'border-violet-400 bg-violet-500/10 scale-[1.01]'
                : 'border-white/15 hover:border-violet-400/60 hover:bg-white/[0.03]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
              className="hidden"
              onChange={(e) => {
                validateAndEmit(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600/25 to-blue-600/25 border border-violet-400/25 text-violet-300">
              {isDragging ? <Film className="w-7 h-7" /> : <Upload className="w-7 h-7" />}
            </div>

            <h2 className="text-lg font-semibold text-white mb-1">
              {isDragging ? 'Drop your video here' : 'Drag & drop video or Reel here'}
            </h2>
            <p className="text-xs md:text-sm text-zinc-400 mb-5">
              MP4, MOV, or WebM · Up to 100 MB · Instant browser preview
            </p>

            <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition-all hover:from-violet-500 hover:to-blue-500">
              <FileVideo className="w-4 h-4" />
              Select Video from Computer
            </span>

            <div className="mt-6 pt-4 border-t border-white/[0.08] w-full flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-violet-400" />
                All Languages & Scripts
              </span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span>45+ & All Google Fonts</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span>Burned-In Video + SRT/VTT</span>
            </div>
          </div>

          {activeError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm text-red-200"
            >
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1">{activeError}</div>
            </div>
          )}
        </div>

        {/* Right: Interactive Live Style Playground */}
        <div className="rounded-2xl glass-panel border border-white/10 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Interactive Style Preview</h2>
              <p className="text-xs text-zinc-400">
                Test styles live in Hindi, Hinglish, Gujarati, or English
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-violet-300">
              {currentShowcase.lang}
            </span>
          </div>

          {/* Cinema Aspect Stage */}
          <div className="relative flex-1 min-h-[240px] rounded-xl overflow-hidden border border-white/10 bg-[radial-gradient(circle_at_30%_20%,rgba(124,58,237,0.22),transparent_55%),radial-gradient(circle_at_80%_80%,rgba(37,99,235,0.18),transparent_55%),#07070B] flex flex-col items-center justify-center p-6">
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono-tabular text-zinc-500">
              <span>9:16 / 16:9 Stage</span>
              <span className="inline-flex items-center gap-1 text-zinc-400">
                <Play className="w-3 h-3 text-violet-400" />
                Live Word Sync
              </span>
            </div>

            <div
              className="max-w-full text-center transition-all duration-200"
              style={{
                fontFamily: activeStyle.fontFamily,
                fontSize: `${Math.min(28, Math.round(activeStyle.fontSize * 0.78))}px`,
                fontWeight: activeStyle.fontWeight,
                lineHeight: activeStyle.lineHeight,
                fontStyle: activeStyle.italic ? 'italic' : 'normal',
                textTransform: activeStyle.uppercase ? 'uppercase' : 'none',
                backgroundColor: activeStyle.backgroundEnabled
                  ? hexToRgba(activeStyle.backgroundColor, activeStyle.backgroundOpacity)
                  : 'transparent',
                backgroundImage: activeStyle.glassAccentColor
                  ? `radial-gradient(circle at 75% 50%, ${hexToRgba(activeStyle.glassAccentColor, 0.28)}, transparent 68%)`
                  : undefined,
                border: activeStyle.glassAccentColor
                  ? `1px solid ${hexToRgba(activeStyle.glassAccentColor, 0.48)}`
                  : undefined,
                boxShadow: activeStyle.glassAccentColor
                  ? `0 10px 26px ${hexToRgba(activeStyle.glassAccentColor, 0.25)}`
                  : undefined,
                padding: activeStyle.backgroundEnabled ? '8px 16px' : '6px',
                borderRadius: `${activeStyle.borderRadius}px`,
                textShadow: `0 2px ${Math.max(8, activeStyle.shadowBlur)}px ${activeStyle.shadowColor}`,
              }}
            >
              {previewWords.length > 0 ? (
                activeStyle.twoTierStyle && previewWords.length > 1 ? (
                  (() => {
                    const tokens = previewWords.map((word) => ({ word }));
                    const { kickerWords, mainWords } = splitTwoTierWords(
                      tokens,
                      activeStyle.twoTierStyle
                    );
                    const isCozy = activeStyle.twoTierStyle === 'serif-cursive-cozy';
                    const isAgencyLime = activeStyle.twoTierStyle === 'agency-lime-stack';
                    const isPodcastAmber = activeStyle.twoTierStyle === 'podcast-amber-italic';
                    return (
                      <div
                        className={`flex flex-col items-center ${
                          isAgencyLime || isPodcastAmber ? '-space-y-0.5' : 'gap-1'
                        }`}
                      >
                        {kickerWords.length > 0 && (
                          <span
                            style={{
                              fontFamily: activeStyle.kickerFontFamily || activeStyle.fontFamily,
                              fontSize: isCozy ? '18px' : '14px',
                              fontWeight: isPodcastAmber ? 500 : isCozy || isAgencyLime ? 600 : 800,
                              fontStyle: isPodcastAmber ? 'italic' : 'normal',
                              color: activeStyle.kickerColor || '#FFFFFF',
                              textTransform: activeStyle.kickerUppercase ? 'uppercase' : 'none',
                              letterSpacing: activeStyle.kickerUppercase
                                ? '0.07em'
                                : isAgencyLime || isPodcastAmber
                                  ? '-0.02em'
                                  : '0',
                              backgroundColor: activeStyle.kickerBgColor || 'transparent',
                              padding: activeStyle.kickerBgColor ? '2px 10px' : undefined,
                              borderRadius: activeStyle.kickerBgColor ? '4px' : undefined,
                              boxShadow:
                                activeStyle.twoTierStyle === 'red-badge-glow'
                                  ? '0 0 16px rgba(220,38,38,0.85)'
                                  : undefined,
                            }}
                          >
                            {kickerWords.map((w) => w.word).join(' ')}
                          </span>
                        )}
                        <span
                          className="leading-none"
                          style={
                            isPodcastAmber
                              ? {
                                  filter:
                                    'drop-shadow(0 2px 10px rgba(0,0,0,0.85)) drop-shadow(0 0 14px rgba(245,158,11,0.42))',
                                }
                              : undefined
                          }
                        >
                          {mainWords.map((w, idx) => (
                            <span
                              key={`${w.word}-${idx}`}
                              style={{
                                ...(isPodcastAmber
                                  ? {
                                      backgroundImage:
                                        'linear-gradient(180deg, #FDE047 0%, #F59E0B 56%, #D97706 100%)',
                                      WebkitBackgroundClip: 'text',
                                      WebkitTextFillColor: 'transparent',
                                    }
                                  : {
                                      color: activeStyle.textColor,
                                    }),
                                marginRight: idx < mainWords.length - 1 ? '0.24em' : 0,
                              }}
                            >
                              {w.word}
                            </span>
                          ))}
                        </span>
                      </div>
                    );
                  })()
                ) : (
                  previewWords.map((word, idx) => {
                    const isActive = idx === activeWordIdx;
                    const hasBox = Boolean(isActive && activeStyle.highlightBoxEnabled);
                    return (
                      <span
                        key={`${word}-${idx}`}
                        className="inline-block transition-transform duration-150"
                        style={{
                          color: isActive ? activeStyle.highlightColor : activeStyle.textColor,
                          backgroundColor: hasBox
                            ? activeStyle.highlightBoxColor ?? '#7C3AED'
                            : 'transparent',
                          padding: hasBox ? '2px 8px' : undefined,
                          borderRadius: hasBox ? '6px' : undefined,
                          transform: isActive ? 'scale(1.07)' : 'scale(1)',
                          marginRight: idx < previewWords.length - 1 ? '0.28em' : 0,
                        }}
                      >
                        {word}
                      </span>
                    );
                  })
                )
              ) : (
                <span className="text-zinc-500 text-sm">Type sample text below...</span>
              )}
            </div>
          </div>

          {/* Preset Switcher Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {SHOWCASE_PRESETS.map((preset, idx) => (
              <button
                key={preset.styleId}
                type="button"
                onClick={() => {
                  setShowcaseIdx(idx);
                  setCustomPreviewText(preset.sample);
                  setActiveWordIdx(0);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  showcaseIdx === idx
                    ? 'bg-violet-600 text-white'
                    : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Live Test Input */}
          <input
            type="text"
            value={customPreviewText}
            onChange={(e) => {
              setCustomPreviewText(e.target.value);
              setActiveWordIdx(0);
            }}
            placeholder="Try typing in हिंदी, ગુજરાતી, Hinglish, or English..."
            className="w-full rounded-xl bg-black/50 border border-white/10 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
          />
        </div>
      </div>

      {/* Behind-Subject Motion Video Templates Gallery */}
      {onSelectVideoTemplate && (
        <section id="video-templates-showcase" className="space-y-3 pt-4 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-cyan-400" />
                Video Templates — Behind-Subject Auto Motion
              </h2>
              <p className="text-xs text-zinc-400">
                Click any Real Estate motion template to open it in the studio, or upload your own video to apply these styles.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {VIDEO_TEMPLATE_PRESETS.map((vt) => (
              <button
                key={vt.id}
                type="button"
                onClick={() => onSelectVideoTemplate(vt)}
                className="group text-left rounded-xl border border-white/[0.08] bg-[#13131B] hover:border-cyan-400/60 hover:bg-[#171722] p-2 transition-all cursor-pointer flex flex-col gap-2"
              >
                <div className="relative w-full h-[220px] sm:h-[250px] lg:h-[270px] flex items-center justify-center rounded-lg overflow-hidden bg-black border border-white/10">
                  <video
                    src={vt.videoUrl}
                    muted
                    loop
                    playsInline
                    autoPlay
                    preload="metadata"
                    className="max-w-full max-h-full w-auto h-auto object-contain"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300 backdrop-blur-sm">
                    {vt.tag}
                  </span>
                </div>
                <div className="space-y-0.5 px-0.5">
                  <div className="text-xs font-semibold text-white truncate">{vt.title}</div>
                  <div className="text-[10px] text-cyan-300/90 font-medium">
                    {vt.style.behindSubject
                      ? 'Behind Subject + Auto Motion'
                      : vt.style.highlightBoxEnabled
                        ? 'Front Center + Red Box Pop'
                        : 'Front Center + Mint Pop'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Interactive 10-Effect Reel FX Showcase (01–10) */}
      <ReelFxShowcase
        activeStyleId={activeStyleId}
        onTryOnDemoVideo={onTryFxOnDemo}
        onUploadWithFx={onUploadWithFx}
      />

      {/* Clean 3-Column Studio Capabilities */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-white/[0.08]">
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-white">01. Universal AI Transcription</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Automatically detects Hindi, Hinglish, English, Gujarati, and global languages
            with frame-accurate timestamps and instant cross-language translation.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-white">02. Direct On-Video & Timeline Edit</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Double-click captions right over the video preview, drag audio-waveform timeline
            handles, split, merge, undo/redo, and nudge timings effortlessly.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-white">03. 27 Templates & 50+ Fonts</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Pick from 27 free templates (including Tour, Strategist, Cozy, Vox-Style), browse 50+ Devanagari, Gujarati, and Reel fonts
            or upload .ttf/.otf files, then export burned-in WebM video or SRT/VTT tracks.
          </p>
        </div>
      </div>
    </div>
  );
};
