import type { VoiceOption } from './types';

export const KOKORO_BROWSER_VOICES: readonly VoiceOption[] = [
  {
    id: 'af_heart',
    name: '[Feminina] Heart — Neural EN-US (Recomendada)',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês; para PT-BR use Piper Neural ou Piper Navegador)',
    provider: 'kokoro-browser',
    recommended: true,
  },
  {
    id: 'af_bella',
    name: '[Feminina] Bella — Neural EN-US',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'af_nova',
    name: '[Feminina] Nova — Neural EN-US',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'af_sarah',
    name: '[Feminina] Sarah — Neural EN-US',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'af_sky',
    name: '[Feminina] Sky — Neural EN-US',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'af_aoede',
    name: '[Feminina] Aoede — Neural EN-US',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'am_adam',
    name: '[Masculina] Adam — Neural EN-US',
    locale: 'en-US',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'am_michael',
    name: '[Masculina] Michael — Neural EN-US',
    locale: 'en-US',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'am_fenrir',
    name: '[Masculina] Fenrir — Neural EN-US',
    locale: 'en-US',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'am_echo',
    name: '[Masculina] Echo — Neural EN-US',
    locale: 'en-US',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'bf_emma',
    name: '[Feminina] Emma — Neural EN-GB',
    locale: 'en-GB',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Britânico)',
    provider: 'kokoro-browser',
  },
  {
    id: 'bf_isabella',
    name: '[Feminina] Isabella — Neural EN-GB',
    locale: 'en-GB',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Britânico)',
    provider: 'kokoro-browser',
  },
  {
    id: 'bm_george',
    name: '[Masculina] George — Neural EN-GB',
    locale: 'en-GB',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Britânico)',
    provider: 'kokoro-browser',
  },
  {
    id: 'bm_fable',
    name: '[Masculina] Fable — Neural EN-GB',
    locale: 'en-GB',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM no navegador (Inglês Britânico)',
    provider: 'kokoro-browser',
  },
];

const VALID_KOKORO_VOICE_IDS = new Set(KOKORO_BROWSER_VOICES.map((v) => v.id));

interface KokoroInstance {
  generate: (text: string, opts: { voice: string; speed?: number }) => Promise<{ toBlob: () => Blob }>;
}

let cachedModel: KokoroInstance | null = null;
let loadingPromise: Promise<KokoroInstance> | null = null;

export function isKokoroModelReady(): boolean {
  return cachedModel !== null;
}

export function resolveSafeKokoroVoice(voiceId: string): string {
  return VALID_KOKORO_VOICE_IDS.has(voiceId) ? voiceId : 'af_heart';
}

async function loadKokoroModel(onProgress?: (percent: number, label: string) => void): Promise<KokoroInstance> {
  if (cachedModel) return cachedModel;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    onProgress?.(5, 'Carregando runtime Kokoro-82M (~86 MB na 1ª vez)...');
    const kokoroMod = await import('kokoro-js');
    if (typeof window !== 'undefined') {
      const ortPrefix = new URL('./ort/', window.location.href).href;
      kokoroMod.env.wasmPaths = ortPrefix;
    }

    const { KokoroTTS } = kokoroMod;
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const devices: readonly ('webgpu' | 'wasm')[] = hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

    let lastError: unknown = null;
    for (const device of devices) {
      try {
        const instance = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
          dtype: 'q8',
          device,
          progress_callback: (evt: unknown) => {
            if (typeof evt !== 'object' || evt === null) return;
            const rec = evt as Record<string, unknown>;
            const rawPct = rec['progress'];
            if (typeof rawPct === 'number' && Number.isFinite(rawPct)) {
              const clamped = Math.max(0, Math.min(100, Math.round(rawPct)));
              onProgress?.(clamped, `Baixando Kokoro-82M (${device.toUpperCase()}): ${clamped}%`);
            }
          },
        });
        cachedModel = instance as unknown as KokoroInstance;
        onProgress?.(100, `Kokoro-82M pronto (${device.toUpperCase()}).`);
        return cachedModel;
      } catch (err) {
        lastError = err;
      }
    }

    throw new Error(
      `Falha ao iniciar Kokoro-82M no navegador: ${lastError instanceof Error ? lastError.message : String(lastError)}`
    );
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

export async function synthesizeKokoroBrowser(
  text: string,
  voiceId: string,
  speed: number,
  onProgress?: (percent: number, label: string) => void
): Promise<Blob> {
  const model = await loadKokoroModel(onProgress);
  const safeSpeed = Math.max(0.5, Math.min(2.0, speed));
  const safeVoice = resolveSafeKokoroVoice(voiceId);
  const audio = await model.generate(text, { voice: safeVoice, speed: safeSpeed });
  return audio.toBlob();
}
