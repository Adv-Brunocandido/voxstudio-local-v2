import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Sliders,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { GenderFilter, Mp3Bitrate, ProviderId, VoiceOption } from '../core/types';

interface VoiceSidebarProps {
  readonly provider: ProviderId;
  readonly voices: readonly VoiceOption[];
  readonly selectedVoiceId: string;
  readonly ratePercent: number;
  readonly pitchSemitones: number;
  readonly mp3Bitrate: Mp3Bitrate;
  readonly autoPlay: boolean;
  readonly azureKeyConfigured: boolean;
  readonly loadingVoices: boolean;
  readonly previewingVoiceId: string | null;
  readonly installingVoiceId: string | null;
  readonly modelProgress: { readonly percent: number; readonly label: string } | null;
  readonly onSelectVoice: (voiceId: string) => void;
  readonly onPreviewVoice: (voice: VoiceOption) => void;
  readonly onStopPreview: () => void;
  readonly onInstallVoice: (voiceId: string) => void;
  readonly onRefreshVoices: () => void;
  readonly onRateChange: (value: number) => void;
  readonly onPitchChange: (value: number) => void;
  readonly onMp3BitrateChange: (value: Mp3Bitrate) => void;
  readonly onAutoPlayChange: (checked: boolean) => void;
  readonly onOpenSettings: () => void;
}

function localePriority(locale: string): number {
  const low = locale.toLowerCase();
  if (low === 'pt-br') return 0;
  if (low === 'pt-pt') return 1;
  if (low.startsWith('pt')) return 2;
  if (low === 'en-us' || low === 'en-gb') return 3;
  return 4;
}

