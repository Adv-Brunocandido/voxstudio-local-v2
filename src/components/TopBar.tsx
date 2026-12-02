import { AudioWaveform, Moon, Settings2, ShieldCheck, Sun } from 'lucide-react';
import type { ProviderId, ThemeMode } from '../core/types';

interface TopBarProps {
  readonly provider: ProviderId;
  readonly theme: ThemeMode;
  readonly sapiAvailable: boolean;
  readonly localBackendAvailable: boolean;
  readonly onProviderChange: (provider: ProviderId) => void;
  readonly onToggleTheme: () => void;
  readonly onOpenSettings: () => void;
}

const PROVIDERS: readonly { readonly id: ProviderId; readonly label: string }[] = [
  { id: 'piper', label: 'Piper Neural' },
  { id: 'kokoro-browser', label: 'Kokoro Navegador' },
  { id: 'sapi', label: 'SAPI Local' },
  { id: 'azure', label: 'Azure BYOK' },
  { id: 'openai-compat', label: 'OpenAI / Kokoro API' },
  { id: 'webspeech', label: 'Web Speech' },
];

export function TopBar({
  provider,
  theme,
  sapiAvailable,
  localBackendAvailable,
  onProviderChange,
  onToggleTheme,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <AudioWaveform size={18} />
        </div>
        <div>
          <h1 className="brand-title">
            VoxStudio Local
            <span className="version-pill">v2.0</span>
          </h1>
          <p className="brand-subtitle">Vozes neurais PT-BR offline + WAV/SRT privado</p>
        </div>
      </div>

      <nav className="provider-segmented" aria-label="Provedor de síntese de voz">
        {PROVIDERS.map((item) => {
          const disabledLocal = !localBackendAvailable && (item.id === 'piper' || item.id === 'sapi');
          const disabledSapi = item.id === 'sapi' && !sapiAvailable;
          const disabled = disabledLocal || disabledSapi;
          const active = provider === item.id;
          const title = disabledLocal
            ? 'Disponível no modo local (npm start). Na web, use Kokoro Navegador, Azure BYOK ou Web Speech.'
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

      <div className="topbar-actions">
        <span
          className="privacy-pill"
          title="Zero scripts externos de rastreamento, zero anúncios"
        >
          <ShieldCheck size={14} aria-hidden="true" />
          {localBackendAvailable ? '0 Trackers · Local' : 'Modo Web · Kokoro Neural'}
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
    </header>
  );
}
