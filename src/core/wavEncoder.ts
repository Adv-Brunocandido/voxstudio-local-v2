import type { SpliceInputSegment, WordBoundary } from './types';

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/** Creates a silent mono Float32Array buffer for a given duration in milliseconds. */
export function createSilenceBuffer(durationMs: number, sampleRate: number): Float32Array {
  const safeDuration = Math.max(0, durationMs);
  const length = Math.ceil((sampleRate * safeDuration) / 1000);
  return new Float32Array(length);
}

/**
 * Resamples a mono Float32Array using linear interpolation when an upstream
 * segment sample rate differs from the target output sample rate.
 */
export function resampleMonoLinear(
  samples: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (fromRate === toRate || samples.length === 0) {
    return samples;
  }
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/** Encodes a mono Float32Array into a standard 44-byte RIFF/WAVE 16-bit PCM ArrayBuffer. */
export function encodePcm16Wav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // ByteRate = SampleRate * Channels * BytesPerSample
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let writeOffset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const raw = samples[i] ?? 0;
    const clamped = Math.max(-1, Math.min(1, raw));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(writeOffset, int16, true);
    writeOffset += 2;
  }

  return buffer;
}

/**
 * Generates deterministic character-weighted word boundaries when a TTS
 * provider (such as Azure REST or OpenAI-compatible) omits word metadata.
 */
export function estimateWordBoundaries(text: string, durationMs: number): WordBoundary[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || durationMs <= 0) {
    return [];
  }

  const weights = tokens.map((token) => Math.max(1, token.replace(/[^\p{L}\p{N}]/gu, '').length) + 1);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) {
    return [];
  }

  const boundaries: WordBoundary[] = [];
  let cursorMs = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i] ?? '';
    const weight = weights[i] ?? 1;
    const isLast = i === tokens.length - 1;
    const startMs = Math.round(cursorMs);
    const sliceMs = isLast
      ? Math.max(40, Math.round(durationMs) - startMs)
      : Math.max(40, Math.round((weight / totalWeight) * durationMs));

    boundaries.push({
      text: token,
      offsetMs: startMs,
      durationMs: sliceMs,
    });
    cursorMs += (weight / totalWeight) * durationMs;
  }

  return boundaries;
}

/**
 * Concatenates decoded speech buffers and silence intervals into one mono WAV
 * ArrayBuffer while shifting all WordBoundary timestamps accurately.
 */
export function spliceAudioSegments(
  segments: readonly SpliceInputSegment[],
  targetSampleRate = 24000
): {
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly wavBuffer: ArrayBuffer;
  readonly durationMs: number;
  readonly wordBoundaries: readonly WordBoundary[];
} {
  const chunks: Float32Array[] = [];
  const mergedBoundaries: WordBoundary[] = [];
  let elapsedMs = 0;
  let totalSamples = 0;

  for (const segment of segments) {
    if (segment.type === 'silence') {
      const silence = createSilenceBuffer(segment.durationMs, targetSampleRate);
      chunks.push(silence);
      totalSamples += silence.length;
      elapsedMs += (silence.length / targetSampleRate) * 1000;
      continue;
    }

    const resampled = resampleMonoLinear(segment.samples, segment.sampleRate, targetSampleRate);
    chunks.push(resampled);
    totalSamples += resampled.length;

    const segmentStartMs = Math.round(elapsedMs);
    const segmentDurationMs = (resampled.length / targetSampleRate) * 1000;

    for (const wb of segment.wordBoundaries) {
      mergedBoundaries.push({
        text: wb.text,
        offsetMs: segmentStartMs + Math.max(0, Math.round(wb.offsetMs)),
        durationMs: Math.max(40, Math.round(wb.durationMs)),
      });
    }

    elapsedMs += segmentDurationMs;
  }

  const combined = new Float32Array(totalSamples);
  let writePos = 0;
  for (const chunk of chunks) {
    combined.set(chunk, writePos);
    writePos += chunk.length;
  }

  return {
    samples: combined,
    sampleRate: targetSampleRate,
    wavBuffer: encodePcm16Wav(combined, targetSampleRate),
    durationMs: Math.round((totalSamples / targetSampleRate) * 1000),
    wordBoundaries: mergedBoundaries,
  };
}