export function VoiceSidebar({
  provider,
  voices,
  selectedVoiceId,
  ratePercent,
  pitchSemitones,
  mp3Bitrate,
  autoPlay,
  azureKeyConfigured,
  loadingVoices,
  previewingVoiceId,
  installingVoiceId,
  modelProgress,
  onSelectVoice,
  onPreviewVoice,
  onStopPreview,
  onInstallVoice,
  onRefreshVoices,
  onRateChange,
  onPitchChange,
  onMp3BitrateChange,
  onAutoPlayChange,
  onOpenSettings,
}: VoiceSidebarProps) {
  const [localeFilter, setLocaleFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [mobileExpanded, setMobileExpanded] = useState<boolean>(false);

  const availableLocales = useMemo(() => {
    const unique = new Set<string>();
    for (const v of voices) {
      if (v.locale) unique.add(v.locale);
    }
    return Array.from(unique).sort(
      (a, b) => localePriority(a) - localePriority(b) || a.localeCompare(b)
    );
  }, [voices]);

  // Reset incompatible locale filters whenever switching providers or catalogs
  useEffect(() => {
    setLocaleFilter('all');
    setSearchQuery('');
  }, [provider]);

  useEffect(() => {
    if (localeFilter !== 'all' && availableLocales.length > 0 && !availableLocales.includes(localeFilter)) {
      setLocaleFilter('all');
    }
  }, [localeFilter, availableLocales]);

  const filteredVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return voices
      .filter((v) => {
        if (localeFilter !== 'all' && v.locale !== localeFilter) return false;
        if (genderFilter !== 'all' && v.gender !== genderFilter) return false;
        if (
          q &&
          !v.name.toLowerCase().includes(q) &&
          !v.locale.toLowerCase().includes(q) &&
          !v.id.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => localePriority(a.locale) - localePriority(b.locale));
  }, [voices, localeFilter, genderFilter, searchQuery]);

  const tempoMultiplier = (1 + ratePercent / 100).toFixed(2);
  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) ?? voices[0] ?? null,
    [voices, selectedVoiceId]
  );
  const pitchLabel = pitchSemitones > 0 ? `+${pitchSemitones} st` : `${pitchSemitones} st`;

  return (
    <aside className="panel sidebar-stack" aria-label="Configurações de voz">
      <button
        type="button"
        className="mobile-voice-toggle"
        aria-expanded={mobileExpanded}
        onClick={() => setMobileExpanded((prev) => !prev)}
      >
        <span className="mobile-voice-summary">
          <span className="mobile-voice-kicker">
            <Volume2 size={14} aria-hidden="true" />
            Voz ativa ({filteredVoices.length})
          </span>
          <strong className="mobile-voice-name">
            {selectedVoice ? selectedVoice.name : 'Selecionar voz...'}
          </strong>
          <span className="mobile-voice-meta tabular">
            {tempoMultiplier}x · {pitchLabel} · MP3 {mp3Bitrate}k
          </span>
        </span>
        <span className="mobile-voice-cta">
          {mobileExpanded ? 'Fechar' : 'Trocar'}
          {mobileExpanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </span>
      </button>

      {modelProgress && !mobileExpanded && (
        <div className="info-box mobile-only-progress" style={{ margin: 0 }}>
          <div className="tabular" style={{ marginBottom: 4 }}>{modelProgress.label}</div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${modelProgress.percent}%` }} />
          </div>
        </div>
      )}

      <div className={`sidebar-body${mobileExpanded ? ' is-mobile-open' : ''}`}>
        <div className="panel-header">
          <h2 className="panel-title">
            <Volume2 size={16} aria-hidden="true" />
            Vozes ({filteredVoices.length})
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onRefreshVoices}
            disabled={loadingVoices}
            aria-label="Atualizar lista de vozes"
            title="Atualizar lista de vozes"
          >
            <RefreshCw size={14} aria-hidden="true" />
          </button>
        </div>

      {provider === 'azure' && !azureKeyConfigured && (
        <button type="button" className="btn-secondary" style={{ width: '100%' }} onClick={onOpenSettings}>
          <KeyRound size={15} aria-hidden="true" />
          Configurar Azure F0 (Francisca e Antonio)
        </button>
      )}

      {modelProgress && (
        <div className="info-box" style={{ margin: 0 }}>
          <div className="tabular" style={{ marginBottom: 4 }}>{modelProgress.label}</div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${modelProgress.percent}%` }} />
          </div>
        </div>
      )}

      <div className="grid-2">
        <div className="field-group">
          <label className="field-label" htmlFor="voice-locale-select">
            Idioma
          </label>
          <select
            id="voice-locale-select"
            className="select-input"
            value={localeFilter}
            onChange={(e) => setLocaleFilter(e.target.value)}
          >
            <option value="all">Todos ({voices.length})</option>
            {availableLocales.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="voice-search-input">
            Buscar
          </label>
          <input
            id="voice-search-input"
            type="search"
            className="text-input"
            placeholder="Faber, Francisca..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="gender-group" role="group" aria-label="Filtro de gênero da voz">
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'Male', label: 'Masculino' },
            { id: 'Female', label: 'Feminino' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`gender-btn${genderFilter === opt.id ? ' is-active' : ''}`}
            aria-pressed={genderFilter === opt.id}
            onClick={() => setGenderFilter(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="voice-list" role="listbox" aria-label="Lista de vozes disponíveis">
        {loadingVoices ? (
          <p className="muted-note">Carregando vozes...</p>
        ) : filteredVoices.length === 0 ? (
          <p className="muted-note">Nenhuma voz encontrada para o filtro atual.</p>
        ) : (
          filteredVoices.slice(0, 120).map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPreviewing = previewingVoiceId === voice.id;
            const isInstalling = installingVoiceId === voice.id;
            const needsInstall = (provider === 'piper' || provider === 'piper-browser') && voice.installed === false;

            return (
              <div key={voice.id} className={`voice-card${isSelected ? ' is-selected' : ''}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className="voice-card-select"
                  onClick={() => onSelectVoice(voice.id)}
                >
                  <span className="voice-name" title={voice.name}>
                    {voice.installed && <span className="status-dot" title="Instalada localmente" />}
                    {voice.name}
                  </span>
                  <span className="voice-meta">
                    {voice.locale} ·{' '}
                    {voice.gender === 'Female' ? 'Feminino' : voice.gender === 'Male' ? 'Masculino' : 'Neutro'}
                    {isSelected && (
                      <span className="badge-selected">
                        <Check size={10} aria-hidden="true" /> Selecionado
                      </span>
                    )}
                  </span>
                </button>

                {needsInstall ? (
                  <button
                    type="button"
                    className="voice-install-btn"
                    disabled={installingVoiceId !== null}
                    onClick={() => onInstallVoice(voice.id)}
                    aria-label={`Instalar voz ${voice.name}`}
                  >
                    {isInstalling ? <Loader2 size={13} aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
                    {isInstalling ? 'Baixando...' : 'Baixar'}
                  </button>
                ) : isPreviewing ? (
                  <button
                    type="button"
                    className="voice-test-btn is-playing"
                    onClick={onStopPreview}
                    aria-label={`Parar amostra da voz ${voice.name}`}
                  >
                    <Square size={12} aria-hidden="true" />
                    Parar
                  </button>
                ) : (
                  <button
                    type="button"
                    className="voice-test-btn"
                    onClick={() => onPreviewVoice(voice)}
                    aria-label={`Testar voz ${voice.name}`}
                  >
                    <Play size={12} aria-hidden="true" />
                    Ouvir
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <hr style={{ width: '100%', border: 0, borderTop: '1px solid var(--border-subtle)', margin: 0 }} />

      <div className="panel-header" style={{ marginBottom: 0 }}>
        <h2 className="panel-title">
          <Sliders size={15} aria-hidden="true" />
          Velocidade, Tom &amp; MP3
        </h2>
        {(ratePercent !== 0 || pitchSemitones !== 0) && (
          <button
            type="button"
            className="chip-btn"
            style={{ height: 26, fontSize: 12 }}
            onClick={() => {
              onRateChange(0);
              onPitchChange(0);
            }}
          >
            <RotateCcw size={12} aria-hidden="true" />
            Zerar
          </button>
        )}
      </div>

      <div className="range-row">
        <label className="field-label" htmlFor="rate-range">
          Velocidade
          <span className="tabular">
            {ratePercent > 0 ? `+${ratePercent}%` : `${ratePercent}%`} ({tempoMultiplier}x)
          </span>
        </label>
        <input
          id="rate-range"
          type="range"
          className="range-slider"
          min={-50}
          max={100}
          step={5}
          value={ratePercent}
          onChange={(e) => onRateChange(Number(e.target.value))}
        />
      </div>

      <div className="range-row">
        <label className="field-label" htmlFor="pitch-range">
          Tom (Pitch)
          <span className="tabular">
            {pitchSemitones > 0 ? `+${pitchSemitones} st` : `${pitchSemitones} st`}
          </span>
        </label>
        <input
          id="pitch-range"
          type="range"
          className="range-slider"
          min={-12}
          max={12}
          step={1}
          value={pitchSemitones}
          onChange={(e) => onPitchChange(Number(e.target.value))}
        />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="mp3-bitrate-select">
          Qualidade MP3
          <span className="tabular">{mp3Bitrate} kbps</span>
        </label>
        <select
          id="mp3-bitrate-select"
          className="select-input"
          value={mp3Bitrate}
          onChange={(e) => onMp3BitrateChange(Number(e.target.value) as Mp3Bitrate)}
        >
          <option value={96}>96 kbps (Compacto)</option>
          <option value={128}>128 kbps (Padrão)</option>
          <option value={192}>192 kbps (Alta Qualidade)</option>
        </select>
      </div>

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={autoPlay}
          onChange={(e) => onAutoPlayChange(e.target.checked)}
        />
        Reproduzir automaticamente após gerar
      </label>
      </div>
    </aside>
  );
}
