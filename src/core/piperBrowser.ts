import type * as OrtTypes from 'onnxruntime-web';
import type { VoiceOption } from './types';
import { encodePcm16Wav } from './wavEncoder';

const PIPER_HF_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
const PHONEMIZE_WASM_BASE = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
const OPFS_DIR_NAME = 'voxstudio-piper';
const CACHE_STORAGE_NAME = 'voxstudio-piper-models-v1';
const CUSTOM_VOICES_LS_KEY = 'voxstudio.customBrowserVoices.v1';
const PHONEMIZE_WASM_CACHE_KEY = '__runtime_piper_phonemize.wasm';
const PHONEMIZE_DATA_CACHE_KEY = '__runtime_piper_phonemize.data';

function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android|Mobile|Silk/i.test(ua)) return true;
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 768) return true;
  return false;
}

function getMaxCachedSessions(): number {
  return isMobileDevice() ? 1 : 2;
}

export interface BrowserPiperEntry {
  readonly id: string;
  readonly name: string;
  readonly locale: string;
  readonly gender: 'Male' | 'Female' | 'Neutral';
  readonly quality: string;
  readonly sizeMb: number;
  readonly modelUrl: string;
  readonly configUrl: string;
  readonly recommended?: boolean;
  readonly description: string;
}

export interface PiperConfig {
  readonly audio?: { readonly sample_rate?: number };
  readonly espeak?: { readonly voice?: string };
  readonly inference?: {
    readonly noise_scale?: number;
    readonly length_scale?: number;
    readonly noise_w?: number;
  };
  readonly phoneme_id_map?: Record<string, readonly number[]>;
  readonly vowel_clusters?: ReadonlyArray<readonly [string, string]>;
  readonly speaker_id_map?: Record<string, number>;
}

interface CachedSession {
  readonly session: OrtTypes.OrtInferenceSession;
  readonly config: PiperConfig;
}

export const PIPER_BROWSER_CATALOG: readonly BrowserPiperEntry[] = [
  {
    id: 'pt_BR-dii-high',
    name: '[Feminina] Dii — Alta Qualidade (PT-BR)',
    locale: 'pt-BR',
    gender: 'Female',
    quality: 'high',
    sizeMb: 60.6,
    recommended: true,
    modelUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_dii/resolve/main/dii_pt-BR.onnx',
    configUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_dii/resolve/main/dii_pt-BR.onnx.json',
    description: 'Voz feminina brasileira alta qualidade rodando em cache RAM/OPFS no navegador',
  },
  {
    id: 'pt_BR-faber-medium',
    name: '[Masculina] Faber — Natural (PT-BR)',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    recommended: true,
    modelUrl: `${PIPER_HF_BASE}/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json`,
    description: 'Voz masculina brasileira equilibrada rodando direto no navegador',
  },
  {
    id: 'pt_BR-miro-high',
    name: '[Masculina] Miro — Alta Qualidade (PT-BR)',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'high',
    sizeMb: 60.6,
    modelUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_miro/resolve/main/miro_pt-BR.onnx',
    configUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_miro/resolve/main/miro_pt-BR.onnx.json',
    description: 'Voz masculina brasileira em alta definição direto no navegador',
  },
  {
    id: 'pt_BR-cadu-medium',
    name: '[Masculina] Cadu — Natural (PT-BR)',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx.json`,
    description: 'Voz neural brasileira masculina expressiva (OPFS)',
  },
  {
    id: 'pt_BR-jeff-medium',
    name: '[Masculina] Jeff — Natural (PT-BR)',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx.json`,
    description: 'Voz neural brasileira masculina clara e articulada (OPFS)',
  },
  {
    id: 'pt_BR-edresson-low',
    name: '[Masculina] Edresson — Ultra-Rápida (PT-BR)',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'low',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx`,
    configUrl: `${PIPER_HF_BASE}/pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx.json`,
    description: 'Voz neural brasileira leve e rápida para textos extensos (OPFS)',
  },
  {
    id: 'pt_PT-tugao-medium',
    name: '[Masculina] Tugão — Portugal (PT-PT)',
    locale: 'pt-PT',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx.json`,
    description: 'Voz neural em Português Europeu direto no navegador (OPFS)',
  },
  {
    id: 'en_US-lessac-medium',
    name: '[Feminina] Lessac — Natural (EN-US)',
    locale: 'en-US',
    gender: 'Female',
    quality: 'medium',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/en/en_US/lessac/medium/en_US-lessac-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/en/en_US/lessac/medium/en_US-lessac-medium.onnx.json`,
    description: 'US English Piper VITS direto no navegador',
  },
  {
    id: 'en_US-ryan-medium',
    name: '[Masculina] Ryan — Natural (EN-US)',
    locale: 'en-US',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/en/en_US/ryan/medium/en_US-ryan-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/en/en_US/ryan/medium/en_US-ryan-medium.onnx.json`,
    description: 'US English male Piper VITS direto no navegador',
  },
  {
    id: 'es_ES-davefx-medium',
    name: '[Masculina] Davefx — Español (ES-ES)',
    locale: 'es-ES',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    modelUrl: `${PIPER_HF_BASE}/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx`,
    configUrl: `${PIPER_HF_BASE}/es/es_ES/davefx/medium/es_ES-davefx-medium.onnx.json`,
    description: 'Spanish Piper VITS direto no navegador',
  },
];

