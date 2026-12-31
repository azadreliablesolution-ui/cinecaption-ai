import type {
  CaptionSegment,
  CaptionSfxPreset,
  CaptionStyleConfig,
  SfxVideoContext,
} from '../types/caption';

export interface SoundAssetDefinition {
  id: string;
  label: string;
  icon: string;
  category:
    | 'Impacts'
    | 'Money & Wins'
    | 'Clicks & Tech'
    | 'Alerts & Chimes'
    | 'Transitions'
    | 'Reels & Pop';
  url: string;
  hint: string;
  volumeBoost?: number;
}

export const SOUND_EFFECT_ASSETS: SoundAssetDefinition[] = [
  // Money & Wins
  {
    id: 'cash-kaching',
    label: 'Cash Ka-Ching',
    icon: '💰',
    category: 'Money & Wins',
    url: '/assets/aistudio/modestas123123-cash-register-kaching-sound-effect-125042_08ba6361.mp3',
    hint: 'Cash register ka-ching for money, sales, profit & business',
    volumeBoost: 0.95,
  },
  {
    id: 'drop-coin',
    label: 'Drop Coin',
    icon: '🪙',
    category: 'Money & Wins',
    url: '/assets/aistudio/freesound_gamestudio-drop-coin-384921__1__fa8ac6d3.mp3',
    hint: 'Gold coin clink for tips, price & savings',
    volumeBoost: 1.0,
  },
  {
    id: 'game-bonus',
    label: 'Game Bonus Fanfare',
    icon: '⭐',
    category: 'Money & Wins',
    url: '/assets/aistudio/universfield-game-bonus-02-294436_a819cdf2.mp3',
    hint: 'Level up / victory sparkle fanfare',
    volumeBoost: 0.85,
  },

  // Impacts & Hits
  {
    id: 'deep-whoosh',
    label: 'Deep Bass Whoosh',
    icon: '💨',
    category: 'Impacts',
    url: '/assets/aistudio/Deep_Whoosh_Sound_Effect___By_Ashish_Editz___01_4ad4f907.mp3',
    hint: 'Heavy cinematic bass swoosh for punchlines & hooks',
    volumeBoost: 0.9,
  },
  {
    id: 'fast-whoosh',
    label: 'Fast Air Whoosh',
    icon: '🌪️',
    category: 'Transitions',
    url: '/assets/aistudio/dragon-studio-simple-whoosh-382724_c2efd9d9.mp3',
    hint: 'Quick clean whip whoosh for fast words & slide-ups',
    volumeBoost: 1.0,
  },
  {
    id: 'metal-whoosh-hit',
    label: 'Metal Whoosh Hit',
    icon: '🔨',
    category: 'Impacts',
    url: '/assets/aistudio/floraphonic-metal-whoosh-hit-4-201906_9df16fed.mp3',
    hint: 'Heavy metal impact thud for dramatic shock & emphasis',
    volumeBoost: 0.88,
  },
  {
    id: 'sword-slice',
    label: 'Sword Slash',
    icon: '⚔️',
    category: 'Impacts',
    url: '/assets/aistudio/dragon-studio-sword-slice-393847_f8f92bb5.mp3',
    hint: 'Sharp blade slice for cuts, viral hooks & energy',
    volumeBoost: 0.9,
  },
  {
    id: 'riser-cinema',
    label: 'Cinema Riser',
    icon: '📈',
    category: 'Transitions',
    url: '/assets/aistudio/riser_1e9e0983.mp3',
    hint: 'Suspense build-up tension riser',
    volumeBoost: 0.82,
  },

  // Clicks & Tech
  {
    id: 'camera-shoot',
    label: 'Camera Shutter',
    icon: '📸',
    category: 'Clicks & Tech',
    url: '/assets/aistudio/Camera_Shoot_2_7c274302.mp3',
    hint: 'Mechanical SLR camera shutter click',
    volumeBoost: 1.0,
  },
  {
    id: 'camera-flash',
    label: 'Camera Flash',
    icon: '⚡',
    category: 'Clicks & Tech',
    url: '/assets/aistudio/malarbrush-camera-flash-204151_abd8a76f.mp3',
    hint: 'Bright strobe photo flash sound',
    volumeBoost: 0.95,
  },
  {
    id: 'typewriter-typing',
    label: 'Keyboard Typing',
    icon: '⌨️',
    category: 'Clicks & Tech',
    url: '/assets/aistudio/AUD-20240925-WA0013_aad3889d.mp3',
    hint: 'Satisfying mechanical keyboard keystrokes',
    volumeBoost: 0.95,
  },
  {
    id: 'mouse-click',
    label: 'Mouse Click',
    icon: '🖱️',
    category: 'Clicks & Tech',
    url: '/assets/aistudio/matthewvakaliuk73627-mouse-click-290204_075e17bd.mp3',
    hint: 'Crisp tactile desktop mouse click',
    volumeBoost: 1.05,
  },

  // Alerts & Chimes
  {
    id: 'notification-bell',
    label: 'Notification Bell',
    icon: '🔔',
    category: 'Alerts & Chimes',
    url: '/assets/aistudio/dragon-studio-notification-sound-effect-372475_3b6c199a.mp3',
    hint: 'Modern chime ping for alerts, questions & tips',
    volumeBoost: 0.95,
  },
  {
    id: 'wrong-buzzer',
    label: 'Wrong Buzzer',
    icon: '❌',
    category: 'Alerts & Chimes',
    url: '/assets/aistudio/freesound_community-wrong-47985_9c693748.mp3',
    hint: 'Negative alert buzz strictly for mistakes, myths & warnings',
    volumeBoost: 0.85,
  },

  // Reels & Pop
  {
    id: 'bubble-pop',
    label: 'Bubble Pop Blip',
    icon: '🫧',
    category: 'Reels & Pop',
    url: '/assets/aistudio/yt1s_nYWSz5R_d7173186.mp3',
    hint: 'Playful crisp bubble pop',
    volumeBoost: 1.0,
  },
  {
    id: 'preview-pop',
    label: 'Upbeat Stinger',
    icon: '🎵',
    category: 'Reels & Pop',
    url: '/assets/aistudio/preview_e90ee601.mp3',
    hint: 'Musical pop / upbeat transition punch',
    volumeBoost: 0.88,
  },
];

