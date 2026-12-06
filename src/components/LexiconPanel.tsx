import {
  BookOpen,
  Download,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { preprocessSpeechText } from '../core/legalNormalizer';
import {
  DEFAULT_LEGAL_LEXICON,
  exportLexiconCsv,
  exportLexiconJson,
  parseImportedLexicon,
  type LexiconEntry,
} from '../core/lexicon';

interface LexiconPanelProps {
  readonly entries: readonly LexiconEntry[];
  readonly legalNormalize: boolean;
  readonly onChangeEntries: (next: LexiconEntry[]) => void;
  readonly onToggleLegalNormalize: (enabled: boolean) => void;
  readonly onTestRead: (expandedText: string) => void;
}

function downloadText(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LexiconPanel({
  entries,
  legalNormalize,
  onChangeEntries,
  onToggleLegalNormalize,
  onTestRead,
}: LexiconPanelProps) {
  const [term, setTerm] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(true);
  const [wholeWord, setWholeWord] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [previewSample, setPreviewSample] = useState(
    'O STF julgou o Art. 5º, § 2º, inciso IV do CPC/2015 envolvendo R$ 1.500,00 e 12,5% ao mês no PJe.'
  );
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.term.toLowerCase().includes(q) ||
        e.replacement.toLowerCase().includes(q) ||
        (e.category ?? '').toLowerCase().includes(q)
    );
  }, [entries, search]);

  const previewExpanded = useMemo(
    () => preprocessSpeechText(previewSample, entries, legalNormalize),
    [previewSample, entries, legalNormalize]
  );

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const cleanTerm = term.trim();
    const cleanRep = replacement.trim();
    if (!cleanTerm || !cleanRep) return;

    if (editingId) {
      onChangeEntries(
        entries.map((item) =>
          item.id === editingId
            ? { ...item, term: cleanTerm, replacement: cleanRep, caseSensitive, wholeWord }
            : item
        )
      );
      setEditingId(null);
    } else {
      const nextEntry: LexiconEntry = {
        id: `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        term: cleanTerm,
        replacement: cleanRep,
        caseSensitive,
        wholeWord,
        enabled: true,
        category: 'Personalizado',
      };
      onChangeEntries([nextEntry, ...entries]);
    }
    setTerm('');
    setReplacement('');
  };

  const handleEdit = (entry: LexiconEntry): void => {
    setEditingId(entry.id);
    setTerm(entry.term);
    setReplacement(entry.replacement);
    setCaseSensitive(entry.caseSensitive);
    setWholeWord(entry.wholeWord);
  };

  const handleToggle = (id: string): void => {
    onChangeEntries(entries.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e)));
  };

  const handleDelete = (id: string): void => {
    if (editingId === id) {
      setEditingId(null);
      setTerm('');
      setReplacement('');
    }
    onChangeEntries(entries.filter((e) => e.id !== id));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const raw = await file.text();
      const parsed = parseImportedLexicon(raw);
      if (parsed.length === 0) {
        setImportError('Nenhum verbete válido encontrado no arquivo (use JSON ou CSV term,replacement).');
        return;
      }
      const existingTerms = new Set(entries.map((item) => item.term.toLowerCase()));
      const merged = [...entries];
      for (const item of parsed) {
        if (!existingTerms.has(item.term.toLowerCase())) {
          merged.push(item);
        }
      }
      onChangeEntries(merged);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Falha ao importar arquivo.');
    }
  };

  return (
    <div className="subview-stack">
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <BookOpen size={16} aria-hidden="true" />
            Dicionário de Pronúncia &amp; Normalização Jurídica
          </h2>

          <div className="chip-row">
            <button
              type="button"
              className="chip-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={12} aria-hidden="true" />
              Importar JSON/CSV
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => downloadText(exportLexiconJson(entries), 'voxstudio-dicionario.json', 'application/json')}
            >
              <Download size={12} aria-hidden="true" />
              Exportar JSON
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => downloadText(exportLexiconCsv(entries), 'voxstudio-dicionario.csv', 'text/csv;charset=utf-8')}
            >
              <Download size={12} aria-hidden="true" />
              Exportar CSV
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => onChangeEntries([...DEFAULT_LEGAL_LEXICON])}
              title="Restaurar o pacote jurídico padrão"
            >
              <RotateCcw size={12} aria-hidden="true" />
              Restaurar Pacote Jurídico
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.txt"
              style={{ display: 'none' }}
              onChange={(ev) => void handleImportFile(ev)}
            />
          </div>
        </div>

        <label className="checkbox-row" style={{ marginBottom: 14 }}>
          <input
            type="checkbox"
            checked={legalNormalize}
            onChange={(e) => onToggleLegalNormalize(e.target.checked)}
          />
          <span>
            <strong>Normalização Jurídica Automática:</strong> converte <code>Art. 5º</code> → <em>artigo quinto</em>,{' '}
            <code>§ 2º</code> → <em>parágrafo segundo</em>, <code>inciso IV</code> → <em>inciso quarto</em>,{' '}
            <code>R$ 1.234,56</code> e <code>%</code> para leitura por extenso.
          </span>
        </label>

        {importError && <div className="status-banner is-error">{importError}</div>}

        <form className="lexicon-form" onSubmit={handleSubmit}>
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="lex-term-input">
                Verbete / Sigla / Expressão
              </label>
              <input
                id="lex-term-input"
                type="text"
                className="text-input"
                placeholder="Ex.: STF, CPC, PJe, Tutela Antecipada..."
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="lex-replacement-input">
                Como deve ser lido (Pronúncia)
              </label>
              <input
                id="lex-replacement-input"
                type="text"
                className="text-input"
                placeholder="Ex.: Supremo Tribunal Federal"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="lexicon-form-footer">
            <div className="chip-row">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                />
                Diferenciar maiúsculas/minúsculas
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={wholeWord}
                  onChange={(e) => setWholeWord(e.target.checked)}
                />
                Somente palavra inteira
              </label>
            </div>

            <div className="action-row">
              {editingId && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setEditingId(null);
                    setTerm('');
                    setReplacement('');
                  }}
                >
                  Cancelar edição
                </button>
              )}
              <button type="submit" className="btn-primary">
                <Plus size={14} aria-hidden="true" />
                {editingId ? 'Atualizar Verbete' : 'Adicionar Verbete'}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Pré-visualização &amp; Teste de Leitura</h3>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onTestRead(previewExpanded)}
          >
            <Play size={13} aria-hidden="true" />
            Testar Leitura com Voz Atual
          </button>
        </div>
        <div className="grid-2">
          <div className="field-group">
            <label className="field-label" htmlFor="lex-preview-input">
              Texto original
            </label>
            <textarea
              id="lex-preview-input"
              className="script-textarea"
              style={{ minHeight: 84 }}
              value={previewSample}
              onChange={(e) => setPreviewSample(e.target.value)}
            />
          </div>
          <div className="field-group">
            <span className="field-label">Como será enviado ao sintetizador</span>
            <div className="info-box" style={{ minHeight: 84, marginBottom: 0 }}>
              {previewExpanded || '—'}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            Verbetes Cadastrados ({filtered.length} de {entries.length})
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 200px', maxWidth: 280, minWidth: 0 }}>
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              className="text-input"
              placeholder="Filtrar sigla ou pronúncia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Filtrar verbetes"
            />
          </div>
        </div>

        <div className="lexicon-table">
          {filtered.length === 0 ? (
            <p className="muted-note">Nenhum verbete encontrado para o filtro atual.</p>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className={`lexicon-row${entry.enabled ? '' : ' is-disabled'}`}>
                <label className="checkbox-row" style={{ minWidth: 0 }}>
                  <input
                    type="checkbox"
                    checked={entry.enabled}
                    onChange={() => handleToggle(entry.id)}
                    aria-label={`Ativar ${entry.term}`}
                  />
                  <code className="lexicon-term">{entry.term}</code>
                </label>

                <span className="lexicon-arrow" aria-hidden="true">→</span>
                <span className="lexicon-rep">{entry.replacement}</span>

                <span className="muted-note">
                  {entry.category ?? 'Personalizado'}
                  {entry.caseSensitive ? ' · Aa' : ''}
                  {entry.wholeWord ? ' · Exata' : ''}
                </span>

                <div className="action-row">
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 28 }}
                    onClick={() => onTestRead(entry.replacement)}
                    title="Ouvir pronúncia"
                    aria-label={`Testar pronúncia de ${entry.term}`}
                  >
                    <Play size={12} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 28 }}
                    onClick={() => handleEdit(entry)}
                    title="Editar"
                    aria-label={`Editar ${entry.term}`}
                  >
                    <Pencil size={12} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 28 }}
                    onClick={() => handleDelete(entry.id)}
                    title="Excluir"
                    aria-label={`Excluir ${entry.term}`}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
