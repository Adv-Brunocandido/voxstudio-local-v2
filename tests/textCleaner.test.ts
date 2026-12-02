import { describe, expect, it } from 'vitest';
import { chunkSpeechText, stripMarkdownForTts } from '../src/core/textCleaner';

describe('textCleaner', () => {
  it('strips markdown formatting while preserving pause tags', () => {
    const raw =
      '## Direito Constitucional\n\n**Atenção:** Veja o [artigo quinto](https://example.test) e `codigo()`! [pausa:500ms]\n\n- Item um\n- Item dois';
    const clean = stripMarkdownForTts(raw);

    expect(clean).not.toContain('##');
    expect(clean).not.toContain('**');
    expect(clean).not.toContain('https://example.test');
    expect(clean).toContain('Direito Constitucional');
    expect(clean).toContain('Atenção: Veja o artigo quinto e codigo()!');
    expect(clean).toContain('[pausa:500ms]');
  });

  it('chunks long Portuguese text without breaking common abbreviations', () => {
    const text =
      'Conforme o Art. 5º da Constituição, o Dr. Silva sustentou a tese perante a turma. ' +
      'A Sra. Maria apresentou os documentos às fls. 12 do processo. ' +
      'Portanto, o pedido merece total acolhimento nesta oportunidade.';

    const chunks = chunkSpeechText(text, 120);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]).toBe('Conforme o Art. 5º da Constituição, o Dr. Silva sustentou a tese perante a turma.');
    expect(chunks[0]).toContain('Art. 5º');
    expect(chunks[0]).toContain('Dr. Silva');
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(120);
    }
  });
});
