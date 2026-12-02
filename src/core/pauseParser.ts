import type { ScriptSegment, ScriptStats } from './types';

const PAUSE_TAG_REGEX = /\[(?:pausa|pause|break)\s*:\s*(\d+(?:[.,]\d+)?)\s*(ms|s)?\s*\]/gi;
const MIN_PAUSE_MS = 50;
const MAX_PAUSE_MS = 15000;

function clampPauseMs(rawValue: number, unit: string | undefined): number {
  const multiplier = unit?.toLowerCase() === 'ms' ? 1 : 1000;
  const ms = Math.round(rawValue * multiplier);
  return Math.max(MIN_PAUSE_MS, Math.min(MAX_PAUSE_MS, ms));
}

/**
 * Splits a user script into speech blocks and explicit silence markers
 * such as `[pausa:500ms]`, `[pausa:1.5s]`, `[pause:800ms]`, or `[break:2s]`.
 */
export function parseScriptSegments(input: string): ScriptSegment[] {
  const normalized = input.replaceAll('\r\n', '\n');
  const segments: ScriptSegment[] = [];
  let lastIndex = 0;

  PAUSE_TAG_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = PAUSE_TAG_REGEX.exec(normalized);
  while (match !== null) {
    const before = normalized.slice(lastIndex, match.index).trim();
    if (before.length > 0) {
      segments.push({ type: 'speech', text: before });
    }

    const numericPart = (match[1] ?? '0').replace(',', '.');
    const parsedNum = Number.parseFloat(numericPart);
    if (Number.isFinite(parsedNum) && parsedNum > 0) {
      segments.push({
        type: 'silence',
        durationMs: clampPauseMs(parsedNum, match[2]),
      });
    }

    lastIndex = match.index + match[0].length;
    match = PAUSE_TAG_REGEX.exec(normalized);
  }

  const tail = normalized.slice(lastIndex).trim();
  if (tail.length > 0) {
    segments.push({ type: 'speech', text: tail });
  }

  return segments;
}

/** Computes character, word, line, and pause tag metrics for the script editor. */
export function countStats(input: string): ScriptStats {
  const normalized = input.replaceAll('\r\n', '\n');
  const trimmed = normalized.trim();
  const segments = parseScriptSegments(normalized);

  let speechSegments = 0;
  let pauseCount = 0;
  let totalPauseMs = 0;
  let words = 0;

  for (const seg of segments) {
    if (seg.type === 'speech') {
      speechSegments += 1;
      const segWords = seg.text.split(/\s+/).filter(Boolean);
      words += segWords.length;
    } else {
      pauseCount += 1;
      totalPauseMs += seg.durationMs;
    }
  }

  const lines = trimmed.length === 0 ? 0 : normalized.split('\n').length;

  return {
    chars: normalized.length,
    words,
    lines,
    speechSegments,
    pauseCount,
    totalPauseMs,
  };
}
