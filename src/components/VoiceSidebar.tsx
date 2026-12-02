import { Download, Loader2, Play, RefreshCw, Sliders, Volume2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { GenderFilter, ProviderId, VoiceOption } from '../core/types';

interface VoiceSidebarProps {
  readonly provider: ProviderId;
  readonly voices: readonly VoiceOption[];
  readonly selectedVoiceId: string;
  readonly ratePercent: number;
  readonly pitchPercent: number;
  readonly autoPlay: boolean;
  readonly loadingVoices: boolean;
  readonly previewingVoiceId: string | null;
  readonly installingVoiceId: string | null;
  readonly kokoroProgress: { readonly percent: number; readonly label: string } | null;
  readonly onSelectVoice: (voiceId: string) => void;
  readonly onPreviewVoice: (voice: VoiceOption) => void;
  readonly onInstallVoice: (voiceId: string) => void;
  readonly onRefreshVoices: () => void;
  readonly onRateChange: (value: number) => void;
  readonly onPitchChange: (value: number) => void;
  readonly onAutoPlayChange: (checked: boolean) => void;
}

export function VoiceSidebar({
  provider,
  voices,
  selectedVoiceId,
  ratePercent,
  pitchPercent,
  autoPlay,
  loadingVoices,
  previewingVoiceId,
  installingVoiceId,
  kokoroProgress,
  onSelectVoice,
  onPreviewVoice,
  onInstallVoice,
  onRefreshVoices,
  onRateChange,
  onPitchChange,
  onAutoPlayChange,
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
      if (q && !v.name.toLowerCase().includes(q) && !v.locale.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [voices, localeFilter, genderFilter, searchQuery]);

  const supportsPitch = provider === 'azure' || provider === 'webspeech';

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
          <strong>Piper Neural Offline:</strong> vozes VITS rodando localmente na sua máquina. A voz{' '}
          <strong>Faber (PT-BR)</strong> já vem pronta; outras vozes são instaladas com 1 clique.
        </div>
      )}

      {provider === 'kokoro-browser' && (
        <div className="info-box">
          <strong>Kokoro-82M no Navegador:</strong> síntese neural 100% client-side via WebGPU/WASM (~86 MB em cache na 1ª execução, vozes PT-BR Dora, Alex e Santa).
          {kokoroProgress && (
            <div style={{ marginTop: 6 }}>
              <div className="tabular">{kokoroProgress.label}</div>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-fill" style={{ width: `${kokoroProgress.percent}%` }} />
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
          placeholder="Ex.: Faber, Cadu, Dora, Francisca..."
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
          filteredVoices.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPreviewing = previewingVoiceId === voice.id;
            const isInstalling = installingVoiceId === voice.id;
            const needsInstall = provider === 'piper' && voice.installed === false;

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
          Prosódia e Saída
        </h2>
      </div>

      <div className="range-row">
        <label className="field-label" htmlFor="rate-range">
          Velocidade
          <span className="tabular">{ratePercent > 0 ? `+${ratePercent}%` : `${ratePercent}%`}</span>
        </label>
        <input
          id="rate-range"
          type="range"
          className="range-slider"
          min={-50}
          max={50}
          step={5}
          value={ratePercent}
          onChange={(e) => onRateChange(Number(e.target.value))}
        />
      </div>

      <div className="range-row">
        <label className="field-label" htmlFor="pitch-range">
          Tom (Pitch)
          <span className="tabular">
            {supportsPitch ? (pitchPercent > 0 ? `+${pitchPercent}%` : `${pitchPercent}%`) : 'N/A'}
          </span>
        </label>
        <input
          id="pitch-range"
          type="range"
          className="range-slider"
          min={-50}
          max={50}
          step={5}
          value={pitchPercent}
          disabled={!supportsPitch}
          onChange={(e) => onPitchChange(Number(e.target.value))}
        />
        {!supportsPitch && (
          <p className="muted-note">
            Ajuste de tom nativo disponível nos provedores Azure BYOK e Web Speech.
          </p>
        )}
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
