import type {
  CaptionDepthLayer,
  CaptionSegment,
  CaptionStyleConfig,
  CaptionWord,
} from '../types/caption';

export const DEFAULT_REFERENCE_WIDTH = 540;
export const DEFAULT_REFERENCE_HEIGHT = 960;

export function getDefaultVerticalOffset(
  style: Pick<CaptionStyleConfig, 'position' | 'verticalOffset'>
): number {
  if (typeof style.verticalOffset === 'number' && Number.isFinite(style.verticalOffset)) {
    return style.verticalOffset;
  }
  return style.position === 'top' ? 14 : style.position === 'center' ? 50 : 85;
}

export function getDefaultHorizontalOffset(
  style: Pick<CaptionStyleConfig, 'horizontalOffset'>
): number {
  return typeof style.horizontalOffset === 'number' && Number.isFinite(style.horizontalOffset)
    ? style.horizontalOffset
    : 0;
}

export function offsetPctToPx(
  horizontalOffset: number,
  verticalOffset: number,
  refWidth = DEFAULT_REFERENCE_WIDTH,
  refHeight = DEFAULT_REFERENCE_HEIGHT
): { x: number; y: number } {
  const safeW = refWidth > 0 ? refWidth : DEFAULT_REFERENCE_WIDTH;
  const safeH = refHeight > 0 ? refHeight : DEFAULT_REFERENCE_HEIGHT;
  return {
    x: Math.round(((50 + horizontalOffset) / 100) * safeW),
    y: Math.round((verticalOffset / 100) * safeH),
  };
}

export function pxToOffsetPct(
  x: number,
  y: number,
  refWidth = DEFAULT_REFERENCE_WIDTH,
  refHeight = DEFAULT_REFERENCE_HEIGHT
): { horizontalOffset: number; verticalOffset: number } {
  const safeW = refWidth > 0 ? refWidth : DEFAULT_REFERENCE_WIDTH;
  const safeH = refHeight > 0 ? refHeight : DEFAULT_REFERENCE_HEIGHT;
  const rawH = (x / safeW) * 100 - 50;
  const rawV = (y / safeH) * 100;
  return {
    horizontalOffset: Number(Math.max(-48, Math.min(48, rawH)).toFixed(2)),
    verticalOffset: Number(Math.max(4, Math.min(96, rawV)).toFixed(2)),
  };
}

export function freezeCaptionDefaults(
  cap: CaptionSegment,
  style: CaptionStyleConfig
): CaptionSegment {
  const resolvedDepth: 'behind' | 'front' =
    cap.depthLayer === 'behind' || cap.depthLayer === 'front'
      ? cap.depthLayer
      : style.behindSubject
        ? 'behind'
        : 'front';
  return {
    ...cap,
    words: cap.words.map((w) => ({ ...w })),
    depthLayer: resolvedDepth,
    verticalOffset:
      typeof cap.verticalOffset === 'number' && Number.isFinite(cap.verticalOffset)
        ? cap.verticalOffset
        : getDefaultVerticalOffset(style),
    horizontalOffset:
      typeof cap.horizontalOffset === 'number' && Number.isFinite(cap.horizontalOffset)
        ? cap.horizontalOffset
        : getDefaultHorizontalOffset(style),
    scale:
      typeof cap.scale === 'number' && Number.isFinite(cap.scale)
        ? cap.scale
        : 1,
    rotation:
      typeof cap.rotation === 'number' && Number.isFinite(cap.rotation)
        ? cap.rotation
        : 0,
    textAlign: cap.textAlign ?? 'center',
  };
}

