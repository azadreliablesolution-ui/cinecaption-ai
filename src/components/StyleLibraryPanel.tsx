import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Type,
  Upload,
  AudioLines,
  Volume2,
  Layers,
  Film,
  Play,
  CheckCircle2,
  Pencil,
  Plus,
  MoveHorizontal,
} from 'lucide-react';
import {
  AVAILABLE_FONTS,
  CINEMATIC_CAPTION_STYLES,
  VIDEO_TEMPLATE_PRESETS,
  type FontOption,
} from '../data/captionStyles';
import type {
  CaptionAnimation,
  CaptionDepthLayer,
  CaptionPosition,
  CaptionSegment,
  CaptionSfxPreset,
  CaptionSfxTrigger,
  CaptionStyleConfig,
  CaptionTextAlign,
} from '../types/caption';
import {
  DEFAULT_REFERENCE_HEIGHT,
  DEFAULT_REFERENCE_WIDTH,
  formatTimecode,
  getDefaultHorizontalOffset,
  getDefaultVerticalOffset,
  hexToRgba,
  offsetPctToPx,
  pxToOffsetPct,
  resolveEffectiveWordDepth,
  splitTwoTierWords,
} from '../utils/formatters';
import {
  buildMultilingualFontStack,
  extractPrimaryFontName,
  loadGoogleFont,
  registerUploadedFontFile,
} from '../utils/fontLoader';
import {
  SOUND_EFFECT_ASSETS,
  SFX_PRESET_OPTIONS,
  getSfxLabel,
  playCaptionSfx,
  playSoundEffect,
  resolveSfxForCaption,
  resumeSharedSfxContext,
} from '../utils/soundEffects';

interface StyleLibraryPanelProps {
  activeStyle: CaptionStyleConfig;
  initialSubTab?: 'templates' | 'video-templates' | 'text';
  openFontDrawerSignal?: number;
  captions?: CaptionSegment[];
  selectedCaptionId?: string | null;
  selectedCaptionIds?: string[];
  currentTime?: number;
  videoWidth?: number;
  videoHeight?: number;
  onSelectPreset: (preset: CaptionStyleConfig) => void;
  onUpdateStyle: (patch: Partial<CaptionStyleConfig>) => void;
  onUpdateCaptionTransform?: (
    id: string,
    patch: Partial<
      Pick<
        CaptionSegment,
        | 'verticalOffset'
        | 'horizontalOffset'
        | 'scale'
        | 'rotation'
        | 'textAlign'
        | 'fontSize'
        | 'fontFamily'
        | 'fontWeight'
        | 'textColor'
        | 'highlightColor'
        | 'animation'
        | 'uppercase'
        | 'italic'
      >
    >,
    recordHistory?: boolean
  ) => void;
  onBatchUpdateTransform?: (
    ids: string[],
    patch: Partial<
      Pick<
        CaptionSegment,
        | 'verticalOffset'
        | 'horizontalOffset'
        | 'scale'
        | 'rotation'
        | 'textAlign'
        | 'fontSize'
        | 'fontFamily'
        | 'fontWeight'
        | 'textColor'
        | 'highlightColor'
        | 'animation'
        | 'uppercase'
        | 'italic'
      >
    >,
    recordHistory?: boolean
  ) => void;
  onMoveSelectedPositions?: (
    draggedId: string,
    verticalOffset: number,
    horizontalOffset: number
  ) => void;
  onBeginCaptionEdit?: () => void;
  onSetCaptionDepthLayer?: (id: string, layer: CaptionDepthLayer) => void;
  onBatchSetCaptionDepthLayer?: (ids: string[], layer: CaptionDepthLayer) => void;
  onApplyDepthToAll?: (layer: 'behind' | 'front') => void;
  onVaryAllSfx?: () => void;
  onInjectEmojis?: () => void;
  onUpdateCaptionText?: (id: string, newText: string, recordHistory?: boolean) => void;
  onAddCaption?: () => void;
  onDeleteCaption?: (id: string) => void;
  onSeekToTime?: (time: number) => void;
  onApplyTemplateCaptions?: (
    samples: Array<{ startTime: number; endTime: number; text: string }>
  ) => void;
  onLoadSampleVideo?: (
    videoUrl: string,
    title: string,
    style: CaptionStyleConfig,
    sampleCaptions?: Array<{ startTime: number; endTime: number; text: string }>
  ) => void;
}

const SAVED_TEMPLATES_KEY = 'cinecaption_saved_templates_v1';
const FAVORITE_TEMPLATES_KEY = 'cinecaption_favorite_templates_v1';

const TEMPLATE_GROUPS = ['Built-in', 'My Presets', 'Favorites'] as const;
type TemplateGroup = (typeof TEMPLATE_GROUPS)[number];

const TEMPLATE_CATEGORIES = ['All', 'Reel FX', 'Behind Subject', 'Reels & Viral', 'Hindi / Guj', 'Cinema'] as const;
type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

const ANIMATION_OPTIONS: Array<{ value: CaptionAnimation; label: string }> = [
  { value: 'behind-emerge', label: 'Behind-Subject Motion Reveal' },
  { value: 'pop', label: 'Pop Emphasis' },
  { value: 'karaoke', label: 'Karaoke Word Glow' },
  { value: 'slide-up', label: 'Cinematic Slide Up' },
  { value: 'kinetic-scale', label: 'Kinetic Scale' },
  { value: 'fade', label: 'Smooth Fade' },
  { value: 'none', label: 'Static (None)' },
];

const FONT_CATEGORIES = [
  'All',
  'Viral & Reels',
  'Hindi (Devanagari)',
  'Gujarati (ગુજરાતી)',
  'Cinema & Serif',
  'Modern Sans',
  'Display & Brush',
  'Global Scripts',
] as const;

function matchesCategory(preset: CaptionStyleConfig, cat: TemplateCategory): boolean {
  if (cat === 'All') return true;
  if (cat === 'Reel FX') {
    return Boolean(preset.reelFx) || preset.category === 'Reel FX';
  }
  if (cat === 'Behind Subject') {
    return Boolean(preset.behindSubject) || preset.category === 'Behind Subject';
  }
  if (cat === 'Reels & Viral') {
    return ['Creator High-Impact', 'Short-Form Viral', 'Electric Night', 'Dynamic Motion'].includes(
      preset.category
    );
  }
  if (cat === 'Hindi / Guj') {
    return preset.category.includes('हिंदी') || preset.category.includes('ગુજરાતી');
  }
  if (cat === 'Cinema') {
    return ['Film & Streaming', 'Clean Editorial', 'Luxury & Romance', 'Cinema & Journalism'].includes(
      preset.category
    );
  }
  return true;
}

