import type { VoiceOption } from './types';

export const KOKORO_BROWSER_VOICES: readonly VoiceOption[] = [
  {
    id: 'pf_dora',
    name: '[Feminina] Dora — Neural PT-BR',
    locale: 'pt-BR',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM diretamente no navegador',
    provider: 'kokoro-browser',
    recommended: true,
  },
  {
    id: 'pm_alex',
    name: '[Masculina] Alex — Neural PT-BR',
    locale: 'pt-BR',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM diretamente no navegador',
    provider: 'kokoro-browser',
  },
  {
    id: 'pm_santa',
    name: '[Masculina] Santa — Neural PT-BR',
    locale: 'pt-BR',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM diretamente no navegador',
    provider: 'kokoro-browser',
  },
  {
    id: 'af_heart',
    name: '[Feminina] Heart — Neural EN-US',
    locale: 'en-US',
    gender: 'Female',
    description: 'Kokoro-82M WebGPU/WASM (Inglês Americano)',
    provider: 'kokoro-browser',
  },
  {
    id: 'bm_george',
    name: '[Masculina] George — Neural EN-GB',
    locale: 'en-GB',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM (Inglês Britânico)',
    provider: 'kokoro-browser',
  },
  {
    id: 'bm_fable',
    name: '[Masculina] Fable — Neural EN-GB',
    locale: 'en-GB',
    gender: 'Male',
    description: 'Kokoro-82M WebGPU/WASM (Inglês Britânico)',
    provider: 'kokoro-browser',
  },
];

interface KokoroInstance {
  generate: (text: string, opts: { voice: string; speed?: number }) => Promise<{ toBlob: () => Blob }>;
}

let cachedModel: KokoroInstance | null = null;
let loadingPromise: Promise<KokoroInstance> | null = null;

export function isKokoroModelReady(): boolean {
  return cachedModel !== null;
}

async function loadKokoroModel(onProgress?: (percent: number, label: string) => void): Promise<KokoroInstance> {
  if (cachedModel) return cachedModel;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    onProgress?.(5, 'Carregando runtime Kokoro-82M (~86 MB na 1ª vez)...');
    const { KokoroTTS } = await import('kokoro-js');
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
  const audio = await model.generate(text, { voice: voiceId || 'pf_dora', speed: safeSpeed });
  return audio.toBlob();
}
