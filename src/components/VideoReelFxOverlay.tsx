import React, { useMemo } from 'react';
import { MapPin } from 'lucide-react';
import type { CaptionSegment, ReelFxId } from '../types/caption';
import fxCitySkyline from '../assets/images/fx_city_skyline_1797938428345.jpg';
import fxCoastalRoad from '../assets/images/fx_coastal_road_1797938428094.jpg';
import fxCreatorStudio from '../assets/images/fx_creator_studio_1797938429804.jpg';
import fxSunsetTexture from '../assets/images/fx_sunset_texture_1797938428535.jpg';

export const FX_EDITORIAL_IMAGES = {
  city: fxCitySkyline,
  coastal: fxCoastalRoad,
  creator: fxCreatorStudio,
  sunset: fxSunsetTexture,
};

interface VideoReelFxOverlayProps {
  reelFx: ReelFxId;
  activeCaption: CaptionSegment | undefined;
  fallbackText: string;
  currentTime: number;
  videoThumbnails?: string[];
  isPlaying: boolean;
  stageWidth: number;
  verticalOffset?: number;
  horizontalOffset?: number;
  isDragging?: boolean;
  onCaptionPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
}

function pickFourFrames(videoThumbnails?: string[]): string[] {
  const defaults = [fxCitySkyline, fxCoastalRoad, fxCreatorStudio, fxSunsetTexture];
  if (!videoThumbnails || videoThumbnails.length === 0) return defaults;
  if (videoThumbnails.length >= 4) {
    const step = Math.floor(videoThumbnails.length / 4);
    return [
      videoThumbnails[0],
      videoThumbnails[Math.min(videoThumbnails.length - 1, step)],
      videoThumbnails[Math.min(videoThumbnails.length - 1, step * 2)],
      videoThumbnails[Math.min(videoThumbnails.length - 1, step * 3)],
    ];
  }
  return defaults.map((fallback, idx) => videoThumbnails[idx] || fallback);
}