export interface SfxPresetOption {
  value: CaptionSfxPreset;
  label: string;
  icon: string;
  hint: string;
}

export const SFX_PRESET_OPTIONS: SfxPresetOption[] = [
  {
    value: 'auto',
    label: 'Auto (Match Text & Video)',
    icon: '✨',
    hint: 'Matches each caption sound to the spoken text and active video style',
  },
  {
    value: 'diverse',
    label: 'Smart Varied (No Repeats)',
    icon: '🎲',
    hint: 'Varies text-matched sounds cleanly across lines without harsh glitches',
  },
  ...SOUND_EFFECT_ASSETS.map((asset) => ({
    value: asset.id as CaptionSfxPreset,
    label: asset.label,
    icon: asset.icon,
    hint: asset.hint,
  })),
  {
    value: 'none',
    label: 'Off (No Sound Effects)',
    icon: '🔇',
    hint: 'Mute caption sound effects',
  },
];

// Remap legacy/removed sound IDs (including glitch) to crisp clean alternatives
const LEGACY_MAP: Record<string, string> = {
  'pop-blip': 'bubble-pop',
  'bass-boom': 'deep-whoosh',
  typewriter: 'typewriter-typing',
  'whoosh-pop': 'fast-whoosh',
  'warm-chime': 'notification-bell',
  'cyber-zap': 'fast-whoosh',
  'glitch-cyber': 'mouse-click',
  'coin-ding': 'drop-coin',
  'tick-snap': 'mouse-click',
};

export function sanitizeSfxId(sfxId: string): string {
  return LEGACY_MAP[sfxId] || sfxId;
}

export function getSoundAsset(id: string): SoundAssetDefinition | undefined {
  const canonical = sanitizeSfxId(id);
  return SOUND_EFFECT_ASSETS.find((a) => a.id === canonical);
}

export function getSfxLabel(sfxId?: string | null): string {
  if (!sfxId || sfxId === 'auto') return 'Auto (Text + Video)';
  if (sfxId === 'diverse') return 'Smart Varied';
  if (sfxId === 'none') return 'Off';
  const canonical = sanitizeSfxId(sfxId);
  const found = SOUND_EFFECT_ASSETS.find((a) => a.id === canonical);
  if (found) return `${found.icon} ${found.label}`;
  return canonical;
}