const sessionCache = new Map<string, CachedSession>();
const sessionLoadPromises = new Map<string, Promise<CachedSession>>();

interface PhonemizeInstance {
  callMain: (args: string[]) => void;
}

interface PhonemizeFactory {
  (moduleArg: {
    print: (line: string) => void;
    printErr: (line: string) => void;
    locateFile: (file: string) => string;
    wasmBinary?: Uint8Array;
    getPreloadedPackage?: (remotePackageName: string, remotePackageSize: number) => ArrayBuffer | null;
  }): Promise<PhonemizeInstance>;
}

let phonemizeFactoryPromise: Promise<PhonemizeFactory> | null = null;
let sharedPhonemizerPromise: Promise<PhonemizeInstance> | null = null;
let activePrintHandler: ((line: string) => void) | null = null;
let activeErrHandler: ((line: string) => void) | null = null;
let phonemizeQueue: Promise<void> = Promise.resolve();
let ortModulePromise: Promise<typeof OrtTypes> | null = null;

function loadCustomBrowserEntries(): BrowserPiperEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_VOICES_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BrowserPiperEntry =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as BrowserPiperEntry).id === 'string' &&
        typeof (item as BrowserPiperEntry).name === 'string'
    );
  } catch {
    return [];
  }
}

function saveCustomBrowserEntries(entries: readonly BrowserPiperEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_VOICES_LS_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

function getAllBrowserEntries(): BrowserPiperEntry[] {
  const custom = loadCustomBrowserEntries();
  const builtinIds = new Set(PIPER_BROWSER_CATALOG.map((e) => e.id));
  return [...PIPER_BROWSER_CATALOG, ...custom.filter((c) => !builtinIds.has(c.id))];
}

function resolveEntry(voiceId: string): BrowserPiperEntry {
  return getAllBrowserEntries().find((e) => e.id === voiceId) ?? PIPER_BROWSER_CATALOG[0]!;
}

async function getOrt(): Promise<typeof OrtTypes> {
  if (!ortModulePromise) {
    ortModulePromise = import('onnxruntime-web').then((mod) => {
      if (typeof window !== 'undefined') {
        mod.env.wasm.wasmPaths = new URL('./ort/', window.location.href).href;
        const canThread = Boolean(globalThis.crossOriginIsolated) && typeof SharedArrayBuffer !== 'undefined';
        const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 1;
        mod.env.wasm.numThreads = canThread ? Math.min(4, Math.max(1, cores)) : 1;
        mod.env.wasm.simd = true;
      }
      return mod;
    });
  }
  return ortModulePromise;
}

async function getPhonemizeFactory(): Promise<PhonemizeFactory> {
  if (!phonemizeFactoryPromise) {
    const localUrl =
      typeof window !== 'undefined'
        ? new URL('./ort/piper-phonemize.mjs', window.location.href).href
        : './ort/piper-phonemize.mjs';
    phonemizeFactoryPromise = import(/* @vite-ignore */ localUrl).then(
      (mod: { createPiperPhonemize: PhonemizeFactory }) => mod.createPiperPhonemize
    );
  }
  return phonemizeFactoryPromise;
}

async function getOpfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
  } catch {
    return null;
  }
}

