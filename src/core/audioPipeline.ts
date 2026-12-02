import {
  base64ToBlob,
  synthesizeAzure,
  synthesizeOpenAiCompat,
  synthesizePiper,
  synthesizeSapi,
} from './apiClient';
import { synthesizeKokoroBrowser } from './kokoroBrowser';
import { parseScriptSegments } from './pauseParser';
import { formatSrt, formatVtt, groupWordBoundariesToCues } from './subtitleGenerator';
import { chunkSpeechText } from './textCleaner';
import type {
  ProviderId,
  SpliceInputSegment,
  StudioSettings,
  SubtitleCue,
  WordBoundary,
} from './types';
import { estimateWordBoundaries, spliceAudioSegments } from './wavEncoder';

export interface PipelineProgress {
  readonly completedSegments: number;
  readonly totalSegments: number;
  readonly label: string;
  readonly modelProgressPercent?: number;
}

export interface AssembledAudioResult {
  readonly wavBlob: Blob;
  readonly wavUrl: string;
  readonly durationMs: number;
  readonly srt: string;
  readonly vtt: string;
  readonly cues: readonly SubtitleCue[];
}

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new window.AudioContext();
  }
  return sharedAudioCtx;
}

/** Decodes any browser-supported audio Blob (WAV/MP3) to mono Float32Array samples. */
export async function decodeBlobToMono(blob: Blob): Promise<{ samples: Float32Array; sampleRate: number }> {
  const ctx = getSharedAudioContext();
  const arrayBuffer = await blob.arrayBuffer();
  const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
  const channelCount = audioBuffer.numberOfChannels;
  const length = audioBuffer.length;

  if (channelCount <= 1) {
    return {
      samples: new Float32Array(audioBuffer.getChannelData(0)),
      sampleRate: audioBuffer.sampleRate,
    };
  }

  const mixed = new Float32Array(length);
  for (let ch = 0; ch < channelCount; ch += 1) {
    const channelData = audioBuffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      mixed[i] = (mixed[i] ?? 0) + (channelData[i] ?? 0) / channelCount;
    }
  }
  return { samples: mixed, sampleRate: audioBuffer.sampleRate };
}

async function synthesizeSpeechChunk(
  provider: ProviderId,
  text: string,
  voiceId: string,
  settings: StudioSettings,
  signal: AbortSignal,
  localBackendAvailable: boolean,
  onModelProgress?: (percent: number, label: string) => void
): Promise<{
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly wordBoundaries: readonly WordBoundary[];
}> {
  if (provider === 'piper') {
    const res = await synthesizePiper({ text, voice: voiceId, ratePercent: settings.ratePercent }, signal);
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    const segmentDurationMs = Math.round((decoded.samples.length / decoded.sampleRate) * 1000);
    return {
      ...decoded,
      wordBoundaries: estimateWordBoundaries(text, segmentDurationMs),
    };
  }

  if (provider === 'kokoro-browser') {
    const speed = Number((1 + settings.ratePercent / 100).toFixed(2));
    const blob = await synthesizeKokoroBrowser(text, voiceId || 'pf_dora', speed, onModelProgress);
    const decoded = await decodeBlobToMono(blob);
    const segmentDurationMs = Math.round((decoded.samples.length / decoded.sampleRate) * 1000);
    return {
      ...decoded,
      wordBoundaries: estimateWordBoundaries(text, segmentDurationMs),
    };
  }

  if (provider === 'sapi') {
    const res = await synthesizeSapi({ text, voice: voiceId, ratePercent: settings.ratePercent }, signal);
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    const segmentDurationMs = Math.round((decoded.samples.length / decoded.sampleRate) * 1000);
    const wordBoundaries =
      res.wordBoundaries.length > 0 ? res.wordBoundaries : estimateWordBoundaries(text, segmentDurationMs);
    return { ...decoded, wordBoundaries };
  }

  if (provider === 'azure') {
    if (!settings.azure.key.trim()) {
      throw new Error('Configure sua chave Azure Speech nas configurações do provedor (BYOK).');
    }
    const res = await synthesizeAzure(
      {
        key: settings.azure.key,
        region: settings.azure.region,
        text,
        voice: voiceId || 'pt-BR-FranciscaNeural',
        ratePercent: settings.ratePercent,
        pitchPercent: settings.pitchPercent,
      },
      signal,
      localBackendAvailable
    );
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    const segmentDurationMs = Math.round((decoded.samples.length / decoded.sampleRate) * 1000);
    return {
      ...decoded,
      wordBoundaries: estimateWordBoundaries(text, segmentDurationMs),
    };
  }

  if (provider === 'openai-compat') {
    const speed = Number((1 + settings.ratePercent / 100).toFixed(2));
    const res = await synthesizeOpenAiCompat(
      {
        baseUrl: settings.openaiCompat.baseUrl,
        apiKey: settings.openaiCompat.apiKey,
        model: settings.openaiCompat.model,
        voice: voiceId || settings.openaiCompat.voice,
        text,
        speed: Math.max(0.5, Math.min(2.0, speed)),
      },
      signal,
      localBackendAvailable
    );
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    const segmentDurationMs = Math.round((decoded.samples.length / decoded.sampleRate) * 1000);
    return {
      ...decoded,
      wordBoundaries: estimateWordBoundaries(text, segmentDurationMs),
    };
  }

  throw new Error('O provedor Web Speech reproduz diretamente no navegador e não gera arquivo WAV.');
}

