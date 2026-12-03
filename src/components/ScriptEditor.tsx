import {
  BookOpen,
  Eraser,
  FileText,
  FileUp,
  Loader2,
  Pause,
  Play,
  Sparkles,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ACCEPTED_FILE_EXTENSIONS, extractTextFromFile, stripPageMarkers } from '../core/fileImporter';
import { countStats } from '../core/pauseParser';
import { stripMarkdownForTts } from '../core/textCleaner';
import type { ProviderId } from '../core/types';

export type LivePlaybackStatus = 'idle' | 'playing' | 'paused';

interface ScriptEditorProps {
  readonly text: string;
  readonly provider: ProviderId;
  readonly isGenerating: boolean;
  readonly progressLabel: string | null;
  readonly canGenerate: boolean;
  readonly liveStatus: LivePlaybackStatus;
  readonly activeLexiconCount: number;
  readonly onChangeText: (next: string) => void;
  readonly onGenerate: () => void;
  readonly onCancel: () => void;
  readonly onTogglePlayPausePreview: () => void;
  readonly onStopPreview: () => void;
  readonly onOpenLexicon: () => void;
  readonly onImportError: (msg: string) => void;
}

const SAMPLE_SCRIPT_PT =
  'Olá! Bem-vindo ao VoxStudio Local dois ponto quatro. [pausa:500ms] Conforme o Art. 988 do CPC, a LGPD e o entendimento do STF, os honorários de R$ 1.500,00 têm acréscimo de 10% ao ano.';