export function getSfxIcon(sfxId?: string | null): string {
  if (!sfxId || sfxId === 'auto') return '✨';
  if (sfxId === 'diverse') return '🎲';
  if (sfxId === 'none') return '🔇';
  const canonical = sanitizeSfxId(sfxId);
  const found = SOUND_EFFECT_ASSETS.find((a) => a.id === canonical);
  return found ? found.icon : '🔊';
}

// Global AudioContext and AudioBuffer memory cache
let sharedCtx: AudioContext | null = null;
const audioBufferCache = new Map<string, AudioBuffer>();
const inFlightFetches = new Map<string, Promise<AudioBuffer | null>>();

// Voice & cooldown management to stop muddiness, clipping & rapid double-fires
const lastTriggerTimeByCtx = new WeakMap<AudioContext, number>();
const lastWordTriggerTimeByCtx = new WeakMap<AudioContext, number>();
const activePreviewVoices: Array<{ source: AudioBufferSourceNode; gain: GainNode }> = [];

export function getSharedSfxContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

export function resumeSharedSfxContext(): void {
  const ctx = getSharedSfxContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export async function fetchAndDecodeAudio(
  ctx: AudioContext,
  url: string
): Promise<AudioBuffer | null> {
  const cacheKey = `${ctx.sampleRate}:${url}`;
  if (audioBufferCache.has(cacheKey)) {
    return audioBufferCache.get(cacheKey)!;
  }
  if (inFlightFetches.has(cacheKey)) {
    return inFlightFetches.get(cacheKey)!;
  }

  const promise = (async () => {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const arrayBuf = await resp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      audioBufferCache.set(cacheKey, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      inFlightFetches.delete(cacheKey);
    }
  })();

  inFlightFetches.set(cacheKey, promise);
  return promise;
}

export async function preloadAllSoundBuffers(ctx?: AudioContext): Promise<void> {
  const targetCtx = ctx || getSharedSfxContext();
  if (!targetCtx) return;
  await Promise.allSettled(
    SOUND_EFFECT_ASSETS.map((asset) => fetchAndDecodeAudio(targetCtx, asset.url))
  );
}

// Curated clean pools matched by video style & pacing (never includes glitch or harsh wrong-buzzer)
const CINEMATIC_BEHIND_POOL = [
  'deep-whoosh',
  'fast-whoosh',
  'camera-shoot',
  'notification-bell',
  'sword-slice',
  'metal-whoosh-hit',
];

const STUDIO_EDITORIAL_POOL = [
  'mouse-click',
  'fast-whoosh',
  'notification-bell',
  'typewriter-typing',
  'bubble-pop',
  'preview-pop',
];

const VIRAL_REEL_POP_POOL = [
  'bubble-pop',
  'fast-whoosh',
  'preview-pop',
  'mouse-click',
  'camera-flash',
  'notification-bell',
];

const GENERAL_CLEAN_POOL = [
  'fast-whoosh',
  'notification-bell',
  'bubble-pop',
  'mouse-click',
  'deep-whoosh',
];

function getVideoStylePool(
  style: CaptionStyleConfig,
  videoContext?: SfxVideoContext
): string[] {
  const idLower = (style.id || '').toLowerCase();
  const nameLower = (style.name || '').toLowerCase();
  const catLower = (style.category || '').toLowerCase();
  const videoNameLower = (videoContext?.name || '').toLowerCase();
  const isVerticalReel =
    Boolean(videoContext?.height && videoContext?.width && videoContext.height > videoContext.width) ||
    Boolean(videoContext?.duration && videoContext.duration <= 45);

  if (
    style.behindSubject ||
    catLower.includes('behind') ||
    idLower.includes('dubai') ||
    idLower.includes('real-estate') ||
    idLower.includes('rental') ||
    idLower.includes('condo') ||
    idLower.includes('media-clinic') ||
    videoNameLower.includes('estate') ||
    videoNameLower.includes('property')
  ) {
    return CINEMATIC_BEHIND_POOL;
  }

  if (
    idLower.includes('red-box') ||
    idLower.includes('rewrite') ||
    idLower.includes('podcast') ||
    idLower.includes('vox') ||
    nameLower.includes('editorial') ||
    nameLower.includes('studio') ||
    catLower.includes('cinema')
  ) {
    return STUDIO_EDITORIAL_POOL;
  }

  if (
    isVerticalReel ||
    style.animation === 'pop' ||
    style.animation === 'kinetic-scale' ||
    catLower.includes('viral') ||
    catLower.includes('creator')
  ) {
    return VIRAL_REEL_POP_POOL;
  }

  return GENERAL_CLEAN_POOL;
}

export function resolveSfxForCaption(
  text: string,
  style: CaptionStyleConfig,
  captionIndex = 0,
  videoContext?: SfxVideoContext
): string {
  const configured = style.sfxPreset ?? 'auto';
  if (configured === 'none') return 'none';

  if (configured !== 'auto' && configured !== 'diverse') {
    return sanitizeSfxId(configured);
  }

  const normalized = text.trim().toLowerCase();
  const pool = getVideoStylePool(style, videoContext);

  // 1. Money, ROI, property deal, investment, revenue, prices
  if (
    /₹|\$|%|crore|lakh|profit|money|paisa|earn|rich|dollar|cash|revenue|bill|sale|cost|tax|roi|price|budget|offer|overpay|wealthy|पैसे|लाख|करोड़|કમાણી|નફો/i.test(
      normalized
    )
  ) {
    return captionIndex % 2 === 0 ? 'cash-kaching' : 'drop-coin';
  }

  // 2. Explicit warnings, mistakes, myths, negative contrast (only trigger buzzer when text is clearly warning/negative)
  if (
    /\b(warning|wrong|mistake|fail|myth|fake|never|red flags?|missed out|galat)\b|गलत|ખોટું/i.test(
      normalized
    )
  ) {
    return 'wrong-buzzer';
  }

  // 3. Camera, photos, real estate tours, visual spotlight
  if (
    /\b(camera|photo|picture|pic|shoot|shot|selfie|pose|tour|view|seen|noticed|showcase|look)\b|फोटो|तस्वीर/i.test(
      normalized
    )
  ) {
    return captionIndex % 2 === 0 ? 'camera-shoot' : 'camera-flash';
  }

  // 4. Scripting, writing, notes, copy, words, books
  if (
    /\b(script|scripting|rewrite|write|words|type|notes|book|read|paper|doc|caption|details)\b|लिखो|વાંચો/i.test(
      normalized
    )
  ) {
    return captionIndex % 2 === 0 ? 'typewriter-typing' : 'mouse-click';
  }

  // 5. Tech, digital, marketing, brand, online, click, steps, numbers
  if (
    /^(step|tip|rule|point|first|second|third|\d+\.)\b|\b(digital|brand|marketing|ai|app|code|tech|online|social media|click|tap|dm|link|follow|share)\b|स्मार्ट|ટેક/i.test(
      normalized
    )
  ) {
    return captionIndex % 2 === 0 ? 'mouse-click' : 'fast-whoosh';
  }

  // 6. Success, growth, trust, wins, bonus, luxury milestones
  if (
    /\b(win|bonus|best|great|super|top|congrats|success|growth|grow|trust|golden|visa|dream|champion|smart|100%)\b|जीत|સફળતા/i.test(
      normalized
    )
  ) {
    return captionIndex % 2 === 0 ? 'game-bonus' : 'notification-bell';
  }

  // 7. Questions & hooks
  if (/\?$/.test(normalized) || /\b(why|how|what if|would you|did you know|kya|kaise)\b/i.test(normalized)) {
    return style.behindSubject ? 'notification-bell' : 'bubble-pop';
  }

  // 8. High-energy action hooks, cuts, punchlines
  if (
    /!|boom|crazy|secret|shock|dhamaka|viral|power|flip|negotiate|sold fast|beyond limits|धमाका|જબરદસ્ત/i.test(
      normalized
    )
  ) {
    return captionIndex % 2 === 0 ? 'sword-slice' : 'deep-whoosh';
  }

  // 9. Opening line hook matches video & template vibe cleanly
  if (captionIndex === 0) {
    if (style.behindSubject) return 'deep-whoosh';
    if (style.highlightBoxEnabled) return 'fast-whoosh';
    return 'bubble-pop';
  }

  // 10. Context-matched rotation using the active video & template personality pool
  if (configured === 'diverse') {
    const cleanPool = pool.concat(['drop-coin', 'camera-shoot', 'preview-pop']);
    return cleanPool[Math.abs(captionIndex) % cleanPool.length];
  }

  return pool[Math.abs(captionIndex) % pool.length];
}

export function resolveSfxForCaptionSegment(
  cap: CaptionSegment,
  style: CaptionStyleConfig,
  index = 0,
  videoContext?: SfxVideoContext
): string {
  if (cap.sfx && cap.sfx !== 'auto' && cap.sfx !== 'diverse') {
    return sanitizeSfxId(cap.sfx);
  }
  return resolveSfxForCaption(cap.text, style, index, videoContext);
}

/**
 * Picks a short, crisp subtle micro-tick SFX for per-word triggers after word #0
 * so rapid words never pile up multi-second booms/buzzers on top of each other.
 */
export function resolveWordTickSfx(
  wordText: string,
  lineSfxId: string,
  style: CaptionStyleConfig
): string {
  const cleanWord = wordText.trim().toLowerCase();
  if (/₹|\$|%|crore|lakh|\d+k/i.test(cleanWord)) return 'drop-coin';
  if (lineSfxId === 'typewriter-typing' || lineSfxId === 'mouse-click') return 'mouse-click';
  if (style.behindSubject || lineSfxId.includes('whoosh') || lineSfxId === 'sword-slice') {
    return 'fast-whoosh';
  }
  if (style.highlightBoxEnabled) return 'mouse-click';
  return 'bubble-pop';
}

// Gentle warm synthetic fallback only if MP3 buffer hasn't finished decoding yet
function triggerSynthFallback(
  ctx: AudioContext,
  destination: AudioNode,
  sfxId: string,
  volume = 0.65,
  isSubtleWord = false
): void {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  const level = Math.max(0.01, Math.min(0.65, volume * (isSubtleWord ? 0.35 : 0.65)));
  master.gain.setValueAtTime(0.001, now);
  master.gain.linearRampToValueAtTime(level, now + 0.008);
  master.connect(destination);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  if (sfxId.includes('whoosh') || sfxId.includes('sword') || sfxId.includes('riser')) {
    const dur = isSubtleWord ? 0.09 : 0.19;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + dur * 0.45);
    osc.frequency.exponentialRampToValueAtTime(110, now + dur);
    gain.gain.setValueAtTime(0.85, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    return;
  }

  if (sfxId.includes('cash') || sfxId.includes('coin') || sfxId.includes('bonus')) {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.7, now);
    osc.frequency.setValueAtTime(1318.5, now + 0.045);
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.26);
    return;
  }

  // Crisp subtle click/pop
  const dur = isSubtleWord ? 0.05 : 0.08;
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(460, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + dur * 0.5);
  gain.gain.setValueAtTime(0.65, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

function scheduleBufferedVoice(
  ctx: AudioContext,
  destination: AudioNode,
  buffer: AudioBuffer,
  effectiveVolume: number,
  isSubtleWord: boolean,
  isLivePreview: boolean
): void {
  const now = ctx.currentTime;

  // In live preview, smoothly fade out older voices if > 1 already playing so audio stays punchy & never muddies
  if (isLivePreview) {
    while (activePreviewVoices.length >= 2) {
      const oldest = activePreviewVoices.shift();
      if (oldest) {
        try {
          oldest.gain.gain.cancelScheduledValues(now);
          oldest.gain.gain.setValueAtTime(oldest.gain.gain.value, now);
          oldest.gain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
          oldest.source.stop(now + 0.045);
        } catch {
          // ignore already stopped voice
        }
      }
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const gainNode = ctx.createGain();
  const maxDur = isSubtleWord ? 0.16 : Math.min(buffer.duration, 1.35);
  const fadeOutDur = isSubtleWord ? 0.045 : 0.09;
  const fadeOutStart = Math.max(0.02, maxDur - fadeOutDur);

  // Smooth attack + decay envelope prevents digital clicks & long overlapping tails
  gainNode.gain.setValueAtTime(0.0005, now);
  gainNode.gain.linearRampToValueAtTime(effectiveVolume, now + 0.006);
  gainNode.gain.setValueAtTime(effectiveVolume, now + fadeOutStart);
  gainNode.gain.linearRampToValueAtTime(0.0001, now + maxDur);

  source.connect(gainNode);
  gainNode.connect(destination);

  const entry = { source, gain: gainNode };
  if (isLivePreview) {
    activePreviewVoices.push(entry);
    source.onended = () => {
      const idx = activePreviewVoices.indexOf(entry);
      if (idx >= 0) activePreviewVoices.splice(idx, 1);
    };
  }

  source.start(now);
  source.stop(now + maxDur + 0.01);
}

export function triggerSoundEffect(
  ctx: AudioContext,
  destination: AudioNode,
  sfxId: string,
  volume = 0.65,
  isSubtleWord = false
): void {
  if (!sfxId || sfxId === 'none') return;
  const canonicalId = sanitizeSfxId(sfxId);
  const asset = getSoundAsset(canonicalId);

  const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (isSubtleWord) {
    const prevWordMs = lastWordTriggerTimeByCtx.get(ctx) ?? 0;
    if (perfNow - prevWordMs < 145) return;
    lastWordTriggerTimeByCtx.set(ctx, perfNow);
  } else {
    const prevLineMs = lastTriggerTimeByCtx.get(ctx) ?? 0;
    if (perfNow - prevLineMs < 85) return;
    lastTriggerTimeByCtx.set(ctx, perfNow);
  }

  const effectiveVolume =
    Math.max(0, Math.min(1, volume)) *
    (asset?.volumeBoost ?? 1.0) *
    (isSubtleWord ? 0.3 : 0.68);

  if (effectiveVolume <= 0.001) return;

  const isLivePreview = ctx === sharedCtx && destination === ctx.destination;
  const cacheKey = asset ? `${ctx.sampleRate}:${asset.url}` : null;
  const cachedBuffer = cacheKey ? audioBufferCache.get(cacheKey) : null;

  if (cachedBuffer) {
    scheduleBufferedVoice(ctx, destination, cachedBuffer, effectiveVolume, isSubtleWord, isLivePreview);
    return;
  }

  // Load real MP3 buffer immediately if missing; play clean subtle synth fallback so user isn't left in silence
  if (asset) {
    fetchAndDecodeAudio(ctx, asset.url)
      .then((decoded) => {
        // Only play decoded sound automatically if it was an explicit audition (not delayed mid-playback)
        if (!decoded && !isSubtleWord) {
          triggerSynthFallback(ctx, destination, canonicalId, effectiveVolume, isSubtleWord);
        }
      })
      .catch(() => {});
  }
  triggerSynthFallback(ctx, destination, canonicalId, effectiveVolume, isSubtleWord);
}

export function playSoundEffect(sfxId: string, volume = 0.65, isSubtleWord = false): void {
  if (!sfxId || sfxId === 'none') return;
  const ctx = getSharedSfxContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        triggerSoundEffect(ctx, ctx.destination, sfxId, volume, isSubtleWord);
      })
      .catch(() => {});
    return;
  }
  triggerSoundEffect(ctx, ctx.destination, sfxId, volume, isSubtleWord);
}

