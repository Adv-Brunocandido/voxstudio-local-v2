import { applyProsodyDsp } from '../core/dsp';
import { encodeMp3, StreamingMp3Encoder } from '../core/mp3Encoder';
import type { Mp3Bitrate } from '../core/types';

export type WorkerRequest =
  | {
      readonly id: number;
      readonly type: 'prosody';
      readonly buffer: ArrayBuffer;
      readonly sampleRate: number;
      readonly tempo: number;
      readonly semitones: number;
    }
  | {
      readonly id: number;
      readonly type: 'encodeMp3';
      readonly buffer: ArrayBuffer;
      readonly sampleRate: number;
      readonly bitrateKbps: Mp3Bitrate;
    }
  | {
      readonly id: number;
      readonly type: 'mp3StreamStart';
      readonly streamId: number;
      readonly sampleRate: number;
      readonly bitrateKbps: Mp3Bitrate;
    }
  | {
      readonly id: number;
      readonly type: 'mp3StreamPush';
      readonly streamId: number;
      readonly buffer: ArrayBuffer;
    }
  | {
      readonly id: number;
      readonly type: 'mp3StreamSilence';
      readonly streamId: number;
      readonly durationMs: number;
    }
  | {
      readonly id: number;
      readonly type: 'mp3StreamFinish';
      readonly streamId: number;
    }
  | {
      readonly id: number;
      readonly type: 'mp3StreamCancel';
      readonly streamId: number;
    };

export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly buffer: ArrayBuffer }
  | { readonly id: number; readonly ok: false; readonly error: string };

const activeStreams = new Map<number, StreamingMp3Encoder>();

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'prosody') {
      const samples = new Float32Array(msg.buffer);
      const processed = applyProsodyDsp(samples, msg.sampleRate, {
        tempo: msg.tempo,
        semitones: msg.semitones,
      });
      const copy = new Float32Array(processed.length);
      copy.set(processed);
      const reply: WorkerResponse = { id: msg.id, ok: true, buffer: copy.buffer };
      self.postMessage(reply, { transfer: [copy.buffer] });
      return;
    }

    if (msg.type === 'encodeMp3') {
      const samples = new Float32Array(msg.buffer);
      const mp3 = encodeMp3(samples, msg.sampleRate, msg.bitrateKbps);
      const copy = new Uint8Array(mp3.length);
      copy.set(mp3);
      const reply: WorkerResponse = { id: msg.id, ok: true, buffer: copy.buffer };
      self.postMessage(reply, { transfer: [copy.buffer] });
      return;
    }

    if (msg.type === 'mp3StreamStart') {
      activeStreams.set(msg.streamId, new StreamingMp3Encoder(msg.sampleRate, msg.bitrateKbps));
      const empty = new ArrayBuffer(0);
      self.postMessage({ id: msg.id, ok: true, buffer: empty } satisfies WorkerResponse, { transfer: [empty] });
      return;
    }

    if (msg.type === 'mp3StreamPush') {
      const stream = activeStreams.get(msg.streamId);
      if (!stream) {
        throw new Error(`Stream MP3 #${msg.streamId} não encontrado.`);
      }
      stream.pushSamples(new Float32Array(msg.buffer));
      const empty = new ArrayBuffer(0);
      self.postMessage({ id: msg.id, ok: true, buffer: empty } satisfies WorkerResponse, { transfer: [empty] });
      return;
    }

    if (msg.type === 'mp3StreamSilence') {
      const stream = activeStreams.get(msg.streamId);
      if (!stream) {
        throw new Error(`Stream MP3 #${msg.streamId} não encontrado.`);
      }
      stream.pushSilenceMs(msg.durationMs);
      const empty = new ArrayBuffer(0);
      self.postMessage({ id: msg.id, ok: true, buffer: empty } satisfies WorkerResponse, { transfer: [empty] });
      return;
    }

    if (msg.type === 'mp3StreamFinish') {
      const stream = activeStreams.get(msg.streamId);
      activeStreams.delete(msg.streamId);
      if (!stream) {
        throw new Error(`Stream MP3 #${msg.streamId} não encontrado.`);
      }
      const bytes = stream.finishBytes();
      const copy = new Uint8Array(bytes.length);
      copy.set(bytes);
      const reply: WorkerResponse = { id: msg.id, ok: true, buffer: copy.buffer };
      self.postMessage(reply, { transfer: [copy.buffer] });
      return;
    }

    if (msg.type === 'mp3StreamCancel') {
      activeStreams.delete(msg.streamId);
      const empty = new ArrayBuffer(0);
      self.postMessage({ id: msg.id, ok: true, buffer: empty } satisfies WorkerResponse, { transfer: [empty] });
      return;
    }
  } catch (err) {
    const reply: WorkerResponse = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(reply);
  }
});
