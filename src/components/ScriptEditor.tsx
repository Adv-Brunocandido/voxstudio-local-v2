import { Eraser, FileText, FileUp, Loader2, Play, Sparkles, Square, Timer, Trash2, Volume2 } from 'lucide-react';
import { useRef } from 'react';
import { countStats } from '../core/pauseParser';
import { stripMarkdownForTts } from '../core/textCleaner';
import type { ProviderId } from '../core/types';

interface ScriptEditorProps {
  readonly text: string;
  readonly provider: ProviderId;
  readonly isGenerating: boolean;
  readonly progressLabel: string | null;
  readonly canGenerate: boolean;
  readonly onChangeText: (next: string) => void;
  readonly onGenerate: () => void;
  readonly onCancel: () => void;
  readonly onSpeakLive: () => void;
}

const SAMPLE_SCRIPT_PT =
  'Olá! Bem-vindo ao VoxStudio Local dois ponto um. [pausa:600ms] Conforme o Art. 5º do CPC e entendimento do STF, os honorários de R$ 1.500,00 têm acréscimo de 10% ao ano — agora exportados em MP3, WAV e SRT.';

export function ScriptEditor({
  text,
  provider,
  isGenerating,
  progressLabel,
  canGenerate,
  onChangeText,
  onGenerate,
  onCancel,
  onSpeakLive,
}: ScriptEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
    const content = await file.text();
    onChangeText(content.slice(0, 100000));
  };

  return (
    <section className="panel" aria-label="Editor de roteiro e síntese">
      <div className="panel-header">
        <h2 className="panel-title">
          <FileText size={15} aria-hidden="true" />
          Roteiro de Voz
        </h2>
        <div className="chip-row">
          <button
            type="button"
            className="chip-btn"
            onClick={() => onChangeText(SAMPLE_SCRIPT_PT)}
            disabled={isGenerating}
          >
            <Sparkles size={12} aria-hidden="true" />
            Exemplo PT-BR
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => onChangeText(stripMarkdownForTts(text))}
            disabled={isGenerating || text.trim().length === 0}
            title="Remove cabeçalhos, tabelas, links e marcações Markdown mantendo as tags [pausa:...]"
          >
            <Eraser size={12} aria-hidden="true" />
            Limpar Markdown
          </button>
          <button
            type="button"
            className="chip-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isGenerating}
          >
            <FileUp size={12} aria-hidden="true" />
            Importar TXT/MD
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.srt,.vtt,text/plain"
            className="sr-only"
            aria-label="Selecionar arquivo de texto"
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
            <Trash2 size={12} aria-hidden="true" />
            Limpar
          </button>
        </div>
      </div>

      <div className="editor-toolbar">
        <div className="chip-row" aria-label="Inserir pausas cronometradas">
          <span className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Timer size={12} aria-hidden="true" />
            Inserir pausa:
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
      </div>

      <label htmlFor="tts-script-textarea" className="sr-only">
        Digite ou cole o texto a ser sintetizado
      </label>
      <textarea
        id="tts-script-textarea"
        ref={textareaRef}
        className="script-textarea"
        placeholder="Digite o texto a ser sintetizado... Use [pausa:500ms] ou [pausa:1.5s] para inserir silêncio exato entre frases. Textos longos e Markdown são divididos automaticamente."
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
          <span>
            {stats.pauseCount} {stats.pauseCount === 1 ? 'pausa' : 'pausas'} ({(stats.totalPauseMs / 1000).toFixed(1)}s)
          </span>
        </div>

        <div className="action-row">
          <button
            type="button"
            className="btn-secondary"
            onClick={onSpeakLive}
            disabled={!canGenerate || isGenerating}
            title="Reproduz diretamente pelo sintetizador Web Speech do navegador"
          >
            <Volume2 size={15} aria-hidden="true" />
            Ouvir ao vivo
          </button>

          {isGenerating ? (
            <button type="button" className="btn-danger" onClick={onCancel}>
              <Square size={14} aria-hidden="true" />
              Cancelar
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={onGenerate}
              disabled={!canGenerate || provider === 'webspeech'}
              title={
                provider === 'webspeech'
                  ? 'Web Speech só reproduz ao vivo. Use Piper Neural, Piper Navegador, Kokoro, SAPI ou Azure para gerar MP3 + WAV + SRT.'
                  : 'Gerar MP3 + WAV + Legendas (Ctrl+Enter)'
              }
            >
              <Play size={15} aria-hidden="true" />
              Gerar Áudio
            </button>
          )}
        </div>
      </div>

      {isGenerating && progressLabel && (
        <div className="status-banner is-info" style={{ marginTop: 12 }} role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Loader2 size={15} aria-hidden="true" />
            {progressLabel}
          </span>
        </div>
      )}
    </section>
  );
}
