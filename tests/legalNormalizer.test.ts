import { describe, expect, it } from 'vitest';
import { DEFAULT_LEGAL_LEXICON } from '../src/core/lexicon';
import { normalizeLegalText, numberToWordsPt, preprocessSpeechText } from '../src/core/legalNormalizer';

describe('legalNormalizer', () => {
  it('converts numbers to Portuguese words accurately', () => {
    expect(numberToWordsPt(0)).toBe('zero');
    expect(numberToWordsPt(15)).toBe('quinze');
    expect(numberToWordsPt(100)).toBe('cem');
    expect(numberToWordsPt(1234)).toBe('mil duzentos e trinta e quatro');
  });

  it('expands Art., §, incisos, currency, and percentages while preserving pause tags', () => {
    const input = 'Nos termos do Art. 5º, § 2º, inciso IV [pausa:1s], multa de 15% sobre R$ 1.234,56.';
    const out = normalizeLegalText(input);
    expect(out).toContain('artigo quinto');
    expect(out).toContain('parágrafo segundo');
    expect(out).toContain('inciso quarto');
    expect(out).toContain('[pausa:1s]');
    expect(out).toContain('quinze por cento');
    expect(out).toContain('mil duzentos e trinta e quatro reais e cinquenta e seis centavos');
  });

  it('chains legal normalization with custom lexicon', () => {
    const input = 'O STF aplicou o Art. 5º da CF/88 no CPC com R$ 500,00.';
    const out = preprocessSpeechText(input, DEFAULT_LEGAL_LEXICON, true);
    expect(out).toContain('Supremo Tribunal Federal');
    expect(out).toContain('artigo quinto');
    expect(out).toContain('Constituição Federal');
    expect(out).toContain('Código de Processo Civil');
    expect(out).toContain('quinhentos reais');
  });
});
