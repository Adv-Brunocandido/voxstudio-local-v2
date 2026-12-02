import { describe, expect, it } from 'vitest';
import { countStats, parseScriptSegments } from '../src/core/pauseParser';

describe('pauseParser', () => {
  it('parses speech blocks and pause tags in ms and seconds', () => {
    const input = 'Olá Brasil! [pausa:500ms] Tudo bem? [pause:1.5s] Vamos começar. [break:2s]';
    const segments = parseScriptSegments(input);

    expect(segments).toEqual([
      { type: 'speech', text: 'Olá Brasil!' },
      { type: 'silence', durationMs: 500 },
      { type: 'speech', text: 'Tudo bem?' },
      { type: 'silence', durationMs: 1500 },
      { type: 'speech', text: 'Vamos começar.' },
      { type: 'silence', durationMs: 2000 },
    ]);
  });

  it('clamps out-of-range pauses between 50ms and 15000ms and supports comma decimals', () => {
    const segments = parseScriptSegments('A [pausa:10ms] B [pausa:25,5s] C');
    expect(segments).toEqual([
      { type: 'speech', text: 'A' },
      { type: 'silence', durationMs: 50 },
      { type: 'speech', text: 'B' },
      { type: 'silence', durationMs: 15000 },
      { type: 'speech', text: 'C' },
    ]);
  });

  it('computes accurate script stats', () => {
    const stats = countStats('Primeira linha.\nSegunda linha [pausa:750ms] final.');
    expect(stats.words).toBe(5);
    expect(stats.lines).toBe(2);
    expect(stats.speechSegments).toBe(2);
    expect(stats.pauseCount).toBe(1);
    expect(stats.totalPauseMs).toBe(750);
  });
});
