import { Download, History, Play, Trash2 } from 'lucide-react';
import type { HistoryItem } from '../core/types';

interface HistoryStripProps {
  readonly items: readonly HistoryItem[];
  readonly activeId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onRemove: (id: string) => void;
}

function downloadMp3(blob: Blob, id: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `voxstudio-${id}.mp3`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function HistoryStrip({ items, activeId, onSelect, onRemove }: HistoryStripProps) {
  return (
    <section className="panel" aria-label="Histórico da sessão">
      <div className="panel-header">
        <h2 className="panel-title">
          <History size={15} aria-hidden="true" />
          Histórico da Sessão
        </h2>
        <span className="muted-note tabular">{items.length} itens</span>
      </div>

      {items.length === 0 ? (
        <p className="muted-note">Os áudios gerados nesta sessão aparecerão aqui para comparação e download em MP3/WAV.</p>
      ) : (
        <div className="history-list">
          {items.map((item) => {
            const isActive = item.id === activeId;
            return (
              <div key={item.id} className={`history-row${isActive ? ' is-active' : ''}`}>
                <div className="history-info">
                  <p className="history-text">{item.previewText}</p>
                  <span className="history-meta tabular">
                    {item.voiceName} · {(item.durationMs / 1000).toFixed(1)}s · {item.createdAt}
                  </span>
                </div>
                <div className="action-row">
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 30 }}
                    onClick={() => downloadMp3(item.mp3Blob, item.id)}
                    aria-label={`Baixar MP3 de ${item.previewText}`}
                    title="Baixar MP3"
                  >
                    <Download size={12} aria-hidden="true" />
                    MP3
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 30 }}
                    onClick={() => onSelect(item.id)}
                    aria-label={`Carregar ${item.previewText} no player`}
                  >
                    <Play size={12} aria-hidden="true" />
                    Abrir
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 30 }}
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remover ${item.previewText} do histórico`}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
