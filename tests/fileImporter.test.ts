import { describe, expect, it } from 'vitest';
import {
  extractDocxXmlText,
  stripHtmlToText,
  stripRtfToText,
  stripSubtitlesToText,
} from '../src/core/fileImporter';

describe('fileImporter universal text extraction', () => {
  it('extracts Portuguese accented prose cleanly from RTF', () => {
    const rtf =
      '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}A\\u231?\\\'e3o de cobran\\\'e7a.\\par Segundo par\\\'e1grafo.}';
    const out = stripRtfToText(rtf);
    expect(out).toContain('Ação de cobrança.');
    expect(out).toContain('Segundo parágrafo.');
  });

  it('strips scripts/styles and preserves paragraphs in HTML', () => {
    const html =
      '<html><head><style>body{color:red}</style><script>alert(1)</script></head><body><h1>Senten&ccedil;a</h1><p>Primeiro bloco.</p><p>Segundo bloco.</p></body></html>';
    const out = stripHtmlToText(html);
    expect(out).not.toContain('alert(1)');
    expect(out).toContain('Primeiro bloco.');
    expect(out).toContain('Segundo bloco.');
  });

  it('strips sequence numbers and timestamps from SRT and VTT subtitles', () => {
    const srt = '1\n00:00:01,000 --> 00:00:03,000\nOlá Tribunal.\n\n2\n00:00:03,500 --> 00:00:06,000\nRecurso conhecido.';
    expect(stripSubtitlesToText(srt)).toBe('Olá Tribunal.\nRecurso conhecido.');

    const vtt = 'WEBVTT\n\n00:01.000 --> 00:04.000\n<i>Texto falado</i>';
    expect(stripSubtitlesToText(vtt)).toBe('Texto falado');
  });

  it('extracts paragraphs from DOCX word/document.xml', () => {
    const xml =
      '<w:document><w:body><w:p><w:r><w:t>Artigo quinto &amp; sexto.</w:t></w:r></w:p><w:p><w:r><w:t>Julgado procedente.</w:t></w:r></w:p></w:body></w:document>';
    expect(extractDocxXmlText(xml)).toBe('Artigo quinto & sexto.\n\nJulgado procedente.');
  });
});
