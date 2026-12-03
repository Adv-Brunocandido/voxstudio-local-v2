import {
  AudioWaveform,
  BookOpen,
  BookOpenText,
  Mic,
  Moon,
  PackageCheck,
  Settings2,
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
  { id: 'packs', label: 'Pacotes' },
];

const PROVIDERS: readonly { readonly id: ProviderId; readonly label: string; readonly localOnly?: boolean }[] = [
  { id: 'piper', label: 'Piper Neural (Local Offline)', localOnly: true },
  { id: 'piper-browser', label: 'Piper Navegador (PT-BR Web)' },
  { id: 'azure', label: 'Azure F0 (Francisca / Antonio)' },
  { id: 'sapi', label: 'SAPI Windows (Local)', localOnly: true },
  { id: 'kokoro-browser', label: 'Kokoro Navegador (Inglês)' },
  { id: 'openai-compat', label: 'OpenAI / Kokoro API' },
  { id: 'webspeech', label: 'Web Speech (Navegador)' },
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
            <AudioWaveform size={20} />
          </div>
          <div>
            <h1 className="brand-title">
              VoxStudio Local <span className="version-pill">v2.2</span>
            </h1>
            <p className="brand-subtitle">
              {localBackendAvailable ? 'Modo Local Rápido · MP3/WAV' : 'Modo Web · MP3/WAV'}
            </p>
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
                {tab.id === 'studio' && <Mic size={16} aria-hidden="true" />}
                {tab.id === 'reader' && <BookOpenText size={16} aria-hidden="true" />}
                {tab.id === 'lexicon' && <BookOpen size={16} aria-hidden="true" />}
                {tab.id === 'packs' && <PackageCheck size={16} aria-hidden="true" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="topbar-actions">
          <div className="provider-select-wrap">
            <label htmlFor="topbar-provider-select" className="sr-only">
              Motor de voz
            </label>
            <select
              id="topbar-provider-select"
              className="select-input provider-select"
              value={provider}
              onChange={(e) => onProviderChange(e.target.value as ProviderId)}
              aria-label="Selecionar motor de voz"
            >
              {PROVIDERS.map((item) => {
                const disabledLocal = Boolean(item.localOnly && !localBackendAvailable);
                const disabledSapi = item.id === 'sapi' && !sapiAvailable;
                const disabled = disabledLocal || disabledSapi;
                return (
                  <option key={item.id} value={item.id} disabled={disabled}>
                    {item.label}
                    {disabled ? ' (somente app local)' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="Configurar provedores e chave Azure F0"
            title="Configurar Azure F0 (Francisca/Antonio) e OpenAI/Kokoro API"
          >
            <Settings2 size={16} aria-hidden="true" />
            <span>Chaves / API</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
            title={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
          >
            {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
