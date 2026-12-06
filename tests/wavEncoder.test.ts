import { describe, expect, it } from 'vitest';
import {
  createSilenceBuffer,
  decodePcm16Wav,
  encodePcm16Wav,
  estimateWordBoundaries,
  spliceAudioSegments,
} from '../src/core/wavEncoder';

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

describe('wavEncoder', () => {
  it('writes a valid 44-byte RIFF/WAVE PCM16 mono header and clamps samples', () => {
    const samples = new Float32Array([-1.5, -0.5, 0, 0.5, 1.5]);
    const wav = encodePcm16Wav(samples, 24000);
    const view = new DataView(wav);

    expect(wav.byteLength).toBe(44 + samples.length * 2);
    expect(readAscii(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + samples.length * 2);
    expect(readAscii(view, 8, 4)).toBe('WAVE');
    expect(readAscii(view, 12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(readAscii(view, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(samples.length * 2);
    expect(view.getInt16(44, true)).toBe(-32768);
    expect(view.getInt16(52, true)).toBe(32767);
  });

  it('splices speech and silence segments while shifting WordBoundary offsets', () => {
    const speechA = new Float32Array(12000).fill(0.25); // 500ms at 24kHz
    const speechB = new Float32Array(24000).fill(-0.25); // 1000ms at 24kHz

    const result = spliceAudioSegments(
      [
        {
          type: 'speech',
          samples: speechA,
          sampleRate: 24000,
          wordBoundaries: [{ text: 'Olá', offsetMs: 10, durationMs: 200 }],
        },
        { type: 'silence', durationMs: 500 },
        {
          type: 'speech',
          samples: speechB,
          sampleRate: 24000,
          wordBoundaries: [{ text: 'Mundo', offsetMs: 50, durationMs: 300 }],
        },
      ],
      24000
    );

    expect(result.durationMs).toBe(2000);
    expect(result.wordBoundaries).toEqual([
      { text: 'Olá', offsetMs: 10, durationMs: 200 },
      { text: 'Mundo', offsetMs: 1050, durationMs: 300 },
    ]);
  });

  it('creates exact silence buffers and proportional fallback word boundaries', () => {
    const silence = createSilenceBuffer(250, 16000);
    expect(silence.length).toBe(4000);
    expect(silence.every((s) => s === 0)).toBe(true);

    const boundaries = estimateWordBoundaries('Teste simples agora', 1200);
    expect(boundaries).toHaveLength(3);
    expect(boundaries[0]?.offsetMs).toBe(0);
    const last = boundaries[2];
    expect(last ? last.offsetMs + last.durationMs : 0).toBe(1200);
  });

  it('decodes PCM16 mono WAV directly in pure JS preserving native sample rate', () => {
    const input = new Float32Array([-0.75, -0.25, 0, 0.25, 0.75]);
    const wav = encodePcm16Wav(input, 22050);
    const decoded = decodePcm16Wav(wav);

    expect(decoded).not.toBeNull();
    expect(decoded?.sampleRate).toBe(22050);
    expect(decoded?.samples.length).toBe(input.length);
    for (let i = 0; i < input.length; i += 1) {
      expect(decoded?.samples[i] ?? 0).toBeCloseTo(input[i] ?? 0, 3);
    }

    // Non-WAV input returns null so callers can fall back to AudioContext
    expect(decodePcm16Wav(new ArrayBuffer(16))).toBeNull();
  });
});
