import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Scissors,
  Merge,
  Trash2,
  Search,
  RotateCcw,
  Captions,
  Sparkles,
  Clock,
  ChevronDown,
  Languages,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Play,
  Shuffle,
  Check,
  Layers,
} from 'lucide-react';
import type {
  CaptionDepthLayer,
  CaptionSegment,
  CaptionStyleConfig,
  CaptionWord,
  SfxVideoContext,
  TargetLanguage,
} from '../types/caption';
import { formatTimecode, resolveEffectiveWordDepth } from '../utils/formatters';
import {
  SOUND_EFFECT_ASSETS,
  getSfxIcon,
  getSfxLabel,
  playSoundEffect,
  resolveSfxForCaptionSegment,
  resumeSharedSfxContext,
} from '../utils/soundEffects';

interface CaptionEditorListProps {
  captions: CaptionSegment[];
  selectedCaptionId: string | null;
  currentTime: number;
  isGenerating?: boolean;
  isTranslating?: boolean;
  onSelectCaption: (id: string, seekTime?: number) => void;
  onBeginTextEdit?: () => void;
  onUpdateText: (id: string, text: string, recordHistory?: boolean) => void;
  onUpdateTiming: (id: string, startTime: number, endTime: number) => void;
  onSplitCaption: (id: string) => void;
  onMergeWithNext: (id: string) => void;
  onDeleteCaption: (id: string) => void;
  onAddCaption: () => void;
  onOpenPrepareModal?: () => void;
  onTranslateQuick?: (target: TargetLanguage) => void;
  onShiftAll?: (delta: number) => void;
  onUpdateCaptionSfx?: (id: string, sfx: string) => void;
  onVaryAllSfx?: () => void;
  onInjectEmojis?: () => void;
  globalBehindSubject?: boolean;
  activeStyle?: CaptionStyleConfig;
  videoContext?: SfxVideoContext;
  onSetCaptionDepthLayer?: (id: string, layer: CaptionDepthLayer) => void;
  onSetWordDepthLayer?: (id: string, wordIndex: number, layer: CaptionDepthLayer) => void;
  onLoadTestCaptions?: () => void;
}