export function ScriptEditor({
  text,
  provider,
  isGenerating,
  progressLabel,
  canGenerate,
  liveStatus,
  activeLexiconCount,
  onChangeText,
  onGenerate,
  onCancel,
  onTogglePlayPausePreview,
  onStopPreview,
  onOpenLexicon,
  onImportError,
}: ScriptEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importingFile, setImportingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const stats = countStats(text);

  const insertPauseTag = (tag: string): void => {
    const el = textareaRef.current;
    if (!el) {
      onChangeText(`${text}${text.endsWith(' ') || text.length === 0 ? '' : ' '}${tag} `);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const prefix = text.slice(0, start);
    const suffix = text.slice(end);
    const padLeft = prefix.length > 0 && !/\s$/.test(prefix) ? ' ' : '';
    const padRight = suffix.length > 0 && !/^\s/.test(suffix) ? ' ' : '';
    const insertion = `${padLeft}${tag}${padRight}`;
    const updated = `${prefix}${insertion}${suffix}`;
    onChangeText(updated);

    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insertion.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleImportFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setImportingFile(true);
    try {
      const result = await extractTextFromFile(file);
      onChangeText(stripPageMarkers(result.text).slice(0, 250000));
    } catch (err) {
      onImportError(err instanceof Error ? err.message : `Falha ao ler ${file.name}.`);
    } finally {
      setImportingFile(false);
    }
  };

  return (
    <section
      className={`panel${isDragging ? ' is-dragging' : ''}`}
      aria-label="Editor de roteiro e síntese"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = e.dataTransfer.files[0];
        if (dropped) void handleImportFile(dropped);
      }}
    >
      <div className="panel-header">
        <h2 className="panel-title">
          <FileText size={16} aria-hidden="true" />
          Texto de Entrada
        </h2>
        <div className="chip-row">
          <button
            type="button"
            className="chip-btn"
            onClick={() => onChangeText(SAMPLE_SCRIPT_PT)}
            disabled={isGenerating}
          >
            <Sparkles size={13} aria-hidden="true" />
            Exemplo Jurídico
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => onChangeText(stripMarkdownForTts(text))}
            disabled={isGenerating || text.trim().length === 0}
            title="Remove cabeçalhos, tabelas e marcações Markdown mantendo pausas"
          >
            <Eraser size={13} aria-hidden="true" />
            Limpar Markdown
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isGenerating || importingFile}
            title="Importa TXT, MD, PDF, DOCX, RTF, HTML, SRT, VTT, CSV ou XML"
          >
            {importingFile ? <Loader2 size={13} aria-hidden="true" /> : <FileUp size={13} aria-hidden="true" />}
            {importingFile ? 'Lendo arquivo...' : 'Importar Arquivo'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILE_EXTENSIONS}
            className="sr-only"
            aria-label="Importar qualquer arquivo de texto (TXT, MD, PDF, DOCX, RTF, HTML, SRT, VTT)"
            onChange={(e) => {
              void handleImportFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="chip-btn"
            onClick={() => onChangeText('')}
            disabled={isGenerating || text.length === 0}
            aria-label="Limpar texto"
          >
            <Trash2 size={13} aria-hidden="true" />
            Limpar
          </button>
        </div>
      </div>

      <div className="editor-toolbar">
        <div className="chip-row" aria-label="Inserir pausas cronometradas">
          <span className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Timer size={13} aria-hidden="true" />
            Pausas:
          </span>
          <button type="button" className="chip-btn tabular" onClick={() => insertPauseTag('[pausa:500ms]')} disabled={isGenerating}>
            +0.5s
          </button>
          <button type="button" className="chip-btn tabular" onClick={() => insertPauseTag('[pausa:1s]')} disabled={isGenerating}>
            +1.0s
          </button>
          <button type="button" className="chip-btn tabular" onClick={() => insertPauseTag('[pausa:2s]')} disabled={isGenerating}>
            +2.0s
          </button>
        </div>

        <button
          type="button"
          className="chip-btn"
          onClick={onOpenLexicon}
          title="Abrir aba Dicionário para cadastrar ou editar siglas e termos"
        >
          <BookOpen size={13} aria-hidden="true" />
          Dicionário: {activeLexiconCount} siglas ativas
        </button>
      </div>

      <label htmlFor="tts-script-textarea" className="sr-only">
        Digite, cole ou arraste um arquivo (TXT, PDF, DOCX, RTF, MD, HTML, SRT)
      </label>
      <textarea
        id="tts-script-textarea"
        ref={textareaRef}
        className="script-textarea"
        placeholder="Digite, cole seu texto jurídico/estudo ou arraste um arquivo (PDF, DOCX, RTF, TXT, MD, HTML, SRT)... Use [pausa:500ms] se quiser pausas exatas."
        value={text}
        onChange={(e) => onChangeText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && canGenerate && !isGenerating && provider !== 'webspeech') {
            e.preventDefault();
            onGenerate();
          }
        }}
      />

      <div className="editor-footer">
        <div className="stats-row tabular" aria-live="polite">
          <span>{stats.chars} caracteres</span>
          <span>{stats.words} palavras</span>
          <span>{stats.lines} linhas</span>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn-primary btn-hero"
            onClick={onTogglePlayPausePreview}
            disabled={!canGenerate || isGenerating}
            title="Ouvir imediatamente com a voz selecionada (com Pausar e Retomar)"
          >
            {liveStatus === 'playing' ? (
              <>
                <Pause size={18} aria-hidden="true" />
                Pausar Áudio
              </>
            ) : liveStatus === 'paused' ? (
              <>
                <Play size={18} aria-hidden="true" />
                Retomar Áudio
              </>
            ) : (
              <>
                <Play size={18} aria-hidden="true" />
                Pré-visualizar Áudio
              </>
            )}
          </button>

          {liveStatus !== 'idle' && (
            <button
              type="button"
              className="btn-danger btn-hero-stop"
              onClick={onStopPreview}
              aria-label="Parar pré-visualização"
              title="Parar"
            >
              <Square size={16} aria-hidden="true" />
              Parar
            </button>
          )}

          {isGenerating ? (
            <button type="button" className="btn-danger btn-hero" onClick={onCancel}>
              <Square size={17} aria-hidden="true" />
              Cancelar Geração
            </button>
          ) : (
            <button
              type="button"
              className="btn-indigo btn-hero"
              onClick={onGenerate}
              disabled={!canGenerate || provider === 'webspeech'}
              title={
                provider === 'webspeech'
                  ? 'Web Speech só reproduz ao vivo (botão à esquerda). Para gerar MP3/WAV, escolha Piper Neural ou Piper Navegador.'
                  : 'Gerar MP3 + WAV + Legendas (Ctrl+Enter)'
              }
            >
              <Play size={18} aria-hidden="true" />
              Gerar Áudio (MP3 / WAV)
            </button>
          )}
        </div>
      </div>

      {isGenerating && progressLabel && (
        <div className="status-banner is-info" style={{ marginTop: 12 }} role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Loader2 size={16} aria-hidden="true" />
            {progressLabel}
          </span>
        </div>
      )}
    </section>
  );
}
