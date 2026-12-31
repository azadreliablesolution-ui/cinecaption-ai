export type BrollStyle =
  | 'cinematic'
  | 'realistic'
  | 'commercial'
  | 'documentary'
  | 'social';

export type BrollDisplayMode =
  | 'fullscreen'
  | 'pip-br'
  | 'pip-bl'
  | 'pip-tr'
  | 'pip-tl';

export type BrollTransition =
  | 'crossfade'
  | 'fade-black'
  | 'zoom'
  | 'slide'
  | 'cut';

export type BrollAspectRatio =
  | 'original'
  | '9:16'
  | '16:9'
  | '1:1'
  | '4:5';

export type BrollMotionPreset =
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'drift';

export type BrollSourceType =
  | 'ai-motion'
  | 'uploaded-video'
  | 'uploaded-image'
  | 'stock-video';

export type BrollClipStatus =
  | 'suggested'
  | 'generating'
  | 'ready'
  | 'error';

export type BrollExportResolution = '1080p' | '4k';

export interface BrollClip {
  id: string;
  startTime: number;
  endTime: number;
  topic: string;
  category: string;
  dialogueExcerpt: string;
  sceneDescription: string;
  reason: string;
  visualPrompt: string;
  stockQuery?: string;
  style: BrollStyle;
  mode: BrollDisplayMode;
  transition: BrollTransition;
  transitionDuration: number;
  motionPreset: BrollMotionPreset;
  muted: boolean;
  volume: number;
  pipScale: number;
  opacity: number;
  mediaUrl?: string;
  mediaFilename?: string;
  mediaMimeType?: string;
  sourceType: BrollSourceType;
  status: BrollClipStatus;
  errorMessage?: string;
  placementType: 'auto' | 'manual';
}

export interface BrollSuggestion {
  startTime: number;
  endTime: number;
  topic: string;
  category: string;
  dialogueExcerpt: string;
  sceneDescription: string;
  reason: string;
  visualPrompt: string;
  stockQuery?: string;
  suggestedStyle: BrollStyle;
  suggestedMode: BrollDisplayMode;
  suggestedTransition: BrollTransition;
  motionPreset: BrollMotionPreset;
}

export interface BrollAnalysisResult {
  videoSummary: string;
  dominantMood: string;
  detectedThemes: string[];
  detectedObjects: string[];
  detectedActions: string[];
  sceneCount: number;
  analyzedAt: string;
  suggestions: BrollSuggestion[];
}

export interface BrollMusicTrack {
  name: string;
  url: string;
  filename: string;
  mimeType: string;
  duration: number;
  volume: number;
  loop: boolean;
}

export type BrollStockProvider = 'pixabay' | 'wikimedia' | 'nasa';

export interface BrollStockResult {
  id: string;
  title: string;
  author: string;
  duration: number;
  width: number;
  height: number;
  thumbnailUrl: string;
  previewUrl?: string;
  downloadUrl: string;
  pageUrl: string;
  provider: BrollStockProvider;
  license?: string;
}

export interface BrollExportJob {
  jobId: string;
  status: 'queued' | 'preparing' | 'compositing' | 'encoding' | 'done' | 'error';
  progress: number;
  stage: string;
  message: string;
  downloadUrl?: string;
  filename?: string;
  sizeBytes?: number;
  error?: string;
  resolution: BrollExportResolution;
  aspectRatio: BrollAspectRatio;
}

export interface BrollStyleOption {
  id: BrollStyle;
  label: string;
  description: string;
  promptSuffix: string;
}

export const BROLL_STYLE_OPTIONS: BrollStyleOption[] = [
  {
    id: 'cinematic',
    label: 'Cinematic',
    description: 'Anamorphic lighting, rich film contrast, shallow depth of field',
    promptSuffix:
      'cinematic 35mm film still, anamorphic lens flare, shallow depth of field, moody volumetric lighting, rich color grading, ultra sharp, photorealistic, no text or watermarks',
  },
  {
    id: 'realistic',
    label: 'Realistic',
    description: 'Natural authentic camera footage look, lifelike textures',
    promptSuffix:
      'photorealistic DSLR candid photograph, natural daylight, authentic real-world textures, accurate skin and material tones, documentary sharpness, no text or watermarks',
  },
  {
    id: 'commercial',
    label: 'Commercial',
    description: 'Sleek studio advertising polish, crisp clean composition',
    promptSuffix:
      'high-end commercial advertising hero shot, crisp studio rim lighting, spotless composition, vibrant balanced colors, 8k agency quality, no text or watermarks',
  },
  {
    id: 'documentary',
    label: 'Documentary',
    description: 'Story-driven editorial realism, raw atmosphere and detail',
    promptSuffix:
      'award-winning documentary photography, authentic atmospheric environment, subtle film grain, editorial framing, emotional storytelling, no text or watermarks',
  },
  {
    id: 'social',
    label: 'Instagram Reel',
    description: 'Bold punchy colors, high energy framing made for vertical feeds',
    promptSuffix:
      'eye-catching viral social media reel visual, vibrant high-contrast modern aesthetic, dynamic foreground framing, crisp energetic lighting, no text or watermarks',
  },
];

export const BROLL_TRANSITION_OPTIONS: Array<{ id: BrollTransition; label: string }> = [
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'fade-black', label: 'Fade Dip' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'slide', label: 'Slide' },
  { id: 'cut', label: 'Hard Cut' },
];

export const BROLL_MODE_OPTIONS: Array<{ id: BrollDisplayMode; label: string }> = [
  { id: 'fullscreen', label: 'Full Screen' },
  { id: 'pip-br', label: 'PiP Bottom-Right' },
  { id: 'pip-bl', label: 'PiP Bottom-Left' },
  { id: 'pip-tr', label: 'PiP Top-Right' },
  { id: 'pip-tl', label: 'PiP Top-Left' },
];

export const BROLL_ASPECT_OPTIONS: Array<{
  id: BrollAspectRatio;
  label: string;
  subtitle: string;
}> = [
  { id: 'original', label: 'Original', subtitle: 'Match source' },
  { id: '9:16', label: '9:16', subtitle: 'Vertical Reel' },
  { id: '16:9', label: '16:9', subtitle: 'YouTube' },
  { id: '1:1', label: '1:1', subtitle: 'Square' },
  { id: '4:5', label: '4:5', subtitle: 'Instagram Post' },
];

export const BROLL_MOTION_OPTIONS: Array<{ id: BrollMotionPreset; label: string }> = [
  { id: 'zoom-in', label: 'Slow Zoom In' },
  { id: 'zoom-out', label: 'Slow Zoom Out' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
  { id: 'drift', label: 'Cinema Drift' },
];
