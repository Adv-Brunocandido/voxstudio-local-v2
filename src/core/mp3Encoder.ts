import { Mp3Encoder } from '@breezystack/lamejs';
import type { Mp3Bitrate } from './types';

const MP3_BLOCK_SIZE = 1152;

function floatToInt16Mono(samples: Float32Array): Int16Array {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const raw = samples[i] ?? 0;
    const clamped = Math.max(-1, Math.min(1, raw));
    pcm[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }
  return pcm;
}

/**
 * Encodes mono Float32Array audio samples into an MP3 byte array (`Uint8Array`)
 * entirely client-side using `@breezystack/lamejs`.
 */
export function encodeMp3(
  samples: Float32Array,
  sampleRate: number,
  bitrateKbps: Mp3Bitrate = 128
): Uint8Array {
  const safeRate = Math.max(8000, Math.min(48000, Math.round(sampleRate)));
  const pcm = floatToInt16Mono(samples);
  const encoder = new Mp3Encoder(1, safeRate, bitrateKbps);
  const chunks: Uint8Array[] = [];

  for (let i = 0; i < pcm.length; i += MP3_BLOCK_SIZE) {
    const slice = pcm.subarray(i, Math.min(i + MP3_BLOCK_SIZE, pcm.length));
    const encoded = encoder.encodeBuffer(slice);
    if (encoded.length > 0) {
      chunks.push(new Uint8Array(encoded));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    chunks.push(new Uint8Array(flushed));
  }

  let totalBytes = 0;
  for (const chunk of chunks) {
    totalBytes += chunk.length;
  }

  const out = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Encodes mono Float32Array samples into an `audio/mpeg` Blob for download/playback. */
export function encodeMp3Blob(
  samples: Float32Array,
  sampleRate: number,
  bitrateKbps: Mp3Bitrate = 128
): Blob {
  const bytes = encodeMp3(samples, sampleRate, bitrateKbps);
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'audio/mpeg' });
}
