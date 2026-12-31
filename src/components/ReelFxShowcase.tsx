import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  MapPin,
  ArrowUpRight,
  X,
  Check,
  Film,
  Upload,
} from 'lucide-react';
import fxCitySkyline from '../assets/images/fx_city_skyline_1797938428345.jpg';
import fxCoastalRoad from '../assets/images/fx_coastal_road_1797938428094.jpg';
import fxCreatorStudio from '../assets/images/fx_creator_studio_1797938429804.jpg';
import fxSunsetTexture from '../assets/images/fx_sunset_texture_1797938428535.jpg';

export interface ReelFxItem {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  description: string;
  bestFor: string;
  defaultText: string;
  accentClass: string;
  matchingStyleId?: string;
}

const REEL_FX_ITEMS: ReelFxItem[] = [
  {
    id: 'word-pop',
    number: '01',
    title: 'Word Pop',
    subtitle: 'Kinetic Emphasis',
    description:
      'Words punch into focus one by one with crisp spring scale, tilt, and warm glow so viewers lock onto every beat.',
    bestFor: 'Hooks, storytelling & talking-head reels',
    defaultText: 'Stop scrolling right now',
    accentClass: 'text-amber-300',
    matchingStyleId: 'fx-01-word-pop',
  },
  {
    id: 'bw-cards',
    number: '02',
    title: 'B&W Cards',
    subtitle: 'Monochrome Collage',
    description:
      'Desaturated editorial frame where crisp white-framed black-and-white photo cards fan in with tactile depth shadows.',
    bestFor: 'Case studies, throwbacks & documentary reels',
    defaultText: 'ARCHIVE 2026',
    accentClass: 'text-zinc-200',
    matchingStyleId: 'fx-02-bw-cards',
  },
  {
    id: 'text-behind',
    number: '03',
    title: 'Text Behind',
    subtitle: 'Depth Masking',
    description:
      'Oversized display typography glides behind the subject silhouette with subtle rim light contrast for instant cinema depth.',
    bestFor: 'Hero intros, real estate & creator authority clips',
    defaultText: 'DUBAI SKYLINE',
    accentClass: 'text-cyan-300',
    matchingStyleId: 'fx-03-text-behind',
  },
  {
    id: '3d-carousel',
    number: '04',
    title: '3D Carousel',
    subtitle: 'Orbital Showcase',
    description:
      'Four crisp portrait frames rotate in true 3D perspective around the center axis to highlight multiple looks or shots at once.',
    bestFor: 'Portfolios, product drops & travel recaps',
    defaultText: 'NEXT CHAPTER',
    accentClass: 'text-violet-300',
    matchingStyleId: 'fx-04-3d-carousel',
  },
  {
    id: 'stacked-word',
    number: '05',
    title: 'Stacked Word',
    subtitle: 'Editorial Wall',
    description:
      'Tall rhythmic stacked lines reveal row by row, alternating solid fill, hollow outline, and an electric focal highlight.',
    bestFor: 'Quotes, bold claims & agency promos',
    defaultText: 'BUILD FASTER LOUDER',
    accentClass: 'text-lime-300',
    matchingStyleId: 'fx-05-stacked-word',
  },
  {
    id: 'photo-text',
    number: '06',
    title: 'Photo Text',
    subtitle: 'Image Masking',
    description:
      'Vibrant golden sunset photography flows directly inside heavy display lettering against a pitch-dark editorial backdrop.',
    bestFor: 'Title cards, travel chapters & luxury openers',
    defaultText: 'GOLDEN',
    accentClass: 'text-orange-300',
    matchingStyleId: 'fx-06-photo-text',
  },
  {
    id: 'zoom-blur',
    number: '07',
    title: 'Zoom Blur',
    subtitle: 'Speed Punch-In',
    description:
      'High-energy radial zoom transition blurs outward briefly before snapping sharply onto the center headline.',
    bestFor: 'Beat drops, scene changes & viral transitions',
    defaultText: 'WATCH THIS',
    accentClass: 'text-sky-300',
    matchingStyleId: 'fx-07-zoom-blur',
  },
  {
    id: 'map-card',
    number: '08',
    title: 'Map Card',
    subtitle: 'Location Callout',
    description:
      'Dark-mode route overlay draws a glowing path toward a pulsing pin with a clean floating destination card.',
    bestFor: 'Travel vlogs, real estate tours & event promos',
    defaultText: 'Mumbai Coastline',
    accentClass: 'text-emerald-300',
    matchingStyleId: 'fx-08-map-card',
  },
  {
    id: 'photo-grid',
    number: '09',
    title: 'Photo Grid',
    subtitle: 'Split Collage',
    description:
      'A crisp 2×2 editorial grid snaps in tile by tile with balanced framing and a centered translucent title strip.',
    bestFor: 'Moodboards, recaps & multi-angle highlights',
    defaultText: 'WEEKEND FRAMES',
    accentClass: 'text-rose-300',
    matchingStyleId: 'fx-09-photo-grid',
  },
  {
    id: 'light-flash',
    number: '10',
    title: 'Light Flash',
    subtitle: 'Anamorphic Flare',
    description:
      'A warm shutter flash and diagonal lens streak cut smoothly between two cinema scenes with bright crisp lettering.',
    bestFor: 'Hard cuts, outfit flips & dramatic reveals',
    defaultText: 'REVEAL',
    accentClass: 'text-yellow-200',
    matchingStyleId: 'fx-10-light-flash',
  },
];

