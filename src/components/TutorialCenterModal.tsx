import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clapperboard,
  Compass,
  Download,
  Film,
  Keyboard,
  Lightbulb,
  Menu,
  Palette,
  PlayCircle,
  Rocket,
  Search,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Captions,
  X,
  ArrowRight,
  Monitor,
} from 'lucide-react';
import { TutorialVideoPlayer } from './TutorialVideoPlayer';
import {
  TUTORIAL_CHAPTERS,
  type TutorialActionType,
  type TutorialChapter,
  type TutorialIconName,
} from '../data/tutorialData';

const COMPLETED_STORAGE_KEY = 'cinecaption_tutorial_completed_v1';

interface TutorialCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartInteractiveTour: () => void;
  onTriggerAction: (action: TutorialActionType) => void;
  initialChapterId?: string;
}

const ICON_MAP: Record<TutorialIconName, React.ComponentType<{ className?: string }>> = {
  Rocket,
  Upload,
  Captions,
  Palette,
  SlidersHorizontal,
  Film,
  Sparkles,
  Clapperboard,
  Download,
};

const ACCENT_STYLES: Record<
  TutorialChapter['accent'],
  { iconBg: string; iconText: string; badge: string; border: string }
> = {
  violet: {
    iconBg: 'bg-violet-500/15',
    iconText: 'text-violet-300',
    badge: 'bg-violet-500/15 text-violet-200 border-violet-400/30',
    border: 'border-violet-400/30',
  },
  cyan: {
    iconBg: 'bg-cyan-500/15',
    iconText: 'text-cyan-300',
    badge: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30',
    border: 'border-cyan-400/30',
  },
  amber: {
    iconBg: 'bg-amber-500/15',
    iconText: 'text-amber-300',
    badge: 'bg-amber-500/15 text-amber-200 border-amber-400/30',
    border: 'border-amber-400/30',
  },
  emerald: {
    iconBg: 'bg-emerald-500/15',
    iconText: 'text-emerald-300',
    badge: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
    border: 'border-emerald-400/30',
  },
  blue: {
    iconBg: 'bg-blue-500/15',
    iconText: 'text-blue-300',
    badge: 'bg-blue-500/15 text-blue-200 border-blue-400/30',
    border: 'border-blue-400/30',
  },
};

