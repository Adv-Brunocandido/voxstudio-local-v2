import { describe, expect, it } from 'vitest';
import { applyProsodyDsp, changePitchSemitones, timeStretchWsola } from '../src/core/dsp';

function makeSine(freqHz: number, sampleRate: number, durationSec: number): Float32Array {
  const len = Math.round(sampleRate * durationSec);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = 0.6 * Math.sin((2 * Math.PI * freqHz * i) / sampleRate);
  }
  return out;
}

function estimateFreqZeroCrossing(samples: Float32Array, sampleRate: number): number {
  const start = Math.floor(samples.length * 0.15);
  const end = Math.floor(samples.length * 0.85);
  let rising = 0;
  for (let i = start + 1; i < end; i += 1) {
    const prev = samples[i - 1] ?? 0;
    const curr = samples[i] ?? 0;
    if (prev < 0 && curr >= 0) rising += 1;
  }
  const durSec = (end - start) / sampleRate;
  return rising / durSec;
}

describe('dsp pitch & speed', () => {
  it('identity prosody keeps exact length and energy', () => {
    const sr = 24000;
    const src = makeSine(440, sr, 0.5);
    const out = applyProsodyDsp(src, sr, { tempo: 1.0, semitones: 0 });
    expect(out.length).toBe(src.length);
    expect(Math.abs((out[100] ?? 0) - (src[100] ?? 0))).toBeLessThan(1e-5);
  });

  it('timeStretchWsola 2.0x halves duration while preserving pitch (~440 Hz)', () => {
    const sr = 24000;
    const src = makeSine(440, sr, 1.0);
    const fast = timeStretchWsola(src, sr, 2.0);
    expect(fast.length).toBeGreaterThan(Math.round(sr * 0.44));
    expect(fast.length).toBeLessThan(Math.round(sr * 0.56));
    const freq = estimateFreqZeroCrossing(fast, sr);
    expect(freq).toBeGreaterThan(400);
    expect(freq).toBeLessThan(480);
  });

  it('changePitchSemitones +12 doubles frequency (~880 Hz) and preserves duration', () => {
    const sr = 24000;
    const src = makeSine(440, sr, 0.8);
    const shifted = changePitchSemitones(src, sr, 12);
    expect(shifted.length).toBeGreaterThan(Math.round(src.length * 0.9));
    expect(shifted.length).toBeLessThan(Math.round(src.length * 1.1));
    const freq = estimateFreqZeroCrossing(shifted, sr);
    expect(freq).toBeGreaterThan(810);
    expect(freq).toBeLessThan(950);
  });

  it('changePitchSemitones -12 halves frequency (~220 Hz) and preserves duration', () => {
    const sr = 24000;
    const src = makeSine(440, sr, 0.8);
    const shifted = changePitchSemitones(src, sr, -12);
    expect(shifted.length).toBeGreaterThan(Math.round(src.length * 0.9));
    expect(shifted.length).toBeLessThan(Math.round(src.length * 1.1));
    const freq = estimateFreqZeroCrossing(shifted, sr);
    expect(freq).toBeGreaterThan(195);
    expect(freq).toBeLessThan(245);
  });
});
