import {
  base64ToBlob,
  synthesizeAzure,
  synthesizeOpenAiCompat,
  synthesizePiper,
  synthesizeSapi,
} from './apiClient';
import { applyProsodyAsync, createWorkerMp3Stream, encodeMp3BlobAsync, type WorkerMp3Stream } from './dspWorkerClient';
import { stripPageMarkers } from './fileImporter';
import { synthesizeKokoroBrowser } from './kokoroBrowser';
import { preprocessSpeechText } from './legalNormalizer';
import type { LexiconEntry } from './lexicon';
import { parseScriptSegments } from './pauseParser';
import { synthesizePiperBrowserPcm } from './piperBrowser';
import { formatSrt, formatVtt, groupWordBoundariesToCues } from './subtitleGenerator';
import { chunkSpeechText } from './textCleaner';
import type {
  ProviderId,
  StudioSettings,
  SubtitleCue,
  WordBoundary,
} from './types';
import {
  createSilenceBuffer,
  decodePcm16Wav,
  encodePcm16Wav,
  estimateWordBoundaries,
  resampleMonoLinear,
} from './wavEncoder';

export interface PipelineProgress {
  readonly completedSegments: number;
  readonly totalSegments: number;
  readonly label: string;
  readonly modelProgressPercent?: number;
}

export interface AssembledAudioResult {
  readonly rawSamples: Float32Array | null;
  readonly sampleRate: number;
  readonly wavBlob: Blob | null;
  readonly wavUrl: string | null;
  readonly mp3Blob: Blob;
  readonly mp3Url: string;
  readonly durationMs: number;
  readonly srt: string;
  readonly vtt: string;
  readonly cues: readonly SubtitleCue[];
  readonly prosodyBaked?: boolean;
}

const MAX_PCM_RETENTION_SAMPLES = 22050 * 180; // ~3 minutes uncompressed PCM cap to prevent OOM on giant books

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new window.AudioContext();
  }
  return sharedAudioCtx;
}

/**
 * Decodes any browser-supported audio Blob (WAV/MP3) to mono Float32Array samples.
 * Fast-paths PCM16 WAV in pure JS (zero AudioContext, preserves exact native
 * sample rate on iOS Safari instead of forcing 48 kHz resampling).
 */