export const TutorialCenterModal: React.FC<TutorialCenterModalProps> = ({
  isOpen,
  onClose,
  onStartInteractiveTour,
  onTriggerAction,
  initialChapterId,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    initialChapterId || TUTORIAL_CHAPTERS[0].id
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileChapters, setShowMobileChapters] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(COMPLETED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    if (isOpen && initialChapterId && TUTORIAL_CHAPTERS.some((c) => c.id === initialChapterId)) {
      setSelectedId(initialChapterId);
    }
  }, [isOpen, initialChapterId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    try {
      localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(completedIds));
    } catch {
      // ignore storage errors
    }
  }, [completedIds]);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return TUTORIAL_CHAPTERS;
    return TUTORIAL_CHAPTERS.filter((ch) => {
      const haystack = [
        `chapter ${ch.number}`,
        ch.title,
        ch.subtitle,
        ch.summary,
        ...ch.keywords,
        ...ch.steps.map((s) => `${s.title} ${s.description} ${s.location ?? ''}`),
        ...ch.tips,
        ...ch.shortcuts.map((s) => `${s.keys.join(' ')} ${s.label}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery]);

  if (!isOpen) return null;

  const activeIdx = TUTORIAL_CHAPTERS.findIndex((c) => c.id === selectedId);
  const activeChapter = TUTORIAL_CHAPTERS[activeIdx >= 0 ? activeIdx : 0];
  const prevChapter = activeIdx > 0 ? TUTORIAL_CHAPTERS[activeIdx - 1] : null;
  const nextChapter =
    activeIdx >= 0 && activeIdx < TUTORIAL_CHAPTERS.length - 1
      ? TUTORIAL_CHAPTERS[activeIdx + 1]
      : null;

  const isCompleted = completedIds.includes(activeChapter.id);
  const progressPct = Math.round((completedIds.length / TUTORIAL_CHAPTERS.length) * 100);
  const ActiveIcon = ICON_MAP[activeChapter.icon];
  const accentStyle = ACCENT_STYLES[activeChapter.accent];

  const toggleCompleted = (id: string) => {
    setCompletedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectChapter = (id: string) => {
    setSelectedId(id);
    setShowMobileChapters(false);
    const pane = document.getElementById('tutorial-content-scroll');
    pane?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleActionClick = (action: TutorialActionType) => {
    if (action === 'start-tour') {
      onClose();
      onStartInteractiveTour();
      return;
    }
    onClose();
    onTriggerAction(action);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="CineCaption AI Tutorial Center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-6xl h-[92vh] sm:h-[88vh] max-h-[860px] rounded-2xl border border-white/[0.12] bg-[#0C0C12] shadow-2xl shadow-black/70 flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-[#101018] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setShowMobileChapters((v) => !v)}
              aria-label="Toggle chapter menu"
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1] shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-cyan-500/20 border border-violet-400/35 text-violet-200 shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                How to Use CineCaption AI
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Beginner-friendly step-by-step guide · {completedIds.length} of{' '}
                {TUTORIAL_CHAPTERS.length} chapters completed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartInteractiveTour();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-violet-950/40 transition-all cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              Interactive Tour
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tutorial Center"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Sidebar + Chapter Reader */}
        <div className="flex-1 min-h-0 flex relative overflow-hidden">
          {/* Sidebar (Desktop always visible; Mobile toggle drawer) */}
          <aside
            className={`${
              showMobileChapters ? 'flex absolute inset-0 z-20 lg:static' : 'hidden lg:flex'
            } w-full lg:w-[296px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0B0B11] min-h-0`}
          >
            {/* Search & Progress */}
            <div className="p-3.5 border-b border-white/[0.07] space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tutorials (e.g., B-roll, Shift)..."
                  className="w-full rounded-xl border border-white/10 bg-[#14141F] pl-8 pr-8 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400 font-medium">Your Progress</span>
                  <span className="font-mono-tabular text-violet-300 font-semibold">
                    {progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-[width] duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartInteractiveTour();
                }}
                className="sm:hidden w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Start Interactive Tour
              </button>
            </div>

            {/* Chapter List */}
            <nav className="flex-1 overflow-y-auto p-2.5 space-y-1" aria-label="Tutorial Chapters">
              {filteredChapters.length === 0 ? (
                <div className="px-3 py-8 text-center space-y-2">
                  <p className="text-xs text-zinc-400">
                    No chapters match “{searchQuery}”.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-semibold text-violet-300 hover:text-violet-200 cursor-pointer"
                  >
                    Show all 9 chapters
                  </button>
                </div>
              ) : (
                filteredChapters.map((ch) => {
                  const Icon = ICON_MAP[ch.icon];
                  const accent = ACCENT_STYLES[ch.accent];
                  const isActive = ch.id === activeChapter.id;
                  const done = completedIds.includes(ch.id);

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => selectChapter(ch.id)}
                      className={`w-full text-left rounded-xl p-2.5 flex items-start gap-2.5 transition-all cursor-pointer border ${
                        isActive
                          ? `bg-white/[0.08] ${accent.border} text-white shadow-sm`
                          : 'border-transparent hover:bg-white/[0.04] text-zinc-300'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 mt-0.5 ${accent.iconBg} ${accent.iconText}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-zinc-400">
                            Chapter {ch.number}
                          </span>
                          {done ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="w-3 h-3 text-zinc-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs font-semibold leading-snug truncate mt-0.5">
                          {ch.title}
                        </div>
                        <div className="text-[10px] text-zinc-500 mt-0.5">{ch.readTime}</div>
                      </div>
                    </button>
                  );
                })
              )}
            </nav>
          </aside>

          {/* Main Chapter Content Pane */}
          <div
            id="tutorial-content-scroll"
            className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-7 py-5 sm:py-6 space-y-6 bg-[#09090D]"
          >
            {/* Chapter Header Card */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${accentStyle.badge}`}
                  >
                    <ActiveIcon className="w-3 h-3" />
                    Chapter {activeChapter.number} of {TUTORIAL_CHAPTERS.length}
                  </span>
                  <span className="text-[11px] text-zinc-400">{activeChapter.readTime}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {activeChapter.title}
                </h1>
                <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
                  {activeChapter.summary}
                </p>
              </div>

              <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleCompleted(activeChapter.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isCompleted
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/20'
                      : 'bg-white/[0.04] border-white/10 text-zinc-200 hover:bg-white/[0.09]'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${isCompleted ? 'text-emerald-400' : 'text-zinc-400'}`}
                  />
                  {isCompleted ? 'Completed' : 'Mark Complete'}
                </button>
                {activeChapter.tryIt && (
                  <button
                    type="button"
                    onClick={() => handleActionClick(activeChapter.tryIt!.action)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 py-2 text-xs font-semibold text-white transition-all cursor-pointer whitespace-nowrap"
                  >
                    <span>{activeChapter.tryIt.label}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Responsive Video Tutorial Player */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <PlayCircle className="w-4 h-4 text-violet-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Video Tutorial
                </h3>
              </div>

              <TutorialVideoPlayer
                chapter={activeChapter}
                onTriggerFeature={
                  activeChapter.tryIt
                    ? () => handleActionClick(activeChapter.tryIt!.action)
                    : undefined
                }
              />
            </section>

            {/* Honest Interface Map (Matches Actual CineCaption AI Controls) */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  {activeChapter.interfaceMap.heading}
                </h3>
              </div>
              <div className="rounded-2xl border border-white/[0.09] bg-[#0F0F17] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeChapter.interfaceMap.zones.map((zone) => (
                  <div
                    key={zone.label}
                    className={`rounded-xl border p-3 ${
                      zone.highlighted
                        ? 'border-violet-400/35 bg-violet-500/[0.08]'
                        : 'border-white/[0.07] bg-white/[0.025]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          zone.highlighted ? 'bg-violet-400' : 'bg-zinc-500'
                        }`}
                      />
                      <span>{zone.label}</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed mt-1">
                      {zone.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Step-by-Step Written Instructions */}
            <section className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Step-by-Step Instructions
              </h3>
              <ol className="space-y-3">
                {activeChapter.steps.map((step, idx) => (
                  <li
                    key={step.title}
                    className="rounded-2xl border border-white/[0.08] bg-[#101018] p-4 flex items-start gap-3.5"
                  >
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold font-mono-tabular shrink-0 mt-0.5 ${accentStyle.iconBg} ${accentStyle.iconText}`}
                    >
                      {idx + 1}
                    </span>
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h4 className="text-sm font-semibold text-white">{step.title}</h4>
                        {step.location && (
                          <span className="rounded-md bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                            {step.location}
                          </span>
                        )}
                      </div>
                      <p className="text-xs sm:text-[13px] text-zinc-300 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Tips & Shortcuts */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.05] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-200">
                  <Lightbulb className="w-4 h-4 text-amber-400" />
                  <span>Helpful Tips</span>
                </div>
                <ul className="space-y-2">
                  {activeChapter.tips.map((tip) => (
                    <li key={tip} className="text-xs text-zinc-200 leading-relaxed flex gap-2">
                      <span className="text-amber-400 shrink-0">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {activeChapter.shortcuts.length > 0 && (
                <div className="rounded-2xl border border-white/[0.08] bg-[#101018] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
                    <Keyboard className="w-4 h-4 text-cyan-400" />
                    <span>Shortcuts</span>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {activeChapter.shortcuts.map((sc) => (
                      <div
                        key={sc.label}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <span className="text-xs text-zinc-300">{sc.label}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {sc.keys.map((k, kIdx) => (
                            <React.Fragment key={`${sc.label}-${k}`}>
                              {kIdx > 0 && <span className="text-[10px] text-zinc-500">+</span>}
                              <kbd className="rounded-md border border-white/15 bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-bold font-mono-tabular text-cyan-200 whitespace-nowrap">
                                {k}
                              </kbd>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Bottom Prev / Next Navigation */}
            <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3">
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => selectChapter(prevChapter.id)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] px-3.5 py-2.5 text-left transition-colors cursor-pointer min-w-0"
                >
                  <ChevronLeft className="w-4 h-4 text-zinc-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-zinc-400">Previous</div>
                    <div className="text-xs font-semibold text-white truncate">
                      {prevChapter.number}. {prevChapter.title}
                    </div>
                  </div>
                </button>
              ) : (
                <div />
              )}

              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!completedIds.includes(activeChapter.id)) {
                      setCompletedIds((prev) => [...prev, activeChapter.id]);
                    }
                    selectChapter(nextChapter.id);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3.5 py-2.5 text-right transition-all cursor-pointer min-w-0"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] text-violet-200">Next Chapter</div>
                    <div className="text-xs font-semibold text-white truncate">
                      {nextChapter.number}. {nextChapter.title}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!completedIds.includes(activeChapter.id)) {
                      setCompletedIds((prev) => [...prev, activeChapter.id]);
                    }
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Finish Tutorial
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
