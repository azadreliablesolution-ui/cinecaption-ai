export async function extractVideoThumbnails(
  videoUrl: string,
  frameCount = 18
): Promise<string[]> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.src = videoUrl;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    let settled = false;
    const finish = (frames: string[]) => {
      if (settled) return;
      settled = true;
      video.src = '';
      resolve(frames);
    };

    const timeout = window.setTimeout(() => finish([]), 12000);

    video.onloadedmetadata = async () => {
      const duration = video.duration;
      if (!duration || !Number.isFinite(duration) || duration <= 0) {
        window.clearTimeout(timeout);
        finish([]);
        return;
      }

      const vw = video.videoWidth || 320;
      const vh = video.videoHeight || 180;
      const thumbH = 44;
      const thumbW = Math.max(28, Math.round((vw / vh) * thumbH));

      const canvas = document.createElement('canvas');
      canvas.width = thumbW;
      canvas.height = thumbH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        window.clearTimeout(timeout);
        finish([]);
        return;
      }

      const frames: string[] = [];
      const count = Math.max(6, Math.min(24, frameCount));

      for (let i = 0; i < count; i++) {
        const targetTime = Math.min(duration - 0.05, (i / count) * duration + 0.05);
        try {
          await new Promise<void>((seekResolve) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              seekResolve();
            };
            video.addEventListener('seeked', onSeeked, { once: true });
            video.currentTime = Math.max(0, targetTime);
          });
          ctx.drawImage(video, 0, 0, thumbW, thumbH);
          frames.push(canvas.toDataURL('image/jpeg', 0.55));
        } catch {
          break;
        }
      }

      window.clearTimeout(timeout);
      finish(frames);
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      finish([]);
    };
  });
}
