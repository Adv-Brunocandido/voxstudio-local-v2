import type { VoiceOption } from './types';

export interface HealthResponse {
  readonly ok: boolean;
  readonly version?: string;
  readonly engine: string;
  readonly platform: string;
  readonly sapiAvailable: boolean;
  readonly piperBinaryInstalled?: boolean;
  readonly piperInstalledCount?: number;
}

export interface PiperVoicesResponse {
  readonly ok: boolean;
  readonly binaryInstalled: boolean;
  readonly installedDiskMb?: number;
  readonly voices: VoiceOption[];
}

export interface PiperInstallProgressItem {
  readonly voiceId: string;
  readonly percent: number;
  readonly stage: string;
}

export interface SynthApiResponse {
  readonly ok: boolean;
  readonly audioBase64: string;
  readonly mimeType: string;
  readonly wordBoundaries: readonly {
    readonly text: string;
    readonly offsetMs: number;
    readonly durationMs: number;
  }[];
  readonly durationMs?: number | null;
}

export const CURATED_AZURE_VOICES: readonly VoiceOption[] = [
  { id: 'pt-BR-FranciscaNeural', name: '[Feminina] Francisca — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure', recommended: true },
  { id: 'pt-BR-AntonioNeural', name: '[Masculina] Antonio — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure', recommended: true },
  { id: 'pt-BR-ThalitaMultilingualNeural', name: '[Feminina] Thalita Multilingual (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-BrendaNeural', name: '[Feminina] Brenda — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-DonatoNeural', name: '[Masculina] Donato — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-ElzaNeural', name: '[Feminina] Elza — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-FabioNeural', name: '[Masculina] Fabio — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-GiovannaNeural', name: '[Feminina] Giovanna — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-HumbertoNeural', name: '[Masculina] Humberto — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-JulioNeural', name: '[Masculina] Julio — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-LeilaNeural', name: '[Feminina] Leila — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-LeticiaNeural', name: '[Feminina] Leticia — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-ManuelaNeural', name: '[Feminina] Manuela — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-NicolauNeural', name: '[Masculina] Nicolau — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-ValerioNeural', name: '[Masculina] Valerio — Neural (pt-BR)', locale: 'pt-BR', gender: 'Male', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-BR-YaraNeural', name: '[Feminina] Yara — Neural (pt-BR)', locale: 'pt-BR', gender: 'Female', description: 'Azure Neural PT-BR', provider: 'azure' },
  { id: 'pt-PT-RaquelNeural', name: '[Feminina] Raquel — Neural (pt-PT)', locale: 'pt-PT', gender: 'Female', description: 'Azure Neural PT-PT', provider: 'azure' },
  { id: 'pt-PT-DuarteNeural', name: '[Masculina] Duarte — Neural (pt-PT)', locale: 'pt-PT', gender: 'Male', description: 'Azure Neural PT-PT', provider: 'azure' },
  { id: 'pt-PT-FernandaNeural', name: '[Feminina] Fernanda — Neural (pt-PT)', locale: 'pt-PT', gender: 'Female', description: 'Azure Neural PT-PT', provider: 'azure' },
  { id: 'en-US-AvaMultilingualNeural', name: '[Feminina] Ava Multilingual (en-US)', locale: 'en-US', gender: 'Female', description: 'Azure Neural EN-US', provider: 'azure' },
  { id: 'en-US-AndrewMultilingualNeural', name: '[Masculina] Andrew Multilingual (en-US)', locale: 'en-US', gender: 'Male', description: 'Azure Neural EN-US', provider: 'azure' },
  { id: 'es-ES-ElviraNeural', name: '[Feminina] Elvira (es-ES)', locale: 'es-ES', gender: 'Female', description: 'Azure Neural ES-ES', provider: 'azure' },
];

export const OPENAI_COMPAT_VOICES: readonly VoiceOption[] = [
  { id: 'pf_dora', name: '[Feminina] Dora — Kokoro PT-BR', locale: 'pt-BR', gender: 'Female', description: 'Kokoro-FastAPI PT-BR', provider: 'openai-compat' },
  { id: 'pm_alex', name: '[Masculina] Alex — Kokoro PT-BR', locale: 'pt-BR', gender: 'Male', description: 'Kokoro-FastAPI PT-BR', provider: 'openai-compat' },
  { id: 'pm_santa', name: '[Masculina] Santa — Kokoro PT-BR', locale: 'pt-BR', gender: 'Male', description: 'Kokoro-FastAPI PT-BR', provider: 'openai-compat' },
  { id: 'alloy', name: 'Alloy (OpenAI)', locale: 'en-US', gender: 'Neutral', description: 'OpenAI TTS / Compat', provider: 'openai-compat' },
  { id: 'nova', name: 'Nova (OpenAI)', locale: 'en-US', gender: 'Female', description: 'OpenAI TTS / Compat', provider: 'openai-compat' },
  { id: 'onyx', name: 'Onyx (OpenAI)', locale: 'en-US', gender: 'Male', description: 'OpenAI TTS / Compat', provider: 'openai-compat' },
  { id: 'shimmer', name: 'Shimmer (OpenAI)', locale: 'en-US', gender: 'Female', description: 'OpenAI TTS / Compat', provider: 'openai-compat' },
];

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(data.error ?? `Erro HTTP ${response.status}`);
  }
  return data;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/api/health');
}

