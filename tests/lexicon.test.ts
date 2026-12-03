import { describe, expect, it } from 'vitest';
import {
  applyLexicon,
  DEFAULT_LEGAL_LEXICON,
  exportLexiconCsv,
  exportLexiconJson,
  parseImportedLexicon,
  type LexiconEntry,
} from '../src/core/lexicon';

describe('lexicon pronunciation dictionary', () => {
  it('replaces whole-word legal acronyms while preserving pause tags', () => {
    const input = 'O STF analisou o CPC [pausa:500ms] e o MPF recorreu no STJ.';
    const out = applyLexicon(input, DEFAULT_LEGAL_LEXICON);
    expect(out).toContain('Supremo Tribunal Federal');
    expect(out).toContain('Código de Processo Civil');
    expect(out).toContain('[pausa:500ms]');
    expect(out).toContain('Ministério Público Federal');
    expect(out).toContain('Superior Tribunal de Justiça');
  });

  it('respects caseSensitive and wholeWord boundaries', () => {
    const entries: LexiconEntry[] = [
      { id: '1', term: 'MP', replacement: 'Ministério Público', caseSensitive: true, wholeWord: true, enabled: true },
      { id: '2', term: 'AREsp', replacement: 'Agravo em Recurso Especial', caseSensitive: true, wholeWord: true, enabled: true },
      { id: '3', term: 'RE', replacement: 'Recurso Extraordinário', caseSensitive: true, wholeWord: true, enabled: true },
    ];
    expect(applyLexicon('O tempo do AREsp e do RE no MP.', entries)).toBe(
      'O tempo do Agravo em Recurso Especial e do Recurso Extraordinário no Ministério Público.'
    );
    expect(applyLexicon('mp em minúsculas não troca', entries)).toBe('mp em minúsculas não troca');
  });

  it('round-trips JSON and CSV import/export cleanly', () => {
    const sample = DEFAULT_LEGAL_LEXICON.slice(0, 4);
    const jsonParsed = parseImportedLexicon(exportLexiconJson(sample));
    expect(jsonParsed).toHaveLength(4);
    expect(jsonParsed[0]?.term).toBe(sample[0]?.term);

    const csvParsed = parseImportedLexicon(exportLexiconCsv(sample));
    expect(csvParsed).toHaveLength(4);
    expect(csvParsed[1]?.replacement).toBe(sample[1]?.replacement);
  });
});
