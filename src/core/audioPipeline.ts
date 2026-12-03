import {
  base64ToBlob,
  synthesizeAzure,
  synthesizeOpenAiCompat,
  synthesizePiper,
  synthesizeSapi,
} from './apiClient';
import { applyProsodyAsync, encodeMp3BlobAsync } from './dspWorkerClient';
import { synthesizeKokoroBrowser } from './kokoroBrowser';
import { preprocessSpeechText } from './legalNormalizer';
import type { LexiconEntry } from './lexicon';
import { parseScriptSegments } from './pauseParser';
import { synthesizePiperBrowser } from './piperBrowser';
import { formatSrt, formatVtt, groupWordBoundariesToCues } from './subtitleGenerator';
import { chunkSpeechText } from './textCleaner';
import type {
  ProviderId,
  SpliceInputSegment,
  StudioSettings,
  SubtitleCue,
  WordBoundary,
} from './types';
import { encodePcm16Wav, estimateWordBoundaries, spliceAudioSegments } from './wavEncoder';

export interface PipelineProgress {
  readonly completedSegments: number;
  readonly totalSegments: number;
  readonly label: string;
  readonly modelProgressPercent?: number;
}

export interface AssembledAudioResult {
  readonly rawSamples: Float32Array;
  readonly sampleRate: number;
  readonly wavBlob: Blob;
  readonly wavUrl: string;
  readonly mp3Blob: Blob;
  readonly mp3Url: string;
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

function scaleWordBoundaries(
  boundaries: readonly WordBoundary[],
  originalDurationMs: number,
  newDurationMs: number
): WordBoundary[] {
  if (boundaries.length === 0 || originalDurationMs <= 0 || newDurationMs <= 0) {
    return [...boundaries];
  }
  const factor = newDurationMs / originalDurationMs;
  if (Math.abs(factor - 1) < 0.01) {
    return [...boundaries];
  }
  return boundaries.map((wb) => ({
    text: wb.text,
    offsetMs: Math.round(wb.offsetMs * factor),
    durationMs: Math.max(40, Math.round(wb.durationMs * factor)),
  }));
}

/**
 * Synthesizes one speech chunk.
 * When `bakeProsody = false` (default for instant playback), synthesizes fast neutral PCM
 * so Web Audio applies live speed & pitch in real time without ever restarting audio.
 */
export async function synthesizeProcessedChunk(
  provider: ProviderId,
  text: string,
  voiceId: string,
  settings: StudioSettings,
  signal: AbortSignal,
  localBackendAvailable: boolean,
  onModelProgress?: (percent: number, label: string) => void,
  bakeProsody = false
): Promise<{
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly wordBoundaries: readonly WordBoundary[];
}> {
  const effRate = bakeProsody ? settings.ratePercent : 0;
  const effSemitones = bakeProsody ? settings.pitchSemitones : 0;
  const tempoFactor = Math.max(0.5, Math.min(2.0, Number((1 + effRate / 100).toFixed(2))));
  const semitones = Math.max(-12, Math.min(12, effSemitones));

  let rawSamples: Float32Array;
  let sampleRate: number;
  let rawBoundaries: readonly WordBoundary[] = [];
  let applyTempoDsp = false;
  let applyPitchDsp = bakeProsody;

  if (provider === 'piper') {
    const res = await synthesizePiper({ text, voice: voiceId, ratePercent: effRate }, signal);
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    rawSamples = decoded.samples;
    sampleRate = decoded.sampleRate;
  } else if (provider === 'piper-browser') {
    const blob = await synthesizePiperBrowser(text, voiceId || 'pt_BR-dii-high', onModelProgress);
    const decoded = await decodeBlobToMono(blob);
    rawSamples = decoded.samples;
    sampleRate = decoded.sampleRate;
    applyTempoDsp = bakeProsody;
  } else if (provider === 'kokoro-browser') {
    const blob = await synthesizeKokoroBrowser(text, voiceId || 'af_heart', tempoFactor, onModelProgress);
    const decoded = await decodeBlobToMono(blob);
    rawSamples = decoded.samples;
    sampleRate = decoded.sampleRate;
  } else if (provider === 'sapi') {
    const res = await synthesizeSapi({ text, voice: voiceId, ratePercent: 0 }, signal);
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    rawSamples = decoded.samples;
    sampleRate = decoded.sampleRate;
    rawBoundaries = res.wordBoundaries;
    applyTempoDsp = bakeProsody;
  } else if (provider === 'azure') {
    if (!settings.azure.key.trim()) {
      throw new Error('Configure sua chave Azure Speech (F0 grátis) em Chaves / API para usar Francisca e Antonio.');
    }
    const res = await synthesizeAzure(
      {
        key: settings.azure.key,
        region: settings.azure.region,
        text,
        voice: voiceId || 'pt-BR-FranciscaNeural',
        ratePercent: effRate,
        pitchSemitones: semitones,
      },
      signal,
      localBackendAvailable
    );
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    rawSamples = decoded.samples;
    sampleRate = decoded.sampleRate;
    applyPitchDsp = false;
  } else if (provider === 'openai-compat') {
    const res = await synthesizeOpenAiCompat(
      {
        baseUrl: settings.openaiCompat.baseUrl,
        apiKey: settings.openaiCompat.apiKey,
        model: settings.openaiCompat.model,
        voice: voiceId || settings.openaiCompat.voice,
        text,
        speed: tempoFactor,
      },
      signal,
      localBackendAvailable
    );
    const blob = base64ToBlob(res.audioBase64, res.mimeType);
    const decoded = await decodeBlobToMono(blob);
    rawSamples = decoded.samples;
    sampleRate = decoded.sampleRate;
  } else {
    throw new Error('O provedor Web Speech reproduz diretamente no navegador e não gera arquivo WAV/MP3.');
  }

  const rawDurationMs = Math.round((rawSamples.length / sampleRate) * 1000);
  const processedSamples =
    applyTempoDsp || applyPitchDsp
      ? await applyProsodyAsync(rawSamples, sampleRate, {
          tempo: applyTempoDsp ? tempoFactor : 1.0,
          semitones: applyPitchDsp ? semitones : 0,
        })
      : rawSamples;

  const processedDurationMs = Math.round((processedSamples.length / sampleRate) * 1000);
  const wordBoundaries =
    rawBoundaries.length > 0
      ? scaleWordBoundaries(rawBoundaries, rawDurationMs, processedDurationMs)
      : estimateWordBoundaries(text, processedDurationMs);

  return {
    samples: processedSamples,
    sampleRate,
    wordBoundaries,
  };
}

/** Synthesizes neutral preview WAV blob for real-time Web Audio playback. */
export async function synthesizePreviewBlob(
  provider: ProviderId,
  text: string,
  voiceId: string,
  settings: StudioSettings,
  signal: AbortSignal,
  localBackendAvailable: boolean,
  lexiconEntries: readonly LexiconEntry[],
  onModelProgress?: (percent: number, label: string) => void
): Promise<Blob> {
  const expanded = preprocessSpeechText(text, lexiconEntries, settings.legalNormalize);
  const chunk = await synthesizeProcessedChunk(
    provider,
    expanded,
    voiceId,
    settings,
    signal,
    localBackendAvailable,
    onModelProgress,
    false
  );
  return new Blob([encodePcm16Wav(chunk.samples, chunk.sampleRate)], { type: 'audio/wav' });
}

/** Exports modified MP3 or WAV applying active pitch/speed in background Worker. */
export async function exportWithProsody(
  rawSamples: Float32Array,
  sampleRate: number,
  ratePercent: number,
  pitchSemitones: number,
  format: 'mp3' | 'wav',
  mp3Bitrate: StudioSettings['mp3Bitrate']
): Promise<Blob> {
  const tempo = Math.max(0.5, Math.min(2.0, Number((1 + ratePercent / 100).toFixed(2))));
  const semitones = Math.max(-12, Math.min(12, pitchSemitones));
  const processed = await applyProsodyAsync(rawSamples, sampleRate, { tempo, semitones });
  if (format === 'mp3') {
    return encodeMp3BlobAsync(processed, sampleRate, mp3Bitrate);
  }
  return new Blob([encodePcm16Wav(processed, sampleRate)], { type: 'audio/wav' });
}

/**
 * Applies legal normalization + pronunciation lexicon (preserving pause tags),
 * synthesizes speech chunks fast, splices silence, and builds WAV + MP3 + SRT + VTT.
 */
export async function assembleFinalAudio(
  script: string,
  provider: ProviderId,
  voiceId: string,
  settings: StudioSettings,
  signal: AbortSignal,
  onProgress?: (progress: PipelineProgress) => void,
  localBackendAvailable = true,
  lexiconEntries: readonly LexiconEntry[] = [],
  bakeProsody = false
): Promise<AssembledAudioResult> {
  const normalizedScript = preprocessSpeechText(script, lexiconEntries, settings.legalNormalize);
  const rawSegments = parseScriptSegments(normalizedScript);
  const expandedTasks: Array<{ type: 'speech'; text: string } | { type: 'silence'; durationMs: number }> = [];

  for (const seg of rawSegments) {
    if (seg.type === 'silence') {
      expandedTasks.push(seg);
      continue;
    }
    const maxChunk = provider === 'kokoro-browser' || provider === 'piper-browser' ? 420 : 650;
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

    const synth = await synthesizeProcessedChunk(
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
      },
      bakeProsody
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

  onProgress?.({
    completedSegments: speechTotal,
    totalSegments: speechTotal,
    label: `Codificando MP3 (${settings.mp3Bitrate} kbps)...`,
  });

  const mp3Blob = await encodeMp3BlobAsync(spliced.samples, spliced.sampleRate, settings.mp3Bitrate);
  const mp3Url = URL.createObjectURL(mp3Blob);

  const cues = groupWordBoundariesToCues(spliced.wordBoundaries);
  const srt = formatSrt(cues);
  const vtt = formatVtt(cues);

  return {
    rawSamples: spliced.samples,
    sampleRate: spliced.sampleRate,
    wavBlob,
    wavUrl,
    mp3Blob,
    mp3Url,
    durationMs: spliced.durationMs,
    srt,
    vtt,
    cues,
  };
}
