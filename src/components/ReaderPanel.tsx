import {
  Bookmark,
  BookOpenText,
  ChevronDown,
  ChevronUp,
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
  X,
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
  splitDocumentWithMeta,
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
  '# Capítulo I — Julgamento no STF e Constituição',
  'O STF julgou procedente o pedido nos termos do Art. 5º, § 2º, inciso IV da CF/88.',
  'Na fase de cumprimento de sentença regida pelo CPC, o credor requereu expedição de RPV no valor de R$ 12.450,00 com juros de 1% ao mês.',
  '# Capítulo II — Parecer do MPF e Processo Eletrônico',
  'O MPF opinou pelo desprovimento do REsp no STJ, destacando a regularidade do processo eletrônico no PJe e no eproc.',
  'Use o botão Tocar para iniciar a leitura contínua. Você pode fechar ou recarregar esta página a qualquer momento: o VoxStudio salva a página, o capítulo, o bloco exato e o segundo onde você parou.',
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
  const [isLibraryDragging, setIsLibraryDragging] = useState(false);
  const [mobileLibraryOpen, setMobileLibraryOpen] = useState(false);
  const [resumeModalOpen, setResumeModalOpen] = useState(false);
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

  const activeParsedMeta = useMemo(
    () => (activeDoc ? splitDocumentWithMeta(activeDoc.text) : null),
    [activeDoc]
  );

  const activeChunkMeta = useMemo(
    () => activeDoc?.chunkMeta ?? activeParsedMeta?.chunkMeta ?? [],
    [activeDoc, activeParsedMeta]
  );

  const activeChapters = useMemo(
    () => activeParsedMeta?.chapters ?? [],
    [activeParsedMeta]
  );

  const currentChunkLocation = activeChunkMeta[activeChunkIndex];

  const docsRef = useRef<ReaderDocument[]>([]);
  docsRef.current = docs;
  const activeChunkMetaRef = useRef<readonly { readonly page?: number; readonly chapter?: string }[]>([]);
  activeChunkMetaRef.current = activeChunkMeta;
  const providerRef = useRef(settings.provider);
  providerRef.current = settings.provider;
  const voiceIdRef = useRef(voiceId);
  voiceIdRef.current = voiceId;

  activeDocRef.current = activeDoc;
  isPlayingRef.current = isPlaying;
  activeChunkRef.current = activeChunkIndex;
  offsetSecRef.current = offsetSec;

  const savedDocProgress = activeDoc ? progressMap.get(activeDoc.id) ?? null : null;

  const inProgressItems = useMemo(() => {
    const list: Array<{ readonly doc: ReaderDocument; readonly prog: ReaderProgress; readonly pct: number }> = [];
    for (const doc of docs) {
      const prog = progressMap.get(doc.id);
      if (prog && (prog.chunkIndex > 0 || prog.offsetSec >= 1)) {
        list.push({
          doc,
          prog,
          pct: computeReadingProgressPercent(prog.chunkIndex, doc.chunks.length),
        });
      }
    }
    return list.sort((a, b) => b.prog.updatedAt.localeCompare(a.prog.updatedAt));
  }, [docs, progressMap]);

  const persistProgressNow = useCallback(async (docId: string, chunkIdx: number, sec: number) => {
    const docMatch = docsRef.current.find((d) => d.id === docId) ?? activeDocRef.current;
    const meta =
      docMatch?.chunkMeta?.[chunkIdx] ??
      (docMatch?.id === activeDocRef.current?.id ? activeChunkMetaRef.current[chunkIdx] : undefined);
    const entry: ReaderProgress = {
      docId,
      chunkIndex: chunkIdx,
      offsetSec: Math.max(0, Math.round(sec * 10) / 10),
      ...(meta?.page !== undefined ? { page: meta.page } : {}),
      ...(meta?.chapter !== undefined ? { chapter: meta.chapter } : {}),
      provider: providerRef.current,
      voiceId: voiceIdRef.current,
      updatedAt: new Date().toISOString(),
    };
    setProgressMap((prev) => {
      const next = new Map(prev);
      next.set(docId, entry);
      return next;
    });
    await saveReaderProgress(entry);
  }, []);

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
        const prog = (await getReaderProgress(targetDoc.id)) ?? pMap.get(targetDoc.id) ?? null;
        if (cancelled) return;
        if (prog) {
          const safeIdx = Math.max(0, Math.min(targetDoc.chunks.length - 1, prog.chunkIndex));
          setActiveChunkIndex(safeIdx);
          setOffsetSec(prog.offsetSec);
        }
        setActiveDocId(targetDoc.id);
        const bms = await listReaderBookmarks(targetDoc.id);
        if (!cancelled) setBookmarks(bms);
      }
      const anyResumable = existingDocs.some((d) => {
        const p = pMap.get(d.id);
        return Boolean(p && (p.chunkIndex > 0 || p.offsetSec >= 1));
      });
      if (!cancelled && anyResumable) {
        setResumeModalOpen(true);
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
      if (isPlayingRef.current) {
        flushOnHide();
      }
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

  const handleImportFilesList = async (files: FileList | readonly File[]): Promise<void> => {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    setImportingFile(true);
    setErrorMsg(null);
    const importedDocs: ReaderDocument[] = [];
    const failedNames: string[] = [];

    try {
      for (const file of fileList) {
        try {
          setStatusNote(`Importando ${file.name}...`);
          const extracted = await extractTextFromFile(file);
          const created = createReaderDocument(extracted.title, extracted.text);
          await saveReaderDocument(created);
          importedDocs.push(created);
        } catch {
          failedNames.push(file.name);
        }
      }

      if (importedDocs.length > 0) {
        setDocs((prev) => [...importedDocs.slice().reverse(), ...prev]);
        await handleSelectDoc(importedDocs[0]!);
        setStatusNote(
          importedDocs.length === 1
            ? `Arquivo "${importedDocs[0]!.title}" adicionado à biblioteca.`
            : `${importedDocs.length} arquivos adicionados à biblioteca com leitura independente.`
        );
      }

      if (failedNames.length > 0) {
        setErrorMsg(`Não foi possível importar: ${failedNames.join(', ')}`);
      }
    } finally {
      setImportingFile(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    await handleImportFilesList(files);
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
      if (result.wavUrl) URL.revokeObjectURL(result.wavUrl);
      URL.revokeObjectURL(result.mp3Url);
      setStatusNote(`MP3 completo exportado (${Math.max(0.1, result.mp3Blob.size / (1024 * 1024)).toFixed(1)} MB).`);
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
    <div className="reader-wrap">
      <div className="mobile-library-toggle">
        <button
          type="button"
          className="btn-secondary"
          style={{ width: '100%', justifyContent: 'space-between' }}
          onClick={() => setMobileLibraryOpen((prev) => !prev)}
          aria-expanded={mobileLibraryOpen}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <BookOpenText size={16} aria-hidden="true" />
            Biblioteca ({docs.length} {docs.length === 1 ? 'arquivo' : 'arquivos'})
          </span>
          {mobileLibraryOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </button>
      </div>

      <div className="reader-grid">
        <aside
          className={`panel reader-library${mobileLibraryOpen ? ' is-mobile-open' : ''}${isLibraryDragging ? ' is-dragging' : ''}`}
          aria-label="Biblioteca do Leitor"
          onDragOver={(e) => {
            e.preventDefault();
            setIsLibraryDragging(true);
          }}
          onDragLeave={() => setIsLibraryDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsLibraryDragging(false);
            if (e.dataTransfer.files.length > 0) {
              void handleImportFilesList(e.dataTransfer.files);
            }
          }}
        >
          <div className="panel-header">
            <h2 className="panel-title">
              <BookOpenText size={16} aria-hidden="true" />
              Biblioteca Salva
            </h2>
            <button
              type="button"
              className="btn-secondary"
              style={{ height: 34, fontSize: 13 }}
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
              title="Selecione um ou vários arquivos (PDF, DOCX, RTF, TXT, MD, HTML, SRT, VTT)"
            >
              {importingFile ? <Loader2 size={13} aria-hidden="true" /> : <FolderUp size={13} aria-hidden="true" />}
              {importingFile ? 'Lendo...' : 'Importar Arquivos'}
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
              multiple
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
              const locationBits = [
                prog?.page !== undefined ? `Pág. ${prog.page}` : null,
                prog ? `Bloco ${prog.chunkIndex + 1}/${doc.chunks.length}` : `${doc.chunks.length} blocos`,
                `${pct}%`,
              ].filter(Boolean);
              return (
                <div key={doc.id} className={`voice-card${isSelected ? ' is-selected' : ''}`}>
                  <button
                    type="button"
                    className="voice-card-select"
                    onClick={() => {
                      void handleSelectDoc(doc);
                      setMobileLibraryOpen(false);
                    }}
                  >
                    <span className="voice-name" title={doc.title}>
                      {doc.title}
                    </span>
                    <span className="voice-meta tabular">
                      {locationBits.join(' · ')}
                    </span>
                    {prog?.chapter && (
                      <span className="voice-meta" title={prog.chapter} style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {prog.chapter}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 32 }}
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
              <p className="muted-note">Selecione ou adicione um ou vários arquivos à esquerda para iniciar a leitura contínua.</p>
            </section>
          ) : (
            <>
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2 className="panel-title">{activeDoc.title}</h2>
                    <div className="chip-row" style={{ marginTop: 6 }}>
                      {currentChunkLocation?.page !== undefined && (
                        <span className="version-pill tabular" style={{ marginLeft: 0 }}>
                          Página {currentChunkLocation.page}
                          {activeDoc.totalPages ? ` de ${activeDoc.totalPages}` : ''}
                        </span>
                      )}
                      {currentChunkLocation?.chapter && (
                        <span className="badge-recommended" style={{ marginLeft: 0 }} title={currentChunkLocation.chapter}>
                          {currentChunkLocation.chapter}
                        </span>
                      )}
                      <span className="muted-note tabular">
                        Bloco {activeChunkIndex + 1} de {activeDoc.chunks.length} ({percentDone}%) · {voiceName}
                      </span>
                    </div>
                  </div>

                  <div className="chip-row">
                    {inProgressItems.length > 0 && (
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => setResumeModalOpen(true)}
                        title="Abrir janela de lembrete com todos os arquivos em andamento"
                      >
                        <History size={13} aria-hidden="true" />
                        Onde parei ({inProgressItems.length})
                      </button>
                    )}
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
                        style={{ height: 36, fontSize: 13 }}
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
                      <strong>Posição salva automaticamente:</strong>{' '}
                      {savedDocProgress.page !== undefined ? `Página ${savedDocProgress.page} · ` : ''}
                      {savedDocProgress.chapter ? `${savedDocProgress.chapter} · ` : ''}
                      bloco {savedDocProgress.chunkIndex + 1} de {activeDoc.chunks.length} (
                      {formatDurationClock(savedDocProgress.offsetSec)})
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
                  {activeChapters.length > 0 && (
                    <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      Capítulo
                      <select
                        className="select-input"
                        style={{ width: 'auto', maxWidth: 260, height: 36 }}
                        value={
                          activeChapters
                            .filter((ch) => ch.chunkIndex <= activeChunkIndex)
                            .slice(-1)[0]?.chunkIndex ?? activeChapters[0]!.chunkIndex
                        }
                        onChange={(e) => void playBlock(activeDoc, Number(e.target.value), 0)}
                      >
                        {activeChapters.map((ch) => (
                          <option key={`${ch.chunkIndex}-${ch.title}`} value={ch.chunkIndex}>
                            {ch.page !== undefined ? `[Pág. ${ch.page}] ` : ''}
                            {ch.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {voices.length > 0 && (
                    <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      Voz
                      <select
                        className="select-input"
                        style={{ width: 'auto', minWidth: 210, height: 36 }}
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
                    const meta = activeChunkMeta[idx];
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
                        <span className="reader-block-num tabular">
                          #{idx + 1}
                          {meta?.page !== undefined ? ` · P.${meta.page}` : ''}
                        </span>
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

      {activeDoc && (
        <div className="mobile-mini-player" role="region" aria-label="Mini player móvel">
          <div className="mobile-mini-info">
            <strong className="mobile-mini-title">{activeDoc.title}</strong>
            <span className="voice-meta tabular">
              {currentChunkLocation?.page !== undefined ? `Pág. ${currentChunkLocation.page} · ` : ''}
              {currentChunkLocation?.chapter ? `${currentChunkLocation.chapter} · ` : ''}
              Bloco {activeChunkIndex + 1}/{activeDoc.chunks.length} ({percentDone}%)
            </span>
          </div>
          <div className="mobile-mini-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => handleSeekRelative(-15)}
              aria-label="Voltar 15 segundos"
            >
              -15s
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isBuffering}
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pausar leitura' : 'Tocar leitura'}
            >
              {isBuffering ? (
                <Loader2 size={16} aria-hidden="true" />
              ) : isPlaying ? (
                <Pause size={16} aria-hidden="true" />
              ) : (
                <Play size={16} aria-hidden="true" />
              )}
              {isPlaying ? 'Pausar' : 'Tocar'}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => handleSeekRelative(15)}
              aria-label="Avançar 15 segundos"
            >
              +15s
            </button>
          </div>
        </div>
      )}

      {resumeModalOpen && inProgressItems.length > 0 && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-modal-title"
          onClick={() => setResumeModalOpen(false)}
        >
          <div className="modal-card resume-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 id="resume-modal-title" className="panel-title">
                  <History size={17} aria-hidden="true" />
                  Lembrete — Continuar de onde você parou
                </h2>
                <p className="muted-note" style={{ marginTop: 4 }}>
                  Seu progresso fica salvo por página, capítulo e segundo exato para cada arquivo enviado.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setResumeModalOpen(false)}
                aria-label="Fechar lembrete"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="resume-doc-list">
              {inProgressItems.slice(0, 5).map(({ doc, prog, pct }) => (
                <div
                  key={doc.id}
                  className={`resume-doc-item${doc.id === activeDocId ? ' is-selected' : ''}`}
                >
                  <div className="resume-doc-meta">
                    <strong className="resume-doc-title">{doc.title}</strong>
                    <div className="chip-row" style={{ marginTop: 4 }}>
                      {prog.page !== undefined && (
                        <span className="version-pill tabular" style={{ marginLeft: 0 }}>
                          Página {prog.page}
                        </span>
                      )}
                      {prog.chapter && (
                        <span className="badge-recommended" style={{ marginLeft: 0 }}>
                          {prog.chapter}
                        </span>
                      )}
                      <span className="voice-meta tabular">
                        Bloco {prog.chunkIndex + 1} de {doc.chunks.length} ({pct}%) · {formatDurationClock(prog.offsetSec)}
                      </span>
                    </div>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        setResumeModalOpen(false);
                        setActiveDocId(doc.id);
                        void playBlock(doc, Math.max(0, Math.min(doc.chunks.length - 1, prog.chunkIndex)), prog.offsetSec);
                      }}
                    >
                      <Play size={14} aria-hidden="true" />
                      Continuar
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setResumeModalOpen(false);
                        void handleSelectDoc(doc).then(() => playBlock(doc, 0, 0));
                      }}
                    >
                      Do início
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="action-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setResumeModalOpen(false)}>
                Fechar lembrete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
