export type LanguageOption = string;

export type TargetLanguage = string;

export type WritingScript = 'auto' | 'devanagari' | 'latin' | 'gujarati' | 'native';

export type CaptionPacing = 'reel' | 'balanced' | 'cinematic';

export type CaptionPosition = 'top' | 'center' | 'bottom';

export type CaptionAnimation =
  | 'behind-emerge'
  | 'pop'
  | 'karaoke'
  | 'slide-up'
  | 'kinetic-scale'
  | 'fade'
  | 'none';

export type CaptionDepthLayer = 'auto' | 'behind' | 'front';

export type ReelFxId =
  | 'word-pop'
  | 'bw-cards'
  | 'text-behind'
  | '3d-carousel'
  | 'stacked-word'
  | 'photo-text'
  | 'zoom-blur'
  | 'map-card'
  | 'photo-grid'
  | 'light-flash';

export interface CaptionWord {
  word: string;
  startTime: number;
  endTime: number;
  depthLayer?: CaptionDepthLayer;
}

export type CaptionTextAlign = 'left' | 'center' | 'right';

export interface CaptionSegment {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  originalText: string;
  secondaryText?: string;
  words: CaptionWord[];
  sfx?: string;
  depthLayer?: CaptionDepthLayer;
  verticalOffset?: number;
  horizontalOffset?: number;
  scale?: number;
  rotation?: number;
  textAlign?: CaptionTextAlign;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  textColor?: string;
  highlightColor?: string;
  animation?: CaptionAnimation;
  uppercase?: boolean;
  italic?: boolean;
}

export type CaptionSfxPreset =
  | 'auto'
  | 'diverse'
  | 'none'
  | 'cash-kaching'
  | 'deep-whoosh'
  | 'sword-slice'
  | 'camera-shoot'
  | 'camera-flash'
  | 'fast-whoosh'
  | 'metal-whoosh-hit'
  | 'drop-coin'
  | 'typewriter-typing'
  | 'mouse-click'
  | 'notification-bell'
  | 'wrong-buzzer'
  | 'game-bonus'
  | 'bubble-pop'
  | 'preview-pop'
  | 'riser-cinema'
  | 'pop-blip'
  | 'bass-boom'
  | 'typewriter'
  | 'whoosh-pop'
  | 'warm-chime'
  | 'coin-ding'
  | 'tick-snap';

export interface SfxVideoContext {
  duration?: number;
  width?: number;
  height?: number;
  name?: string;
}

export type CaptionSfxTrigger = 'line' | 'word';

export interface CaptionStyleConfig {
  id: string;
  name: string;
  category: string;
  previewSample: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  textColor: string;
  highlightColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadowBlur: number;
  shadowColor: string;
  backgroundEnabled: boolean;
  backgroundColor: string;
  backgroundOpacity: number;
  backgroundPaddingX: number;
  backgroundPaddingY: number;
  borderRadius: number;
  position: CaptionPosition;
  animation: CaptionAnimation;
  lineHeight: number;
  letterSpacing: number;
  uppercase: boolean;
  italic: boolean;
  verticalOffset?: number;
  horizontalOffset?: number;
  maxWidthPct?: number;
  highlightBoxEnabled?: boolean;
  highlightBoxColor?: string;
  isCustom?: boolean;
  secondaryPreview?: string;
  twoTierStyle?:
    | 'script-yellow'
    | 'red-badge-glow'
    | 'serif-cursive-cozy'
    | 'vox-yellow-bar'
    | 'agency-lime-stack'
    | 'podcast-amber-italic';
  kickerFontFamily?: string;
  kickerColor?: string;
  kickerBgColor?: string;
  kickerUppercase?: boolean;
  glassAccentColor?: string;
  sfxPreset?: CaptionSfxPreset;
  sfxTrigger?: CaptionSfxTrigger;
  sfxVolume?: number;
  behindSubject?: boolean;
  autoSubjectMotion?: boolean;
  subjectMaskThreshold?: number;
  subjectMaskSoftness?: number;
  reelFx?: ReelFxId;
}

export interface VideoMetadata {
  file: File;
  objectUrl: string;
  name: string;
  size: number;
  mimeType: string;
  duration: number;
  width: number;
  height: number;
}
