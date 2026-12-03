import { applyLexicon, type LexiconEntry } from './lexicon';

const PAUSE_SPLIT_RE = /(\[(?:pausa|pause|break)\s*:[^\]]+\])/gi;

const UNITS = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
] as const;

const TENS = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
] as const;

const HUNDREDS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
] as const;

const ORDINALS_1_TO_9 = [
  '',
  'primeiro',
  'segundo',
  'terceiro',
  'quarto',
  'quinto',
  'sexto',
  'sétimo',
  'oitavo',
  'nono',
] as const;

function underThousandToWords(n: number): string {
  if (n <= 0) return 'zero';
  if (n === 100) return 'cem';
  if (n < 20) return UNITS[n] ?? '';
  if (n < 100) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    return u === 0 ? (TENS[t] ?? '') : `${TENS[t] ?? ''} e ${UNITS[u] ?? ''}`;
  }
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return rem === 0 ? (HUNDREDS[h] ?? '') : `${HUNDREDS[h] ?? ''} e ${underThousandToWords(rem)}`;
}

/** Converts a non-negative integer (up to 999 billion) to Portuguese words. */
export function numberToWordsPt(rawNum: number): string {
  if (!Number.isFinite(rawNum) || rawNum < 0) return String(rawNum);
  const n = Math.floor(rawNum);
  if (n === 0) return 'zero';

  const scales: readonly { readonly value: number; readonly singular: string; readonly plural: string }[] = [
    { value: 1_000_000_000, singular: 'bilhão', plural: 'bilhões' },
    { value: 1_000_000, singular: 'milhão', plural: 'milhões' },
    { value: 1_000, singular: 'mil', plural: 'mil' },
  ];

  const parts: string[] = [];
  let rem = n;

  for (const scale of scales) {
    if (rem >= scale.value) {
      const q = Math.floor(rem / scale.value);
      rem %= scale.value;
      if (scale.value === 1000 && q === 1) {
        parts.push('mil');
      } else {
        const label = q === 1 ? scale.singular : scale.plural;
        parts.push(`${underThousandToWords(q)} ${label}`);
      }
    }
  }

  if (rem > 0) {
    const restText = underThousandToWords(rem);
    if (parts.length > 0 && (rem < 100 || rem % 100 === 0)) {
      parts.push(`e ${restText}`);
    } else {
      parts.push(restText);
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function romanToInt(romanRaw: string): number | null {
  const roman = romanRaw.toUpperCase();
  if (!/^[IVXLCDM]+$/.test(roman)) return null;
  const map: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < roman.length; i += 1) {
    const cur = map[roman[i] ?? ''] ?? 0;
    const next = map[roman[i + 1] ?? ''] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total > 0 && total <= 3999 ? total : null;
}

function formatNumberArticleOrParagraph(numStr: string): string {
  const n = Number.parseInt(numStr, 10);
  if (!Number.isFinite(n)) return numStr;
  if (n >= 1 && n <= 9) return ORDINALS_1_TO_9[n] ?? numStr;
  return numberToWordsPt(n);
}

function normalizeLegalSegment(segment: string): string {
  let out = segment;

  // 1. Artigos: Art. 5º / art. 5o / arts. 1º e 2º
  out = out.replace(/\barts?\.\s*(\d+)[º°o]?/gi, (_m, num: string) => {
    const n = Number.parseInt(num, 10);
    if (!Number.isFinite(n)) return _m;
    return `artigo ${formatNumberArticleOrParagraph(num)}`;
  });

  // 2. Parágrafos: §§, § único, § 2º
  out = out.replace(/§§\s*/g, 'parágrafos ');
  out = out.replace(/§\s*único/gi, 'parágrafo único');
  out = out.replace(/§\s*(\d+)[º°o]?/g, (_m, num: string) => {
    return `parágrafo ${formatNumberArticleOrParagraph(num)}`;
  });

  // 3. Incisos e divisões com algarismos romanos: inciso IV -> inciso quarto; inciso XII -> inciso doze
  out = out.replace(
    /\b(inciso|inc\.|capítulo|seção|subseção|título|livro|anexo)\s+([IVXLCDM]+)\b/gi,
    (_m, label: string, roman: string) => {
      const value = romanToInt(roman);
      if (value === null) return _m;
      const cleanLabel = /^inc\.$/i.test(label) ? 'inciso' : label.toLowerCase();
      if (value >= 1 && value <= 9 && (cleanLabel === 'inciso' || cleanLabel === 'parágrafo')) {
        return `${cleanLabel} ${ORDINALS_1_TO_9[value] ?? numberToWordsPt(value)}`;
      }
      return `${cleanLabel} ${numberToWordsPt(value)}`;
    }
  );

  // 4. Valores monetários em Reais: R$ 1.234,56 / R$ 500
  out = out.replace(/R\$\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{2}))?/g, (_m, intRaw: string, centsRaw?: string) => {
    const cleanInt = Number.parseInt(intRaw.replaceAll('.', ''), 10);
    const cents = centsRaw ? Number.parseInt(centsRaw, 10) : 0;
    if (!Number.isFinite(cleanInt)) return _m;

    const reaisWord = cleanInt === 1 ? 'real' : 'reais';
    const intWords = numberToWordsPt(cleanInt);
    if (!centsRaw || cents === 0) {
      return cleanInt === 0 ? 'zero reais' : `${intWords} ${reaisWord}`;
    }
    const centWord = cents === 1 ? 'centavo' : 'centavos';
    const centWords = numberToWordsPt(cents);
    if (cleanInt === 0) {
      return `${centWords} ${centWord}`;
    }
    return `${intWords} ${reaisWord} e ${centWords} ${centWord}`;
  });

  // 5. Percentuais: 12,5% ou 15%
  out = out.replace(/(\d+(?:,\d+)?)\s*%/g, (_m, rawVal: string) => {
    const [intPart, decPart] = rawVal.split(',');
    const intNum = Number.parseInt(intPart ?? '0', 10);
    if (!Number.isFinite(intNum)) return _m;
    const intWords = numberToWordsPt(intNum);
    if (!decPart) {
      return `${intWords} por cento`;
    }
    const decWords = decPart
      .split('')
      .map((d) => UNITS[Number.parseInt(d, 10)] ?? d)
      .join(' ');
    return `${intWords} vírgula ${decWords} por cento`;
  });

  return out;
}

/**
 * Normalizes legal references, currency, and percentages in Portuguese
 * while keeping `[pausa:...]` timing tags completely untouched.
 */
export function normalizeLegalText(text: string): string {
  if (!text.trim()) return text;
  const parts = text.split(PAUSE_SPLIT_RE);
  return parts
    .map((part, idx) => (idx % 2 === 1 ? part : normalizeLegalSegment(part)))
    .join('');
}

/**
 * Full text preprocessing pipeline applied consistently across Studio, Reader,
 * and Live Preview: optional legal normalization followed by custom lexicon.
 */
export function preprocessSpeechText(
  text: string,
  entries: readonly LexiconEntry[],
  legalNormalize: boolean
): string {
  const withoutPageMarkers = text.replace(/\[\[PAGE:\d+\]\]\s*/g, '');
  const afterLegal = legalNormalize ? normalizeLegalText(withoutPageMarkers) : withoutPageMarkers;
  return applyLexicon(afterLegal, entries);
}
