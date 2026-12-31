import type { CaptionSegment } from '../types/caption';
import { rebuildWordTimings } from './formatters';

function parseTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const h = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;
    const s = Number(parts[2]) || 0;
    return Number((h * 3600 + m * 60 + s).toFixed(2));
  }
  if (parts.length === 2) {
    const m = Number(parts[0]) || 0;
    const s = Number(parts[1]) || 0;
    return Number((m * 60 + s).toFixed(2));
  }
  return 0;
}

export function parseSubtitleFile(content: string): CaptionSegment[] {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^WEBVTT[^\n]*\n+/i, '');

  const blocks = normalized.split(/\n{2,}/);
  const segments: CaptionSegment[] = [];

  blocks.forEach((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const timeLineIndex = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIndex === -1) return;

    const timeLine = lines[timeLineIndex];
    const [startRaw, endRawPart] = timeLine.split('-->');
    if (!startRaw || !endRawPart) return;

    const endRaw = endRawPart.trim().split(/\s+/)[0];
    const startTime = parseTimestamp(startRaw);
    const endTime = Math.max(startTime + 0.25, parseTimestamp(endRaw));

    const textLines = lines.slice(timeLineIndex + 1);
    const text = textLines.join(' ').replace(/<[^>]+>/g, '').trim();
    if (!text) return;

    segments.push({
      id: `srt-${Date.now()}-${idx}`,
      startTime,
      endTime,
      text,
      originalText: text,
      words: rebuildWordTimings(text, startTime, endTime),
    });
  });

  return segments.sort((a, b) => a.startTime - b.startTime);
}
