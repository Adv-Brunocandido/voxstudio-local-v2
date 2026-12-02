import { AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HistoryStrip } from './components/HistoryStrip';
import { ProviderSettingsModal } from './components/ProviderSettingsModal';
import { ScriptEditor } from './components/ScriptEditor';
import { TopBar } from './components/TopBar';
import { VoiceSidebar } from './components/VoiceSidebar';
import { WaveformDeck } from './components/WaveformDeck';
import {
  base64ToBlob,
  CURATED_AZURE_VOICES,
  fetchAzureVoices,
  fetchHealth,
  fetchPiperVoices,
  fetchSapiVoices,
  installPiperVoice,
  OPENAI_COMPAT_VOICES,
  synthesizeAzure,
  synthesizeOpenAiCompat,
  synthesizePiper,
  synthesizeSapi,
} from './core/apiClient';
import { assembleFinalAudio } from './core/audioPipeline';
import { KOKORO_BROWSER_VOICES, synthesizeKokoroBrowser } from './core/kokoroBrowser';
import { loadSettings, saveSettings } from './core/storage';
import type {
  AzureProviderConfig,
  HistoryItem,
  OpenAiCompatConfig,
  ProviderId,
  StudioSettings,
  VoiceOption,
} from './core/types';

function readWebSpeechVoices(): VoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  return window.speechSynthesis.getVoices().map((v) => ({
    id: v.voiceURI,
    name: v.name,
    locale: v.lang || 'und',
    gender: 'Neutral',
    description: v.localService ? 'Local Browser Voice' : 'Browser Voice',
    provider: 'webspeech',
  }));
}

