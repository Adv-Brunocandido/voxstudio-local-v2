import fs from 'node:fs/promises';
import path from 'node:path';

export const PIPER_HF_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';
export const PIPER_VOICES_JSON_URL = `${PIPER_HF_BASE}/voices.json`;

const CATALOG_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export const PIPER_CATALOG = [
  {
    id: 'pt_BR-dii-high',
    name: '[Feminina] Dii — Natural Alta Qualidade (PT-BR)',
    locale: 'pt-BR',
    languageName: 'Português (Brasil)',
    gender: 'Female',
    quality: 'high',
    recommended: true,
    sizeMb: 112.0,
    numSpeakers: 1,
    description: 'Voz neural feminina brasileira em alta definição (Phoonnx / Piper VITS high)',
    modelUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_dii/resolve/main/dii_pt-BR.onnx',
    configUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_dii/resolve/main/dii_pt-BR.onnx.json',
    localFilename: 'pt_BR-dii-high.onnx',
  },
  {
    id: 'pt_BR-faber-medium',
    name: '[Masculina] Faber — Natural (Recomendada)',
    locale: 'pt-BR',
    languageName: 'Português (Brasil)',
    gender: 'Male',
    quality: 'medium',
    recommended: true,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'Voz neural brasileira natural e equilibrada (Piper VITS medium)',
    modelPath: 'pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx',
    localFilename: 'pt_BR-faber-medium.onnx',
  },
  {
    id: 'pt_BR-miro-high',
    name: '[Masculina] Miro — Alta Qualidade (PT-BR)',
    locale: 'pt-BR',
    languageName: 'Português (Brasil)',
    gender: 'Male',
    quality: 'high',
    recommended: false,
    sizeMb: 112.0,
    numSpeakers: 1,
    description: 'Voz neural masculina brasileira em alta definição (Phoonnx / Piper VITS high)',
    modelUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_miro/resolve/main/miro_pt-BR.onnx',
    configUrl: 'https://huggingface.co/Phoonnx/pipertts_pt-BR_miro/resolve/main/miro_pt-BR.onnx.json',
    localFilename: 'pt_BR-miro-high.onnx',
  },
  {
    id: 'pt_BR-cadu-medium',
    name: '[Masculina] Cadu — Natural',
    locale: 'pt-BR',
    languageName: 'Português (Brasil)',
    gender: 'Male',
    quality: 'medium',
    recommended: false,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'Voz neural brasileira masculina expressiva (Piper VITS medium)',
    modelPath: 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx',
    localFilename: 'pt_BR-cadu-medium.onnx',
  },
  {
    id: 'pt_BR-jeff-medium',
    name: '[Masculina] Jeff — Natural',
    locale: 'pt-BR',
    languageName: 'Português (Brasil)',
    gender: 'Male',
    quality: 'medium',
    recommended: false,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'Voz neural brasileira masculina clara e articulada (Piper VITS medium)',
    modelPath: 'pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx',
    localFilename: 'pt_BR-jeff-medium.onnx',
  },
  {
    id: 'pt_BR-edresson-low',
    name: '[Masculina] Edresson — Rápida',
    locale: 'pt-BR',
    languageName: 'Português (Brasil)',
    gender: 'Male',
    quality: 'low',
    recommended: false,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'Voz neural brasileira leve e veloz para textos extensos (Piper VITS low)',
    modelPath: 'pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx',
    localFilename: 'pt_BR-edresson-low.onnx',
  },
  {
    id: 'pt_PT-tugao-medium',
    name: '[Masculina] Tugão — Portugal',
    locale: 'pt-PT',
    languageName: 'Português (Portugal)',
    gender: 'Male',
    quality: 'medium',
    recommended: false,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'Voz neural em Português Europeu (Piper VITS medium)',
    modelPath: 'pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx',
    localFilename: 'pt_PT-tugao-medium.onnx',
  },
  {
    id: 'en_GB-alan-medium',
    name: '[Masculina] Alan — British (EN-GB)',
    locale: 'en-GB',
    languageName: 'English (UK)',
    gender: 'Male',
    quality: 'medium',
    recommended: false,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'British English male neural voice (Piper VITS medium)',
    modelPath: 'en/en_GB/alan/medium/en_GB-alan-medium.onnx',
    localFilename: 'en_GB-alan-medium.onnx',
  },
  {
    id: 'en_US-lessac-medium',
    name: '[Feminina] Lessac — Natural (EN-US)',
    locale: 'en-US',
    languageName: 'English (US)',
    gender: 'Female',
    quality: 'medium',
    recommended: false,
    sizeMb: 60.3,
    numSpeakers: 1,
    description: 'US English female neural voice (Piper VITS medium)',
    modelPath: 'en/en_US/lessac/medium/en_US-lessac-medium.onnx',
    localFilename: 'en_US-lessac-medium.onnx',
  },
];

