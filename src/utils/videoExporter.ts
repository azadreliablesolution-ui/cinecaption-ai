import type { CaptionSegment, CaptionStyleConfig, CaptionWord } from '../types/caption';
import {
  hexToRgba,
  splitTwoTierWords,
  splitEmojiAndText,
  resolveEffectiveWordDepth,
  getDefaultVerticalOffset,
  getDefaultHorizontalOffset,
} from './formatters';
import { loadGoogleFont } from './fontLoader';
import {
  preloadAllSoundBuffers,
  resolveSfxForCaptionSegment,
  resolveWordTickSfx,
  triggerSoundEffect,
} from './soundEffects';
import { initSubjectSegmenter, renderSubjectCutoutToCanvas } from './subjectSegmenter';
import {
  preloadReelFxImages,
  drawVideoFrameWithReelFx,
  drawReelFxOverlayOnCanvas,
} from './reelFxCanvas';

interface ExportVideoOptions {
  videoUrl: string;
  width: number;
  height: number;
  captions: CaptionSegment[];
  style: CaptionStyleConfig;
  filename: string;
  onProgress: (percent: number) => void;
  signal?: AbortSignal;
}

export async function renderCaptionedVideoWebM({
  videoUrl,
  width,
  height,
  captions,
  style,
  filename,
  onProgress,
  signal,
}: ExportVideoOptions): Promise<void> {
  loadGoogleFont(style.fontFamily);
  if (style.kickerFontFamily) {
    loadGoogleFont(style.kickerFontFamily);
  }
  captions.forEach((cap) => {
    if (cap.fontFamily) loadGoogleFont(cap.fontFamily);
  });
  await document.fonts.ready;

  const video = document.createElement('video');
  video.src = videoUrl;
  video.crossOrigin = 'anonymous';
  video.playsInline = true;
  video.muted = false;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Unable to load video for rendering.'));
  });

  const targetW = Math.min(1280, Math.max(360, width || video.videoWidth || 720));
  const targetH = Math.round(targetW * ((height || video.videoHeight || 1280) / (width || video.videoWidth || 720)));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const canvasStream = canvas.captureStream(30);

  // Try to capture video audio + optional synthesized text sound effects
  const videoWithCapture = video as HTMLVideoElement & {
    captureStream?: () => MediaStream;
    mozCaptureStream?: () => MediaStream;
  };
  let combinedStream = canvasStream;
  let exportAudioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  const sfxEnabled = style.sfxPreset !== 'none' && captions.length > 0;

  if (sfxEnabled) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        exportAudioCtx = new AudioCtx();
        if (exportAudioCtx.state === 'suspended') {
          await exportAudioCtx.resume();
        }
        await preloadAllSoundBuffers(exportAudioCtx).catch(() => {});
        audioDest = exportAudioCtx.createMediaStreamDestination();
        try {
          const mediaSource = exportAudioCtx.createMediaElementSource(video);
          mediaSource.connect(audioDest);
        } catch {
          // If MediaElementSource fails, fall back to capturing video audio tracks alongside SFX
          const fallbackStream =
            videoWithCapture.captureStream?.() || videoWithCapture.mozCaptureStream?.();
          const fallbackAudio = fallbackStream?.getAudioTracks() || [];
          if (fallbackAudio.length > 0) {
            combinedStream = new MediaStream([
              ...canvasStream.getVideoTracks(),
              ...fallbackAudio,
              ...audioDest.stream.getAudioTracks(),
            ]);
          }
        }
        if (combinedStream === canvasStream) {
          combinedStream = new MediaStream([
            ...canvasStream.getVideoTracks(),
            ...audioDest.stream.getAudioTracks(),
          ]);
        }
      }
    } catch {
      exportAudioCtx = null;
      audioDest = null;
    }
  }

  if (!exportAudioCtx) {
    try {
      const mediaStream =
        videoWithCapture.captureStream?.() || videoWithCapture.mozCaptureStream?.();
      if (mediaStream) {
        const audioTracks = mediaStream.getAudioTracks();
        if (audioTracks.length > 0) {
          combinedStream = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
        }
      }
    } catch {
      // Fallback to video-only stream if browser restricts captureStream audio
    }
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: selectedMime }));
    recorder.onerror = () => reject(new Error('MediaRecorder failed during export.'));
  });

  if (signal) {
    signal.addEventListener('abort', () => {
      try {
        video.pause();
        if (recorder.state !== 'inactive') recorder.stop();
        exportAudioCtx?.close().catch(() => {});
      } catch {
        // ignore
      }
    });
  }

  let subjectCutoutCanvas: HTMLCanvasElement | null = null;
  const needsSubjectSegmenter =
    Boolean(style.behindSubject) ||
    captions.some(
      (c) =>
        c.depthLayer === 'behind' ||
        c.words.some((w) => w.depthLayer === 'behind')
    );
  if (needsSubjectSegmenter) {
    try {
      await initSubjectSegmenter();
      subjectCutoutCanvas = document.createElement('canvas');
      subjectCutoutCanvas.width = targetW;
      subjectCutoutCanvas.height = targetH;
    } catch {
      subjectCutoutCanvas = null;
    }
  }

  const fxImages = await preloadReelFxImages(style.reelFx);

  video.currentTime = 0;
  recorder.start(250);
  await video.play();

  const scaleFactor = targetW / 540;
  let lastSfxCaptionId: string | null = null;
  let lastSfxWordKey: string | null = null;
  let smoothedCenterX = 0.5;
  let smoothedShoulderY = 0.3;
  let hasSmoothedSubject = false;

  const getCapWords = (cap: CaptionSegment): CaptionWord[] =>
    cap.words.length > 0
      ? cap.words
      : cap.text
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => ({ word: w, startTime: cap.startTime, endTime: cap.endTime }));

  const drawFrame = () => {
    if (signal?.aborted) return;

    const t = video.currentTime;
    const activeCaptions = captions.filter((c) => t >= c.startTime && t <= c.endTime);

    ctx.clearRect(0, 0, targetW, targetH);
    drawVideoFrameWithReelFx(ctx, video, targetW, targetH, style.reelFx, activeCaptions[0], t);

    const fxReplacesText = drawReelFxOverlayOnCanvas(
      ctx,
      style,
      activeCaptions[0],
      targetW,
      targetH,
      t,
      scaleFactor,
      fxImages
    );

    if (activeCaptions.length > 0) {
      if (!fxReplacesText) {
        const anyBehindThisFrame = activeCaptions.some((cap) =>
        getCapWords(cap).some(
          (w) =>
            resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, style.behindSubject) ===
            'behind'
        )
      );
      const anyTrackingThisFrame =
        anyBehindThisFrame &&
        (Boolean(style.autoSubjectMotion) ||
          activeCaptions.some(
            (cap) =>
              cap.depthLayer === 'behind' ||
              cap.words.some((w) => w.depthLayer === 'behind')
          ));

      let maskMetrics: ReturnType<typeof renderSubjectCutoutToCanvas> = null;
      if (anyBehindThisFrame && subjectCutoutCanvas) {
        maskMetrics = renderSubjectCutoutToCanvas(video, subjectCutoutCanvas, {
          threshold: style.subjectMaskThreshold ?? 0.48,
          softness: style.subjectMaskSoftness ?? 1.5,
        });
      }

      let trackDeltaX = 0;
      let trackDeltaY = 0;
      if (anyTrackingThisFrame && maskMetrics?.hasSubject) {
        const alpha = hasSmoothedSubject ? 0.16 : 1;
        smoothedCenterX += (maskMetrics.centerX - smoothedCenterX) * alpha;
        smoothedShoulderY += (maskMetrics.shoulderY - smoothedShoulderY) * alpha;
        hasSmoothedSubject = true;
        trackDeltaX = Math.max(-0.22, Math.min(0.22, smoothedCenterX - 0.5)) * targetW;
        trackDeltaY = Math.max(-0.07, Math.min(0.07, (smoothedShoulderY - 0.3) * 0.55)) * targetH;
      } else {
        hasSmoothedSubject = false;
      }

      // 1. Behind-Subject caption words layer
      for (const cap of activeCaptions) {
        const capWords = getCapWords(cap);
        const hasBehindWords = capWords.some(
          (w) =>
            resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, style.behindSubject) ===
            'behind'
        );
        if (!hasBehindWords) continue;
        drawCaptionOnCanvas(
          ctx,
          cap,
          style,
          targetW,
          targetH,
          t,
          scaleFactor,
          { offsetX: trackDeltaX, offsetY: trackDeltaY },
          'behind'
        );
      }

      // 2. Speaker/Subject cutout layer (sits above behind words and below front words)
      if (anyBehindThisFrame && maskMetrics?.drawn && subjectCutoutCanvas) {
        ctx.drawImage(subjectCutoutCanvas, 0, 0, targetW, targetH);
      }

      // 3. In-Front (Aage) caption words layer
      for (const cap of activeCaptions) {
        const capWords = getCapWords(cap);
        const hasFrontWords = capWords.some(
          (w) =>
            resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, style.behindSubject) ===
            'front'
        );
        if (!hasFrontWords) continue;
        const capHasBehindWords = capWords.some(
          (w) =>
            resolveEffectiveWordDepth(w.depthLayer, cap.depthLayer, style.behindSubject) ===
            'behind'
        );
        drawCaptionOnCanvas(
          ctx,
          cap,
          style,
          targetW,
          targetH,
          t,
          scaleFactor,
          {
            offsetX: capHasBehindWords ? trackDeltaX : 0,
            offsetY: capHasBehindWords ? trackDeltaY : 0,
          },
          'front'
        );
      }
      }

      const active = activeCaptions[activeCaptions.length - 1];
      if (exportAudioCtx && audioDest && style.sfxPreset !== 'none' && active) {
        const activeIdx = captions.findIndex((c) => c.id === active.id);
        const sfxKind = resolveSfxForCaptionSegment(active, style, activeIdx, {
          duration: video.duration || 1,
          width: targetW,
          height: targetH,
        });
        if (sfxKind !== 'none') {
          const volume = style.sfxVolume ?? 0.65;
          const triggerMode = style.sfxTrigger ?? 'line';
          if (active.id !== lastSfxCaptionId) {
            lastSfxCaptionId = active.id;
            const wIdx = active.words.findIndex((w) => t >= w.startTime && t <= w.endTime);
            lastSfxWordKey = wIdx >= 0 ? `${active.id}:${wIdx}` : null;
            triggerSoundEffect(exportAudioCtx, audioDest, sfxKind, volume, false);
          } else if (triggerMode === 'word' && active.words.length > 0) {
            const wIdx = active.words.findIndex((w) => t >= w.startTime && t <= w.endTime);
            if (wIdx > 0) {
              const wordKey = `${active.id}:${wIdx}`;
              if (wordKey !== lastSfxWordKey) {
                lastSfxWordKey = wordKey;
                const tickKind = resolveWordTickSfx(
                  active.words[wIdx]?.word || '',
                  sfxKind,
                  style
                );
                triggerSoundEffect(exportAudioCtx, audioDest, tickKind, volume, true);
              }
            }
          }
        }
      }
    } else {
      lastSfxCaptionId = null;
      lastSfxWordKey = null;
    }

    const duration = video.duration || 1;
    onProgress(Math.min(99, Math.round((t / duration) * 100)));

    if (!video.ended && !video.paused) {
      requestAnimationFrame(drawFrame);
    }
  };

  requestAnimationFrame(drawFrame);

  await new Promise<void>((resolve) => {
    video.onended = () => resolve();
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }

  const blob = await recordingDone;
  exportAudioCtx?.close().catch(() => {});
  if (signal?.aborted) return;

  onProgress(100);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/\.[^.]+$/, '') + '_cinecaption.webm';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function computeCaptionExportTransform(
  caption: Pick<
    CaptionSegment,
    'verticalOffset' | 'horizontalOffset' | 'scale' | 'rotation' | 'textAlign'
  >,
  style: Pick<CaptionStyleConfig, 'verticalOffset' | 'horizontalOffset' | 'position'>,
  canvasW: number,
  canvasH: number,
  motionOffset?: { offsetX: number; offsetY: number }
) {
  const effVert =
    typeof caption.verticalOffset === 'number'
      ? caption.verticalOffset
      : getDefaultVerticalOffset(style);
  const effHoriz =
    typeof caption.horizontalOffset === 'number'
      ? caption.horizontalOffset
      : getDefaultHorizontalOffset(style);
  const effScale =
    typeof caption.scale === 'number' && Number.isFinite(caption.scale) ? caption.scale : 1;
  const effRotation =
    typeof caption.rotation === 'number' && Number.isFinite(caption.rotation)
      ? caption.rotation
      : 0;
  const effAlign = caption.textAlign ?? 'center';
  const centerX = canvasW * ((50 + effHoriz) / 100);
  const centerY = canvasH * (effVert / 100);
  return {
    effVert,
    effHoriz,
    effScale,
    effRotation,
    effAlign,
    centerX,
    centerY,
    drawX: centerX + (motionOffset?.offsetX ?? 0),
    drawY: centerY + (motionOffset?.offsetY ?? 0),
  };
}

