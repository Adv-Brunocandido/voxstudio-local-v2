import { applyProsodyDsp } from '../core/dsp';
import { encodeMp3 } from '../core/mp3Encoder';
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
    };

export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly buffer: ArrayBuffer }
  | { readonly id: number; readonly ok: false; readonly error: string };

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    const samples = new Float32Array(msg.buffer);
    if (msg.type === 'prosody') {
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

    const mp3 = encodeMp3(samples, msg.sampleRate, msg.bitrateKbps);
    const copy = new Uint8Array(mp3.length);
    copy.set(mp3);
    const reply: WorkerResponse = { id: msg.id, ok: true, buffer: copy.buffer };
    self.postMessage(reply, { transfer: [copy.buffer] });
  } catch (err) {
    const reply: WorkerResponse = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(reply);
  }
});
