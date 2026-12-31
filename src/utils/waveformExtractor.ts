/**
 * Extracts normalized amplitude peaks (0..1) from an uploaded video/audio File
 * using the browser Web Audio API. Gracefully returns an empty array if the
 * browser cannot decode the audio container.
 */
export async function extractAudioWaveformPeaks(
  file: File,
  sampleCount = 180
): Promise<number[]> {
  try {
    // Avoid decoding excessively huge buffers if browser memory is tight;
    // up to 100 MB is safe in modern desktop browsers, decodeAudioData parses the audio track.
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return [];

    const arrayBuffer = await file.arrayBuffer();
    const audioCtx = new AudioCtx();
    try {
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
      const channelData = audioBuffer.getChannelData(0);
      const totalSamples = channelData.length;
      if (totalSamples === 0) return [];

      const blockSize = Math.max(1, Math.floor(totalSamples / sampleCount));
      const peaks: number[] = [];
      let globalMax = 0.01;

      for (let i = 0; i < sampleCount; i++) {
        const start = i * blockSize;
        const end = Math.min(totalSamples, start + blockSize);
        let peak = 0;
        const step = Math.max(1, Math.floor((end - start) / 64));
        for (let j = start; j < end; j += step) {
          const abs = Math.abs(channelData[j]);
          if (abs > peak) peak = abs;
        }
        if (peak > globalMax) globalMax = peak;
        peaks.push(peak);
      }

      return peaks.map((p) => Number(Math.min(1, p / globalMax).toFixed(3)));
    } finally {
      await audioCtx.close().catch(() => {});
    }
  } catch {
    return [];
  }
}
