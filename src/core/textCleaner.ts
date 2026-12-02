const PAUSE_TAG_REGEX = /\[(?:pausa|pause|break)\s*:\s*\d+(?:[.,]\d+)?\s*(?:ms|s)?\s*\]/gi;

const PT_ABBREVIATION_RE =
  /(?:^|\s)(?:art|arts|dr|dra|drs|dras|sr|sra|srs|sras|prof|profa|inc|etc|fls|fl|p|pp|n|núm|num|obs|ex|cap|par|vol|tel|cit|ap|min|max|srta)\.\s*$/i;

/**
 * Strips Markdown syntax, code fences, tables, HTML/XML tags, and emojis
 * into clean speakable prose while preserving explicit `[pausa:...]` tags.
 */
export function stripMarkdownForTts(input: string): string {
  if (!input) return '';

  const preservedPauses: string[] = [];
  let text = input.replace(PAUSE_TAG_REGEX, (tag) => {
    const token = `\uE000VOXPAUSE${preservedPauses.length}\uE001`;
    preservedPauses.push(tag);
    return ` ${token} `;
  });

  text = text
    .replaceAll('\r\n', '\n')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\|.*\|.*$/gm, ' ')
    .replace(/^(?:[-*_]){3,}\s*$/gm, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*{2,3}([^*\n]+)\*{2,3}/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_{2,3}([^_\n]+)_{2,3}/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]+/gu, ' ')
    .replace(/[*_`#>|\\]+/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  text = text.replace(/\uE000VOXPAUSE(\d+)\uE001/g, (_full, idxRaw: string) => {
    const idx = Number.parseInt(idxRaw, 10);
    return preservedPauses[idx] ?? '';
  });

  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

function findSentenceBreak(slice: string): number {
  let searchEnd = slice.length;
  while (searchEnd > Math.floor(slice.length * 0.45)) {
    const match = /[.!?…](?=\s|$)/.exec(slice.slice(0, searchEnd).split('').reverse().join(''));
    if (!match) break;
    const candidateIdx = searchEnd - 1 - match.index;
    const prefix = slice.slice(0, candidateIdx + 1);
    if (!PT_ABBREVIATION_RE.test(prefix)) {
      return candidateIdx + 1;
    }
    searchEnd = candidateIdx;
  }
  return -1;
}

/**
 * Splits long speech text into chunks bounded by `maxChars` without breaking
 * mid-sentence or splitting Portuguese legal/common abbreviations (`Art.`, `Dr.`).
 */
export function chunkSpeechText(text: string, maxChars = 650): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const paragraphs = clean.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];

  for (const para of paragraphs) {
    let remaining = para;
    while (remaining.length > maxChars) {
      const windowText = remaining.slice(0, maxChars);
      let cut = findSentenceBreak(windowText);
      if (cut <= 0) {
        const commaCut = Math.max(windowText.lastIndexOf('; '), windowText.lastIndexOf(', '));
        if (commaCut > Math.floor(maxChars * 0.5)) {
          cut = commaCut + 1;
        }
      }
      if (cut <= 0) {
        const spaceCut = windowText.lastIndexOf(' ');
        cut = spaceCut > Math.floor(maxChars * 0.4) ? spaceCut : maxChars;
      }
      const head = remaining.slice(0, cut).trim();
      if (head) chunks.push(head);
      remaining = remaining.slice(cut).trim();
    }
    if (remaining) {
      const last = chunks[chunks.length - 1];
      if (last && last.length + 1 + remaining.length <= maxChars) {
        chunks[chunks.length - 1] = `${last}\n${remaining}`;
      } else {
        chunks.push(remaining);
      }
    }
  }

  return chunks;
}
