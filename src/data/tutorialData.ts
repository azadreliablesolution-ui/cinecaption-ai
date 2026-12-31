export type TutorialIconName =
  | 'Rocket'
  | 'Upload'
  | 'Captions'
  | 'Palette'
  | 'SlidersHorizontal'
  | 'Film'
  | 'Sparkles'
  | 'Clapperboard'
  | 'Download';

export type TutorialActionType =
  | 'upload'
  | 'captions'
  | 'templates'
  | 'video-templates'
  | 'reel-fx'
  | 'broll'
  | 'ai-engine'
  | 'timeline'
  | 'export'
  | 'start-tour';

export interface TutorialStep {
  title: string;
  description: string;
  location?: string;
}

export interface TutorialShortcut {
  keys: string[];
  label: string;
}

export interface InterfaceMapZone {
  label: string;
  detail: string;
  highlighted?: boolean;
}

export interface RecordingScriptCue {
  time: string;
  visual: string;
  narration: string;
}

export interface TutorialChapter {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  readTime: string;
  icon: TutorialIconName;
  accent: 'violet' | 'cyan' | 'amber' | 'emerald' | 'blue';
  summary: string;
  keywords: string[];
  /** Leave undefined until a real recorded screen tutorial video is added. */
  videoUrl?: string;
  subtitleUrl?: string;
  expectedFilename?: string;
  expectedSubtitleFilename?: string;
  targetDuration?: string;
  videoCaption?: string;
  recordingScript?: RecordingScriptCue[];
  interfaceMap: {
    heading: string;
    zones: InterfaceMapZone[];
  };
  steps: TutorialStep[];
  tips: string[];
  shortcuts: TutorialShortcut[];
  tryIt?: {
    label: string;
    action: TutorialActionType;
  };
}

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  {
    id: 'getting-started',
    number: 1,
    title: 'Getting Started',
    subtitle: 'Sign in with Google, understand the studio, and start your first project.',
    readTime: '2 min read',
    icon: 'Rocket',
    accent: 'violet',
    summary:
      'Welcome to CineCaption AI. In this first chapter you will learn how to sign in safely with Google, find every main editing section, and start a fresh video project.',
    keywords: ['login', 'google', 'sign in', 'dashboard', 'workspace', 'new project', 'logout', 'panels', 'interface', 'beginner'],
    expectedFilename: '01-getting-started.mp4',
    expectedSubtitleFilename: '01-getting-started.vtt',
    targetDuration: '2–3 min',
    videoCaption: 'Recorded walkthrough for signing in and touring the workspace.',
    recordingScript: [
      { time: '0:00', visual: 'CineCaption AI Login page (1920x1080)', narration: 'Namaste dosto! CineCaption AI me aapka swagat hai. Is pehle tutorial me hum Google Sign-In aur poore dashboard ko samjhenge.' },
      { time: '0:25', visual: 'Click "Continue with Google" and sign in', narration: 'Sabse pehle white Continue with Google button par click karein aur apna Google account select karein. Aapka workspace bilkul private rehta hai.' },
      { time: '1:00', visual: 'Slowly hover across top navigation bar buttons', narration: 'Upar navigation bar me aapko saare main tools milenge — Captions, Templates, Video Templates, Reel FX, AI B-Roll Studio, AI Engine, Timeline aur Tutorial.' },
      { time: '1:45', visual: 'Show 3-pane studio layout & bottom panel collapse icons', narration: 'Jab video load hota hai, left me Captions list, beech me Live Preview aur right me Templates/Text Style panel dikhta hai. Side rail ke bottom icons se panels collapse bhi kar sakte hain.' },
      { time: '2:20', visual: 'Highlight Upload Video button & logout icon (Outro)', narration: 'Naya project shuru karne ke liye top-right Upload Video click karein. Agle chapter me hum video upload aur preview karna seekhenge!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Top Navigation & Workspace Zones',
      zones: [
        { label: 'Top Navigation Bar', detail: 'Captions · Templates · Video Templates · Reel FX · AI B-Roll Studio · AI Engine · Timeline · Tutorial', highlighted: true },
        { label: 'Left Tool Rail (Desktop)', detail: 'Captions · AI Engine · Fonts · Prepare · Shot Keys · Collapse Panel toggles' },
        { label: 'Center Preview Stage', detail: 'Live video player with draggable Behind Subject and In Front captions' },
        { label: 'Right Inspector Panel', detail: 'Templates (78 styles), Video Templates, Text Style controls, and AI Generator' },
        { label: 'Bottom Timeline', detail: 'Multi-track Behind Subject & In Front layers, waveform, zoom, and Shift+Click selection' },
      ],
    },
    steps: [
      {
        title: 'Sign in with your Google account',
        description:
          'When you open CineCaption AI, click the white "Continue with Google" button on the sign-in screen. Select your Google account to unlock your private editing workspace. You can sign out anytime using the logout icon in the top-right corner next to your profile picture.',
        location: 'Sign-In Screen → Continue with Google',
      },
      {
        title: 'Explore the top navigation bar',
        description:
          'Along the top bar you will see all main editing sections: Captions, Templates, Video Templates, Reel FX, AI B-Roll Studio, AI Engine, Timeline, and this Tutorial button. On mobile phones, use the compact tab row right under the header to switch between Captions, Preview, Templates, AI, and Shot Keys.',
        location: 'Top Navigation Bar',
      },
      {
        title: 'Understand the 3-pane editing studio',
        description:
          'Once a video is loaded, the studio gives you three clear areas: the left pane holds your numbered caption list (or AI Engine / Shot Keys), the center shows your live video preview, and the right pane holds Templates, Video Templates, and Text Style controls. Underneath sits the full timeline.',
        location: 'Main Editor',
      },
      {
        title: 'Start a new project',
        description:
          'To start a new project, click "Upload Video" in the top-right corner (or drag a file into the upload box). If you want to practice first without your own footage, scroll to Video Templates on the home screen and load a ready-made demo video.',
        location: 'Top-Right → Upload Video',
      },
      {
        title: 'Open or collapse side panels for extra room',
        description:
          'On desktop screens, use the two small panel icons at the bottom of the slim far-left tool rail to hide or show the left and right panels whenever you want a wider video preview.',
        location: 'Far-Left Rail → Bottom Panel Toggles',
      },
    ],
    tips: [
      'Your files and edits stay private inside your signed-in Google account.',
      'You can restart the Interactive Guided Tour anytime from the "Start Interactive Tour" button inside this Tutorial Center.',
      'Click the "Shot Keys" icon on the left rail (or press ?) whenever you want a quick cheat sheet of keyboard shortcuts.',
    ],
    shortcuts: [
      { keys: ['?'], label: 'Open or close Shot Keys shortcut guide' },
      { keys: ['Space'], label: 'Play or pause your video preview' },
    ],
    tryIt: {
      label: 'Start Interactive Tour',
      action: 'start-tour',
    },
  },
  {
    id: 'upload-video',
    number: 2,
    title: 'Upload Your Video',
    subtitle: 'Supported formats, size limits, video preview, and playback controls.',
    readTime: '2 min read',
    icon: 'Upload',
    accent: 'blue',
    summary:
      'Bring your own footage or Reels into CineCaption AI and learn how to smoothly play, pause, skip, mute, and inspect your clip inside the preview stage.',
    keywords: ['upload', 'mp4', 'mov', 'webm', '100mb', 'format', 'size', 'preview', 'play', 'pause', 'speed', 'safe zone', 'mute', 'replace'],
    expectedFilename: '02-upload-video.mp4',
    expectedSubtitleFilename: '02-upload-video.vtt',
    targetDuration: '2–3 min',
    videoCaption: 'Recorded walkthrough showing file upload and preview playback controls.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + home screen upload dropzone', narration: 'Is chapter me hum seekhenge apna video kaise upload karein aur preview player ke controls kaise use karein.' },
      { time: '0:25', visual: 'Drag a sample MP4 clip (under 100 MB) into dropzone', narration: 'CineCaption AI MP4, MOV aur WebM files support karta hai — 100 MB tak. Bas video drag & drop karein ya Select Video from Computer par click karein.' },
      { time: '1:05', visual: 'Center video preview framed cleanly (9:16 or 16:9)', narration: 'Aapka video apni original shape me perfectly centered dikhta hai, bina stretch ya crop hue.' },
      { time: '1:35', visual: 'Click Play/Pause, ±5s skip, 1x speed, Safe Zone, Mute & SFX', narration: 'Space ya Play button se video chalayein. Neeche se 5 second skip, playback speed, Safe Zone guide, SFX aur Mute toggle kar sakte hain.' },
      { time: '2:20', visual: 'Outro cue pointing to Chapter 3 AI Captions', narration: 'Safe Zone hamesha Reels ke liye on rakhein. Chaliye ab agle chapter me automatic AI captions banate hain!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Upload Box & Preview Controls',
      zones: [
        { label: 'Upload Dropzone', detail: 'Drag & drop or click "Select Video from Computer" (MP4, MOV, WebM · max 100 MB)', highlighted: true },
        { label: 'Video Stage', detail: 'Always keeps your original aspect ratio centered (9:16, 16:9, or 1:1) without cropping' },
        { label: 'Transport Bar', detail: 'Back 5s · Play / Pause · Forward 5s · Timecode · Edit Line · Speed · Safe Zone · SFX · Mute · ?', highlighted: true },
      ],
    },
    steps: [
      {
        title: 'Choose a supported video file',
        description:
          'CineCaption AI supports MP4, MOV, and WebM video files up to 100 MB. If your video is larger than 100 MB, trim or compress it first before uploading.',
        location: 'Home Screen → Upload Dropzone',
      },
      {
        title: 'Upload your video',
        description:
          'Drag your video straight onto the dashed upload box, or click "Select Video from Computer" (or the "Upload Video" button in the top-right bar). Your clip loads immediately in the browser preview while preparing in the background for AI features.',
        location: 'Upload Dropzone / Top-Right Button',
      },
      {
        title: 'Preview without distortion',
        description:
          'Your video automatically fits cleanly inside the center preview stage using its original shape — whether vertical 9:16 (Reels/Shorts), horizontal 16:9 (YouTube), or square 1:1 — without stretching or cutting off the edges.',
        location: 'Center Video Preview',
      },
      {
        title: 'Play, pause, and jump through your video',
        description:
          'Click the video itself or the purple Play/Pause button below it to watch. Use the back/forward buttons beside Play to jump 5 seconds at a time, or click anywhere along the timeline ruler underneath to move instantly to that moment.',
        location: 'Preview Transport Bar',
      },
      {
        title: 'Use Speed, Safe Zone, Mute, and Replace',
        description:
          'Click the "1x" speed button to cycle playback speeds, toggle "Safe Zone" to check Instagram/TikTok 9:16 framing guides, toggle the speaker icon to mute/unmute audio, or use "SFX Auto/Off" to preview caption sound effects. Need a different clip? Click "Upload Video" or use Replace Video inside the AI controls.',
        location: 'Preview Transport Bar (Right Side)',
      },
    ],
    tips: [
      'Always turn on "Safe Zone" when editing Instagram Reels or YouTube Shorts so app buttons do not cover your captions.',
      'Hold Shift and press Left or Right arrow keys for fine 0.1-second stepping when syncing a caption to an exact word.',
      'If an upload fails, double-check that the file ends in .mp4, .mov, or .webm and is under 100 MB.',
    ],
    shortcuts: [
      { keys: ['Space'], label: 'Play / Pause video' },
      { keys: ['←', '→'], label: 'Jump back or forward 1 second' },
      { keys: ['Shift', '←/→'], label: 'Fine step 0.1 seconds' },
    ],
    tryIt: {
      label: 'Upload a Video',
      action: 'upload',
    },
  },
  {
    id: 'ai-captions',
    number: 3,
    title: 'AI Captions',
    subtitle: 'Generate automatic captions, fix text, translate, and select multiple clips.',
    readTime: '3 min read',
    icon: 'Captions',
    accent: 'violet',
    summary:
      'Let CineCaption AI transcribe your video into word-synced captions in Hindi, Hinglish, English, Gujarati, and more — then edit text, spelling, and timing effortlessly.',
    keywords: ['ai', 'generate', 'transcribe', 'captions', 'subtitles', 'hinglish', 'hindi', 'gujarati', 'english', 'translate', 'srt', 'vtt', 'emoji', 'edit', 'spelling', 'timing', 'shift click', 'multiple', 'multi-select'],
    expectedFilename: '03-ai-captions.mp4',
    expectedSubtitleFilename: '03-ai-captions.vtt',
    targetDuration: '3–4 min',
    videoCaption: 'Recorded walkthrough of generating captions, fixing spelling, and multi-select.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + Prepare button on left rail', narration: 'Is video me hum automatic AI captions generate karenge, spelling theek karenge aur multiple captions select karna seekhenge.' },
      { time: '0:25', visual: 'Open Prepare modal → select language, script, Emojis & click Generate', narration: 'Prepare modal me apni language aur writing script chuniye. Chahein to Translation, Audio Enhancement ya Emojis on karke Generate Cinematic Captions click karein.' },
      { time: '1:15', visual: 'Show "Upload .srt" button briefly', narration: 'Agar aapke paas pehle se SRT ya VTT file hai, to Upload .srt se seedha import kar sakte hain.' },
      { time: '1:45', visual: 'Edit text & fix spelling in left Captions list + Edit Line on preview', narration: 'Left list me kisi bhi caption par click karke spelling ya wording edit karein, ya preview bar par Edit Line use karein.' },
      { time: '2:30', visual: 'Timeline: Normal Click, Shift+Click range, Ctrl+Click toggle', narration: 'Timeline par Shift + Click se ek saath lagataar captions select karein, aur Ctrl + Click se alag-alag clips add ya remove karein. Khali jagah click karke selection clear karein.' },
      { time: '3:20', visual: 'Outro cue pointing to Chapter 4 Caption Templates', narration: 'Ab aapke captions bilkul accurate hain! Next chapter me hum premium Caption Templates lagayenge.' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Prepare Modal, AI Engine & Captions List',
      zones: [
        { label: 'Prepare Button (Left Rail)', detail: 'Opens language, writing script, translation, audio enhancement, emojis, secondary captions & .SRT import', highlighted: true },
        { label: 'AI Engine / AI Generator', detail: 'Adjust source language, translation language, pacing, and run caption generation', highlighted: true },
        { label: 'Captions List (Left Pane)', detail: 'Numbered lines where you can fix spelling, adjust start/end times, split, merge, or delete' },
        { label: 'Edit Line (Preview Bar)', detail: 'Quickly edit the currently showing caption right on top of the video' },
      ],
    },
    steps: [
      {
        title: 'Generate automatic AI captions',
        description:
          'After uploading your video, click "Prepare" on the left rail (or open "AI Engine" / "AI Generator"). Choose your video language and writing script (Auto / Natural Script or Native Language Script). Optionally enable Translation, Audio Enhancement, Emojis, or Secondary Captions (dual language). Click "✨ Generate Cinematic Captions" to create word-synced subtitles.',
        location: 'Prepare Modal or AI Engine',
      },
      {
        title: 'Already have subtitles? Import an .SRT or .VTT file',
        description:
          'Inside the Prepare modal, click "Upload .srt" to import an existing .SRT or .VTT subtitle file straight into your project without waiting for transcription.',
        location: 'Prepare Modal → Upload .srt',
      },
      {
        title: 'Edit caption text and fix spelling',
        description:
          'Click any caption line in the left Captions list to jump the video to that exact line and edit its text directly. You can also double-click text right inside the video preview or timeline, or click the "Edit Line" button on the preview control bar.',
        location: 'Captions List / Video Preview / Edit Line',
      },
      {
        title: 'Adjust caption timing precisely',
        description:
          'In the Captions list, adjust a caption’s start and end time directly, or use "Split" to break a long line into two shorter lines and "Merge" to join two short lines together. You can also nudge all captions earlier or later by 0.25s on the timeline.',
        location: 'Captions List & Timeline Toolbar',
      },
      {
        title: 'Select multiple captions with Shift + Click or Ctrl + Click',
        description:
          'On the Captions Timeline at the bottom: a normal click selects one caption. Hold Shift and click another caption to select every caption in between as a continuous range. Hold Ctrl (Cmd on Mac) and click to add or remove individual captions from your selection. Once selected, you can move, duplicate, delete, or restyle all selected captions together while keeping each caption’s own independent settings.',
        location: 'Bottom Timeline → Multiple Selection',
      },
    ],
    tips: [
      'Click an empty area of the timeline to quickly clear your multiple caption selection.',
      'Need to change the wording on just one line? Make sure only that single caption is selected so your edit stays focused.',
      'Always play your video once after fixing spelling so you can catch awkward line breaks or slightly early timings.',
    ],
    shortcuts: [
      { keys: ['Shift', 'Click'], label: 'Select a continuous range of captions' },
      { keys: ['Ctrl', 'Click'], label: 'Add or remove individual captions' },
      { keys: ['Double-Click'], label: 'Edit caption text inline on preview or timeline' },
      { keys: ['Ctrl', 'Z'], label: 'Undo any accidental edit' },
    ],
    tryIt: {
      label: 'Open AI Engine',
      action: 'ai-engine',
    },
  },
  {
    id: 'caption-templates',
    number: 4,
    title: 'Caption Templates',
    subtitle: 'Apply 78+ premium styles and customize fonts, colors, position, outlines, and animations.',
    readTime: '3 min read',
    icon: 'Palette',
    accent: 'amber',
    summary:
      'Give your video an editorial, wedding, luxury, or viral social-media look in one click, then fine-tune font, size, color, shadow, outline, background, and animation.',
    keywords: ['templates', 'styles', 'font', 'color', 'colour', 'gold', 'white', 'minimal', 'wedding', 'neon', 'size', 'position', 'outline', 'shadow', 'animation', 'highlight', 'background', 'custom font', 'ttf', 'otf'],
    expectedFilename: '04-caption-templates.mp4',
    expectedSubtitleFilename: '04-caption-templates.vtt',
    targetDuration: '3–4 min',
    videoCaption: 'Recorded walkthrough of choosing templates and styling text in Text Style.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + Right Panel Templates tab', narration: 'Is chapter me hum 78 built-in caption templates aur Text Style controls ko practically use karenge.' },
      { time: '0:30', visual: 'Filter by Cinema & Reels & Viral, click Cinematic Gold & Wedding Elegance', narration: 'Templates tab me category filters use karein aur koi bhi style click karein. Dekhiye selected caption turant style ho gaya — bina position ya layer kharab kiye.' },
      { time: '1:30', visual: 'Open Text Style tab → change Font, Color & Highlight Color', narration: 'Text Style tab me font badlein — jaise Poppins, Montserrat, Cinzel ya Cormorant Garamond — ya apna .ttf/.otf font upload karein. Main aur Highlight colors bhi yahi se set karein.' },
      { time: '2:25', visual: 'Drag caption on video preview + adjust Size, Outline, Shadow Blur, Background Box & Animation', narration: 'Video preview par caption drag karke kahin bhi rakhein. Outline, Shadow Blur, Background Box aur Animation apne brand ke hisaab se adjust karein.' },
      { time: '3:25', visual: 'Outro cue showing Reset & Favorites heart icon', narration: 'Pasand aane wale template ko heart icon se Favorites me save karein. Milte hain next chapter Timeline Editing me!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Right Inspector Panel',
      zones: [
        { label: 'Templates Tab', detail: 'Browse 78 built-in presets including Cinematic Gold, Luxury White, Wedding Elegance, Bold Viral Captions, Podcast Bold & more', highlighted: true },
        { label: 'Category Filters', detail: 'Filter by All · Reel FX · Behind Subject · Reels & Viral · Hindi / Guj · Cinema' },
        { label: 'Text Style Tab', detail: 'Customize Font (or upload .ttf/.otf), Size, Color, Highlight Color, Position, Animation, Outline, Shadow Blur, Background Box & Depth Layer', highlighted: true },
        { label: 'Reset Button', detail: 'Quickly restores the active template back to its default look' },
      ],
    },
    steps: [
      {
        title: 'Choose a caption template',
        description:
          'Open the "Templates" tab on the right side of the studio. Use the category filters (All, Reel FX, Behind Subject, Reels & Viral, Hindi / Guj, Cinema) to explore styles. Click any template card to apply its look right away to your selected caption(s) — your caption’s position, scale, rotation, and Behind Subject / In Front layer stay safely untouched.',
        location: 'Right Panel → Templates',
      },
      {
        title: 'Customize fonts and text colors',
        description:
          'Switch to the "Text Style" sub-tab inside the right panel (or click "Fonts" on the far-left rail). Pick from Google Fonts like Poppins, Montserrat, Bebas Neue, Anton, Playfair Display, Cinzel, Oswald, Inter, DM Sans, and Cormorant Garamond — or upload your own .ttf/.otf font file. Change the main text color and active-word Highlight color using the color pickers.',
        location: 'Right Panel → Text Style',
      },
      {
        title: 'Adjust size, position, rotation, and alignment',
        description:
          'Drag any caption directly inside the center video preview to place it anywhere on screen. Use the Position buttons (Top, Center, Bottom) and transform controls in Text Style to refine font size, scale, and alignment independently for each caption.',
        location: 'Center Preview Drag + Text Style → Position',
      },
      {
        title: 'Add outlines, shadows, background boxes, and animations',
        description:
          'In Text Style, adjust Outline width for sharp readability over bright backgrounds, tune Shadow Blur for soft cinematic depth, toggle Background Box for a clean subtitle card, and pick an Animation (Pop Emphasis, Karaoke Word Glow, Cinematic Slide Up, Kinetic Scale, Smooth Fade, Behind-Subject Motion Reveal, or None).',
        location: 'Right Panel → Text Style',
      },
      {
        title: 'Design a premium cinematic look',
        description:
          'For weddings, travel, or documentary edits, start with styles like Cinematic Gold, Luxury White, Wedding Elegance, Classic Film, or Documentary Style. Keep outlines thin (0–1.5), shadows soft, and stick to warm whites (#FFF8E7), champagne gold (#E8C98A), or clean pure white (#FFFFFF).',
        location: 'Templates → Cinema filter',
      },
    ],
    tips: [
      'Click the heart icon on any template card to save it under Favorites for quick reuse.',
      'Behind Subject and In Front captions keep completely independent positions — dragging one will never move the other.',
      'Use "Reset" near the top of the right panel if you want to return the active style to its original preset.',
    ],
    shortcuts: [
      { keys: ['Drag Text'], label: 'Move the selected caption directly on the video' },
      { keys: ['Ctrl', 'Z'], label: 'Undo a template or color change' },
    ],
    tryIt: {
      label: 'Browse Caption Templates',
      action: 'templates',
    },
  },
  {
    id: 'timeline-editing',
    number: 5,
    title: 'Timeline Editing',
    subtitle: 'Master dual depth tracks, zooming, moving clips, and independent multi-selection.',
    readTime: '3 min read',
    icon: 'SlidersHorizontal',
    accent: 'cyan',
    summary:
      'The bottom timeline works like a pro video editor: see your video frames and audio waveform, drag clips to re-time them, zoom in for accuracy, and place text Behind Subject or In Front.',
    keywords: ['timeline', 'zoom', 'pan', 'behind subject', 'in front', 'peeche', 'aage', 'layer', 'depth', 'drag', 'split', 'merge', 'duplicate', 'delete', 'undo', 'redo', 'word mode', 'line mode', 'waveform'],
    expectedFilename: '05-timeline-editing.mp4',
    expectedSubtitleFilename: '05-timeline-editing.vtt',
    targetDuration: '3–5 min',
    videoCaption: 'Recorded walkthrough of timeline tracks, zooming, and Behind Subject layers.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + zoom down to bottom Subtitle Timeline', narration: 'Aaj hum CineCaption AI ke dual-track Timeline me pro-level editing aur Behind Subject layering seekhenge.' },
      { time: '0:35', visual: 'Point out Behind Subject track, In Front track, filmstrip & waveform', narration: 'Upar wala track Behind Subject hai jisme text speaker ke peeche dikhta hai. Neeche wala track In Front hai. Waveform dekhkar voice ke saath sync karein.' },
      { time: '1:25', visual: 'Drag clip body to move, drag edges to trim, Split, Merge, Duplicate & Delete', narration: 'Clip drag karke timing badlein, edges se trim karein, aur toolbar se Split, Merge, Duplicate (Ctrl+D) ya Delete karein. Undo ke liye Ctrl+Z dabayein.' },
      { time: '2:20', visual: 'Toggle Word/Line mode (W) and click Behind [B] / In Front [F]', narration: 'W dabakar Word mode aur Line mode switch karein. Kisi bhi word ya clip ko B dabakar peeche aur F dabakar aage laayein.' },
      { time: '3:15', visual: 'Zoom slider (0.5x–4x), horizontal scroll, and Shift+Click group drag', narration: 'Zoom slider se 0.5x se 4x tak zoom karein. Shift + Click se multiple captions select karke ek saath move karein — unki relative spacing exact bani rehti hai.' },
      { time: '4:10', visual: 'Outro cue pointing to Chapter 6 Video Templates', narration: 'Timeline mastery ho gayi! Agle video me dekhte hain ready-made Video Templates.' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Dual-Track Subtitle Timeline',
      zones: [
        { label: 'Timeline Toolbar', detail: 'Undo/Redo · +Word/Caption · Split · Merge · Duplicate · Delete · [ / ] Step · Behind [B] · In Front [F] · Shift All · Zoom (0.5x–4x)', highlighted: true },
        { label: 'Behind Subject Track', detail: 'Captions or individual words placed here render behind the person/subject in your video', highlighted: true },
        { label: 'In Front (Aage) Track', detail: 'Captions or individual words placed here render cleanly in front of the subject' },
        { label: 'Filmstrip & Audio Waveform', detail: 'Shows video thumbnails and voice peaks so you can line up text to exact spoken words' },
      ],
    },
    steps: [
      {
        title: 'Understand the timeline tracks',
        description:
          'At the bottom of the screen you will see two text tracks above your video filmstrip and audio waveform: the upper track is "Behind Subject" (appears behind the speaker) and the lower track is "In Front (Aage)" (appears in front of the speaker). Switch between Word mode and Line mode anytime using the toggle or pressing W.',
        location: 'Bottom Timeline',
      },
      {
        title: 'Move, trim, split, duplicate, and delete captions',
        description:
          'Drag the body of a caption block left or right to shift when it appears. Drag its left or right edge to make it shorter or longer. Select a caption and click Split, Merge, Duplicate (Ctrl+D), or Delete on the toolbar. Use Undo (Ctrl+Z) and Redo (Ctrl+Y) whenever you want to reverse a change.',
        location: 'Timeline Toolbar & Clip Blocks',
      },
      {
        title: 'Switch Behind Subject and In Front layers',
        description:
          'Select any single word or full caption block and click "Behind [B]" or "In Front [F]" — or simply drag the clip up onto the Behind Subject track or down onto the In Front track. Press L in Word mode to target the entire caption line at once.',
        location: 'Timeline Tracks & Behind / In Front Buttons',
      },
      {
        title: 'Zoom and pan smoothly',
        description:
          'Use the Zoom Out / Zoom In buttons and slider (0.5x to 4x) on the right side of the timeline toolbar to see tighter word timing or view your whole video at once. Scroll horizontally across the timeline track area to pan along longer videos.',
        location: 'Timeline Toolbar → Zoom Controls',
      },
      {
        title: 'Select and move multiple captions together',
        description:
          'Use Shift + Click to select a range of captions, or Ctrl + Click to pick individual captions. Dragging any selected clip moves the entire selected group together while keeping their spacing and relative positions intact. Click an empty area on the timeline to clear selection.',
        location: 'Timeline Track Area',
      },
    ],
    tips: [
      'Use the -0.25s and +0.25s shift buttons to nudge all captions together if your entire transcript feels slightly early or late.',
      'Each word or caption keeps its own independent X/Y position, font, color, animation, and depth layer.',
      'Use [ and ] keys to step rapidly between words/captions while the video playhead jumps with you.',
    ],
    shortcuts: [
      { keys: ['B'], label: 'Move selected clip or word Behind Subject' },
      { keys: ['F'], label: 'Bring selected clip or word In Front' },
      { keys: ['W'], label: 'Toggle Word mode / Full Line mode' },
      { keys: ['L'], label: 'Select Whole Line while in Word mode' },
      { keys: ['[', ']'], label: 'Select previous or next caption/word' },
      { keys: ['Ctrl', 'D'], label: 'Duplicate selected caption(s)' },
    ],
    tryIt: {
      label: 'Jump to Timeline',
      action: 'timeline',
    },
  },
  {
    id: 'video-templates',
    number: 6,
    title: 'Video Templates',
    subtitle: 'Load complete ready-made video + caption starter layouts and customize every detail.',
    readTime: '2 min read',
    icon: 'Film',
    accent: 'cyan',
    summary:
      'Want inspiration fast? Video Templates let you start with curated video setups paired with matching caption styling and sample lines you can swap with your own message.',
    keywords: ['video templates', 'ready-made', 'starter', 'demo', 'preset', 'customize', 'sample'],
    expectedFilename: '06-video-templates.mp4',
    expectedSubtitleFilename: '06-video-templates.vtt',
    targetDuration: '2–3 min',
    videoCaption: 'Recorded walkthrough of loading and customizing Video Templates.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + click Video Templates in top navigation', narration: 'Is short tutorial me hum ready-made Video Templates load karke unhe customize karna seekhenge.' },
      { time: '0:25', visual: 'Scroll template cards showing Behind Subject & Front Center styles', narration: 'Video Templates me aapko complete video aur caption look ready milta hai — practice ya fast editing ke liye best.' },
      { time: '1:05', visual: 'Apply template, edit sample caption text & tweak colors', narration: 'Template apply karein, sample lines ko apne text se replace karein aur Text Style se fonts ya colors customize karein.' },
      { time: '1:55', visual: 'Play preview (Space) + outro cue to Chapter 7 Reel FX', narration: 'Space dabakar poora result check karein. Next chapter me chalte hain Reel FX Suite par!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Video Templates',
      zones: [
        { label: 'Top Bar → Video Templates', detail: 'Scrolls to Video Templates on the home screen, or opens the Video Templates sub-tab inside the editor', highlighted: true },
        { label: 'Right Panel → Video Templates Tab', detail: 'Browse complete template cards with preview loops and style badges' },
        { label: 'Center Preview Stage', detail: 'Displays the full video cleanly fitted inside the preview frame so nothing gets cut off' },
      ],
    },
    steps: [
      {
        title: 'Open the Video Templates section',
        description:
          'Click "Video Templates" in the top navigation bar. If you have not uploaded a video yet, the page scrolls right to the showcase on the home screen. If you are already editing a video, it opens the Video Templates tab inside the right inspector panel.',
        location: 'Top Navigation Bar → Video Templates',
      },
      {
        title: 'Preview and apply a ready-made template',
        description:
          'Browse the template cards to inspect each style (including Behind Subject and Front Center presets). Click a template to apply its full visual style and optionally load its sample caption lines to see the exact rhythm.',
        location: 'Right Panel → Video Templates',
      },
      {
        title: 'Customize the text, timing, and colors',
        description:
          'Replace the sample words with your own message in the Captions list or by double-clicking on the preview. Adjust fonts, colors, sizes, or positions in Text Style, and move clips freely along the bottom timeline.',
        location: 'Left Captions List + Right Text Style',
      },
      {
        title: 'Preview your final result',
        description:
          'Hit Space or click Play below the video preview to verify timing, legibility, and transitions across the full clip before exporting.',
        location: 'Center Video Preview',
      },
    ],
    tips: [
      'Video Templates are a great way to practice editing without needing to upload your own clip first.',
      'You can switch templates at any point — your caption text and independent layer positions stay intact.',
    ],
    shortcuts: [
      { keys: ['Space'], label: 'Play / Pause final preview' },
      { keys: ['Ctrl', 'Z'], label: 'Undo template switch' },
    ],
    tryIt: {
      label: 'Open Video Templates',
      action: 'video-templates',
    },
  },
  {
    id: 'reel-fx',
    number: 7,
    title: 'Reel FX',
    subtitle: 'Preview and apply 10 cinematic motion effects made for viral Reels and hooks.',
    readTime: '2 min read',
    icon: 'Sparkles',
    accent: 'amber',
    summary:
      'Reel FX adds high-impact visual moments like Word Pop, Text Behind, 3D Carousel, Photo Text, Zoom Blur, Map Card, Photo Grid, and Light Flash.',
    keywords: ['reel fx', 'effects', 'word pop', 'bw cards', 'text behind', '3d carousel', 'stacked word', 'photo text', 'zoom blur', 'map card', 'photo grid', 'light flash'],
    expectedFilename: '07-reel-fx.mp4',
    expectedSubtitleFilename: '07-reel-fx.vtt',
    targetDuration: '2–3 min',
    videoCaption: 'Recorded walkthrough of previewing and applying Reel FX presets.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + click Reel FX in top navigation', narration: 'Ab dekhte hain Reel FX Suite ke 10 cinematic motion effects jo aapke Reels ke opening hook ko standout banate hain.' },
      { time: '0:30', visual: 'Browse cards 01 Word Pop through 10 Light Flash', narration: 'Yahan aapko Word Pop, B&W Cards, Text Behind, 3D Carousel, Stacked Word, Photo Text, Zoom Blur, Map Card, Photo Grid aur Light Flash jaise 10 effects milte hain.' },
      { time: '1:25', visual: 'Apply an effect & preview live on video', narration: 'Pasand ka effect apply karein aur Space dabakar apne video ke upar live preview dekhein.' },
      { time: '2:05', visual: 'Show remove button on active Reel FX toolbar badge (Outro)', narration: 'Effect hatana ho to preview toolbar par Reel FX badge ke remove icon par click karein. Chaliye next chapter AI B-Roll Studio me!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Reel FX Suite',
      zones: [
        { label: 'Top Bar → Reel FX', detail: 'Opens the full Reel FX Suite showcase modal (or scrolls to it on the home screen)', highlighted: true },
        { label: '10 Effect Cards (01–10)', detail: 'Word Pop · B&W Cards · Text Behind · 3D Carousel · Stacked Word · Photo Text · Zoom Blur · Map Card · Photo Grid · Light Flash' },
        { label: 'Preview Toolbar Badge', detail: 'Shows the currently active Reel FX on your video with a quick button to clear it', highlighted: true },
      ],
    },
    steps: [
      {
        title: 'Open the Reel FX Suite',
        description:
          'Click "Reel FX" in the top navigation bar. On the home screen, it scrolls directly to the Reel FX showcase; inside an active project, it opens the Reel FX Suite modal with live previews of all 10 effects.',
        location: 'Top Navigation Bar → Reel FX',
      },
      {
        title: 'Explore and preview the 10 effects',
        description:
          'Inspect each card — 01 Word Pop, 02 B&W Cards, 03 Text Behind, 04 3D Carousel, 05 Stacked Word, 06 Photo Text, 07 Zoom Blur, 08 Map Card, 09 Photo Grid, and 10 Light Flash — to find the right energy for your hook, reveal, or transition.',
        location: 'Reel FX Suite Modal',
      },
      {
        title: 'Apply an effect to your video',
        description:
          'Click to apply the effect you want. On the home screen you can either test it on a demo video or click to upload your own clip with that effect pre-selected. Inside the editor, the effect attaches directly to your video preview and opens in the Templates panel.',
        location: 'Reel FX Card → Apply',
      },
      {
        title: 'Adjust captions, preview, or remove the FX',
        description:
          'Edit your caption text, font, or colors in the right panel and hit Space to watch the effect animate live over your video. To remove an active Reel FX anytime, click the remove icon on the Reel FX badge inside the video preview toolbar.',
        location: 'Center Video Preview Toolbar',
      },
    ],
    tips: [
      'Use Reel FX thoughtfully on opening hooks (first 3 seconds) or big reveals for maximum retention.',
      'Press Escape anytime to close the Reel FX Suite modal.',
    ],
    shortcuts: [
      { keys: ['Esc'], label: 'Close Reel FX Suite modal' },
      { keys: ['Space'], label: 'Preview the animated effect on your video' },
    ],
    tryIt: {
      label: 'Open Reel FX Suite',
      action: 'reel-fx',
    },
  },
  {
    id: 'ai-broll-studio',
    number: 8,
    title: 'AI B-Roll Studio',
    subtitle: 'Analyze your video, generate suggestions, add stock footage, trim clips, and add music.',
    readTime: '4 min read',
    icon: 'Clapperboard',
    accent: 'cyan',
    summary:
      'Turn a plain talking-head video into a dynamic visual story. AI B-Roll Studio analyzes your dialogue and scenes, suggests visuals, searches free stock footage, and exports crisp 1080p or 4K MP4 videos.',
    keywords: ['b-roll', 'broll', 'analyze', 'stock', 'wikimedia', 'nasa', 'pixabay', 'trim', 'replace', 'delete', 'music', 'mp3', 'wav', 'ffmpeg', 'auto-fill', 'aspect ratio', 'transitions'],
    expectedFilename: '08-ai-broll-studio.mp4',
    expectedSubtitleFilename: '08-ai-broll-studio.vtt',
    targetDuration: '4–5 min',
    videoCaption: 'Recorded walkthrough of scene analysis, stock footage import, and timeline trimming.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + click AI B-Roll Studio in top bar', narration: 'Is video me hum AI B-Roll Studio se ek normal talking-head video ko engaging cinematic video banayenge.' },
      { time: '0:35', visual: 'Left pane: pick B-Roll Visual Style & click "Analyze Video for Smart B-Roll"', narration: 'Video upload complete hone ke baad Visual Style chuniye aur Analyze Video for Smart B-Roll par click karein. AI dialogue aur scenes samajhkar suggestions banata hai.' },
      { time: '1:40', visual: 'Right pane Stock tab: search "city" / "ocean", preview & import', narration: 'Stock tab me Wikimedia Commons, NASA ya Pixabay se free stock footage search karein, preview dekhein, ya Auto-Fill Empty Slots button use karein.' },
      { time: '2:45', visual: 'Select clip → click Replace File to swap custom MP4/image', narration: 'Apni footage lagane ke liye clip select karke Replace File par click karein aur apna video ya image upload karein.' },
      { time: '3:30', visual: 'Bottom B-Roll Timeline: drag clip, trim edges, Delete Clip & add BG Music', narration: 'Timeline par clips ko move aur edges se trim karein. Background music add karne ke liye BG Music click karke MP3/WAV upload karein.' },
      { time: '4:20', visual: 'Play preview & show Edit Captions button (Outro)', narration: 'Final composite preview check karein. Ab last chapter me video export karna seekhte hain!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — AI B-Roll Studio Workspace',
      zones: [
        { label: 'Left Pane — AI Video Analysis', detail: 'Choose B-Roll Visual Style, Auto/Manual mode, click "Analyze Video for Smart B-Roll" or generate clips', highlighted: true },
        { label: 'Center Preview Monitor', detail: 'Live composite preview combining your base video, B-roll clips, transitions, and captions' },
        { label: 'Right Pane — Clip / Stock / Music', detail: 'Edit clip settings & Replace File, search free Stock footage (Wikimedia, NASA, Pixabay), or upload Background Music', highlighted: true },
        { label: 'Bottom Multi-Track B-Roll Timeline', detail: 'Drag clips to move or drag edges to trim timing, toggle clip mute, add clips, or delete clips' },
      ],
    },
    steps: [
      {
        title: 'Switch to AI B-Roll Studio',
        description:
          'Click "AI B-Roll Studio" in the top navigation bar (or the compact "B-Roll" button on mobile). If you have not uploaded a video yet, upload your MP4, MOV, or WebM clip (up to 100 MB) right inside the workspace.',
        location: 'Top Navigation Bar → AI B-Roll Studio',
      },
      {
        title: 'Analyze your original video',
        description:
          'Wait for your video upload to finish, pick a B-Roll Visual Style in the left pane, choose Auto or Manual placement, and click "Analyze Video for Smart B-Roll". CineCaption AI scans your dialogue, scenes, and emotions to create smart B-roll clip slots along the timeline.',
        location: 'Left Pane → Analyze Video for Smart B-Roll',
      },
      {
        title: 'Generate AI B-roll or find free stock footage',
        description:
          'Click the generate button to create AI motion visuals for your slots, OR open the "Stock" tab on the right pane to search free stock clips from Wikimedia Commons, NASA, and Pixabay (when configured). You can preview any result before importing, or click "Auto-Fill Empty Slots with Free Stock" to fill empty slots quickly.',
        location: 'Left Pane / Right Pane → Stock',
      },
      {
        title: 'Upload your own clips or replace an existing clip',
        description:
          'Select any B-roll clip on the timeline to open its inspector on the right. Click "Replace File" (or the "Replace" button on a clip card) to swap in your own MP4, MOV, WebM video, or JPG/PNG/WebP image anytime.',
        location: 'Right Pane → Replace File',
      },
      {
        title: 'Adjust timing, trim edges, and add background music',
        description:
          'On the bottom B-Roll Timeline, drag a clip left or right to change when it appears, or drag its left/right edges to trim its duration. Click "Delete Clip" to remove a clip, or toggle mute on any clip. To add background music, click "BG Music" on the timeline or open the Music tab on the right and upload an MP3, WAV, M4A, AAC, or OGG file.',
        location: 'Bottom B-Roll Timeline & Right Pane → Music',
      },
      {
        title: 'Preview and return to captions anytime',
        description:
          'Play the full composite preview in the center monitor to check timing, transitions, captions, and audio balance. Click "Edit Captions" in the studio header anytime to jump back to the main captions workspace without losing your B-roll timeline.',
        location: 'B-Roll Studio Header → Edit Captions',
      },
    ],
    tips: [
      'Use shorter stock search keywords like "ocean", "city", "forest", or "earth" to get better free stock matches.',
      'Use Undo and Redo right on the B-Roll timeline if you accidentally trim or delete a clip.',
      'When exporting from AI B-Roll Studio, you can toggle whether captions are burned into your 1080p or 4K MP4.',
    ],
    shortcuts: [
      { keys: ['Enter'], label: 'Run Stock footage search from the search box' },
      { keys: ['Drag Edge'], label: 'Trim B-roll clip start or end timing' },
    ],
    tryIt: {
      label: 'Open AI B-Roll Studio',
      action: 'broll',
    },
  },
  {
    id: 'export-video',
    number: 9,
    title: 'Export Your Video',
    subtitle: 'Export burned-in video, subtitle files, or 1080p / 4K MP4 via FFmpeg and check quality.',
    readTime: '2 min read',
    icon: 'Download',
    accent: 'emerald',
    summary:
      'Finish your edit and download a ready-to-post video or clean subtitle tracks (.SRT, .VTT, .JSON) — plus check quality before posting.',
    keywords: ['export', 'download', 'webm', 'mp4', '1080p', '4k', 'ffmpeg', 'srt', 'vtt', 'json', 'quality', 'burned-in', 'cancel'],
    expectedFilename: '09-export-video.mp4',
    expectedSubtitleFilename: '09-export-video.vtt',
    targetDuration: '2–3 min',
    videoCaption: 'Recorded walkthrough of both main Export (.webm / subtitles) and B-Roll 1080p/4K MP4 export.',
    recordingScript: [
      { time: '0:00', visual: 'Intro card + click Export button in top-right corner', narration: 'Badhaai ho! Aapka video ready hai. Is aakhri chapter me hum video aur subtitles export karke quality check karenge.' },
      { time: '0:25', visual: 'Export Modal: click "Render & Download Video" (.webm)', narration: 'Main studio me Export par click karein aur Render & Download Video dabayein. Styled captions aur sound effects ke saath .webm video download hoga.' },
      { time: '1:15', visual: 'Show .SRT, .VTT, and .JSON download buttons', narration: 'Neeche Subtitle Track Files se aap .SRT, .VTT aur .JSON files alag se bhi download kar sakte hain.' },
      { time: '1:50', visual: 'Switch to AI B-Roll Studio → Export 1080p / 4K modal', narration: 'AI B-Roll Studio me Export 1080p / 4K click karke 1080p Full HD ya 4K Ultra HD MP4, Aspect Ratio aur caption burn-in select karke FFmpeg export start karein.' },
      { time: '2:30', visual: 'Open downloaded file & run 4-point quality check (Outro)', narration: 'Download hui file ko sound ke saath poora dekhein: spelling, sync, framing aur audio balance. Ab aapka video post karne ke liye ready hai — shukriya!' },
    ],
    interfaceMap: {
      heading: 'Where to Look — Two Export Options',
      zones: [
        { label: 'Main Editor → Export Button', detail: 'Exports burned-in styled video (.webm) with sound effects + .SRT, .VTT, and .JSON subtitle files', highlighted: true },
        { label: 'AI B-Roll Studio → Export 1080p / 4K', detail: 'Renders H.264 MP4 via FFmpeg with your choice of 1080p Full HD or 4K Ultra HD, Aspect Ratio & caption burn-in', highlighted: true },
      ],
    },
    steps: [
      {
        title: 'Export your captioned video (.webm) from the main studio',
        description:
          'When your captions look right in the main editor, click the purple-blue "Export" button in the top-right corner. Inside "Export Captions & Video", click "Render & Download Video" to render your active style and synced text sound effects directly onto a .webm video file. Wait for the progress bar to hit 100% — your download begins automatically.',
        location: 'Top-Right → Export → Render & Download Video',
      },
      {
        title: 'Download editable subtitle files (.SRT, .VTT, .JSON)',
        description:
          'Inside the same Export window, under "Subtitle Track Files", click ".SRT" (great for Premiere Pro, CapCut, YouTube, and Reels), ".VTT" (for web video players), or ".JSON" (saves your exact word timings and style configuration).',
        location: 'Export Modal → Subtitle Track Files',
      },
      {
        title: 'Export 1080p or 4K MP4 from AI B-Roll Studio',
        description:
          'If you built a B-roll edit, click "Export 1080p / 4K" inside AI B-Roll Studio. Choose "1080p Full HD" (fast H.264 MP4) or "4K Ultra HD" (high-bitrate MP4), pick your Aspect Ratio, decide whether to burn captions into the final video, and start the FFmpeg render.',
        location: 'AI B-Roll Studio → Export 1080p / 4K',
      },
      {
        title: 'Check your downloaded video’s quality',
        description:
          'Open the downloaded file on your device and watch it from start to finish with sound on. Check four quick things: (1) spelling and names, (2) caption timing against your voice, (3) edges not cut off or hidden behind Reels/Shorts UI, and (4) audio clarity between speech, music, and text sound effects.',
        location: 'Your Downloads Folder',
      },
    ],
    tips: [
      'Keep your browser tab open and active while rendering a .webm video so frames export smoothly.',
      'Need to stop a render mid-way? Click "Cancel Render" inside the Export modal.',
      'Save a .JSON backup if you want a complete copy of your caption wording, word timings, and style settings.',
    ],
    shortcuts: [],
    tryIt: {
      label: 'Open Export Window',
      action: 'export',
    },
  },
];