/**
 * Synthesizes all speech blocks (with automatic abbreviation-safe chunking),
 * inserts exact silence buffers for `[pausa:...]` tags, and outputs WAV + SRT + VTT.
 */
export async function assembleFinalAudio(
  script: string,
  provider: ProviderId,
  voiceId: string,
  settings: StudioSettings,
  signal: AbortSignal,
  onProgress?: (progress: PipelineProgress) => void,
  localBackendAvailable = true
): Promise<AssembledAudioResult> {
  const rawSegments = parseScriptSegments(script);
  const expandedTasks: Array<{ type: 'speech'; text: string } | { type: 'silence'; durationMs: number }> = [];

  for (const seg of rawSegments) {
    if (seg.type === 'silence') {
      expandedTasks.push(seg);
      continue;
    }
    const maxChunk = provider === 'kokoro-browser' ? 420 : 650;
    const chunks = chunkSpeechText(seg.text, maxChunk);
    for (let idx = 0; idx < chunks.length; idx += 1) {
      const chunk = chunks[idx];
      if (!chunk) continue;
      expandedTasks.push({ type: 'speech', text: chunk });
      if (chunks.length > 1 && idx < chunks.length - 1) {
        expandedTasks.push({ type: 'silence', durationMs: 160 });
      }
    }
  }

  const speechTotal = expandedTasks.filter((s) => s.type === 'speech').length;
  if (speechTotal === 0) {
    throw new Error('Digite algum texto falado além das marcações de pausa.');
  }

  const spliceInputs: SpliceInputSegment[] = [];
  let completedSpeech = 0;
  let targetSampleRate = 24000;
  let sampleRateLocked = false;

  for (const task of expandedTasks) {
    if (signal.aborted) {
      throw new DOMException('Síntese cancelada pelo usuário.', 'AbortError');
    }

    if (task.type === 'silence') {
      spliceInputs.push({ type: 'silence', durationMs: task.durationMs });
      continue;
    }

    onProgress?.({
      completedSegments: completedSpeech,
      totalSegments: speechTotal,
      label: `Sintetizando segmento ${completedSpeech + 1} de ${speechTotal}...`,
    });

    const synth = await synthesizeSpeechChunk(
      provider,
      task.text,
      voiceId,
      settings,
      signal,
      localBackendAvailable,
      (pct, modelLabel) => {
        onProgress?.({
          completedSegments: completedSpeech,
          totalSegments: speechTotal,
          label: modelLabel,
          modelProgressPercent: pct,
        });
      }
    );

    if (!sampleRateLocked) {
      targetSampleRate = synth.sampleRate;
      sampleRateLocked = true;
    }

    spliceInputs.push({
      type: 'speech',
      samples: synth.samples,
      sampleRate: synth.sampleRate,
      wordBoundaries: synth.wordBoundaries,
    });

    completedSpeech += 1;
    onProgress?.({
      completedSegments: completedSpeech,
      totalSegments: speechTotal,
      label: `Segmento ${completedSpeech} de ${speechTotal} concluído.`,
    });
  }

  const spliced = spliceAudioSegments(spliceInputs, targetSampleRate);
  const wavBlob = new Blob([spliced.wavBuffer], { type: 'audio/wav' });
  const wavUrl = URL.createObjectURL(wavBlob);
  const cues = groupWordBoundariesToCues(spliced.wordBoundaries);
  const srt = formatSrt(cues);
  const vtt = formatVtt(cues);

  return {
    wavBlob,
    wavUrl,
    durationMs: spliced.durationMs,
    srt,
    vtt,
    cues,
  };
}
