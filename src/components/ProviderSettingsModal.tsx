import { KeyRound, RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AzureProviderConfig, OpenAiCompatConfig } from '../core/types';

interface ProviderSettingsModalProps {
  readonly isOpen: boolean;
  readonly azure: AzureProviderConfig;
  readonly openaiCompat: OpenAiCompatConfig;
  readonly loadingAzureVoices: boolean;
  readonly onClose: () => void;
  readonly onSave: (nextAzure: AzureProviderConfig, nextOpenAi: OpenAiCompatConfig) => void;
  readonly onLoadAzureVoices: (key: string, region: string) => Promise<void>;
}

export function ProviderSettingsModal({
  isOpen,
  azure,
  openaiCompat,
  loadingAzureVoices,
  onClose,
  onSave,
  onLoadAzureVoices,
}: ProviderSettingsModalProps) {
  const [azureKey, setAzureKey] = useState(azure.key);
  const [azureRegion, setAzureRegion] = useState(azure.region);
  const [baseUrl, setBaseUrl] = useState(openaiCompat.baseUrl);
  const [apiKey, setApiKey] = useState(openaiCompat.apiKey);
  const [model, setModel] = useState(openaiCompat.model);
  const [voice, setVoice] = useState(openaiCompat.voice);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAzureKey(azure.key);
    setAzureRegion(azure.region);
    setBaseUrl(openaiCompat.baseUrl);
    setApiKey(openaiCompat.apiKey);
    setModel(openaiCompat.model);
    setVoice(openaiCompat.voice);
    setStatusMsg(null);
  }, [isOpen, azure, openaiCompat]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = (): void => {
    onSave(
      { key: azureKey.trim(), region: azureRegion.trim().toLowerCase() || 'brazilsouth' },
      {
        baseUrl: baseUrl.trim() || 'http://127.0.0.1:8880/v1',
        apiKey: apiKey.trim(),
        model: model.trim() || 'kokoro',
        voice: voice.trim() || 'pf_dora',
      }
    );
    onClose();
  };

  const handleLoadAzure = async (): Promise<void> => {
    setStatusMsg(null);
    try {
      await onLoadAzureVoices(azureKey.trim(), azureRegion.trim().toLowerCase() || 'brazilsouth');
      setStatusMsg('Catálogo Azure carregado com sucesso.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Falha ao consultar vozes Azure.');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="provider-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <h2 id="provider-modal-title" className="panel-title">
            <KeyRound size={15} aria-hidden="true" />
            Configuração de Provedores (BYOK / Local)
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar configurações">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <p className="muted-note">
          As credenciais informadas aqui ficam armazenadas exclusivamente no <code>localStorage</code> do seu navegador e só são enviadas ao servidor local do VoxStudio quando você sintetizar áudio com o provedor correspondente.
        </p>

        <div className="modal-section">
          <strong style={{ fontSize: 13 }}>Microsoft Azure Speech (BYOK Oficial — Plano Gratuito F0)</strong>
          <div className="info-box" style={{ marginBottom: 0 }}>
            <strong>Como obter vozes Microsoft Neural grátis (500 mil caracteres/mês):</strong>
            <ol style={{ margin: '6px 0 0 18px', padding: 0 }}>
              <li>Acesse o Portal Azure (<code>portal.azure.com</code>) e crie um recurso <strong>Serviço de Fala (Speech)</strong>.</li>
              <li>Selecione o tipo de preço <strong>F0 (Gratuito)</strong> e a região (ex.: <code>brazilsouth</code>).</li>
              <li>Em <em>Chaves e Ponto de Extremidade</em>, copie a <strong>CHAVE 1</strong> e cole abaixo.</li>
              <li>Clique em <strong>Carregar Vozes da Região</strong> para liberar Francisca, Antonio, Thalita e todas as vozes neurais oficiais.</li>
            </ol>
          </div>
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="azure-key-input">
                Subscription Key
              </label>
              <input
                id="azure-key-input"
                type="password"
                className="text-input"
                placeholder="Cole sua chave Azure Speech"
                value={azureKey}
                onChange={(e) => setAzureKey(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="azure-region-input">
                Região
              </label>
              <input
                id="azure-region-input"
                type="text"
                className="text-input"
                placeholder="brazilsouth"
                value={azureRegion}
                onChange={(e) => setAzureRegion(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ height: 32, fontSize: 12 }}
              disabled={!azureKey.trim() || loadingAzureVoices}
              onClick={() => void handleLoadAzure()}
            >
              <RefreshCw size={13} aria-hidden="true" />
              {loadingAzureVoices ? 'Consultando...' : 'Carregar Vozes da Região'}
            </button>
            {statusMsg && <span className="muted-note">{statusMsg}</span>}
          </div>
        </div>

        <div className="modal-section">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <strong style={{ fontSize: 13 }}>OpenAI-Compatível / Kokoro-FastAPI</strong>
            <div className="chip-row">
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  setBaseUrl('http://127.0.0.1:8880/v1');
                  setApiKey('');
                  setModel('kokoro');
                  setVoice('pf_dora');
                }}
              >
                Kokoro Local
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  setBaseUrl('https://api.openai.com/v1');
                  setModel('gpt-4o-mini-tts');
                  setVoice('alloy');
                }}
              >
                OpenAI Oficial
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="openai-baseurl-input">
                Base URL
              </label>
              <input
                id="openai-baseurl-input"
                type="url"
                className="text-input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="openai-key-input">
                API Key (opcional local)
              </label>
              <input
                id="openai-key-input"
                type="password"
                className="text-input"
                placeholder="sk-... ou vazio para Kokoro"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="openai-model-input">
                Modelo
              </label>
              <input
                id="openai-model-input"
                type="text"
                className="text-input"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="openai-voice-input">
                Voz padrão
              </label>
              <input
                id="openai-voice-input"
                type="text"
                className="text-input"
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="action-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" onClick={handleSave}>
            Salvar Configurações
          </button>
        </div>
      </div>
    </div>
  );
}
