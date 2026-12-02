import { describe, expect, it } from 'vitest';
import { formatSrt, formatVtt, groupWordBoundariesToCues } from '../src/core/subtitleGenerator';
import type { WordBoundary } from '../src/core/types';

describe('subtitleGenerator', () => {
  it('groups word boundaries on sentence punctuation and formats SRT/VTT', () => {
    const words: WordBoundary[] = [
      { text: 'Olá', offsetMs: 0, durationMs: 250 },
      { text: 'mundo!', offsetMs: 260, durationMs: 340 },
      { text: 'Áudio', offsetMs: 1100, durationMs: 300 },
      { text: 'privado.', offsetMs: 1410, durationMs: 490 },
    ];

    const cues = groupWordBoundariesToCues(words);
    expect(cues).toEqual([
      { index: 1, startMs: 0, endMs: 600, text: 'Olá mundo!' },
      { index: 2, startMs: 1100, endMs: 1900, text: 'Áudio privado.' },
    ]);

    const srt = formatSrt(cues);
    expect(srt).toContain('1\n00:00:00,000 --> 00:00:00,600\nOlá mundo!');
    expect(srt).toContain('2\n00:00:01,100 --> 00:00:01,900\nÁudio privado.');

    const vtt = formatVtt(cues);
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true);
    expect(vtt).toContain('00:00:00.000 --> 00:00:00.600\nOlá mundo!');
  });
});