export function cloneCaptions(caps: CaptionSegment[]): CaptionSegment[] {
  return caps.map((c) => ({
    ...c,
    words: c.words.map((w) => ({ ...w })),
  }));
}

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function hexToRgba(hex: string, opacity: number): string {
  const cleaned = hex.replace('#', '');
  const normalized =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  const num = parseInt(normalized, 16);
  if (Number.isNaN(num)) return `rgba(0, 0, 0, ${opacity})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export function resolveEffectiveWordDepth(
  wordDepth: CaptionDepthLayer | undefined,
  segmentDepth: CaptionDepthLayer | undefined,
  globalBehindSubject: boolean | undefined
): 'behind' | 'front' {
  if (wordDepth === 'behind' || wordDepth === 'front') return wordDepth;
  if (segmentDepth === 'behind' || segmentDepth === 'front') return segmentDepth;
  return globalBehindSubject ? 'behind' : 'front';
}

export function rebuildWordTimings(
  text: string,
  startTime: number,
  endTime: number,
  previousWords?: CaptionWord[]
): CaptionWord[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const totalDur = Math.max(0.15, endTime - startTime);
  const totalWeight = tokens.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = startTime;
  return tokens.map((word, idx) => {
    const weight = Math.max(1, word.length);
    const slice = idx === tokens.length - 1 ? endTime - cursor : (weight / totalWeight) * totalDur;
    const wStart = Number(cursor.toFixed(2));
    const wEnd = Number((cursor + slice).toFixed(2));
    cursor += slice;
    const prevDepth = previousWords?.[idx]?.depthLayer;
    return {
      word,
      startTime: wStart,
      endTime: Math.max(wStart + 0.05, wEnd),
      ...(prevDepth && prevDepth !== 'auto' ? { depthLayer: prevDepth } : {}),
    };
  });
}

function toSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe % 1) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

function toVttTimestamp(seconds: number): string {
  return toSrtTimestamp(seconds).replace(',', '.');
}

export function buildSrt(captions: CaptionSegment[]): string {
  return captions
    .map((cap, idx) => `${idx + 1}\n${toSrtTimestamp(cap.startTime)} --> ${toSrtTimestamp(cap.endTime)}\n${cap.text}\n`)
    .join('\n');
}

export function buildVtt(captions: CaptionSegment[]): string {
  const body = captions
    .map((cap) => `${toVttTimestamp(cap.startTime)} --> ${toVttTimestamp(cap.endTime)}\n${cap.text}\n`)
    .join('\n');
  return `WEBVTT\n\n${body}`;
}

export function splitTwoTierWords<T extends { word: string }>(
  words: T[],
  twoTierStyle?:
    | 'script-yellow'
    | 'red-badge-glow'
    | 'serif-cursive-cozy'
    | 'vox-yellow-bar'
    | 'agency-lime-stack'
    | 'podcast-amber-italic'
): { kickerWords: T[]; mainWords: T[] } {
  if (!twoTierStyle || words.length <= 1) {
    return { kickerWords: [], mainWords: words };
  }

  let kickerCount = 1;
  if (twoTierStyle === 'red-badge-glow' || twoTierStyle === 'vox-yellow-bar') {
    kickerCount = words.length >= 4 ? Math.min(3, Math.ceil(words.length / 2)) : 1;
  } else if (
    twoTierStyle === 'serif-cursive-cozy' ||
    twoTierStyle === 'agency-lime-stack' ||
    twoTierStyle === 'podcast-amber-italic'
  ) {
    kickerCount = words.length === 3 ? 2 : Math.min(2, Math.max(1, Math.floor(words.length / 2)));
  } else {
    // script-yellow
    kickerCount = Math.min(2, Math.max(1, Math.floor(words.length / 2)));
  }

  if (kickerCount >= words.length) {
    kickerCount = Math.max(1, words.length - 1);
  }

  return {
    kickerWords: words.slice(0, kickerCount),
    mainWords: words.slice(kickerCount),
  };
}

export function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function hasEmoji(text: string): boolean {
  return /[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u.test(text);
}

export function splitEmojiAndText(word: string): { text: string; emoji: string } {
  const emojiRegex = /[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
  const emojis = word.match(emojiRegex) || [];
  const textOnly = word.replace(emojiRegex, '').trim();
  return {
    text: textOnly,
    emoji: emojis.join(''),
  };
}

export function removeEmojisFromCaptions(captions: CaptionSegment[]): CaptionSegment[] {
  const emojiRegex = /[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu;
  return captions.map((cap) => {
    const cleanText = cap.text.replace(emojiRegex, '').replace(/\s+/g, ' ').trim();
    return {
      ...cap,
      text: cleanText,
      words: rebuildWordTimings(cleanText, cap.startTime, cap.endTime, cap.words),
    };
  });
}

export function injectSmartEmojisToCaptions(captions: CaptionSegment[]): CaptionSegment[] {
  const EMOJI_POOL = ['🚀', '🔥', '💡', '💰', '✨', '🎯', '📈', '⚡', '🏆', '👀', '💪', '🏠', '📸', '⭐', '👏', '💥'];
  return captions.map((cap, idx) => {
    if (hasEmoji(cap.text)) {
      return cap;
    }
    const lower = cap.text.toLowerCase();
    let chosen = EMOJI_POOL[idx % EMOJI_POOL.length];

    if (/money|cash|profit|lakh|crore|price|rent|sale|rich|earn|income|payment|rupee|dollar|कमा|पैसे|पैसा|लाख|करोड़|રૂપિયા|પૈસા/i.test(lower)) {
      chosen = '💰';
    } else if (/house|home|room|kitchen|suite|yard|rental|property|apartment|villa|flat|bhk|ghar|मकान|घर|જમીન|મકાન/i.test(lower)) {
      chosen = '🏠';
    } else if (/view|see|look|watch|camera|shoot|video|photo|pic|film|dekho|dekh|देखो|વિડિયો|જુઓ/i.test(lower)) {
      chosen = '👀';
    } else if (/grow|scale|fast|speed|viral|success|win|boost|trending|super|जीत|ગ્રોથ|વાયરલ|સફળ/i.test(lower)) {
      chosen = '🚀';
    } else if (/fire|hot|power|best|top|amazing|insane|killer|blast|धमाका|आग|જબરદસ્ત/i.test(lower)) {
      chosen = '🔥';
    } else if (/ai|tech|smart|code|future|secret|tip|trick|idea|brain|mind|સોલ્યુશન|ટૅક|युक्ति/i.test(lower)) {
      chosen = '💡';
    } else if (/tour|visit|go|chalo|start|join|step|action|plan|चल|ચાલો/i.test(lower)) {
      chosen = '🎯';
    } else if (/love|dil|heart|favorite|like|pasand|प्यार|દિલ|પ્રેમ/i.test(lower)) {
      chosen = '❤️';
    } else if (/laugh|funny|comedy|haha|lol|मज़ा|હસો/i.test(lower)) {
      chosen = '😂';
    } else if (/warning|alert|stop|wait|careful|dhyan|खतरा|ધ્યાન/i.test(lower)) {
      chosen = '⚠️';
    } else if (/shock|secret|unbelievable|crazy|wow|what|omg|हैरान|સનસની/i.test(lower)) {
      chosen = '🤯';
    } else if (/great|awesome|congrats|thank|shabash|बधाई|શાબાશ/i.test(lower)) {
      chosen = '👏';
    } else if (/food|taste|eat|recipe|restaurant|खाना|ખાવા/i.test(lower)) {
      chosen = '🍕';
    } else if (/gym|workout|strong|fit|health|body|ताकत|શક્તિ/i.test(lower)) {
      chosen = '💪';
    }

    const nextText = `${cap.text.trim()} ${chosen}`;
    return {
      ...cap,
      text: nextText,
      words: rebuildWordTimings(nextText, cap.startTime, cap.endTime, cap.words),
    };
  });
}

