export interface LexiconEntry {
  readonly id: string;
  readonly term: string;
  readonly replacement: string;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  readonly enabled: boolean;
  readonly category?: string;
}

const LEXICON_STORAGE_KEY = 'voxstudio.lexicon.v1';
const PAUSE_SPLIT_RE = /(\[(?:pausa|pause|break)\s*:[^\]]+\])/gi;

function legalEntry(
  id: string,
  term: string,
  replacement: string,
  options?: { caseSensitive?: boolean; wholeWord?: boolean; category?: string }
): LexiconEntry {
  return {
    id,
    term,
    replacement,
    caseSensitive: options?.caseSensitive ?? false,
    wholeWord: options?.wholeWord ?? true,
    enabled: true,
    category: options?.category ?? 'Jurídico',
  };
}

export const DEFAULT_LEGAL_LEXICON: readonly LexiconEntry[] = [
  legalEntry('leg-stf', 'STF', 'Supremo Tribunal Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-stj', 'STJ', 'Superior Tribunal de Justiça', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tst', 'TST', 'Tribunal Superior do Trabalho', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tse', 'TSE', 'Tribunal Superior Eleitoral', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-stm', 'STM', 'Superior Tribunal Militar', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-cnj', 'CNJ', 'Conselho Nacional de Justiça', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-tjsp', 'TJSP', 'Tribunal de Justiça de São Paulo', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trf', 'TRF', 'Tribunal Regional Federal', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-trt', 'TRT', 'Tribunal Regional do Trabalho', { caseSensitive: true, category: 'Tribunais' }),
  legalEntry('leg-cf88', 'CF/88', 'Constituição Federal de mil novecentos e oitenta e oito', { category: 'Códigos' }),
  legalEntry('leg-crfb', 'CRFB', 'Constituição da República Federativa do Brasil', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpc', 'CPC', 'Código de Processo Civil', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cpp', 'CPP', 'Código de Processo Penal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cp', 'CP', 'Código Penal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cc', 'CC', 'Código Civil', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-cdc', 'CDC', 'Código de Defesa do Consumidor', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-clt', 'CLT', 'Consolidação das Leis do Trabalho', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-ctn', 'CTN', 'Código Tributário Nacional', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lef', 'LEF', 'Lei de Execuções Fiscais', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lrf', 'LRF', 'Lei de Responsabilidade Fiscal', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lindb', 'LINDB', 'Lei de Introdução às Normas do Direito Brasileiro', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-eca', 'ECA', 'Estatuto da Criança e do Adolescente', { caseSensitive: true, category: 'Códigos' }),
  legalEntry('leg-lc', 'LC', 'Lei Complementar', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-ec', 'EC', 'Emenda Constitucional', { caseSensitive: true, category: 'Normas' }),
  legalEntry('leg-mp', 'MP', 'Ministério Público', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-mpf', 'MPF', 'Ministério Público Federal', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-mpe', 'MPE', 'Ministério Público Estadual', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-dpu', 'DPU', 'Defensoria Pública da União', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-agu', 'AGU', 'Advocacia-Geral da União', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pgfn', 'PGFN', 'Procuradoria-Geral da Fazenda Nacional', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pgm', 'PGM', 'Procuradoria-Geral do Município', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pge', 'PGE', 'Procuradoria-Geral do Estado', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-oab', 'OAB', 'O A B', { caseSensitive: true, category: 'Instituições' }),
  legalEntry('leg-pje', 'PJe', 'Pê Jota É', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-eproc', 'eproc', 'e-proc', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-esaj', 'e-SAJ', 'e-Saj', { caseSensitive: false, category: 'Sistemas' }),
  legalEntry('leg-adi', 'ADI', 'Ação Direta de Inconstitucionalidade', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-adc', 'ADC', 'Ação Declaratória de Constitucionalidade', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-adpf', 'ADPF', 'Arguição de Descumprimento de Preceito Fundamental', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-aresp', 'AREsp', 'Agravo em Recurso Especial', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-resp', 'REsp', 'Recurso Especial', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-are', 'ARE', 'Agravo em Recurso Extraordinário', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-re', 'RE', 'Recurso Extraordinário', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-hc', 'HC', 'Habeas Corpus', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-ms', 'MS', 'Mandado de Segurança', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rms', 'RMS', 'Recurso em Mandado de Segurança', { caseSensitive: true, category: 'Ações & Recursos' }),
  legalEntry('leg-rpv', 'RPV', 'Requisição de Pequeno Valor', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-cda', 'CDA', 'Certidão de Dívida Ativa', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-iptu', 'IPTU', 'I P T U', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-icms', 'ICMS', 'I C M S', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-iss', 'ISS', 'I S S', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-itbi', 'ITBI', 'I T B I', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-itcmd', 'ITCMD', 'I T C M D', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-irpf', 'IRPF', 'Imposto de Renda Pessoa Física', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-irpj', 'IRPJ', 'Imposto de Renda Pessoa Jurídica', { caseSensitive: true, category: 'Financeiro/Tributário' }),
  legalEntry('leg-inss', 'INSS', 'I N S S', { caseSensitive: true, category: 'Previdenciário' }),
  legalEntry('leg-fgts', 'FGTS', 'F G T S', { caseSensitive: true, category: 'Trabalhista' }),
  legalEntry('leg-ibs', 'IBS', 'Imposto sobre Bens e Serviços', { caseSensitive: true, category: 'Reforma Tributária' }),
  legalEntry('leg-cbs', 'CBS', 'Contribuição sobre Bens e Serviços', { caseSensitive: true, category: 'Reforma Tributária' }),
  legalEntry('leg-arts', 'arts.', 'artigos', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-art', 'art.', 'artigo', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-inc', 'inc.', 'inciso', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-fls', 'fls.', 'folhas', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-fl', 'fl.', 'folha', { caseSensitive: false, category: 'Abreviações' }),
  legalEntry('leg-num', 'nº', 'número', { caseSensitive: false, category: 'Abreviações' }),
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildEntryRegex(entry: LexiconEntry): RegExp {
  const escaped = escapeRegex(entry.term.trim());
  const flags = entry.caseSensitive ? 'gu' : 'giu';
  if (entry.wholeWord) {
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, flags);
  }
  return new RegExp(escaped, flags);
}

/**
 * Applies enabled lexicon substitutions across speech text while leaving
 * `[pausa:...]` tags intact. Longer terms match before shorter terms.
 */
export function applyLexicon(text: string, entries: readonly LexiconEntry[]): string {
  if (!text.trim() || entries.length === 0) {
    return text;
  }

  const active = entries
    .filter((e) => e.enabled && e.term.trim().length > 0 && e.replacement.trim().length > 0)
    .slice()
    .sort((a, b) => b.term.length - a.term.length)
    .map((entry) => ({
      regex: buildEntryRegex(entry),
      replacement: entry.replacement,
    }));

  if (active.length === 0) {
    return text;
  }

  const parts = text.split(PAUSE_SPLIT_RE);
  return parts
    .map((part, idx) => {
      // Odd indices match PAUSE_SPLIT_RE capturing group
      if (idx % 2 === 1) return part;
      let current = part;
      for (const rule of active) {
        current = current.replace(rule.regex, () => rule.replacement);
      }
      return current;
    })
    .join('');
}

/** Deterministic lightweight hash of active lexicon entries for Reader audio cache keys. */
export function hashLexicon(entries: readonly LexiconEntry[], legalNormalize: boolean): string {
  const serialized =
    `${legalNormalize ? 'L1' : 'L0'}|` +
    entries
      .filter((e) => e.enabled)
      .map((e) => `${e.term}=${e.replacement}:${e.caseSensitive ? 1 : 0}:${e.wholeWord ? 1 : 0}`)
      .join(';');

  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function loadLexicon(): LexiconEntry[] {
  try {
    const raw = window.localStorage.getItem(LEXICON_STORAGE_KEY);
    if (!raw) return [...DEFAULT_LEGAL_LEXICON];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_LEGAL_LEXICON];
    const valid: LexiconEntry[] = [];
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const rec = item as Record<string, unknown>;
      const term = typeof rec['term'] === 'string' ? rec['term'] : '';
      const replacement = typeof rec['replacement'] === 'string' ? rec['replacement'] : '';
      if (!term || !replacement) continue;
      valid.push({
        id: typeof rec['id'] === 'string' ? rec['id'] : `lex-${valid.length}-${Date.now()}`,
        term,
        replacement,
        caseSensitive: typeof rec['caseSensitive'] === 'boolean' ? rec['caseSensitive'] : false,
        wholeWord: typeof rec['wholeWord'] === 'boolean' ? rec['wholeWord'] : true,
        enabled: typeof rec['enabled'] === 'boolean' ? rec['enabled'] : true,
        ...(typeof rec['category'] === 'string' ? { category: rec['category'] } : {}),
      });
    }
    return valid;
  } catch {
    return [...DEFAULT_LEGAL_LEXICON];
  }
}

export function saveLexicon(entries: readonly LexiconEntry[]): void {
  try {
    window.localStorage.setItem(LEXICON_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportLexiconJson(entries: readonly LexiconEntry[]): string {
  return JSON.stringify(entries, null, 2);
}

export function exportLexiconCsv(entries: readonly LexiconEntry[]): string {
  const esc = (v: string): string => `"${v.replaceAll('"', '""')}"`;
  const lines = ['term,replacement,caseSensitive,wholeWord,enabled,category'];
  for (const e of entries) {
    lines.push(
      [
        esc(e.term),
        esc(e.replacement),
        String(e.caseSensitive),
        String(e.wholeWord),
        String(e.enabled),
        esc(e.category ?? 'Personalizado'),
      ].join(',')
    );
  }
  return lines.join('\n');
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? '';
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',' || ch === ';') {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

export function parseImportedLexicon(rawText: string): LexiconEntry[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed: unknown = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const entries: LexiconEntry[] = [];
    for (const item of arr) {
      if (typeof item !== 'object' || item === null) continue;
      const rec = item as Record<string, unknown>;
      const term = typeof rec['term'] === 'string' ? rec['term'].trim() : '';
      const replacement = typeof rec['replacement'] === 'string' ? rec['replacement'].trim() : '';
      if (!term || !replacement) continue;
      entries.push({
        id: typeof rec['id'] === 'string' && rec['id'] ? rec['id'] : `imp-${Date.now()}-${entries.length}`,
        term,
        replacement,
        caseSensitive: typeof rec['caseSensitive'] === 'boolean' ? rec['caseSensitive'] : false,
        wholeWord: typeof rec['wholeWord'] === 'boolean' ? rec['wholeWord'] : true,
        enabled: typeof rec['enabled'] === 'boolean' ? rec['enabled'] : true,
        category: typeof rec['category'] === 'string' ? rec['category'] : 'Importado',
      });
    }
    return entries;
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const out: LexiconEntry[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const cols = parseCsvRow(lines[i] ?? '');
    if (i === 0 && cols[0]?.toLowerCase() === 'term') continue;
    const term = cols[0]?.trim() ?? '';
    const replacement = cols[1]?.trim() ?? '';
    if (!term || !replacement) continue;
    out.push({
      id: `csv-${Date.now()}-${out.length}`,
      term,
      replacement,
      caseSensitive: cols[2]?.toLowerCase() === 'true',
      wholeWord: cols[3]?.toLowerCase() !== 'false',
      enabled: cols[4]?.toLowerCase() !== 'false',
      category: cols[5]?.trim() || 'Importado',
    });
  }
  return out;
}