export const CaptionEditorList: React.FC<CaptionEditorListProps> = ({
  captions,
  selectedCaptionId,
  currentTime,
  isTranslating,
  onSelectCaption,
  onBeginTextEdit,
  onUpdateText,
  onUpdateTiming,
  onSplitCaption,
  onMergeWithNext,
  onDeleteCaption,
  onAddCaption,
  onOpenPrepareModal,
  onTranslateQuick,
  onShiftAll,
  onUpdateCaptionSfx,
  onVaryAllSfx,
  onInjectEmojis,
  globalBehindSubject = false,
  activeStyle,
  videoContext,
  onSetCaptionDepthLayer,
  onSetWordDepthLayer,
  onLoadTestCaptions,
}) => {
  const [query, setQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [expandedTimingId, setExpandedTimingId] = useState<string | null>(null);
  const [activeSfxPopoverId, setActiveSfxPopoverId] = useState<string | null>(null);
  const [previewingSfxId, setPreviewingSfxId] = useState<string | null>(null);
  const [editingWord, setEditingWord] = useState<{
    capId: string;
    idx: number;
    draft: string;
  } | null>(null);

  // IME-safe composition buffer so Hindi/Gujarati keyboards never drop glyphs
  const [composingId, setComposingId] = useState<string | null>(null);
  const [compositionDraft, setCompositionDraft] = useState('');
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (!selectedCaptionId) return;
    const el = rowRefs.current.get(selectedCaptionId);
    const container = listScrollRef.current;
    if (!el || !container) return;
    const elRect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const relTop = elRect.top - containerRect.top + container.scrollTop;
    const relBottom = relTop + elRect.height;
    const viewTop = container.scrollTop;
    const viewBottom = viewTop + container.clientHeight;
    if (relTop < viewTop) {
      container.scrollTo({ top: Math.max(0, relTop - 8), behavior: 'smooth' });
    } else if (relBottom > viewBottom) {
      container.scrollTo({ top: Math.max(0, relBottom - container.clientHeight + 8), behavior: 'smooth' });
    }
  }, [selectedCaptionId]);

  const filtered = query.trim()
    ? captions.filter(
        (c) =>
          c.text.toLowerCase().includes(query.toLowerCase()) ||
          c.originalText.toLowerCase().includes(query.toLowerCase())
      )
    : captions;

  const commitWordChipEdit = () => {
    if (!editingWord) return;
    const cap = captions.find((c) => c.id === editingWord.capId);
    if (cap) {
      const words = cap.text.trim().split(/\s+/).filter(Boolean);
      const next = editingWord.draft.trim();
      if (next && words[editingWord.idx] !== undefined) {
        words[editingWord.idx] = next;
        onUpdateText(cap.id, words.join(' '), true);
      }
    }
    setEditingWord(null);
  };

  return (
    <div className="flex flex-col h-full bg-[#0C0C12]">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/[0.07] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base font-semibold text-white tracking-tight">Captions</h2>
            {captions.length > 0 && (
              <span className="text-xs font-mono-tabular text-zinc-500">
                {captions.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 relative">
            <button
              type="button"
              onClick={onAddCaption}
              title="Add new caption line at playhead"
              className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] px-2 py-1.5 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-violet-400" />
              Add
            </button>

            <button
              type="button"
              onClick={() => setShowSearch((s) => !s)}
              title="Search captions"
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                showSearch
                  ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowToolsMenu((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#161620] hover:border-violet-400/40 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Tools</span>
              <ChevronDown className="w-3 h-3 text-zinc-400" />
            </button>

            {showToolsMenu && (
              <div className="absolute right-0 top-10 z-30 w-56 rounded-xl bg-[#151520] border border-white/15 p-1.5 shadow-2xl space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onAddCaption();
                    setShowToolsMenu(false);
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-200 hover:bg-white/[0.08] text-left"
                >
                  <Plus className="w-3.5 h-3.5 text-violet-400" />
                  Add Caption at Playhead
                </button>
                {onOpenPrepareModal && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenPrepareModal();
                      setShowToolsMenu(false);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-zinc-200 hover:bg-white/[0.08] text-left"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                    AI Generate / Import .srt
                  </button>
                )}
                {onTranslateQuick && captions.length > 0 && (
                  <>
                    <div className="h-px bg-white/10 my-1" />
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Quick Translate
                    </div>
                    {(
                      [
                        { id: 'hinglish', label: 'Translate to Hinglish' },
                        { id: 'hindi', label: 'Translate to Hindi' },
                        { id: 'english', label: 'Translate to English' },
                        { id: 'gujarati', label: 'Translate to Gujarati' },
                      ] as const
                    ).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        disabled={isTranslating}
                        onClick={() => {
                          onTranslateQuick(lang.id);
                          setShowToolsMenu(false);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.08] text-left disabled:opacity-50"
                      >
                        <Languages className="w-3.5 h-3.5 text-blue-400" />
                        {lang.label}
                      </button>
                    ))}
                  </>
                )}
                {onShiftAll && captions.length > 0 && (
                  <>
                    <div className="h-px bg-white/10 my-1" />
                    <div className="flex items-center justify-between px-2 py-1 gap-1">
                      <button
                        type="button"
                        onClick={() => onShiftAll(-0.25)}
                        className="flex-1 rounded bg-white/[0.06] hover:bg-white/[0.12] py-1 text-[11px] font-mono-tabular text-zinc-200"
                      >
                        -0.25s All
                      </button>
                      <button
                        type="button"
                        onClick={() => onShiftAll(0.25)}
                        className="flex-1 rounded bg-white/[0.06] hover:bg-white/[0.12] py-1 text-[11px] font-mono-tabular text-zinc-200"
                      >
                        +0.25s All
                      </button>
                    </div>
                  </>
                )}
                {onVaryAllSfx && captions.length > 0 && (
                  <>
                    <div className="h-px bg-white/10 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        resumeSharedSfxContext();
                        onVaryAllSfx();
                        setShowToolsMenu(false);
                        playSoundEffect('game-bonus');
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-emerald-300 hover:bg-emerald-500/15 text-left font-medium cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Auto-Vary All SFX (17 Sounds)</span>
                    </button>
                  </>
                )}
                {onInjectEmojis && captions.length > 0 && (
                  <>
                    <div className="h-px bg-white/10 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        onInjectEmojis();
                        setShowToolsMenu(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-amber-300 hover:bg-amber-500/15 text-left font-medium cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>✨ Add Smart Emojis to All Lines</span>
                    </button>
                  </>
                )}
                {onLoadTestCaptions && (
                  <>
                    <div className="h-px bg-white/10 my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTestCaptions();
                        setShowToolsMenu(false);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-cyan-300 hover:bg-cyan-500/15 text-left font-medium cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Load 3 Test Captions (Behind & In Front)</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {showSearch && captions.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Hindi, Hinglish, English, Gujarati..."
              className="w-full rounded-lg bg-[#161620] border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
            />
          </div>
        )}
      </div>

      {/* Numbered Clean Caption Lines */}
      <div ref={listScrollRef} className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
        {captions.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-14 px-6 space-y-3.5">
            <div className="h-11 w-11 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-zinc-400">
              <Captions className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-zinc-200">No captions generated yet</p>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-xs">
                Generate AI captions from your video audio or add your first line manually.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onOpenPrepareModal && (
                <button
                  type="button"
                  onClick={onOpenPrepareModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Captions
                </button>
              )}
              <button
                type="button"
                onClick={onAddCaption}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-2 text-xs font-medium text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Manual Line
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-zinc-400 text-center py-8">
            No captions match "{query}".
          </p>
        ) : (
          filtered.map((cap, index) => {
            const isSelected = selectedCaptionId === cap.id;
            const isCurrent = currentTime >= cap.startTime && currentTime <= cap.endTime;
            const globalIdx = captions.findIndex((c) => c.id === cap.id);
            const hasNext = globalIdx >= 0 && globalIdx < captions.length - 1;
            const showTiming = expandedTimingId === cap.id;
            const lineWords = cap.text.trim().split(/\s+/).filter(Boolean);
            const displayValue = composingId === cap.id ? compositionDraft : cap.text;

            return (
              <div
                key={cap.id}
                ref={(node) => {
                  if (node) rowRefs.current.set(cap.id, node);
                  else rowRefs.current.delete(cap.id);
                }}
                data-caption-editor-id={cap.id}
                data-selected={isSelected ? 'true' : 'false'}
                onClick={() => onSelectCaption(cap.id, cap.startTime)}
                className={`group px-3.5 py-3 transition-colors cursor-pointer space-y-2 ${
                  isSelected
                    ? 'bg-violet-500/12'
                    : isCurrent
                      ? 'bg-blue-500/[0.07]'
                      : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {/* Line Number Badge */}
                  <span
                    className={`mt-1.5 inline-flex h-5 min-w-[22px] items-center justify-center rounded px-1 text-[11px] font-mono-tabular shrink-0 ${
                      isCurrent
                        ? 'bg-violet-600 text-white font-semibold'
                        : isSelected
                          ? 'bg-white/15 text-white'
                          : 'bg-white/[0.06] text-zinc-400'
                    }`}
                  >
                    {index + 1}
                  </span>

                  {/* IME-Safe Direct Editable Textarea */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <textarea
                      rows={Math.min(4, Math.max(1, Math.ceil(displayValue.length / 32)))}
                      value={displayValue}
                      onFocus={() => {
                        onBeginTextEdit?.();
                        if (selectedCaptionId !== cap.id) {
                          onSelectCaption(cap.id, cap.startTime);
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (selectedCaptionId !== cap.id) {
                          onSelectCaption(cap.id, cap.startTime);
                        }
                      }}
                      onCompositionStart={() => {
                        setComposingId(cap.id);
                        setCompositionDraft(cap.text);
                      }}
                      onCompositionEnd={(e) => {
                        const finalText = e.currentTarget.value;
                        setComposingId(null);
                        setCompositionDraft('');
                        onUpdateText(cap.id, finalText, false);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (composingId === cap.id) {
                          setCompositionDraft(val);
                        } else {
                          onUpdateText(cap.id, val, false);
                        }
                      }}
                      placeholder="Type Hindi, Hinglish, English, or Gujarati..."
                      className="w-full rounded-lg border border-transparent hover:border-white/15 focus:border-violet-400 bg-transparent focus:bg-[#14141F] px-2 py-1 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none resize-none leading-snug transition-colors"
                    />

                    {cap.secondaryText && (
                      <p className="text-xs text-blue-200/80 px-2">{cap.secondaryText}</p>
                    )}

                    {/* Caption Sound Effect Chip + Per-Line Behind/Front Depth Layer Toggle */}
                    <div className="relative pt-1 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        title={`Sound effect: ${getSfxLabel(cap.sfx || 'auto')}. Click to audition or change.`}
                        onClick={(e) => {
                          e.stopPropagation();
                          resumeSharedSfxContext();
                          setActiveSfxPopoverId((curr) => (curr === cap.id ? null : cap.id));
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                          cap.sfx === 'none'
                            ? 'border-white/10 bg-white/[0.02] text-zinc-500 hover:text-zinc-300'
                            : cap.sfx && cap.sfx !== 'auto'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white hover:bg-white/[0.08]'
                        }`}
                      >
                        <span className="text-xs">{getSfxIcon(cap.sfx)}</span>
                        <span className="max-w-[120px] truncate">{getSfxLabel(cap.sfx || 'auto')}</span>
                        <ChevronDown className="w-3 h-3 text-zinc-400" />
                      </button>

                      {/* Small Quick Audition Button */}
                      {cap.sfx !== 'none' && (
                        <button
                          type="button"
                          title="Audition this caption's sound effect"
                          onClick={(e) => {
                            e.stopPropagation();
                            resumeSharedSfxContext();
                            const targetSfx =
                              activeStyle && (!cap.sfx || cap.sfx === 'auto' || cap.sfx === 'diverse')
                                ? resolveSfxForCaptionSegment(cap, activeStyle, index, videoContext)
                                : cap.sfx || 'fast-whoosh';
                            playSoundEffect(targetSfx, activeStyle?.sfxVolume ?? 0.65);
                            setPreviewingSfxId(cap.id);
                            setTimeout(() => setPreviewingSfxId(null), 300);
                          }}
                          className={`p-1 rounded text-zinc-400 hover:text-emerald-300 hover:bg-emerald-500/10 transition-colors cursor-pointer ${
                            previewingSfxId === cap.id ? 'text-emerald-400 scale-110' : ''
                          }`}
                        >
                          <Volume2 className="w-3 h-3" />
                        </button>
                      )}

                      {onSetCaptionDepthLayer && (() => {
                        const segWords: CaptionWord[] =
                          cap.words.length > 0
                            ? cap.words
                            : lineWords.map((word) => ({
                                word,
                                startTime: cap.startTime,
                                endTime: cap.endTime,
                              }));
                        const anyB = segWords.some(
                          (w) =>
                            resolveEffectiveWordDepth(
                              w.depthLayer,
                              cap.depthLayer,
                              globalBehindSubject
                            ) === 'behind'
                        );
                        const anyF = segWords.some(
                          (w) =>
                            resolveEffectiveWordDepth(
                              w.depthLayer,
                              cap.depthLayer,
                              globalBehindSubject
                            ) === 'front'
                        );
                        const isMixed = anyB && anyF;
                        const nextLayer: CaptionDepthLayer = anyB && !anyF ? 'front' : 'behind';

                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSetCaptionDepthLayer(cap.id, nextLayer);
                            }}
                            title="Toggle whole line between Behind Subject and In Front (Aage)"
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold border transition-colors cursor-pointer ${
                              isMixed
                                ? 'border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 to-violet-500/20 text-cyan-100'
                                : anyB
                                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30'
                                  : 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                            }`}
                          >
                            <Layers className="w-2.5 h-2.5" />
                            {isMixed ? 'Behind + Front' : anyB ? 'Behind' : 'In Front'}
                          </button>
                        );
                      })()}

                      {/* Interactive SFX Selection Popover */}
                      {activeSfxPopoverId === cap.id && (
                        <>
                          <div
                            className="fixed inset-0 z-40"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveSfxPopoverId(null);
                            }}
                          />
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute left-0 top-8 z-50 w-72 max-h-80 overflow-y-auto rounded-xl bg-[#14141F] border border-white/20 p-2.5 shadow-2xl space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between pb-1 border-b border-white/10 text-zinc-300 font-medium">
                              <span>Caption Sound Effect</span>
                              <span className="text-[10px] text-zinc-500 font-mono-tabular">Line #{index + 1}</span>
                            </div>

                            {/* Preset Options */}
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateCaptionSfx?.(cap.id, 'auto');
                                  setActiveSfxPopoverId(null);
                                }}
                                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                  !cap.sfx || cap.sfx === 'auto'
                                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                              >
                                <span>✨</span>
                                <div className="truncate">
                                  <div className="font-medium text-[11px]">Auto (Smart)</div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateCaptionSfx?.(cap.id, 'none');
                                  setActiveSfxPopoverId(null);
                                }}
                                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                  cap.sfx === 'none'
                                    ? 'border-red-500/60 bg-red-500/20 text-red-200'
                                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
                                }`}
                              >
                                <span>🔇</span>
                                <div className="truncate">
                                  <div className="font-medium text-[11px]">Off (Mute)</div>
                                </div>
                              </button>
                            </div>

                            {/* Grouped Authentic Creator Sounds */}
                            {(
                              [
                                'Money & Wins',
                                'Impacts',
                                'Clicks & Tech',
                                'Alerts & Chimes',
                                'Reels & Pop',
                                'Transitions',
                              ] as const
                            ).map((category) => {
                              const categorySounds = SOUND_EFFECT_ASSETS.filter((a) => a.category === category);
                              if (categorySounds.length === 0) return null;
                              return (
                                <div key={category} className="space-y-1 pt-1">
                                  <div className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider px-1">
                                    {category}
                                  </div>
                                  <div className="space-y-0.5">
                                    {categorySounds.map((asset) => {
                                      const isChosen = cap.sfx === asset.id;
                                      return (
                                        <div
                                          key={asset.id}
                                          className={`flex items-center justify-between gap-1 px-2 py-1 rounded-lg transition-colors ${
                                            isChosen
                                              ? 'bg-emerald-500/20 text-emerald-200'
                                              : 'hover:bg-white/[0.08] text-zinc-300'
                                          }`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              resumeSharedSfxContext();
                                              onUpdateCaptionSfx?.(cap.id, asset.id);
                                              playSoundEffect(asset.id);
                                              setActiveSfxPopoverId(null);
                                            }}
                                            className="flex-1 flex items-center gap-1.5 text-left truncate cursor-pointer"
                                          >
                                            <span className="text-xs shrink-0">{asset.icon}</span>
                                            <span className="truncate text-[11px] font-medium">{asset.label}</span>
                                            {isChosen && <Check className="w-3 h-3 text-emerald-400 ml-auto shrink-0" />}
                                          </button>
                                          <button
                                            type="button"
                                            title={`Audition ${asset.label}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              resumeSharedSfxContext();
                                              playSoundEffect(asset.id);
                                            }}
                                            className="p-1 rounded text-zinc-400 hover:text-emerald-300 hover:bg-emerald-500/20 transition-colors shrink-0 cursor-pointer"
                                          >
                                            <Play className="w-2.5 h-2.5 fill-current" />
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Quick Per-Line Action Icons */}
                  <div className="flex items-center gap-0.5 shrink-0 pt-0.5 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      title="Edit start & end timestamps"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedTimingId(showTiming ? null : cap.id);
                      }}
                      className={`p-1.5 rounded-md transition-colors ${
                        showTiming
                          ? 'text-violet-300 bg-violet-500/20'
                          : 'text-zinc-500 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Split line into two"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSplitCaption(cap.id);
                      }}
                      className="p-1.5 rounded-md text-zinc-500 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                    {hasNext && (
                      <button
                        type="button"
                        title="Merge with next line"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMergeWithNext(cap.id);
                        }}
                        className="p-1.5 rounded-md text-zinc-500 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Merge className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Delete line"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCaption(cap.id);
                      }}
                      className="p-1.5 rounded-md text-zinc-500 hover:text-red-300 hover:bg-red-500/15 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Selected Caption Word-by-Word Click Editor + Per-Word Behind/Front Toggle */}
                {isSelected && lineWords.length >= 1 && (
                  <div
                    className="pl-8 space-y-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center gap-1">
                      {lineWords.map((w, wIdx) => {
                        const isWordEditing =
                          editingWord?.capId === cap.id && editingWord.idx === wIdx;
                        const wDepth = resolveEffectiveWordDepth(
                          cap.words[wIdx]?.depthLayer,
                          cap.depthLayer,
                          globalBehindSubject
                        );
                        const isWordBehind = wDepth === 'behind';
                        return isWordEditing ? (
                          <input
                            key={`${cap.id}-ew-${wIdx}`}
                            autoFocus
                            value={editingWord.draft}
                            onChange={(e) =>
                              setEditingWord({ ...editingWord, draft: e.target.value })
                            }
                            onBlur={commitWordChipEdit}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitWordChipEdit();
                              } else if (e.key === 'Escape') {
                                setEditingWord(null);
                              }
                            }}
                            className="w-24 rounded-md bg-black/80 border border-violet-400 px-1.5 py-0.5 text-[11px] text-white focus:outline-none"
                          />
                        ) : (
                          <div
                            key={`${cap.id}-chip-${wIdx}`}
                            className={`inline-flex items-center rounded-md border text-[11px] overflow-hidden ${
                              isWordBehind
                                ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-100'
                                : 'bg-white/[0.05] border-white/[0.1] text-zinc-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setEditingWord({ capId: cap.id, idx: wIdx, draft: w })
                              }
                              title="Click word text to edit"
                              className="px-1.5 py-0.5 hover:bg-white/10 transition-colors cursor-pointer"
                            >
                              {w}
                            </button>
                            {onSetWordDepthLayer && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSetWordDepthLayer(
                                    cap.id,
                                    wIdx,
                                    isWordBehind ? 'front' : 'behind'
                                  )
                                }
                                title={
                                  isWordBehind
                                    ? 'Currently Behind Subject — Click to bring In Front (Aage)'
                                    : 'Currently In Front (Aage) — Click to move Behind Subject'
                                }
                                className={`px-1 py-0.5 text-[9px] font-bold uppercase border-l border-white/10 cursor-pointer transition-colors ${
                                  isWordBehind
                                    ? 'bg-cyan-500/30 text-cyan-200 hover:bg-cyan-500/50'
                                    : 'bg-violet-500/25 text-violet-200 hover:bg-violet-500/45'
                                }`}
                              >
                                {isWordBehind ? 'Behind' : 'Front'}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Timing Nudge & Restore Original Bar */}
                {(showTiming || (cap.originalText && cap.originalText !== cap.text)) && (
                  <div
                    className="pl-8 flex flex-wrap items-center justify-between gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {showTiming && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex items-center rounded-md bg-[#161620] border border-white/[0.08] px-1.5 py-0.5 text-[11px] gap-1">
                          <span className="text-zinc-500">Start</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTiming(
                                cap.id,
                                Math.max(0, Number((cap.startTime - 0.1).toFixed(2))),
                                cap.endTime
                              )
                            }
                            className="px-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            value={cap.startTime}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              onUpdateTiming(cap.id, val, Math.max(val + 0.2, cap.endTime));
                            }}
                            className="w-12 bg-transparent text-center font-mono-tabular text-zinc-200 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTiming(
                                cap.id,
                                Math.min(cap.endTime - 0.2, Number((cap.startTime + 0.1).toFixed(2))),
                                cap.endTime
                              )
                            }
                            className="px-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            +
                          </button>
                        </div>

                        <div className="flex items-center rounded-md bg-[#161620] border border-white/[0.08] px-1.5 py-0.5 text-[11px] gap-1">
                          <span className="text-zinc-500">End</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTiming(
                                cap.id,
                                cap.startTime,
                                Math.max(cap.startTime + 0.2, Number((cap.endTime - 0.1).toFixed(2)))
                              )
                            }
                            className="px-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            step={0.1}
                            min={0.2}
                            value={cap.endTime}
                            onChange={(e) => {
                              const val = Math.max(
                                cap.startTime + 0.2,
                                Number(e.target.value) || 0.2
                              );
                              onUpdateTiming(cap.id, cap.startTime, val);
                            }}
                            className="w-12 bg-transparent text-center font-mono-tabular text-zinc-200 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTiming(
                                cap.id,
                                cap.startTime,
                                Number((cap.endTime + 0.1).toFixed(2))
                              )
                            }
                            className="px-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
                          >
                            +
                          </button>
                        </div>

                        <span className="text-[10px] font-mono-tabular text-zinc-500">
                          {formatTimecode(cap.endTime - cap.startTime)}
                        </span>
                      </div>
                    )}

                    {cap.originalText && cap.originalText !== cap.text && (
                      <button
                        type="button"
                        onClick={() => onUpdateText(cap.id, cap.originalText, true)}
                        className="inline-flex items-center gap-1 text-[11px] text-violet-300 hover:text-violet-200"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