async function readStoredFile(filename: string): Promise<ArrayBuffer | null> {
  const opfs = await getOpfsRoot();
  if (opfs) {
    try {
      const fh = await opfs.getFileHandle(filename);
      const file = await fh.getFile();
      return await file.arrayBuffer();
    } catch {
      // Not in OPFS yet
    }
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      const match = await cache.match(`https://voxstudio.local/models/${filename}`);
      if (match) return await match.arrayBuffer();
    } catch {
      // Ignore Cache API errors
    }
  }
  return null;
}

async function writeStoredFile(filename: string, buffer: ArrayBuffer): Promise<void> {
  const opfs = await getOpfsRoot();
  if (opfs) {
    try {
      const fh = await opfs.getFileHandle(filename, { create: true });
      const writable = await fh.createWritable();
      await writable.write(buffer);
      await writable.close();
      return;
    } catch {
      // Fall back to Cache API
    }
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      await cache.put(
        `https://voxstudio.local/models/${filename}`,
        new Response(buffer.slice(0), { headers: { 'Content-Type': 'application/octet-stream' } })
      );
    } catch {
      // Ignore quota errors
    }
  }
}

async function deleteStoredFile(filename: string): Promise<void> {
  const opfs = await getOpfsRoot();
  if (opfs) {
    await opfs.removeEntry(filename).catch(() => {});
  }
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(CACHE_STORAGE_NAME).catch(() => null);
    await cache?.delete(`https://voxstudio.local/models/${filename}`).catch(() => {});
  }
}

async function listStoredVoiceIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  const opfs = await getOpfsRoot();
  if (opfs) {
    try {
      // FileSystemDirectoryHandle keys iteration
      const keysIter = (opfs as unknown as { keys: () => AsyncIterable<string> }).keys();
      for await (const name of keysIter) {
        if (name.endsWith('.onnx')) {
          ids.add(name.replace(/\.onnx$/, ''));
        }
      }
    } catch {
      // Ignore
    }
  }
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      const reqs = await cache.keys();
      for (const req of reqs) {
        const last = req.url.split('/').pop() ?? '';
        if (last.endsWith('.onnx')) {
          ids.add(last.replace(/\.onnx$/, ''));
        }
      }
    } catch {
      // Ignore
    }
  }
  return ids;
}

