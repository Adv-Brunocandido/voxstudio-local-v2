export type ProviderId =
  | 'piper'
  | 'piper-browser'
  | 'kokoro-browser'
  | 'sapi'
  | 'azure'
  | 'openai-compat'
  | 'webspeech';

export type AppTab = 'studio' | 'reader' | 'lexicon' | 'packs';

export type Mp3Bitrate = 96 | 128 | 192;

export type ThemeMode = 'dark' | 'light';

export type UiScale = 'normal' | 'large' | 'xlarge';

export type GenderFilter = 'all' | 'Male' | 'Female';

export interface VoiceOption {
  readonly id: string;
  readonly name: string;
  readonly locale: string;
  readonly gender: 'Male' | 'Female' | 'Neutral';
  readonly description: string;
  readonly provider: ProviderId;
  readonly installed?: boolean;
  readonly recommended?: boolean;
  readonly sizeMb?: number;
  readonly quality?: string;
  readonly languageName?: string;
  readonly numSpeakers?: number;
}

export type ScriptSegment =
  | { readonly type: 'speech'; readonly text: string }
  | { readonly type: 'silence'; readonly durationMs: number };

export interface WordBoundary {
  readonly text: string;
  readonly offsetMs: number;
  readonly durationMs: number;
}

export interface DecodedAudioSegment {
  readonly type: 'speech';
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly wordBoundaries: readonly WordBoundary[];
}

export interface DecodedSilenceSegment {
  readonly type: 'silence';
  readonly durationMs: number;
}

export type SpliceInputSegment = DecodedAudioSegment | DecodedSilenceSegment;

export interface SubtitleCue {
  readonly index: number;
  readonly startMs: number;
  readonly endMs: number;
  readonly text: string;
}

export interface ScriptStats {
  readonly chars: number;
  readonly words: number;
  readonly lines: number;
  readonly speechSegments: number;
  readonly pauseCount: number;
  readonly totalPauseMs: number;
}

export interface AzureProviderConfig {
  readonly key: string;
  readonly region: string;
}

export interface OpenAiCompatConfig {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
  readonly voice: string;
}

export interface StudioSettings {
  readonly theme: ThemeMode;
  readonly uiScale: UiScale;
  readonly provider: ProviderId;
  readonly selectedVoiceByProvider: Record<ProviderId, string>;
  readonly ratePercent: number;
  readonly pitchSemitones: number;
  readonly mp3Bitrate: Mp3Bitrate;
  readonly legalNormalize: boolean;
  readonly autoPlay: boolean;
  readonly azure: AzureProviderConfig;
  readonly openaiCompat: OpenAiCompatConfig;
}

export interface HistoryItem {
  readonly id: string;
  readonly createdAt: string;
  readonly provider: ProviderId;
  readonly voiceName: string;
  readonly previewText: string;
  readonly durationMs: number;
  readonly sampleRate: number;
  readonly rawSamples: Float32Array | null;
  readonly mp3Bitrate: Mp3Bitrate;
  readonly wavUrl: string | null;
  readonly wavBlob: Blob | null;
  readonly mp3Url: string;
  readonly mp3Blob: Blob;
  readonly prosodyBaked?: boolean;
  readonly srt: string;
  readonly vtt: string;
  readonly cues: readonly SubtitleCue[];
}
