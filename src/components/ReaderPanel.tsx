import {
  Bookmark,
  BookOpenText,
  Download,
  FileText,
  FolderUp,
  History,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assembleFinalAudio, synthesizeProcessedChunk } from '../core/audioPipeline';
import {
  addReaderBookmark,
  createReaderDocument,
  deleteReaderBookmark,
  deleteReaderDocument,
  getCachedAudioChunk,
  getReaderProgress,
  listAllReaderProgress,
  listReaderBookmarks,
  listReaderDocuments,
  putCachedAudioChunk,
  saveReaderDocument,
  saveReaderProgress,
  type ReaderBookmark,
  type ReaderDocument,
  type ReaderProgress,
} from '../core/db';
import { ACCEPTED_FILE_EXTENSIONS, extractTextFromFile } from '../core/fileImporter';
import { preprocessSpeechText } from '../core/legalNormalizer';
import { hashLexicon, type LexiconEntry } from '../core/lexicon';
import {
  computeChunkCacheKey,
  computeReadingProgressPercent,
  formatDurationClock,
} from '../core/reader';
import { attachRealtimeProsody, updateRealtimeProsody } from '../core/realtimeAudio';
import type { StudioSettings, VoiceOption } from '../core/types';
import { encodePcm16Wav } from '../core/wavEncoder';

interface ReaderPanelProps {
  readonly settings: StudioSettings;
  readonly voices: readonly VoiceOption[];
  readonly voiceId: string;
  readonly voiceName: string;
  readonly localBackendAvailable: boolean;
  readonly lexicon: readonly LexiconEntry[];
  readonly studioScriptText: string;
  readonly onSelectVoice: (voiceId: string) => void;
  readonly onRateChange: (value: number) => void;
  readonly onPitchChange: (value: number) => void;
}

const LAST_DOC_LS_KEY = 'voxstudio.reader.lastDocId';