async function fetchWithProgress(
  url: string,
  onProgress?: (percent: number, loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Falha ao baixar modelo (${res.status}) de ${url}`);
  }
  const total = Number(res.headers.get('content-length') ?? 0);
  const reader = res.body?.getReader();
  if (!reader) {
    return await res.arrayBuffer();
  }
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.length;
      if (total > 0) {
        onProgress?.(Math.max(1, Math.min(99, Math.round((loaded / total) * 100))), loaded, total);
      }
    }
  }
  const merged = new Uint8Array(loaded);
  let pos = 0;
  for (const chunk of chunks) {
    merged.set(chunk, pos);
    pos += chunk.length;
  }
  return merged.buffer;
}

/**
 * Streams a remote model file directly to OPFS chunk-by-chunk (keeping peak
 * RAM around ~64 KB on smartphones!) and falls back to buffered Cache API
 * when OPFS is unavailable (e.g. private browsing).
 */
async function downloadAndStoreFile(
  filename: string,
  url: string,
  onProgress?: (percent: number, loaded: number, total: number) => void
): Promise<boolean> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Falha ao baixar modelo (${res.status}) de ${url}`);
  }
  const total = Number(res.headers.get('content-length') ?? 0);
  const opfs = await getOpfsRoot();
  const reader = res.body?.getReader();

  if (opfs && reader) {
    try {
      const fh = await opfs.getFileHandle(filename, { create: true });
      const writable = await fh.createWritable();
      let loaded = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            const chunk = new Uint8Array(value.byteLength);
            chunk.set(value);
            await writable.write(chunk);
            loaded += value.byteLength;
            if (total > 0) {
              onProgress?.(Math.max(1, Math.min(99, Math.round((loaded / total) * 100))), loaded, total);
            }
          }
        }
        await writable.close();
        return true;
      } catch (streamErr) {
        await writable.abort().catch(() => {});
        await opfs.removeEntry(filename).catch(() => {});
        throw streamErr;
      }
    } catch {
      // If OPFS streaming fails mid-way (e.g. Safari private quota), fall back below
      const fallbackBuf = await fetchWithProgress(url, onProgress);
      await writeStoredFile(filename, fallbackBuf);
      return true;
    }
  }

  const buf = await fetchWithProgress(url, onProgress);
  await writeStoredFile(filename, buf);
  return true;
}

async function fetchOrLoadModelBytes(
  entry: BrowserPiperEntry,
  onProgress?: (percent: number, label: string) => void
): Promise<{ onnxBuffer: ArrayBuffer; config: PiperConfig }> {
  const modelKey = `${entry.id}.onnx`;
  const cfgKey = `${entry.id}.onnx.json`;

  let cfgBuf = await readStoredFile(cfgKey);
  if (!cfgBuf) {
    cfgBuf = await fetchWithProgress(entry.configUrl);
    await writeStoredFile(cfgKey, cfgBuf);
  }
  const config = JSON.parse(new TextDecoder('utf-8').decode(cfgBuf)) as PiperConfig;

  let onnxBuf = await readStoredFile(modelKey);
  if (!onnxBuf) {
    onProgress?.(5, `Baixando ${entry.name} (~${entry.sizeMb} MB, só na 1ª vez)...`);
    await downloadAndStoreFile(modelKey, entry.modelUrl, (pct) => {
      onProgress?.(pct, `Baixando ${entry.name}: ${pct}%`);
    });
    onnxBuf = await readStoredFile(modelKey);
    if (!onnxBuf) {
      // Storage quota prevented caching: fetch directly into memory once
      onnxBuf = await fetchWithProgress(entry.modelUrl, (pct) => {
        onProgress?.(pct, `Baixando ${entry.name}: ${pct}%`);
      });
    }
  }

  return { onnxBuffer: onnxBuf, config };
}

async function evictSessionsToCapacity(maxAllowed: number): Promise<void> {
  while (sessionCache.size > maxAllowed) {
    const oldestKey = sessionCache.keys().next().value;
    if (!oldestKey) break;
    const evicted = sessionCache.get(oldestKey);
    sessionCache.delete(oldestKey);
    if (evicted) {
      await (evicted.session as unknown as { release?: () => Promise<void> }).release?.().catch(() => {});
    }
  }
}