export async function decodeBlobToMono(blob: Blob): Promise<{ samples: Float32Array; sampleRate: number }> {
  const arrayBuffer = await blob.arrayBuffer();
  const fastWav = decodePcm16Wav(arrayBuffer);
  if (fastWav) {
    return fastWav;
  }

  const ctx = getSharedAudioContext();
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
    const direct = await synthesizePiperBrowserPcm(text, voiceId || 'pt_BR-dii-high', onModelProgress);
    rawSamples = direct.samples;
    sampleRate = direct.sampleRate;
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
 * synthesizes speech chunks fast, streams incremental MP3 encoding inside a Worker,
 * and caps uncompressed WAV memory for very long texts so 60+ min files download cleanly.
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
  const cleanInput = stripPageMarkers(script);
  const normalizedScript = preprocessSpeechText(cleanInput, lexiconEntries, settings.legalNormalize);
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

  const effectiveBakeProsody =
    bakeProsody || (cleanInput.length > 6000 && (settings.ratePercent !== 0 || settings.pitchSemitones !== 0));

  const pcmChunks: Float32Array[] = [];
  const leadingSilencesMs: number[] = [];
  const mergedBoundaries: WordBoundary[] = [];
  let retainPcm = true;
  let totalSamples = 0;
  let elapsedMs = 0;
  let completedSpeech = 0;
  let targetSampleRate = 24000;
  let mp3Stream: WorkerMp3Stream | null = null;

  try {
    for (const task of expandedTasks) {
      if (signal.aborted) {
        throw new DOMException('Síntese cancelada pelo usuário.', 'AbortError');
      }

      if (task.type === 'silence') {
        if (!mp3Stream) {
          leadingSilencesMs.push(task.durationMs);
        } else {
          const silenceLen = Math.ceil((targetSampleRate * Math.max(0, task.durationMs)) / 1000);
          totalSamples += silenceLen;
          elapsedMs += (silenceLen / targetSampleRate) * 1000;
          if (retainPcm) {
            if (totalSamples <= MAX_PCM_RETENTION_SAMPLES) {
              pcmChunks.push(createSilenceBuffer(task.durationMs, targetSampleRate));
            } else {
              pcmChunks.length = 0;
              retainPcm = false;
            }
          }
          await mp3Stream.pushSilenceMs(task.durationMs);
        }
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
        effectiveBakeProsody
      );

      if (!mp3Stream) {
        targetSampleRate = synth.sampleRate;
        mp3Stream = await createWorkerMp3Stream(targetSampleRate, settings.mp3Bitrate);
        for (const silMs of leadingSilencesMs) {
          const silLen = Math.ceil((targetSampleRate * Math.max(0, silMs)) / 1000);
          totalSamples += silLen;
          elapsedMs += (silLen / targetSampleRate) * 1000;
          if (retainPcm && totalSamples <= MAX_PCM_RETENTION_SAMPLES) {
            pcmChunks.push(createSilenceBuffer(silMs, targetSampleRate));
          } else {
            pcmChunks.length = 0;
            retainPcm = false;
          }
          await mp3Stream.pushSilenceMs(silMs);
        }
        leadingSilencesMs.length = 0;
      }

      const resampled = resampleMonoLinear(synth.samples, synth.sampleRate, targetSampleRate);
      const segmentStartMs = Math.round(elapsedMs);
      const segmentDurationMs = (resampled.length / targetSampleRate) * 1000;

      for (const wb of synth.wordBoundaries) {
        mergedBoundaries.push({
          text: wb.text,
          offsetMs: segmentStartMs + Math.max(0, Math.round(wb.offsetMs)),
          durationMs: Math.max(40, Math.round(wb.durationMs)),
        });
      }

      totalSamples += resampled.length;
      elapsedMs += segmentDurationMs;

      if (retainPcm) {
        if (totalSamples <= MAX_PCM_RETENTION_SAMPLES) {
          pcmChunks.push(resampled);
        } else {
          pcmChunks.length = 0;
          retainPcm = false;
        }
      }

      await mp3Stream.pushSamples(resampled);

      completedSpeech += 1;
      onProgress?.({
        completedSegments: completedSpeech,
        totalSegments: speechTotal,
        label: `Segmento ${completedSpeech} de ${speechTotal} concluído.`,
      });
    }

    if (!mp3Stream) {
      throw new Error('Nenhum áudio foi produzido na síntese.');
    }

    onProgress?.({
      completedSegments: speechTotal,
      totalSegments: speechTotal,
      label: `Finalizando arquivo MP3 (${settings.mp3Bitrate} kbps)...`,
    });

    const mp3Blob = await mp3Stream.finish();
    const mp3Url = URL.createObjectURL(mp3Blob);
    const durationMs = Math.round((totalSamples / targetSampleRate) * 1000);

    let rawSamples: Float32Array | null = null;
    let wavBlob: Blob | null = null;
    let wavUrl: string | null = null;

    if (retainPcm && totalSamples > 0) {
      const combined = new Float32Array(totalSamples);
      let writePos = 0;
      for (const chunk of pcmChunks) {
        combined.set(chunk, writePos);
        writePos += chunk.length;
      }
      pcmChunks.length = 0;
      rawSamples = combined;
      wavBlob = new Blob([encodePcm16Wav(combined, targetSampleRate)], { type: 'audio/wav' });
      wavUrl = URL.createObjectURL(wavBlob);
    }

    const cues = groupWordBoundariesToCues(mergedBoundaries);
    const srt = formatSrt(cues);
    const vtt = formatVtt(cues);

    return {
      rawSamples,
      sampleRate: targetSampleRate,
      wavBlob,
      wavUrl,
      mp3Blob,
      mp3Url,
      durationMs,
      srt,
      vtt,
      cues,
      prosodyBaked: effectiveBakeProsody,
    };
  } catch (err) {
    await mp3Stream?.cancel();
    throw err;
  }
}