const SAMPLE_LEGAL_DOC_TITLE = 'Exemplo: Acórdão STJ & Petição (Modo Leitor)';
const SAMPLE_LEGAL_DOC_TEXT = [
  'O STF julgou procedente o pedido nos termos do Art. 5º, § 2º, inciso IV da CF/88.',
  'Na fase de cumprimento de sentença regida pelo CPC, o credor requereu expedição de RPV no valor de R$ 12.450,00 com juros de 1% ao mês.',
  'O MPF opinou pelo desprovimento do REsp no STJ, destacando a regularidade do processo eletrônico no PJe e no eproc.',
  'Use o botão Tocar para iniciar a leitura contínua. Você pode fechar ou recarregar esta página a qualquer momento: o VoxStudio salva o bloco exato e o segundo onde você parou.',
].join('\n\n');

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ReaderPanel({
  settings,
  voices,
  voiceId,
  voiceName,
  localBackendAvailable,
  lexicon,
  studioScriptText,
  onSelectVoice,
  onRateChange,
  onPitchChange,
}: ReaderPanelProps) {
  const [docs, setDocs] = useState<ReaderDocument[]>([]);
  const [progressMap, setProgressMap] = useState<Map<string, ReaderProgress>>(new Map());
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<ReaderBookmark[]>([]);

  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  const [activeChunkIndex, setActiveChunkIndex] = useState(0);
  const [offsetSec, setOffsetSec] = useState(0);
  const [chunkDurationSec, setChunkDurationSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isExportingMp3, setIsExportingMp3] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentBlobUrlRef = useRef<string | null>(null);
  const isPlayingRef = useRef(false);
  const activeChunkRef = useRef(0);
  const offsetSecRef = useRef(0);
  const activeDocRef = useRef<ReaderDocument | null>(null);
  const rateRef = useRef<number>(settings.ratePercent);
  rateRef.current = settings.ratePercent;
  const pitchRef = useRef<number>(settings.pitchSemitones);
  pitchRef.current = settings.pitchSemitones;
  const abortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const prefetchTimerRef = useRef<number | null>(null);
  const blockRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const lexiconHash = useMemo(
    () => hashLexicon(lexicon, settings.legalNormalize),
    [lexicon, settings.legalNormalize]
  );

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? null,
    [docs, activeDocId]
  );

  activeDocRef.current = activeDoc;
  isPlayingRef.current = isPlaying;
  activeChunkRef.current = activeChunkIndex;
  offsetSecRef.current = offsetSec;

  const savedDocProgress = activeDoc ? progressMap.get(activeDoc.id) ?? null : null;

  const persistProgressNow = useCallback(
    async (docId: string, chunkIdx: number, sec: number) => {
      const entry: ReaderProgress = {
        docId,
        chunkIndex: chunkIdx,
        offsetSec: Math.max(0, Math.round(sec * 10) / 10),
        provider: settings.provider,
        voiceId,
        updatedAt: new Date().toISOString(),
      };
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(docId, entry);
        return next;
      });
      await saveReaderProgress(entry);
    },
    [settings.provider, voiceId]
  );

  const clearPrefetchTimer = useCallback(() => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    clearPrefetchTimer();
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setIsBuffering(false);
  }, [clearPrefetchTimer]);

  // Real-time instantaneous pitch & speed update without restarting audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || settings.provider === 'webspeech') return;
    updateRealtimeProsody(audio, settings.ratePercent, settings.pitchSemitones);
  }, [settings.ratePercent, settings.pitchSemitones, settings.provider]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let existingDocs = await listReaderDocuments();
      if (existingDocs.length === 0) {
        const starter = createReaderDocument(SAMPLE_LEGAL_DOC_TITLE, SAMPLE_LEGAL_DOC_TEXT, 'doc-exemplo-juridico');
        await saveReaderDocument(starter);
        existingDocs = [starter];
      }
      const pMap = await listAllReaderProgress();
      if (cancelled) return;
      setDocs(existingDocs);
      setProgressMap(pMap);

      let preferredId: string | null = null;
      try {
        preferredId = window.localStorage.getItem(LAST_DOC_LS_KEY);
      } catch {
        // Ignore
      }
      const targetDoc =
        (preferredId ? existingDocs.find((d) => d.id === preferredId) : null) ?? existingDocs[0] ?? null;
      if (targetDoc) {
        setActiveDocId(targetDoc.id);
        const prog = (await getReaderProgress(targetDoc.id)) ?? pMap.get(targetDoc.id) ?? null;
        if (prog) {
          const safeIdx = Math.max(0, Math.min(targetDoc.chunks.length - 1, prog.chunkIndex));
          setActiveChunkIndex(safeIdx);
          setOffsetSec(prog.offsetSec);
        }
        const bms = await listReaderBookmarks(targetDoc.id);
        if (!cancelled) setBookmarks(bms);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeDocId) return;
    try {
      window.localStorage.setItem(LAST_DOC_LS_KEY, activeDocId);
    } catch {
      // Ignore
    }
  }, [activeDocId]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (isPlayingRef.current && activeDocRef.current) {
        const sec = audioRef.current ? audioRef.current.currentTime : offsetSecRef.current;
        void persistProgressNow(activeDocRef.current.id, activeChunkRef.current, sec);
      }
    }, 2000);

    const flushOnHide = (): void => {
      if (!activeDocRef.current) return;
      const sec = audioRef.current ? audioRef.current.currentTime : offsetSecRef.current;
      void persistProgressNow(activeDocRef.current.id, activeChunkRef.current, sec);
    };

    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', flushOnHide);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', flushOnHide);
      flushOnHide();
      stopPlayback();
      exportAbortRef.current?.abort();
      if (currentBlobUrlRef.current) {
        URL.revokeObjectURL(currentBlobUrlRef.current);
      }
    };
  }, [persistProgressNow, stopPlayback]);

  useEffect(() => {
    const el = blockRefs.current.get(activeChunkIndex);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeChunkIndex]);

  const loadOrSynthChunkWav = useCallback(
    async (chunkText: string, signal: AbortSignal): Promise<{ wavBuffer: ArrayBuffer; durationMs: number }> => {
      // Cache neutral audio so moving pitch/speed sliders never invalidates blocks!
      const cacheKey = computeChunkCacheKey({
        text: chunkText,
        provider: settings.provider,
        voiceId,
        ratePercent: 0,
        pitchSemitones: 0,
        lexiconHash,
      });

      const cached = await getCachedAudioChunk(cacheKey);
      if (cached) {
        return { wavBuffer: cached.wavBuffer, durationMs: cached.durationMs };
      }

      const expandedText = preprocessSpeechText(chunkText, lexicon, settings.legalNormalize);
      const res = await synthesizeProcessedChunk(
        settings.provider,
        expandedText,
        voiceId,
        settings,
        signal,
        localBackendAvailable,
        (_pct, label) => setStatusNote(label),
        false
      );
      const wavBuffer = encodePcm16Wav(res.samples, res.sampleRate);
      const durationMs = Math.round((res.samples.length / res.sampleRate) * 1000);
      await putCachedAudioChunk({
        key: cacheKey,
        wavBuffer,
        sampleRate: res.sampleRate,
        durationMs,
      });
      return { wavBuffer, durationMs };
    },
    [settings, voiceId, lexicon, lexiconHash, localBackendAvailable]
  );

  const playBlock = useCallback(
    async (doc: ReaderDocument, index: number, startOffsetSec = 0) => {
      if (index < 0 || index >= doc.chunks.length) {
        setIsPlaying(false);
        return;
      }

      const chunkText = doc.chunks[index];
      if (!chunkText) return;

      stopPlayback();
      setErrorMsg(null);
      setActiveChunkIndex(index);
      setOffsetSec(startOffsetSec);
      await persistProgressNow(doc.id, index, startOffsetSec);

      if (settings.provider === 'webspeech') {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          setErrorMsg('Web Speech API não disponível neste navegador.');
          return;
        }
        const expanded = preprocessSpeechText(chunkText, lexicon, settings.legalNormalize);
        const utt = new SpeechSynthesisUtterance(expanded);
        const match = window.speechSynthesis
          .getVoices()
          .find((v) => v.voiceURI === voiceId || v.name === voiceId);
        if (match) {
          utt.voice = match;
          utt.lang = match.lang;
        } else {
          utt.lang = 'pt-BR';
        }
        utt.rate = Math.max(0.5, Math.min(2.0, 1 + settings.ratePercent / 100));
        utt.pitch = Math.max(0.5, Math.min(2.0, Math.pow(2, settings.pitchSemitones / 12)));
        setIsPlaying(true);
        utt.onend = () => {
          if (activeDocRef.current?.id === doc.id && index + 1 < doc.chunks.length) {
            void playBlock(doc, index + 1, 0);
          } else {
            setIsPlaying(false);
          }
        };
        utt.onerror = () => setIsPlaying(false);
        window.speechSynthesis.speak(utt);
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsBuffering(true);
      setStatusNote(`Preparando bloco ${index + 1} de ${doc.chunks.length}...`);

      try {
        const { wavBuffer, durationMs } = await loadOrSynthChunkWav(chunkText, controller.signal);
        if (controller.signal.aborted) return;

        if (currentBlobUrlRef.current) {
          URL.revokeObjectURL(currentBlobUrlRef.current);
        }
        const blobUrl = URL.createObjectURL(new Blob([wavBuffer], { type: 'audio/wav' }));
        currentBlobUrlRef.current = blobUrl;

        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = blobUrl;
        attachRealtimeProsody(audio, rateRef.current, pitchRef.current);
        setChunkDurationSec(durationMs / 1000);

        audio.ontimeupdate = () => {
          setOffsetSec(audio.currentTime);
        };
        audio.onended = () => {
          setOffsetSec(0);
          if (index + 1 < doc.chunks.length) {
            void playBlock(doc, index + 1, 0);
          } else {
            setIsPlaying(false);
            setStatusNote('Leitura do documento concluída.');
            void persistProgressNow(doc.id, index, 0);
          }
        };

        await new Promise<void>((resolve) => {
          if (audio.readyState >= 1) {
            resolve();
          } else {
            audio.onloadedmetadata = () => resolve();
          }
        });

        if (startOffsetSec > 0 && Number.isFinite(audio.duration) && startOffsetSec < audio.duration - 0.3) {
          audio.currentTime = startOffsetSec;
        }
        await audio.play();
        setIsBuffering(false);
        setIsPlaying(true);
        setStatusNote(null);

        if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: `${doc.title} (${index + 1}/${doc.chunks.length})`,
            artist: voiceName,
            album: 'VoxStudio Leitor Neural',
          });
          navigator.mediaSession.setActionHandler('play', () => {
            void audio.play();
            setIsPlaying(true);
          });
          navigator.mediaSession.setActionHandler('pause', () => {
            audio.pause();
            setIsPlaying(false);
          });
          navigator.mediaSession.setActionHandler('previoustrack', () => {
            if (index > 0) void playBlock(doc, index - 1, 0);
          });
          navigator.mediaSession.setActionHandler('nexttrack', () => {
            if (index + 1 < doc.chunks.length) void playBlock(doc, index + 1, 0);
          });
        }

        // Gentle sequential prefetch of ONLY 1 block ahead after audio playback settles
        const nextText = doc.chunks[index + 1];
        if (nextText) {
          clearPrefetchTimer();
          prefetchTimerRef.current = window.setTimeout(() => {
            if (!controller.signal.aborted && isPlayingRef.current) {
              void loadOrSynthChunkWav(nextText, controller.signal).catch(() => {});
            }
          }, 500);
        }
      } catch (err) {
        setIsBuffering(false);
        setIsPlaying(false);
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setErrorMsg(err instanceof Error ? err.message : 'Falha na leitura do bloco.');
        }
      }
    },
    [stopPlayback, clearPrefetchTimer, persistProgressNow, settings, lexicon, voiceId, voiceName, loadOrSynthChunkWav]
  );

  const handleTogglePlay = (): void => {
    if (!activeDoc) return;
    if (isPlaying) {
      const sec = audioRef.current ? audioRef.current.currentTime : offsetSec;
      stopPlayback();
      void persistProgressNow(activeDoc.id, activeChunkIndex, sec);
      return;
    }
    if (audioRef.current && audioRef.current.src && !audioRef.current.ended && settings.provider !== 'webspeech') {
      void audioRef.current.play();
      setIsPlaying(true);
      return;
    }
    void playBlock(activeDoc, activeChunkIndex, offsetSec);
  };

  const handleResumeWhereLeftOff = (): void => {
    if (!activeDoc) return;
    const saved = progressMap.get(activeDoc.id);
    const idx = saved ? Math.max(0, Math.min(activeDoc.chunks.length - 1, saved.chunkIndex)) : activeChunkIndex;
    const sec = saved ? saved.offsetSec : offsetSec;
    void playBlock(activeDoc, idx, sec);
  };

  const handleSeekRelative = (deltaSec: number): void => {
    if (!activeDoc) return;
    const audio = audioRef.current;
    if (!audio || settings.provider === 'webspeech' || !audio.src) {
      const targetIdx =
        deltaSec < 0 ? Math.max(0, activeChunkIndex - 1) : Math.min(activeDoc.chunks.length - 1, activeChunkIndex + 1);
      void playBlock(activeDoc, targetIdx, 0);
      return;
    }

    const next = audio.currentTime + deltaSec;
    if (next < 0 && activeChunkIndex > 0) {
      void playBlock(activeDoc, activeChunkIndex - 1, 0);
      return;
    }
    if (Number.isFinite(audio.duration) && next >= audio.duration && activeChunkIndex + 1 < activeDoc.chunks.length) {
      void playBlock(activeDoc, activeChunkIndex + 1, 0);
      return;
    }
    const clamped = Math.max(0, Math.min(audio.duration || 0, next));
    audio.currentTime = clamped;
    setOffsetSec(clamped);
    void persistProgressNow(activeDoc.id, activeChunkIndex, clamped);
  };

  const handleSelectDoc = async (doc: ReaderDocument): Promise<void> => {
    stopPlayback();
    setErrorMsg(null);
    setActiveDocId(doc.id);
    const saved = await getReaderProgress(doc.id);
    const idx = saved ? Math.max(0, Math.min(doc.chunks.length - 1, saved.chunkIndex)) : 0;
    const sec = saved ? saved.offsetSec : 0;
    setActiveChunkIndex(idx);
    setOffsetSec(sec);
    setChunkDurationSec(0);
    setBookmarks(await listReaderBookmarks(doc.id));
  };

  const handleCreateDoc = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!newBody.trim()) return;
    const created = createReaderDocument(newTitle || 'Documento sem título', newBody);
    await saveReaderDocument(created);
    setDocs((prev) => [created, ...prev]);
    setNewTitle('');
    setNewBody('');
    setShowNewForm(false);
    await handleSelectDoc(created);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingFile(true);
    setErrorMsg(null);
    try {
      const extracted = await extractTextFromFile(file);
      const created = createReaderDocument(extracted.title, extracted.text);
      await saveReaderDocument(created);
      setDocs((prev) => [created, ...prev]);
      await handleSelectDoc(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : `Falha ao importar ${file.name}.`);
    } finally {
      setImportingFile(false);
    }
  };

  const handleImportFromStudio = async (): Promise<void> => {
    if (!studioScriptText.trim()) {
      setErrorMsg('O texto de entrada do Estúdio está vazio para importar.');
      return;
    }
    const firstLine = studioScriptText.trim().split(/\r?\n/)[0]?.slice(0, 48) || 'Roteiro do Estúdio';
    const created = createReaderDocument(firstLine, studioScriptText);
    await saveReaderDocument(created);
    setDocs((prev) => [created, ...prev]);
    await handleSelectDoc(created);
  };

  const handleDeleteDoc = async (docId: string): Promise<void> => {
    if (activeDocId === docId) {
      stopPlayback();
    }
    await deleteReaderDocument(docId);
    const remaining = docs.filter((d) => d.id !== docId);
    setDocs(remaining);
    if (activeDocId === docId) {
      if (remaining[0]) {
        await handleSelectDoc(remaining[0]);
      } else {
        setActiveDocId(null);
      }
    }
  };

  const handleAddBookmark = async (): Promise<void> => {
    if (!activeDoc) return;
    const snippet = activeDoc.chunks[activeChunkIndex]?.slice(0, 42) ?? '';
    const bm: ReaderBookmark = {
      id: `bm-${Date.now().toString(36)}`,
      docId: activeDoc.id,
      chunkIndex: activeChunkIndex,
      offsetSec: Math.round(offsetSec),
      label: `Bloco ${activeChunkIndex + 1} (${formatDurationClock(offsetSec)}) — ${snippet}...`,
      createdAt: new Date().toISOString(),
    };
    await addReaderBookmark(bm);
    setBookmarks(await listReaderBookmarks(activeDoc.id));
  };

  const handleRemoveBookmark = async (bmId: string): Promise<void> => {
    if (!activeDoc) return;
    await deleteReaderBookmark(bmId);
    setBookmarks(await listReaderBookmarks(activeDoc.id));
  };

  const handleExportWholeMp3 = async (): Promise<void> => {
    if (!activeDoc) return;
    if (settings.provider === 'webspeech') {
      setErrorMsg('Selecione um motor neural/local no topo para exportar MP3.');
      return;
    }
    clearPrefetchTimer();
    abortRef.current?.abort();
    setErrorMsg(null);
    setIsExportingMp3(true);
    const controller = new AbortController();
    exportAbortRef.current = controller;
    try {
      setStatusNote('Gerando MP3 completo do documento...');
      const result = await assembleFinalAudio(
        activeDoc.text,
        settings.provider,
        voiceId,
        settings,
        controller.signal,
        (prog) => setStatusNote(prog.label),
        localBackendAvailable,
        lexicon,
        true
      );
      const safeName = activeDoc.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'documento';
      downloadBlob(result.mp3Blob, `${safeName}.mp3`);
      URL.revokeObjectURL(result.wavUrl);
      URL.revokeObjectURL(result.mp3Url);
      setStatusNote('MP3 completo exportado.');
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setErrorMsg(err instanceof Error ? err.message : 'Falha ao exportar MP3.');
      } else {
        setStatusNote('Exportação MP3 cancelada.');
      }
    } finally {
      setIsExportingMp3(false);
      exportAbortRef.current = null;
    }
  };

  const percentDone = activeDoc
    ? computeReadingProgressPercent(activeChunkIndex, activeDoc.chunks.length)
    : 0;

  return (
    <div className="reader-grid">
      <aside className="panel reader-library" aria-label="Biblioteca do Leitor">
        <div className="panel-header">
          <h2 className="panel-title">
            <BookOpenText size={16} aria-hidden="true" />
            Biblioteca Salva
          </h2>
          <button
            type="button"
            className="btn-secondary"
            style={{ height: 32, fontSize: 13 }}
            onClick={() => setShowNewForm((prev) => !prev)}
          >
            <Plus size={14} aria-hidden="true" />
            Novo
          </button>
        </div>

        <div className="chip-row" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className="chip-btn"
            disabled={importingFile}
            onClick={() => fileInputRef.current?.click()}
            title="Importar PDF, DOCX, RTF, TXT, MD, HTML, SRT ou VTT"
          >
            {importingFile ? <Loader2 size={13} aria-hidden="true" /> : <FolderUp size={13} aria-hidden="true" />}
            {importingFile ? 'Lendo...' : 'Importar Arquivo'}
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => void handleImportFromStudio()}
          >
            <FileText size={13} aria-hidden="true" />
            Do Estúdio
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILE_EXTENSIONS}
            style={{ display: 'none' }}
            onChange={(ev) => void handleImportFile(ev)}
          />
        </div>

        {showNewForm && (
          <form onSubmit={(e) => void handleCreateDoc(e)} className="reader-new-form">
            <input
              type="text"
              className="text-input"
              placeholder="Título do documento / processo..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
            <textarea
              className="script-textarea"
              style={{ minHeight: 130 }}
              placeholder="Cole o texto completo para ouvir e acompanhar..."
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              required
            />
            <div className="action-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowNewForm(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary">
                Salvar
              </button>
            </div>
          </form>
        )}

        <div className="reader-doc-list">
          {docs.map((doc) => {
            const prog = progressMap.get(doc.id);
            const pct = prog
              ? computeReadingProgressPercent(prog.chunkIndex, doc.chunks.length)
              : 0;
            const isSelected = doc.id === activeDocId;
            return (
              <div key={doc.id} className={`voice-card${isSelected ? ' is-selected' : ''}`}>
                <button
                  type="button"
                  className="voice-card-select"
                  onClick={() => void handleSelectDoc(doc)}
                >
                  <span className="voice-name" title={doc.title}>
                    {doc.title}
                  </span>
                  <span className="voice-meta tabular">
                    {doc.chunks.length} blocos · {pct}% lido
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 30 }}
                  onClick={() => void handleDeleteDoc(doc.id)}
                  aria-label={`Excluir ${doc.title}`}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      <div className="reader-main">
        {errorMsg && <div className="status-banner is-error">{errorMsg}</div>}

        {!activeDoc ? (
          <section className="panel">
            <p className="muted-note">Selecione ou adicione um documento à esquerda para iniciar a leitura.</p>
          </section>
        ) : (
          <>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">{activeDoc.title}</h2>
                  <p className="muted-note tabular" style={{ marginTop: 4 }}>
                    Bloco {activeChunkIndex + 1} de {activeDoc.chunks.length} ({percentDone}%) · {voiceName}
                  </p>
                </div>

                <div className="chip-row">
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => void handleAddBookmark()}
                  >
                    <Bookmark size={13} aria-hidden="true" />
                    Marcar Ponto
                  </button>
                  {isExportingMp3 ? (
                    <button
                      type="button"
                      className="btn-danger"
                      style={{ height: 34, fontSize: 13 }}
                      onClick={() => exportAbortRef.current?.abort()}
                    >
                      <Square size={13} aria-hidden="true" />
                      Cancelar MP3
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => void handleExportWholeMp3()}
                    >
                      <Download size={13} aria-hidden="true" />
                      Exportar MP3 Completo
                    </button>
                  )}
                </div>
              </div>

              {savedDocProgress && (savedDocProgress.chunkIndex > 0 || savedDocProgress.offsetSec >= 1) && !isPlaying && (
                <div className="resume-banner">
                  <div>
                    <strong>Posição salva automaticamente:</strong> bloco {savedDocProgress.chunkIndex + 1} de{' '}
                    {activeDoc.chunks.length} ({formatDurationClock(savedDocProgress.offsetSec)})
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-hero"
                    style={{ height: 42 }}
                    onClick={handleResumeWhereLeftOff}
                  >
                    <History size={16} aria-hidden="true" />
                    Continuar de onde parou
                  </button>
                </div>
              )}

              <div className="wave-controls" style={{ marginTop: 8 }}>
                <div className="transport-group">
                  <button
                    type="button"
                    className="btn-primary btn-hero"
                    disabled={isBuffering}
                    onClick={handleTogglePlay}
                  >
                    {isBuffering ? (
                      <Loader2 size={17} aria-hidden="true" />
                    ) : isPlaying ? (
                      <Pause size={17} aria-hidden="true" />
                    ) : (
                      <Play size={17} aria-hidden="true" />
                    )}
                    {isBuffering ? 'Carregando...' : isPlaying ? 'Pausar' : 'Tocar'}
                  </button>

                  {isPlaying && (
                    <button
                      type="button"
                      className="btn-danger"
                      style={{ height: 48 }}
                      onClick={stopPlayback}
                      aria-label="Parar leitura"
                    >
                      <Square size={15} aria-hidden="true" />
                      Parar
                    </button>
                  )}

                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 44 }}
                    disabled={activeChunkIndex <= 0}
                    onClick={() => void playBlock(activeDoc, Math.max(0, activeChunkIndex - 1), 0)}
                    aria-label="Bloco anterior"
                  >
                    <SkipBack size={15} aria-hidden="true" />
                    Anterior
                  </button>

                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 44 }}
                    onClick={() => handleSeekRelative(-15)}
                    title="Voltar 15 segundos"
                  >
                    -15s
                  </button>

                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 44 }}
                    onClick={() => handleSeekRelative(15)}
                    title="Avançar 15 segundos"
                  >
                    +15s
                  </button>

                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 44 }}
                    disabled={activeChunkIndex + 1 >= activeDoc.chunks.length}
                    onClick={() => void playBlock(activeDoc, activeChunkIndex + 1, 0)}
                    aria-label="Próximo bloco"
                  >
                    Próximo
                    <SkipForward size={15} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 44 }}
                    onClick={() => void playBlock(activeDoc, 0, 0)}
                    title="Reiniciar documento"
                    aria-label="Reiniciar documento"
                  >
                    <RotateCcw size={15} aria-hidden="true" />
                  </button>
                </div>

                <span className="muted-note tabular" style={{ fontSize: 14 }}>
                  {formatDurationClock(offsetSec)}
                  {chunkDurationSec > 0 ? ` / ${formatDurationClock(chunkDurationSec)}` : ''}
                </span>
              </div>

              <div className="progress-track" style={{ marginTop: 10 }} aria-hidden="true">
                <div className="progress-fill" style={{ width: `${percentDone}%` }} />
              </div>

              <div className="reader-prosody-inline">
                {voices.length > 0 && (
                  <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    Voz
                    <select
                      className="select-input"
                      style={{ width: 'auto', minWidth: 210, height: 34 }}
                      value={voiceId}
                      onChange={(e) => onSelectVoice(e.target.value)}
                    >
                      {voices.slice(0, 60).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.locale})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  Velocidade ({(1 + settings.ratePercent / 100).toFixed(2)}x)
                  <input
                    type="range"
                    min={-50}
                    max={100}
                    step={5}
                    value={settings.ratePercent}
                    onChange={(e) => onRateChange(Number(e.target.value))}
                    className="range-slider"
                    style={{ width: 120 }}
                  />
                </label>

                <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  Tom ({settings.pitchSemitones > 0 ? `+${settings.pitchSemitones}` : settings.pitchSemitones} st)
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={settings.pitchSemitones}
                    onChange={(e) => onPitchChange(Number(e.target.value))}
                    className="range-slider"
                    style={{ width: 120 }}
                  />
                </label>

                {statusNote && <span className="muted-note">{statusNote}</span>}
              </div>

              {bookmarks.length > 0 && (
                <div className="chip-row" style={{ marginTop: 10 }}>
                  {bookmarks.map((bm) => (
                    <div key={bm.id} className="bookmark-pill">
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => void playBlock(activeDoc, bm.chunkIndex, bm.offsetSec)}
                      >
                        <Bookmark size={11} aria-hidden="true" />
                        {bm.label}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ height: 26, padding: '0 6px' }}
                        onClick={() => void handleRemoveBookmark(bm.id)}
                        aria-label="Remover marcador"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Texto em Blocos (clique em qualquer parágrafo para ouvir)</h3>
                <span className="muted-note tabular">{activeDoc.chunks.length} blocos</span>
              </div>

              <div className="reader-blocks-list">
                {activeDoc.chunks.map((chunk, idx) => {
                  const isCurrent = idx === activeChunkIndex;
                  return (
                    <button
                      key={`${activeDoc.id}-${idx}`}
                      ref={(node) => {
                        if (node) blockRefs.current.set(idx, node);
                        else blockRefs.current.delete(idx);
                      }}
                      type="button"
                      aria-current={isCurrent ? 'true' : undefined}
                      className={`reader-block${isCurrent ? ' is-active' : ''}`}
                      onClick={() => void playBlock(activeDoc, idx, 0)}
                    >
                      <span className="reader-block-num tabular">#{idx + 1}</span>
                      <span className="reader-block-text">{chunk}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