interface FxStageProps {
  fxId: string;
  previewText: string;
  compact?: boolean;
  isPlaying: boolean;
}

const FxStage: React.FC<FxStageProps> = ({ fxId, previewText, compact = false, isPlaying }) => {
  const words = useMemo(() => {
    const cleaned = previewText.trim();
    if (!cleaned) return ['YOUR', 'TEXT', 'HERE'];
    return cleaned.split(/\s+/).slice(0, 5);
  }, [previewText]);

  const pauseClass = isPlaying ? '' : 'fx-stage-paused';
  const headline = previewText.trim() || 'YOUR TEXT';
  const singleHeroWord = (words[0] || 'GOLDEN').toUpperCase().slice(0, 9);

  if (fxId === 'word-pop') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#09090d] ${pauseClass}`}>
        <img
          src={fxCreatorStudio}
          alt="Creator studio portrait"
          className="absolute inset-0 w-full h-full object-cover object-center brightness-[0.72]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35" />
        <div className="relative z-10 h-full w-full flex flex-col items-center justify-end pb-[18%] px-3">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
            {words.map((word, idx) => (
              <span
                key={`${word}-${idx}`}
                className={`inline-block font-extrabold uppercase tracking-tight animate-fx-word-pop ${
                  compact ? 'text-[11px] leading-tight' : 'text-2xl sm:text-[26px] leading-tight'
                } ${idx % 2 === 1 ? 'text-amber-300' : 'text-white'}`}
                style={{
                  animationDelay: `${idx * 0.42}s`,
                  textShadow:
                    idx % 2 === 1
                      ? '0 4px 18px rgba(251,191,36,0.55), 0 2px 6px rgba(0,0,0,0.9)'
                      : '0 3px 12px rgba(0,0,0,0.92)',
                }}
              >
                {word}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (fxId === 'bw-cards') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#101014] ${pauseClass}`}>
        <img
          src={fxCitySkyline}
          alt="Monochrome skyline"
          className="absolute inset-0 w-full h-full object-cover grayscale contrast-125 brightness-[0.34] scale-105"
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className={`absolute rounded-md bg-white p-[3px] shadow-2xl animate-fx-bw-a ${
              compact ? 'w-[52%] h-[42%]' : 'w-[54%] h-[44%] p-1.5'
            }`}
          >
            <img
              src={fxCoastalRoad}
              alt="Monochrome coastal frame"
              className="w-full h-full object-cover grayscale contrast-125 rounded-[2px]"
            />
          </div>
          <div
            className={`absolute rounded-md bg-white p-[3px] shadow-2xl animate-fx-bw-b ${
              compact ? 'w-[50%] h-[40%]' : 'w-[52%] h-[42%] p-1.5'
            }`}
          >
            <img
              src={fxSunsetTexture}
              alt="Monochrome peak frame"
              className="w-full h-full object-cover grayscale contrast-135 rounded-[2px]"
            />
          </div>
          <div
            className={`absolute rounded-md bg-white p-[3px] shadow-2xl animate-fx-bw-c ${
              compact ? 'w-[56%] h-[48%]' : 'w-[58%] h-[48%] p-1.5'
            }`}
          >
            <img
              src={fxCreatorStudio}
              alt="Monochrome creator frame"
              className="w-full h-full object-cover grayscale contrast-125 rounded-[2px]"
            />
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-[10%] z-20 px-3 text-center">
          <span
            className={`font-bold tracking-[0.16em] uppercase text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
              compact ? 'text-[8px]' : 'text-xs'
            }`}
          >
            {headline}
          </span>
        </div>
      </div>
    );
  }

  if (fxId === 'text-behind') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#070b12] ${pauseClass}`}>
        <img
          src={fxCreatorStudio}
          alt="Studio scene background"
          className="absolute inset-0 w-full h-full object-cover object-top brightness-[0.8]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-cyan-950/35 via-transparent to-black/70" />
        {/* Oversized headline gliding behind the silhouette cutout */}
        <div
          className={`absolute left-1/2 top-[34%] z-10 w-[140%] text-center font-black uppercase tracking-[-0.04em] text-[#f7f0dd] leading-[0.88] select-none whitespace-nowrap animate-fx-behind-drift ${
            compact ? 'text-[22px]' : 'text-[54px] sm:text-[62px]'
          }`}
          style={{
            textShadow: '0 8px 28px rgba(0,0,0,0.55)',
          }}
        >
          {headline}
        </div>
        {/* Foreground silhouette cutout layer masks the middle of the headline */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-20 pointer-events-none"
          style={{
            backgroundImage: `url(${fxCreatorStudio})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center top',
            clipPath: 'polygon(36% 18%, 64% 18%, 70% 34%, 66% 52%, 82% 70%, 88% 100%, 12% 100%, 18% 70%, 34% 52%, 30% 34%)',
            filter: 'contrast(1.06) brightness(0.95)',
          }}
        />
        {!compact && (
          <div className="absolute bottom-3 inset-x-0 z-30 flex justify-center">
            <span className="text-[11px] font-medium tracking-wide text-cyan-200/90 drop-shadow">
              Foreground Subject Mask
            </span>
          </div>
        )}
      </div>
    );
  }

  if (fxId === '3d-carousel') {
    const cards = [fxCitySkyline, fxCoastalRoad, fxCreatorStudio, fxSunsetTexture];
    const tz = compact ? 38 : 88;
    return (
      <div
        className={`relative w-full h-full overflow-hidden bg-[radial-gradient(circle_at_50%_40%,rgba(124,58,237,0.28),#07070c_72%)] flex flex-col items-center justify-center ${pauseClass}`}
      >
        <div
          className="relative flex items-center justify-center"
          style={{
            perspective: compact ? '260px' : '640px',
            width: compact ? '56px' : '128px',
            height: compact ? '76px' : '168px',
          }}
        >
          <div className="relative w-full h-full animate-fx-carousel">
            {cards.map((imgSrc, i) => (
              <div
                key={i}
                className="absolute inset-0 rounded-lg overflow-hidden border border-white/25 shadow-2xl"
                style={{
                  transform: `rotateY(${i * 90}deg) translateZ(${tz}px)`,
                  backfaceVisibility: 'visible',
                }}
              >
                <img src={imgSrc} alt={`Carousel card ${i + 1}`} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-white/10" />
              </div>
            ))}
          </div>
        </div>
        <div className={`relative z-20 ${compact ? 'mt-3' : 'mt-6'} text-center px-2`}>
          <span
            className={`font-bold uppercase tracking-[0.14em] text-violet-200/95 ${
              compact ? 'text-[7px]' : 'text-xs'
            }`}
          >
            {headline}
          </span>
        </div>
      </div>
    );
  }

  if (fxId === 'stacked-word') {
    const stackLines = words.length >= 3 ? words.slice(0, 4) : ['BUILD', 'FASTER', 'LOUDER', 'TODAY'];
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#0a0a0f] flex items-center justify-center ${pauseClass}`}>
        <img
          src={fxCoastalRoad}
          alt="Stacked text background"
          className="absolute inset-0 w-full h-full object-cover opacity-20"
        />
        <div className="relative z-10 w-full px-3 flex flex-col items-center justify-center gap-0.5 sm:gap-1">
          {stackLines.map((line, i) => {
            const isHighlighted = i === 1;
            const isHollow = i === 2;
            return (
              <span
                key={`${line}-${i}`}
                className={`block w-full text-center font-black uppercase leading-[0.94] tracking-[-0.03em] truncate animate-fx-stacked ${
                  compact ? 'text-[14px]' : 'text-[34px] sm:text-[40px]'
                } ${isHighlighted ? 'bg-[#d9f94b] text-[#09090d] px-1.5 py-0.5 rounded-sm' : 'text-white'}`}
                style={{
                  animationDelay: `${i * 0.16}s`,
                  ...(isHollow
                    ? {
                        color: 'transparent',
                        WebkitTextStroke: compact ? '0.8px rgba(255,255,255,0.9)' : '1.5px rgba(255,255,255,0.9)',
                      }
                    : {}),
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

  if (fxId === 'photo-text') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#08080c] flex flex-col items-center justify-center px-2 ${pauseClass}`}>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(249,115,22,0.16),transparent_68%)]" />
        <div className="relative z-10 flex flex-col items-center text-center gap-1.5">
          <span
            className={`font-black uppercase tracking-[-0.04em] leading-[0.86] select-none animate-fx-photo-text ${
              compact ? 'text-[22px]' : 'text-[52px] sm:text-[64px]'
            }`}
            style={{
              backgroundImage: `url(${fxSunsetTexture})`,
              backgroundSize: '200% 200%',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'saturate(1.25) contrast(1.08)',
            }}
          >
            {singleHeroWord}
          </span>
          <span
            className={`font-medium uppercase tracking-[0.26em] text-zinc-300/90 ${
              compact ? 'text-[6px]' : 'text-[11px]'
            }`}
          >
            Cinema Edition
          </span>
        </div>
      </div>
    );
  }

  if (fxId === 'zoom-blur') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-black flex items-center justify-center ${pauseClass}`}>
        <img
          src={fxCoastalRoad}
          alt="Coastal highway motion blur"
          className="absolute inset-0 w-full h-full object-cover animate-fx-zoom-bg"
        />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_28%,rgba(0,0,0,0.68)_100%)]" />
        <span
          className={`relative z-10 px-3 text-center font-black uppercase tracking-[-0.02em] text-white animate-fx-zoom-text ${
            compact ? 'text-[12px]' : 'text-3xl sm:text-4xl'
          }`}
          style={{
            textShadow: '0 6px 26px rgba(56,189,248,0.6), 0 2px 8px rgba(0,0,0,0.9)',
          }}
        >
          {headline}
        </span>
      </div>
    );
  }

  if (fxId === 'map-card') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#0a121a] ${pauseClass}`}>
        <img
          src={fxCoastalRoad}
          alt="Map aerial backdrop"
          className="absolute inset-0 w-full h-full object-cover opacity-35 saturate-50"
        />
        {/* Stylized vector street grid */}
        <svg viewBox="0 0 200 355" className="absolute inset-0 w-full h-full opacity-55">
          <defs>
            <linearGradient id="routeGlow" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
          <path d="M0 90 L200 55 M0 165 L200 135 M0 245 L200 210 M45 0 L72 355 M128 0 L152 355" stroke="rgba(148,163,184,0.22)" strokeWidth="1" fill="none" />
          <path d="M22 285 C58 235, 92 248, 114 198 C134 152, 110 120, 138 92" stroke="rgba(52,211,153,0.18)" strokeWidth="9" strokeLinecap="round" fill="none" />
          <path
            d="M22 285 C58 235, 92 248, 114 198 C134 152, 110 120, 138 92"
            stroke="url(#routeGlow)"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            className="animate-fx-map-route"
          />
        </svg>

        {/* Radar ping pin */}
        <div className="absolute left-[69%] top-[26%] -translate-x-1/2 -translate-y-1/2 z-10 flex items-center justify-center">
          <span
            className={`absolute rounded-full border-2 border-emerald-400 animate-fx-map-pulse ${
              compact ? 'w-4 h-4' : 'w-8 h-8'
            }`}
          />
          <span
            className={`relative rounded-full bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.95)] ${
              compact ? 'w-2 h-2' : 'w-3.5 h-3.5'
            }`}
          />
        </div>

        {/* Floating location card */}
        <div
          className={`absolute inset-x-2.5 bottom-3 z-20 rounded-xl border border-emerald-300/25 bg-[#0c151d]/90 backdrop-blur-md shadow-xl animate-fx-map-card ${
            compact ? 'p-1.5' : 'p-3'
          }`}
        >
          <div className="flex items-start gap-2">
            <MapPin className={`${compact ? 'w-3 h-3 mt-0.5' : 'w-4 h-4 mt-0.5'} text-emerald-400 shrink-0`} />
            <div className="min-w-0 flex-1">
              <div className={`font-semibold text-white truncate ${compact ? 'text-[8px]' : 'text-xs'}`}>
                {headline}
              </div>
              {!compact && (
                <div className="text-[10px] font-mono-tabular text-emerald-200/80 truncate mt-0.5">
                  19.0760° N · 72.8777° E
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (fxId === 'photo-grid') {
    const tiles = [
      { src: fxCitySkyline, alt: 'City skyline tile' },
      { src: fxSunsetTexture, alt: 'Sunset peaks tile' },
      { src: fxCreatorStudio, alt: 'Creator studio tile' },
      { src: fxCoastalRoad, alt: 'Coastal road tile' },
    ];
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#09090d] p-1 ${pauseClass}`}>
        <div className="grid grid-cols-2 grid-rows-2 gap-1 w-full h-full">
          {tiles.map((tile, i) => (
            <div
              key={i}
              className="relative overflow-hidden rounded-[4px] bg-zinc-900 animate-fx-grid-tile"
              style={{ animationDelay: `${i * 0.16}s` }}
            >
              <img src={tile.src} alt={tile.alt} className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none px-2">
          <div
            className={`bg-black/75 backdrop-blur-md border border-white/15 rounded-md text-center ${
              compact ? 'px-1.5 py-0.5' : 'px-3.5 py-1.5'
            }`}
          >
            <span
              className={`font-bold uppercase tracking-[0.14em] text-white ${
                compact ? 'text-[7px]' : 'text-xs'
              }`}
            >
              {headline}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 10 Light Flash
  return (
    <div className={`relative w-full h-full overflow-hidden bg-black ${pauseClass}`}>
      <img
        src={fxCitySkyline}
        alt="Scene two skyline"
        className="absolute inset-0 w-full h-full object-cover brightness-[0.82]"
      />
      <img
        src={fxSunsetTexture}
        alt="Scene one sunset"
        className="absolute inset-0 w-full h-full object-cover brightness-[0.9] animate-fx-scene-swap"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/25" />
      <div className="absolute inset-0 z-10 flex items-center justify-center px-3">
        <span
          className={`font-black uppercase tracking-[0.12em] text-white text-center ${
            compact ? 'text-[12px]' : 'text-3xl sm:text-4xl'
          }`}
          style={{ textShadow: '0 4px 24px rgba(254,240,138,0.6), 0 2px 8px rgba(0,0,0,0.8)' }}
        >
          {headline}
        </span>
      </div>
      {/* Anamorphic light streak */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 z-20 w-[42%] bg-gradient-to-r from-transparent via-amber-100/90 to-transparent blur-md animate-fx-light-streak pointer-events-none"
      />
      {/* Full-frame flash bloom */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-30 bg-[radial-gradient(circle_at_50%_45%,#ffffff_0%,#fef08a_38%,rgba(251,146,60,0.45)_72%,transparent_100%)] mix-blend-screen animate-fx-flash-bloom pointer-events-none"
      />
    </div>
  );
};

interface ReelFxShowcaseProps {
  activeStyleId?: string;
  onApplyStyleId?: (styleId: string) => void;
  onTryOnDemoVideo?: (styleId: string, headline: string) => void;
  onUploadWithFx?: (styleId: string) => void;
  onClose?: () => void;
  isModal?: boolean;
}

export const ReelFxShowcase: React.FC<ReelFxShowcaseProps> = ({
  activeStyleId,
  onApplyStyleId,
  onTryOnDemoVideo,
  onUploadWithFx,
  onClose,
  isModal = false,
}) => {
  const [selectedId, setSelectedId] = useState<string>(REEL_FX_ITEMS[0].id);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [replayKey, setReplayKey] = useState<number>(0);
  const [customTexts, setCustomTexts] = useState<Record<string, string>>({});

  const selectedFx = REEL_FX_ITEMS.find((item) => item.id === selectedId) ?? REEL_FX_ITEMS[0];
  const activeText = customTexts[selectedFx.id] ?? selectedFx.defaultText;

  return (
    <section
      id="reel-fx-showcase"
      className={
        isModal
          ? 'w-full max-w-6xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/12 bg-[#0c0c12] p-5 md:p-6 shadow-2xl space-y-5'
          : 'space-y-5 pt-6 border-t border-white/[0.08]'
      }
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
            <h2 className="text-base md:text-lg font-bold text-white tracking-tight">
              Reel FX Suite — 10 Live Previews
            </h2>
          </div>
          <p className="text-xs md:text-sm text-zinc-400 max-w-2xl">
            Click any effect card below to preview how your reel transitions, depth layers, and kinetic titles look live.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => {
              setReplayKey((k) => k + 1);
              setIsPlaying(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Reel FX preview"
              className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.1] p-1.5 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Layout: Live 9:16 Stage + 10-Effect Selector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
        {/* Featured Live Stage */}
        <div className="rounded-2xl border border-white/10 bg-[#111118] p-4 space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <p className={`text-xs font-mono-tabular ${selectedFx.accentClass}`}>
                {selectedFx.number}. {selectedFx.subtitle}
              </p>
              <h3 className="text-lg font-bold text-white truncate">{selectedFx.title}</h3>
            </div>
            <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0">9:16</span>
          </div>

          <div
            key={`${selectedFx.id}-${replayKey}`}
            className="relative w-full aspect-[9/16] max-w-[270px] mx-auto rounded-xl overflow-hidden border border-white/12 bg-black shadow-2xl"
          >
            <FxStage fxId={selectedFx.id} previewText={activeText} isPlaying={isPlaying} />
          </div>

          <div className="space-y-2">
            <label htmlFor="reel-fx-custom-text" className="block text-[11px] font-medium text-zinc-400">
              Preview headline (supports Hindi, Hinglish & English)
            </label>
            <input
              id="reel-fx-custom-text"
              type="text"
              value={activeText}
              onChange={(e) =>
                setCustomTexts((prev) => ({ ...prev, [selectedFx.id]: e.target.value }))
              }
              placeholder="Type your headline..."
              className="w-full rounded-lg border border-white/12 bg-black/55 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-violet-400"
            />
          </div>

          <p className="text-xs text-zinc-300 leading-relaxed">{selectedFx.description}</p>
          <p className="text-[11px] text-zinc-500">
            Best for: <span className="text-zinc-300">{selectedFx.bestFor}</span>
          </p>

          {selectedFx.matchingStyleId && (
            <div className="space-y-2 pt-1">
              {onApplyStyleId && (
                <button
                  type="button"
                  onClick={() => onApplyStyleId(selectedFx.matchingStyleId!)}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition-all cursor-pointer ${
                    activeStyleId === selectedFx.matchingStyleId
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500'
                  }`}
                >
                  {activeStyleId === selectedFx.matchingStyleId ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Applied on Video
                    </>
                  ) : (
                    <>
                      Apply to Video
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              )}

              {!onApplyStyleId && (onTryOnDemoVideo || onUploadWithFx) && (
                <div className="grid grid-cols-1 gap-2">
                  {onTryOnDemoVideo && (
                    <button
                      type="button"
                      onClick={() => onTryOnDemoVideo(selectedFx.matchingStyleId!, activeText)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-4 py-2.5 text-xs font-semibold text-white transition-all cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Apply on Demo Video
                    </button>
                  )}
                  {onUploadWithFx && (
                    <button
                      type="button"
                      onClick={() => onUploadWithFx(selectedFx.matchingStyleId!)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-zinc-100 transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload My Video &amp; Apply
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 10 Live Miniature Effect Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {REEL_FX_ITEMS.map((fx) => {
            const isSelected = fx.id === selectedFx.id;
            const isApplied = Boolean(fx.matchingStyleId && activeStyleId === fx.matchingStyleId);
            const tileText = customTexts[fx.id] ?? fx.defaultText;
            return (
              <div
                key={fx.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedId(fx.id);
                  setReplayKey((k) => k + 1);
                  setIsPlaying(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(fx.id);
                    setReplayKey((k) => k + 1);
                    setIsPlaying(true);
                  }
                }}
                className={`group text-left rounded-xl p-2 border transition-all cursor-pointer flex flex-col gap-2 min-w-0 ${
                  isSelected
                    ? 'border-violet-400 bg-violet-500/10 ring-1 ring-violet-400/35'
                    : isApplied
                      ? 'border-emerald-400/70 bg-emerald-500/8'
                      : 'border-white/[0.08] bg-[#12121a] hover:border-white/25 hover:bg-[#171722]'
                }`}
              >
                <div className="relative w-full aspect-[9/16] rounded-lg overflow-hidden border border-white/10 bg-black">
                  <FxStage fxId={fx.id} previewText={tileText} compact isPlaying={isPlaying} />
                </div>
                <div className="px-0.5 min-w-0 space-y-1.5">
                  <div>
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span className={`text-[10px] font-mono-tabular shrink-0 ${fx.accentClass}`}>
                        {fx.number}
                      </span>
                      <span className="text-xs font-semibold text-white truncate">{fx.title}</span>
                    </div>
                    <p className="text-[10px] text-zinc-400 truncate mt-0.5">{fx.subtitle}</p>
                  </div>

                  {fx.matchingStyleId && (onApplyStyleId || onTryOnDemoVideo) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(fx.id);
                        if (onApplyStyleId) {
                          onApplyStyleId(fx.matchingStyleId!);
                        } else if (onTryOnDemoVideo) {
                          onTryOnDemoVideo(fx.matchingStyleId!, tileText);
                        }
                      }}
                      className={`w-full rounded-md py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                        isApplied
                          ? 'bg-emerald-600/90 text-white'
                          : 'bg-white/[0.07] hover:bg-violet-600 text-zinc-100 hover:text-white'
                      }`}
                    >
                      {isApplied ? 'Applied' : 'Apply'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
