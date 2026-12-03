import { describe, expect, it } from 'vitest';
import {
  applyLexicon,
  DEFAULT_LEGAL_LEXICON,
  exportLexiconCsv,
  exportLexiconJson,
  mergeDefaultLexicon,
  parseImportedLexicon,
  type LexiconEntry,
} from '../src/core/lexicon';

describe('lexicon pronunciation dictionary', () => {
  it('provides 200+ curated Brazilian legal, tax, and everyday acronyms', () => {
    expect(DEFAULT_LEGAL_LEXICON.length).toBeGreaterThanOrEqual(200);
    const sample = 'Exmo. Des. do TJMG aplicou a LGPD, AgInt e SISBAJUD no CPC/2015.';
    const out = applyLexicon(sample, DEFAULT_LEGAL_LEXICON);
    expect(out).toContain('Excelentíssimo');
    expect(out).toContain('Desembargador');
    expect(out).toContain('Tribunal de Justiça de Minas Gerais');
    expect(out).toContain('Lei Geral de Proteção de Dados');
    expect(out).toContain('Agravo Interno');
    expect(out).toContain('Sisbajud');
    expect(out).toContain('Código de Processo Civil de dois mil e quinze');
  });

  it('non-destructively merges missing default entries while preserving custom user entries', () => {
    const custom: LexiconEntry[] = [
      { id: 'leg-stf', term: 'STF', replacement: 'Supremo Customizado', caseSensitive: true, wholeWord: true, enabled: true },
    ];
    const merged = mergeDefaultLexicon(custom);
    expect(merged[0]?.replacement).toBe('Supremo Customizado');
    expect(merged.length).toBeGreaterThanOrEqual(DEFAULT_LEGAL_LEXICON.length);
  });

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