export const StyleLibraryPanel: React.FC<StyleLibraryPanelProps> = ({
  activeStyle,
  initialSubTab = 'templates',
  openFontDrawerSignal,
  captions = [],
  selectedCaptionId = null,
  selectedCaptionIds = [],
  currentTime = 0,
  videoWidth,
  videoHeight,
  onSelectPreset,
  onUpdateStyle,
  onUpdateCaptionTransform,
  onBatchUpdateTransform,
  onMoveSelectedPositions,
  onBeginCaptionEdit,
  onSetCaptionDepthLayer,
  onBatchSetCaptionDepthLayer,
  onApplyDepthToAll,
  onVaryAllSfx,
  onInjectEmojis,
  onUpdateCaptionText,
  onAddCaption,
  onDeleteCaption,
  onSeekToTime,
  onApplyTemplateCaptions,
  onLoadSampleVideo,
}) => {
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);
  const effectiveSelectedIds =
    selectedCaptionIds.length > 0
      ? selectedCaptionIds
      : selectedCaptionId
        ? [selectedCaptionId]
        : [];
  const isMultiSelected = effectiveSelectedIds.length > 1;
  const selectedCap = selectedCaptionId
    ? captions.find((c) => c.id === selectedCaptionId) ?? null
    : null;
  const selectedCapIdx = selectedCap
    ? captions.findIndex((c) => c.id === selectedCap.id)
    : -1;
  const refW = videoWidth && videoWidth > 0 ? videoWidth : DEFAULT_REFERENCE_WIDTH;
  const refH = videoHeight && videoHeight > 0 ? videoHeight : DEFAULT_REFERENCE_HEIGHT;
  const effVert =
    selectedCap && typeof selectedCap.verticalOffset === 'number'
      ? selectedCap.verticalOffset
      : getDefaultVerticalOffset(activeStyle);
  const effHoriz =
    selectedCap && typeof selectedCap.horizontalOffset === 'number'
      ? selectedCap.horizontalOffset
      : getDefaultHorizontalOffset(activeStyle);
  const effPx = offsetPctToPx(effHoriz, effVert, refW, refH);
  const effScale =
    selectedCap && typeof selectedCap.scale === 'number' ? selectedCap.scale : 1;
  const effRotation =
    selectedCap && typeof selectedCap.rotation === 'number' ? selectedCap.rotation : 0;
  const effAlign: CaptionTextAlign = selectedCap?.textAlign ?? 'center';
  const effFontSize =
    selectedCap && typeof selectedCap.fontSize === 'number'
      ? selectedCap.fontSize
      : activeStyle.fontSize;
  const effFontFamily = selectedCap?.fontFamily ?? activeStyle.fontFamily;
  const effFontWeight =
    selectedCap && typeof selectedCap.fontWeight === 'number'
      ? selectedCap.fontWeight
      : activeStyle.fontWeight;
  const effTextColor = selectedCap?.textColor ?? activeStyle.textColor;
  const effHighlightColor = selectedCap?.highlightColor ?? activeStyle.highlightColor;
  const effUppercase =
    selectedCap && typeof selectedCap.uppercase === 'boolean'
      ? selectedCap.uppercase
      : activeStyle.uppercase;
  const effItalic =
    selectedCap && typeof selectedCap.italic === 'boolean'
      ? selectedCap.italic
      : activeStyle.italic;
  const effAnimation: CaptionAnimation = selectedCap?.animation ?? activeStyle.animation;
  const effSelectedLayer = selectedCap
    ? resolveEffectiveWordDepth(undefined, selectedCap.depthLayer, activeStyle.behindSubject)
    : null;
  const effPositionPreset: CaptionPosition =
    effVert <= 26 ? 'top' : effVert >= 70 ? 'bottom' : 'center';

  const applyClipOrStyle = (
    patch: Partial<
      Pick<
        CaptionSegment,
        | 'verticalOffset'
        | 'horizontalOffset'
        | 'scale'
        | 'rotation'
        | 'textAlign'
        | 'fontSize'
        | 'fontFamily'
        | 'fontWeight'
        | 'textColor'
        | 'highlightColor'
        | 'animation'
        | 'uppercase'
        | 'italic'
      >
    >,
    recordHistory = true,
    styleExtra?: Partial<CaptionStyleConfig>
  ) => {
    if (isMultiSelected && onBatchUpdateTransform) {
      const hasPos = patch.verticalOffset !== undefined || patch.horizontalOffset !== undefined;
      if (hasPos && onMoveSelectedPositions) {
        const anchorCap =
          selectedCap ?? captions.find((c) => c.id === effectiveSelectedIds[0]) ?? null;
        if (anchorCap) {
          const anchorY =
            typeof anchorCap.verticalOffset === 'number'
              ? anchorCap.verticalOffset
              : getDefaultVerticalOffset(activeStyle);
          const anchorX =
            typeof anchorCap.horizontalOffset === 'number'
              ? anchorCap.horizontalOffset
              : getDefaultHorizontalOffset(activeStyle);
          if (recordHistory) onBeginCaptionEdit?.();
          onMoveSelectedPositions(
            anchorCap.id,
            patch.verticalOffset ?? anchorY,
            patch.horizontalOffset ?? anchorX
          );
        }
        const { verticalOffset: _vy, horizontalOffset: _hx, ...restPatch } = patch;
        if (Object.keys(restPatch).length > 0) {
          onBatchUpdateTransform(effectiveSelectedIds, restPatch, recordHistory && !hasPos);
        }
        return;
      }
      onBatchUpdateTransform(effectiveSelectedIds, patch, recordHistory);
      return;
    }
    if (selectedCap && onUpdateCaptionTransform) {
      onUpdateCaptionTransform(selectedCap.id, patch, recordHistory);
      return;
    }
    const stylePatch: Partial<CaptionStyleConfig> = { ...(styleExtra ?? {}) };
    if (patch.verticalOffset !== undefined) stylePatch.verticalOffset = patch.verticalOffset;
    if (patch.horizontalOffset !== undefined) stylePatch.horizontalOffset = patch.horizontalOffset;
    if (patch.fontSize !== undefined) stylePatch.fontSize = patch.fontSize;
    if (patch.fontFamily !== undefined) stylePatch.fontFamily = patch.fontFamily;
    if (patch.fontWeight !== undefined) stylePatch.fontWeight = patch.fontWeight;
    if (patch.textColor !== undefined) stylePatch.textColor = patch.textColor;
    if (patch.highlightColor !== undefined) stylePatch.highlightColor = patch.highlightColor;
    if (patch.animation !== undefined) stylePatch.animation = patch.animation;
    if (patch.uppercase !== undefined) stylePatch.uppercase = patch.uppercase;
    if (patch.italic !== undefined) stylePatch.italic = patch.italic;
    if (Object.keys(stylePatch).length > 0) {
      onUpdateStyle(stylePatch);
    }
  };

  const activePreset =
    CINEMATIC_CAPTION_STYLES.find((s) => s.id === activeStyle.id) ??
    VIDEO_TEMPLATE_PRESETS.find((v) => v.style.id === activeStyle.id)?.style;

  const [subTab, setSubTab] = useState<'templates' | 'video-templates' | 'text'>(initialSubTab);
  const [editingVideoTemplateId, setEditingVideoTemplateId] = useState<string | null>(() => {
    const match = VIDEO_TEMPLATE_PRESETS.find((v) => v.style.id === activeStyle.id);
    return match ? match.id : VIDEO_TEMPLATE_PRESETS[0].id;
  });
  const [templateGroup, setTemplateGroup] = useState<TemplateGroup>('Built-in');
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory>('All');
  const [templateSearch, setTemplateSearch] = useState('');
  const [showSfxLibrary, setShowSfxLibrary] = useState(false);

  const [savedTemplates, setSavedTemplates] = useState<CaptionStyleConfig[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_TEMPLATES_KEY);
      if (raw) return JSON.parse(raw) as CaptionStyleConfig[];
    } catch {
      // ignore invalid saved templates
    }
    return [];
  });

  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITE_TEMPLATES_KEY);
      if (raw) return JSON.parse(raw) as string[];
    } catch {
      // ignore invalid favorites
    }
    return ['submagic-word-box', 'hinglish-viral-reel', 'ali-abdaal-pill'];
  });

  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  const [fontCategory, setFontCategory] = useState<string>('All');
  const [fontSearch, setFontSearch] = useState('');
  const [customFontInput, setCustomFontInput] = useState('');
  const [uploadedFonts, setUploadedFonts] = useState<FontOption[]>([]);
  const [fontUploadError, setFontUploadError] = useState<string | null>(null);
  const [showFontDrawer, setShowFontDrawer] = useState(false);

  const allFonts = [...uploadedFonts, ...AVAILABLE_FONTS];

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (openFontDrawerSignal && openFontDrawerSignal > 0) {
      setSubTab('text');
      setShowFontDrawer(true);
    }
  }, [openFontDrawerSignal]);

  useEffect(() => {
    loadGoogleFont(effFontFamily);
  }, [effFontFamily]);

  // Preload template preview fonts cleanly
  useEffect(() => {
    CINEMATIC_CAPTION_STYLES.forEach((preset) => {
      loadGoogleFont(preset.fontFamily);
      if (preset.kickerFontFamily) loadGoogleFont(preset.kickerFontFamily);
    });
    VIDEO_TEMPLATE_PRESETS.forEach((vt) => {
      loadGoogleFont(vt.style.fontFamily);
      if (vt.style.kickerFontFamily) loadGoogleFont(vt.style.kickerFontFamily);
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_TEMPLATES_KEY, JSON.stringify(savedTemplates));
    } catch {
      // ignore quota error
    }
  }, [savedTemplates]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITE_TEMPLATES_KEY, JSON.stringify(favoriteIds));
    } catch {
      // ignore quota error
    }
  }, [favoriteIds]);

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveCustomTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTemplateName.trim() || `${activeStyle.name} Preset`;
    const customTemplate: CaptionStyleConfig = {
      ...activeStyle,
      id: `custom-${Date.now()}`,
      name: trimmed,
      category: 'My Presets',
      isCustom: true,
    };
    setSavedTemplates((prev) => [customTemplate, ...prev]);
    onSelectPreset(customTemplate);
    setNewTemplateName('');
    setIsSavingTemplate(false);
    setTemplateGroup('My Presets');
  };

  const handleDeleteCustomTemplate = (id: string) => {
    setSavedTemplates((prev) => prev.filter((t) => t.id !== id));
    setFavoriteIds((prev) => prev.filter((f) => f !== id));
  };

  const allTemplates = [...savedTemplates, ...CINEMATIC_CAPTION_STYLES];
  const filteredTemplates = allTemplates.filter((preset) => {
    if (templateGroup === 'My Presets' && !preset.isCustom) return false;
    if (templateGroup === 'Built-in' && preset.isCustom) return false;
    if (templateGroup === 'Favorites' && !favoriteIds.includes(preset.id)) return false;

    if (templateGroup === 'Built-in' && !matchesCategory(preset, templateCategory)) {
      return false;
    }

    if (templateSearch.trim()) {
      const q = templateSearch.toLowerCase();
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.category.toLowerCase().includes(q) ||
        preset.previewSample.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const currentFontLabel =
    allFonts.find((f) => f.value === effFontFamily)?.label ||
    extractPrimaryFontName(effFontFamily) ||
    'Select Font';

  const filteredFonts = allFonts.filter((f) => {
    const matchesCat = fontCategory === 'All' || f.category === fontCategory;
    const matchesSearch =
      !fontSearch.trim() ||
      f.label.toLowerCase().includes(fontSearch.toLowerCase()) ||
      f.category.toLowerCase().includes(fontSearch.toLowerCase());
    return matchesCat && matchesSearch;
  });

  useEffect(() => {
    if (!showFontDrawer) return;
    filteredFonts.forEach((f) => loadGoogleFont(f.value));
  }, [showFontDrawer, fontCategory, fontSearch]);

  const applyFontChoice = (fontStack: string) => {
    loadGoogleFont(fontStack);
    applyClipOrStyle({ fontFamily: fontStack }, true);
  };

  const handleApplyCustomGoogleFont = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customFontInput.trim();
    if (!cleaned) return;
    const stack = buildMultilingualFontStack(cleaned);
    applyFontChoice(stack);
    setCustomFontInput('');
    setShowFontDrawer(false);
  };

  const handleFontFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setFontUploadError(null);
    const lower = file.name.toLowerCase();
    if (!['.ttf', '.otf', '.woff', '.woff2'].some((ext) => lower.endsWith(ext))) {
      setFontUploadError('Please upload a .ttf, .otf, .woff, or .woff2 font file.');
      return;
    }
    try {
      const registered = await registerUploadedFontFile(file);
      const newOpt: FontOption = {
        label: registered.label,
        category: 'Display & Brush',
        value: registered.value,
      };
      setUploadedFonts((prev) => [newOpt, ...prev]);
      applyClipOrStyle({ fontFamily: registered.value }, true);
      setShowFontDrawer(false);
    } catch {
      setFontUploadError('Could not load this font file. Try another .ttf or .otf file.');
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Sub-navigation: Templates | Video Templates | Text Style */}
      <div className="shrink-0 px-3.5 pt-3 pb-2 border-b border-white/[0.07] flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setSubTab('templates')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'templates'
                ? 'border-violet-400 text-white'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => setSubTab('video-templates')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
              subTab === 'video-templates'
                ? 'border-cyan-400 text-cyan-200'
                : 'border-transparent text-zinc-400 hover:text-cyan-200'
            }`}
          >
            <Film className="w-3 h-3 text-cyan-400" />
            Video Templates
          </button>
          <button
            type="button"
            onClick={() => setSubTab('text')}
            className={`pb-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'text'
                ? 'border-violet-400 text-white'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            Text Style
          </button>
        </div>

        {activePreset && (
          <button
            type="button"
            onClick={() => onSelectPreset({ ...activePreset })}
            title="Reset customizations to template default"
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors whitespace-nowrap cursor-pointer pb-1 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5">
        {subTab === 'video-templates' ? (
          <div className="space-y-3 pb-3">
            <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/25 p-2.5 flex items-start gap-2">
              <Layers className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-snug text-cyan-100">
                <span className="font-semibold block text-white">
                  Video Caption Templates
                </span>
                Click any template to apply its caption look &amp; motion to your own video, or load its sample clip.
              </div>
            </div>

            <div className="space-y-2.5">
              {VIDEO_TEMPLATE_PRESETS.map((vt) => {
                const isSelected = activeStyle.id === vt.style.id;
                const isEditing = editingVideoTemplateId === vt.id;
                return (
                  <div
                    key={vt.id}
                    className={`rounded-xl border transition-all overflow-hidden ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500/10 shadow-md shadow-cyan-950/40'
                        : 'border-white/[0.08] bg-[#13131B] hover:border-cyan-400/45'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onSelectPreset({ ...vt.style });
                        setEditingVideoTemplateId(vt.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectPreset({ ...vt.style });
                          setEditingVideoTemplateId(vt.id);
                        }
                      }}
                      className="group p-2.5 cursor-pointer flex gap-3 items-center"
                    >
                      {/* Centered Reference Video Preview (fits 9:16, 16:9, 1:1 without crop or stretch) */}
                      <div className="relative w-[84px] h-[149px] max-w-full max-h-full shrink-0 rounded-lg overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                        <video
                          src={vt.videoUrl}
                          muted
                          loop
                          playsInline
                          autoPlay
                          preload="metadata"
                          className="max-w-full max-h-full w-auto h-auto object-contain"
                        />
                        <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-300 backdrop-blur-sm">
                          {vt.tag}
                        </span>
                      </div>

                      {/* Template Info & Actions */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-1.5">
                            <h4 className="text-xs font-semibold text-white leading-tight">
                              {vt.title}
                            </h4>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
                            {vt.subtitle}
                          </p>
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            <span className="rounded bg-cyan-500/15 border border-cyan-400/30 px-1.5 py-0.5 text-[9px] font-medium text-cyan-200">
                              {vt.style.behindSubject ? 'Behind Subject' : 'Front Center'}
                            </span>
                            <span className="rounded bg-violet-500/15 border border-violet-400/30 px-1.5 py-0.5 text-[9px] font-medium text-violet-200">
                              {vt.style.autoSubjectMotion ? 'Auto Motion' : 'Word Pop'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectPreset({ ...vt.style });
                              setEditingVideoTemplateId(vt.id);
                            }}
                            className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                              isSelected
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/35'
                            }`}
                          >
                            {isSelected ? 'Applied' : 'Apply Style'}
                          </button>
                          <button
                            type="button"
                            title="Edit captions, behind/front layer & motion"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isSelected) {
                                onSelectPreset({ ...vt.style });
                              }
                              setEditingVideoTemplateId((prev) =>
                                prev === vt.id ? null : vt.id
                              );
                            }}
                            className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer shrink-0 ${
                              isEditing
                                ? 'bg-violet-600 border-violet-400 text-white'
                                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-zinc-200'
                            }`}
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          {onLoadSampleVideo && (
                            <button
                              type="button"
                              title="Load this reference clip + editable captions into the studio"
                              onClick={(e) => {
                                e.stopPropagation();
                                onLoadSampleVideo(
                                  vt.videoUrl,
                                  vt.title,
                                  { ...vt.style },
                                  vt.sampleCaptions
                                );
                                setEditingVideoTemplateId(vt.id);
                              }}
                              className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-2 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors cursor-pointer shrink-0"
                            >
                              <Play className="w-3 h-3" />
                              Use Clip
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Inline Caption & Depth Layer Editor right inside Video Templates */}
                    {isEditing && (
                      <div className="border-t border-white/10 bg-[#0D0D14] p-2.5 space-y-3">
                        {/* Global All-Captions Depth Layer Switch: Behind Subject vs In Front */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-zinc-200">All Captions Layer</span>
                            <span className="text-[10px] text-cyan-300">
                              {activeStyle.behindSubject
                                ? 'All Behind Subject'
                                : 'All In Front (Aage)'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#161622] border border-white/10">
                            <button
                              type="button"
                              onClick={() => {
                                if (onApplyDepthToAll) {
                                  onApplyDepthToAll('behind');
                                } else {
                                  onUpdateStyle({
                                    behindSubject: true,
                                    autoSubjectMotion: true,
                                    animation: 'behind-emerge',
                                  });
                                }
                              }}
                              className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                activeStyle.behindSubject
                                  ? 'bg-cyan-500 text-slate-950'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              All Behind
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (onApplyDepthToAll) {
                                  onApplyDepthToAll('front');
                                } else {
                                  onUpdateStyle({
                                    behindSubject: false,
                                  });
                                }
                              }}
                              className={`py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                !activeStyle.behindSubject
                                  ? 'bg-violet-600 text-white'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              All In Front
                            </button>
                          </div>
                        </div>

                        {/* Quick Position (Pull Left/Right or Up/Down) & Auto Motion */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-zinc-400">
                              {selectedCap
                                ? `Editing Clip #${selectedCapIdx + 1} (${effSelectedLayer === 'behind' ? 'Behind' : 'In Front'})`
                                : 'Editing Global Default'}
                            </span>
                            {selectedCap && (
                              <span className="font-mono-tabular text-cyan-300">
                                X:{effPx.x} Y:{effPx.y}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] text-zinc-400">
                                <span className="inline-flex items-center gap-1">
                                  <MoveHorizontal className="w-3 h-3 text-cyan-400" />
                                  Left / Right
                                </span>
                                <button
                                  type="button"
                                  onClick={() => applyClipOrStyle({ horizontalOffset: 0 }, true)}
                                  className="text-cyan-300 hover:underline font-mono-tabular cursor-pointer"
                                >
                                  {effHoriz === 0 ? 'Center' : `${effHoriz}%`}
                                </button>
                              </div>
                              <input
                                type="range"
                                min={-48}
                                max={48}
                                step={0.5}
                                value={effHoriz}
                                onPointerDown={() => onBeginCaptionEdit?.()}
                                onChange={(e) =>
                                  applyClipOrStyle(
                                    { horizontalOffset: Number(e.target.value) },
                                    false
                                  )
                                }
                                className="w-full accent-cyan-400"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] text-zinc-400">
                                <span>Up / Down</span>
                                <span className="font-mono-tabular">{effVert}%</span>
                              </div>
                              <input
                                type="range"
                                min={4}
                                max={96}
                                step={0.5}
                                value={effVert}
                                onPointerDown={() => onBeginCaptionEdit?.()}
                                onChange={(e) =>
                                  applyClipOrStyle(
                                    { verticalOffset: Number(e.target.value) },
                                    false
                                  )
                                }
                                className="w-full accent-cyan-400"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 items-center">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-zinc-400">
                              <span>Size</span>
                              <span>{effFontSize}px</span>
                            </div>
                            <input
                              type="range"
                              min={20}
                              max={72}
                              value={effFontSize}
                              onPointerDown={() => onBeginCaptionEdit?.()}
                              onChange={(e) =>
                                applyClipOrStyle({ fontSize: Number(e.target.value) }, false)
                              }
                              className="w-full accent-violet-500"
                            />
                          </div>

                          <label className="flex items-center justify-between rounded-lg bg-[#161620] border border-white/10 px-2 py-1 text-[10px] cursor-pointer">
                            <span className="text-zinc-300">Text</span>
                            <input
                              type="color"
                              value={effTextColor}
                              onChange={(e) =>
                                applyClipOrStyle({ textColor: e.target.value }, true)
                              }
                              className="h-4 w-5 rounded bg-transparent border-0 cursor-pointer"
                            />
                          </label>

                          <label className="flex items-center justify-between rounded-lg bg-[#161620] border border-white/10 px-2 py-1 text-[10px] cursor-pointer">
                            <span className="text-zinc-300">Glow</span>
                            <input
                              type="color"
                              value={effHighlightColor}
                              onChange={(e) =>
                                applyClipOrStyle({ highlightColor: e.target.value }, true)
                              }
                              className="h-4 w-5 rounded bg-transparent border-0 cursor-pointer"
                            />
                          </label>
                        </div>

                        {activeStyle.behindSubject && (
                          <div className="flex items-center justify-between rounded-lg bg-[#161620] border border-white/10 px-2.5 py-1.5">
                            <span className="text-[11px] text-zinc-200">
                              Auto Subject Motion Track
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(activeStyle.autoSubjectMotion)}
                              onClick={() =>
                                onUpdateStyle({
                                  autoSubjectMotion: !activeStyle.autoSubjectMotion,
                                })
                              }
                              className={`relative inline-flex h-4.5 w-8 items-center rounded-full transition-colors cursor-pointer ${
                                activeStyle.autoSubjectMotion ? 'bg-cyan-500' : 'bg-zinc-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                  activeStyle.autoSubjectMotion
                                    ? 'translate-x-4'
                                    : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>
                        )}

                        {/* Editable Caption Lines */}
                        <div className="space-y-1.5 pt-1 border-t border-white/[0.07]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-white">
                              Edit Captions ({captions.length})
                            </span>
                            <div className="flex items-center gap-1.5">
                              {onApplyTemplateCaptions && (
                                <button
                                  type="button"
                                  onClick={() => onApplyTemplateCaptions(vt.sampleCaptions)}
                                  className="rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 px-2 py-0.5 text-[10px] font-medium text-cyan-200 cursor-pointer"
                                >
                                  {captions.length === 0
                                    ? 'Load Template Captions'
                                    : 'Reset Sample Lines'}
                                </button>
                              )}
                              {onAddCaption && (
                                <button
                                  type="button"
                                  onClick={onAddCaption}
                                  className="inline-flex items-center gap-0.5 rounded bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/35 px-1.5 py-0.5 text-[10px] font-medium text-violet-200 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  Add
                                </button>
                              )}
                            </div>
                          </div>

                          {captions.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-white/10 bg-black/25 p-2.5 text-center text-[11px] text-zinc-400 space-y-1.5">
                              <p>
                                No captions yet. Generate with AI or load starter captions to edit text here.
                              </p>
                              {onApplyTemplateCaptions && (
                                <button
                                  type="button"
                                  onClick={() => onApplyTemplateCaptions(vt.sampleCaptions)}
                                  className="rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 cursor-pointer"
                                >
                                  Load Starter Captions
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                              {captions.map((cap, idx) => {
                                const isActiveLine =
                                  currentTime >= cap.startTime && currentTime <= cap.endTime;
                                const isCapBehind =
                                  resolveEffectiveWordDepth(
                                    undefined,
                                    cap.depthLayer,
                                    activeStyle.behindSubject
                                  ) === 'behind';
                                return (
                                  <div
                                    key={cap.id}
                                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 ${
                                      isActiveLine
                                        ? 'border-cyan-400/70 bg-cyan-500/10'
                                        : 'border-white/10 bg-[#151520]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onSeekToTime?.(cap.startTime + 0.02)}
                                      title="Jump to this caption"
                                      className="text-[9px] font-mono-tabular text-cyan-300 hover:text-cyan-200 shrink-0 cursor-pointer"
                                    >
                                      #{idx + 1} {formatTimecode(cap.startTime)}
                                    </button>
                                    <input
                                      type="text"
                                      value={cap.text}
                                      onChange={(e) =>
                                        onUpdateCaptionText?.(cap.id, e.target.value, false)
                                      }
                                      placeholder="Edit caption text..."
                                      className="flex-1 min-w-0 bg-transparent text-[11px] text-white placeholder:text-zinc-500 focus:outline-none"
                                    />
                                    {onSetCaptionDepthLayer && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onSetCaptionDepthLayer(
                                            cap.id,
                                            isCapBehind ? 'front' : 'behind'
                                          )
                                        }
                                        title="Toggle ONLY this caption line between Behind Subject and In Front (Aage)"
                                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 cursor-pointer transition-colors ${
                                          isCapBehind
                                            ? 'bg-cyan-500/25 text-cyan-200 hover:bg-cyan-500/40'
                                            : 'bg-violet-500/25 text-violet-200 hover:bg-violet-500/40'
                                        }`}
                                      >
                                        {isCapBehind ? 'Peeche' : 'Aage'}
                                      </button>
                                    )}
                                    {onDeleteCaption && (
                                      <button
                                        type="button"
                                        title="Delete caption line"
                                        onClick={() => onDeleteCaption(cap.id)}
                                        className="text-zinc-500 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setSubTab('text')}
                            className="w-full rounded-lg bg-white/[0.04] hover:bg-white/[0.08] py-1.5 text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer"
                          >
                            Open Full Text Style & Fonts →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : subTab === 'templates' ? (
          <>
            {/* Segmented Switcher: Built-in | My Presets | Favorites */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#151520] border border-white/[0.07]">
              {TEMPLATE_GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setTemplateGroup(group)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    templateGroup === group
                      ? 'bg-white/[0.1] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>

            {/* Find a template + Save preset */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={templateSearch}
                  onChange={(e) => setTemplateSearch(e.target.value)}
                  placeholder="Find a template"
                  className="w-full rounded-lg bg-[#161620] border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsSavingTemplate((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#161620] hover:border-violet-400/50 hover:bg-violet-500/10 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-violet-400" />
                Save preset
              </button>
            </div>

            {isSavingTemplate && (
              <form
                onSubmit={handleSaveCustomTemplate}
                className="flex items-center gap-1.5 rounded-xl bg-[#161620] border border-violet-500/30 p-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="Preset name (e.g. My Reel Look)"
                  className="flex-1 min-w-0 rounded-lg bg-black/50 border border-white/10 px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-violet-600 hover:bg-violet-500 px-2.5 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap shrink-0"
                >
                  Save
                </button>
              </form>
            )}

            {/* Category filter strip when viewing Built-in */}
            {templateGroup === 'Built-in' && (
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTemplateCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      templateCategory === cat
                        ? 'bg-violet-600 text-white'
                        : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {/* Creator Showcase Template Cards (Wide Visual Cards) */}
            {filteredTemplates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-5 text-center text-xs text-zinc-400">
                {templateGroup === 'My Presets'
                  ? 'No saved presets yet. Customize your style in Text Style and click "Save preset".'
                  : 'No templates match your filter.'}
              </div>
            ) : (
              <div className="space-y-2.5 pb-2">
                {filteredTemplates.map((preset) => {
                  const isSelected = activeStyle.id === preset.id;
                  const isFav = favoriteIds.includes(preset.id);
                  const words = preset.previewSample.split(' ');
                  const highlightWord = words.length > 1 ? words[words.length - 1] : null;
                  const leadingText = highlightWord ? words.slice(0, -1).join(' ') : preset.previewSample;

                  return (
                    <div
                      key={preset.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectPreset({ ...preset })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectPreset({ ...preset });
                        }
                      }}
                      className={`group rounded-xl border p-2.5 transition-all cursor-pointer space-y-2 ${
                        isSelected
                          ? 'border-violet-400 bg-violet-500/12 shadow-sm shadow-violet-950/40'
                          : 'border-white/[0.08] bg-[#13131B] hover:border-white/20 hover:bg-[#171722]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="text-xs font-medium text-white truncate">
                            {preset.name}
                          </span>
                          <span className="text-[10px] text-zinc-500 truncate">
                            · {preset.category}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {preset.isCustom && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCustomTemplate(preset.id);
                              }}
                              title="Delete preset"
                              className="p-1 rounded text-zinc-500 hover:text-red-400 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavorite(preset.id);
                            }}
                            title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                            className={`p-1 rounded transition-colors ${
                              isFav
                                ? 'text-amber-400'
                                : 'text-zinc-500 hover:text-zinc-200'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Tall Visual Typography Showcase Stage */}
                      <div
                        className={`w-full rounded-lg border px-4 py-4 flex items-center justify-center overflow-hidden min-h-[78px] ${
                          ['#111827', '#0F172A', '#1E293B', '#000000'].includes(
                            preset.textColor.toUpperCase()
                          ) && !preset.backgroundEnabled
                            ? 'bg-[#F4EFEA] border-white/20'
                            : 'bg-[#07070B] border-white/[0.05]'
                        }`}
                      >
                        {preset.twoTierStyle ? (
                          (() => {
                            const sampleTokens = preset.previewSample
                              .split(' ')
                              .filter(Boolean)
                              .map((word) => ({ word }));
                            const { kickerWords, mainWords } = splitTwoTierWords(
                              sampleTokens,
                              preset.twoTierStyle
                            );
                            const isCozy = preset.twoTierStyle === 'serif-cursive-cozy';
                            const isAgencyLime = preset.twoTierStyle === 'agency-lime-stack';
                            const isPodcastAmber = preset.twoTierStyle === 'podcast-amber-italic';
                            return (
                              <div
                                className={`flex flex-col items-center text-center max-w-full ${
                                  isAgencyLime || isPodcastAmber ? '-space-y-0.5' : 'gap-0.5'
                                }`}
                              >
                                {kickerWords.length > 0 && (
                                  <span
                                    style={{
                                      fontFamily: preset.kickerFontFamily || preset.fontFamily,
                                      fontSize: isCozy ? '13px' : '11px',
                                      fontWeight: isPodcastAmber ? 500 : isCozy || isAgencyLime ? 600 : 800,
                                      fontStyle: isPodcastAmber ? 'italic' : 'normal',
                                      color: preset.kickerColor || '#FFFFFF',
                                      textTransform: preset.kickerUppercase ? 'uppercase' : 'none',
                                      letterSpacing: preset.kickerUppercase
                                        ? '0.07em'
                                        : isAgencyLime || isPodcastAmber
                                          ? '-0.02em'
                                          : '0',
                                      backgroundColor: preset.kickerBgColor || 'transparent',
                                      padding: preset.kickerBgColor ? '1px 7px' : undefined,
                                      borderRadius: preset.kickerBgColor ? '3px' : undefined,
                                      boxShadow:
                                        preset.twoTierStyle === 'red-badge-glow'
                                          ? '0 0 12px rgba(220,38,38,0.85)'
                                          : undefined,
                                    }}
                                  >
                                    {kickerWords.map((w) => w.word).join(' ')}
                                  </span>
                                )}
                                <span
                                  className="leading-none truncate max-w-full"
                                  style={{
                                    fontFamily: preset.fontFamily,
                                    fontSize: isCozy ? '20px' : '22px',
                                    fontWeight: preset.fontWeight,
                                    color: preset.textColor,
                                    textTransform: preset.uppercase ? 'uppercase' : 'none',
                                    letterSpacing: `${preset.letterSpacing}em`,
                                    ...(isPodcastAmber
                                      ? {
                                          backgroundImage:
                                            'linear-gradient(180deg, #FDE047 0%, #F59E0B 56%, #D97706 100%)',
                                          WebkitBackgroundClip: 'text',
                                          WebkitTextFillColor: 'transparent',
                                          filter:
                                            'drop-shadow(0 2px 8px rgba(0,0,0,0.85)) drop-shadow(0 0 10px rgba(245,158,11,0.4))',
                                        }
                                      : {
                                          textShadow: `0 2px ${Math.min(12, preset.shadowBlur)}px ${preset.shadowColor}`,
                                        }),
                                  }}
                                >
                                  {mainWords.map((w, idx) => {
                                    const isLastHighlight =
                                      !isPodcastAmber &&
                                      idx === mainWords.length - 1 &&
                                      mainWords.length > 1;
                                    const hasBox = Boolean(
                                      isLastHighlight && preset.highlightBoxEnabled
                                    );
                                    return (
                                      <span
                                        key={`${w.word}-${idx}`}
                                        style={{
                                          color: isLastHighlight
                                            ? preset.highlightColor
                                            : undefined,
                                          backgroundColor: hasBox
                                            ? preset.highlightBoxColor ?? '#7C3AED'
                                            : 'transparent',
                                          padding: hasBox ? '1px 6px' : undefined,
                                          borderRadius: hasBox ? '4px' : undefined,
                                          marginRight: idx < mainWords.length - 1 ? '0.24em' : 0,
                                        }}
                                      >
                                        {w.word}
                                      </span>
                                    );
                                  })}
                                </span>
                              </div>
                            );
                          })()
                        ) : (
                          <span
                            className="text-center leading-snug max-w-full"
                            style={{
                              fontFamily: preset.fontFamily,
                              fontSize: `${Math.min(18, Math.max(13, Math.round(preset.fontSize * 0.52)))}px`,
                              fontWeight: preset.fontWeight,
                              color: preset.textColor,
                              fontStyle: preset.italic ? 'italic' : 'normal',
                              textTransform: preset.uppercase ? 'uppercase' : 'none',
                              letterSpacing: `${preset.letterSpacing}em`,
                              backgroundColor: preset.backgroundEnabled
                                ? hexToRgba(preset.backgroundColor, preset.backgroundOpacity)
                                : 'transparent',
                              backgroundImage: preset.glassAccentColor
                                ? `radial-gradient(circle at 75% 50%, ${hexToRgba(preset.glassAccentColor, 0.25)}, transparent 70%)`
                                : undefined,
                              border: preset.glassAccentColor
                                ? `1px solid ${hexToRgba(preset.glassAccentColor, 0.45)}`
                                : undefined,
                              boxShadow: preset.glassAccentColor
                                ? `0 4px 16px ${hexToRgba(preset.glassAccentColor, 0.22)}`
                                : undefined,
                              padding: preset.backgroundEnabled ? '5px 12px' : undefined,
                              borderRadius: preset.backgroundEnabled
                                ? `${Math.min(12, preset.borderRadius)}px`
                                : undefined,
                              textShadow:
                                preset.outlineWidth > 0
                                  ? `0 2px ${Math.max(4, preset.shadowBlur)}px ${preset.shadowColor}`
                                  : preset.shadowBlur > 0
                                    ? `0 2px ${Math.min(10, preset.shadowBlur)}px ${preset.shadowColor}`
                                    : undefined,
                            }}
                          >
                            {highlightWord ? (
                              <>
                                {leadingText}{' '}
                                <span
                                  style={{
                                    color: preset.highlightColor,
                                    backgroundColor: preset.highlightBoxEnabled
                                      ? preset.highlightBoxColor ?? '#7C3AED'
                                      : 'transparent',
                                    padding: preset.highlightBoxEnabled ? '1px 6px' : undefined,
                                    borderRadius: preset.highlightBoxEnabled ? '4px' : undefined,
                                  }}
                                >
                                  {highlightWord}
                                </span>
                              </>
                            ) : (
                              preset.previewSample
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* Text Style Customizer Tab */
          <section className="space-y-4 pb-4">
            {/* Active Target Clip Indicator */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#14141F] px-2.5 py-1.5 text-[11px]">
              <span className="truncate text-zinc-200 font-medium">
                {isMultiSelected
                  ? `${effectiveSelectedIds.length} clips selected · edits apply independently`
                  : selectedCap
                    ? `Clip #${selectedCapIdx + 1}: “${selectedCap.text}”`
                    : 'Global Default (select a clip to edit independently)'}
              </span>
              {selectedCap && !isMultiSelected && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                    effSelectedLayer === 'behind'
                      ? 'bg-cyan-500/20 text-cyan-200'
                      : 'bg-violet-500/20 text-violet-200'
                  }`}
                >
                  {effSelectedLayer === 'behind' ? 'Behind' : 'In Front'}
                </span>
              )}
              {isMultiSelected && (
                <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase shrink-0 bg-amber-500/20 text-amber-200">
                  Multi
                </span>
              )}
            </div>

            {/* Font Family Browser */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Font Family ({allFonts.length}+ & Custom Upload)
                </span>
                <button
                  type="button"
                  onClick={() => setShowFontDrawer((s) => !s)}
                  className="text-[11px] font-medium text-violet-300 hover:text-violet-200"
                >
                  {showFontDrawer ? 'Close Library' : 'Browse All Fonts'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowFontDrawer((s) => !s)}
                className="w-full flex items-center justify-between rounded-lg bg-[#161620] border border-white/10 hover:border-violet-400/50 px-3 py-2 text-xs text-white transition-colors"
              >
                <span className="truncate" style={{ fontFamily: effFontFamily }}>
                  {currentFontLabel}
                </span>
                <Type className="w-3.5 h-3.5 text-zinc-400 shrink-0 ml-2" />
              </button>

              {showFontDrawer && (
                <div className="rounded-xl bg-[#12121A] border border-white/15 p-2.5 space-y-2.5 shadow-xl">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={fontSearch}
                      onChange={(e) => setFontSearch(e.target.value)}
                      placeholder="Search fonts (Poppins, Khand, Rozha, Teko...)"
                      className="w-full rounded-lg bg-black/50 border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                    />
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto pb-1">
                    {FONT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFontCategory(cat)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          fontCategory === cat
                            ? 'bg-violet-600 text-white'
                            : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                    {filteredFonts.map((f) => {
                      const isCurrent = effFontFamily === f.value;
                      const sampleGlyph =
                        f.category === 'Hindi (Devanagari)'
                          ? 'नमस्ते'
                          : f.category === 'Gujarati (ગુજરાતી)'
                            ? 'નમસ્તે'
                            : 'Abc';
                      return (
                        <button
                          key={f.label}
                          type="button"
                          onClick={() => {
                            applyFontChoice(f.value);
                            setShowFontDrawer(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            isCurrent
                              ? 'bg-violet-600/25 border border-violet-400/50 text-white'
                              : 'hover:bg-white/[0.06] text-zinc-200'
                          }`}
                        >
                          <span className="text-xs truncate font-medium" style={{ fontFamily: f.value }}>
                            {f.label}
                          </span>
                          <span
                            className="text-xs text-violet-300/90 shrink-0"
                            style={{ fontFamily: f.value }}
                          >
                            {sampleGlyph}
                          </span>
                        </button>
                      );
                    })}
                    {filteredFonts.length === 0 && (
                      <p className="text-[11px] text-zinc-400 text-center py-3">
                        No built-in match — load any Google Font or upload a .ttf/.otf file below.
                      </p>
                    )}
                  </div>

                  <form
                    onSubmit={handleApplyCustomGoogleFont}
                    className="pt-1.5 border-t border-white/10 flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={customFontInput}
                      onChange={(e) => setCustomFontInput(e.target.value)}
                      placeholder="Any Google Font (e.g. Fjalla One)"
                      className="flex-1 min-w-0 rounded-lg bg-black/50 border border-white/10 px-2.5 py-1.5 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-violet-600 hover:bg-violet-500 px-2.5 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap"
                    >
                      Load
                    </button>
                  </form>

                  <div className="pt-1 border-t border-white/10 space-y-1.5">
                    <input
                      ref={fontFileInputRef}
                      type="file"
                      accept=".ttf,.otf,.woff,.woff2"
                      className="hidden"
                      onChange={(e) => {
                        handleFontFileSelected(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fontFileInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/20 hover:border-violet-400/60 bg-white/[0.03] hover:bg-violet-500/10 py-1.5 px-2.5 text-[11px] font-medium text-zinc-200 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-violet-400" />
                      Upload Font File (.ttf, .otf, .woff2)
                    </button>
                    {fontUploadError && <p className="text-[11px] text-red-300">{fontUploadError}</p>}
                  </div>
                </div>
              )}
            </div>

            {/* Size & Weight */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Size</span>
                  <span className="font-mono-tabular text-zinc-400">{effFontSize}px</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={72}
                  value={effFontSize}
                  onPointerDown={() => onBeginCaptionEdit?.()}
                  onChange={(e) => applyClipOrStyle({ fontSize: Number(e.target.value) }, false)}
                  className="w-full accent-violet-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="font-weight" className="block text-xs text-zinc-300">
                  Weight
                </label>
                <select
                  id="font-weight"
                  value={effFontWeight}
                  onChange={(e) => applyClipOrStyle({ fontWeight: Number(e.target.value) }, true)}
                  className="w-full rounded-lg bg-[#161620] border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400"
                >
                  {[400, 500, 600, 700, 800, 900].map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Colors */}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex items-center justify-between rounded-lg bg-[#161620] border border-white/10 px-2.5 py-1.5 text-xs cursor-pointer">
                <span className="text-zinc-300">Text</span>
                <input
                  type="color"
                  value={effTextColor}
                  onChange={(e) => applyClipOrStyle({ textColor: e.target.value }, true)}
                  className="h-5 w-7 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg bg-[#161620] border border-white/10 px-2.5 py-1.5 text-xs cursor-pointer">
                <span className="text-zinc-300">Highlight</span>
                <input
                  type="color"
                  value={effHighlightColor}
                  onChange={(e) => applyClipOrStyle({ highlightColor: e.target.value }, true)}
                  className="h-5 w-7 rounded bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            {/* Position & Transform */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs text-zinc-300">Position</span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#161620] border border-white/10">
                  {(['top', 'center', 'bottom'] as CaptionPosition[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() =>
                        applyClipOrStyle(
                          {
                            verticalOffset: pos === 'top' ? 14 : pos === 'center' ? 50 : 85,
                          },
                          true,
                          { position: pos }
                        )
                      }
                      className={`py-1 rounded-md text-[11px] font-medium capitalize transition-colors ${
                        effPositionPreset === pos
                          ? 'bg-violet-600 text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs text-zinc-300">Transform</span>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#161620] border border-white/10">
                  <button
                    type="button"
                    onClick={() => applyClipOrStyle({ uppercase: !effUppercase }, true)}
                    className={`py-1 rounded-md text-[11px] font-medium transition-colors ${
                      effUppercase
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    AA
                  </button>
                  <button
                    type="button"
                    onClick={() => applyClipOrStyle({ italic: !effItalic }, true)}
                    className={`py-1 rounded-md text-[11px] italic font-medium transition-colors ${
                      effItalic
                        ? 'bg-violet-600 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Italic
                  </button>
                </div>
              </div>
            </div>

            {/* Independent X / Y (px), Scale, Rotation & Align */}
            <div className="rounded-xl bg-[#161620] border border-white/10 p-2.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">X (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={refW}
                    value={effPx.x}
                    onFocus={() => onBeginCaptionEdit?.()}
                    onChange={(e) => {
                      const nextX = Number(e.target.value);
                      if (!Number.isFinite(nextX)) return;
                      const pct = pxToOffsetPct(nextX, effPx.y, refW, refH);
                      applyClipOrStyle({ horizontalOffset: pct.horizontalOffset }, false);
                    }}
                    className="w-full rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-xs font-mono-tabular text-white focus:outline-none focus:border-violet-400"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Y (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={refH}
                    value={effPx.y}
                    onFocus={() => onBeginCaptionEdit?.()}
                    onChange={(e) => {
                      const nextY = Number(e.target.value);
                      if (!Number.isFinite(nextY)) return;
                      const pct = pxToOffsetPct(effPx.x, nextY, refW, refH);
                      applyClipOrStyle({ verticalOffset: pct.verticalOffset }, false);
                    }}
                    className="w-full rounded-lg bg-black/40 border border-white/10 px-2 py-1 text-xs font-mono-tabular text-white focus:outline-none focus:border-violet-400"
                  />
                </label>
              </div>

              {selectedCap && onUpdateCaptionTransform && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-400">Scale</span>
                      <span className="font-mono-tabular text-zinc-200">
                        {Math.round(effScale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={effScale}
                      onPointerDown={() => onBeginCaptionEdit?.()}
                      onChange={(e) =>
                        applyClipOrStyle({ scale: Number(e.target.value) }, false)
                      }
                      className="w-full accent-violet-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-400">Rotate</span>
                      <span className="font-mono-tabular text-zinc-200">{effRotation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-45}
                      max={45}
                      step={1}
                      value={effRotation}
                      onPointerDown={() => onBeginCaptionEdit?.()}
                      onChange={(e) =>
                        applyClipOrStyle({ rotation: Number(e.target.value) }, false)
                      }
                      className="w-full accent-violet-500"
                    />
                  </div>
                </div>
              )}

              {selectedCap && onUpdateCaptionTransform && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-400">Align</span>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-black/30 border border-white/10">
                    {(['left', 'center', 'right'] as CaptionTextAlign[]).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => applyClipOrStyle({ textAlign: align }, true)}
                        className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize transition-colors cursor-pointer ${
                          effAlign === align
                            ? 'bg-violet-600 text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Vertical Offset & Width */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Vertical Pos</span>
                  <span className="font-mono-tabular text-zinc-400">{effVert}%</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={96}
                  step={0.5}
                  value={effVert}
                  onPointerDown={() => onBeginCaptionEdit?.()}
                  onChange={(e) =>
                    applyClipOrStyle({ verticalOffset: Number(e.target.value) }, false)
                  }
                  className="w-full accent-violet-500"
                />
                <div className="flex items-center justify-between gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() => applyClipOrStyle({ verticalOffset: 14 }, true, { position: 'top' })}
                    className="flex-1 rounded bg-white/[0.04] hover:bg-white/[0.08] py-1 text-[10px] text-zinc-300"
                  >
                    Top (14%)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyClipOrStyle({ verticalOffset: 50 }, true, { position: 'center' })}
                    className="flex-1 rounded bg-white/[0.04] hover:bg-white/[0.08] py-1 text-[10px] text-zinc-300"
                  >
                    Center (50%)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyClipOrStyle({ verticalOffset: 85 }, true, { position: 'bottom' })}
                    className="flex-1 rounded bg-white/[0.04] hover:bg-white/[0.08] py-1 text-[10px] text-zinc-300"
                  >
                    Bottom (85%)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Box Width</span>
                  <span className="font-mono-tabular text-zinc-400">
                    {activeStyle.maxWidthPct ?? 92}%
                  </span>
                </div>
                <input
                  type="range"
                  min={55}
                  max={96}
                  value={activeStyle.maxWidthPct ?? 92}
                  onChange={(e) => onUpdateStyle({ maxWidthPct: Number(e.target.value) })}
                  className="w-full accent-violet-500"
                />

                <div className="flex items-center justify-between text-xs pt-2">
                  <span className="text-zinc-300">Horizontal Pos</span>
                  <button
                    type="button"
                    onClick={() => applyClipOrStyle({ horizontalOffset: 0 }, true)}
                    className="font-mono-tabular text-violet-300 hover:underline cursor-pointer"
                  >
                    {effHoriz === 0 ? 'Center (0%)' : `${effHoriz}%`}
                  </button>
                </div>
                <input
                  type="range"
                  min={-48}
                  max={48}
                  step={0.5}
                  value={effHoriz}
                  onPointerDown={() => onBeginCaptionEdit?.()}
                  onChange={(e) =>
                    applyClipOrStyle({ horizontalOffset: Number(e.target.value) }, false)
                  }
                  className="w-full accent-violet-500"
                />
              </div>
            </div>

            {/* Animation */}
            <div className="space-y-1.5">
              <label htmlFor="anim-select" className="block text-xs font-medium text-zinc-300">
                Animation
              </label>
              <select
                id="anim-select"
                value={effAnimation}
                onChange={(e) =>
                  applyClipOrStyle({ animation: e.target.value as CaptionAnimation }, true)
                }
                className="w-full rounded-lg bg-[#161620] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
              >
                {ANIMATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Outline & Shadow */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Outline</span>
                  <span className="font-mono-tabular text-zinc-400">{activeStyle.outlineWidth}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.5}
                  value={activeStyle.outlineWidth}
                  onChange={(e) => onUpdateStyle({ outlineWidth: Number(e.target.value) })}
                  className="w-full accent-violet-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300">Shadow Blur</span>
                  <span className="font-mono-tabular text-zinc-400">{activeStyle.shadowBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30}
                  value={activeStyle.shadowBlur}
                  onChange={(e) => onUpdateStyle({ shadowBlur: Number(e.target.value) })}
                  className="w-full accent-violet-500"
                />
              </div>
            </div>

            {/* Line Spacing */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-300">Line Spacing</span>
                <span className="font-mono-tabular text-zinc-400">{activeStyle.lineHeight.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={1.8}
                step={0.05}
                value={activeStyle.lineHeight}
                onChange={(e) => onUpdateStyle({ lineHeight: Number(e.target.value) })}
                className="w-full accent-violet-500"
              />
            </div>

            {/* Active Word Highlight Box */}
            <div className="rounded-xl bg-[#161620] border border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="block text-xs font-medium text-zinc-200">Active Word Box</span>
                  <span className="text-[10px] text-zinc-400">Pill highlight behind spoken word</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(activeStyle.highlightBoxEnabled)}
                  onClick={() =>
                    onUpdateStyle({
                      highlightBoxEnabled: !activeStyle.highlightBoxEnabled,
                      highlightBoxColor: activeStyle.highlightBoxColor || '#7C3AED',
                    })
                  }
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                    activeStyle.highlightBoxEnabled ? 'bg-violet-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      activeStyle.highlightBoxEnabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {activeStyle.highlightBoxEnabled && (
                <label className="flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-1.5 text-xs cursor-pointer">
                  <span className="text-zinc-400">Word Box Color</span>
                  <input
                    type="color"
                    value={activeStyle.highlightBoxColor ?? '#7C3AED'}
                    onChange={(e) => onUpdateStyle({ highlightBoxColor: e.target.value })}
                    className="h-5 w-7 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
              )}
            </div>

            {/* Text Sound Effects (SFX) */}
            <div className="rounded-xl bg-[#161620] border border-white/10 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AudioLines className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-xs font-medium text-zinc-200 truncate">
                    Text Sound Effects
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resumeSharedSfxContext();
                    const kind = resolveSfxForCaption(activeStyle.previewSample, {
                      ...activeStyle,
                      sfxPreset: activeStyle.sfxPreset === 'none' ? 'auto' : activeStyle.sfxPreset,
                    });
                    playCaptionSfx(kind, activeStyle.sfxVolume ?? 0.65, false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 px-2 py-1 text-[11px] font-medium text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3 h-3" />
                  Test Sound
                </button>
              </div>

              <div className="space-y-1">
                <label htmlFor="sfx-preset-select" className="block text-[11px] text-zinc-400">
                  Sound Style
                </label>
                <select
                  id="sfx-preset-select"
                  value={activeStyle.sfxPreset ?? 'auto'}
                  onChange={(e) => {
                    const next = e.target.value as CaptionSfxPreset;
                    onUpdateStyle({ sfxPreset: next });
                    if (next !== 'none') {
                      resumeSharedSfxContext();
                      const kind = resolveSfxForCaption(activeStyle.previewSample, {
                        ...activeStyle,
                        sfxPreset: next,
                      });
                      playCaptionSfx(kind, activeStyle.sfxVolume ?? 0.65, false);
                    }
                  }}
                  className="w-full rounded-lg bg-[#0E0E15] border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                >
                  {SFX_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {activeStyle.sfxPreset !== 'none' && (
                <>
                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    <div className="space-y-1">
                      <span className="block text-[11px] text-zinc-400">Trigger</span>
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0E0E15] border border-white/10">
                        {(['line', 'word'] as CaptionSfxTrigger[]).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onUpdateStyle({ sfxTrigger: mode })}
                            className={`py-1 rounded-md text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                              (activeStyle.sfxTrigger ?? 'line') === mode
                                ? 'bg-emerald-600 text-white'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {mode === 'line' ? 'Per Line' : 'Per Word'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>Volume</span>
                        <span className="font-mono-tabular">
                          {Math.round((activeStyle.sfxVolume ?? 0.65) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={activeStyle.sfxVolume ?? 0.65}
                        onChange={(e) => onUpdateStyle({ sfxVolume: Number(e.target.value) })}
                        className="w-full accent-emerald-500"
                      />
                    </div>
                  </div>

                  <p className="text-[10px] text-zinc-400 leading-relaxed">
                    {(activeStyle.sfxPreset ?? 'auto') === 'auto'
                      ? `Smart match active: adapts to spoken text + video style — preview sound for this template is ${getSfxLabel(
                          resolveSfxForCaption(activeStyle.previewSample, activeStyle)
                        )}.`
                      : SFX_PRESET_OPTIONS.find((o) => o.value === activeStyle.sfxPreset)?.hint}
                  </p>
                </>
              )}

              {/* 1-Click Context-Matched SFX & Creator Sound Library Accordion */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                {onVaryAllSfx && (
                  <button
                    type="button"
                    onClick={() => {
                      resumeSharedSfxContext();
                      onVaryAllSfx();
                      playSoundEffect('notification-bell');
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 py-2 px-3 text-xs font-semibold text-emerald-200 transition-colors cursor-pointer shadow-sm"
                  >
                    <span>✨</span>
                    <span>Auto-Match SFX to Text &amp; Video</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowSfxLibrary((s) => !s)}
                  className="w-full flex items-center justify-between rounded-lg bg-[#0E0E15] border border-white/10 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <span>🎧</span>
                    <span>{SOUND_EFFECT_ASSETS.length} Free Creator Sound Library</span>
                  </span>
                  <span className="text-[11px] text-emerald-400 font-medium">
                    {showSfxLibrary ? 'Hide' : 'Show All'}
                  </span>
                </button>

                {showSfxLibrary && (
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {(
                      [
                        'Money & Wins',
                        'Impacts',
                        'Clicks & Tech',
                        'Alerts & Chimes',
                        'Reels & Pop',
                        'Transitions',
                      ] as const
                    ).map((cat) => {
                      const items = SOUND_EFFECT_ASSETS.filter((a) => a.category === cat);
                      if (items.length === 0) return null;
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            {cat}
                          </div>
                          <div className="grid grid-cols-1 gap-1">
                            {items.map((sound) => {
                              const isSelected = activeStyle.sfxPreset === sound.id;
                              return (
                                <div
                                  key={sound.id}
                                  className={`flex items-center justify-between gap-1.5 p-1.5 rounded-lg border transition-colors ${
                                    isSelected
                                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                                      : 'border-white/5 bg-[#0E0E15] text-zinc-300 hover:border-white/15'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-sm shrink-0">{sound.icon}</span>
                                    <div className="min-w-0">
                                      <div className="text-[11px] font-medium truncate">
                                        {sound.label}
                                      </div>
                                      <div className="text-[9px] text-zinc-400 truncate">
                                        {sound.hint}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      title={`Audition ${sound.label}`}
                                      onClick={() => {
                                        resumeSharedSfxContext();
                                        playSoundEffect(sound.id);
                                      }}
                                      className="p-1 rounded bg-white/5 hover:bg-emerald-500/20 text-zinc-300 hover:text-emerald-300 transition-colors cursor-pointer"
                                    >
                                      <Volume2 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Set this sound as the style default"
                                      onClick={() => {
                                        resumeSharedSfxContext();
                                        onUpdateStyle({ sfxPreset: sound.id as CaptionSfxPreset });
                                        playSoundEffect(sound.id);
                                      }}
                                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-500 text-white'
                                          : 'bg-white/10 hover:bg-white/20 text-zinc-200'
                                      }`}
                                    >
                                      {isSelected ? 'Active' : 'Use'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Behind Subject (AI 3D Depth Mask) */}
            <div className="rounded-xl bg-[#161620] border border-cyan-500/25 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-cyan-500/15 text-cyan-300 flex items-center justify-center shrink-0">
                    <Layers className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-white">
                      All Captions Behind (Global)
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      Moves every caption behind speaker (use Clip/Timeline for 1)
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(activeStyle.behindSubject)}
                  onClick={() => {
                    const next = !activeStyle.behindSubject;
                    if (onApplyDepthToAll) {
                      onApplyDepthToAll(next ? 'behind' : 'front');
                    } else {
                      onUpdateStyle({
                        behindSubject: next,
                        ...(next
                          ? {
                              autoSubjectMotion: true,
                              animation: 'behind-emerge',
                              ...(activeStyle.fontSize < 38
                                ? { fontSize: 48, backgroundEnabled: false }
                                : {}),
                            }
                          : {}),
                      });
                    }
                  }}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 cursor-pointer ${
                    activeStyle.behindSubject ? 'bg-cyan-500' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      activeStyle.behindSubject ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {onSetCaptionDepthLayer && (() => {
                const selectedCap =
                  (selectedCaptionId
                    ? captions.find((c) => c.id === selectedCaptionId)
                    : undefined) ??
                  captions.find((c) => currentTime >= c.startTime && currentTime <= c.endTime) ??
                  null;
                if (!selectedCap) return null;
                const selIdx = captions.findIndex((c) => c.id === selectedCap.id);
                const selBehind =
                  resolveEffectiveWordDepth(
                    undefined,
                    selectedCap.depthLayer,
                    activeStyle.behindSubject
                  ) === 'behind';
                return (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-black/30 border border-white/10 px-2.5 py-2">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-medium text-white truncate">
                        {isMultiSelected
                          ? `${effectiveSelectedIds.length} Selected Clips`
                          : `Selected Clip #${selIdx + 1}`}
                      </span>
                      <span className="block text-[10px] text-zinc-400 truncate">
                        {isMultiSelected
                          ? 'Applies layer only; keeps each X/Y'
                          : `“${selectedCap.text}”`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (isMultiSelected && onBatchSetCaptionDepthLayer) {
                            onBatchSetCaptionDepthLayer(effectiveSelectedIds, 'behind');
                          } else {
                            onSetCaptionDepthLayer(selectedCap.id, 'behind');
                          }
                        }}
                        className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                          !isMultiSelected && selBehind
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-white/5 hover:bg-cyan-500/20 text-cyan-200'
                        }`}
                      >
                        Behind
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isMultiSelected && onBatchSetCaptionDepthLayer) {
                            onBatchSetCaptionDepthLayer(effectiveSelectedIds, 'front');
                          } else {
                            onSetCaptionDepthLayer(selectedCap.id, 'front');
                          }
                        }}
                        className={`rounded px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                          !isMultiSelected && !selBehind
                            ? 'bg-violet-600 text-white'
                            : 'bg-white/5 hover:bg-violet-500/20 text-violet-200'
                        }`}
                      >
                        In Front
                      </button>
                    </div>
                  </div>
                );
              })()}

              {(activeStyle.behindSubject ||
                captions.some(
                  (c) =>
                    c.depthLayer === 'behind' ||
                    c.words.some((w) => w.depthLayer === 'behind')
                )) && (
                <div className="space-y-3 pt-2 border-t border-white/[0.07]">
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-2.5 py-2">
                    <div>
                      <span className="block text-[11px] font-medium text-cyan-200">
                        Auto Subject Motion Track
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        Follows speaker movement smoothly
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(activeStyle.autoSubjectMotion)}
                      onClick={() =>
                        onUpdateStyle({ autoSubjectMotion: !activeStyle.autoSubjectMotion })
                      }
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 cursor-pointer ${
                        activeStyle.autoSubjectMotion ? 'bg-cyan-500' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          activeStyle.autoSubjectMotion ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>Cutout Strictness</span>
                        <span className="font-mono-tabular">
                          {Math.round((activeStyle.subjectMaskThreshold ?? 0.48) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={0.75}
                        step={0.02}
                        value={activeStyle.subjectMaskThreshold ?? 0.48}
                        onChange={(e) =>
                          onUpdateStyle({ subjectMaskThreshold: Number(e.target.value) })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>Edge Feather</span>
                        <span className="font-mono-tabular">
                          {(activeStyle.subjectMaskSoftness ?? 1.5).toFixed(1)}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={4}
                        step={0.5}
                        value={activeStyle.subjectMaskSoftness ?? 1.5}
                        onChange={(e) =>
                          onUpdateStyle({ subjectMaskSoftness: Number(e.target.value) })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Background Box */}
            <div className="rounded-xl bg-[#161620] border border-white/10 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-200">Background Box</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={activeStyle.backgroundEnabled}
                  onClick={() =>
                    onUpdateStyle({ backgroundEnabled: !activeStyle.backgroundEnabled })
                  }
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    activeStyle.backgroundEnabled ? 'bg-violet-600' : 'bg-zinc-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      activeStyle.backgroundEnabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {activeStyle.backgroundEnabled && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-1.5 text-xs cursor-pointer">
                    <span className="text-zinc-400">Fill</span>
                    <input
                      type="color"
                      value={activeStyle.backgroundColor}
                      onChange={(e) => onUpdateStyle({ backgroundColor: e.target.value })}
                      className="h-5 w-7 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </label>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Opacity</span>
                      <span className="font-mono-tabular">
                        {Math.round(activeStyle.backgroundOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={activeStyle.backgroundOpacity}
                      onChange={(e) => onUpdateStyle({ backgroundOpacity: Number(e.target.value) })}
                      className="w-full accent-violet-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
