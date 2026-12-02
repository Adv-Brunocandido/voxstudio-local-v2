import type { SubtitleCue, WordBoundary } from './types';

function pad(value: number, width = 2): string {
  return String(Math.max(0, Math.floor(value))).padStart(width, '0');
}

function formatTimestamp(ms: number, separator: ',' | '.'): string {
  const clamped = Math.max(0, Math.round(ms));
  const hours = Math.floor(clamped / 3_600_000);
  const minutes = Math.floor((clamped % 3_600_000) / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1000);
  const millis = clamped % 1000;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(millis, 3)}`;
}

const PT_CUE_ABBREVIATION_RE =
  /^(?:art|arts|dr|dra|drs|dras|sr|sra|srs|sras|prof|profa|inc|etc|fls|fl|p|pp|n|núm|num|obs|ex|cap|par|vol)\.$/i;

function isSentenceBoundary(word: string): boolean {
  if (PT_CUE_ABBREVIATION_RE.test(word.trim())) {
    return false;
  }
  return /[.!?…]["'»)\]]*$/.test(word);
}

function isClauseBoundary(word: string): boolean {
  return /[,;:—]["'»)\]]*$/.test(word);
}

function joinWords(tokens: readonly WordBoundary[]): string {
  return tokens
    .map((t) => t.text.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+([,.;:!?])/g, '$1');
}

/**
 * Groups timed WordBoundary events into readable subtitle cues, respecting
 * sentence punctuation and character/word budgets per line.
 */
export function groupWordBoundariesToCues(
  words: readonly WordBoundary[],
  maxCharsPerCue = 46,
  maxWordsPerCue = 9
): SubtitleCue[] {
  if (words.length === 0) {
    return [];
  }

  const cues: SubtitleCue[] = [];
  let bucket: WordBoundary[] = [];
  let charCount = 0;

  const flush = (): void => {
    if (bucket.length === 0) return;
    const first = bucket[0];
    const last = bucket[bucket.length - 1];
    if (!first || !last) return;

    const startMs = Math.max(0, Math.round(first.offsetMs));
    const endMs = Math.max(startMs + 120, Math.round(last.offsetMs + last.durationMs));
    const text = joinWords(bucket);
    if (text.length > 0) {
      cues.push({
        index: cues.length + 1,
        startMs,
        endMs,
        text,
      });
    }
    bucket = [];
    charCount = 0;
  };

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (!word) continue;

    const clean = word.text.trim();
    if (!clean) continue;

    const projectedChars = charCount + (bucket.length > 0 ? 1 : 0) + clean.length;
    const previous = bucket[bucket.length - 1];
    const largeGap = previous !== undefined && word.offsetMs - (previous.offsetMs + previous.durationMs) > 450;

    if (bucket.length > 0 && (largeGap || projectedChars > maxCharsPerCue || bucket.length >= maxWordsPerCue)) {
      flush();
    }

    bucket.push(word);
    charCount += (bucket.length > 1 ? 1 : 0) + clean.length;

    const remaining = words.length - i - 1;
    if (isSentenceBoundary(clean)) {
      flush();
    } else if (isClauseBoundary(clean) && charCount >= Math.round(maxCharsPerCue * 0.6) && remaining > 1) {
      flush();
    }
  }

  flush();
  return cues;
}

/** Serializes subtitle cues to SubRip (.srt) format. */
export function formatSrt(cues: readonly SubtitleCue[]): string {
  if (cues.length === 0) return '';
  return cues
    .map(
      (cue) =>
        `${cue.index}\n${formatTimestamp(cue.startMs, ',')} --> ${formatTimestamp(cue.endMs, ',')}\n${cue.text}`
    )
    .join('\n\n');
}

/** Serializes subtitle cues to WebVTT (.vtt) format. */
export function formatVtt(cues: readonly SubtitleCue[]): string {
  const header = 'WEBVTT\n\n';
  if (cues.length === 0) return header.trimEnd();
  const body = cues
    .map((cue) => `${formatTimestamp(cue.startMs, '.')} --> ${formatTimestamp(cue.endMs, '.')}\n${cue.text}`)
    .join('\n\n');
  return `${header}${body}`;
}
