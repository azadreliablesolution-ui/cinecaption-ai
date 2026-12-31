import type { CaptionSegment, CaptionStyleConfig, ReelFxId } from '../types/caption';
import fxCitySkyline from '../assets/images/fx_city_skyline_1797938428345.jpg';
import fxCoastalRoad from '../assets/images/fx_coastal_road_1797938428094.jpg';
import fxCreatorStudio from '../assets/images/fx_creator_studio_1797938429804.jpg';
import fxSunsetTexture from '../assets/images/fx_sunset_texture_1797938428535.jpg';

export interface ReelFxLoadedImages {
  cards: HTMLImageElement[];
  sunset: HTMLImageElement | null;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function preloadReelFxImages(reelFx?: ReelFxId): Promise<ReelFxLoadedImages> {
  if (
    !reelFx ||
    (reelFx !== 'bw-cards' &&
      reelFx !== '3d-carousel' &&
      reelFx !== 'photo-text' &&
      reelFx !== 'photo-grid')
  ) {
    return { cards: [], sunset: null };
  }
  const [city, coastal, creator, sunset] = await Promise.all([
    loadImg(fxCitySkyline),
    loadImg(fxCoastalRoad),
    loadImg(fxCreatorStudio),
    loadImg(fxSunsetTexture),
  ]);
  const cards = [city, coastal, creator, sunset].filter(Boolean) as HTMLImageElement[];
  return { cards, sunset };
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

export function drawVideoFrameWithReelFx(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  targetW: number,
  targetH: number,
  reelFx: ReelFxId | undefined,
  activeCaption: CaptionSegment | undefined,
  currentTime: number
) {
  ctx.save();
  if (reelFx === 'bw-cards') {
    ctx.filter = 'grayscale(100%) contrast(125%) brightness(78%)';
    ctx.drawImage(video, 0, 0, targetW, targetH);
    ctx.restore();
    return;
  }

  if (reelFx === 'zoom-blur' && activeCaption) {
    const elapsed = Math.max(0, currentTime - activeCaption.startTime);
    const t = Math.min(1, elapsed / 0.62);
    const ease = 1 - Math.pow(1 - t, 3);
    const zoomScale = 1 + (1 - ease) * 0.24;
    const blurPx = t < 0.4 ? (1 - t / 0.4) * 5 : 0;
    ctx.filter = blurPx > 0.2 ? `blur(${blurPx.toFixed(1)}px) brightness(${(1 + (1 - ease) * 0.14).toFixed(2)})` : 'none';
    ctx.translate(targetW / 2, targetH / 2);
    ctx.scale(zoomScale, zoomScale);
    ctx.drawImage(video, -targetW / 2, -targetH / 2, targetW, targetH);
    ctx.restore();
    return;
  }

  ctx.drawImage(video, 0, 0, targetW, targetH);
  ctx.restore();
}

export function drawReelFxOverlayOnCanvas(
  ctx: CanvasRenderingContext2D,
  style: CaptionStyleConfig,
  activeCaption: CaptionSegment | undefined,
  targetW: number,
  targetH: number,
  currentTime: number,
  scaleFactor: number,
  images: ReelFxLoadedImages
): boolean {
  const reelFx = style.reelFx;
  if (!reelFx) return false;
  const headline = (activeCaption?.text || style.previewSample || '').trim();
  const words =
    activeCaption?.words && activeCaption.words.length > 0
      ? activeCaption.words.map((w) => w.word)
      : headline.split(/\s+/).filter(Boolean);

  if (reelFx === 'bw-cards') {
    const cardCount = Math.min(3, images.cards.length);
    if (cardCount > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, 0, targetW, targetH);
      const specs = [
        { dx: -0.14, dy: 0.03, rot: -0.18, s: 0.39, idx: 1 },
        { dx: 0.14, dy: -0.05, rot: 0.16, s: 0.37, idx: 3 },
        { dx: 0, dy: 0, rot: -0.03, s: 0.43, idx: 0 },
      ];
      specs.forEach((sp) => {
        const img = images.cards[sp.idx % images.cards.length];
        if (!img) return;
        const cw = targetW * sp.s;
        const ch = cw * 1.28;
        ctx.save();
        ctx.translate(targetW * (0.5 + sp.dx), targetH * (0.48 + sp.dy));
        ctx.rotate(sp.rot);
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 22 * scaleFactor;
        ctx.fillStyle = '#FFFFFF';
        const pad = 5 * scaleFactor;
        ctx.fillRect(-cw / 2 - pad, -ch / 2 - pad, cw + pad * 2, ch + pad * 2);
        ctx.shadowBlur = 0;
        ctx.filter = 'grayscale(100%) contrast(125%)';
        drawCoverImage(ctx, img, -cw / 2, -ch / 2, cw, ch);
        ctx.restore();
      });
      ctx.restore();
    }
    return false;
  }

  if (reelFx === '3d-carousel' && images.cards.length > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(7,7,14,0.45)';
    ctx.fillRect(0, 0, targetW, targetH);
    const angleBase = currentTime * 0.7;
    const radius = targetW * 0.22;
    const cardsToDraw = images.cards.slice(0, 4).map((img, i) => {
      const angle = angleBase + i * (Math.PI / 2);
      const z = Math.cos(angle);
      const x = Math.sin(angle) * radius;
      return { img, z, x };
    });
    cardsToDraw.sort((a, b) => a.z - b.z);
    for (const c of cardsToDraw) {
      const depthScale = 0.65 + (c.z + 1) * 0.22;
      const cw = targetW * 0.26 * depthScale;
      const ch = cw * 1.32;
      ctx.save();
      ctx.globalAlpha = 0.52 + (c.z + 1) * 0.24;
      ctx.translate(targetW / 2 + c.x, targetH * 0.46);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(1, 1.5 * scaleFactor);
      ctx.beginPath();
      ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 8 * scaleFactor);
      ctx.save();
      ctx.clip();
      drawCoverImage(ctx, c.img, -cw / 2, -ch / 2, cw, ch);
      ctx.restore();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return false;
  }

  if (reelFx === 'photo-grid' && images.cards.length >= 4) {
    const gap = Math.round(6 * scaleFactor);
    const tw = (targetW - gap * 3) / 2;
    const th = (targetH - gap * 3) / 2;
    ctx.save();
    ctx.globalAlpha = 0.88;
    const positions = [
      [gap, gap],
      [gap * 2 + tw, gap],
      [gap, gap * 2 + th],
      [gap * 2 + tw, gap * 2 + th],
    ];
    positions.forEach(([x, y], i) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, tw, th, 8 * scaleFactor);
      ctx.clip();
      drawCoverImage(ctx, images.cards[i], x, y, tw, th);
      ctx.restore();
    });
    ctx.restore();
    return false;
  }

  if (reelFx === 'stacked-word' && activeCaption) {
    const stackLines = words.length >= 2 ? words.slice(0, 4) : [headline];
    const fSize = Math.round(42 * scaleFactor);
    const effY =
      typeof activeCaption.verticalOffset === 'number'
        ? activeCaption.verticalOffset
        : typeof style.verticalOffset === 'number'
          ? style.verticalOffset
          : 50;
    const effX =
      typeof activeCaption.horizontalOffset === 'number'
        ? activeCaption.horizontalOffset
        : (style.horizontalOffset ?? 0);
    const centerX = targetW / 2 + (effX / 100) * targetW;
    const centerY = (effY / 100) * targetH;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.font = `900 ${fSize}px ${style.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lineH = fSize * 1.02;
    const startY = centerY - ((stackLines.length - 1) * lineH) / 2;
    stackLines.forEach((raw, i) => {
      const txt = raw.toUpperCase();
      const y = startY + i * lineH;
      const wObj = activeCaption.words?.[i];
      const isActive = wObj ? currentTime >= wObj.startTime && currentTime <= wObj.endTime : i === 1;
      const isHollow = !isActive && i === 2;
      if (isActive) {
        const mw = ctx.measureText(txt).width;
        ctx.fillStyle = '#D9F94B';
        ctx.beginPath();
        ctx.roundRect(centerX - mw / 2 - 14 * scaleFactor, y - lineH * 0.45, mw + 28 * scaleFactor, lineH * 0.9, 5 * scaleFactor);
        ctx.fill();
        ctx.fillStyle = '#09090D';
        ctx.fillText(txt, centerX, y);
      } else if (isHollow) {
        ctx.lineWidth = Math.max(1.5, 2 * scaleFactor);
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.strokeText(txt, centerX, y);
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(txt, centerX, y);
      }
    });
    ctx.restore();
    return true;
  }

  if (reelFx === 'photo-text' && activeCaption) {
    const heroWord = (words.slice(0, 2).join(' ') || headline).toUpperCase();
    const fSize = Math.round((heroWord.length > 9 ? 44 : 60) * scaleFactor);
    const effY =
      typeof activeCaption.verticalOffset === 'number'
        ? activeCaption.verticalOffset
        : typeof style.verticalOffset === 'number'
          ? style.verticalOffset
          : 50;
    const effX =
      typeof activeCaption.horizontalOffset === 'number'
        ? activeCaption.horizontalOffset
        : (style.horizontalOffset ?? 0);
    const centerX = targetW / 2 + (effX / 100) * targetW;
    const centerY = (effY / 100) * targetH;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.font = `900 ${fSize}px ${style.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const grad = ctx.createLinearGradient(0, centerY - fSize, 0, centerY + fSize);
    grad.addColorStop(0, '#FEF08A');
    grad.addColorStop(0.5, '#F97316');
    grad.addColorStop(1, '#7C2D12');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(249,115,22,0.5)';
    ctx.shadowBlur = 22 * scaleFactor;
    ctx.fillText(heroWord, centerX, centerY);
    ctx.restore();
    return true;
  }

  if (reelFx === 'map-card') {
    ctx.save();
    ctx.fillStyle = 'rgba(8,19,29,0.32)';
    ctx.fillRect(0, 0, targetW, targetH);

    // Route curve
    const sx = targetW / 200;
    const sy = targetH / 355;
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = Math.max(2, 3.5 * scaleFactor);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(22 * sx, 285 * sy);
    ctx.bezierCurveTo(58 * sx, 235 * sy, 92 * sx, 248 * sy, 114 * sx, 198 * sy);
    ctx.bezierCurveTo(134 * sx, 152 * sy, 110 * sx, 120 * sy, 138 * sx, 92 * sy);
    ctx.stroke();

    // Pulsing pin
    const pulse = (currentTime % 1.4) / 1.4;
    ctx.strokeStyle = `rgba(52,211,153,${(1 - pulse) * 0.9})`;
    ctx.lineWidth = Math.max(1.5, 2 * scaleFactor);
    ctx.beginPath();
    ctx.arc(138 * sx, 92 * sy, (8 + pulse * 18) * scaleFactor, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.arc(138 * sx, 92 * sy, 6 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    // Floating location card (respects dragged verticalOffset / horizontalOffset)
    const cardW = targetW * 0.88;
    const cardH = 54 * scaleFactor;
    const effY =
      activeCaption && typeof activeCaption.verticalOffset === 'number'
        ? activeCaption.verticalOffset
        : typeof style.verticalOffset === 'number'
          ? style.verticalOffset
          : 82;
    const effX =
      activeCaption && typeof activeCaption.horizontalOffset === 'number'
        ? activeCaption.horizontalOffset
        : (style.horizontalOffset ?? 0);
    const cardX = targetW / 2 + (effX / 100) * targetW - cardW / 2;
    const cardY = (effY / 100) * targetH - cardH / 2;
    ctx.fillStyle = 'rgba(11,21,30,0.9)';
    ctx.strokeStyle = 'rgba(110,231,183,0.35)';
    ctx.lineWidth = Math.max(1, 1.5 * scaleFactor);
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 12 * scaleFactor);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(15 * scaleFactor)}px ${style.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(headline || 'Live Location Pin', cardX + 20 * scaleFactor, cardY + cardH * 0.38);
    ctx.fillStyle = 'rgba(167,243,208,0.82)';
    ctx.font = `500 ${Math.round(10 * scaleFactor)}px monospace`;
    ctx.fillText('Live Location Pin', cardX + 20 * scaleFactor, cardY + cardH * 0.72);
    ctx.restore();
    return Boolean(activeCaption);
  }

  if (reelFx === 'light-flash' && activeCaption) {
    const elapsed = Math.max(0, currentTime - activeCaption.startTime);
    if (elapsed < 0.72) {
      const alpha = Math.pow(1 - elapsed / 0.72, 1.8) * 0.9;
      ctx.save();
      const grad = ctx.createRadialGradient(
        targetW * 0.5,
        targetH * 0.45,
        0,
        targetW * 0.5,
        targetH * 0.45,
        targetW * 0.85
      );
      grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(254,240,138,${(alpha * 0.75).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.restore();
    }
    return false;
  }

  return false;
}
