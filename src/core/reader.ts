import { chunkSpeechText, stripMarkdownForTts } from './textCleaner';

const PAUSE_TAG_RE = /\[(?:pausa|pause|break)\s*:[^\]]+\]/gi;

/**
 * Splits a long document into paragraph-aware readable blocks (default <= 480 chars)
 * so the Reader can display, seek, highlight, cache, and resume cleanly.
 */
export function splitDocumentIntoChunks(rawText: string, maxChars = 480): string[] {
  const cleaned = stripMarkdownForTts(rawText).replace(PAUSE_TAG_RE, ' ');
  const paragraphs = cleaned
    .split(/\r?\n\s*\r?\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return [];
  }

  const chunks: string[] = [];
  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
    } else {
      const subChunks = chunkSpeechText(para, maxChars);
      for (const sub of subChunks) {
        if (sub.trim()) chunks.push(sub.trim());
      }
    }
  }
  return chunks;
}

/** Deterministic FNV-1a cache key for synthesized reader blocks. */
export function computeChunkCacheKey(params: {
  readonly text: string;
  readonly provider: string;
  readonly voiceId: string;
  readonly ratePercent: number;
  readonly pitchSemitones: number;
  readonly lexiconHash: string;
}): string {
  const payload = [
    params.provider,
    params.voiceId,
    String(params.ratePercent),
    String(params.pitchSemitones),
    params.lexiconHash,
    params.text.trim(),
  ].join('|');

  let hashA = 2166136261;
  let hashB = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const code = payload.charCodeAt(i);
    hashA ^= code;
    hashA = Math.imul(hashA, 16777619);
    hashB ^= code + i;
    hashB = Math.imul(hashB, 2246822519);
  }
  return `${(hashA >>> 0).toString(16)}-${(hashB >>> 0).toString(16)}`;
}

/** Computes whole-document reading completion percentage (0–100). */
export function computeReadingProgressPercent(chunkIndex: number, totalChunks: number): number {
  if (totalChunks <= 0) return 0;
  const clamped = Math.max(0, Math.min(totalChunks - 1, chunkIndex));
  return Math.min(100, Math.round(((clamped + 1) / totalChunks) * 100));
}

export function formatDurationClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
