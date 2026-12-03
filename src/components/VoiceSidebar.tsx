import { Download, Loader2, Play, RefreshCw, RotateCcw, Sliders, Volume2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { GenderFilter, Mp3Bitrate, ProviderId, VoiceOption } from '../core/types';

interface VoiceSidebarProps {
  readonly provider: ProviderId;
  readonly voices: readonly VoiceOption[];
  readonly selectedVoiceId: string;
  readonly ratePercent: number;
  readonly pitchSemitones: number;
  readonly mp3Bitrate: Mp3Bitrate;
  readonly autoPlay: boolean;
  readonly loadingVoices: boolean;
  readonly previewingVoiceId: string | null;
  readonly installingVoiceId: string | null;
  readonly modelProgress: { readonly percent: number; readonly label: string } | null;
  readonly onSelectVoice: (voiceId: string) => void;
  readonly onPreviewVoice: (voice: VoiceOption) => void;
  readonly onInstallVoice: (voiceId: string) => void;
  readonly onRefreshVoices: () => void;
  readonly onRateChange: (value: number) => void;
  readonly onPitchChange: (value: number) => void;
  readonly onMp3BitrateChange: (value: Mp3Bitrate) => void;
  readonly onAutoPlayChange: (checked: boolean) => void;
  readonly onOpenPacksTab: () => void;
}

export function VoiceSidebar({
  provider,
  voices,
  selectedVoiceId,
  ratePercent,
  pitchSemitones,
  mp3Bitrate,
  autoPlay,
  loadingVoices,
  previewingVoiceId,
  installingVoiceId,
  modelProgress,
  onSelectVoice,
  onPreviewVoice,
  onInstallVoice,
  onRefreshVoices,
  onRateChange,
  onPitchChange,
  onMp3BitrateChange,
  onAutoPlayChange,
  onOpenPacksTab,
}: VoiceSidebarProps) {
  const [localeFilter, setLocaleFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const availableLocales = useMemo(() => {
    const unique = new Set<string>();
    for (const v of voices) {
      if (v.locale) unique.add(v.locale);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [voices]);

  const filteredVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return voices.filter((v) => {
      if (localeFilter !== 'all' && v.locale !== localeFilter) return false;
      if (genderFilter !== 'all' && v.gender !== genderFilter) return false;
      if (q && !v.name.toLowerCase().includes(q) && !v.locale.toLowerCase().includes(q) && !v.id.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [voices, localeFilter, genderFilter, searchQuery]);

  const tempoMultiplier = (1 + ratePercent / 100).toFixed(2);

  return (
    <aside className="panel sidebar-stack" aria-label="Configurações de voz">
      <div className="panel-header">
        <h2 className="panel-title">
          <Volume2 size={15} aria-hidden="true" />
          Catálogo de Vozes
        </h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onRefreshVoices}
          disabled={loadingVoices}
          aria-label="Atualizar lista de vozes"
          title="Atualizar lista de vozes"
        >
          <RefreshCw size={13} aria-hidden="true" />
        </button>
      </div>

      {provider === 'piper' && (
        <div className="info-box">
          <strong>Piper Neural Offline:</strong> catálogo oficial completo ({voices.length} vozes gratuitas). Todas as vozes{' '}
          <strong>PT-BR/PT-PT</strong> rodam offline na sua máquina.{' '}
          <button type="button" className="inline-link-btn" onClick={onOpenPacksTab}>
            Gerenciar Pacotes de Voz
          </button>
        </div>
      )}

      {provider === 'piper-browser' && (
        <div className="info-box">
          <strong>Piper VITS no Navegador (PT-BR):</strong> síntese neural privada com voz{' '}
          <strong>Faber (PT-BR)</strong>, Edresson e Tugão direto no navegador (cache local OPFS, sem servidor).
          {modelProgress && (
            <div style={{ marginTop: 6 }}>
              <div className="tabular">{modelProgress.label}</div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${modelProgress.percent}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {provider === 'kokoro-browser' && (
        <div className="info-box">
          <strong>Kokoro-82M no Navegador (Inglês):</strong> síntese neural client-side via WebGPU/WASM (~86 MB em cache na 1ª execução, runtime ORT local). Para PT-BR, use{' '}
          <strong>Piper Neural</strong> ou <strong>Piper Navegador</strong>.
          {modelProgress && (
            <div style={{ marginTop: 6 }}>
              <div className="tabular">{modelProgress.label}</div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${modelProgress.percent}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      <div className="field-group">
        <label className="field-label" htmlFor="voice-locale-select">
          Idioma
          <span className="tabular">{filteredVoices.length} disponíveis</span>
        </label>
        <select
          id="voice-locale-select"
          className="select-input"
          value={localeFilter}
          onChange={(e) => setLocaleFilter(e.target.value)}
        >
          <option value="all">Todos os idiomas ({voices.length})</option>
          {availableLocales.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
      </div>

      <div className="field-group">
        <span className="field-label">Gênero</span>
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
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="voice-search-input">
          Pesquisar voz
        </label>
        <input
          id="voice-search-input"
          type="search"
          className="text-input"
          placeholder="Ex.: Faber, Cadu, Francisca, Heart..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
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
                    {voice.recommended && <span className="badge-recommended">Recomendada</span>}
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
                    {isInstalling ? <Loader2 size={11} aria-hidden="true" /> : <Download size={11} aria-hidden="true" />}
                    {isInstalling ? 'Baixando...' : `Instalar (${voice.sizeMb ?? 60} MB)`}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="voice-test-btn"
                    disabled={previewingVoiceId !== null}
                    onClick={() => onPreviewVoice(voice)}
                    aria-label={`Testar voz ${voice.name}`}
                  >
                    <Play size={11} aria-hidden="true" />
                    {isPreviewing ? '...' : 'Testar'}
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
          Prosódia e Saída MP3
        </h2>
        {(ratePercent !== 0 || pitchSemitones !== 0) && (
          <button
            type="button"
            className="chip-btn"
            style={{ height: 24, fontSize: 11 }}
            onClick={() => {
              onRateChange(0);
              onPitchChange(0);
            }}
            title="Restaurar velocidade 1.0x e tom 0 st"
          >
            <RotateCcw size={11} aria-hidden="true" />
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
          Tom (Pitch universal)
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
        <p className="muted-note" style={{ margin: 0 }}>
          Funciona em todos os provedores (DSP WSOLA / SSML nativo).
        </p>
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
    </aside>
  );
}
