import { Captions, Check, Copy, Download, Pause, Play, RotateCcw, SkipBack, SkipForward, Square } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import type { HistoryItem, ThemeMode } from '../core/types';

interface WaveformDeckProps {
  readonly item: HistoryItem | null;
  readonly theme: ThemeMode;
  readonly autoPlay: boolean;
}

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function readWavePalette(): { waveColor: string; progressColor: string; cursorColor: string } {
  const styles = window.getComputedStyle(document.documentElement);
  return {
    waveColor: styles.getPropertyValue('--wave-unplayed').trim() || '#4b5563',
    progressColor: styles.getPropertyValue('--wave-progress').trim() || '#10b981',
    cursorColor: styles.getPropertyValue('--wave-cursor').trim() || '#f8fafc',
  };
}

function triggerDownload(blobOrText: Blob | string, filename: string, mimeType: string): void {
  const blob = typeof blobOrText === 'string' ? new Blob([blobOrText], { type: mimeType }) : blobOrText;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WaveformDeck({ item, theme, autoPlay }: WaveformDeckProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const autoPlayRef = useRef<boolean>(autoPlay);
  autoPlayRef.current = autoPlay;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [zoomPx, setZoomPx] = useState(0);
  const [subtitleTab, setSubtitleTab] = useState<'srt' | 'vtt'>('srt');
  const [copied, setCopied] = useState(false);
  const [waveError, setWaveError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !item) {
      wsRef.current?.destroy();
      wsRef.current = null;
      setIsReady(false);
      setIsPlaying(false);
      setCurrentMs(0);
      setDurationMs(0);
      return;
    }

    setIsReady(false);
    setIsPlaying(false);
    setCurrentMs(0);
    setDurationMs(item.durationMs);
    setWaveError(null);

    const palette = readWavePalette();
    const ws = WaveSurfer.create({
      container,
      url: item.wavUrl,
      height: 86,
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      normalize: true,
      waveColor: palette.waveColor,
      progressColor: palette.progressColor,
      cursorColor: palette.cursorColor,
    });

    wsRef.current = ws;

    ws.on('ready', (durSec) => {
      setIsReady(true);
      setDurationMs(Math.round(durSec * 1000) || item.durationMs);
      ws.setPlaybackRate(playbackRate);
      if (zoomPx > 0) ws.zoom(zoomPx);
      if (autoPlayRef.current) {
        void ws.play().catch(() => {});
      }
    });

    ws.on('timeupdate', (sec) => {
      setCurrentMs(Math.round(sec * 1000));
    });

    ws.on('play', () => setIsPlaying(true));
    ws.on('pause', () => setIsPlaying(false));
    ws.on('finish', () => setIsPlaying(false));
    ws.on('error', (err) => {
      setWaveError(err instanceof Error ? err.message : 'Falha ao decodificar forma de onda.');
    });

    return () => {
      ws.destroy();
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };
  }, [item]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;
    const palette = readWavePalette();
    ws.setOptions({
      waveColor: palette.waveColor,
      progressColor: palette.progressColor,
      cursorColor: palette.cursorColor,
    });
  }, [theme]);

  useEffect(() => {
    if (wsRef.current && isReady) {
      wsRef.current.setPlaybackRate(playbackRate);
    }
  }, [playbackRate, isReady]);

  useEffect(() => {
    if (wsRef.current && isReady) {
      wsRef.current.zoom(zoomPx);
    }
  }, [zoomPx, isReady]);

  useEffect(() => {
    if (!item || !isReady) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || activeEl?.isContentEditable) {
        return;
      }
      e.preventDefault();
      void wsRef.current?.playPause();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, isReady]);

  const activeCue = useMemo(() => {
    if (!item || item.cues.length === 0) return null;
    return item.cues.find((c) => currentMs >= c.startMs && currentMs <= c.endMs) ?? null;
  }, [item, currentMs]);

  const subtitleText = item ? (subtitleTab === 'srt' ? item.srt : item.vtt) : '';

  const handleCopySubtitles = async (): Promise<void> => {
    if (!subtitleText) return;
    await navigator.clipboard.writeText(subtitleText).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const skipSeconds = (delta: number): void => {
    const ws = wsRef.current;
    if (!ws || !isReady) return;
    const next = Math.max(0, Math.min(ws.getDuration(), ws.getCurrentTime() + delta));
    ws.setTime(next);
  };

  return (
    <section className="panel" aria-label="Deck de áudio, forma de onda e legendas">
      <div className="panel-header">
        <h2 className="panel-title">
          <Captions size={15} aria-hidden="true" />
          Estúdio de Reprodução &amp; Legendas
        </h2>
        {item && (
          <div className="chip-row">
            <button
              type="button"
              className="btn-primary"
              style={{ height: 28, fontSize: 12, padding: '0 10px' }}
              onClick={() => triggerDownload(item.mp3Blob, `voxstudio-${item.id}.mp3`, 'audio/mpeg')}
            >
              <Download size={12} aria-hidden="true" />
              Baixar MP3
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => triggerDownload(item.wavBlob, `voxstudio-${item.id}.wav`, 'audio/wav')}
            >
              <Download size={12} aria-hidden="true" />
              Baixar WAV
            </button>
            <button
              type="button"
              className="chip-btn"
              disabled={!item.srt}
              onClick={() => triggerDownload(item.srt, `voxstudio-${item.id}.srt`, 'text/plain;charset=utf-8')}
            >
              <Download size={12} aria-hidden="true" />
              Baixar SRT
            </button>
            <button
              type="button"
              className="chip-btn"
              disabled={!item.vtt}
              onClick={() => triggerDownload(item.vtt, `voxstudio-${item.id}.vtt`, 'text/vtt;charset=utf-8')}
            >
              <Download size={12} aria-hidden="true" />
              Baixar VTT
            </button>
          </div>
        )}
      </div>

      {!item ? (
        <div className="deck-empty">
          <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Nenhum áudio gerado nesta sessão
          </p>
          <p className="muted-note">
            Escolha uma voz à esquerda, digite seu roteiro com pausas opcionais e clique em <strong>Gerar Áudio</strong>.
          </p>
        </div>
      ) : (
        <>
          {waveError && (
            <div className="status-banner is-error" style={{ marginBottom: 12 }}>
              <span>{waveError}</span>
            </div>
          )}

          <div className="wave-stage">
            <div ref={containerRef} />
          </div>

          <div className="wave-controls">
            <div className="transport-group">
              <button
                type="button"
                className="btn-primary"
                disabled={!isReady}
                onClick={() => void wsRef.current?.playPause()}
                aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
              >
                {isPlaying ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                {isPlaying ? 'Pausar' : 'Tocar'}
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => wsRef.current?.stop()}
                aria-label="Parar reprodução"
                title="Parar"
              >
                <Square size={13} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => skipSeconds(-5)}
                aria-label="Voltar 5 segundos"
                title="Voltar 5s"
              >
                <SkipBack size={13} aria-hidden="true" />
                -5s
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => skipSeconds(5)}
                aria-label="Avançar 5 segundos"
                title="Avançar 5s"
              >
                +5s
                <SkipForward size={13} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => wsRef.current?.setTime(0)}
                aria-label="Reiniciar do início"
                title="Reiniciar"
              >
                <RotateCcw size={13} aria-hidden="true" />
              </button>
            </div>

            <div className="chip-row">
              <span className="tabular" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {formatClock(currentMs)} / {formatClock(durationMs)}
              </span>

              <select
                aria-label="Velocidade de reprodução do player"
                className="select-input"
                style={{ width: 'auto', height: 30, fontSize: 12 }}
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
              >
                <option value={0.75}>0.75x</option>
                <option value={1}>1.0x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
              </select>

              <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                Zoom
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={10}
                  value={zoomPx}
                  onChange={(e) => setZoomPx(Number(e.target.value))}
                  aria-label="Zoom da forma de onda"
                  style={{ width: 72, accentColor: 'var(--accent)' }}
                />
              </label>
            </div>
          </div>

          <div className="karaoke-bar" aria-live="polite">
            <span>
              {activeCue
                ? activeCue.text
                : item.cues.length > 0
                  ? 'Pressione Tocar para acompanhar as legendas sincronizadas.'
                  : 'Nenhuma marcação de legenda gerada.'}
            </span>
            <span className="muted-note tabular">
              {item.cues.length} {item.cues.length === 1 ? 'legenda' : 'legendas'}
            </span>
          </div>

          <div className="subtitle-box">
            <div className="subtitle-tabs">
              <div className="chip-row" role="tablist" aria-label="Formato de legenda">
                <button
                  type="button"
                  role="tab"
                  aria-selected={subtitleTab === 'srt'}
                  className={`gender-btn${subtitleTab === 'srt' ? ' is-active' : ''}`}
                  onClick={() => setSubtitleTab('srt')}
                >
                  SRT
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={subtitleTab === 'vtt'}
                  className={`gender-btn${subtitleTab === 'vtt' ? ' is-active' : ''}`}
                  onClick={() => setSubtitleTab('vtt')}
                >
                  WebVTT
                </button>
              </div>

              <button
                type="button"
                className="icon-btn"
                style={{ height: 28, fontSize: 11 }}
                disabled={!subtitleText}
                onClick={() => void handleCopySubtitles()}
              >
                {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="subtitle-pre">{subtitleText || 'Sem conteúdo de legenda.'}</pre>
          </div>
        </>
      )}
    </section>
  );
}
