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
  readonly voices: VoiceOption[];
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

export function fetchPiperVoices(): Promise<PiperVoicesResponse> {
  return requestJson<PiperVoicesResponse>('/api/piper/voices');
}

export function installPiperVoice(voiceId: string): Promise<PiperVoicesResponse> {
  return requestJson<PiperVoicesResponse>('/api/piper/install', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voiceId }),
  });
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

export async function fetchAzureVoices(key: string, region: string): Promise<VoiceOption[]> {
  const res = await requestJson<{ voices?: VoiceOption[] }>('/api/azure/voices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, region }),
  });
  return res.voices ?? [];
}

export function synthesizeAzure(
  payload: {
    key: string;
    region: string;
    text: string;
    voice: string;
    ratePercent: number;
    pitchPercent: number;
  },
  signal?: AbortSignal
): Promise<SynthApiResponse> {
  return requestJson<SynthApiResponse>('/api/azure/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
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
  signal?: AbortSignal
): Promise<SynthApiResponse> {
  return requestJson<SynthApiResponse>('/api/openai-compat/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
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
