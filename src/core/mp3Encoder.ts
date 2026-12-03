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

/**
 * Stateful incremental MP3 encoder that processes speech chunks as they arrive
 * and holds bounded memory even for 60+ minute audiobooks.
 */
export class StreamingMp3Encoder {
  private readonly encoder: Mp3Encoder;
  private readonly sampleRate: number;
  private readonly chunks: Uint8Array[] = [];
  private totalBytes = 0;
  private residual: Int16Array = new Int16Array(0);
  private finished = false;

  constructor(sampleRate: number, bitrateKbps: Mp3Bitrate = 128) {
    this.sampleRate = Math.max(8000, Math.min(48000, Math.round(sampleRate)));
    this.encoder = new Mp3Encoder(1, this.sampleRate, bitrateKbps);
  }

  private pushPcmInt16(pcm: Int16Array): void {
    if (this.finished || pcm.length === 0) return;

    let combined: Int16Array;
    if (this.residual.length > 0) {
      combined = new Int16Array(this.residual.length + pcm.length);
      combined.set(this.residual, 0);
      combined.set(pcm, this.residual.length);
    } else {
      combined = pcm;
    }

    let offset = 0;
    while (offset + MP3_BLOCK_SIZE <= combined.length) {
      const slice = combined.subarray(offset, offset + MP3_BLOCK_SIZE);
      const encoded = this.encoder.encodeBuffer(slice);
      if (encoded.length > 0) {
        const copy = new Uint8Array(encoded.length);
        copy.set(encoded);
        this.chunks.push(copy);
        this.totalBytes += copy.length;
      }
      offset += MP3_BLOCK_SIZE;
    }

    const rem = combined.length - offset;
    this.residual = rem > 0 ? new Int16Array(combined.subarray(offset)) : new Int16Array(0);
  }

  pushSamples(samples: Float32Array): void {
    if (this.finished || samples.length === 0) return;
    this.pushPcmInt16(floatToInt16Mono(samples));
  }

  pushSilenceMs(durationMs: number): void {
    if (this.finished || durationMs <= 0) return;
    let remaining = Math.ceil((this.sampleRate * durationMs) / 1000);
    const maxBlock = this.sampleRate; // 1 second at a time keeps RAM tiny
    while (remaining > 0) {
      const len = Math.min(remaining, maxBlock);
      this.pushPcmInt16(new Int16Array(len));
      remaining -= len;
    }
  }

  private finalizeChunks(): Uint8Array[] {
    if (this.finished) return this.chunks;
    this.finished = true;

    if (this.residual.length > 0) {
      const tail = this.encoder.encodeBuffer(this.residual);
      if (tail.length > 0) {
        const copy = new Uint8Array(tail.length);
        copy.set(tail);
        this.chunks.push(copy);
        this.totalBytes += copy.length;
      }
      this.residual = new Int16Array(0);
    }

    const flushed = this.encoder.flush();
    if (flushed.length > 0) {
      const copy = new Uint8Array(flushed.length);
      copy.set(flushed);
      this.chunks.push(copy);
      this.totalBytes += copy.length;
    }

    return this.chunks;
  }

  finishBytes(): Uint8Array {
    const parts = this.finalizeChunks();
    const out = new Uint8Array(this.totalBytes);
    let offset = 0;
    for (const chunk of parts) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    this.chunks.length = 0;
    this.totalBytes = 0;
    return out;
  }

  finishBlob(): Blob {
    const parts = this.finalizeChunks();
    const blobParts: ArrayBuffer[] = parts.map((chunk) => {
      const copy = new Uint8Array(chunk.length);
      copy.set(chunk);
      return copy.buffer;
    });
    this.chunks.length = 0;
    this.totalBytes = 0;
    return new Blob(blobParts, { type: 'audio/mpeg' });
  }
}
