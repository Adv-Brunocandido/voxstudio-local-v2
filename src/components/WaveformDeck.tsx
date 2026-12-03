import {
  Captions,
  Check,
  Copy,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { exportWithProsody } from '../core/audioPipeline';
import { attachRealtimeProsody, ratePercentToPlaybackRate, updateRealtimeProsody } from '../core/realtimeAudio';
import type { HistoryItem, ThemeMode } from '../core/types';

interface WaveformDeckProps {
  readonly item: HistoryItem | null;
  readonly theme: ThemeMode;
  readonly autoPlay: boolean;
  readonly ratePercent: number;
  readonly pitchSemitones: number;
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

export function WaveformDeck({
  item,
  theme,
  autoPlay,
  ratePercent,
  pitchSemitones,
}: WaveformDeckProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const autoPlayRef = useRef<boolean>(autoPlay);
  autoPlayRef.current = autoPlay;
  const rateRef = useRef<number>(ratePercent);
  rateRef.current = ratePercent;
  const pitchRef = useRef<number>(pitchSemitones);
  pitchRef.current = pitchSemitones;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [zoomPx, setZoomPx] = useState(0);
  const [subtitleTab, setSubtitleTab] = useState<'srt' | 'vtt'>('srt');
  const [copied, setCopied] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<'mp3' | 'wav' | null>(null);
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
      url: item.wavUrl ?? item.mp3Url,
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
      const media = ws.getMediaElement();
      attachRealtimeProsody(media, rateRef.current, pitchRef.current);
      if (zoomPx > 0) ws.zoom(zoomPx);
      if (autoPlayRef.current) {
        void ws.play().catch(() => {});
      }
    });

    ws.on('timeupdate', (sec) => {
      setCurrentMs(Math.round(sec * 1000));
    });

    ws.on('play', () => {
      const media = ws.getMediaElement();
      attachRealtimeProsody(media, rateRef.current, pitchRef.current);
      setIsPlaying(true);
    });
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

  // Real-time instantaneous pitch & speed update without restarting audio!
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !isReady) return;
    const media = ws.getMediaElement();
    updateRealtimeProsody(media, ratePercent, pitchSemitones);
  }, [ratePercent, pitchSemitones, isReady]);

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

  const handleDownloadAudio = async (fmt: 'mp3' | 'wav'): Promise<void> => {
    if (!item) return;
    const ext = fmt;
    const mime = fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav';
    if (fmt === 'wav' && !item.wavBlob) return;

    const needsProsodyRebake =
      !item.prosodyBaked &&
      item.rawSamples !== null &&
      (ratePercent !== 0 || pitchSemitones !== 0);

    if (!needsProsodyRebake) {
      const baseBlob = fmt === 'mp3' ? item.mp3Blob : item.wavBlob;
      if (!baseBlob) return;
      triggerDownload(baseBlob, `voxstudio-${item.id}.${ext}`, mime);
      return;
    }

    if (!item.rawSamples) return;
    setExportingFmt(fmt);
    try {
      const processedBlob = await exportWithProsody(
        item.rawSamples,
        item.sampleRate,
        ratePercent,
        pitchSemitones,
        fmt,
        item.mp3Bitrate
      );
      triggerDownload(processedBlob, `voxstudio-${item.id}.${ext}`, mime);
    } finally {
      setExportingFmt(null);
    }
  };

  const mp3SizeLabel = item
    ? `${Math.max(0.1, item.mp3Blob.size / (1024 * 1024)).toFixed(1)} MB`
    : '';

  const skipSeconds = (delta: number): void => {
    const ws = wsRef.current;
    if (!ws || !isReady) return;
    const next = Math.max(0, Math.min(ws.getDuration(), ws.getCurrentTime() + delta));
    ws.setTime(next);
  };

  const liveSpeedDisplay = ratePercentToPlaybackRate(ratePercent).toFixed(2);

  return (
    <section className="panel" aria-label="Deck de áudio, forma de onda e legendas">
      <div className="panel-header">
        <h2 className="panel-title">
          <Captions size={17} aria-hidden="true" />
          Reprodução, Download &amp; Legendas
        </h2>
        {item && (
          <div className="chip-row">
            <button
              type="button"
              className="btn-primary"
              disabled={exportingFmt !== null}
              onClick={() => void handleDownloadAudio('mp3')}
            >
              {exportingFmt === 'mp3' ? <Loader2 size={15} aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
              {exportingFmt === 'mp3' ? 'Processando MP3...' : `Baixar MP3 (${mp3SizeLabel})`}
            </button>
            <button
              type="button"
              className="chip-btn"
              disabled={exportingFmt !== null || !item.wavBlob}
              onClick={() => void handleDownloadAudio('wav')}
              title={
                item.wavBlob
                  ? 'Baixar áudio sem compressão em formato WAV'
                  : 'Áudio extenso (>3 min): exportação direta em MP3 otimizada para evitar travamentos de memória.'
              }
            >
              {exportingFmt === 'wav' ? <Loader2 size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
              Baixar WAV
            </button>
            <button
              type="button"
              className="chip-btn"
              disabled={!item.srt}
              onClick={() => triggerDownload(item.srt, `voxstudio-${item.id}.srt`, 'text/plain;charset=utf-8')}
            >
              <Download size={14} aria-hidden="true" />
              SRT
            </button>
            <button
              type="button"
              className="chip-btn"
              disabled={!item.vtt}
              onClick={() => triggerDownload(item.vtt, `voxstudio-${item.id}.vtt`, 'text/vtt;charset=utf-8')}
            >
              <Download size={14} aria-hidden="true" />
              VTT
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
            Escolha uma voz à esquerda e clique em <strong>Gerar Áudio (MP3 / WAV)</strong>. Ao tocar, você pode ajustar Tom e Velocidade ao vivo sem reiniciar!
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
                className="btn-primary btn-hero"
                disabled={!isReady}
                onClick={() => void wsRef.current?.playPause()}
                aria-label={isPlaying ? 'Pausar áudio' : 'Reproduzir áudio'}
              >
                {isPlaying ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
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
                <Square size={15} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => skipSeconds(-5)}
                aria-label="Voltar 5 segundos"
              >
                <SkipBack size={15} aria-hidden="true" />
                -5s
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => skipSeconds(5)}
                aria-label="Avançar 5 segundos"
              >
                +5s
                <SkipForward size={15} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="icon-btn"
                disabled={!isReady}
                onClick={() => wsRef.current?.setTime(0)}
                aria-label="Reiniciar do início"
              >
                <RotateCcw size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="chip-row">
              <span className="tabular" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
                {formatClock(currentMs)} / {formatClock(durationMs)}
              </span>

              <span className="privacy-pill tabular" title="Ajustado ao vivo pelos controles à esquerda">
                Ao vivo: {liveSpeedDisplay}x · {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} st
              </span>

              <label className="muted-note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                Zoom
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={10}
                  value={zoomPx}
                  onChange={(e) => setZoomPx(Number(e.target.value))}
                  aria-label="Zoom da forma de onda"
                  style={{ width: 84, accentColor: 'var(--accent)' }}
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
                disabled={!subtitleText}
                onClick={() => void handleCopySubtitles()}
              >
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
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
