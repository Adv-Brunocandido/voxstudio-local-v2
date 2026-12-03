import { describe, expect, it } from 'vitest';
import { StreamingMp3Encoder } from '../src/core/mp3Encoder';

function generateSineChunk(sampleRate: number, durationSec: number, freqHz: number, phaseStart = 0): Float32Array {
  const len = Math.round(sampleRate * durationSec);
  const out = new Float32Array(len);
  const twoPiF = 2 * Math.PI * freqHz;
  for (let i = 0; i < len; i += 1) {
    out[i] = 0.25 * Math.sin(phaseStart + (twoPiF * i) / sampleRate);
  }
  return out;
}

describe('StreamingMp3Encoder (large audio stress)', () => {
  it('streams 180 seconds of multi-chunk speech + silences into valid MPEG MP3 without error', () => {
    const sampleRate = 22050;
    const encoder = new StreamingMp3Encoder(sampleRate, 128);

    // Push 60 irregular speech segments (~3s each + non-1152 aligned tails)
    for (let seg = 0; seg < 60; seg += 1) {
      const freq = 220 + (seg % 6) * 40;
      const chunk = generateSineChunk(sampleRate, 3.013, freq);
      encoder.pushSamples(chunk);
      if (seg % 12 === 0) {
        encoder.pushSilenceMs(200);
      }
    }

    const bytes = encoder.finishBytes();
    // ~181s @ 128 kbps = ~2.8 MB; verify well over 1 MB and valid MPEG-1/2 sync word
    expect(bytes.length).toBeGreaterThan(1_000_000);
    expect(bytes[0]).toBe(0xff);
    expect((bytes[1] ?? 0) & 0xe0).toBe(0xe0);
  });

  it('produces an audio/mpeg Blob cleanly via finishBlob()', () => {
    const sampleRate = 22050;
    const encoder = new StreamingMp3Encoder(sampleRate, 96);
    encoder.pushSamples(generateSineChunk(sampleRate, 2.5, 330));
    encoder.pushSilenceMs(500);
    encoder.pushSamples(generateSineChunk(sampleRate, 1.75, 440));

    const blob = encoder.finishBlob();
    expect(blob.type).toBe('audio/mpeg');
    expect(blob.size).toBeGreaterThan(20_000);
  });
});
