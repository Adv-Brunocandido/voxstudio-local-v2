import type { Mp3Bitrate, ProviderId, StudioSettings, UiScale } from './types';

const SETTINGS_KEY = 'voxstudio.settings.v3';
const LEGACY_SETTINGS_KEY = 'voxstudio.settings.v2';

const INVALID_KOKORO_BROWSER_IDS = new Set(['pf_dora', 'pm_alex', 'pm_santa']);

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: 'dark',
  uiScale: 'normal',
  provider: 'piper',
  selectedVoiceByProvider: {
    piper: 'pt_BR-dii-high',
    'piper-browser': 'pt_BR-dii-high',
    'kokoro-browser': 'af_heart',
    sapi: 'Microsoft Maria Desktop',
    azure: 'pt-BR-FranciscaNeural',
    'openai-compat': 'pf_dora',
    webspeech: '',
  },
  ratePercent: 0,
  pitchSemitones: 0,
  mp3Bitrate: 128,
  legalNormalize: true,
  autoPlay: true,
  azure: {
    key: '',
    region: 'brazilsouth',
  },
  openaiCompat: {
    baseUrl: 'http://127.0.0.1:8880/v1',
    apiKey: '',
    model: 'kokoro',
    voice: 'pf_dora',
  },
};

const VALID_PROVIDERS: readonly ProviderId[] = [
  'piper',
  'piper-browser',
  'kokoro-browser',
  'sapi',
  'azure',
  'openai-compat',
  'webspeech',
];

function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && VALID_PROVIDERS.includes(value as ProviderId);
}

function clampMp3Bitrate(value: unknown): Mp3Bitrate {
  if (value === 96 || value === 128 || value === 192) return value;
  return 128;
}

function clampUiScale(value: unknown): UiScale {
  if (value === 'large' || value === 'xlarge') return value;
  return 'normal';
}

/** Loads persisted studio v3 settings (with safe migration from v2) from localStorage. */
export function loadSettings(): StudioSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY) ?? window.localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS;

    const record = parsed as Record<string, unknown>;
    const theme = record['theme'] === 'light' ? 'light' : 'dark';
    const uiScale = clampUiScale(record['uiScale']);
    const provider = isProviderId(record['provider']) ? record['provider'] : DEFAULT_SETTINGS.provider;

    const voiceMapRaw =
      typeof record['selectedVoiceByProvider'] === 'object' && record['selectedVoiceByProvider'] !== null
        ? (record['selectedVoiceByProvider'] as Record<string, unknown>)
        : {};

    const azureRaw =
      typeof record['azure'] === 'object' && record['azure'] !== null
        ? (record['azure'] as Record<string, unknown>)
        : {};

    const openaiRaw =
      typeof record['openaiCompat'] === 'object' && record['openaiCompat'] !== null
        ? (record['openaiCompat'] as Record<string, unknown>)
        : {};

    const rateNum =
      typeof record['ratePercent'] === 'number' && Number.isFinite(record['ratePercent'])
        ? record['ratePercent']
        : 0;

    let pitchSemitones = 0;
    if (typeof record['pitchSemitones'] === 'number' && Number.isFinite(record['pitchSemitones'])) {
      pitchSemitones = record['pitchSemitones'];
    } else if (typeof record['pitchPercent'] === 'number' && Number.isFinite(record['pitchPercent'])) {
      // Migrate legacy +/-50% range roughly into -12..+12 semitones
      pitchSemitones = Math.round((record['pitchPercent'] / 50) * 6);
    }

    const rawKokoroVoice =
      typeof voiceMapRaw['kokoro-browser'] === 'string'
        ? voiceMapRaw['kokoro-browser']
        : DEFAULT_SETTINGS.selectedVoiceByProvider['kokoro-browser'];
    const migratedKokoroVoice = INVALID_KOKORO_BROWSER_IDS.has(rawKokoroVoice) ? 'af_heart' : rawKokoroVoice;

    return {
      theme,
      uiScale,
      provider,
      selectedVoiceByProvider: {
        piper:
          typeof voiceMapRaw['piper'] === 'string'
            ? voiceMapRaw['piper']
            : DEFAULT_SETTINGS.selectedVoiceByProvider.piper,
        'piper-browser':
          typeof voiceMapRaw['piper-browser'] === 'string'
            ? voiceMapRaw['piper-browser']
            : DEFAULT_SETTINGS.selectedVoiceByProvider['piper-browser'],
        'kokoro-browser': migratedKokoroVoice,
        sapi:
          typeof voiceMapRaw['sapi'] === 'string'
            ? voiceMapRaw['sapi']
            : DEFAULT_SETTINGS.selectedVoiceByProvider.sapi,
        azure:
          typeof voiceMapRaw['azure'] === 'string'
            ? voiceMapRaw['azure']
            : DEFAULT_SETTINGS.selectedVoiceByProvider.azure,
        'openai-compat':
          typeof voiceMapRaw['openai-compat'] === 'string'
            ? voiceMapRaw['openai-compat']
            : DEFAULT_SETTINGS.selectedVoiceByProvider['openai-compat'],
        webspeech:
          typeof voiceMapRaw['webspeech'] === 'string'
            ? voiceMapRaw['webspeech']
            : DEFAULT_SETTINGS.selectedVoiceByProvider.webspeech,
      },
      ratePercent: Math.max(-50, Math.min(100, Math.round(rateNum))),
      pitchSemitones: Math.max(-12, Math.min(12, Math.round(pitchSemitones))),
      mp3Bitrate: clampMp3Bitrate(record['mp3Bitrate']),
      legalNormalize: typeof record['legalNormalize'] === 'boolean' ? record['legalNormalize'] : true,
      autoPlay: typeof record['autoPlay'] === 'boolean' ? record['autoPlay'] : true,
      azure: {
        key: typeof azureRaw['key'] === 'string' ? azureRaw['key'] : '',
        region:
          typeof azureRaw['region'] === 'string' && azureRaw['region'].trim()
            ? azureRaw['region']
            : 'brazilsouth',
      },
      openaiCompat: {
        baseUrl:
          typeof openaiRaw['baseUrl'] === 'string' && openaiRaw['baseUrl'].trim()
            ? openaiRaw['baseUrl']
            : DEFAULT_SETTINGS.openaiCompat.baseUrl,
        apiKey: typeof openaiRaw['apiKey'] === 'string' ? openaiRaw['apiKey'] : '',
        model:
          typeof openaiRaw['model'] === 'string' && openaiRaw['model'].trim()
            ? openaiRaw['model']
            : DEFAULT_SETTINGS.openaiCompat.model,
        voice:
          typeof openaiRaw['voice'] === 'string' && openaiRaw['voice'].trim()
            ? openaiRaw['voice']
            : DEFAULT_SETTINGS.openaiCompat.voice,
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Saves studio v3 settings to localStorage and synchronizes theme attributes. */
export function saveSettings(settings: StudioSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
  document.documentElement.dataset['theme'] = settings.theme;
  document.documentElement.dataset['scale'] = settings.uiScale;
  document.documentElement.style.colorScheme = settings.theme;
}
