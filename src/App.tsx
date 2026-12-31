import React, { useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Download,
  Upload,
  Sparkles,
  Palette,
  Captions,
  Type,
  SlidersHorizontal,
  Film,
  Keyboard,
  PanelLeft,
  PanelRight,
  Shield,
  LogOut,
  Loader2,
  Ban,
  BookOpen,
  FolderOpen,
  AlertTriangle,
} from 'lucide-react';
import { TutorialCenterModal } from './components/TutorialCenterModal';
import { InteractiveWalkthrough, TOUR_SEEN_KEY } from './components/InteractiveWalkthrough';
import type { TutorialActionType } from './data/tutorialData';
import { MyProjectsDashboard } from './components/MyProjectsDashboard';
import { AutosaveIndicator } from './components/AutosaveIndicator';
import type { UploadTask } from 'firebase/storage';
import {
  computeAspectRatioLabel,
  computeProjectFingerprint,
  deriveProjectTitleFromFilename,
  deserializeProjectState,
  type AutosaveStatus,
  type MediaUploadStatus,
  type ProjectMediaMetadata,
  type ProjectStateSnapshot,
  type ProjectStatus,
  type SavedProjectSummary,
} from './types/project';
import {
  createProjectId,
  createUserProject,
  deleteUserProject,
  duplicateUserProject,
  getUserProject,
  listUserProjects,
  renameUserProject,
  saveUserProjectState,
  updateProjectMediaUploadMetadata,
  updateUserProjectStatus,
} from './lib/projectsService';
import {
  downloadProjectVideoFromCloud,
  uploadProjectVideoToCloud,
} from './lib/cloudMediaStorage';
import {
  captureVideoThumbnail,
  getProjectVideoBlob,
  saveProjectVideoBlob,
} from './utils/mediaStore';
import { CINEMATIC_CAPTION_STYLES, VIDEO_TEMPLATE_PRESETS } from './data/captionStyles';
import type {
  CaptionDepthLayer,
  CaptionPacing,
  CaptionSegment,
  CaptionStyleConfig,
  LanguageOption,
  TargetLanguage,
  VideoMetadata,
  WritingScript,
} from './types/caption';
import {
  rebuildWordTimings,
  injectSmartEmojisToCaptions,
  cloneCaptions,
  freezeCaptionDefaults,
  pxToOffsetPct,
  getDefaultVerticalOffset,
  getDefaultHorizontalOffset,
  DEFAULT_REFERENCE_WIDTH,
  DEFAULT_REFERENCE_HEIGHT,
} from './utils/formatters';
import {
  computeCaptionSelection,
  computeBatchTimingMove,
  computeBatchPositionMove,
  computeBatchDuplicate,
  type BaseCaptionTiming,
  type SelectionModifiers,
} from './utils/captionSelection';
import { loadGoogleFont } from './utils/fontLoader';
import { extractAudioWaveformPeaks } from './utils/waveformExtractor';
import { extractVideoThumbnails } from './utils/videoThumbnails';
import { VideoUploadZone } from './components/VideoUploadZone';
import { VideoPreviewPlayer } from './components/VideoPreviewPlayer';
import { AiCaptionControls } from './components/AiCaptionControls';
import { StyleLibraryPanel } from './components/StyleLibraryPanel';
import { CaptionEditorList } from './components/CaptionEditorList';
import { ShortcutGuidePanel } from './components/ShortcutGuidePanel';
import { SubtitleTimeline } from './components/SubtitleTimeline';
import { ExportModal } from './components/ExportModal';
import { PrepareMediaModal } from './components/PrepareMediaModal';
import { ReelFxShowcase } from './components/ReelFxShowcase';
import { BRollStudioView } from './components/BRollStudioView';
import type {
  BrollAnalysisResult,
  BrollAspectRatio,
  BrollClip,
  BrollMusicTrack,
} from './types/broll';
import {
  preloadAllSoundBuffers,
  assignDiverseSoundEffects,
  resumeSharedSfxContext,
} from './utils/soundEffects';
import { useAuth } from './contexts/AuthContext';
import { LoginPage } from './components/LoginPage';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { apiFetch, getAuthHeaders } from './lib/apiClient';

const STYLE_STORAGE_KEY = 'cinecaption_active_style_v1';

