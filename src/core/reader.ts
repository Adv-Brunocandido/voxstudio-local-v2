import { chunkSpeechText, stripMarkdownForTts } from './textCleaner';

const PAUSE_TAG_RE = /\[(?:pausa|pause|break)\s*:[^\]]+\]/gi;
const PAGE_MARKER_RE = /\[\[PAGE:(\d+)\]\]/g;
const MARKDOWN_HEADING_RE = /^#{1,4}\s+(.+)$/;
const STRUCTURED_HEADING_RE =
  /^(?:cap[ií]tulo|chapter|se[cç][aã]o|t[ií]tulo|parte|livro|m[oó]dulo|unidade|ponto\b|anexo)\b/i;

export interface ReaderChunkMeta {
  readonly page?: number;
  readonly chapter?: string;
}

export interface ReaderChapterRef {
  readonly title: string;
  readonly chunkIndex: number;
  readonly page?: number;
}

export interface SplitDocumentResult {
  readonly chunks: string[];
  readonly chunkMeta: ReaderChunkMeta[];
  readonly chapters: ReaderChapterRef[];
  readonly totalPages: number;
}

/**
 * Splits a long document into paragraph-aware readable blocks (default <= 480 chars)
 * while automatically extracting PDF page numbers (`[[PAGE:N]]`) and Chapter/Section headings.
 */
export function splitDocumentWithMeta(rawText: string, maxChars = 480): SplitDocumentResult {
  const withPageBreaks = rawText
    .replace(/\r\n/g, '\n')
    .replace(/(\[\[PAGE:\d+\]\])/g, '\n\n$1\n\n')
    .replace(/\n(#{1,4}\s+[^\n]+)/g, '\n\n$1\n\n');

  const rawParagraphs = withPageBreaks.split(/\n\s*\n+/);
  const chunks: string[] = [];
  const chunkMeta: ReaderChunkMeta[] = [];
  const chapters: ReaderChapterRef[] = [];

  let currentPage: number | undefined;
  let currentChapter: string | undefined;
  let maxPage = 0;

  for (const rawPara of rawParagraphs) {
    let para = rawPara;
    let match: RegExpExecArray | null = PAGE_MARKER_RE.exec(para);
    while (match !== null) {
      const parsedPage = Number.parseInt(match[1] ?? '', 10);
      if (Number.isFinite(parsedPage) && parsedPage > 0) {
        currentPage = parsedPage;
        if (parsedPage > maxPage) maxPage = parsedPage;
      }
      match = PAGE_MARKER_RE.exec(para);
    }
    PAGE_MARKER_RE.lastIndex = 0;

    para = para.replace(PAGE_MARKER_RE, ' ').trim();
    if (!para) continue;

    const firstRawLine = para.split('\n')[0]?.trim() ?? '';
    const mdHeadingMatch = MARKDOWN_HEADING_RE.exec(firstRawLine);
    const cleanedFirstLine = stripMarkdownForTts(firstRawLine).replace(/\s+/g, ' ').trim();

    let detectedHeading: string | null = null;
    if (mdHeadingMatch?.[1]) {
      detectedHeading = stripMarkdownForTts(mdHeadingMatch[1]).replace(/\s+/g, ' ').trim();
    } else if (
      cleanedFirstLine.length >= 4 &&
      cleanedFirstLine.length <= 140 &&
      STRUCTURED_HEADING_RE.test(cleanedFirstLine)
    ) {
      detectedHeading = cleanedFirstLine;
    }

    if (detectedHeading) {
      currentChapter = detectedHeading.slice(0, 90);
      const alreadySameChunk =
        chapters.length > 0 && chapters[chapters.length - 1]?.chunkIndex === chunks.length;
      if (!alreadySameChunk) {
        chapters.push({
          title: currentChapter,
          chunkIndex: chunks.length,
          ...(currentPage !== undefined ? { page: currentPage } : {}),
        });
      }
    }

    const cleanPara = stripMarkdownForTts(para)
      .replace(PAUSE_TAG_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanPara) continue;

    const parts = cleanPara.length <= maxChars ? [cleanPara] : chunkSpeechText(cleanPara, maxChars);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      chunks.push(trimmed);
      chunkMeta.push({
        ...(currentPage !== undefined ? { page: currentPage } : {}),
        ...(currentChapter !== undefined ? { chapter: currentChapter } : {}),
      });
    }
  }

  return {
    chunks,
    chunkMeta,
    chapters,
    totalPages: maxPage,
  };
}

/**
 * Splits a long document into paragraph-aware readable blocks (default <= 480 chars)
 * so the Reader can display, seek, highlight, cache, and resume cleanly.
 */
export function splitDocumentIntoChunks(rawText: string, maxChars = 480): string[] {
  return splitDocumentWithMeta(rawText, maxChars).chunks;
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
    'v2',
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
