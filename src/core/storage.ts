import type { ProviderId, StudioSettings } from './types';

const SETTINGS_KEY = 'voxstudio.settings.v2';

export const DEFAULT_SETTINGS: StudioSettings = {
  theme: 'dark',
  provider: 'piper',
  selectedVoiceByProvider: {
    piper: 'pt_BR-faber-medium',
    'kokoro-browser': 'pf_dora',
    sapi: 'Microsoft Maria Desktop',
    azure: 'pt-BR-FranciscaNeural',
    'openai-compat': 'pf_dora',
    webspeech: '',
  },
  ratePercent: 0,
  pitchPercent: 0,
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
  'kokoro-browser',
  'sapi',
  'azure',
  'openai-compat',
  'webspeech',
];

function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && VALID_PROVIDERS.includes(value as ProviderId);
}

/** Loads persisted studio v2 settings safely from localStorage with defaults. */
export function loadSettings(): StudioSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SETTINGS;

    const record = parsed as Record<string, unknown>;
    const theme = record['theme'] === 'light' ? 'light' : 'dark';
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

    const rateNum = typeof record['ratePercent'] === 'number' && Number.isFinite(record['ratePercent']) ? record['ratePercent'] : 0;
    const pitchNum = typeof record['pitchPercent'] === 'number' && Number.isFinite(record['pitchPercent']) ? record['pitchPercent'] : 0;

    return {
      theme,
      provider,
      selectedVoiceByProvider: {
        piper: typeof voiceMapRaw['piper'] === 'string' ? voiceMapRaw['piper'] : DEFAULT_SETTINGS.selectedVoiceByProvider.piper,
        'kokoro-browser':
          typeof voiceMapRaw['kokoro-browser'] === 'string'
            ? voiceMapRaw['kokoro-browser']
            : DEFAULT_SETTINGS.selectedVoiceByProvider['kokoro-browser'],
        sapi: typeof voiceMapRaw['sapi'] === 'string' ? voiceMapRaw['sapi'] : DEFAULT_SETTINGS.selectedVoiceByProvider.sapi,
        azure: typeof voiceMapRaw['azure'] === 'string' ? voiceMapRaw['azure'] : DEFAULT_SETTINGS.selectedVoiceByProvider.azure,
        'openai-compat':
          typeof voiceMapRaw['openai-compat'] === 'string'
            ? voiceMapRaw['openai-compat']
            : DEFAULT_SETTINGS.selectedVoiceByProvider['openai-compat'],
        webspeech:
          typeof voiceMapRaw['webspeech'] === 'string'
            ? voiceMapRaw['webspeech']
            : DEFAULT_SETTINGS.selectedVoiceByProvider.webspeech,
      },
      ratePercent: Math.max(-50, Math.min(50, Math.round(rateNum))),
      pitchPercent: Math.max(-50, Math.min(50, Math.round(pitchNum))),
      autoPlay: typeof record['autoPlay'] === 'boolean' ? record['autoPlay'] : true,
      azure: {
        key: typeof azureRaw['key'] === 'string' ? azureRaw['key'] : '',
        region: typeof azureRaw['region'] === 'string' && azureRaw['region'].trim() ? azureRaw['region'] : 'brazilsouth',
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

/** Saves studio v2 settings to localStorage and synchronizes theme attributes. */
export function saveSettings(settings: StudioSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
  document.documentElement.dataset['theme'] = settings.theme;
  document.documentElement.style.colorScheme = settings.theme;
}
