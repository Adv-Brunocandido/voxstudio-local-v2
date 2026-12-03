export const ACCEPTED_FILE_EXTENSIONS =
  '.txt,.md,.markdown,.pdf,.docx,.rtf,.html,.htm,.srt,.vtt,.csv,.json,.xml,.log';

export interface ImportedTextResult {
  readonly title: string;
  readonly text: string;
}

/** Removes internal `[[PAGE:N]]` pagination markers before spoken synthesis or Studio editing. */
export function stripPageMarkers(text: string): string {
  return text.replace(/\[\[PAGE:\d+\]\]\s*/g, '');
}

function decodeWindows1252Byte(byteVal: number): string {
  // Windows-1252 0x80..0x9F overrides; 0xA0..0xFF match Unicode directly
  const cp1252: Record<number, string> = {
    0x80: '€',
    0x82: '‚',
    0x83: 'ƒ',
    0x84: '„',
    0x85: '…',
    0x86: '†',
    0x87: '‡',
    0x88: 'ˆ',
    0x89: '‰',
    0x8a: 'Š',
    0x8b: '‹',
    0x8c: 'Œ',
    0x8e: 'Ž',
    0x91: '‘',
    0x92: '’',
    0x93: '“',
    0x94: '”',
    0x95: '•',
    0x96: '–',
    0x97: '—',
    0x98: '˜',
    0x99: '™',
    0x9a: 'š',
    0x9b: '›',
    0x9c: 'œ',
    0x9e: 'ž',
    0x9f: 'Ÿ',
  };
  return cp1252[byteVal] ?? String.fromCharCode(byteVal);
}

/** Strips RTF formatting groups, control words, and decodes hex/Unicode escapes. */
export function stripRtfToText(rtf: string): string {
  if (!rtf.trim()) return '';
  let text = rtf;

  // Drop metadata/font/color/stylesheet/pict destination groups safely (keep delimiter space)
  text = text.replace(
    /\{\\\*?(?:fonttbl|colortbl|stylesheet|info|pict|object|header|footer|generator)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi,
    ' '
  );

  // Convert paragraph/line breaks
  text = text.replace(/\\par\b\s?|\\line\b\s?/gi, '\n').replace(/\\tab\b\s?/gi, '\t');

  // Decode Unicode \uN? escapes
  text = text.replace(/\\u(-?\d+)\??/g, (_m, codeRaw: string) => {
    const code = Number.parseInt(codeRaw, 10);
    const unsigned = code < 0 ? code + 65536 : code;
    return Number.isFinite(unsigned) ? String.fromCharCode(unsigned) : '';
  });

  // Decode \'hh hex escapes (Windows-1252)
  text = text.replace(/\\'([0-9a-f]{2})/gi, (_m, hex: string) => {
    const byteVal = Number.parseInt(hex, 16);
    return Number.isFinite(byteVal) ? decodeWindows1252Byte(byteVal) : '';
  });

  // Strip escaped symbols & remaining RTF control words/braces
  text = text
    .replace(/\\([\\{}])/g, '$1')
    .replace(/\\[a-z]+-?\d*\s?/gi, '')
    .replace(/[{}]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

/** Extracts readable text from HTML or XML, removing scripts/styles cleanly. */
export function stripHtmlToText(html: string): string {
  if (!html.trim()) return '';
  const withoutBlocks = html
    .replace(/<(script|style|noscript|head)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|br)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  return withoutBlocks
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Extracts spoken lines from `.srt` or `.vtt` subtitle files without indices or timecodes. */
export function stripSubtitlesToText(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const kept: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^WEBVTT/i.test(trimmed) || /^NOTE\b/i.test(trimmed)) continue;
    if (/^\d+$/.test(trimmed)) continue;
    if (/\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s*-->\s*\d{1,2}:\d{2}/.test(trimmed)) continue;
    kept.push(trimmed.replace(/<[^>]+>/g, ''));
  }
  return kept.join('\n').trim();
}

/** Extracts paragraph-separated text from a DOCX `word/document.xml` string. */
export function extractDocxXmlText(documentXml: string): string {
  const decodeXmlEntities = (s: string): string =>
    s
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");

  const paragraphs: string[] = [];
  const pMatches = documentXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  for (const pXml of pMatches) {
    const textPieces: string[] = [];
    const tokenRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g;
    let m: RegExpExecArray | null = tokenRe.exec(pXml);
    while (m !== null) {
      if (m[1] !== undefined) {
        textPieces.push(decodeXmlEntities(m[1]));
      } else if (m[0].includes('w:tab')) {
        textPieces.push(' ');
      } else {
        textPieces.push('\n');
      }
      m = tokenRe.exec(pXml);
    }
    const line = textPieces.join('').trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs.join('\n\n').trim();
}

async function extractPdfText(file: File): Promise<string> {
  const [pdfjsLib, workerUrlMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlMod.default;
  const buffer = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;

  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines: string[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string') {
        lines.push(item.str);
        if ('hasEOL' in item && item.hasEOL) {
          lines.push('\n');
        } else {
          lines.push(' ');
        }
      }
    }
    const pageText = lines
      .join('')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (pageText) pages.push(`[[PAGE:${p}]]\n${pageText}`);
  }
  return pages.join('\n\n').trim();
}

async function extractDocxText(file: File): Promise<string> {
  const JSZipMod = await import('jszip');
  const JSZip = JSZipMod.default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Arquivo DOCX inválido: word/document.xml não encontrado.');
  }
  const xml = await docFile.async('string');
  return extractDocxXmlText(xml);
}

/**
 * Extracts clean speakable text from TXT, MD, PDF, DOCX, RTF, HTML, XML,
 * SRT, VTT, CSV, or JSON files completely client-side.
 */
export async function extractTextFromFile(file: File): Promise<ImportedTextResult> {
  const extMatch = /\.([a-z0-9]+)$/i.exec(file.name);
  const ext = (extMatch?.[1] ?? 'txt').toLowerCase();
  const title = file.name.replace(/\.[a-z0-9]+$/i, '') || 'Documento Importado';

  let text: string;
  if (ext === 'pdf') {
    text = await extractPdfText(file);
  } else if (ext === 'docx') {
    text = await extractDocxText(file);
  } else if (ext === 'rtf') {
    text = stripRtfToText(await file.text());
  } else if (ext === 'html' || ext === 'htm' || ext === 'xml') {
    text = stripHtmlToText(await file.text());
  } else if (ext === 'srt' || ext === 'vtt') {
    text = stripSubtitlesToText(await file.text());
  } else {
    text = await file.text();
  }

  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`Não foi possível extrair texto legível de "${file.name}".`);
  }
  return { title, text: trimmed };
}