export function fetchPiperVoices(refresh = false): Promise<PiperVoicesResponse> {
  return requestJson<PiperVoicesResponse>(`/api/piper/catalog${refresh ? '?refresh=1' : ''}`);
}

export function fetchPiperInstallStatus(): Promise<{ readonly ok: boolean; readonly active: PiperInstallProgressItem[] }> {
  return requestJson<{ readonly ok: boolean; readonly active: PiperInstallProgressItem[] }>('/api/piper/install-status');
}

export function installPiperVoice(voiceId: string): Promise<PiperVoicesResponse> {
  return requestJson<PiperVoicesResponse>('/api/piper/install', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voiceId }),
  });
}

export function removePiperVoice(voiceId: string): Promise<PiperVoicesResponse> {
  return requestJson<PiperVoicesResponse>('/api/piper/remove', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voiceId }),
  });
}

export async function uploadCustomLocalPiperVoice(params: {
  readonly name: string;
  readonly locale: string;
  readonly gender: 'Male' | 'Female' | 'Neutral';
  readonly onnxFile: File;
  readonly jsonFile: File;
}): Promise<PiperVoicesResponse & { readonly voiceId: string }> {
  const rawBase = params.onnxFile.name.replace(/\.onnx$/i, '').trim() || params.name;
  const cleanId =
    rawBase
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || `custom_${Date.now().toString(36)}`;

  const jsonRes = await requestJson<PiperVoicesResponse>('/api/piper/upload-custom', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-voice-id': cleanId,
      'x-file-kind': 'json',
    },
    body: await params.jsonFile.arrayBuffer(),
  });
  void jsonRes;

  const finalRes = await requestJson<PiperVoicesResponse & { readonly voiceId: string }>(
    '/api/piper/upload-custom',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-voice-id': cleanId,
        'x-file-kind': 'onnx',
        'x-voice-name': encodeURIComponent(params.name.trim() || cleanId),
        'x-voice-locale': params.locale || 'pt-BR',
        'x-voice-gender': params.gender,
      },
      body: await params.onnxFile.arrayBuffer(),
    }
  );
  return finalRes;
}