const CURATED_BY_ID = new Map(PIPER_CATALOG.map((entry) => [entry.id, entry]));

const FEMALE_HINT_NAMES = new Set([
  'amy',
  'kathleen',
  'kristin',
  'lessac',
  'ljspeech',
  'alba',
  'cori',
  'jenny_dioco',
  'semaine',
  'southern_english_female',
  'nathalie',
  'siwis',
  'kerstin',
  'ramona',
  'eva_k',
  'gosia',
  'irina',
  'lada',
  'anna',
  'berta',
  'ugla',
  'salka',
  'natia',
  'marylux',
  'rapunzelina',
  'lili',
  'upc_ona',
  'paola',
  'huayan',
]);

const MALE_HINT_NAMES = new Set([
  'faber',
  'cadu',
  'jeff',
  'edresson',
  'tugao',
  'tugão',
  'alan',
  'joe',
  'danny',
  'john',
  'bryce',
  'norman',
  'ryan',
  'sam',
  'kusal',
  'northern_english_male',
  'thorsten',
  'thorsten_emotional',
  'karlsson',
  'pavoque',
  'dmitri',
  'denis',
  'ruslan',
  'davefx',
  'carlfm',
  'ald',
  'claude',
  'gilles',
  'tom',
  'harri',
  'kareem',
  'amir',
  'imre',
  'steinn',
  'bui',
  'riccardo',
  'darkman',
  'mihai',
  'artur',
  'dfki',
  'fahrettin',
  'fettah',
  'hfc_male',
]);

