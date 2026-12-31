import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';
import { WALKTHROUGH_STEPS } from '../data/tutorialData';

export const TOUR_SEEN_KEY = 'cinecaption_tour_seen_v1';

interface InteractiveWalkthroughProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTutorialCenter: () => void;
  onStartTour: () => void;
  showFirstTimePrompt: boolean;
  onDismissFirstTimePrompt: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const InteractiveWalkthrough: React.FC<InteractiveWalkthroughProps> = ({
  isOpen,
  onClose,
  onOpenTutorialCenter,
  onStartTour,
  showFirstTimePrompt,
  onDismissFirstTimePrompt,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 720 });

  useEffect(() => {
    if (isOpen) {
      setStepIdx(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const updateRect = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const step = WALKTHROUGH_STEPS[stepIdx];
      if (!step) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      // Ignore hidden elements (e.g., desktop nav hidden on mobile)
      if (rect.width === 0 || rect.height === 0) {
        setTargetRect(null);
        return;
      }
      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
    };

    updateRect();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    const raf = window.requestAnimationFrame(updateRect);
    return () => {
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
      window.cancelAnimationFrame(raf);
    };
  }, [isOpen, stepIdx]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      } else if (e.key === 'ArrowRight') {
        setStepIdx((i) => Math.min(WALKTHROUGH_STEPS.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const markSeen = () => {
    try {
      localStorage.setItem(TOUR_SEEN_KEY, 'true');
    } catch {
      // ignore storage errors
    }
  };

  const handleSkip = () => {
    markSeen();
    onClose();
  };

  const handleNext = () => {
    if (stepIdx >= WALKTHROUGH_STEPS.length - 1) {
      markSeen();
      onClose();
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  const handleBack = () => {
    setStepIdx((i) => Math.max(0, i - 1));
  };

  // Non-blocking first-time welcome toast (never locks the editing workspace)
  if (!isOpen && showFirstTimePrompt) {
    return (
      <div
        role="region"
        aria-label="New to CineCaption AI?"
        className="fixed top-16 right-4 z-50 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-violet-400/35 bg-[#11111A]/95 backdrop-blur-xl p-4 shadow-2xl shadow-black/60 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-cyan-500/20 border border-violet-400/35 text-violet-200 shrink-0">
              <Compass className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-white">New to CineCaption AI?</h3>
              <p className="text-[11px] text-zinc-400">
                Take a quick 1-minute guided walkthrough.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              markSeen();
              onDismissFirstTimePrompt();
            }}
            aria-label="Dismiss welcome prompt"
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onDismissFirstTimePrompt();
              onStartTour();
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            Start Tour
          </button>
          <button
            type="button"
            onClick={() => {
              markSeen();
              onDismissFirstTimePrompt();
              onOpenTutorialCenter();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] hover:bg-white/[0.1] px-3 py-2 text-xs font-semibold text-zinc-200 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-violet-300" />
            Tutorial
          </button>
        </div>
      </div>
    );
  }

  if (!isOpen) return null;

  const step = WALKTHROUGH_STEPS[stepIdx];
  const progressPct = Math.round(((stepIdx + 1) / WALKTHROUGH_STEPS.length) * 100);
  const pad = 6;
  const cardWidth = Math.min(340, viewport.w - 24);

  let cardStyle: React.CSSProperties;
  if (targetRect) {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const preferBelow = spaceBelow >= 190 || targetRect.top < 180;
    const rawLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    const clampedLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, rawLeft));
    const topPos = preferBelow
      ? Math.min(viewport.h - 196, targetRect.top + targetRect.height + 14)
      : Math.max(12, targetRect.top - 190);
    cardStyle = {
      width: `${cardWidth}px`,
      left: `${clampedLeft}px`,
      top: `${topPos}px`,
    };
  } else {
    cardStyle = {
      width: `${cardWidth}px`,
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
    };
  }

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" role="dialog" aria-modal="false" aria-label="Interactive Walkthrough">
      {/* Subtle spotlight highlight around real target (fallback gentle backdrop when centered on mobile) */}
      {targetRect ? (
        <div
          className="fixed rounded-xl border-2 border-violet-400 shadow-[0_0_0_9999px_rgba(5,5,10,0.58),0_0_24px_rgba(139,92,246,0.55)] transition-all duration-200 pointer-events-none"
          style={{
            top: `${Math.max(4, targetRect.top - pad)}px`,
            left: `${Math.max(4, targetRect.left - pad)}px`,
            width: `${targetRect.width + pad * 2}px`,
            height: `${targetRect.height + pad * 2}px`,
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[#05050A]/60 backdrop-blur-[1px] pointer-events-none" />
      )}

      {/* Floating Explanation Card */}
      <div
        className="fixed z-10 pointer-events-auto rounded-2xl border border-violet-400/40 bg-[#11111B] p-4 shadow-2xl shadow-black/75 space-y-3 transition-all duration-200"
        style={cardStyle}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-300 font-mono-tabular">
            <Compass className="w-3 h-3" />
            Step {stepIdx + 1} of {WALKTHROUGH_STEPS.length}
          </span>
          <button
            type="button"
            onClick={handleSkip}
            className="text-[11px] font-medium text-zinc-400 hover:text-white cursor-pointer"
          >
            Skip
          </button>
        </div>

        <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="space-y-1">
          <h3 className="text-sm font-bold text-white">{step.title}</h3>
          <p className="text-xs text-zinc-300 leading-relaxed">{step.description}</p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleBack}
            disabled={stepIdx === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] disabled:opacity-35 disabled:pointer-events-none px-3 py-1.5 text-xs font-semibold text-zinc-200 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <span>{stepIdx === WALKTHROUGH_STEPS.length - 1 ? 'Finish' : 'Next'}</span>
            {stepIdx < WALKTHROUGH_STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