export function synthesizePiper(
  payload: { text: string; voice: string; ratePercent: number },
  signal?: AbortSignal
): Promise<SynthApiResponse> {
  return requestJson<SynthApiResponse>('/api/piper/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
}

export async function fetchSapiVoices(refresh = false): Promise<VoiceOption[]> {
  const res = await requestJson<{ voices?: VoiceOption[] }>(`/api/sapi/voices${refresh ? '?refresh=1' : ''}`);
  return res.voices ?? [];
}

export function synthesizeSapi(
  payload: { text: string; voice: string; ratePercent: number },
  signal?: AbortSignal
): Promise<SynthApiResponse> {
  return requestJson<SynthApiResponse>('/api/sapi/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
}

export async function fetchAzureVoices(
  key: string,
  region: string,
  useLocalProxy = true
): Promise<VoiceOption[]> {
  if (!useLocalProxy) {
    return fetchAzureVoicesDirect(key, region);
  }
  const res = await requestJson<{ voices?: VoiceOption[] }>('/api/azure/voices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, region }),
  });
  return res.voices ?? [];
}

export async function fetchAzureVoicesDirect(key: string, region: string): Promise<VoiceOption[]> {
  const cleanRegion = region.trim().toLowerCase();
  if (!key.trim() || !/^[a-z0-9-]+$/.test(cleanRegion)) {
    throw new Error('Chave e região Azure válidas são obrigatórias.');
  }
  const response = await fetch(
    `https://${cleanRegion}.tts.speech.microsoft.com/cognitiveservices/voices/list`,
    { headers: { 'Ocp-Apim-Subscription-Key': key.trim() } }
  );
  if (!response.ok) {
    throw new Error(`Azure voices falhou (${response.status})`);
  }
  const voices = (await response.json()) as Array<Record<string, unknown>>;
  return (Array.isArray(voices) ? voices : []).map((v) => ({
    id: String(v['ShortName'] ?? ''),
    name: `${String(v['LocalName'] ?? v['DisplayName'] ?? v['ShortName'] ?? '')} (${String(v['Locale'] ?? '')})`,
    locale: String(v['Locale'] ?? 'en-US'),
    gender: v['Gender'] === 'Male' || v['Gender'] === 'Female' ? v['Gender'] : 'Neutral',
    description: String(v['VoiceType'] ?? 'Neural'),
    provider: 'azure',
  }));
}

export function synthesizeAzure(
  payload: {
    key: string;
    region: string;
    text: string;
    voice: string;
    ratePercent: number;
    pitchSemitones?: number;
    pitchPercent?: number;
  },
  signal?: AbortSignal,
  useLocalProxy = true
): Promise<SynthApiResponse> {
  if (!useLocalProxy) {
    return synthesizeAzureDirect(payload, signal);
  }
  return requestJson<SynthApiResponse>('/api/azure/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
}

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return window.btoa(binary);
}

export async function synthesizeAzureDirect(
  payload: {
    key: string;
    region: string;
    text: string;
    voice: string;
    ratePercent: number;
    pitchSemitones?: number;
    pitchPercent?: number;
  },
  signal?: AbortSignal
): Promise<SynthApiResponse> {
  const cleanRegion = payload.region.trim().toLowerCase();
  if (!payload.key.trim() || !/^[a-z0-9-]+$/.test(cleanRegion)) {
    throw new Error('Chave e região Azure válidas são obrigatórias.');
  }
  const localeMatch = /^([a-z]{2,3}-[A-Z]{2})-/i.exec(payload.voice);
  const locale = localeMatch?.[1] ?? 'pt-BR';
  const rateStr = `${payload.ratePercent >= 0 ? '+' : ''}${Math.round(payload.ratePercent)}%`;
  const pitchStr =
    typeof payload.pitchSemitones === 'number'
      ? `${payload.pitchSemitones >= 0 ? '+' : ''}${Math.max(-12, Math.min(12, Math.round(payload.pitchSemitones)))}st`
      : `${(payload.pitchPercent ?? 0) >= 0 ? '+' : ''}${Math.round(payload.pitchPercent ?? 0)}%`;
  const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${escapeXml(locale)}'><voice name='${escapeXml(payload.voice)}'><prosody rate='${rateStr}' pitch='${pitchStr}'>${escapeXml(payload.text)}</prosody></voice></speak>`;

  const response = await fetch(`https://${cleanRegion}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': payload.key.trim(),
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm',
    },
    body: ssml,
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    throw new Error(`Azure synthesis falhou (${response.status})`);
  }
  const buf = await response.arrayBuffer();
  return {
    ok: true,
    audioBase64: arrayBufferToBase64(buf),
    mimeType: 'audio/wav',
    wordBoundaries: [],
  };
}

export function synthesizeOpenAiCompat(
  payload: {
    baseUrl: string;
    apiKey: string;
    model: string;
    voice: string;
    text: string;
    speed: number;
  },
  signal?: AbortSignal,
  useLocalProxy = true
): Promise<SynthApiResponse> {
  if (!useLocalProxy) {
    return synthesizeOpenAiCompatDirect(payload, signal);
  }
  return requestJson<SynthApiResponse>('/api/openai-compat/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
}

export async function synthesizeOpenAiCompatDirect(
  payload: {
    baseUrl: string;
    apiKey: string;
    model: string;
    voice: string;
    text: string;
    speed: number;
  },
  signal?: AbortSignal
): Promise<SynthApiResponse> {
  const endpoint = `${payload.baseUrl.replace(/\/+$/, '')}/audio/speech`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (payload.apiKey.trim()) {
    headers['Authorization'] = `Bearer ${payload.apiKey.trim()}`;
  }
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: payload.model,
        input: payload.text,
        voice: payload.voice,
        speed: payload.speed,
        response_format: 'wav',
      }),
      ...(signal ? { signal } : {}),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Não foi possível conectar a ${payload.baseUrl}. Inicie seu servidor Kokoro-FastAPI local (porta 8880) ou clique em Provedores para configurar outra URL/API. (${detail})`
    );
  }
  if (!response.ok) {
    throw new Error(`OpenAI-compat synthesis falhou (${response.status})`);
  }
  const buf = await response.arrayBuffer();
  return {
    ok: true,
    audioBase64: arrayBufferToBase64(buf),
    mimeType: 'audio/wav',
    wordBoundaries: [],
  };
}

/** Converts a base64 audio string into a Blob without network roundtrips. */
export function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
