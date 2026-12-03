import { describe, expect, it } from 'vitest';
import { encodeMp3 } from '../src/core/mp3Encoder';

describe('mp3Encoder', () => {
  it('encodes mono Float32 PCM into valid MP3 frames with MPEG sync header', () => {
    const sampleRate = 24000;
    const len = sampleRate; // 1 second
    const samples = new Float32Array(len);
    for (let i = 0; i < len; i += 1) {
      samples[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
    }

    const mp3Bytes = encodeMp3(samples, sampleRate, 128);
    expect(mp3Bytes.length).toBeGreaterThan(4000);
    expect(mp3Bytes[0]).toBe(0xff);
    expect(((mp3Bytes[1] ?? 0) & 0xe0) === 0xe0).toBe(true);
  });
});