async function getWarmSession(
  entry: BrowserPiperEntry,
  onProgress?: (percent: number, label: string) => void
): Promise<CachedSession> {
  const existing = sessionCache.get(entry.id);
  if (existing) {
    sessionCache.delete(entry.id);
    sessionCache.set(entry.id, existing);
    return existing;
  }

  const inflight = sessionLoadPromises.get(entry.id);
  if (inflight) return inflight;

  const job = (async () => {
    const { onnxBuffer, config } = await fetchOrLoadModelBytes(entry, onProgress);
    onProgress?.(96, `Inicializando motor neural em memória (${entry.id})...`);
    // Release oldest session BEFORE allocating the next ONNX graph so smartphones never hit OOM
    const maxSessions = getMaxCachedSessions();
    await evictSessionsToCapacity(Math.max(0, maxSessions - 1));
    const ort = await getOrt();
    const session = await ort.InferenceSession.create(onnxBuffer, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    const record: CachedSession = { session, config };
    sessionCache.set(entry.id, record);
    onProgress?.(100, `Modelo ${entry.id} pronto na memória.`);
    return record;
  })();

  sessionLoadPromises.set(entry.id, job);
  try {
    return await job;
  } finally {
    sessionLoadPromises.delete(entry.id);
  }
}

/**
 * Normalizes legacy `@diffusionstudio/piper-wasm` espeak-ng phonemes for Brazilian
 * Portuguese models (which were trained with modern espeak-ng):
 *  - `r` (ID 30, nearly unseen in PT-BR models -> causes R->L "Cebolinha" artifacts) => `ɾ` (ID 92)
 *  - `æ` (ID 39, unseen in PT-BR models) => `ɐ` (ID 50)
 *  - epenthetic `ə` right after `ɾ` (`ɾ ə` in "artigo", "urgência") => dropped
 *  - merges `vowel_clusters` (e.g. `e` + `ɪ` => `eɪ`) when present in `phoneme_id_map`
 */
export function normalizeBrowserPiperPhonemes(
  rawPhonemes: readonly string[],
  espeakVoice: string,
  config: PiperConfig
): string[] {
  const isPt = espeakVoice.toLowerCase().startsWith('pt');
  const idMap = config.phoneme_id_map;
  const out: string[] = [];

  for (let i = 0; i < rawPhonemes.length; i += 1) {
    let ph = rawPhonemes[i] ?? '';
    if (!ph) continue;

    if (isPt) {
      // Fix Cebolinha R->L in consonant clusters ("trata", "prazo", "processo")
      if (ph === 'r' && (!idMap || idMap['ɾ'])) {
        ph = 'ɾ';
      } else if (ph === 'æ' && (!idMap || idMap['ɐ'])) {
        ph = 'ɐ';
      } else if (ph === 'ə' && out[out.length - 1] === 'ɾ') {
        continue;
      }
    }

    // Merge vowel diphthongs supported by the model config (e.g. "e" + "ɪ" -> "eɪ")
    const nextPh = rawPhonemes[i + 1];
    if (nextPh && idMap) {
      const pair = `${ph}${nextPh}`;
      const isDeclaredCluster =
        config.vowel_clusters?.some(([a, b]) => a === ph && b === nextPh) ?? false;
      if (isDeclaredCluster && idMap[pair]) {
        out.push(pair);
        i += 1;
        continue;
      }
    }

    out.push(ph);
  }

  return out;
}

/** Converts normalized IPA phonemes into Piper VITS input IDs using the model's `phoneme_id_map`. */
export function mapPhonemesToIds(
  phonemes: readonly string[],
  idMap: Record<string, readonly number[]>
): number[] {
  const bos = idMap['^'] ?? [1];
  const eos = idMap['$'] ?? [2];
  const pad = idMap['_'] ?? [0];
  const ids: number[] = [...bos, ...pad];

  for (const ph of phonemes) {
    const mapped = idMap[ph];
    if (mapped && mapped.length > 0) {
      ids.push(...mapped, ...pad);
    }
  }

  ids.push(...eos);
  return ids;
}

async function loadCachedRuntimeAsset(cacheKey: string, url: string): Promise<ArrayBuffer | null> {
  try {
    const cached = await readStoredFile(cacheKey);
    if (cached && cached.byteLength > 1024) return cached;
    const fetched = await fetchWithProgress(url);
    if (fetched.byteLength > 1024) {
      void writeStoredFile(cacheKey, fetched);
      return fetched;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Instantiates ONE persistent espeak-ng WASM phonemizer for the entire session,
 * backing `.wasm` and `.data` in OPFS/Cache Storage. Eliminates the ~400ms +
 * 25 MB memory leak per sentence that caused mobile Safari crashes on long reads.
 */
async function getSharedPhonemizer(): Promise<PhonemizeInstance> {
  if (!sharedPhonemizerPromise) {
    sharedPhonemizerPromise = (async () => {
      const [createPiperPhonemize, wasmBuf, dataBuf] = await Promise.all([
        getPhonemizeFactory(),
        loadCachedRuntimeAsset(PHONEMIZE_WASM_CACHE_KEY, `${PHONEMIZE_WASM_BASE}.wasm`),
        loadCachedRuntimeAsset(PHONEMIZE_DATA_CACHE_KEY, `${PHONEMIZE_WASM_BASE}.data`),
      ]);
      return await createPiperPhonemize({
        print: (line: string) => {
          activePrintHandler?.(line);
        },
        printErr: (errLine: string) => {
          activeErrHandler?.(errLine);
        },
        locateFile: (file: string) => {
          if (file.endsWith('.wasm')) return `${PHONEMIZE_WASM_BASE}.wasm`;
          if (file.endsWith('.data')) return `${PHONEMIZE_WASM_BASE}.data`;
          return file;
        },
        ...(wasmBuf ? { wasmBinary: new Uint8Array(wasmBuf) } : {}),
        ...(dataBuf ? { getPreloadedPackage: () => dataBuf } : {}),
      });
    })().catch((err) => {
      sharedPhonemizerPromise = null;
      throw err;
    });
  }
  return sharedPhonemizerPromise;
}

async function phonemizeText(
  text: string,
  espeakVoice: string,
  config: PiperConfig
): Promise<number[]> {
  const clean = text.trim();
  if (!clean) return [];

  let result: { phonemeIds: number[]; phonemes: string[] } = { phonemeIds: [], phonemes: [] };

  const runJob = async (): Promise<void> => {
    const instance = await getSharedPhonemizer();
    let captured: { phonemeIds: number[]; phonemes: string[] } | null = null;
    let errMsg = '';
    activePrintHandler = (line: string) => {
      try {
        const parsed = JSON.parse(line) as { phoneme_ids?: number[]; phonemes?: string[] };
        if (Array.isArray(parsed.phoneme_ids) || Array.isArray(parsed.phonemes)) {
          captured = {
            phonemeIds: Array.isArray(parsed.phoneme_ids) ? parsed.phoneme_ids : [],
            phonemes: Array.isArray(parsed.phonemes) ? parsed.phonemes : [],
          };
        }
      } catch {
        // Ignore non-json debug lines
      }
    };
    activeErrHandler = (errLine: string) => {
      if (errLine.toLowerCase().includes('error')) {
        errMsg = errLine;
      }
    };
    try {
      instance.callMain([
        '-l',
        espeakVoice,
        '--input',
        JSON.stringify([{ text: clean }]),
        '--espeak_data',
        '/espeak-ng-data',
      ]);
      if (captured) {
        result = captured;
      } else if (errMsg) {
        throw new Error(errMsg);
      }
    } catch (err) {
      // Reset shared WASM instance on unexpected abort so subsequent calls recover cleanly
      sharedPhonemizerPromise = null;
      throw err;
    } finally {
      activePrintHandler = null;
      activeErrHandler = null;
    }
  };

  const chained = phonemizeQueue.then(runJob, runJob);
  phonemizeQueue = chained.catch(() => {});
  await chained;

  if (result.phonemes.length > 0 && config.phoneme_id_map) {
    const normalized = normalizeBrowserPiperPhonemes(result.phonemes, espeakVoice, config);
    return mapPhonemesToIds(normalized, config.phoneme_id_map);
  }

  return result.phonemeIds;
}

export async function listBrowserPiperVoices(): Promise<VoiceOption[]> {
  const storedSet = await listStoredVoiceIds();
  return getAllBrowserEntries().map((entry) => ({
    id: entry.id,
    name: entry.name,
    locale: entry.locale,
    gender: entry.gender,
    quality: entry.quality,
    sizeMb: entry.sizeMb,
    description: entry.description,
    provider: 'piper-browser',
    installed: storedSet.has(entry.id),
    ...(entry.recommended ? { recommended: true } : {}),
  }));
}

/**
 * Imports a user-supplied Piper `.onnx` + `.onnx.json` voice pack directly into
 * the browser's persistent OPFS / Cache Storage so it works offline on mobile & web.
 */
export async function importCustomBrowserPiperVoice(params: {
  readonly name: string;
  readonly locale: string;
  readonly gender: 'Male' | 'Female' | 'Neutral';
  readonly onnxFile: File;
  readonly jsonFile: File;
}): Promise<VoiceOption> {
  const rawBase = params.onnxFile.name.replace(/\.onnx$/i, '').trim() || params.name;
  const cleanId =
    rawBase
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || `custom_${Date.now().toString(36)}`;

  const jsonText = await params.jsonFile.text();
  let parsedCfg: Record<string, unknown>;
  try {
    parsedCfg = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    throw new Error('O arquivo .onnx.json não é um JSON válido de configuração Piper.');
  }
  if (!parsedCfg || (!parsedCfg['audio'] && !parsedCfg['phoneme_id_map'])) {
    throw new Error('Configuração .onnx.json inválida: campos audio/phoneme_id_map ausentes.');
  }

  const [onnxBuf, jsonBuf] = await Promise.all([
    params.onnxFile.arrayBuffer(),
    params.jsonFile.arrayBuffer(),
  ]);
  if (onnxBuf.byteLength < 1024) {
    throw new Error('Arquivo .onnx vazio ou corrompido.');
  }

  await writeStoredFile(`${cleanId}.onnx.json`, jsonBuf);
  await writeStoredFile(`${cleanId}.onnx`, onnxBuf);

  const sizeMb = Math.round((onnxBuf.byteLength / (1024 * 1024)) * 10) / 10;
  const entry: BrowserPiperEntry = {
    id: cleanId,
    name: `${params.name.trim() || cleanId} (Personalizada)`,
    locale: params.locale || 'pt-BR',
    gender: params.gender,
    quality: 'custom',
    sizeMb,
    modelUrl: '',
    configUrl: '',
    description: 'Pacote ONNX Piper personalizado salvo no navegador (OPFS)',
  };

  const existing = loadCustomBrowserEntries().filter((e) => e.id !== cleanId);
  existing.push(entry);
  saveCustomBrowserEntries(existing);
  sessionCache.delete(cleanId);

  return {
    id: entry.id,
    name: entry.name,
    locale: entry.locale,
    gender: entry.gender,
    quality: entry.quality,
    sizeMb: entry.sizeMb,
    description: entry.description,
    provider: 'piper-browser',
    installed: true,
  };
}

export async function downloadBrowserPiperVoice(
  voiceId: string,
  onProgress?: (percent: number, label: string) => void
): Promise<void> {
  const entry = resolveEntry(voiceId);
  if (!entry.modelUrl) return;
  const cfgKey = `${entry.id}.onnx.json`;
  const modelKey = `${entry.id}.onnx`;

  const existingCfg = await readStoredFile(cfgKey);
  if (!existingCfg) {
    const cfgBuf = await fetchWithProgress(entry.configUrl);
    await writeStoredFile(cfgKey, cfgBuf);
  }

  const storedIds = await listStoredVoiceIds();
  if (!storedIds.has(entry.id)) {
    onProgress?.(5, `Baixando ${entry.name} (~${entry.sizeMb} MB)...`);
    await downloadAndStoreFile(modelKey, entry.modelUrl, (pct) => {
      onProgress?.(pct, `Baixando ${entry.name}: ${pct}%`);
    });
  }
  onProgress?.(100, `Voz ${entry.name} salva no navegador.`);
}

export async function removeBrowserPiperVoice(voiceId: string): Promise<void> {
  const entry = resolveEntry(voiceId);
  const evicted = sessionCache.get(entry.id);
  sessionCache.delete(entry.id);
  if (evicted) {
    await (evicted.session as unknown as { release?: () => Promise<void> }).release?.().catch(() => {});
  }
  await deleteStoredFile(`${entry.id}.onnx`);
  await deleteStoredFile(`${entry.id}.onnx.json`);
  const custom = loadCustomBrowserEntries().filter((e) => e.id !== voiceId);
  saveCustomBrowserEntries(custom);
}

/**
 * Synthesizes raw mono Float32Array PCM directly in the browser using the
 * RAM-cached ONNX session + persistent single-instance WASM phonemizer,
 * skipping WAV encode/decode and avoiding iOS Safari 48 kHz resampling.
 */
export async function synthesizePiperBrowserPcm(
  text: string,
  voiceId: string,
  onProgress?: (percent: number, label: string) => void
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const entry = resolveEntry(voiceId);
  const [{ session, config }, ort] = await Promise.all([
    getWarmSession(entry, onProgress),
    getOrt(),
  ]);

  const sampleRate = config.audio?.sample_rate ?? 22050;
  const espeakVoice = config.espeak?.voice ?? (entry.locale.toLowerCase().startsWith('pt') ? 'pt-br' : 'en-us');
  const phonemeIds = await phonemizeText(text, espeakVoice, config);
  if (phonemeIds.length === 0) {
    return { samples: new Float32Array(Math.round(sampleRate * 0.1)), sampleRate };
  }

  const inputTensor = new ort.Tensor(
    'int64',
    BigInt64Array.from(phonemeIds.map((id) => BigInt(id))),
    [1, phonemeIds.length]
  );
  const lengthTensor = new ort.Tensor('int64', BigInt64Array.from([BigInt(phonemeIds.length)]), [1]);
  const noiseScale = config.inference?.noise_scale ?? 0.667;
  const lengthScale = config.inference?.length_scale ?? 1.0;
  const noiseW = config.inference?.noise_w ?? 0.8;
  const scalesTensor = new ort.Tensor('float32', Float32Array.from([noiseScale, lengthScale, noiseW]), [3]);

  const feeds: Record<string, OrtTypes.OrtTensor> = {
    input: inputTensor,
    input_lengths: lengthTensor,
    scales: scalesTensor,
  };
  if (config.speaker_id_map && Object.keys(config.speaker_id_map).length > 0) {
    feeds['sid'] = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  }

  const outputs = await session.run(feeds);
  const outTensor = outputs['output'];
  if (!outTensor) {
    throw new Error('Modelo ONNX não retornou tensor "output".');
  }
  const pcmFloat = outTensor.data as Float32Array;
  // Return an owned Float32Array copy so WASM tensor heap can be reclaimed immediately
  return { samples: new Float32Array(pcmFloat), sampleRate };
}

/**
 * Synthesizes WAV audio directly in the browser using RAM-cached ONNX sessions
 * so repeated phrases and blocks run 10x-20x faster without model reload stalls.
 */
export async function synthesizePiperBrowser(
  text: string,
  voiceId: string,
  onProgress?: (percent: number, label: string) => void
): Promise<Blob> {
  const { samples, sampleRate } = await synthesizePiperBrowserPcm(text, voiceId, onProgress);
  return new Blob([encodePcm16Wav(samples, sampleRate)], { type: 'audio/wav' });
}