export const playCaptionSfx = playSoundEffect;

const DEFAULT_FALLBACK_STYLE: CaptionStyleConfig = {
  id: 'auto-default',
  name: 'Auto',
  category: 'Reels & Viral',
  previewSample: '',
  fontFamily: 'sans-serif',
  fontSize: 36,
  fontWeight: 800,
  textColor: '#FFFFFF',
  highlightColor: '#FFFFFF',
  outlineColor: '#000000',
  outlineWidth: 0,
  shadowBlur: 12,
  shadowColor: 'rgba(0,0,0,0.8)',
  backgroundEnabled: false,
  backgroundColor: '#000000',
  backgroundOpacity: 0.7,
  backgroundPaddingX: 14,
  backgroundPaddingY: 8,
  borderRadius: 10,
  position: 'bottom',
  animation: 'pop',
  lineHeight: 1.15,
  letterSpacing: 0,
  uppercase: false,
  italic: false,
  sfxPreset: 'auto',
  sfxTrigger: 'line',
};

export function assignDiverseSoundEffects(
  captions: CaptionSegment[],
  style: CaptionStyleConfig = DEFAULT_FALLBACK_STYLE,
  videoContext?: SfxVideoContext
): CaptionSegment[] {
  const pool = getVideoStylePool(style, videoContext);
  let lastPicked = '';
  return captions.map((cap, index) => {
    let picked = resolveSfxForCaption(
      cap.text,
      { ...style, sfxPreset: 'auto' },
      index,
      videoContext
    );
    if (picked === lastPicked) {
      const altIdx = (pool.indexOf(picked) + 1 + index) % pool.length;
      picked = pool[altIdx];
    }
    lastPicked = picked;
    return {
      ...cap,
      sfx: picked,
    };
  });
}