export interface WalkthroughStep {
  id: string;
  targetSelector: string;
  title: string;
  description: string;
  placement?: 'bottom' | 'top' | 'left' | 'right';
}

export const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'tour-captions',
    targetSelector: '[data-tour="nav-captions"]',
    title: 'Captions Editor',
    description:
      'Click here anytime to open your numbered caption list, fix spelling, adjust timing, or split and merge lines.',
    placement: 'bottom',
  },
  {
    id: 'tour-templates',
    targetSelector: '[data-tour="nav-templates"]',
    title: 'Caption Templates',
    description:
      'Browse 78+ built-in styles including Cinematic Gold, Wedding Elegance, and Bold Viral Captions — then fine-tune fonts, colors, outlines, and animations.',
    placement: 'bottom',
  },
  {
    id: 'tour-video-templates',
    targetSelector: '[data-tour="nav-video-templates"]',
    title: 'Video Templates',
    description:
      'Start fast with ready-made video and caption setups you can preview and customize with your own text.',
    placement: 'bottom',
  },
  {
    id: 'tour-reel-fx',
    targetSelector: '[data-tour="nav-reel-fx"]',
    title: 'Reel FX Suite',
    description:
      'Explore 10 high-impact visual effects like Word Pop, Text Behind, 3D Carousel, Zoom Blur, and Light Flash.',
    placement: 'bottom',
  },
  {
    id: 'tour-broll',
    targetSelector: '[data-tour="nav-broll"]',
    title: 'AI B-Roll Studio',
    description:
      'Analyze your video scenes, generate or search free stock footage, trim clips, add background music, and export 1080p/4K MP4.',
    placement: 'bottom',
  },
  {
    id: 'tour-ai',
    targetSelector: '[data-tour="nav-ai"]',
    title: 'AI Engine',
    description:
      'Generate automatic word-synced captions in Hindi, Hinglish, English, Gujarati, and more — or translate existing captions.',
    placement: 'bottom',
  },
  {
    id: 'tour-shot-keys',
    targetSelector: '[data-tour="nav-shot-keys"]',
    title: 'Shot Keys Folder',
    description:
      'Open the Shot Keys folder anytime (or press ?) to view and search all keyboard and mouse shortcuts for fast video editing.',
    placement: 'bottom',
  },
  {
    id: 'tour-primary-action',
    targetSelector: '[data-tour="primary-action"]',
    title: 'Upload & Export',
    description:
      'Start by clicking Upload Video (MP4, MOV, or WebM up to 100 MB). Once your video is loaded, this button becomes Export to download your final video and .SRT/.VTT files.',
    placement: 'bottom',
  },
  {
    id: 'tour-tutorial',
    targetSelector: '[data-tour="nav-tutorial"]',
    title: 'Tutorial Center (Always Here)',
    description:
      'Open all 9 step-by-step beginner chapters, search any topic, check shortcuts, or restart this guided tour anytime.',
    placement: 'bottom',
  },
];
