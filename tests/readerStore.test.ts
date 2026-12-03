import { describe, expect, it } from 'vitest';
import {
  computeChunkCacheKey,
  computeReadingProgressPercent,
  splitDocumentIntoChunks,
} from '../src/core/reader';

describe('readerStore helpers', () => {
  it('splits multi-paragraph documents into bounded chunks without breaking sentences', () => {
    const doc = [
      '# Petição Inicial',
      '',
      'Primeiro parágrafo curto sobre os fatos do processo.',
      '',
      'Segundo parágrafo mais longo. '.repeat(25),
    ].join('\n');

    const chunks = splitDocumentIntoChunks(doc, 220);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    expect(chunks[0]).toBe('Petição Inicial');
    expect(chunks[1]).toBe('Primeiro parágrafo curto sobre os fatos do processo.');
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(240);
    }
  });

  it('produces deterministic cache keys that change when voice, pitch, speed, or lexicon change', () => {
    const base = computeChunkCacheKey({
      text: 'Texto de teste.',
      provider: 'piper',
      voiceId: 'pt_BR-faber-medium',
      ratePercent: 0,
      pitchSemitones: 0,
      lexiconHash: 'abc123',
    });
    const same = computeChunkCacheKey({
      text: 'Texto de teste.',
      provider: 'piper',
      voiceId: 'pt_BR-faber-medium',
      ratePercent: 0,
      pitchSemitones: 0,
      lexiconHash: 'abc123',
    });
    const diffPitch = computeChunkCacheKey({
      text: 'Texto de teste.',
      provider: 'piper',
      voiceId: 'pt_BR-faber-medium',
      ratePercent: 0,
      pitchSemitones: 4,
      lexiconHash: 'abc123',
    });
    const diffLex = computeChunkCacheKey({
      text: 'Texto de teste.',
      provider: 'piper',
      voiceId: 'pt_BR-faber-medium',
      ratePercent: 0,
      pitchSemitones: 0,
      lexiconHash: 'zzz999',
    });

    expect(base).toBe(same);
    expect(base).not.toBe(diffPitch);
    expect(base).not.toBe(diffLex);
  });

  it('calculates bounded progress percentages cleanly', () => {
    expect(computeReadingProgressPercent(0, 0)).toBe(0);
    expect(computeReadingProgressPercent(0, 10)).toBe(10);
    expect(computeReadingProgressPercent(4, 10)).toBe(50);
    expect(computeReadingProgressPercent(9, 10)).toBe(100);
    expect(computeReadingProgressPercent(99, 10)).toBe(100);
  });
});