export default function App() {
  const {
    authReady,
    user,
    profile,
    isOwner,
    isBlocked,
    signOutUser,
    trackFeatureUsage,
  } = useAuth();
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reuploadFileInputRef = useRef<HTMLInputElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const timelineSectionRef = useRef<HTMLDivElement | null>(null);

  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'uploading' | 'ready' | 'error'>('idle');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [waveformPeaks, setWaveformPeaks] = useState<number[]>([]);
  const [videoThumbnails, setVideoThumbnails] = useState<string[]>([]);

  const [sourceLanguage, setSourceLanguage] = useState<LanguageOption>('auto');
  const [writingScript, setWritingScript] = useState<WritingScript>('auto');
  const [translateTo, setTranslateTo] = useState<'none' | TargetLanguage>('none');
  const [pacing, setPacing] = useState<CaptionPacing>('reel');
  const [audioEnhancement, setAudioEnhancement] = useState(true);
  const [includeEmojis, setIncludeEmojis] = useState(false);
  const [secondaryCaptionsEnabled, setSecondaryCaptionsEnabled] = useState(false);
  const [secondaryLanguage, setSecondaryLanguage] = useState<TargetLanguage>('english');
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);

  const [captions, setCaptions] = useState<CaptionSegment[]>([]);
  const captionsRef = useRef<CaptionSegment[]>([]);
  captionsRef.current = captions;
  const [pastHistory, setPastHistory] = useState<CaptionSegment[][]>([]);
  const [futureHistory, setFutureHistory] = useState<CaptionSegment[][]>([]);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string | null>(null);
  const selectedCaptionIdRef = useRef<string | null>(null);
  selectedCaptionIdRef.current = selectedCaptionId;
  const [selectedCaptionIds, setSelectedCaptionIds] = useState<string[]>([]);
  const selectedCaptionIdsRef = useRef<string[]>([]);
  selectedCaptionIdsRef.current = selectedCaptionIds;
  const [selectionAnchorId, setSelectionAnchorId] = useState<string | null>(null);
  const selectionAnchorIdRef = useRef<string | null>(null);
  selectionAnchorIdRef.current = selectionAnchorId;
  const [isGenerating, setIsGenerating] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [seekRequest, setSeekRequest] = useState<number | null>(null);

  const [leftPanel, setLeftPanel] = useState<'captions' | 'ai' | 'shortcuts'>('captions');
  const [rightTab, setRightTab] = useState<'styles' | 'ai'>('styles');
  const [rightStyleSubTab, setRightStyleSubTab] = useState<'templates' | 'video-templates' | 'text'>('templates');
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(true);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [fontDrawerSignal, setFontDrawerSignal] = useState(0);
  const [mobilePanel, setMobilePanel] = useState<'player' | 'ai' | 'styles' | 'captions' | 'shortcuts'>('player');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isPrepareModalOpen, setIsPrepareModalOpen] = useState(false);
  const [isReelFxOpen, setIsReelFxOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isShortcutDrawerOpen, setIsShortcutDrawerOpen] = useState(false);
  const [isWalkthroughOpen, setIsWalkthroughOpen] = useState(false);
  const [showFirstTimePrompt, setShowFirstTimePrompt] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(TOUR_SEEN_KEY);
    } catch {
      return false;
    }
  });
  const [workspaceMode, setWorkspaceMode] = useState<'captions' | 'broll' | 'projects'>('captions');

  // Saved Projects & Autosave state
  const [projects, setProjects] = useState<SavedProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [currentProjectTitle, setCurrentProjectTitle] = useState<string>('Untitled Project');
  const [currentProjectStatus, setCurrentProjectStatus] = useState<ProjectStatus>('editing');
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>('idle');
  const [autosaveError, setAutosaveError] = useState<string | null>(null);
  const [mediaUploadStatus, setMediaUploadStatus] = useState<MediaUploadStatus>('none');
  const [mediaUploadProgress, setMediaUploadProgress] = useState<number>(0);
  const [mediaUploadError, setMediaUploadError] = useState<string | null>(null);
  const [activeVideoTemplateId, setActiveVideoTemplateId] = useState<string | null>(null);
  const [missingMediaProject, setMissingMediaProject] = useState<SavedProjectSummary | null>(null);

  const currentProjectIdRef = useRef<string | null>(null);
  currentProjectIdRef.current = currentProjectId;
  const currentProjectVersionRef = useRef<number | null>(null);
  const currentMediaMetaRef = useRef<ProjectMediaMetadata>({
    mediaType: 'none',
    mediaName: '',
    mediaMimeType: '',
    mediaSize: 0,
    mediaDuration: 0,
    mediaWidth: 0,
    mediaHeight: 0,
    mediaTemplateUrl: '',
    storagePath: '',
    mediaUploadStatus: 'none',
    mediaUploadedAt: 0,
    mediaSha256: '',
  });
  const currentThumbnailRef = useRef<string>('');
  const lastSavedFingerprintRef = useRef<string | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);
  const isRestoringProjectRef = useRef<boolean>(false);
  const lastUidRef = useRef<string | null>(null);
  const savingInFlightRef = useRef<boolean>(false);
  const cloudUploadTaskRef = useRef<UploadTask | null>(null);

  const handleTutorialAction = (action: TutorialActionType) => {
    if (action === 'start-tour') {
      setWorkspaceMode('captions');
      setIsWalkthroughOpen(true);
      return;
    }
    if (action === 'upload') {
      fileInputRef.current?.click();
      return;
    }
    if (action === 'broll') {
      setWorkspaceMode('broll');
      return;
    }
    if (action === 'reel-fx') {
      setWorkspaceMode('captions');
      if (!video) {
        setTimeout(() => {
          document.getElementById('reel-fx-showcase')?.scrollIntoView({ behavior: 'smooth' });
        }, 40);
      } else {
        setIsReelFxOpen(true);
      }
      return;
    }
    if (action === 'video-templates') {
      setWorkspaceMode('captions');
      if (!video) {
        setTimeout(() => {
          document
            .getElementById('video-templates-showcase')
            ?.scrollIntoView({ behavior: 'smooth' });
        }, 40);
      } else {
        setRightTab('styles');
        setRightStyleSubTab('video-templates');
        setIsRightPanelOpen(true);
        setMobilePanel('styles');
      }
      return;
    }
    if (action === 'templates') {
      setWorkspaceMode('captions');
      setRightTab('styles');
      setRightStyleSubTab('templates');
      setIsRightPanelOpen(true);
      setMobilePanel('styles');
      return;
    }
    if (action === 'ai-engine') {
      setWorkspaceMode('captions');
      setLeftPanel('ai');
      setIsLeftPanelOpen(true);
      setMobilePanel('ai');
      return;
    }
    if (action === 'captions') {
      setWorkspaceMode('captions');
      setLeftPanel('captions');
      setIsLeftPanelOpen(true);
      setMobilePanel('captions');
      return;
    }
    if (action === 'timeline') {
      setWorkspaceMode('captions');
      setTimeout(() => {
        timelineSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
      return;
    }
    if (action === 'export') {
      if (video) {
        setIsExportOpen(true);
      } else {
        fileInputRef.current?.click();
      }
    }
  };
  const [brollClips, setBrollClips] = useState<BrollClip[]>([]);
  const [brollPast, setBrollPast] = useState<BrollClip[][]>([]);
  const [brollFuture, setBrollFuture] = useState<BrollClip[][]>([]);
  const [brollAnalysis, setBrollAnalysis] = useState<BrollAnalysisResult | null>(null);
  const [brollMusicTrack, setBrollMusicTrack] = useState<BrollMusicTrack | null>(null);
  const [brollAspectRatio, setBrollAspectRatio] = useState<BrollAspectRatio>('original');

  useEffect(() => {
    if (!isReelFxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsReelFxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isReelFxOpen]);

  const [activeStyle, setActiveStyle] = useState<CaptionStyleConfig>(() => {
    try {
      const saved = localStorage.getItem(STYLE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as CaptionStyleConfig;
        const legacyPreset = parsed.sfxPreset as string | undefined;
        if (legacyPreset === 'glitch-cyber' || legacyPreset === 'cyber-zap') {
          parsed.sfxPreset = 'auto';
        }
        return parsed;
      }
    } catch {
      // ignore invalid storage
    }
    return { ...CINEMATIC_CAPTION_STYLES[0] };
  });

  useEffect(() => {
    loadGoogleFont(activeStyle.fontFamily);
    try {
      localStorage.setItem(STYLE_STORAGE_KEY, JSON.stringify(activeStyle));
    } catch {
      // ignore quota error
    }
  }, [activeStyle]);

  useEffect(() => {
    preloadAllSoundBuffers().catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (video?.objectUrl) {
        URL.revokeObjectURL(video.objectUrl);
      }
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
      }
      xhrRef.current?.abort();
    };
  }, []);

  const refreshProjectsList = async (uidOverride?: string) => {
    const uid = uidOverride ?? user?.uid;
    if (!uid || isBlocked) return;
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const items = await listUserProjects(uid);
      setProjects(items);
    } catch (err) {
      setProjectsError(
        err instanceof Error ? err.message : 'Unable to load your saved projects.'
      );
    } finally {
      setProjectsLoading(false);
    }
  };

  // Reset project state whenever the authenticated user changes (prevents cross-account leaks)
  useEffect(() => {
    const activeUid = authReady && user && !isBlocked ? user.uid : null;
    if (lastUidRef.current !== activeUid) {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      setCurrentProjectId(null);
      currentProjectIdRef.current = null;
      currentProjectVersionRef.current = null;
      setCurrentProjectTitle('Untitled Project');
      setCurrentProjectStatus('editing');
      setAutosaveStatus('idle');
      setAutosaveError(null);
      setMediaUploadStatus('none');
      setMediaUploadProgress(0);
      setMediaUploadError(null);
      setActiveVideoTemplateId(null);
      setMissingMediaProject(null);
      cloudUploadTaskRef.current?.cancel();
      cloudUploadTaskRef.current = null;
      setProjects([]);
      setProjectsError(null);
      lastSavedFingerprintRef.current = null;
      currentThumbnailRef.current = '';
      currentMediaMetaRef.current = {
        mediaType: 'none',
        mediaName: '',
        mediaMimeType: '',
        mediaSize: 0,
        mediaDuration: 0,
        mediaWidth: 0,
        mediaHeight: 0,
        mediaTemplateUrl: '',
        storagePath: '',
        mediaUploadStatus: 'none',
        mediaUploadedAt: 0,
        mediaSha256: '',
      };
      if (lastUidRef.current !== null && activeUid === null) {
        setWorkspaceMode('captions');
      }
      lastUidRef.current = activeUid;
      if (activeUid) {
        void refreshProjectsList(activeUid);
      }
    }
  }, [authReady, user?.uid, isBlocked]);

  const buildCurrentSnapshot = (): ProjectStateSnapshot => ({
    captions: captionsRef.current,
    activeStyle,
    activeVideoTemplateId,
    brollClips,
    brollAnalysis,
    brollMusicTrack,
    brollAspectRatio,
    workspaceMode: workspaceMode === 'broll' ? 'broll' : 'captions',
    selectedCaptionId,
    selectedCaptionIds,
    sourceLanguage,
    writingScript,
    translateTo,
    pacing,
    audioEnhancement,
    includeEmojis,
    secondaryCaptionsEnabled,
    secondaryLanguage,
    detectedLanguage,
    rightStyleSubTab,
    currentTime,
  });

  const performProjectSave = async (options?: {
    force?: boolean;
    statusOverride?: ProjectStatus;
  }): Promise<void> => {
    const uid = user?.uid;
    const projectId = currentProjectIdRef.current;
    if (!uid || isBlocked || !projectId || isRestoringProjectRef.current) return;
    if (savingInFlightRef.current && !options?.force) return;

    const statusToSave = options?.statusOverride ?? currentProjectStatus;
    const snapshot = buildCurrentSnapshot();
    const mediaMeta: ProjectMediaMetadata = {
      ...currentMediaMetaRef.current,
      mediaDuration: video?.duration || currentMediaMetaRef.current.mediaDuration || 0,
      mediaWidth: video?.width || currentMediaMetaRef.current.mediaWidth || 0,
      mediaHeight: video?.height || currentMediaMetaRef.current.mediaHeight || 0,
    };
    currentMediaMetaRef.current = mediaMeta;

    const fingerprint = computeProjectFingerprint(
      currentProjectTitle,
      statusToSave,
      mediaMeta,
      snapshot
    );

    if (!options?.force && fingerprint === lastSavedFingerprintRef.current) {
      return;
    }

    savingInFlightRef.current = true;
    setAutosaveStatus('saving');
    setAutosaveError(null);

    const aspectRatio = computeAspectRatioLabel(
      mediaMeta.mediaWidth,
      mediaMeta.mediaHeight,
      brollAspectRatio === 'original' ? '9:16' : brollAspectRatio
    );

    const result = await saveUserProjectState(
      uid,
      projectId,
      {
        title: currentProjectTitle,
        status: statusToSave,
        aspectRatio,
        thumbnailDataUrl: currentThumbnailRef.current || undefined,
        media: mediaMeta,
        snapshot,
      },
      currentProjectVersionRef.current
    );

    savingInFlightRef.current = false;

    if (currentProjectIdRef.current !== projectId) return;

    if (result.ok) {
      currentProjectVersionRef.current = result.version;
      lastSavedFingerprintRef.current = fingerprint;
      setAutosaveStatus('saved');
      setAutosaveError(null);
      setProjects((prev) =>
        prev
          .map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  title: currentProjectTitle,
                  status: statusToSave,
                  aspectRatio,
                  captionCount: snapshot.captions.length,
                  brollCount: snapshot.brollClips.length,
                  mediaDuration: mediaMeta.mediaDuration,
                  mediaWidth: mediaMeta.mediaWidth,
                  mediaHeight: mediaMeta.mediaHeight,
                  storagePath: mediaMeta.storagePath ?? p.storagePath,
                  mediaUploadStatus: mediaMeta.mediaUploadStatus ?? p.mediaUploadStatus,
                  mediaUploadedAt: mediaMeta.mediaUploadedAt ?? p.mediaUploadedAt,
                  mediaSha256: mediaMeta.mediaSha256 ?? p.mediaSha256,
                  thumbnailDataUrl:
                    currentThumbnailRef.current || p.thumbnailDataUrl,
                  version: result.version,
                  updatedAtMs: result.updatedAtMs,
                }
              : p
          )
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      );
      return;
    }

    if (result.reason === 'conflict') {
      setAutosaveStatus('conflict');
      setAutosaveError('This project was updated in another tab.');
      return;
    }

    if (result.reason === 'too-large') {
      setAutosaveStatus('error');
      setAutosaveError('Project exceeds the cloud save size limit.');
      return;
    }

    setAutosaveStatus('error');
    setAutosaveError('Unable to save changes. Check your connection and retry.');
  };

  // Automatic debounced autosave (~2 seconds after inactivity)
  useEffect(() => {
    if (!authReady || !user || isBlocked) return;
    if (!currentProjectId || isRestoringProjectRef.current) return;
    if (autosaveStatus === 'conflict') return;

    const snapshot = buildCurrentSnapshot();
    const fingerprint = computeProjectFingerprint(
      currentProjectTitle,
      currentProjectStatus,
      currentMediaMetaRef.current,
      snapshot
    );

    if (fingerprint === lastSavedFingerprintRef.current) {
      return;
    }

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void performProjectSave();
    }, 2000);

    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [
    authReady,
    user?.uid,
    isBlocked,
    currentProjectId,
    currentProjectTitle,
    currentProjectStatus,
    captions,
    activeStyle,
    brollClips,
    brollAnalysis,
    brollMusicTrack,
    brollAspectRatio,
    selectedCaptionId,
    selectedCaptionIds,
    sourceLanguage,
    writingScript,
    translateTo,
    pacing,
    audioEnhancement,
    includeEmojis,
    secondaryCaptionsEnabled,
    secondaryLanguage,
    detectedLanguage,
    rightStyleSubTab,
    video?.duration,
    video?.width,
    video?.height,
  ]);

  // Keep multi-selection pruned to existing unique caption IDs after undo/redo/delete/replace
  useEffect(() => {
    const validIds = new Set(captions.map((c) => c.id));
    const currentSelected = selectedCaptionIdsRef.current;
    const pruned = currentSelected.filter((id) => validIds.has(id));
    if (pruned.length !== currentSelected.length) {
      selectedCaptionIdsRef.current = pruned;
      setSelectedCaptionIds(pruned);
    }
    const currentPrimary = selectedCaptionIdRef.current;
    if (currentPrimary && !validIds.has(currentPrimary)) {
      const nextPrimary = pruned[pruned.length - 1] ?? null;
      selectedCaptionIdRef.current = nextPrimary;
      setSelectedCaptionId(nextPrimary);
    }
    const currentAnchor = selectionAnchorIdRef.current;
    if (currentAnchor && !validIds.has(currentAnchor)) {
      const nextAnchor = pruned[0] ?? null;
      selectionAnchorIdRef.current = nextAnchor;
      setSelectionAnchorId(nextAnchor);
    }
  }, [captions]);

  const selectSingleCaption = (id: string | null) => {
    const nextIds = id ? [id] : [];
    selectedCaptionIdRef.current = id;
    selectedCaptionIdsRef.current = nextIds;
    selectionAnchorIdRef.current = id;
    setSelectedCaptionId(id);
    setSelectedCaptionIds(nextIds);
    setSelectionAnchorId(id);
  };

  const handleClearCaptionSelection = () => {
    selectedCaptionIdRef.current = null;
    selectedCaptionIdsRef.current = [];
    selectionAnchorIdRef.current = null;
    setSelectedCaptionId(null);
    setSelectedCaptionIds([]);
    setSelectionAnchorId(null);
  };

  const handleSelectCaptionWithModifiers = (
    id: string,
    modifiers: SelectionModifiers = {}
  ) => {
    const currentPrimary = selectedCaptionIdRef.current;
    const currentSelected = selectedCaptionIdsRef.current;
    const currentList =
      currentSelected.length > 0
        ? currentSelected
        : currentPrimary
          ? [currentPrimary]
          : [];
    const { nextIds, nextAnchorId, primaryId } = computeCaptionSelection(
      captionsRef.current,
      currentList,
      selectionAnchorIdRef.current ?? currentPrimary,
      id,
      modifiers
    );
    selectedCaptionIdsRef.current = nextIds;
    selectionAnchorIdRef.current = nextAnchorId;
    selectedCaptionIdRef.current = primaryId;
    setSelectedCaptionIds(nextIds);
    setSelectionAnchorId(nextAnchorId);
    setSelectedCaptionId(primaryId);
  };

  const commitCaptions = (updater: (prev: CaptionSegment[]) => CaptionSegment[]) => {
    const prevSnap = cloneCaptions(captionsRef.current);
    const nextSnap = cloneCaptions(updater(prevSnap));
    setPastHistory((past) => [...past.slice(-24), prevSnap]);
    setFutureHistory([]);
    captionsRef.current = nextSnap;
    setCaptions(nextSnap);
  };

  const handleUndo = () => {
    if (pastHistory.length === 0) return;
    const previous = cloneCaptions(pastHistory[pastHistory.length - 1]);
    const currentSnap = cloneCaptions(captionsRef.current);
    setPastHistory((past) => past.slice(0, -1));
    setFutureHistory((future) => [currentSnap, ...future.slice(0, 24)]);
    captionsRef.current = previous;
    setCaptions(previous);
  };

  const handleRedo = () => {
    if (futureHistory.length === 0) return;
    const next = cloneCaptions(futureHistory[0]);
    const currentSnap = cloneCaptions(captionsRef.current);
    setFutureHistory((future) => future.slice(1));
    setPastHistory((past) => [...past.slice(-24), currentSnap]);
    captionsRef.current = next;
    setCaptions(next);
  };

  const commitBrollClips = (
    updater: (prev: BrollClip[]) => BrollClip[],
    recordHistory = true
  ) => {
    setBrollClips((prev) => {
      const next = updater(prev);
      if (recordHistory) {
        setBrollPast((past) => [...past.slice(-24), prev]);
        setBrollFuture([]);
      }
      return next;
    });
  };

  const handleBrollUndo = () => {
    if (brollPast.length === 0) return;
    const previous = brollPast[brollPast.length - 1];
    setBrollPast((past) => past.slice(0, -1));
    setBrollFuture((future) => [brollClips, ...future.slice(0, 24)]);
    setBrollClips(previous);
  };

  const handleBrollRedo = () => {
    if (brollFuture.length === 0) return;
    const next = brollFuture[0];
    setBrollFuture((future) => future.slice(1));
    setBrollPast((past) => [...past.slice(-24), brollClips]);
    setBrollClips(next);
  };

  // Global Undo / Redo shortcuts (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        setIsShortcutDrawerOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isShortcutDrawerOpen) {
        e.preventDefault();
        setIsShortcutDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pastHistory, futureHistory, captions, isShortcutDrawerOpen]);

  const triggerSeek = (time: number) => {
    setSeekRequest(time);
    setTimeout(() => setSeekRequest(null), 50);
  };

  const buildTemplateCaptions = (
    samples?: Array<{ startTime: number; endTime: number; text: string }>,
    defaultDepth?: 'behind' | 'front',
    styleOverride?: CaptionStyleConfig
  ): CaptionSegment[] => {
    if (!samples || samples.length === 0) return [];
    const baseStyle = styleOverride ?? activeStyle;
    const resolvedDepth: 'behind' | 'front' =
      defaultDepth ?? (baseStyle.behindSubject ? 'behind' : 'front');
    return samples.map((s, idx) =>
      freezeCaptionDefaults(
        {
          id: `vt-cap-${Date.now()}-${idx}`,
          startTime: s.startTime,
          endTime: s.endTime,
          text: s.text,
          originalText: s.text,
          sfx: 'auto',
          depthLayer: resolvedDepth,
          words: rebuildWordTimings(s.text, s.startTime, s.endTime),
        },
        baseStyle
      )
    );
  };

  const uploadVideoFileToServer = (file: File) => {
    xhrRef.current?.abort();
    setUploadError(null);
    setUploadProgress(0);
    setUploadStatus('uploading');

    const formData = new FormData();
    formData.append('video', file);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open('POST', '/api/videos/upload', true);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.round((ev.loaded / ev.total) * 100);
        setUploadProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { videoId: string };
          setVideoId(data.videoId);
          setUploadProgress(100);
          setUploadStatus('ready');
          void trackFeatureUsage('videosUploaded');
        } catch {
          setUploadStatus('error');
          setUploadError('Invalid response from upload server.');
        }
      } else {
        setUploadStatus('error');
        try {
          const errData = JSON.parse(xhr.responseText) as { error?: string };
          setUploadError(errData.error || 'Video upload failed.');
        } catch {
          setUploadError(`Video upload failed (${xhr.status}).`);
        }
      }
    };

    xhr.onerror = () => {
      setUploadStatus('error');
      setUploadError('Network error while uploading video.');
    };

    getAuthHeaders()
      .then((headers) => {
        Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
        xhr.send(formData);
      })
      .catch(() => {
        setUploadStatus('error');
        setUploadError('Please sign in with Google to upload videos.');
      });
  };

  const startCloudVideoUpload = async (
    uid: string,
    projectId: string,
    file: File
  ): Promise<void> => {
    cloudUploadTaskRef.current?.cancel();
    cloudUploadTaskRef.current = null;

    setMediaUploadStatus('uploading');
    setMediaUploadProgress(0);
    setMediaUploadError(null);
    currentMediaMetaRef.current = {
      ...currentMediaMetaRef.current,
      mediaUploadStatus: 'uploading',
    };

    const result = await uploadProjectVideoToCloud({
      ownerUid: uid,
      projectId,
      file,
      existingSha256: currentMediaMetaRef.current.mediaSha256,
      existingStoragePath: currentMediaMetaRef.current.storagePath,
      onProgress: ({ percent }) => {
        if (currentProjectIdRef.current === projectId) {
          setMediaUploadProgress(percent);
        }
      },
      onTaskCreated: (task) => {
        if (currentProjectIdRef.current === projectId) {
          cloudUploadTaskRef.current = task;
        } else {
          task.cancel();
        }
      },
    });

    if (currentProjectIdRef.current === projectId) {
      cloudUploadTaskRef.current = null;
    }

    if (result.ok) {
      const updatedMeta: ProjectMediaMetadata = {
        ...currentMediaMetaRef.current,
        storagePath: result.storagePath,
        mediaUploadStatus: 'uploaded',
        mediaUploadedAt: result.uploadedAt,
        mediaSha256: result.sha256,
      };
      if (currentProjectIdRef.current === projectId) {
        currentMediaMetaRef.current = updatedMeta;
        setMediaUploadStatus('uploaded');
        setMediaUploadProgress(100);
        setMediaUploadError(null);
      }
      try {
        await updateProjectMediaUploadMetadata(uid, projectId, {
          storagePath: result.storagePath,
          mediaUploadStatus: 'uploaded',
          mediaUploadedAt: result.uploadedAt,
          mediaSha256: result.sha256,
        });
      } catch {
        // Metadata will also persist on the next autosave tick
      }
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                storagePath: result.storagePath,
                mediaUploadStatus: 'uploaded',
                mediaUploadedAt: result.uploadedAt,
                mediaSha256: result.sha256,
              }
            : p
        )
      );
      return;
    }

    // Upload failed or bucket is not provisioned — NEVER pretend it succeeded
    if (currentProjectIdRef.current === projectId) {
      currentMediaMetaRef.current = {
        ...currentMediaMetaRef.current,
        mediaUploadStatus: result.status,
      };
      setMediaUploadStatus(result.status);
      setMediaUploadError(result.message);
    }
    try {
      await updateProjectMediaUploadMetadata(uid, projectId, {
        storagePath: currentMediaMetaRef.current.storagePath || '',
        mediaUploadStatus: result.status,
        mediaUploadedAt: 0,
        mediaSha256: currentMediaMetaRef.current.mediaSha256 || '',
      });
    } catch {
      // Ignore metadata sync failure if offline
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, mediaUploadStatus: result.status } : p
      )
    );
  };

  const handleRetryCloudVideoUpload = () => {
    const uid = user?.uid;
    const projectId = currentProjectIdRef.current;
    if (!uid || !projectId || !video?.file) return;
    void startCloudVideoUpload(uid, projectId, video.file);
  };

  const initCloudProjectForUpload = async (
    file: File,
    objectUrl: string,
    initialCaps: CaptionSegment[],
    styleForInit: CaptionStyleConfig,
    options?: { projectTitle?: string; templateUrl?: string; videoTemplateId?: string }
  ) => {
    const uid = user?.uid;
    if (!uid || isBlocked) return;

    const projectId = createProjectId();
    const title = options?.projectTitle || deriveProjectTitleFromFilename(file.name);
    const isTemplate = Boolean(options?.templateUrl);
    const initialUploadStatus: MediaUploadStatus = isTemplate ? 'none' : 'pending';
    const mediaMeta: ProjectMediaMetadata = {
      mediaType: isTemplate ? 'template-url' : 'local-upload',
      mediaName: file.name,
      mediaMimeType: file.type || 'video/mp4',
      mediaSize: file.size,
      mediaDuration: 0,
      mediaWidth: 0,
      mediaHeight: 0,
      mediaTemplateUrl: options?.templateUrl ?? '',
      storagePath: '',
      mediaUploadStatus: initialUploadStatus,
      mediaUploadedAt: 0,
      mediaSha256: '',
    };

    setCurrentProjectId(projectId);
    currentProjectIdRef.current = projectId;
    currentProjectVersionRef.current = 1;
    setCurrentProjectTitle(title);
    setCurrentProjectStatus('editing');
    setActiveVideoTemplateId(options?.videoTemplateId ?? null);
    setMissingMediaProject(null);
    currentMediaMetaRef.current = mediaMeta;
    currentThumbnailRef.current = '';
    setAutosaveStatus('saving');
    setAutosaveError(null);
    setMediaUploadStatus(initialUploadStatus);
    setMediaUploadProgress(0);
    setMediaUploadError(null);

    if (!isTemplate) {
      // Keep IndexedDB as a fast local cache (NOT the only permanent store)
      void saveProjectVideoBlob(uid, projectId, file, {
        name: file.name,
        mimeType: file.type || 'video/mp4',
        size: file.size,
      });
    }

    const thumb = await captureVideoThumbnail(objectUrl);
    if (currentProjectIdRef.current !== projectId) return;
    currentThumbnailRef.current = thumb;

    const snapshot: ProjectStateSnapshot = {
      captions: initialCaps,
      activeStyle: styleForInit,
      activeVideoTemplateId: options?.videoTemplateId ?? null,
      brollClips: [],
      brollAnalysis: null,
      brollMusicTrack: null,
      brollAspectRatio,
      workspaceMode: workspaceMode === 'broll' ? 'broll' : 'captions',
      selectedCaptionId: initialCaps[0]?.id ?? null,
      selectedCaptionIds: initialCaps[0]?.id ? [initialCaps[0].id] : [],
      sourceLanguage,
      writingScript,
      translateTo,
      pacing,
      audioEnhancement,
      includeEmojis,
      secondaryCaptionsEnabled,
      secondaryLanguage,
      detectedLanguage: null,
      rightStyleSubTab,
      currentTime: 0,
    };

    try {
      const created = await createUserProject(uid, {
        id: projectId,
        title,
        status: 'editing',
        aspectRatio: '9:16',
        thumbnailDataUrl: thumb,
        media: mediaMeta,
        snapshot,
      });
      if (currentProjectIdRef.current !== projectId) return;
      currentProjectVersionRef.current = created.version;
      lastSavedFingerprintRef.current = computeProjectFingerprint(
        title,
        'editing',
        mediaMeta,
        snapshot
      );
      setAutosaveStatus('saved');
      setProjects((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);

      // Now upload the original video to persistent cloud storage (after project doc exists)
      if (!isTemplate) {
        void startCloudVideoUpload(uid, projectId, file);
      }
    } catch {
      if (currentProjectIdRef.current === projectId) {
        setAutosaveStatus('error');
        setAutosaveError('Unable to create cloud project. Check connection and retry.');
      }
    }
  };

  const handleFileSelected = (
    file: File,
    options?: {
      openPrepareModal?: boolean;
      initialCaptions?: CaptionSegment[];
      projectTitle?: string;
      templateUrl?: string;
      styleOverride?: CaptionStyleConfig;
      skipProjectCreation?: boolean;
    }
  ) => {
    const maxBytes = 100 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError(
        `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 100 MB maximum limit.`
      );
      return;
    }

    xhrRef.current?.abort();
    if (video?.objectUrl) {
      URL.revokeObjectURL(video.objectUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setVideo({
      file,
      objectUrl,
      name: file.name,
      size: file.size,
      mimeType: file.type || 'video/mp4',
      duration: 0,
      width: 0,
      height: 0,
    });
    setVideoId(null);
    const initialCaps = options?.initialCaptions ?? [];
    setCaptions(initialCaps);
    setPastHistory([]);
    setFutureHistory([]);
    setBrollClips([]);
    setBrollPast([]);
    setBrollFuture([]);
    setBrollAnalysis(null);
    setWaveformPeaks([]);
    setVideoThumbnails([]);
    selectSingleCaption(initialCaps[0]?.id ?? null);
    setDetectedLanguage(null);
    setGenerationError(null);
    setCurrentTime(0);
    setIsPlaying(false);
    setUploadError(null);
    setUploadProgress(0);
    setUploadStatus('uploading');
    setMobilePanel('player');
    setLeftPanel('captions');
    setIsPrepareModalOpen(workspaceMode === 'captions' ? (options?.openPrepareModal ?? true) : false);

    // Extract real audio waveform peaks + video filmstrip thumbnails asynchronously in browser
    extractAudioWaveformPeaks(file, 220).then((peaks) => {
      if (peaks.length > 0) setWaveformPeaks(peaks);
    });
    extractVideoThumbnails(objectUrl, 18).then((frames) => {
      if (frames.length > 0) setVideoThumbnails(frames);
    });

    // Start real XHR upload to backend
    uploadVideoFileToServer(file);

    // Create a cloud project + persist uploaded video blob locally in IndexedDB
    if (!options?.skipProjectCreation) {
      void initCloudProjectForUpload(
        file,
        objectUrl,
        initialCaps,
        options?.styleOverride ?? activeStyle,
        {
          projectTitle: options?.projectTitle,
          templateUrl: options?.templateUrl,
        }
      );
    }
  };

  const handleReuploadMissingMedia = (file: File) => {
    const uid = user?.uid;
    const targetProject = missingMediaProject;
    if (!uid || !targetProject) return;

    const maxBytes = 100 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError(
        `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 100 MB maximum limit.`
      );
      return;
    }

    if (video?.objectUrl) {
      URL.revokeObjectURL(video.objectUrl);
    }
    const objectUrl = URL.createObjectURL(file);
    setVideo({
      file,
      objectUrl,
      name: file.name,
      size: file.size,
      mimeType: file.type || 'video/mp4',
      duration: targetProject.mediaDuration || 0,
      width: targetProject.mediaWidth || 0,
      height: targetProject.mediaHeight || 0,
    });
    setVideoId(null);
    setMissingMediaProject(null);

    const updatedMedia: ProjectMediaMetadata = {
      ...currentMediaMetaRef.current,
      mediaType: 'local-upload',
      mediaName: file.name,
      mediaMimeType: file.type || 'video/mp4',
      mediaSize: file.size,
    };
    currentMediaMetaRef.current = updatedMedia;

    void saveProjectVideoBlob(uid, targetProject.id, file, {
      name: file.name,
      mimeType: file.type || 'video/mp4',
      size: file.size,
    });

    captureVideoThumbnail(objectUrl).then((thumb) => {
      if (thumb && currentProjectIdRef.current === targetProject.id) {
        currentThumbnailRef.current = thumb;
      }
    });

    extractAudioWaveformPeaks(file, 220).then((peaks) => {
      if (peaks.length > 0) setWaveformPeaks(peaks);
    });
    extractVideoThumbnails(objectUrl, 18).then((frames) => {
      if (frames.length > 0) setVideoThumbnails(frames);
    });

    uploadVideoFileToServer(file);
    void performProjectSave({ force: true });
    void startCloudVideoUpload(uid, targetProject.id, file);
  };

  const handleOpenSavedProject = async (projectSummary: SavedProjectSummary) => {
    const uid = user?.uid;
    if (!uid || isBlocked) return;

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }

    isRestoringProjectRef.current = true;
    try {
      const fullDoc = await getUserProject(uid, projectSummary.id);
      if (!fullDoc) {
        throw new Error('This project could not be found.');
      }

      const snapshot = deserializeProjectState(fullDoc.stateJson);

      if (video?.objectUrl) {
        URL.revokeObjectURL(video.objectUrl);
      }
      xhrRef.current?.abort();
      setVideoId(null);
      setUploadError(null);
      setWaveformPeaks([]);
      setVideoThumbnails([]);
      setPastHistory([]);
      setFutureHistory([]);
      setBrollPast([]);
      setBrollFuture([]);

      setCurrentProjectId(fullDoc.id);
      currentProjectIdRef.current = fullDoc.id;
      currentProjectVersionRef.current = fullDoc.version;
      setCurrentProjectTitle(fullDoc.title);
      setCurrentProjectStatus(fullDoc.status);
      currentThumbnailRef.current = fullDoc.thumbnailDataUrl || '';
      const mediaMeta: ProjectMediaMetadata = {
        mediaType: fullDoc.mediaType,
        mediaName: fullDoc.mediaName,
        mediaMimeType: fullDoc.mediaMimeType,
        mediaSize: fullDoc.mediaSize,
        mediaDuration: fullDoc.mediaDuration,
        mediaWidth: fullDoc.mediaWidth,
        mediaHeight: fullDoc.mediaHeight,
        mediaTemplateUrl: fullDoc.mediaTemplateUrl,
        storagePath: fullDoc.storagePath,
        mediaUploadStatus: fullDoc.mediaUploadStatus,
        mediaUploadedAt: fullDoc.mediaUploadedAt,
        mediaSha256: fullDoc.mediaSha256,
      };
      currentMediaMetaRef.current = mediaMeta;
      setMediaUploadStatus(fullDoc.mediaUploadStatus);
      setMediaUploadProgress(fullDoc.mediaUploadStatus === 'uploaded' ? 100 : 0);
      setMediaUploadError(
        fullDoc.mediaUploadStatus === 'unconfigured'
          ? 'Firebase Storage bucket is not enabled yet (requires Blaze plan).'
          : null
      );

      if (snapshot) {
        captionsRef.current = cloneCaptions(snapshot.captions);
        setCaptions(cloneCaptions(snapshot.captions));
        setActiveStyle({ ...snapshot.activeStyle });
        setActiveVideoTemplateId(snapshot.activeVideoTemplateId ?? null);
        setBrollClips(snapshot.brollClips);
        setBrollAnalysis(snapshot.brollAnalysis);
        setBrollMusicTrack(snapshot.brollMusicTrack);
        setBrollAspectRatio(snapshot.brollAspectRatio);
        const restoredAnchor =
          snapshot.selectedCaptionIds[0] ?? snapshot.selectedCaptionId;
        selectedCaptionIdRef.current = snapshot.selectedCaptionId;
        selectedCaptionIdsRef.current = snapshot.selectedCaptionIds;
        selectionAnchorIdRef.current = restoredAnchor;
        setSelectedCaptionId(snapshot.selectedCaptionId);
        setSelectedCaptionIds(snapshot.selectedCaptionIds);
        setSelectionAnchorId(restoredAnchor);
        setSourceLanguage(snapshot.sourceLanguage);
        setWritingScript(snapshot.writingScript);
        setTranslateTo(snapshot.translateTo);
        setPacing(snapshot.pacing);
        setAudioEnhancement(snapshot.audioEnhancement);
        setIncludeEmojis(snapshot.includeEmojis);
        setSecondaryCaptionsEnabled(snapshot.secondaryCaptionsEnabled);
        setSecondaryLanguage(snapshot.secondaryLanguage);
        setDetectedLanguage(snapshot.detectedLanguage);
        if (snapshot.rightStyleSubTab) {
          setRightStyleSubTab(snapshot.rightStyleSubTab);
        }
        setCurrentTime(snapshot.currentTime ?? 0);
        lastSavedFingerprintRef.current = computeProjectFingerprint(
          fullDoc.title,
          fullDoc.status,
          mediaMeta,
          snapshot
        );
      } else {
        // Legacy metadata-only project doc
        captionsRef.current = [];
        setCaptions([]);
        setActiveVideoTemplateId(null);
        setBrollClips([]);
        setBrollAnalysis(null);
        setBrollMusicTrack(null);
        lastSavedFingerprintRef.current = null;
      }

      // Restore video media:
      // 1) Fast local IndexedDB cache if available
      // 2) Permanent Firebase Storage download fallback (cross-device!)
      // 3) Template URL fetch for built-in video templates
      let restoredVideo: VideoMetadata | null = null;
      if (fullDoc.mediaType === 'local-upload') {
        const stored = await getProjectVideoBlob(uid, fullDoc.id);
        let restoredFile: File | null = null;

        if (stored) {
          restoredFile = new File([stored.blob], stored.name || fullDoc.mediaName || 'video.mp4', {
            type: stored.mimeType || fullDoc.mediaMimeType || 'video/mp4',
          });
        } else if (fullDoc.storagePath && fullDoc.mediaUploadStatus === 'uploaded') {
          const downloaded = await downloadProjectVideoFromCloud(
            uid,
            fullDoc.id,
            fullDoc.storagePath,
            fullDoc.mediaName || 'video.mp4',
            fullDoc.mediaMimeType || 'video/mp4'
          );
          if (downloaded.ok) {
            restoredFile = downloaded.file;
            // Cache locally in IndexedDB for instant subsequent opens
            void saveProjectVideoBlob(uid, fullDoc.id, restoredFile, {
              name: restoredFile.name,
              mimeType: restoredFile.type,
              size: restoredFile.size,
            });
          } else {
            setMediaUploadError(downloaded.message);
          }
        }

        if (restoredFile) {
          const objectUrl = URL.createObjectURL(restoredFile);
          restoredVideo = {
            file: restoredFile,
            objectUrl,
            name: restoredFile.name,
            size: restoredFile.size,
            mimeType: restoredFile.type,
            duration: fullDoc.mediaDuration || 0,
            width: fullDoc.mediaWidth || 0,
            height: fullDoc.mediaHeight || 0,
          };
          setMissingMediaProject(null);
          extractAudioWaveformPeaks(restoredFile, 220).then((peaks) => {
            if (peaks.length > 0) setWaveformPeaks(peaks);
          });
          extractVideoThumbnails(objectUrl, 18).then((frames) => {
            if (frames.length > 0) setVideoThumbnails(frames);
          });
          uploadVideoFileToServer(restoredFile);
        } else {
          setMissingMediaProject(fullDoc);
        }
      } else if (fullDoc.mediaType === 'template-url' && fullDoc.mediaTemplateUrl) {
        try {
          const res = await fetch(fullDoc.mediaTemplateUrl);
          if (res.ok) {
            const blob = await res.blob();
            const safeName = fullDoc.mediaName || 'template-video.mp4';
            const restoredFile = new File([blob], safeName, {
              type: blob.type || fullDoc.mediaMimeType || 'video/mp4',
            });
            const objectUrl = URL.createObjectURL(restoredFile);
            restoredVideo = {
              file: restoredFile,
              objectUrl,
              name: restoredFile.name,
              size: restoredFile.size,
              mimeType: restoredFile.type,
              duration: fullDoc.mediaDuration || 0,
              width: fullDoc.mediaWidth || 0,
              height: fullDoc.mediaHeight || 0,
            };
            setMissingMediaProject(null);
            extractAudioWaveformPeaks(restoredFile, 220).then((peaks) => {
              if (peaks.length > 0) setWaveformPeaks(peaks);
            });
            extractVideoThumbnails(objectUrl, 18).then((frames) => {
              if (frames.length > 0) setVideoThumbnails(frames);
            });
            uploadVideoFileToServer(restoredFile);
          } else {
            setMissingMediaProject(fullDoc);
          }
        } catch {
          setMissingMediaProject(fullDoc);
        }
      } else {
        setMissingMediaProject(null);
      }

      setVideo(restoredVideo);
      setIsPlaying(false);
      setAutosaveStatus('saved');
      setAutosaveError(null);
      setWorkspaceMode(snapshot?.workspaceMode === 'broll' ? 'broll' : 'captions');
      setMobilePanel('player');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } finally {
      window.setTimeout(() => {
        isRestoringProjectRef.current = false;
      }, 250);
    }
  };

  const handleStartNewProject = () => {
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (currentProjectIdRef.current && autosaveStatus !== 'conflict') {
      void performProjectSave();
    }
    cloudUploadTaskRef.current?.cancel();
    cloudUploadTaskRef.current = null;
    if (video?.objectUrl) {
      URL.revokeObjectURL(video.objectUrl);
    }
    xhrRef.current?.abort();
    setVideo(null);
    setVideoId(null);
    setCaptions([]);
    captionsRef.current = [];
    setPastHistory([]);
    setFutureHistory([]);
    setBrollClips([]);
    setBrollPast([]);
    setBrollFuture([]);
    setBrollAnalysis(null);
    setBrollMusicTrack(null);
    setWaveformPeaks([]);
    setVideoThumbnails([]);
    handleClearCaptionSelection();
    setDetectedLanguage(null);
    setGenerationError(null);
    setUploadError(null);
    setUploadStatus('idle');
    setUploadProgress(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setCurrentProjectId(null);
    currentProjectIdRef.current = null;
    currentProjectVersionRef.current = null;
    setCurrentProjectTitle('Untitled Project');
    setCurrentProjectStatus('editing');
    setActiveVideoTemplateId(null);
    setMediaUploadStatus('none');
    setMediaUploadProgress(0);
    setMediaUploadError(null);
    setMissingMediaProject(null);
    currentThumbnailRef.current = '';
    currentMediaMetaRef.current = {
      mediaType: 'none',
      mediaName: '',
      mediaMimeType: '',
      mediaSize: 0,
      mediaDuration: 0,
      mediaWidth: 0,
      mediaHeight: 0,
      mediaTemplateUrl: '',
      storagePath: '',
      mediaUploadStatus: 'none',
      mediaUploadedAt: 0,
      mediaSha256: '',
    };
    lastSavedFingerprintRef.current = null;
    setAutosaveStatus('idle');
    setAutosaveError(null);
    setWorkspaceMode('captions');
  };

  const handleRenameProjectAction = async (projectId: string, newTitle: string) => {
    const uid = user?.uid;
    if (!uid) return;
    const savedTitle = await renameUserProject(uid, projectId, newTitle);
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, title: savedTitle, updatedAtMs: Date.now() } : p))
    );
    if (currentProjectIdRef.current === projectId) {
      setCurrentProjectTitle(savedTitle);
    }
  };

  const handleDuplicateProjectAction = async (projectId: string) => {
    const uid = user?.uid;
    if (!uid) return;
    const copy = await duplicateUserProject(uid, projectId);
    setProjects((prev) => [copy, ...prev]);
  };

  const handleDeleteProjectAction = async (projectId: string) => {
    const uid = user?.uid;
    if (!uid) return;
    await deleteUserProject(uid, projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (currentProjectIdRef.current === projectId) {
      handleStartNewProject();
    }
  };

  const handleToggleProjectStatusAction = async (
    projectId: string,
    nextStatus: ProjectStatus
  ) => {
    const uid = user?.uid;
    if (!uid) return;
    await updateUserProjectStatus(uid, projectId, nextStatus);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, status: nextStatus, updatedAtMs: Date.now() } : p
      )
    );
    if (currentProjectIdRef.current === projectId) {
      setCurrentProjectStatus(nextStatus);
    }
  };

  const handleReloadRemoteProject = async () => {
    const projectId = currentProjectIdRef.current;
    if (!projectId) return;
    const match = projects.find((p) => p.id === projectId);
    if (match) {
      await handleOpenSavedProject(match);
    }
  };

  const handleLoadSampleVideo = async (
    videoUrl: string,
    title: string,
    style: CaptionStyleConfig,
    sampleCaptions?: Array<{ startTime: number; endTime: number; text: string }>
  ) => {
    try {
      setActiveStyle({ ...style });
      const res = await fetch(videoUrl);
      if (!res.ok) throw new Error('Unable to load sample video.');
      const blob = await res.blob();
      const safeName = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.mp4`;
      const file = new File([blob], safeName, { type: blob.type || 'video/mp4' });
      const initialCaptions = buildTemplateCaptions(
        sampleCaptions,
        style.behindSubject ? 'behind' : 'front',
        style
      );
      handleFileSelected(file, {
        openPrepareModal: initialCaptions.length === 0,
        initialCaptions,
        projectTitle: title,
        templateUrl: videoUrl,
        styleOverride: { ...style },
      });
      setRightTab('styles');
      setRightStyleSubTab('video-templates');
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch {
      setUploadError('Unable to load sample video template clip.');
    }
  };

  const handleVideoMetadataLoaded = (duration: number, width: number, height: number) => {
    setVideo((prev) => (prev ? { ...prev, duration, width, height } : prev));
  };

  const handleGenerateCaptions = async () => {
    if (!videoId) return;
    setIsGenerating(true);
    setGenerationError(null);

    try {
      let effectiveDuration = video?.duration || 0;
      if (effectiveDuration <= 0 && video?.objectUrl) {
        effectiveDuration = await new Promise<number>((resolve) => {
          const probe = document.createElement('video');
          probe.preload = 'metadata';
          probe.src = video.objectUrl;
          probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? probe.duration : 0);
          probe.onerror = () => resolve(0);
        });
      }

      const response = await apiFetch('/api/captions/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId,
          videoDuration: effectiveDuration,
          sourceLanguage,
          writingScript,
          translateTo,
          pacing,
          audioEnhancement,
          includeEmojis,
          secondaryCaptionsEnabled,
          secondaryLanguage,
        }),
      });

      const rawText = await response.text();
      let data: { detectedLanguage?: string; captions?: CaptionSegment[]; error?: string };
      try {
        data = JSON.parse(rawText) as {
          detectedLanguage?: string;
          captions?: CaptionSegment[];
          error?: string;
        };
      } catch {
        throw new Error(
          rawText.trim().startsWith('<')
            ? 'Server gateway timeout or busy. Please check your video length and try again.'
            : rawText || 'Failed to generate captions.'
        );
      }

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate captions.');
      }

      const generated = data.captions ?? [];
      const initialDepth: 'behind' | 'front' = activeStyle.behindSubject ? 'behind' : 'front';
      let finalCaptions: CaptionSegment[] = generated.map((c: CaptionSegment) =>
        freezeCaptionDefaults(
          {
            ...c,
            sfx: 'auto',
            depthLayer: c.depthLayer && c.depthLayer !== 'auto' ? c.depthLayer : initialDepth,
          },
          activeStyle
        )
      );
      if (includeEmojis) {
        finalCaptions = injectSmartEmojisToCaptions(finalCaptions);
      }
      commitCaptions(() => finalCaptions);
      setDetectedLanguage(data.detectedLanguage ?? null);
      setIsPrepareModalOpen(false);
      void trackFeatureUsage('captionsGenerated');
      if (finalCaptions.length > 0) {
        selectSingleCaption(finalCaptions[0].id);
        setLeftPanel('captions');
        setRightTab('styles');
      }
    } catch (err: unknown) {
      setGenerationError(
        err instanceof Error ? err.message : 'Unable to generate captions right now.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTranslateExisting = async (target: TargetLanguage) => {
    if (captions.length === 0) return;
    setIsTranslating(true);
    setGenerationError(null);

    try {
      const response = await apiFetch('/api/captions/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          captions,
          targetLanguage: target,
        }),
      });
      const rawText = await response.text();
      let data: { captions?: CaptionSegment[]; error?: string };
      try {
        data = JSON.parse(rawText) as { captions?: CaptionSegment[]; error?: string };
      } catch {
        throw new Error(
          rawText.trim().startsWith('<')
            ? 'Server gateway timeout during translation.'
            : rawText || 'Translation failed.'
        );
      }
      if (!response.ok) {
        throw new Error(data.error || 'Translation failed.');
      }
      if (data.captions) {
        void trackFeatureUsage('translations');
        const translated = data.captions;
        commitCaptions((prev) =>
          translated.map((cap, idx) => {
            const existing = prev.find((p) => p.id === cap.id) ?? prev[idx];
            if (!existing) return cap;
            return {
              ...existing,
              ...cap,
              depthLayer: existing.depthLayer ?? cap.depthLayer,
              verticalOffset: existing.verticalOffset ?? cap.verticalOffset,
              horizontalOffset: existing.horizontalOffset ?? cap.horizontalOffset,
              scale: existing.scale ?? cap.scale,
              rotation: existing.rotation ?? cap.rotation,
              textAlign: existing.textAlign ?? cap.textAlign,
              fontSize: existing.fontSize ?? cap.fontSize,
              fontFamily: existing.fontFamily ?? cap.fontFamily,
              fontWeight: existing.fontWeight ?? cap.fontWeight,
              textColor: existing.textColor ?? cap.textColor,
              highlightColor: existing.highlightColor ?? cap.highlightColor,
              animation: existing.animation ?? cap.animation,
              uppercase: existing.uppercase ?? cap.uppercase,
              italic: existing.italic ?? cap.italic,
              sfx: existing.sfx ?? cap.sfx,
              words: rebuildWordTimings(cap.text, cap.startTime, cap.endTime, existing.words),
            };
          })
        );
      }
    } catch (err: unknown) {
      setGenerationError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleBeginTextEdit = () => {
    setPastHistory((past) => [...past.slice(-24), cloneCaptions(captionsRef.current)]);
    setFutureHistory([]);
  };

  const handleUpdateCaptionText = (id: string, newText: string, recordHistory = true) => {
    const updater = (prev: CaptionSegment[]) =>
      prev.map((cap) => {
        if (cap.id !== id) return cap;
        return {
          ...cap,
          text: newText,
          words: rebuildWordTimings(newText, cap.startTime, cap.endTime, cap.words),
        };
      });

    if (recordHistory) {
      commitCaptions(updater);
    } else {
      setCaptions(updater);
    }
  };

  const handleUpdateTiming = (id: string, startTime: number, endTime: number) => {
    const next = captionsRef.current
      .map((cap) => {
        if (cap.id !== id) return cap;
        const cleanStart = Math.max(0, Number(startTime.toFixed(2)));
        const cleanEnd = Math.max(cleanStart + 0.2, Number(endTime.toFixed(2)));
        return {
          ...cap,
          startTime: cleanStart,
          endTime: cleanEnd,
          words: rebuildWordTimings(cap.text, cleanStart, cleanEnd, cap.words),
        };
      })
      .sort((a, b) => a.startTime - b.startTime);
    captionsRef.current = next;
    setCaptions(next);
  };

  const handleBatchMoveTiming = (
    baseTimings: BaseCaptionTiming[],
    deltaSeconds: number
  ) => {
    const maxDur = video?.duration || 30;
    const next = computeBatchTimingMove(
      captionsRef.current,
      baseTimings,
      deltaSeconds,
      maxDur,
      rebuildWordTimings
    );
    captionsRef.current = next;
    setCaptions(next);
  };

  const handleShiftAll = (deltaSeconds: number) => {
    const maxDur = video?.duration || 99999;
    commitCaptions((prev) =>
      prev.map((cap) => {
        const len = cap.endTime - cap.startTime;
        const nextStart = Math.max(0, Math.min(maxDur - len, Number((cap.startTime + deltaSeconds).toFixed(2))));
        const nextEnd = Number((nextStart + len).toFixed(2));
        return {
          ...cap,
          startTime: nextStart,
          endTime: nextEnd,
          words: rebuildWordTimings(cap.text, nextStart, nextEnd, cap.words),
        };
      })
    );
  };

  const handleSplitCaption = (id: string) => {
    let newSecondId: string | null = null;
    commitCaptions((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const target = prev[idx];
      const dur = target.endTime - target.startTime;
      if (dur < 0.4) return prev;

      const splitPoint =
        currentTime > target.startTime + 0.2 && currentTime < target.endTime - 0.2
          ? Number(currentTime.toFixed(2))
          : Number((target.startTime + dur / 2).toFixed(2));

      const words = target.text.trim().split(/\s+/).filter(Boolean);
      let firstText = target.text;
      let secondText = target.text;
      let cutIdx = 0;
      if (words.length >= 2) {
        const ratio = (splitPoint - target.startTime) / dur;
        cutIdx = Math.max(1, Math.min(words.length - 1, Math.round(words.length * ratio)));
        firstText = words.slice(0, cutIdx).join(' ');
        secondText = words.slice(cutIdx).join(' ');
      }

      const firstPrevWords = cutIdx > 0 ? target.words.slice(0, cutIdx) : target.words;
      const secondPrevWords = cutIdx > 0 ? target.words.slice(cutIdx) : target.words;

      const first: CaptionSegment = {
        ...target,
        id: `${target.id}-a`,
        startTime: target.startTime,
        endTime: splitPoint,
        text: firstText,
        originalText: firstText,
        words: rebuildWordTimings(firstText, target.startTime, splitPoint, firstPrevWords),
      };
      const second: CaptionSegment = {
        ...target,
        id: `${target.id}-b-${Date.now()}`,
        startTime: splitPoint,
        endTime: target.endTime,
        text: secondText,
        originalText: secondText,
        words: rebuildWordTimings(secondText, splitPoint, target.endTime, secondPrevWords),
      };

      const next = [...prev];
      next.splice(idx, 1, first, second);
      newSecondId = second.id;
      return next;
    });
    if (newSecondId) {
      selectSingleCaption(newSecondId);
    }
  };

  const handleMergeWithNext = (id: string) => {
    commitCaptions((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1 || idx >= prev.length - 1) return prev;
      const a = prev[idx];
      const b = prev[idx + 1];
      const mergedText = `${a.text.trim()} ${b.text.trim()}`.trim();
      const mergedOrig = `${a.originalText.trim()} ${b.originalText.trim()}`.trim();
      const prevWordsCombined = [
        ...(a.words.length > 0 ? a.words : rebuildWordTimings(a.text, a.startTime, a.endTime)),
        ...(b.words.length > 0 ? b.words : rebuildWordTimings(b.text, b.startTime, b.endTime)),
      ];
      const merged: CaptionSegment = {
        ...a,
        id: a.id,
        startTime: a.startTime,
        endTime: Math.max(a.startTime + 0.3, b.endTime),
        text: mergedText,
        originalText: mergedOrig,
        words: rebuildWordTimings(
          mergedText,
          a.startTime,
          Math.max(a.startTime + 0.3, b.endTime),
          prevWordsCombined
        ),
        sfx: a.sfx,
      };
      const next = [...prev];
      next.splice(idx, 2, merged);
      return next;
    });
  };

  const handleDeleteCaption = (id: string) => {
    commitCaptions((prev) => prev.filter((c) => c.id !== id));
    const remaining = selectedCaptionIds.filter((sid) => sid !== id);
    setSelectedCaptionIds(remaining);
    if (selectedCaptionId === id) {
      setSelectedCaptionId(remaining[remaining.length - 1] ?? null);
    }
    if (selectionAnchorId === id) {
      setSelectionAnchorId(remaining[0] ?? null);
    }
  };

  const handleDeleteCaptions = (ids: string[]) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;
    commitCaptions((prev) => prev.filter((c) => !idSet.has(c.id)));
    handleClearCaptionSelection();
  };

  const handleDuplicateCaptions = (ids: string[]) => {
    if (ids.length === 0) return;
    const maxDur = video?.duration || 30;
    const ts = Date.now();
    let createdIds: string[] = [];
    commitCaptions((prev) => {
      const { nextCaptions, duplicatedIds } = computeBatchDuplicate(
        prev.map((c) => freezeCaptionDefaults(c, activeStyle)),
        ids,
        maxDur,
        (origId, idx) => `${origId}-copy-${ts}-${idx}`
      );
      createdIds = duplicatedIds;
      return nextCaptions;
    });
    if (createdIds.length > 0) {
      setSelectedCaptionIds(createdIds);
      setSelectionAnchorId(createdIds[0]);
      setSelectedCaptionId(createdIds[createdIds.length - 1]);
    }
  };

  const handleAddCaption = (defaultDepthLayer?: CaptionDepthLayer | unknown) => {
    const validDepth: CaptionDepthLayer | undefined =
      defaultDepthLayer === 'behind' || defaultDepthLayer === 'front'
        ? defaultDepthLayer
        : undefined;
    const resolvedDepth: 'behind' | 'front' =
      validDepth ?? (activeStyle.behindSubject ? 'behind' : 'front');
    const start = Number(currentTime.toFixed(2));
    const maxDur = video?.duration || start + 60;
    const end = Number(Math.min(maxDur, start + 2.5).toFixed(2));
    const newText = 'New caption text';
    const newSegment: CaptionSegment = freezeCaptionDefaults(
      {
        id: `cap-manual-${Date.now()}`,
        startTime: start,
        endTime: Math.max(start + 0.5, end),
        text: newText,
        originalText: newText,
        words: rebuildWordTimings(newText, start, Math.max(start + 0.5, end)),
        depthLayer: resolvedDepth,
      },
      activeStyle
    );
    commitCaptions((prev) => [...prev, newSegment].sort((a, b) => a.startTime - b.startTime));
    selectSingleCaption(newSegment.id);
    setLeftPanel('captions');
  };

  const handleUpdateCaptionSfx = (id: string, sfx: string) => {
    commitCaptions((prev) =>
      prev.map((cap) => (cap.id === id ? { ...cap, sfx } : cap))
    );
  };

  const handleSetCaptionDepthLayer = (id: string, depthLayer: CaptionDepthLayer) => {
    commitCaptions((prev) =>
      prev.map((rawCap) => {
        const cap = freezeCaptionDefaults(rawCap, activeStyle);
        if (cap.id !== id) return cap;
        return {
          ...cap,
          depthLayer,
          words: cap.words.map((w) => ({ ...w, depthLayer: undefined })),
        };
      })
    );
  };

  const handleBatchSetCaptionDepthLayer = (
    ids: string[],
    depthLayer: CaptionDepthLayer
  ) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;
    commitCaptions((prev) =>
      prev.map((rawCap) => {
        const cap = freezeCaptionDefaults(rawCap, activeStyle);
        if (!idSet.has(cap.id)) return cap;
        return {
          ...cap,
          depthLayer,
          words: cap.words.map((w) => ({ ...w, depthLayer: undefined })),
        };
      })
    );
  };

  const handleSetWordDepthLayer = (
    id: string,
    wordIndex: number,
    depthLayer: CaptionDepthLayer
  ) => {
    commitCaptions((prev) =>
      prev.map((rawCap) => {
        const cap = freezeCaptionDefaults(rawCap, activeStyle);
        if (cap.id !== id) return cap;
        const baseWords =
          cap.words.length > 0
            ? cap.words
            : rebuildWordTimings(cap.text, cap.startTime, cap.endTime);
        if (wordIndex < 0 || wordIndex >= baseWords.length) return cap;
        const resolvedCapDepth =
          cap.depthLayer === 'behind' || cap.depthLayer === 'front' ? cap.depthLayer : 'behind';
        const nextWords = baseWords.map((w, idx) =>
          idx === wordIndex
            ? { ...w, depthLayer: depthLayer === 'auto' ? undefined : depthLayer }
            : { ...w }
        );
        return { ...cap, depthLayer: resolvedCapDepth, words: nextWords };
      })
    );
  };

  const handleApplyDepthToAll = (layer: 'behind' | 'front') => {
    const isBehind = layer === 'behind';
    setActiveStyle((prev) => ({
      ...prev,
      behindSubject: isBehind,
    }));
    commitCaptions((prev) =>
      prev.map((rawCap) => {
        const cap = freezeCaptionDefaults(rawCap, activeStyle);
        return {
          ...cap,
          depthLayer: layer,
          words: cap.words.map((w) => ({ ...w, depthLayer: undefined })),
        };
      })
    );
  };

  const handleBeginPositionEdit = () => {
    setPastHistory((past) => [...past.slice(-24), cloneCaptions(captionsRef.current)]);
    setFutureHistory([]);
  };

  const handleUpdateCaptionPosition = (
    id: string,
    verticalOffset: number,
    horizontalOffset: number
  ) => {
    const cleanY = Number(Math.max(4, Math.min(96, verticalOffset)).toFixed(2));
    const cleanX = Number(Math.max(-48, Math.min(48, horizontalOffset)).toFixed(2));
    const next = captionsRef.current.map((rawCap) => {
      const cap = freezeCaptionDefaults(rawCap, activeStyle);
      if (cap.id !== id) return cap;
      return {
        ...cap,
        verticalOffset: cleanY,
        horizontalOffset: cleanX,
      };
    });
    captionsRef.current = next;
    setCaptions(next);
  };

  const handleMoveSelectedPositions = (
    draggedId: string,
    verticalOffset: number,
    horizontalOffset: number
  ) => {
    const cleanY = Number(Math.max(4, Math.min(96, verticalOffset)).toFixed(2));
    const cleanX = Number(Math.max(-48, Math.min(48, horizontalOffset)).toFixed(2));
    const currentList = captionsRef.current;
    const draggedCap = currentList.find((c) => c.id === draggedId);
    if (!draggedCap) return;
    const curX =
      typeof draggedCap.horizontalOffset === 'number'
        ? draggedCap.horizontalOffset
        : getDefaultHorizontalOffset(activeStyle);
    const curY =
      typeof draggedCap.verticalOffset === 'number'
        ? draggedCap.verticalOffset
        : getDefaultVerticalOffset(activeStyle);
    const frozen = currentList.map((c) => freezeCaptionDefaults(c, activeStyle));
    const activeSelection = selectedCaptionIdsRef.current;
    const ids =
      activeSelection.length > 1 && activeSelection.includes(draggedId)
        ? activeSelection
        : [draggedId];
    const next = computeBatchPositionMove(
      frozen,
      ids,
      cleanX - curX,
      cleanY - curY,
      () => getDefaultHorizontalOffset(activeStyle),
      () => getDefaultVerticalOffset(activeStyle)
    );
    captionsRef.current = next;
    setCaptions(next);
  };

  const handleUpdateCaptionTransform = (
    id: string,
    patch: Partial<
      Pick<
        CaptionSegment,
        | 'verticalOffset'
        | 'horizontalOffset'
        | 'scale'
        | 'rotation'
        | 'textAlign'
        | 'fontSize'
        | 'fontFamily'
        | 'fontWeight'
        | 'textColor'
        | 'highlightColor'
        | 'animation'
        | 'uppercase'
        | 'italic'
        | 'depthLayer'
      >
    >,
    recordHistory = false
  ) => {
    const updater = (prev: CaptionSegment[]) =>
      prev.map((rawCap) => {
        const cap = freezeCaptionDefaults(rawCap, activeStyle);
        if (cap.id !== id) return cap;
        return {
          ...cap,
          ...patch,
          words: cap.words.map((w) => ({ ...w })),
        };
      });

    if (recordHistory) {
      commitCaptions(updater);
    } else {
      const next = updater(captionsRef.current);
      captionsRef.current = next;
      setCaptions(next);
    }
  };

  const handleBatchUpdateTransform = (
    ids: string[],
    patch: Partial<
      Pick<
        CaptionSegment,
        | 'verticalOffset'
        | 'horizontalOffset'
        | 'scale'
        | 'rotation'
        | 'textAlign'
        | 'fontSize'
        | 'fontFamily'
        | 'fontWeight'
        | 'textColor'
        | 'highlightColor'
        | 'animation'
        | 'uppercase'
        | 'italic'
        | 'depthLayer'
      >
    >,
    recordHistory = false
  ) => {
    const idSet = new Set(ids);
    if (idSet.size === 0) return;
    const updater = (prev: CaptionSegment[]) =>
      prev.map((rawCap) => {
        const cap = freezeCaptionDefaults(rawCap, activeStyle);
        if (!idSet.has(cap.id)) return cap;
        return {
          ...cap,
          ...patch,
          words: cap.words.map((w) => ({ ...w })),
        };
      });

    if (recordHistory) {
      commitCaptions(updater);
    } else {
      const next = updater(captionsRef.current);
      captionsRef.current = next;
      setCaptions(next);
    }
  };

  const handleLoadTestCaptions = () => {
    const refW = video?.width && video.width > 0 ? video.width : DEFAULT_REFERENCE_WIDTH;
    const refH = video?.height && video.height > 0 ? video.height : DEFAULT_REFERENCE_HEIGHT;
    const maxDur = video?.duration && video.duration > 2 ? video.duration : 10;
    const mid = Number((maxDur / 2).toFixed(2));
    const end = Number(Math.min(maxDur, 10).toFixed(2));
    const splitA = Number(Math.max(1.2, Math.min(mid - 0.1, end / 2 - 0.1)).toFixed(2));
    const startC = Number(Math.min(end - 0.5, splitA + 0.2).toFixed(2));

    const posA = pxToOffsetPct(100, 200, refW, refH);
    const posB = pxToOffsetPct(300, 500, refW, refH);
    const posC = pxToOffsetPct(450, 250, refW, refH);
    const ts = Date.now();

    const testCaps: CaptionSegment[] = [
      {
        id: `test-cap-a-${ts}`,
        startTime: 0,
        endTime: splitA,
        text: 'Caption A Behind',
        originalText: 'Caption A Behind',
        depthLayer: 'behind',
        verticalOffset: posA.verticalOffset,
        horizontalOffset: posA.horizontalOffset,
        scale: 1,
        rotation: 0,
        textAlign: 'center',
        textColor: '#38BDF8',
        sfx: 'auto',
        words: rebuildWordTimings('Caption A Behind', 0, splitA),
      },
      {
        id: `test-cap-b-${ts}`,
        startTime: 0,
        endTime: end,
        text: 'Caption B In Front',
        originalText: 'Caption B In Front',
        depthLayer: 'front',
        verticalOffset: posB.verticalOffset,
        horizontalOffset: posB.horizontalOffset,
        scale: 1,
        rotation: 0,
        textAlign: 'center',
        textColor: '#FDE047',
        sfx: 'auto',
        words: rebuildWordTimings('Caption B In Front', 0, end),
      },
      {
        id: `test-cap-c-${ts}`,
        startTime: startC,
        endTime: end,
        text: 'Caption C Behind',
        originalText: 'Caption C Behind',
        depthLayer: 'behind',
        verticalOffset: posC.verticalOffset,
        horizontalOffset: posC.horizontalOffset,
        scale: 1,
        rotation: 0,
        textAlign: 'center',
        textColor: '#A78BFA',
        sfx: 'auto',
        words: rebuildWordTimings('Caption C Behind', startC, end),
      },
    ];
    commitCaptions(() => testCaps);
    selectSingleCaption(testCaps[0].id);
    triggerSeek(0.1);
  };

  const handleVaryAllSfx = () => {
    commitCaptions((prev) =>
      assignDiverseSoundEffects(
        prev,
        activeStyle,
        video
          ? {
              duration: video.duration,
              width: video.width,
              height: video.height,
              name: video.name,
            }
          : undefined
      )
    );
  };

  const handleInjectEmojis = () => {
    commitCaptions((prev) => injectSmartEmojisToCaptions(prev));
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#09090D] text-[#F4F4F6] gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-violet-400" />
        <p className="text-sm text-zinc-400">Securing your CineCaption AI session…</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  if (isBlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09090D] text-[#F4F4F6] p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-[#12121A] p-7 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
            <Ban className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-semibold text-white mb-2">Account Suspended</h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            Access for <span className="text-zinc-200 font-medium">{user.email}</span> has been
            restricted by the workspace administrator. Please contact support if you believe this is
            a mistake.
          </p>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#09090D] text-[#F4F4F6] ${
        video && workspaceMode === 'captions' ? 'lg:h-screen lg:overflow-hidden' : ''
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
          e.target.value = '';
        }}
      />
      <input
        ref={reuploadFileInputRef}
        type="file"
        accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleReuploadMissingMedia(f);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 h-14 shrink-0 px-3 sm:px-4 md:px-5 border-b border-white/[0.08] bg-[#0B0B10]/90 backdrop-blur-xl flex items-center justify-between gap-3 md:gap-4 lg:gap-6">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="inline-flex items-center gap-2.5 text-base md:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-blue-600 text-white">
            <Clapperboard className="w-4 h-4" />
          </span>
          <span>CineCaption AI</span>
        </a>

        <nav className="hidden md:flex items-center gap-3.5 lg:gap-5 text-[13px] lg:text-sm font-medium text-zinc-400">
          <button
            type="button"
            data-tour="nav-projects"
            onClick={() => {
              setWorkspaceMode('projects');
              void refreshProjectsList();
            }}
            className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'projects'
                ? 'text-white underline underline-offset-8 decoration-violet-400 font-semibold'
                : 'hover:text-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-violet-400" />
            My Projects
          </button>
          <button
            type="button"
            data-tour="nav-captions"
            onClick={() => {
              setWorkspaceMode('captions');
              setLeftPanel('captions');
              setIsLeftPanelOpen(true);
              setMobilePanel('captions');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'captions' && leftPanel === 'captions'
                ? 'text-white underline underline-offset-8 decoration-violet-400'
                : 'hover:text-white'
            }`}
          >
            Captions
          </button>
          <button
            type="button"
            data-tour="nav-templates"
            onClick={() => {
              setWorkspaceMode('captions');
              setRightTab('styles');
              setRightStyleSubTab('templates');
              setIsRightPanelOpen(true);
              setMobilePanel('styles');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'captions' &&
              rightTab === 'styles' &&
              rightStyleSubTab !== 'video-templates'
                ? 'text-white underline underline-offset-8 decoration-violet-400'
                : 'hover:text-white'
            }`}
          >
            Templates
          </button>
          <button
            type="button"
            data-tour="nav-video-templates"
            onClick={() => {
              setWorkspaceMode('captions');
              if (!video) {
                setTimeout(() => {
                  document
                    .getElementById('video-templates-showcase')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              } else {
                setRightTab('styles');
                setRightStyleSubTab('video-templates');
                setIsRightPanelOpen(true);
                setMobilePanel('styles');
              }
            }}
            className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'captions' &&
              rightTab === 'styles' &&
              rightStyleSubTab === 'video-templates'
                ? 'text-cyan-300 underline underline-offset-8 decoration-cyan-400'
                : 'text-cyan-200/80 hover:text-cyan-200'
            }`}
          >
            <Film className="w-3.5 h-3.5 text-cyan-400" />
            Video Templates
          </button>
          <button
            type="button"
            data-tour="nav-reel-fx"
            onClick={() => {
              setWorkspaceMode('captions');
              if (!video) {
                setTimeout(() => {
                  document
                    .getElementById('reel-fx-showcase')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              } else {
                setIsReelFxOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isReelFxOpen
                ? 'text-amber-200 underline underline-offset-8 decoration-amber-400'
                : 'text-amber-200/80 hover:text-amber-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Reel FX
          </button>
          <button
            type="button"
            data-tour="nav-broll"
            onClick={() => setWorkspaceMode('broll')}
            className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'broll'
                ? 'text-cyan-200 underline underline-offset-8 decoration-cyan-400 font-semibold'
                : 'text-cyan-300/90 hover:text-cyan-100'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5 text-cyan-400" />
            AI B-Roll Studio
          </button>
          <button
            type="button"
            data-tour="nav-ai"
            onClick={() => {
              setWorkspaceMode('captions');
              setLeftPanel('ai');
              setIsLeftPanelOpen(true);
              setMobilePanel('ai');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'captions' && leftPanel === 'ai'
                ? 'text-white underline underline-offset-8 decoration-violet-400'
                : 'hover:text-white'
            }`}
          >
            AI Engine
          </button>
          <button
            type="button"
            data-tour="nav-shot-keys"
            onClick={() => setIsShortcutDrawerOpen((open) => !open)}
            title="Open Shot Keys folder — sab editing shortcut keys (Press ?)"
            aria-label="Open Shot Keys folder"
            aria-expanded={isShortcutDrawerOpen}
            className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isShortcutDrawerOpen
                ? 'text-amber-200 underline underline-offset-8 decoration-amber-400 font-semibold'
                : 'text-amber-200/85 hover:text-amber-200'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
            Shot Keys
          </button>
        </nav>

        <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
          <AutosaveIndicator
            status={autosaveStatus}
            mediaType={currentMediaMetaRef.current.mediaType}
            mediaUploadStatus={mediaUploadStatus}
            mediaUploadProgress={mediaUploadProgress}
            mediaUploadError={mediaUploadError}
            hasActiveProject={currentProjectId !== null && workspaceMode !== 'projects'}
            onManualSave={() => void performProjectSave({ force: true })}
            onRetry={() => void performProjectSave({ force: true })}
            onRetryVideoUpload={handleRetryCloudVideoUpload}
            onReloadRemote={() => void handleReloadRemoteProject()}
            errorMessage={autosaveError}
          />
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('projects');
              void refreshProjectsList();
            }}
            title="My Projects"
            aria-label="My Projects"
            className={`md:hidden inline-flex items-center justify-center h-8 w-8 rounded-xl border transition-colors shrink-0 cursor-pointer ${
              workspaceMode === 'projects'
                ? 'bg-violet-600/30 border-violet-400/50 text-white'
                : 'bg-white/[0.05] border-white/10 text-zinc-200'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-violet-300" />
          </button>
          <button
            type="button"
            data-tour="nav-tutorial"
            onClick={() => setIsTutorialOpen(true)}
            title="How to Use CineCaption AI Tutorial"
            aria-label="Open Tutorial Center"
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/10 hover:bg-violet-500/20 px-2.5 py-2 text-xs font-semibold text-violet-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-violet-300" />
            <span className="hidden sm:inline">Tutorial</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode((m) => (m === 'broll' ? 'captions' : 'broll'))}
            className={`md:hidden inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-semibold border whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceMode === 'broll'
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                : 'bg-white/[0.05] border-white/10 text-zinc-200'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5 text-cyan-400" />
            <span>{workspaceMode === 'broll' ? 'Captions' : 'B-Roll'}</span>
          </button>
          {video ? (
            <button
              type="button"
              data-tour="primary-action"
              onClick={() => setIsExportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-violet-950/40 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
          ) : (
            <button
              type="button"
              data-tour="primary-action"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-violet-950/40 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Upload Video</span>
              <span className="sm:hidden">Upload</span>
            </button>
          )}
          {isOwner && (
            <button
              type="button"
              onClick={() => setIsAdminOpen(true)}
              title="Owner Admin Dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-2 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}
          <div className="flex items-center gap-1.5 pl-1 border-l border-white/10 shrink-0">
            {profile?.photoURL || user.photoURL ? (
              <img
                src={profile?.photoURL || user.photoURL || ''}
                alt={user.displayName || 'Account'}
                title={user.email || ''}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <span
                title={user.email || ''}
                className="h-7 w-7 rounded-full bg-violet-600/40 border border-violet-400/40 flex items-center justify-center text-[11px] font-bold text-white shrink-0"
              >
                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </span>
            )}
            <button
              type="button"
              onClick={() => void signOutUser()}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {missingMediaProject && workspaceMode !== 'projects' && (
        <div
          role="alert"
          className="shrink-0 border-b border-amber-400/30 bg-amber-500/10 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
        >
          <div className="flex items-start sm:items-center gap-2 text-xs sm:text-sm text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Original video <span className="font-semibold">"{missingMediaProject.mediaName || missingMediaProject.title}"</span> is not stored in this browser. Your {captions.length} captions, styles, and settings are restored — re-upload the video to preview and export.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => reuploadFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-black transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Re-upload Video
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('projects');
                void refreshProjectsList();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 px-2.5 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              My Projects
            </button>
          </div>
        </div>
      )}

      {workspaceMode === 'projects' ? (
        <MyProjectsDashboard
          ownerUid={user.uid}
          projects={projects}
          currentProjectId={currentProjectId}
          loading={projectsLoading}
          error={projectsError}
          onRefresh={() => void refreshProjectsList()}
          onBackToEditor={() => setWorkspaceMode('captions')}
          onNewProject={handleStartNewProject}
          onOpenProject={handleOpenSavedProject}
          onRenameProject={handleRenameProjectAction}
          onDuplicateProject={handleDuplicateProjectAction}
          onDeleteProject={handleDeleteProjectAction}
          onToggleStatus={handleToggleProjectStatusAction}
        />
      ) : workspaceMode === 'broll' ? (
        <BRollStudioView
          video={video}
          videoId={videoId}
          captions={captions}
          activeStyle={activeStyle}
          videoThumbnails={videoThumbnails}
          waveformPeaks={waveformPeaks}
          onUploadVideoClick={() => fileInputRef.current?.click()}
          onGenerateCaptionsClick={() => {
            setWorkspaceMode('captions');
            setIsPrepareModalOpen(true);
          }}
          onBackToCaptions={() => setWorkspaceMode('captions')}
          onVideoMetadataLoaded={handleVideoMetadataLoaded}
          clips={brollClips}
          canUndo={brollPast.length > 0}
          canRedo={brollFuture.length > 0}
          onUndo={handleBrollUndo}
          onRedo={handleBrollRedo}
          onSetClips={commitBrollClips}
          analysis={brollAnalysis}
          onSetAnalysis={setBrollAnalysis}
          musicTrack={brollMusicTrack}
          onSetMusicTrack={setBrollMusicTrack}
          aspectRatio={brollAspectRatio}
          onSetAspectRatio={setBrollAspectRatio}
        />
      ) : !video ? (
        <main className="flex-1 flex flex-col justify-center">
          <VideoUploadZone
            onFileSelected={handleFileSelected}
            onSelectVideoTemplate={(vt) =>
              handleLoadSampleVideo(vt.videoUrl, vt.title, vt.style, vt.sampleCaptions)
            }
            activeStyleId={activeStyle.id}
            onTryFxOnDemo={(styleId, headline) => {
              const found = CINEMATIC_CAPTION_STYLES.find((s) => s.id === styleId);
              if (!found) return;
              const demoPreset = VIDEO_TEMPLATE_PRESETS[0];
              const cleanHeadline = headline.trim() || found.previewSample;
              const sampleCaptions = [
                { startTime: 0, endTime: 3.2, text: cleanHeadline },
                { startTime: 3.2, endTime: 6.4, text: found.previewSample },
                { startTime: 6.4, endTime: 9.8, text: 'CineCaption AI Reel FX' },
              ];
              handleLoadSampleVideo(
                demoPreset.videoUrl,
                `${found.name} Demo`,
                { ...found },
                sampleCaptions
              );
            }}
            onUploadWithFx={(styleId) => {
              const found = CINEMATIC_CAPTION_STYLES.find((s) => s.id === styleId);
              if (found) setActiveStyle({ ...found });
              fileInputRef.current?.click();
            }}
            errorMessage={uploadError}
            onClearError={() => setUploadError(null)}
          />
        </main>
      ) : (
        <main className="flex-1 flex flex-col min-h-0 lg:flex-none lg:h-[calc(100vh-3.5rem)] lg:max-h-[calc(100vh-3.5rem)] lg:overflow-hidden">
          <div className="lg:hidden shrink-0 grid grid-cols-5 gap-1 p-2 border-b border-white/[0.08] bg-[#0E0E15]">
            {(
              [
                { id: 'captions', label: 'Captions', icon: Captions },
                { id: 'player', label: 'Preview', icon: Clapperboard },
                { id: 'styles', label: 'Templates', icon: Palette },
                { id: 'ai', label: 'AI', icon: Sparkles },
                { id: 'shortcuts', label: 'Shot Keys', icon: Keyboard },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMobilePanel(tab.id);
                    if (tab.id === 'styles') setRightTab('styles');
                    if (tab.id === 'captions') setLeftPanel('captions');
                    if (tab.id === 'ai') setLeftPanel('ai');
                    if (tab.id === 'shortcuts') setLeftPanel('shortcuts');
                  }}
                  className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    mobilePanel === tab.id
                      ? 'bg-violet-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Pro 3-Pane Studio + Slim Left Tool Rail */}
          <div
            className={`flex-1 grid grid-cols-1 lg:grid-rows-[minmax(0,1fr)] min-h-0 overflow-hidden ${
              isLeftPanelOpen && isRightPanelOpen
                ? 'lg:grid-cols-[64px_minmax(280px,336px)_minmax(0,1fr)_minmax(290px,336px)]'
                : isLeftPanelOpen
                  ? 'lg:grid-cols-[64px_minmax(280px,336px)_minmax(0,1fr)]'
                  : isRightPanelOpen
                    ? 'lg:grid-cols-[64px_minmax(0,1fr)_minmax(290px,336px)]'
                    : 'lg:grid-cols-[64px_minmax(0,1fr)]'
            }`}
          >
            {/* Far-Left Slim Icon Tool Rail (Desktop) */}
            <aside className="hidden lg:flex flex-col items-center py-3 gap-2 border-r border-white/[0.08] bg-[#0A0A0F] min-h-0 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setLeftPanel('captions');
                  setIsLeftPanelOpen(true);
                  setMobilePanel('captions');
                }}
                className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  leftPanel === 'captions'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Captions className="w-4 h-4" />
                <span>Captions</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLeftPanel('ai');
                  setIsLeftPanelOpen(true);
                  setMobilePanel('ai');
                }}
                className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  leftPanel === 'ai'
                    ? 'bg-violet-600/25 text-violet-200 border border-violet-400/30'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>AI Engine</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRightTab('styles');
                  setRightStyleSubTab('text');
                  setIsRightPanelOpen(true);
                  setFontDrawerSignal((n) => n + 1);
                }}
                className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  rightTab === 'styles' && rightStyleSubTab === 'text'
                    ? 'bg-white/[0.1] text-white'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Type className="w-4 h-4" />
                <span>Fonts</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPrepareModalOpen(true)}
                className="w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Prepare</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = leftPanel === 'shortcuts' ? 'captions' : 'shortcuts';
                  setLeftPanel(next);
                  setIsLeftPanelOpen(true);
                  setMobilePanel(next);
                }}
                title="Open Shot Keys folder (all keyboard shortcuts)"
                className={`w-12 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  leftPanel === 'shortcuts'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'text-zinc-400 hover:text-amber-200 hover:bg-amber-500/10'
                }`}
              >
                <Keyboard className="w-4 h-4" />
                <span>Shot Keys</span>
              </button>

              <div className="mt-auto pt-2 flex flex-col items-center gap-1.5 border-t border-white/[0.07] w-full px-1.5">
                <button
                  type="button"
                  onClick={() => setIsLeftPanelOpen((o) => !o)}
                  title={isLeftPanelOpen ? 'Collapse left panel' : 'Expand left panel'}
                  aria-label={isLeftPanelOpen ? 'Collapse left panel' : 'Expand left panel'}
                  className={`w-11 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    isLeftPanelOpen
                      ? 'bg-white/[0.09] text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]'
                  }`}
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsRightPanelOpen((o) => !o)}
                  title={isRightPanelOpen ? 'Collapse right panel' : 'Expand right panel'}
                  aria-label={isRightPanelOpen ? 'Collapse right panel' : 'Expand right panel'}
                  className={`w-11 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    isRightPanelOpen
                      ? 'bg-white/[0.09] text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05]'
                  }`}
                >
                  <PanelRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </aside>

            {/* Left Workspace Pane: Numbered Captions Editor OR AI Engine OR Shot Keys Folder */}
            <div
              className={`border-r border-white/[0.08] bg-[#0C0C12] flex-col min-h-0 overflow-hidden max-h-[680px] lg:max-h-none ${
                isLeftPanelOpen ? 'lg:flex' : 'lg:hidden'
              } ${
                mobilePanel === 'captions' || mobilePanel === 'ai' || mobilePanel === 'shortcuts'
                  ? 'flex'
                  : 'hidden'
              }`}
            >
              {leftPanel === 'shortcuts' ? (
                <ShortcutGuidePanel
                  onBackToCaptions={() => {
                    setLeftPanel('captions');
                    setMobilePanel('captions');
                  }}
                />
              ) : leftPanel === 'captions' ? (
                <CaptionEditorList
                  captions={captions}
                  selectedCaptionId={selectedCaptionId}
                  currentTime={currentTime}
                  isGenerating={isGenerating}
                  isTranslating={isTranslating}
                  onSelectCaption={(id, seekTo) => {
                    selectSingleCaption(id);
                    if (typeof seekTo === 'number') {
                      const safeSeek = Math.min(video.duration || 99999, seekTo + 0.02);
                      triggerSeek(safeSeek);
                    }
                  }}
                  onBeginTextEdit={handleBeginTextEdit}
                  onUpdateText={handleUpdateCaptionText}
                  onUpdateTiming={handleUpdateTiming}
                  onSplitCaption={handleSplitCaption}
                  onMergeWithNext={handleMergeWithNext}
                  onDeleteCaption={handleDeleteCaption}
                  onAddCaption={handleAddCaption}
                  onOpenPrepareModal={() => setIsPrepareModalOpen(true)}
                  onTranslateQuick={handleTranslateExisting}
                  onShiftAll={handleShiftAll}
                  onUpdateCaptionSfx={handleUpdateCaptionSfx}
                  onVaryAllSfx={handleVaryAllSfx}
                  onInjectEmojis={handleInjectEmojis}
                  globalBehindSubject={Boolean(activeStyle.behindSubject)}
                  activeStyle={activeStyle}
                  videoContext={
                    video
                      ? {
                          duration: video.duration,
                          width: video.width,
                          height: video.height,
                          name: video.name,
                        }
                      : undefined
                  }
                  onSetCaptionDepthLayer={handleSetCaptionDepthLayer}
                  onSetWordDepthLayer={handleSetWordDepthLayer}
                  onLoadTestCaptions={handleLoadTestCaptions}
                />
              ) : (
                <AiCaptionControls
                  video={video}
                  uploadProgress={uploadProgress}
                  uploadStatus={uploadStatus}
                  uploadError={uploadError}
                  sourceLanguage={sourceLanguage}
                  translateTo={translateTo}
                  pacing={pacing}
                  detectedLanguage={detectedLanguage}
                  isGenerating={isGenerating}
                  isTranslating={isTranslating}
                  hasCaptions={captions.length > 0}
                  generationError={generationError}
                  activeStyle={activeStyle}
                  onSelectStyleTemplate={(preset) => setActiveStyle(preset)}
                  onSourceLanguageChange={setSourceLanguage}
                  onTranslateToChange={setTranslateTo}
                  onPacingChange={setPacing}
                  onGenerateCaptions={handleGenerateCaptions}
                  onTranslateExisting={handleTranslateExisting}
                  onReplaceVideo={() => fileInputRef.current?.click()}
                  onOpenPrepareModal={() => setIsPrepareModalOpen(true)}
                />
              )}
            </div>

            {/* Center Video Preview Viewport */}
            <div
              className={`bg-[#09090D] lg:flex flex-col min-w-0 min-h-0 overflow-hidden ${
                mobilePanel === 'player' ? 'flex' : 'hidden'
              }`}
            >
              <VideoPreviewPlayer
                video={video}
                captions={captions}
                styleConfig={activeStyle}
                currentTime={currentTime}
                isPlaying={isPlaying}
                selectedCaptionId={selectedCaptionId}
                selectedCaptionIds={selectedCaptionIds}
                onTimeUpdate={setCurrentTime}
                onPlayStateChange={setIsPlaying}
                onSeekRequest={seekRequest}
                onSelectCaption={(id) => selectSingleCaption(id)}
                onUpdateCaptionText={handleUpdateCaptionText}
                onUpdateCaptionPosition={(id, y, x) => {
                  if (selectedCaptionIds.length > 1 && selectedCaptionIds.includes(id)) {
                    handleMoveSelectedPositions(id, y, x);
                  } else {
                    handleUpdateCaptionPosition(id, y, x);
                  }
                }}
                onSetCaptionDepthLayer={handleSetCaptionDepthLayer}
                onBatchSetCaptionDepthLayer={handleBatchSetCaptionDepthLayer}
                onApplyDepthToAll={handleApplyDepthToAll}
                onVideoMetadataLoaded={handleVideoMetadataLoaded}
                onReplaceVideo={() => fileInputRef.current?.click()}
                onUpdateStyle={(patch) =>
                  setActiveStyle((prev) => ({ ...prev, ...patch }))
                }
                videoThumbnails={videoThumbnails}
                onOpenReelFx={() => setIsReelFxOpen(true)}
                onBeginPositionEdit={handleBeginPositionEdit}
              />
            </div>

            {/* Right Inspector: Templates / Text Style / AI Engine */}
            <div
              className={`border-l border-white/[0.08] bg-[#0D0D14] flex-col min-h-0 overflow-hidden max-h-[680px] lg:max-h-none ${
                isRightPanelOpen ? 'lg:flex' : 'lg:hidden'
              } ${mobilePanel === 'styles' ? 'flex' : 'hidden'}`}
            >
              <div className="p-2.5 border-b border-white/[0.07]">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#151520] border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setRightTab('styles')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      rightTab === 'styles'
                        ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" />
                    Templates ({CINEMATIC_CAPTION_STYLES.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('ai')}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      rightTab === 'ai'
                        ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Generator
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                {rightTab === 'styles' ? (
                  <StyleLibraryPanel
                    activeStyle={activeStyle}
                    initialSubTab={rightStyleSubTab}
                    openFontDrawerSignal={fontDrawerSignal}
                    captions={captions}
                    selectedCaptionId={selectedCaptionId}
                    selectedCaptionIds={selectedCaptionIds}
                    currentTime={currentTime}
                    onSelectPreset={(preset) => {
                      setActiveStyle(preset);
                      const targetIds =
                        selectedCaptionIds.length > 0
                          ? selectedCaptionIds
                          : selectedCaptionId
                            ? [selectedCaptionId]
                            : [];
                      if (targetIds.length > 0) {
                        handleBatchUpdateTransform(
                          targetIds,
                          {
                            fontFamily: preset.fontFamily,
                            fontSize: preset.fontSize,
                            fontWeight: preset.fontWeight,
                            textColor: preset.textColor,
                            highlightColor: preset.highlightColor,
                            animation: preset.animation,
                            uppercase: preset.uppercase,
                            italic: preset.italic,
                          },
                          true
                        );
                      }
                    }}
                    onUpdateStyle={(patch) =>
                      setActiveStyle((prev) => ({ ...prev, ...patch }))
                    }
                    onUpdateCaptionTransform={handleUpdateCaptionTransform}
                    onBatchUpdateTransform={handleBatchUpdateTransform}
                    onMoveSelectedPositions={handleMoveSelectedPositions}
                    onBatchSetCaptionDepthLayer={handleBatchSetCaptionDepthLayer}
                    onBeginCaptionEdit={handleBeginPositionEdit}
                    videoWidth={video.width}
                    videoHeight={video.height}
                    onSetCaptionDepthLayer={handleSetCaptionDepthLayer}
                    onApplyDepthToAll={handleApplyDepthToAll}
                    onVaryAllSfx={handleVaryAllSfx}
                    onInjectEmojis={handleInjectEmojis}
                    onUpdateCaptionText={handleUpdateCaptionText}
                    onAddCaption={handleAddCaption}
                    onDeleteCaption={handleDeleteCaption}
                    onSeekToTime={(t) => triggerSeek(t)}
                    onApplyTemplateCaptions={(samples) => {
                      const next = buildTemplateCaptions(samples);
                      commitCaptions(() => next);
                      if (next[0]) selectSingleCaption(next[0].id);
                    }}
                    onLoadSampleVideo={handleLoadSampleVideo}
                  />
                ) : (
                  <AiCaptionControls
                    video={video}
                    uploadProgress={uploadProgress}
                    uploadStatus={uploadStatus}
                    uploadError={uploadError}
                    sourceLanguage={sourceLanguage}
                    translateTo={translateTo}
                    pacing={pacing}
                    detectedLanguage={detectedLanguage}
                    isGenerating={isGenerating}
                    isTranslating={isTranslating}
                    hasCaptions={captions.length > 0}
                    generationError={generationError}
                    activeStyle={activeStyle}
                    onSelectStyleTemplate={(preset) => setActiveStyle(preset)}
                    onSourceLanguageChange={setSourceLanguage}
                    onTranslateToChange={setTranslateTo}
                    onPacingChange={setPacing}
                    onGenerateCaptions={handleGenerateCaptions}
                    onTranslateExisting={handleTranslateExisting}
                    onReplaceVideo={() => fileInputRef.current?.click()}
                    onOpenPrepareModal={() => setIsPrepareModalOpen(true)}
                  />
                )}
              </div>
            </div>
          </div>

          <div ref={timelineSectionRef} className="shrink-0">
            <SubtitleTimeline
              duration={video.duration}
              currentTime={currentTime}
              captions={captions}
              waveformPeaks={waveformPeaks}
              videoThumbnails={videoThumbnails}
              selectedCaptionId={selectedCaptionId}
              selectedCaptionIds={selectedCaptionIds}
              globalBehindSubject={Boolean(activeStyle.behindSubject)}
              canUndo={pastHistory.length > 0}
              canRedo={futureHistory.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onShiftAll={handleShiftAll}
              onSeek={triggerSeek}
              onSelectCaption={(id) => selectSingleCaption(id)}
              onSelectCaptionWithModifiers={handleSelectCaptionWithModifiers}
              onClearSelection={handleClearCaptionSelection}
              onBeginTimingEdit={handleBeginPositionEdit}
              onUpdateTiming={handleUpdateTiming}
              onBatchMoveTiming={handleBatchMoveTiming}
              onUpdateText={handleUpdateCaptionText}
              onSetCaptionDepthLayer={handleSetCaptionDepthLayer}
              onBatchSetCaptionDepthLayer={handleBatchSetCaptionDepthLayer}
              onSetWordDepthLayer={handleSetWordDepthLayer}
              onAddCaptionAtPlayhead={handleAddCaption}
              onSplitSelected={() => {
                if (selectedCaptionId) handleSplitCaption(selectedCaptionId);
              }}
              onMergeSelected={() => {
                if (selectedCaptionId) handleMergeWithNext(selectedCaptionId);
              }}
              onDuplicateSelected={() => {
                const targets =
                  selectedCaptionIds.length > 0
                    ? selectedCaptionIds
                    : selectedCaptionId
                      ? [selectedCaptionId]
                      : [];
                if (targets.length > 0) handleDuplicateCaptions(targets);
              }}
              onDeleteSelected={() => {
                const targets =
                  selectedCaptionIds.length > 0
                    ? selectedCaptionIds
                    : selectedCaptionId
                      ? [selectedCaptionId]
                      : [];
                if (targets.length > 0) handleDeleteCaptions(targets);
              }}
            />
          </div>
        </main>
      )}

      <ExportModal
        isOpen={isExportOpen}
        video={video}
        captions={captions}
        styleConfig={activeStyle}
        onClose={() => setIsExportOpen(false)}
      />

      {isReelFxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reel FX Suite Live Previews"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsReelFxOpen(false);
          }}
        >
          <ReelFxShowcase
            isModal
            activeStyleId={activeStyle.id}
            onClose={() => setIsReelFxOpen(false)}
            onApplyStyleId={(styleId) => {
              const found = CINEMATIC_CAPTION_STYLES.find((s) => s.id === styleId);
              if (found) {
                setActiveStyle({ ...found });
                setRightTab('styles');
                setRightStyleSubTab('templates');
                setMobilePanel('styles');
              }
              setIsReelFxOpen(false);
            }}
          />
        </div>
      )}

      {video && (
        <PrepareMediaModal
          isOpen={isPrepareModalOpen}
          video={video}
          uploadProgress={uploadProgress}
          uploadStatus={uploadStatus}
          sourceLanguage={sourceLanguage}
          writingScript={writingScript}
          translateTo={translateTo}
          audioEnhancement={audioEnhancement}
          includeEmojis={includeEmojis}
          secondaryCaptionsEnabled={secondaryCaptionsEnabled}
          secondaryLanguage={secondaryLanguage}
          isGenerating={isGenerating}
          generationError={generationError}
          activeStyle={activeStyle}
          onSelectStyleTemplate={(preset) => setActiveStyle(preset)}
          onClose={() => setIsPrepareModalOpen(false)}
          onSourceLanguageChange={setSourceLanguage}
          onWritingScriptChange={setWritingScript}
          onTranslateToChange={setTranslateTo}
          onAudioEnhancementChange={setAudioEnhancement}
          onIncludeEmojisChange={(enabled) => {
            setIncludeEmojis(enabled);
            if (enabled && captions.length > 0) {
              commitCaptions((prev) => injectSmartEmojisToCaptions(prev));
            }
          }}
          onApplyEmojisNow={handleInjectEmojis}
          hasExistingCaptions={captions.length > 0}
          onSecondaryCaptionsChange={setSecondaryCaptionsEnabled}
          onSecondaryLanguageChange={setSecondaryLanguage}
          onImportSrtCaptions={(imported) => {
            const initialDepth: 'behind' | 'front' = activeStyle.behindSubject ? 'behind' : 'front';
            let smartCaptions: CaptionSegment[] = imported.map((c) =>
              freezeCaptionDefaults(
                {
                  ...c,
                  sfx: 'auto',
                  depthLayer: c.depthLayer && c.depthLayer !== 'auto' ? c.depthLayer : initialDepth,
                },
                activeStyle
              )
            );
            if (includeEmojis) {
              smartCaptions = injectSmartEmojisToCaptions(smartCaptions);
            }
            commitCaptions(() => smartCaptions);
            if (smartCaptions.length > 0) {
              selectSingleCaption(smartCaptions[0].id);
              setLeftPanel('captions');
            }
          }}
          onGenerateCaptions={handleGenerateCaptions}
        />
      )}

      {isOwner && (
        <AdminDashboardModal
          isOpen={isAdminOpen}
          onClose={() => setIsAdminOpen(false)}
        />
      )}

      <TutorialCenterModal
        isOpen={isTutorialOpen}
        onClose={() => setIsTutorialOpen(false)}
        onStartInteractiveTour={() => {
          setShowFirstTimePrompt(false);
          setIsWalkthroughOpen(true);
        }}
        onTriggerAction={handleTutorialAction}
      />

      <InteractiveWalkthrough
        isOpen={isWalkthroughOpen}
        onClose={() => setIsWalkthroughOpen(false)}
        onOpenTutorialCenter={() => setIsTutorialOpen(true)}
        onStartTour={() => {
          setShowFirstTimePrompt(false);
          setIsWalkthroughOpen(true);
        }}
        showFirstTimePrompt={showFirstTimePrompt && !isTutorialOpen && !isShortcutDrawerOpen && !isReelFxOpen && !isExportOpen && !isPrepareModalOpen}
        onDismissFirstTimePrompt={() => setShowFirstTimePrompt(false)}
      />

      {isShortcutDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shot Keys Folder"
        >
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setIsShortcutDrawerOpen(false)}
          />
          <aside className="relative z-10 w-full max-w-[360px] h-full border-l border-amber-400/25 bg-[#0C0C12] shadow-2xl flex flex-col">
            <ShortcutGuidePanel onClose={() => setIsShortcutDrawerOpen(false)} />
          </aside>
        </div>
      )}
    </div>
  );
}
