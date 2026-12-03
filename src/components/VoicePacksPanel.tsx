import {
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  PackageCheck,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ProviderId, VoiceOption } from '../core/types';

interface VoicePacksPanelProps {
  readonly localBackendAvailable: boolean;
  readonly piperVoices: readonly VoiceOption[];
  readonly browserPiperVoices: readonly VoiceOption[];
  readonly installedDiskMb: number;
  readonly installingVoiceId: string | null;
  readonly installProgress: { readonly percent: number; readonly stage: string } | null;
  readonly refreshing: boolean;
  readonly onInstallLocalVoice: (voiceId: string) => Promise<void>;
  readonly onRemoveLocalVoice: (voiceId: string) => Promise<void>;
  readonly onInstallAllPtLocal: () => Promise<void>;
  readonly onRefreshCatalog: () => Promise<void>;
  readonly onInstallBrowserVoice: (voiceId: string) => Promise<void>;
  readonly onRemoveBrowserVoice: (voiceId: string) => Promise<void>;
  readonly onSelectAndUseVoice: (provider: ProviderId, voiceId: string) => void;
}

export function VoicePacksPanel({
  localBackendAvailable,
  piperVoices,
  browserPiperVoices,
  installedDiskMb,
  installingVoiceId,
  installProgress,
  refreshing,
  onInstallLocalVoice,
  onRemoveLocalVoice,
  onInstallAllPtLocal,
  onRefreshCatalog,
  onInstallBrowserVoice,
  onRemoveBrowserVoice,
  onSelectAndUseVoice,
}: VoicePacksPanelProps) {
  const [localeFilter, setLocaleFilter] = useState<string>('all');
  const [qualityFilter, setQualityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'installed' | 'available'>('all');
  const [search, setSearch] = useState('');

  const activeSourceVoices = localBackendAvailable ? piperVoices : browserPiperVoices;
  const targetProvider: ProviderId = localBackendAvailable ? 'piper' : 'piper-browser';

  const locales = useMemo(() => {
    const set = new Set<string>();
    for (const v of activeSourceVoices) {
      if (v.locale) set.add(v.locale);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeSourceVoices]);

  const qualities = useMemo(() => {
    const set = new Set<string>();
    for (const v of activeSourceVoices) {
      if (v.quality) set.add(v.quality);
    }
    return Array.from(set).sort();
  }, [activeSourceVoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSourceVoices.filter((v) => {
      if (localeFilter === 'pt-all') {
        if (!v.locale.toLowerCase().startsWith('pt')) return false;
      } else if (localeFilter !== 'all' && v.locale !== localeFilter) {
        return false;
      }
      if (qualityFilter !== 'all' && v.quality !== qualityFilter) return false;
      if (statusFilter === 'installed' && !v.installed) return false;
      if (statusFilter === 'available' && v.installed) return false;
      if (
        q &&
        !v.name.toLowerCase().includes(q) &&
        !v.id.toLowerCase().includes(q) &&
        !v.locale.toLowerCase().includes(q) &&
        !(v.languageName ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeSourceVoices, localeFilter, qualityFilter, statusFilter, search]);

  const installedCount = useMemo(
    () => activeSourceVoices.filter((v) => v.installed).length,
    [activeSourceVoices]
  );

  const pendingPtCount = useMemo(
    () => piperVoices.filter((v) => v.locale.toLowerCase().startsWith('pt') && !v.installed).length,
    [piperVoices]
  );

  return (
    <div className="subview-stack">
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              <PackageCheck size={16} aria-hidden="true" />
              Pacotes de Vozes Gratuitas (Catálogo Oficial Piper ONNX)
            </h2>
            <p className="muted-note" style={{ marginTop: 4 }}>
              {localBackendAvailable
                ? `${activeSourceVoices.length} vozes neurais oficiais gratuitas (rhasspy/piper-voices) disponíveis offline na sua máquina.`
                : 'Modo Web: pacotes armazenados em cache local OPFS do navegador via Piper Navegador. Para acessar todos os 190+ pacotes offline, abra o servidor local.'}
            </p>
          </div>

          <div className="chip-row">
            <span className="privacy-pill tabular">
              <HardDrive size={13} aria-hidden="true" />
              {installedCount} instaladas
              {localBackendAvailable ? ` · ${installedDiskMb.toFixed(1)} MB` : ' no navegador'}
            </span>

            {localBackendAvailable && (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pendingPtCount === 0 || installingVoiceId !== null}
                  onClick={() => void onInstallAllPtLocal()}
                >
                  <Download size={13} aria-hidden="true" />
                  {pendingPtCount === 0
                    ? 'Todas PT-BR/PT-PT instaladas'
                    : `Instalar todas PT-BR/PT-PT (${pendingPtCount})`}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={refreshing}
                  onClick={() => void onRefreshCatalog()}
                  title="Atualizar catálogo oficial HuggingFace"
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {installingVoiceId && installProgress && (
          <div className="info-box" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <strong>Baixando {installingVoiceId}...</strong>
              <span className="tabular">{installProgress.stage}</span>
            </div>
            <div className="progress-track" aria-hidden="true">
              <div className="progress-fill" style={{ width: `${installProgress.percent}%` }} />
            </div>
          </div>
        )}

        <div className="packs-filters">
          <div className="field-group">
            <label className="field-label" htmlFor="packs-locale-filter">
              Idioma
            </label>
            <select
              id="packs-locale-filter"
              className="select-input"
              value={localeFilter}
              onChange={(e) => setLocaleFilter(e.target.value)}
            >
              <option value="all">Todos ({activeSourceVoices.length})</option>
              <option value="pt-all">Todo Português (PT-BR + PT-PT)</option>
              {locales.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="packs-quality-filter">
              Qualidade
            </label>
            <select
              id="packs-quality-filter"
              className="select-input"
              value={qualityFilter}
              onChange={(e) => setQualityFilter(e.target.value)}
            >
              <option value="all">Todas</option>
              {qualities.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="packs-status-filter">
              Status
            </label>
            <select
              id="packs-status-filter"
              className="select-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'installed' | 'available')}
            >
              <option value="all">Todas</option>
              <option value="installed">Instaladas ({installedCount})</option>
              <option value="available">Disponíveis para download</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="packs-search-input">
              Pesquisar pacote
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Search size={14} aria-hidden="true" />
              <input
                id="packs-search-input"
                type="search"
                className="text-input"
                placeholder="Faber, Amy, Thorsten, pt-BR, es-ES..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Resultados ({filtered.length})</h3>
        </div>

        <div className="packs-grid">
          {filtered.length === 0 ? (
            <p className="muted-note">Nenhum pacote de voz encontrado com os filtros selecionados.</p>
          ) : (
            filtered.slice(0, 120).map((voice) => {
              const isBusy = installingVoiceId === voice.id;
              return (
                <article key={voice.id} className={`pack-card${voice.installed ? ' is-installed' : ''}`}>
                  <div className="pack-card-head">
                    <div>
                      <h4 className="pack-name">{voice.name}</h4>
                      <span className="voice-meta">
                        {voice.locale} · {voice.quality ?? 'medium'}
                        {voice.sizeMb ? ` · ${voice.sizeMb} MB` : ''}
                        {voice.numSpeakers && voice.numSpeakers > 1 ? ` · ${voice.numSpeakers} locutores` : ''}
                      </span>
                    </div>
                    {voice.installed && (
                      <span className="badge-recommended">
                        <CheckCircle2 size={11} aria-hidden="true" /> Pronto
                      </span>
                    )}
                  </div>

                  <p className="muted-note" style={{ margin: 0 }}>
                    {voice.description}
                  </p>

                  <div className="action-row" style={{ marginTop: 'auto', paddingTop: 6 }}>
                    {voice.installed ? (
                      <>
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ height: 30, fontSize: 12 }}
                          onClick={() => onSelectAndUseVoice(targetProvider, voice.id)}
                        >
                          Usar no Estúdio
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ height: 30 }}
                          onClick={() =>
                            void (localBackendAvailable
                              ? onRemoveLocalVoice(voice.id)
                              : onRemoveBrowserVoice(voice.id))
                          }
                          aria-label={`Remover pacote ${voice.name}`}
                          title="Remover modelo baixado"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ height: 30, fontSize: 12 }}
                        disabled={installingVoiceId !== null}
                        onClick={() =>
                          void (localBackendAvailable
                            ? onInstallLocalVoice(voice.id)
                            : onInstallBrowserVoice(voice.id))
                        }
                      >
                        {isBusy ? <Loader2 size={13} aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
                        {isBusy ? 'Baixando...' : `Instalar (${voice.sizeMb ?? 60} MB)`}
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
        {filtered.length > 120 && (
          <p className="muted-note" style={{ marginTop: 12 }}>
            Mostrando os primeiros 120 de {filtered.length} pacotes. Use o filtro de idioma ou a busca para localizar qualquer voz específica.
          </p>
        )}
      </section>
    </div>
  );
}