export function App() {
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [localBackendAvailable, setLocalBackendAvailable] = useState<boolean>(true);
  const [sapiAvailable, setSapiAvailable] = useState<boolean>(true);
  const [piperVoices, setPiperVoices] = useState<VoiceOption[]>([]);
  const [sapiVoices, setSapiVoices] = useState<VoiceOption[]>([]);
  const [azureVoices, setAzureVoices] = useState<readonly VoiceOption[]>(CURATED_AZURE_VOICES);
  const [webSpeechVoices, setWebSpeechVoices] = useState<VoiceOption[]>(() => readWebSpeechVoices());

  const [loadingVoices, setLoadingVoices] = useState<boolean>(false);
  const [loadingAzureVoices, setLoadingAzureVoices] = useState<boolean>(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [installingVoiceId, setInstallingVoiceId] = useState<string | null>(null);
  const [kokoroProgress, setKokoroProgress] = useState<{ readonly percent: number; readonly label: string } | null>(null);

  const [scriptText, setScriptText] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);

  const abortRef = useRef<AbortController | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const historyRef = useRef<HistoryItem[]>([]);
  historyRef.current = history;

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    return () => {
      for (const item of historyRef.current) {
        URL.revokeObjectURL(item.wavUrl);
      }
      previewAudioRef.current?.pause();
    };
  }, []);

  const loadLocalCatalogs = useCallback(async (refreshSapi = false) => {
    setLoadingVoices(true);
    try {
      const health = await fetchHealth();
      setLocalBackendAvailable(true);
      setSapiAvailable(health.sapiAvailable);

      const piperRes = await fetchPiperVoices();
      setPiperVoices(piperRes.voices);

      if (health.sapiAvailable) {
        const list = await fetchSapiVoices(refreshSapi);
        setSapiVoices(list);
        setSettings((prev) => {
          const currentId = prev.selectedVoiceByProvider.sapi;
          const exists = list.some((v) => v.id === currentId);
          if (exists || list.length === 0) return prev;
          const preferred = list.find((v) => v.locale.toLowerCase().startsWith('pt')) ?? list[0];
          if (!preferred) return prev;
          return {
            ...prev,
            selectedVoiceByProvider: { ...prev.selectedVoiceByProvider, sapi: preferred.id },
          };
        });
      }
    } catch {
      // Static web hosting mode (e.g. GitHub Pages) without local Node backend
      setLocalBackendAvailable(false);
      setSapiAvailable(false);
      setSettings((prev) => {
        if (prev.provider !== 'piper' && prev.provider !== 'sapi') return prev;
        return {
          ...prev,
          provider: 'kokoro-browser',
          selectedVoiceByProvider: {
            ...prev.selectedVoiceByProvider,
            'kokoro-browser': prev.selectedVoiceByProvider['kokoro-browser'] || 'pf_dora',
          },
        };
      });
    } finally {
      setLoadingVoices(false);
    }
  }, []);

  useEffect(() => {
    void loadLocalCatalogs(false);
  }, [loadLocalCatalogs]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const sync = (): void => {
      const list = readWebSpeechVoices();
      setWebSpeechVoices(list);
      setSettings((prev) => {
        if (prev.selectedVoiceByProvider.webspeech || list.length === 0) return prev;
        const pt = list.find((v) => v.locale.toLowerCase().startsWith('pt')) ?? list[0];
        if (!pt) return prev;
        return {
          ...prev,
          selectedVoiceByProvider: { ...prev.selectedVoiceByProvider, webspeech: pt.id },
        };
      });
    };
    sync();
    window.speechSynthesis.addEventListener('voiceschanged', sync);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', sync);
  }, []);

  const activeVoices = useMemo<readonly VoiceOption[]>(() => {
    switch (settings.provider) {
      case 'piper':
        return piperVoices;
      case 'kokoro-browser':
        return KOKORO_BROWSER_VOICES;
      case 'sapi':
        return sapiVoices;
      case 'azure':
        return azureVoices;
      case 'openai-compat':
        return OPENAI_COMPAT_VOICES;
      case 'webspeech':
        return webSpeechVoices;
    }
  }, [settings.provider, piperVoices, sapiVoices, azureVoices, webSpeechVoices]);

  const selectedVoiceId = settings.selectedVoiceByProvider[settings.provider];
  const selectedVoice = activeVoices.find((v) => v.id === selectedVoiceId) ?? activeVoices[0] ?? null;

  const activeItem = useMemo(
    () => history.find((item) => item.id === activeHistoryId) ?? null,
    [history, activeHistoryId]
  );

  const handleSelectVoice = (voiceId: string): void => {
    setSettings((prev) => ({
      ...prev,
      selectedVoiceByProvider: {
        ...prev.selectedVoiceByProvider,
        [prev.provider]: voiceId,
      },
    }));
  };

  const handleProviderChange = (provider: ProviderId): void => {
    setErrorBanner(null);
    setSettings((prev) => ({ ...prev, provider }));
  };

  const handleInstallPiperVoice = async (voiceId: string): Promise<void> => {
    setErrorBanner(null);
    setInstallingVoiceId(voiceId);
    try {
      const res = await installPiperVoice(voiceId);
      setPiperVoices(res.voices);
      setSettings((prev) => ({
        ...prev,
        selectedVoiceByProvider: { ...prev.selectedVoiceByProvider, piper: voiceId },
      }));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Falha ao instalar voz Piper.');
    } finally {
      setInstallingVoiceId(null);
    }
  };

  const handleRefreshVoices = (): void => {
    if (settings.provider === 'piper' || settings.provider === 'sapi') {
      void loadLocalCatalogs(settings.provider === 'sapi');
    } else if (settings.provider === 'azure') {
      if (!settings.azure.key.trim()) {
        setSettingsModalOpen(true);
        return;
      }
      void handleLoadAzureVoices(settings.azure.key, settings.azure.region);
    } else if (settings.provider === 'webspeech') {
      setWebSpeechVoices(readWebSpeechVoices());
    }
  };

  const handleLoadAzureVoices = async (key: string, region: string): Promise<void> => {
    setLoadingAzureVoices(true);
    try {
      const list = await fetchAzureVoices(key, region, localBackendAvailable);
      if (list.length > 0) {
        setAzureVoices(list);
      }
    } finally {
      setLoadingAzureVoices(false);
    }
  };

  const handleSpeakLive = (overrideText?: string, overrideVoiceId?: string): void => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorBanner('Web Speech API não está disponível neste navegador.');
      return;
    }
    const cleanText = (overrideText ?? scriptText).replace(/\[(?:pausa|pause|break)\s*:[^\]]+\]/gi, ' ').trim();
    if (!cleanText) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const targetId = overrideVoiceId ?? selectedVoice?.id;
    const match = window.speechSynthesis.getVoices().find((v) => v.voiceURI === targetId || v.name === targetId);
    if (match) {
      utterance.voice = match;
      utterance.lang = match.lang;
    } else {
      utterance.lang = 'pt-BR';
    }
    utterance.rate = Math.max(0.5, Math.min(2.0, 1 + settings.ratePercent / 100));
    utterance.pitch = Math.max(0.5, Math.min(2.0, 1 + settings.pitchPercent / 100));
    window.speechSynthesis.speak(utterance);
  };

  const handlePreviewVoice = async (voice: VoiceOption): Promise<void> => {
    setErrorBanner(null);
    const sample = voice.locale.toLowerCase().startsWith('pt')
      ? 'Olá! Esta é uma amostra da voz selecionada no VoxStudio Local dois ponto zero.'
      : 'Hello! This is a voice preview from VoxStudio Local two point zero.';

    if (voice.provider === 'webspeech') {
      handleSpeakLive(sample, voice.id);
      return;
    }

    setPreviewingVoiceId(voice.id);
    try {
      previewAudioRef.current?.pause();
      let blob: Blob;

      if (voice.provider === 'piper') {
        if (voice.installed === false) {
          setInstallingVoiceId(voice.id);
          try {
            const installedRes = await installPiperVoice(voice.id);
            setPiperVoices(installedRes.voices);
          } finally {
            setInstallingVoiceId(null);
          }
        }
        const res = await synthesizePiper({ text: sample, voice: voice.id, ratePercent: settings.ratePercent });
        blob = base64ToBlob(res.audioBase64, res.mimeType);
      } else if (voice.provider === 'kokoro-browser') {
        const speed = Math.max(0.5, Math.min(2.0, 1 + settings.ratePercent / 100));
        blob = await synthesizeKokoroBrowser(sample, voice.id, speed, (percent, label) => {
          setKokoroProgress({ percent, label });
        });
        setKokoroProgress(null);
      } else if (voice.provider === 'sapi') {
        const res = await synthesizeSapi({ text: sample, voice: voice.id, ratePercent: settings.ratePercent });
        blob = base64ToBlob(res.audioBase64, res.mimeType);
      } else if (voice.provider === 'azure') {
        if (!settings.azure.key.trim()) {
          setSettingsModalOpen(true);
          return;
        }
        const res = await synthesizeAzure(
          {
            key: settings.azure.key,
            region: settings.azure.region,
            text: sample,
            voice: voice.id,
            ratePercent: settings.ratePercent,
            pitchPercent: settings.pitchPercent,
          },
          undefined,
          localBackendAvailable
        );
        blob = base64ToBlob(res.audioBase64, res.mimeType);
      } else {
        const res = await synthesizeOpenAiCompat(
          {
            baseUrl: settings.openaiCompat.baseUrl,
            apiKey: settings.openaiCompat.apiKey,
            model: settings.openaiCompat.model,
            voice: voice.id,
            text: sample,
            speed: Math.max(0.5, Math.min(2.0, 1 + settings.ratePercent / 100)),
          },
          undefined,
          localBackendAvailable
        );
        blob = base64ToBlob(res.audioBase64, res.mimeType);
      }

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (err) {
      setKokoroProgress(null);
      setErrorBanner(err instanceof Error ? err.message : 'Falha na pré-visualização da voz.');
    } finally {
      setPreviewingVoiceId(null);
    }
  };

  const handleGenerate = async (): Promise<void> => {
    setErrorBanner(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setIsGenerating(true);
    setProgressLabel('Preparando segmentos de áudio...');

    try {
      const voiceId = selectedVoice?.id ?? '';
      if (settings.provider === 'piper' && selectedVoice?.installed === false) {
        setProgressLabel('Baixando voz neural Piper na 1ª utilização...');
        setInstallingVoiceId(voiceId);
        try {
          const installedRes = await installPiperVoice(voiceId);
          setPiperVoices(installedRes.voices);
        } finally {
          setInstallingVoiceId(null);
        }
      }
      const result = await assembleFinalAudio(
        scriptText,
        settings.provider,
        voiceId,
        settings,
        controller.signal,
        (prog) => {
          setProgressLabel(prog.label);
          if (prog.modelProgressPercent !== undefined) {
            setKokoroProgress({ percent: prog.modelProgressPercent, label: prog.label });
          }
        },
        localBackendAvailable
      );

      setKokoroProgress(null);
      const newId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const cleanPreview = scriptText.replace(/\s+/g, ' ').trim().slice(0, 72) || 'Áudio sintetizado';
      const createdAt = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const newItem: HistoryItem = {
        id: newId,
        createdAt,
        provider: settings.provider,
        voiceName: selectedVoice?.name ?? (voiceId || settings.provider),
        previewText: cleanPreview,
        durationMs: result.durationMs,
        wavUrl: result.wavUrl,
        wavBlob: result.wavBlob,
        srt: result.srt,
        vtt: result.vtt,
        cues: result.cues,
      };

      setHistory((prev) => [newItem, ...prev]);
      setActiveHistoryId(newId);
    } catch (err) {
      setKokoroProgress(null);
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorBanner('Síntese cancelada.');
      } else {
        setErrorBanner(err instanceof Error ? err.message : 'Erro inesperado durante a síntese.');
      }
    } finally {
      setIsGenerating(false);
      setProgressLabel(null);
      abortRef.current = null;
    }
  };

  const handleCancel = (): void => {
    abortRef.current?.abort();
  };

  const handleRemoveHistory = (id: string): void => {
    setHistory((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.wavUrl);
      const next = prev.filter((item) => item.id === id);
      if (activeHistoryId === id) {
        setActiveHistoryId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleSaveProviders = (nextAzure: AzureProviderConfig, nextOpenAi: OpenAiCompatConfig): void => {
    setSettings((prev) => ({
      ...prev,
      azure: nextAzure,
      openaiCompat: nextOpenAi,
      selectedVoiceByProvider: {
        ...prev.selectedVoiceByProvider,
        'openai-compat': nextOpenAi.voice,
      },
    }));
  };

  return (
    <div className="app-shell">
      <TopBar
        provider={settings.provider}
        theme={settings.theme}
        sapiAvailable={sapiAvailable}
        localBackendAvailable={localBackendAvailable}
        onProviderChange={handleProviderChange}
        onToggleTheme={() =>
          setSettings((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))
        }
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      <main className="workspace-grid">
        <VoiceSidebar
          provider={settings.provider}
          voices={activeVoices}
          selectedVoiceId={selectedVoice?.id ?? ''}
          ratePercent={settings.ratePercent}
          pitchPercent={settings.pitchPercent}
          autoPlay={settings.autoPlay}
          loadingVoices={loadingVoices}
          previewingVoiceId={previewingVoiceId}
          installingVoiceId={installingVoiceId}
          kokoroProgress={kokoroProgress}
          onSelectVoice={handleSelectVoice}
          onPreviewVoice={(v) => void handlePreviewVoice(v)}
          onInstallVoice={(id) => void handleInstallPiperVoice(id)}
          onRefreshVoices={handleRefreshVoices}
          onRateChange={(ratePercent) => setSettings((prev) => ({ ...prev, ratePercent }))}
          onPitchChange={(pitchPercent) => setSettings((prev) => ({ ...prev, pitchPercent }))}
          onAutoPlayChange={(autoPlay) => setSettings((prev) => ({ ...prev, autoPlay }))}
        />

        <div className="studio-main">
          {errorBanner && (
            <div className="status-banner is-error" role="alert">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} aria-hidden="true" />
                {errorBanner}
              </span>
              <button type="button" className="icon-btn" onClick={() => setErrorBanner(null)} aria-label="Fechar aviso">
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}

          <ScriptEditor
            text={scriptText}
            provider={settings.provider}
            isGenerating={isGenerating}
            progressLabel={progressLabel}
            canGenerate={scriptText.trim().length > 0}
            onChangeText={setScriptText}
            onGenerate={() => void handleGenerate()}
            onCancel={handleCancel}
            onSpeakLive={() => handleSpeakLive()}
          />

          <WaveformDeck item={activeItem} theme={settings.theme} autoPlay={settings.autoPlay} />

          <HistoryStrip
            items={history}
            activeId={activeHistoryId}
            onSelect={setActiveHistoryId}
            onRemove={handleRemoveHistory}
          />
        </div>
      </main>

      <ProviderSettingsModal
        isOpen={settingsModalOpen}
        azure={settings.azure}
        openaiCompat={settings.openaiCompat}
        loadingAzureVoices={loadingAzureVoices}
        onClose={() => setSettingsModalOpen(false)}
        onSave={handleSaveProviders}
        onLoadAzureVoices={handleLoadAzureVoices}
      />
    </div>
  );
}
export default App;
