import { AlertCircle, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HistoryStrip } from './components/HistoryStrip';
import { LexiconPanel } from './components/LexiconPanel';
import { ProviderSettingsModal } from './components/ProviderSettingsModal';
import { ReaderPanel } from './components/ReaderPanel';
import { ScriptEditor } from './components/ScriptEditor';
import { TopBar } from './components/TopBar';
import { VoicePacksPanel } from './components/VoicePacksPanel';
import { VoiceSidebar } from './components/VoiceSidebar';
import { WaveformDeck } from './components/WaveformDeck';
import {
  CURATED_AZURE_VOICES,
  fetchAzureVoices,
  fetchHealth,
  fetchPiperInstallStatus,
  fetchPiperVoices,
  fetchSapiVoices,
  installPiperVoice,
  OPENAI_COMPAT_VOICES,
  removePiperVoice,
} from './core/apiClient';
import { assembleFinalAudio, synthesizePreviewBlob } from './core/audioPipeline';
import { KOKORO_BROWSER_VOICES } from './core/kokoroBrowser';
import { preprocessSpeechText } from './core/legalNormalizer';
import { loadLexicon, saveLexicon, type LexiconEntry } from './core/lexicon';
import {
  downloadBrowserPiperVoice,
  listBrowserPiperVoices,
  removeBrowserPiperVoice,
} from './core/piperBrowser';
import { loadSettings, saveSettings } from './core/storage';
import type {
  AppTab,
  AzureProviderConfig,
  HistoryItem,
  Mp3Bitrate,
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
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [settings, setSettings] = useState<StudioSettings>(() => loadSettings());
  const [lexicon, setLexicon] = useState<LexiconEntry[]>(() => loadLexicon());

  const [localBackendAvailable, setLocalBackendAvailable] = useState<boolean>(true);
  const [sapiAvailable, setSapiAvailable] = useState<boolean>(true);
  const [piperVoices, setPiperVoices] = useState<VoiceOption[]>([]);
  const [installedDiskMb, setInstalledDiskMb] = useState<number>(0);
  const [browserPiperVoices, setBrowserPiperVoices] = useState<VoiceOption[]>([]);
  const [sapiVoices, setSapiVoices] = useState<VoiceOption[]>([]);
  const [azureVoices, setAzureVoices] = useState<readonly VoiceOption[]>(CURATED_AZURE_VOICES);
  const [webSpeechVoices, setWebSpeechVoices] = useState<VoiceOption[]>(() => readWebSpeechVoices());

  const [loadingVoices, setLoadingVoices] = useState<boolean>(false);
  const [loadingAzureVoices, setLoadingAzureVoices] = useState<boolean>(false);
  const [refreshingPacks, setRefreshingPacks] = useState<boolean>(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [installingVoiceId, setInstallingVoiceId] = useState<string | null>(null);
  const [packInstallProgress, setPackInstallProgress] = useState<{ readonly percent: number; readonly stage: string } | null>(null);
  const [modelProgress, setModelProgress] = useState<{ readonly percent: number; readonly label: string } | null>(null);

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
    saveLexicon(lexicon);
  }, [lexicon]);

  useEffect(() => {
    return () => {
      for (const item of historyRef.current) {
        URL.revokeObjectURL(item.wavUrl);
        URL.revokeObjectURL(item.mp3Url);
      }
      previewAudioRef.current?.pause();
    };
  }, []);

  const refreshBrowserPiperList = useCallback(async () => {
    const list = await listBrowserPiperVoices();
    setBrowserPiperVoices(list);
  }, []);

  const loadLocalCatalogs = useCallback(async (refreshSapi = false, refreshPiperCatalog = false) => {
    setLoadingVoices(true);
    try {
      const health = await fetchHealth();
      setLocalBackendAvailable(true);
      setSapiAvailable(health.sapiAvailable);

      const piperRes = await fetchPiperVoices(refreshPiperCatalog);
      setPiperVoices(piperRes.voices);
      setInstalledDiskMb(piperRes.installedDiskMb ?? 0);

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
      // Static web hosting mode (GitHub Pages) without local Node backend:
      // default automatically to Piper Navegador (PT-BR Faber)
      setLocalBackendAvailable(false);
      setSapiAvailable(false);
      setSettings((prev) => {
        if (prev.provider !== 'piper' && prev.provider !== 'sapi') return prev;
        return {
          ...prev,
          provider: 'piper-browser',
          selectedVoiceByProvider: {
            ...prev.selectedVoiceByProvider,
            'piper-browser': prev.selectedVoiceByProvider['piper-browser'] || 'pt_BR-faber-medium',
          },
        };
      });
    } finally {
      setLoadingVoices(false);
    }
  }, []);

  useEffect(() => {
    void loadLocalCatalogs(false, false);
    void refreshBrowserPiperList();
  }, [loadLocalCatalogs, refreshBrowserPiperList]);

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
      case 'piper-browser':
        return browserPiperVoices;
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
  }, [settings.provider, piperVoices, browserPiperVoices, sapiVoices, azureVoices, webSpeechVoices]);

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

  const handleInstallLocalPiperVoice = async (voiceId: string): Promise<void> => {
    setErrorBanner(null);
    setInstallingVoiceId(voiceId);
    setPackInstallProgress({ percent: 8, stage: 'Iniciando download...' });
    const poll = window.setInterval(() => {
      void fetchPiperInstallStatus()
        .then((st) => {
          const item = st.active.find((a) => a.voiceId === voiceId);
          if (item) setPackInstallProgress({ percent: item.percent, stage: item.stage });
        })
        .catch(() => {});
    }, 600);
    try {
      const res = await installPiperVoice(voiceId);
      setPiperVoices(res.voices);
      setInstalledDiskMb(res.installedDiskMb ?? 0);
      setSettings((prev) => ({
        ...prev,
        selectedVoiceByProvider: { ...prev.selectedVoiceByProvider, piper: voiceId },
      }));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Falha ao instalar voz Piper.');
    } finally {
      window.clearInterval(poll);
      setInstallingVoiceId(null);
      setPackInstallProgress(null);
    }
  };

  const handleRemoveLocalPiperVoice = async (voiceId: string): Promise<void> => {
    setErrorBanner(null);
    try {
      const res = await removePiperVoice(voiceId);
      setPiperVoices(res.voices);
      setInstalledDiskMb(res.installedDiskMb ?? 0);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Falha ao remover voz Piper.');
    }
  };

  const handleInstallAllPtLocal = async (): Promise<void> => {
    const pending = piperVoices.filter((v) => v.locale.toLowerCase().startsWith('pt') && !v.installed);
    for (const v of pending) {
      await handleInstallLocalPiperVoice(v.id);
    }
  };

  const handleInstallBrowserPiperVoice = async (voiceId: string): Promise<void> => {
    setErrorBanner(null);
    setInstallingVoiceId(voiceId);
    setPackInstallProgress({ percent: 5, stage: 'Baixando modelo no navegador (OPFS)...' });
    try {
      await downloadBrowserPiperVoice(voiceId, (pct, label) => {
        setPackInstallProgress({ percent: pct, stage: label });
        setModelProgress({ percent: pct, label });
      });
      await refreshBrowserPiperList();
      setSettings((prev) => ({
        ...prev,
        selectedVoiceByProvider: { ...prev.selectedVoiceByProvider, 'piper-browser': voiceId },
      }));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Falha ao baixar voz no navegador.');
    } finally {
      setInstallingVoiceId(null);
      setPackInstallProgress(null);
      setModelProgress(null);
    }
  };

  const handleRemoveBrowserPiperVoice = async (voiceId: string): Promise<void> => {
    await removeBrowserPiperVoice(voiceId);
    await refreshBrowserPiperList();
  };

  const handleInstallSidebarVoice = async (voiceId: string): Promise<void> => {
    if (settings.provider === 'piper-browser') {
      await handleInstallBrowserPiperVoice(voiceId);
    } else {
      await handleInstallLocalPiperVoice(voiceId);
    }
  };

  const handleRefreshVoices = (): void => {
    if (settings.provider === 'piper' || settings.provider === 'sapi') {
      void loadLocalCatalogs(settings.provider === 'sapi', false);
    } else if (settings.provider === 'piper-browser') {
      void refreshBrowserPiperList();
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
    const raw = (overrideText ?? scriptText).replace(/\[(?:pausa|pause|break)\s*:[^\]]+\]/gi, ' ').trim();
    if (!raw) return;
    const cleanText = preprocessSpeechText(raw, lexicon, settings.legalNormalize);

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
    utterance.pitch = Math.max(0.5, Math.min(2.0, Math.pow(2, settings.pitchSemitones / 12)));
    window.speechSynthesis.speak(utterance);
  };

  const handlePreviewVoice = async (voice: VoiceOption, customText?: string): Promise<void> => {
    setErrorBanner(null);
    const sample =
      customText?.trim() ||
      (voice.locale.toLowerCase().startsWith('pt')
        ? 'Olá! Esta é uma amostra da voz selecionada no VoxStudio Local.'
        : 'Hello! This is a voice preview from VoxStudio Local.');

    if (voice.provider === 'webspeech') {
      handleSpeakLive(sample, voice.id);
      return;
    }

    setPreviewingVoiceId(voice.id);
    const controller = new AbortController();
    try {
      previewAudioRef.current?.pause();
      if (voice.provider === 'piper' && voice.installed === false) {
        await handleInstallLocalPiperVoice(voice.id);
      }
      if (voice.provider === 'piper-browser' && voice.installed === false) {
        await handleInstallBrowserPiperVoice(voice.id);
      }

      const blob = await synthesizePreviewBlob(
        voice.provider,
        sample,
        voice.id,
        settings,
        controller.signal,
        localBackendAvailable,
        customText ? [] : lexicon,
        (percent, label) => setModelProgress({ percent, label })
      );
      setModelProgress(null);

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (err) {
      setModelProgress(null);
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
    setProgressLabel('Aplicando dicionário, normalização jurídica e segmentação...');

    try {
      const voiceId = selectedVoice?.id ?? '';
      if (settings.provider === 'piper' && selectedVoice?.installed === false) {
        setProgressLabel('Baixando voz neural Piper na 1ª utilização...');
        await handleInstallLocalPiperVoice(voiceId);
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
            setModelProgress({ percent: prog.modelProgressPercent, label: prog.label });
          }
        },
        localBackendAvailable,
        lexicon
      );

      setModelProgress(null);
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
        mp3Url: result.mp3Url,
        mp3Blob: result.mp3Blob,
        srt: result.srt,
        vtt: result.vtt,
        cues: result.cues,
      };

      setHistory((prev) => [newItem, ...prev]);
      setActiveHistoryId(newId);
    } catch (err) {
      setModelProgress(null);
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
      if (target) {
        URL.revokeObjectURL(target.wavUrl);
        URL.revokeObjectURL(target.mp3Url);
      }
      const next = prev.filter((item) => item.id !== id);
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
        activeTab={activeTab}
        provider={settings.provider}
        theme={settings.theme}
        sapiAvailable={sapiAvailable}
        localBackendAvailable={localBackendAvailable}
        onTabChange={setActiveTab}
        onProviderChange={handleProviderChange}
        onToggleTheme={() =>
          setSettings((prev) => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }))
        }
        onOpenSettings={() => setSettingsModalOpen(true)}
      />

      {activeTab === 'lexicon' ? (
        <main className="page-container">
          {errorBanner && (
            <div className="status-banner is-error" role="alert" style={{ marginBottom: 14 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} aria-hidden="true" />
                {errorBanner}
              </span>
              <button type="button" className="icon-btn" onClick={() => setErrorBanner(null)} aria-label="Fechar aviso">
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}
          <LexiconPanel
            entries={lexicon}
            legalNormalize={settings.legalNormalize}
            onChangeEntries={setLexicon}
            onToggleLegalNormalize={(enabled) => setSettings((prev) => ({ ...prev, legalNormalize: enabled }))}
            onTestRead={(expandedText) => {
              if (selectedVoice) {
                void handlePreviewVoice(selectedVoice, expandedText);
              } else {
                handleSpeakLive(expandedText);
              }
            }}
          />
        </main>
      ) : activeTab === 'packs' ? (
        <main className="page-container">
          {errorBanner && (
            <div className="status-banner is-error" role="alert" style={{ marginBottom: 14 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} aria-hidden="true" />
                {errorBanner}
              </span>
              <button type="button" className="icon-btn" onClick={() => setErrorBanner(null)} aria-label="Fechar aviso">
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          )}
          <VoicePacksPanel
            localBackendAvailable={localBackendAvailable}
            piperVoices={piperVoices}
            browserPiperVoices={browserPiperVoices}
            installedDiskMb={installedDiskMb}
            installingVoiceId={installingVoiceId}
            installProgress={packInstallProgress}
            refreshing={refreshingPacks}
            onInstallLocalVoice={handleInstallLocalPiperVoice}
            onRemoveLocalVoice={handleRemoveLocalPiperVoice}
            onInstallAllPtLocal={handleInstallAllPtLocal}
            onRefreshCatalog={async () => {
              setRefreshingPacks(true);
              try {
                await loadLocalCatalogs(false, true);
              } finally {
                setRefreshingPacks(false);
              }
            }}
            onInstallBrowserVoice={handleInstallBrowserPiperVoice}
            onRemoveBrowserVoice={handleRemoveBrowserPiperVoice}
            onSelectAndUseVoice={(provider, vId) => {
              setSettings((prev) => ({
                ...prev,
                provider,
                selectedVoiceByProvider: { ...prev.selectedVoiceByProvider, [provider]: vId },
              }));
              setActiveTab('studio');
            }}
          />
        </main>
      ) : (
        <main className="workspace-grid">
          <VoiceSidebar
            provider={settings.provider}
            voices={activeVoices}
            selectedVoiceId={selectedVoice?.id ?? ''}
            ratePercent={settings.ratePercent}
            pitchSemitones={settings.pitchSemitones}
            mp3Bitrate={settings.mp3Bitrate}
            autoPlay={settings.autoPlay}
            loadingVoices={loadingVoices}
            previewingVoiceId={previewingVoiceId}
            installingVoiceId={installingVoiceId}
            modelProgress={modelProgress}
            onSelectVoice={handleSelectVoice}
            onPreviewVoice={(v) => void handlePreviewVoice(v)}
            onInstallVoice={(id) => void handleInstallSidebarVoice(id)}
            onRefreshVoices={handleRefreshVoices}
            onRateChange={(ratePercent) => setSettings((prev) => ({ ...prev, ratePercent }))}
            onPitchChange={(pitchSemitones) => setSettings((prev) => ({ ...prev, pitchSemitones }))}
            onMp3BitrateChange={(mp3Bitrate: Mp3Bitrate) => setSettings((prev) => ({ ...prev, mp3Bitrate }))}
            onAutoPlayChange={(autoPlay) => setSettings((prev) => ({ ...prev, autoPlay }))}
            onOpenPacksTab={() => setActiveTab('packs')}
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

            {activeTab === 'reader' ? (
              <ReaderPanel
                settings={settings}
                voiceId={selectedVoice?.id ?? ''}
                voiceName={selectedVoice?.name ?? settings.provider}
                localBackendAvailable={localBackendAvailable}
                lexicon={lexicon}
                studioScriptText={scriptText}
                onRateChange={(ratePercent) => setSettings((prev) => ({ ...prev, ratePercent }))}
                onPitchChange={(pitchSemitones) => setSettings((prev) => ({ ...prev, pitchSemitones }))}
              />
            ) : (
              <>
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
              </>
            )}
          </div>
        </main>
      )}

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