function normalizeVoiceId(rawKey) {
  return String(rawKey).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function formatLocale(code) {
  return String(code || 'und').replace('_', '-');
}

function titleCase(str) {
  return String(str)
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function inferGender(voiceName) {
  const lower = String(voiceName || '').toLowerCase();
  if (lower.includes('female') || FEMALE_HINT_NAMES.has(lower)) return 'Female';
  if (lower.includes('male') || MALE_HINT_NAMES.has(lower)) return 'Male';
  return 'Neutral';
}

function encodeModelPath(rawPath) {
  return String(rawPath)
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function sortLocalePriority(locale) {
  const low = locale.toLowerCase();
  if (low === 'pt-br') return 0;
  if (low === 'pt-pt') return 1;
  if (low.startsWith('pt')) return 2;
  if (low === 'en-us' || low === 'en-gb') return 3;
  if (low.startsWith('es')) return 4;
  return 5;
}

function normalizeRemoteVoicesJson(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') return PIPER_CATALOG;
  const result = [];
  const seenIds = new Set();

  for (const [rawKey, val] of Object.entries(rawObj)) {
    if (!val || typeof val !== 'object') continue;
    const filesObj = val.files && typeof val.files === 'object' ? val.files : {};
    const onnxKey = Object.keys(filesObj).find((k) => k.endsWith('.onnx'));
    if (!onnxKey) continue;

    const normalizedId = normalizeVoiceId(rawKey);
    const curated = CURATED_BY_ID.get(normalizedId) ?? CURATED_BY_ID.get(rawKey);
    if (seenIds.has(normalizedId)) continue;
    seenIds.add(normalizedId);

    if (curated) {
      result.push(curated);
      continue;
    }

    const fileMeta = filesObj[onnxKey];
    const sizeBytes = Number(fileMeta?.size_bytes ?? 0);
    const sizeMb = sizeBytes > 0 ? Math.round((sizeBytes / (1024 * 1024)) * 10) / 10 : 60;
    const locale = formatLocale(val.language?.code ?? rawKey.split('-')[0]);
    const rawName = String(val.name ?? rawKey);
    const quality = String(val.quality ?? 'medium');
    const gender = inferGender(rawName);
    const numSpeakers = Number(val.num_speakers ?? 1) || 1;
    const langNative = val.language?.name_native || val.language?.name_english || locale;
    const country = val.language?.country_english ? ` (${val.language.country_english})` : '';

    const genderTag = gender === 'Female' ? '[Feminina]' : gender === 'Male' ? '[Masculina]' : '';
    const prettyName = `${genderTag ? `${genderTag} ` : ''}${titleCase(rawName)} — ${quality} (${locale})`;

    result.push({
      id: normalizedId,
      name: prettyName,
      locale,
      languageName: `${langNative}${country}`,
      gender,
      quality,
      recommended: false,
      sizeMb,
      numSpeakers,
      description: `Voz neural gratuita Piper VITS (${langNative}${country}, qualidade ${quality}${numSpeakers > 1 ? `, ${numSpeakers} locutores` : ''})`,
      modelPath: encodeModelPath(onnxKey),
      localFilename: `${normalizedId}.onnx`,
    });
  }

  for (const fallbackEntry of PIPER_CATALOG) {
    if (!seenIds.has(fallbackEntry.id)) {
      result.push(fallbackEntry);
    }
  }

  result.sort((a, b) => {
    const pA = sortLocalePriority(a.locale);
    const pB = sortLocalePriority(b.locale);
    if (pA !== pB) return pA - pB;
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return a.locale.localeCompare(b.locale) || a.name.localeCompare(b.name);
  });

  return result;
}

let inMemoryCatalog = null;
let inMemoryTimestamp = 0;

/**
 * Loads the full official rhasspy/piper-voices catalog (190+ free voices),
 * caching it for 24h in `<dataDir>/voices.json` and falling back cleanly offline.
 */
export async function getFullPiperCatalog(dataDir, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && inMemoryCatalog && now - inMemoryTimestamp < CATALOG_CACHE_TTL_MS) {
    return inMemoryCatalog;
  }

  const cachePath = path.join(dataDir, 'voices.json');
  if (!forceRefresh) {
    try {
      const stat = await fs.stat(cachePath);
      if (now - stat.mtimeMs < CATALOG_CACHE_TTL_MS) {
        const cachedRaw = JSON.parse(await fs.readFile(cachePath, 'utf8'));
        inMemoryCatalog = normalizeRemoteVoicesJson(cachedRaw);
        inMemoryTimestamp = now;
        return inMemoryCatalog;
      }
    } catch {
      // Cache absent or unreadable
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(PIPER_VOICES_JSON_URL, {
      headers: { 'User-Agent': 'VoxStudioLocal/2.1' },
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const remoteJson = await res.json();
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(cachePath, JSON.stringify(remoteJson), 'utf8').catch(() => {});
    inMemoryCatalog = normalizeRemoteVoicesJson(remoteJson);
    inMemoryTimestamp = now;
    return inMemoryCatalog;
  } catch {
    // Offline fallback: try expired disk cache before static curated catalog
    try {
      const staleRaw = JSON.parse(await fs.readFile(cachePath, 'utf8'));
      inMemoryCatalog = normalizeRemoteVoicesJson(staleRaw);
      inMemoryTimestamp = now;
      return inMemoryCatalog;
    } catch {
      return PIPER_CATALOG;
    }
  }
}

export function findCatalogVoice(voiceId) {
  const normalized = normalizeVoiceId(voiceId);
  return (
    inMemoryCatalog?.find((v) => v.id === voiceId || v.id === normalized) ??
    PIPER_CATALOG.find((v) => v.id === voiceId || v.id === normalized) ??
    null
  );
}

export async function findCatalogVoiceAsync(dataDir, voiceId) {
  const catalog = await getFullPiperCatalog(dataDir, false);
  const normalized = normalizeVoiceId(voiceId);
  return catalog.find((v) => v.id === voiceId || v.id === normalized) ?? null;
}
