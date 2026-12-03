import {
  AudioWaveform,
  BookOpen,
  BookOpenText,
  Mic,
  Moon,
  PackageCheck,
  Settings2,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { AppTab, ProviderId, ThemeMode } from '../core/types';

interface TopBarProps {
  readonly activeTab: AppTab;
  readonly provider: ProviderId;
  readonly theme: ThemeMode;
  readonly sapiAvailable: boolean;
  readonly localBackendAvailable: boolean;
  readonly onTabChange: (tab: AppTab) => void;
  readonly onProviderChange: (provider: ProviderId) => void;
  readonly onToggleTheme: () => void;
  readonly onOpenSettings: () => void;
}

const APP_TABS: readonly { readonly id: AppTab; readonly label: string }[] = [
  { id: 'studio', label: 'Estúdio' },
  { id: 'reader', label: 'Leitor' },
  { id: 'lexicon', label: 'Dicionário' },
  { id: 'packs', label: 'Pacotes de Voz' },
];

const PROVIDERS: readonly { readonly id: ProviderId; readonly label: string }[] = [
  { id: 'piper', label: 'Piper Neural' },
  { id: 'piper-browser', label: 'Piper Navegador' },
  { id: 'kokoro-browser', label: 'Kokoro Navegador' },
  { id: 'sapi', label: 'SAPI Local' },
  { id: 'azure', label: 'Azure BYOK' },
  { id: 'openai-compat', label: 'OpenAI / Kokoro API' },
  { id: 'webspeech', label: 'Web Speech' },
];

export function TopBar({
  activeTab,
  provider,
  theme,
  sapiAvailable,
  localBackendAvailable,
  onTabChange,
  onProviderChange,
  onToggleTheme,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="topbar-wrap">
      <div className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <AudioWaveform size={18} />
          </div>
          <div>
            <h1 className="brand-title">
              VoxStudio Local
              <span className="version-pill">v2.1</span>
            </h1>
            <p className="brand-subtitle">Vozes neurais PT-BR + Leitor contínuo + Dicionário + MP3/WAV/SRT</p>
          </div>
        </div>

        <nav className="app-tabs-bar" aria-label="Modos do VoxStudio">
          {APP_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`app-tab-btn${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onTabChange(tab.id)}
              >
                {tab.id === 'studio' && <Mic size={14} aria-hidden="true" />}
                {tab.id === 'reader' && <BookOpenText size={14} aria-hidden="true" />}
                {tab.id === 'lexicon' && <BookOpen size={14} aria-hidden="true" />}
                {tab.id === 'packs' && <PackageCheck size={14} aria-hidden="true" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="topbar-actions">
          <span
            className="privacy-pill"
            title="Zero scripts externos de rastreamento, zero anúncios"
          >
            <ShieldCheck size={14} aria-hidden="true" />
            {localBackendAvailable ? '0 Trackers · Local' : 'Modo Web · Piper/Kokoro'}
          </span>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="Configurar provedores"
          >
            <Settings2 size={15} aria-hidden="true" />
            <span>Provedores</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
            title={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          >
            {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {(activeTab === 'studio' || activeTab === 'reader') && (
        <div className="provider-strip">
          <nav className="provider-segmented" aria-label="Provedor de síntese de voz">
            {PROVIDERS.map((item) => {
              const disabledLocal = !localBackendAvailable && (item.id === 'piper' || item.id === 'sapi');
              const disabledSapi = item.id === 'sapi' && !sapiAvailable;
              const disabled = disabledLocal || disabledSapi;
              const active = provider === item.id;
              const title = disabledLocal
                ? 'Disponível no modo local (npm start). Na web, use Piper Navegador, Kokoro Navegador, Azure BYOK ou Web Speech.'
                : disabledSapi
                  ? 'SAPI disponível apenas em host Windows'
                  : undefined;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`segmented-btn${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  disabled={disabled}
                  title={title}
                  onClick={() => onProviderChange(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