function getAlignedLineStartX(
  centerX: number,
  blockWidth: number,
  lineWidth: number,
  align: 'left' | 'center' | 'right'
): number {
  if (align === 'left') return centerX - blockWidth / 2;
  if (align === 'right') return centerX + blockWidth / 2 - lineWidth;
  return centerX - lineWidth / 2;
}

function drawCaptionOnCanvas(
  ctx: CanvasRenderingContext2D,
  caption: CaptionSegment,
  style: CaptionStyleConfig,
  canvasW: number,
  canvasH: number,
  currentTime: number,
  scaleFactor: number,
  motionOffset?: { offsetX: number; offsetY: number },
  depthPass?: 'behind' | 'front'
) {
  const effAnimation = caption.animation ?? style.animation;
  const effFontFamily = caption.fontFamily ?? style.fontFamily;
  const effFontWeight =
    typeof caption.fontWeight === 'number' ? caption.fontWeight : style.fontWeight;
  const effTextColor = caption.textColor ?? style.textColor;
  const effHighlightColor = caption.highlightColor ?? style.highlightColor;
  const effUppercase =
    typeof caption.uppercase === 'boolean' ? caption.uppercase : style.uppercase;
  const effItalic = typeof caption.italic === 'boolean' ? caption.italic : style.italic;
  const effBaseFontSize =
    typeof caption.fontSize === 'number' ? caption.fontSize : style.fontSize;

  const isBehindEmerge = effAnimation === 'behind-emerge';
  const emergeElapsed = Math.max(0, currentTime - caption.startTime);
  const emergeDuration = Math.min(
    0.42,
    Math.max(0.16, (caption.endTime - caption.startTime) * 0.55)
  );
  const emergeRawT = Math.min(1, emergeElapsed / emergeDuration);
  const emergeEase = 1 - Math.pow(1 - emergeRawT, 3);
  const emergeScale = isBehindEmerge ? 0.68 + 0.32 * emergeEase : 1;
  const emergeShiftY = isBehindEmerge ? (1 - emergeEase) * 22 * scaleFactor : 0;
  const emergeOpacity = isBehindEmerge ? Math.min(1, emergeRawT * 2.4) : 1;

  const fontSize = Math.round(effBaseFontSize * scaleFactor * 0.85);
  const italicPrefix = effItalic ? 'italic ' : '';
  ctx.font = `${italicPrefix}${effFontWeight} ${fontSize}px ${effFontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const maxLineWidth = canvasW * ((style.maxWidthPct ?? 88) / 100);
  const words: CaptionWord[] =
    caption.words.length > 0
      ? caption.words
      : caption.text
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => ({ word: w, startTime: caption.startTime, endTime: caption.endTime }));

  const hasBehindWord = words.some(
    (w) => resolveEffectiveWordDepth(w.depthLayer, caption.depthLayer, style.behindSubject) === 'behind'
  );
  const showChromeInPass = !depthPass || depthPass === 'behind' || !hasBehindWord;

  const xf = computeCaptionExportTransform(caption, style, canvasW, canvasH, motionOffset);
  const { centerX, centerY, effScale, effRotation, effAlign } = xf;

  const wrapWords = (
    inputWords: typeof words,
    uppercase: boolean
  ): Array<typeof words> => {
    const out: Array<typeof words> = [];
    let currentLine: typeof words = [];
    let currentLineWidth = 0;
    const spaceWidth = ctx.measureText(' ').width;

    for (const wObj of inputWords) {
      const displayWord = uppercase ? wObj.word.toUpperCase() : wObj.word;
      const wWidth = ctx.measureText(displayWord).width;
      if (currentLine.length > 0 && currentLineWidth + spaceWidth + wWidth > maxLineWidth) {
        out.push(currentLine);
        currentLine = [wObj];
        currentLineWidth = wWidth;
      } else {
        currentLine.push(wObj);
        currentLineWidth += (currentLine.length > 1 ? spaceWidth : 0) + wWidth;
      }
    }
    if (currentLine.length > 0) out.push(currentLine);
    return out;
  };

  if (style.twoTierStyle && words.length > 1) {
    const { kickerWords, mainWords } = splitTwoTierWords(words, style.twoTierStyle);
    const isCozy = style.twoTierStyle === 'serif-cursive-cozy';
    const isRedGlow = style.twoTierStyle === 'red-badge-glow';
    const isAgencyLime = style.twoTierStyle === 'agency-lime-stack';
    const isPodcastAmber = style.twoTierStyle === 'podcast-amber-italic';
    const kickerFontSize = Math.max(
      12,
      Math.round(fontSize * (isCozy ? 0.64 : isPodcastAmber ? 0.45 : isAgencyLime ? 0.42 : 0.44))
    );
    const kickerFont = `${isPodcastAmber ? 'italic ' : ''}${isPodcastAmber ? 500 : isCozy || isAgencyLime ? 600 : 800} ${kickerFontSize}px ${style.kickerFontFamily || effFontFamily}`;
    const mainFont = `${italicPrefix}${effFontWeight} ${fontSize}px ${effFontFamily}`;

    ctx.font = mainFont;
    const mainLines = wrapWords(mainWords, effUppercase);
    const mainLineWidths = mainLines.map((line) =>
      ctx.measureText(
        line.map((w) => (effUppercase ? w.word.toUpperCase() : w.word)).join(' ')
      ).width
    );
    const mainLineHeightPx = fontSize * style.lineHeight;
    const mainTotalHeight = mainLines.length * mainLineHeightPx;

    ctx.font = kickerFont;
    const kickerText = kickerWords
      .map((w) => (style.kickerUppercase ? w.word.toUpperCase() : w.word))
      .join(' ');
    const kickerTextWidth = kickerWords.length > 0 ? ctx.measureText(kickerText).width : 0;
    const kickerPadX = style.kickerBgColor ? 10 * scaleFactor : 0;
    const kickerPadY = style.kickerBgColor ? 4 * scaleFactor : 0;
    const kickerBoxH = kickerWords.length > 0 ? kickerFontSize * 1.2 + kickerPadY * 2 : 0;
    const tierGap = kickerWords.length > 0 ? (isAgencyLime || isPodcastAmber ? -2 : 6) * scaleFactor : 0;
    const totalHeight = kickerBoxH + tierGap + mainTotalHeight;
    const blockWidth = Math.max(...mainLineWidths, kickerTextWidth + kickerPadX * 2, 40);

    const topY = centerY - totalHeight / 2;

    ctx.save();
    ctx.globalAlpha *= emergeOpacity;
    ctx.translate(xf.drawX, xf.drawY + emergeShiftY);
    ctx.rotate((effRotation * Math.PI) / 180);
    ctx.scale(effScale * emergeScale, effScale * emergeScale);
    ctx.translate(-centerX, -centerY);

    if (showChromeInPass && style.backgroundEnabled) {
      const padX = style.backgroundPaddingX * scaleFactor;
      const padY = style.backgroundPaddingY * scaleFactor;
      const boxW = blockWidth + padX * 2;
      const boxH = totalHeight + padY * 2;
      ctx.save();
      ctx.fillStyle = hexToRgba(style.backgroundColor, style.backgroundOpacity);
      ctx.beginPath();
      ctx.roundRect(centerX - boxW / 2, topY - padY, boxW, boxH, style.borderRadius * scaleFactor);
      ctx.fill();
      ctx.restore();
    }

    if (kickerWords.length > 0) {
      const kickerCenterY = topY + kickerBoxH / 2;
      ctx.font = kickerFont;

      if (showChromeInPass && style.kickerBgColor) {
        const bgW = kickerTextWidth + kickerPadX * 2;
        ctx.save();
        if (isRedGlow) {
          ctx.shadowBlur = 18 * scaleFactor;
          ctx.shadowColor = 'rgba(220,38,38,0.85)';
        }
        ctx.fillStyle = style.kickerBgColor;
        ctx.beginPath();
        ctx.roundRect(centerX - bgW / 2, topY, bgW, kickerBoxH, 4 * scaleFactor);
        ctx.fill();
        ctx.restore();
      }

      let cursorX = centerX - kickerTextWidth / 2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      kickerWords.forEach((wObj, idx) => {
        const display = style.kickerUppercase ? wObj.word.toUpperCase() : wObj.word;
        const wordText = idx < kickerWords.length - 1 ? `${display} ` : display;
        const wDepth = resolveEffectiveWordDepth(wObj.depthLayer, caption.depthLayer, style.behindSubject);
        const shouldDrawWord = !depthPass || wDepth === depthPass;
        if (shouldDrawWord) {
          const isHighlighted =
            (effAnimation === 'karaoke' ||
              effAnimation === 'pop' ||
              effAnimation === 'kinetic-scale' ||
              isBehindEmerge) &&
            currentTime >= wObj.startTime &&
            currentTime <= wObj.endTime;
          const wordElapsed = isBehindEmerge ? Math.max(0, currentTime - (wObj.startTime - 0.05)) : 1;
          const wordT = isBehindEmerge ? Math.min(1, wordElapsed / 0.16) : 1;
          const wordEase = 1 - Math.pow(1 - wordT, 3);

          ctx.save();
          if (isBehindEmerge) {
            ctx.globalAlpha *= 0.15 + 0.85 * wordEase;
          }
          if (!style.kickerBgColor) {
            ctx.shadowBlur = 10 * scaleFactor;
            ctx.shadowColor = 'rgba(0,0,0,0.85)';
            ctx.shadowOffsetY = 2 * scaleFactor;
          }
          ctx.fillStyle = isHighlighted ? effHighlightColor : style.kickerColor || '#FFFFFF';
          ctx.fillText(wordText, cursorX, kickerCenterY + (isBehindEmerge ? (1 - wordEase) * 8 * scaleFactor : 0));
          ctx.restore();
        }
        cursorX += ctx.measureText(wordText).width;
      });
    }

    ctx.font = mainFont;
    const mainStartY = topY + kickerBoxH + tierGap;
    mainLines.forEach((line, lineIdx) => {
      const y = mainStartY + mainLineHeightPx * (lineIdx + 0.5);
      const renderedWords = line.map((w) => ({
        ...w,
        display: effUppercase ? w.word.toUpperCase() : w.word,
      }));
      const fullWidth = mainLineWidths[lineIdx];
      let cursorX = getAlignedLineStartX(centerX, blockWidth, fullWidth, effAlign);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      renderedWords.forEach((wObj, idx) => {
        const wordText = idx < renderedWords.length - 1 ? `${wObj.display} ` : wObj.display;
        const wDepth = resolveEffectiveWordDepth(wObj.depthLayer, caption.depthLayer, style.behindSubject);
        const shouldDrawWord = !depthPass || wDepth === depthPass;
        if (shouldDrawWord) {
          const wordDisplayWidth = ctx.measureText(wObj.display).width;
          const isHighlighted =
            (effAnimation === 'karaoke' ||
              effAnimation === 'pop' ||
              effAnimation === 'kinetic-scale' ||
              isBehindEmerge) &&
            currentTime >= wObj.startTime &&
            currentTime <= wObj.endTime;
          const wordElapsed = isBehindEmerge ? Math.max(0, currentTime - (wObj.startTime - 0.05)) : 1;
          const wordT = isBehindEmerge ? Math.min(1, wordElapsed / 0.16) : 1;
          const wordEase = 1 - Math.pow(1 - wordT, 3);
          const wordY = y + (isBehindEmerge ? (1 - wordEase) * 10 * scaleFactor : 0);

          if (isHighlighted && style.highlightBoxEnabled) {
            const padX = 5 * scaleFactor;
            const boxH = fontSize * 1.12;
            ctx.save();
            ctx.fillStyle = style.highlightBoxColor ?? '#7C3AED';
            ctx.beginPath();
            ctx.roundRect(cursorX - padX, wordY - boxH / 2, wordDisplayWidth + padX * 2, boxH, 6 * scaleFactor);
            ctx.fill();
            ctx.restore();
          }

          ctx.save();
          if (isBehindEmerge) {
            ctx.globalAlpha *= 0.15 + 0.85 * wordEase;
          }
          if (style.shadowBlur > 0) {
            ctx.shadowBlur = style.shadowBlur * scaleFactor;
            ctx.shadowColor = style.shadowColor;
            ctx.shadowOffsetY = 2 * scaleFactor;
          }
          const { text: cleanWordText, emoji: emojiWordPart } = splitEmojiAndText(wordText);
          if (cleanWordText) {
            if (style.outlineWidth > 0) {
              ctx.lineWidth = style.outlineWidth * 2 * scaleFactor;
              ctx.strokeStyle = style.outlineColor;
              ctx.lineJoin = 'round';
              ctx.strokeText(cleanWordText, cursorX, wordY);
            }
            if (isPodcastAmber) {
              const goldGrad = ctx.createLinearGradient(0, wordY - fontSize * 0.45, 0, wordY + fontSize * 0.45);
              goldGrad.addColorStop(0, '#FDE047');
              goldGrad.addColorStop(0.56, '#F59E0B');
              goldGrad.addColorStop(1, '#D97706');
              ctx.fillStyle = goldGrad;
            } else {
              ctx.fillStyle = isHighlighted ? effHighlightColor : effTextColor;
            }
            ctx.fillText(cleanWordText, cursorX, wordY);
          }
          if (emojiWordPart) {
            const shift = cleanWordText ? ctx.measureText(cleanWordText).width + 3 * scaleFactor : 0;
            ctx.save();
            ctx.shadowBlur = 0;
            ctx.fillText(emojiWordPart, cursorX + shift, wordY);
            ctx.restore();
          }
          ctx.restore();
        }

        cursorX += ctx.measureText(wordText).width;
      });
    });

    if (showChromeInPass && caption.secondaryText) {
      const secFontSize = Math.max(12, Math.round(fontSize * 0.56));
      const secY = mainStartY + mainTotalHeight + secFontSize * 1.15;
      ctx.save();
      ctx.font = `600 ${secFontSize}px ${effFontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowBlur = 8 * scaleFactor;
      ctx.shadowColor = 'rgba(0,0,0,0.95)';
      ctx.lineWidth = 2 * scaleFactor;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(caption.secondaryText, centerX, secY);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(caption.secondaryText, centerX, secY);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Word-wrap into lines (single-tier styles)
  const lines = wrapWords(words, effUppercase);
  const lineWidths = lines.map((line) =>
    ctx.measureText(
      line.map((w) => (effUppercase ? w.word.toUpperCase() : w.word)).join(' ')
    ).width
  );
  const blockWidth = Math.max(...lineWidths, 40);

  const lineHeightPx = fontSize * style.lineHeight;
  const totalTextHeight = lines.length * lineHeightPx;

  ctx.save();
  ctx.globalAlpha *= emergeOpacity;
  ctx.translate(xf.drawX, xf.drawY + emergeShiftY);
  ctx.rotate((effRotation * Math.PI) / 180);
  ctx.scale(effScale * emergeScale, effScale * emergeScale);
  ctx.translate(-centerX, -centerY);

  if (showChromeInPass && style.backgroundEnabled) {
    const padX = style.backgroundPaddingX * scaleFactor;
    const padY = style.backgroundPaddingY * scaleFactor;
    const boxW = blockWidth + padX * 2;
    const boxH = totalTextHeight + padY * 2;
    const boxX = centerX - boxW / 2;
    const boxY = centerY - boxH / 2;

    ctx.save();
    if (style.glassAccentColor) {
      ctx.shadowBlur = 24 * scaleFactor;
      ctx.shadowColor = hexToRgba(style.glassAccentColor, 0.35);
    }
    ctx.fillStyle = hexToRgba(style.backgroundColor, style.backgroundOpacity);
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, style.borderRadius * scaleFactor);
    ctx.fill();

    if (style.glassAccentColor) {
      const grad = ctx.createRadialGradient(
        boxX + boxW * 0.75,
        boxY + boxH * 0.5,
        4,
        boxX + boxW * 0.75,
        boxY + boxH * 0.5,
        boxW * 0.65
      );
      grad.addColorStop(0, hexToRgba(style.glassAccentColor, 0.28));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1, 1.25 * scaleFactor);
      ctx.strokeStyle = hexToRgba(style.glassAccentColor, 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  lines.forEach((line, lineIdx) => {
    const y = centerY - totalTextHeight / 2 + lineHeightPx * (lineIdx + 0.5);
    const renderedWords = line.map((w) => ({
      ...w,
      display: effUppercase ? w.word.toUpperCase() : w.word,
    }));
    const fullWidth = lineWidths[lineIdx];
    let cursorX = getAlignedLineStartX(centerX, blockWidth, fullWidth, effAlign);

    ctx.textAlign = 'left';

    renderedWords.forEach((wObj, idx) => {
      const wordText = idx < renderedWords.length - 1 ? `${wObj.display} ` : wObj.display;
      const wDepth = resolveEffectiveWordDepth(wObj.depthLayer, caption.depthLayer, style.behindSubject);
      const shouldDrawWord = !depthPass || wDepth === depthPass;
      if (shouldDrawWord) {
        const wordDisplayWidth = ctx.measureText(wObj.display).width;
        const isHighlighted =
          (effAnimation === 'karaoke' ||
            effAnimation === 'pop' ||
            effAnimation === 'kinetic-scale' ||
            isBehindEmerge) &&
          currentTime >= wObj.startTime &&
          currentTime <= wObj.endTime;
        const wordElapsed = isBehindEmerge ? Math.max(0, currentTime - (wObj.startTime - 0.05)) : 1;
        const wordT = isBehindEmerge ? Math.min(1, wordElapsed / 0.16) : 1;
        const wordEase = 1 - Math.pow(1 - wordT, 3);
        const wordY = y + (isBehindEmerge ? (1 - wordEase) * 10 * scaleFactor : 0);

        if (isHighlighted && style.highlightBoxEnabled) {
          const padX = 5 * scaleFactor;
          const boxH = fontSize * 1.12;
          ctx.save();
          ctx.fillStyle = style.highlightBoxColor ?? '#7C3AED';
          ctx.beginPath();
          ctx.roundRect(
            cursorX - padX,
            wordY - boxH / 2,
            wordDisplayWidth + padX * 2,
            boxH,
            6 * scaleFactor
          );
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        if (isBehindEmerge) {
          ctx.globalAlpha *= 0.15 + 0.85 * wordEase;
        }
        if (style.reelFx === 'word-pop' && isHighlighted) {
          const cx = cursorX + wordDisplayWidth / 2;
          ctx.translate(cx, wordY - 3 * scaleFactor);
          ctx.rotate(-0.035);
          ctx.scale(1.16, 1.16);
          ctx.translate(-cx, -wordY);
        }
        if (style.shadowBlur > 0) {
          ctx.shadowBlur = style.shadowBlur * scaleFactor;
          ctx.shadowColor = style.shadowColor;
          ctx.shadowOffsetY = 2 * scaleFactor;
        }

        const { text: cleanWordText, emoji: emojiWordPart } = splitEmojiAndText(wordText);
        if (cleanWordText) {
          if (style.outlineWidth > 0) {
            ctx.lineWidth = style.outlineWidth * 2 * scaleFactor;
            ctx.strokeStyle = style.outlineColor;
            ctx.lineJoin = 'round';
            ctx.strokeText(cleanWordText, cursorX, wordY);
          }
          ctx.fillStyle = isHighlighted ? effHighlightColor : effTextColor;
          ctx.fillText(cleanWordText, cursorX, wordY);
        }
        if (emojiWordPart) {
          const shift = cleanWordText ? ctx.measureText(cleanWordText).width + 3 * scaleFactor : 0;
          ctx.save();
          ctx.shadowBlur = 0;
          ctx.fillText(emojiWordPart, cursorX + shift, wordY);
          ctx.restore();
        }
        ctx.restore();
      }

      cursorX += ctx.measureText(wordText).width;
    });
  });

  if (showChromeInPass && caption.secondaryText) {
    const secFontSize = Math.max(12, Math.round(fontSize * 0.56));
    const secY = centerY + totalTextHeight / 2 + secFontSize * 1.15;
    ctx.save();
    ctx.font = `600 ${secFontSize}px ${effFontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowBlur = 8 * scaleFactor;
    ctx.shadowColor = 'rgba(0,0,0,0.95)';
    ctx.lineWidth = 2 * scaleFactor;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(caption.secondaryText, centerX, secY);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(caption.secondaryText, centerX, secY);
    ctx.restore();
  }
  ctx.restore();
}