export const VideoReelFxOverlay: React.FC<VideoReelFxOverlayProps> = ({
  reelFx,
  activeCaption,
  fallbackText,
  currentTime,
  videoThumbnails,
  isPlaying,
  stageWidth,
  verticalOffset,
  horizontalOffset = 0,
  isDragging = false,
  onCaptionPointerDown,
}) => {
  const frames = useMemo(() => pickFourFrames(videoThumbnails), [videoThumbnails]);
  const displayHeadline = (activeCaption?.text || fallbackText || 'YOUR TEXT').trim();
  const displayWords = useMemo(() => {
    const list =
      activeCaption?.words && activeCaption.words.length > 0
        ? activeCaption.words.map((w) => w.word)
        : displayHeadline.split(/\s+/).filter(Boolean);
    return list.slice(0, 4);
  }, [activeCaption, displayHeadline]);

  const scale = Math.max(0.55, Math.min(1.2, stageWidth / 460));
  const pauseClass = isPlaying ? '' : '';

  if (reelFx === 'bw-cards') {
    return (
      <div
        key={`bw-${activeCaption?.id ?? 'idle'}`}
        className={`pointer-events-none absolute inset-0 z-[18] overflow-hidden ${pauseClass}`}
      >
        <div className="absolute inset-0 bg-black/28" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="absolute w-[42%] aspect-[3/4] rounded-md bg-white p-1.5 shadow-2xl animate-fx-bw-a">
            <img
              src={frames[1]}
              alt="Collage frame 1"
              className="w-full h-full object-cover grayscale contrast-125 rounded-[2px]"
            />
          </div>
          <div className="absolute w-[40%] aspect-[3/4] rounded-md bg-white p-1.5 shadow-2xl animate-fx-bw-b">
            <img
              src={frames[3]}
              alt="Collage frame 2"
              className="w-full h-full object-cover grayscale contrast-125 rounded-[2px]"
            />
          </div>
          <div className="absolute w-[44%] aspect-[3/4] rounded-md bg-white p-1.5 shadow-2xl animate-fx-bw-c">
            <img
              src={frames[0]}
              alt="Collage frame 3"
              className="w-full h-full object-cover grayscale contrast-125 rounded-[2px]"
            />
          </div>
        </div>
      </div>
    );
  }

  if (reelFx === '3d-carousel') {
    const cardW = Math.round(112 * scale);
    const cardH = Math.round(148 * scale);
    const tz = Math.round(84 * scale);
    return (
      <div className="pointer-events-none absolute inset-0 z-[18] flex items-center justify-center bg-[radial-gradient(circle_at_50%_46%,rgba(124,58,237,0.22),rgba(0,0,0,0.52)_78%)]">
        <div
          className="relative flex items-center justify-center"
          style={{
            perspective: `${Math.round(620 * scale)}px`,
            width: `${cardW}px`,
            height: `${cardH}px`,
          }}
        >
          <div className="relative w-full h-full animate-fx-carousel">
            {frames.map((src, i) => (
              <div
                key={i}
                className="absolute inset-0 rounded-lg overflow-hidden border border-white/30 shadow-2xl"
                style={{
                  transform: `rotateY(${i * 90}deg) translateZ(${tz}px)`,
                  backfaceVisibility: 'visible',
                }}
              >
                <img src={src} alt={`3D frame ${i + 1}`} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/10" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (reelFx === 'stacked-word' && activeCaption) {
    const stackLines = displayWords.length >= 2 ? displayWords : [displayHeadline];
    const topPct = typeof verticalOffset === 'number' ? verticalOffset : 50;
    const shiftX = (horizontalOffset / 100) * stageWidth;
    return (
      <div
        key={`stack-${activeCaption.id}`}
        className="pointer-events-none absolute inset-0 z-[27] bg-black/38"
      >
        <div
          onPointerDown={onCaptionPointerDown}
          title="Drag to move text anywhere on video"
          style={{
            top: `${topPct}%`,
            transform: `translate3d(calc(-50% + ${shiftX.toFixed(1)}px), -50%, 0)`,
          }}
          className={`pointer-events-auto absolute left-1/2 w-[88%] flex flex-col items-center justify-center gap-0.5 cursor-grab active:cursor-grabbing touch-none select-none rounded-xl px-2 py-1 ${
            isDragging ? 'ring-2 ring-emerald-400/80 bg-emerald-500/10' : 'hover:ring-1 hover:ring-lime-300/60'
          }`}
        >
          {stackLines.map((line, i) => {
            const wordObj = activeCaption.words?.[i];
            const isActiveWord = wordObj
              ? currentTime >= wordObj.startTime && currentTime <= wordObj.endTime
              : i === 1;
            const isHollow = !isActiveWord && i === 2;
            return (
              <span
                key={`${line}-${i}`}
                className={`block max-w-full text-center font-black uppercase leading-[0.94] tracking-[-0.03em] truncate transition-transform duration-150 ${
                  isActiveWord ? 'bg-[#d9f94b] text-[#09090d] px-2.5 py-0.5 rounded-sm scale-[1.04]' : 'text-white'
                }`}
                style={{
                  fontSize: `${Math.round(38 * scale)}px`,
                  ...(isHollow
                    ? {
                        color: 'transparent',
                        WebkitTextStroke: `${Math.max(1, 1.5 * scale)}px rgba(255,255,255,0.92)`,
                      }
                    : {}),
                  textShadow: isActiveWord ? 'none' : '0 4px 18px rgba(0,0,0,0.85)',
                }}
              >
                {line}
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  if (reelFx === 'photo-text' && activeCaption) {
    const heroWord = (displayWords.slice(0, 2).join(' ') || displayHeadline).toUpperCase();
    const topPct = typeof verticalOffset === 'number' ? verticalOffset : 50;
    const shiftX = (horizontalOffset / 100) * stageWidth;
    return (
      <div
        key={`photo-text-${activeCaption.id}`}
        className="pointer-events-none absolute inset-0 z-[27] bg-[radial-gradient(circle_at_50%_50%,rgba(0,0,0,0.52)_0%,rgba(0,0,0,0.28)_62%,rgba(0,0,0,0.12)_100%)]"
      >
        <div
          onPointerDown={onCaptionPointerDown}
          title="Drag to move text anywhere on video"
          style={{
            top: `${topPct}%`,
            transform: `translate3d(calc(-50% + ${shiftX.toFixed(1)}px), -50%, 0)`,
          }}
          className={`pointer-events-auto absolute left-1/2 max-w-[94%] flex items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none rounded-xl px-2 py-1 ${
            isDragging ? 'ring-2 ring-emerald-400/80 bg-emerald-500/10' : 'hover:ring-1 hover:ring-orange-300/60'
          }`}
        >
          <span
            className="font-black uppercase tracking-[-0.03em] leading-[0.9] text-center select-none animate-fx-photo-text break-words"
            style={{
              fontSize: `${Math.round((heroWord.length > 9 ? 40 : 54) * scale)}px`,
              backgroundImage: `url(${fxSunsetTexture})`,
              backgroundSize: '200% 200%',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'saturate(1.3) contrast(1.08) drop-shadow(0 6px 20px rgba(0,0,0,0.75))',
            }}
          >
            {heroWord}
          </span>
        </div>
      </div>
    );
  }

  if (reelFx === 'zoom-blur') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[15] bg-[radial-gradient(circle_at_50%_50%,transparent_36%,rgba(0,0,0,0.45)_100%)]"
      />
    );
  }

  if (reelFx === 'map-card') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[26] overflow-hidden">
        <div className="absolute inset-0 bg-[#08131d]/30" />
        <svg viewBox="0 0 200 355" className="absolute inset-0 w-full h-full opacity-75">
          <defs>
            <linearGradient id="liveRouteGlow" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <path
            d="M0 90 L200 55 M0 165 L200 135 M0 245 L200 210 M45 0 L72 355 M128 0 L152 355"
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="1"
            fill="none"
          />
          <path
            d="M22 285 C58 235, 92 248, 114 198 C134 152, 110 120, 138 92"
            stroke="rgba(52,211,153,0.22)"
            strokeWidth="9"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M22 285 C58 235, 92 248, 114 198 C134 152, 110 120, 138 92"
            stroke="url(#liveRouteGlow)"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            className="animate-fx-map-route"
          />
        </svg>

        <div className="absolute left-[69%] top-[26%] -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
          <span className="absolute w-8 h-8 rounded-full border-2 border-emerald-400 animate-fx-map-pulse" />
          <span className="relative w-3.5 h-3.5 rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.95)]" />
        </div>

        <div
          onPointerDown={onCaptionPointerDown}
          title="Drag to move location card anywhere on video"
          style={{
            top: typeof verticalOffset === 'number' ? `${verticalOffset}%` : '82%',
            transform: `translate3d(calc(-50% + ${((horizontalOffset / 100) * stageWidth).toFixed(1)}px), -50%, 0)`,
          }}
          className={`pointer-events-auto absolute left-1/2 w-[88%] rounded-xl border border-emerald-300/30 bg-[#0b151e]/88 backdrop-blur-md p-3 shadow-2xl cursor-grab active:cursor-grabbing touch-none select-none ${
            isDragging ? 'ring-2 ring-emerald-400' : 'hover:border-emerald-300/70'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-semibold text-white truncate">
                {displayHeadline}
              </div>
              <div className="text-[10px] font-mono-tabular text-emerald-200/80 mt-0.5">
                Live Location Pin
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (reelFx === 'photo-grid') {
    return (
      <div
        key={`grid-${activeCaption?.id ?? 'idle'}`}
        className="pointer-events-none absolute inset-0 z-[18] p-2 flex flex-col justify-center"
      >
        <div className="grid grid-cols-2 grid-rows-2 gap-1.5 w-full h-full">
          {frames.map((src, i) => (
            <div
              key={i}
              className="relative overflow-hidden rounded-lg border border-white/15 bg-black/50 animate-fx-grid-tile"
              style={{ animationDelay: `${i * 0.14}s` }}
            >
              <img src={src} alt={`Grid frame ${i + 1}`} className="w-full h-full object-cover opacity-88" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (reelFx === 'light-flash') {
    return (
      <div
        key={`flash-${activeCaption?.id ?? Math.floor(currentTime / 2)}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[29] overflow-hidden"
      >
        <div className="absolute inset-y-0 left-1/2 w-[45%] bg-gradient-to-r from-transparent via-amber-100/95 to-transparent blur-md animate-fx-streak-hit" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,#ffffff_0%,#fef08a_38%,rgba(251,146,60,0.45)_72%,transparent_100%)] mix-blend-screen animate-fx-flash-hit" />
      </div>
    );
  }

  return null;
};
