import { applyProsodyDsp, type ProsodyDspOptions } from './dsp';
import { encodeMp3Blob, StreamingMp3Encoder } from './mp3Encoder';
import type { Mp3Bitrate } from './types';
import type { WorkerRequest, WorkerResponse } from '../workers/audioDsp.worker';

let sharedWorker: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
let nextStreamId = 1;

interface PendingJob {
  readonly resolve: (buf: ArrayBuffer) => void;
  readonly reject: (err: Error) => void;
}

const pending = new Map<number, PendingJob>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') {
    return null;
  }
  if (!sharedWorker) {
    try {
      sharedWorker = new Worker(new URL('../workers/audioDsp.worker.ts', import.meta.url), {
        type: 'module',
      });
      sharedWorker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
        const res = event.data;
        const job = pending.get(res.id);
        if (!job) return;
        pending.delete(res.id);
        if (res.ok) {
          job.resolve(res.buffer);
        } else {
          job.reject(new Error(res.error));
        }
      });
      sharedWorker.addEventListener('error', () => {
        workerFailed = true;
        for (const [, job] of pending) {
          job.reject(new Error('Falha no Web Worker de áudio.'));
        }
        pending.clear();
        sharedWorker?.terminate();
        sharedWorker = null;
      });
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return sharedWorker;
}

function runWorkerRequest(req: WorkerRequest, transfer: Transferable[]): Promise<ArrayBuffer> {
  const worker = getWorker();
  if (!worker) {
    return Promise.reject(new Error('Web Worker indisponível'));
  }
  return new Promise((resolve, reject) => {
    pending.set(req.id, { resolve, reject });
    worker.postMessage(req, transfer);
  });
}

/**
 * Applies WSOLA time-stretching and pitch shifting off the main thread
 * using a dedicated Web Worker (with transparent sync fallback in Vitest/Node).
 */
export async function applyProsodyAsync(
  samples: Float32Array,
  sampleRate: number,
  options: ProsodyDspOptions
): Promise<Float32Array> {
  const needsTempo = Math.abs(options.tempo - 1) >= 0.01;
  const needsPitch = Math.abs(options.semitones) >= 0.05;
  if (!needsTempo && !needsPitch) {
    return samples;
  }

  const worker = getWorker();
  if (!worker) {
    return applyProsodyDsp(samples, sampleRate, options);
  }

  const copy = new Float32Array(samples.length);
  copy.set(samples);
  const id = nextRequestId++;
  try {
    const outBuf = await runWorkerRequest(
      {
        id,
        type: 'prosody',
        buffer: copy.buffer,
        sampleRate,
        tempo: options.tempo,
        semitones: options.semitones,
      },
      [copy.buffer]
    );
    return new Float32Array(outBuf);
  } catch {
    return applyProsodyDsp(samples, sampleRate, options);
  }
}

/**
 * Encodes mono Float32Array PCM samples to MP3 in a background Web Worker
 * so large audio files never freeze UI interactions or scrolling.
 */
export async function encodeMp3BlobAsync(
  samples: Float32Array,
  sampleRate: number,
  bitrateKbps: Mp3Bitrate = 128
): Promise<Blob> {
  const worker = getWorker();
  if (!worker) {
    return encodeMp3Blob(samples, sampleRate, bitrateKbps);
  }

  const copy = new Float32Array(samples.length);
  copy.set(samples);
  const id = nextRequestId++;
  try {
    const outBuf = await runWorkerRequest(
      {
        id,
        type: 'encodeMp3',
        buffer: copy.buffer,
        sampleRate,
        bitrateKbps,
      },
      [copy.buffer]
    );
    return new Blob([outBuf], { type: 'audio/mpeg' });
  } catch {
    return encodeMp3Blob(samples, sampleRate, bitrateKbps);
  }
}

export interface WorkerMp3Stream {
  readonly pushSamples: (samples: Float32Array) => Promise<void>;
  readonly pushSilenceMs: (durationMs: number) => Promise<void>;
  readonly finish: () => Promise<Blob>;
  readonly cancel: () => Promise<void>;
}

/**
 * Opens an incremental streaming MP3 encoding session in the Web Worker
 * (with automatic synchronous fallback if Worker is unavailable).
 */
export async function createWorkerMp3Stream(
  sampleRate: number,
  bitrateKbps: Mp3Bitrate = 128
): Promise<WorkerMp3Stream> {
  const worker = getWorker();
  if (!worker) {
    const fallback = new StreamingMp3Encoder(sampleRate, bitrateKbps);
    return {
      pushSamples: async (samples) => {
        fallback.pushSamples(samples);
      },
      pushSilenceMs: async (durationMs) => {
        fallback.pushSilenceMs(durationMs);
      },
      finish: async () => fallback.finishBlob(),
      cancel: async () => {},
    };
  }

  const streamId = nextStreamId++;
  let fallbackEncoder: StreamingMp3Encoder | null = null;

  try {
    await runWorkerRequest(
      { id: nextRequestId++, type: 'mp3StreamStart', streamId, sampleRate, bitrateKbps },
      []
    );
  } catch {
    fallbackEncoder = new StreamingMp3Encoder(sampleRate, bitrateKbps);
  }

  if (fallbackEncoder) {
    const enc = fallbackEncoder;
    return {
      pushSamples: async (samples) => {
        enc.pushSamples(samples);
      },
      pushSilenceMs: async (durationMs) => {
        enc.pushSilenceMs(durationMs);
      },
      finish: async () => enc.finishBlob(),
      cancel: async () => {},
    };
  }

  return {
    pushSamples: async (samples) => {
      if (samples.length === 0) return;
      const copy = new Float32Array(samples.length);
      copy.set(samples);
      await runWorkerRequest(
        { id: nextRequestId++, type: 'mp3StreamPush', streamId, buffer: copy.buffer },
        [copy.buffer]
      );
    },
    pushSilenceMs: async (durationMs) => {
      if (durationMs <= 0) return;
      await runWorkerRequest(
        { id: nextRequestId++, type: 'mp3StreamSilence', streamId, durationMs },
        []
      );
    },
    finish: async () => {
      const outBuf = await runWorkerRequest(
        { id: nextRequestId++, type: 'mp3StreamFinish', streamId },
        []
      );
      return new Blob([outBuf], { type: 'audio/mpeg' });
    },
    cancel: async () => {
      await runWorkerRequest(
        { id: nextRequestId++, type: 'mp3StreamCancel', streamId },
        []
      ).catch(() => {});
    },
  };
}
