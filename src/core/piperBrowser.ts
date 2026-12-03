import type { VoiceId as VitsVoiceId } from '@diffusionstudio/vits-web';
import type { VoiceOption } from './types';

export interface BrowserPiperEntry {
  readonly id: string;
  readonly vitsId: VitsVoiceId;
  readonly name: string;
  readonly locale: string;
  readonly gender: 'Male' | 'Female' | 'Neutral';
  readonly quality: string;
  readonly sizeMb: number;
  readonly recommended?: boolean;
  readonly description: string;
}

export const PIPER_BROWSER_CATALOG: readonly BrowserPiperEntry[] = [
  {
    id: 'pt_BR-faber-medium',
    vitsId: 'pt_BR-faber-medium',
    name: '[Masculina] Faber — Natural PT-BR (Recomendada)',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    recommended: true,
    description: 'Piper VITS PT-BR rodando direto no navegador (cache local OPFS)',
  },
  {
    id: 'pt_BR-edresson-low',
    vitsId: 'pt_BR-edresson-low',
    name: '[Masculina] Edresson — Rápida PT-BR',
    locale: 'pt-BR',
    gender: 'Male',
    quality: 'low',
    sizeMb: 60.3,
    description: 'Piper VITS PT-BR leve e rápida direto no navegador (OPFS)',
  },
  {
    id: 'pt_PT-tugao-medium',
    vitsId: 'pt_PT-tugão-medium',
    name: '[Masculina] Tugão — Portugal (PT-PT)',
    locale: 'pt-PT',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'Piper VITS Português Europeu direto no navegador (OPFS)',
  },
  {
    id: 'en_US-lessac-medium',
    vitsId: 'en_US-lessac-medium',
    name: '[Feminina] Lessac — Natural (EN-US)',
    locale: 'en-US',
    gender: 'Female',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'US English Piper VITS direto no navegador',
  },
  {
    id: 'en_US-ryan-medium',
    vitsId: 'en_US-ryan-medium',
    name: '[Masculina] Ryan — Natural (EN-US)',
    locale: 'en-US',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'US English male Piper VITS direto no navegador',
  },
  {
    id: 'en_GB-alan-medium',
    vitsId: 'en_GB-alan-medium',
    name: '[Masculina] Alan — British (EN-GB)',
    locale: 'en-GB',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'British English Piper VITS direto no navegador',
  },
  {
    id: 'es_ES-davefx-medium',
    vitsId: 'es_ES-davefx-medium',
    name: '[Masculina] Davefx — Español (ES-ES)',
    locale: 'es-ES',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'Spanish Piper VITS direto no navegador',
  },
  {
    id: 'es_MX-ald-medium',
    vitsId: 'es_MX-ald-medium',
    name: '[Masculina] Ald — Español (ES-MX)',
    locale: 'es-MX',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'Mexican Spanish Piper VITS direto no navegador',
  },
  {
    id: 'fr_FR-siwis-medium',
    vitsId: 'fr_FR-siwis-medium',
    name: '[Feminina] Siwis — Français (FR-FR)',
    locale: 'fr-FR',
    gender: 'Female',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'French Piper VITS direto no navegador',
  },
  {
    id: 'de_DE-thorsten-medium',
    vitsId: 'de_DE-thorsten-medium',
    name: '[Masculina] Thorsten — Deutsch (DE-DE)',
    locale: 'de-DE',
    gender: 'Male',
    quality: 'medium',
    sizeMb: 60.3,
    description: 'German Piper VITS direto no navegador',
  },
];

function resolveVitsVoiceId(voiceId: string): VitsVoiceId {
  const match = PIPER_BROWSER_CATALOG.find((v) => v.id === voiceId || v.vitsId === voiceId);
  return match?.vitsId ?? 'pt_BR-faber-medium';
}

export async function listBrowserPiperVoices(): Promise<VoiceOption[]> {
  let storedSet = new Set<string>();
  try {
    const vits = await import('@diffusionstudio/vits-web');
    const storedIds = await vits.stored();
    storedSet = new Set(storedIds);
  } catch {
    // OPFS may be unavailable in private browsing or SSR test context
  }

  return PIPER_BROWSER_CATALOG.map((entry) => ({
    id: entry.id,
    name: entry.name,
    locale: entry.locale,
    gender: entry.gender,
    quality: entry.quality,
    sizeMb: entry.sizeMb,
    description: entry.description,
    provider: 'piper-browser',
    installed: storedSet.has(entry.vitsId) || storedSet.has(entry.id as VitsVoiceId),
    ...(entry.recommended ? { recommended: true } : {}),
  }));
}

export async function downloadBrowserPiperVoice(
  voiceId: string,
  onProgress?: (percent: number, label: string) => void
): Promise<void> {
  const vits = await import('@diffusionstudio/vits-web');
  const vitsId = resolveVitsVoiceId(voiceId);
  onProgress?.(5, `Baixando modelo Piper ${voiceId} para o navegador (~60 MB)...`);
  await vits.download(vitsId, (prog) => {
    if (prog.total > 0) {
      const pct = Math.max(1, Math.min(99, Math.round((prog.loaded / prog.total) * 100)));
      onProgress?.(pct, `Baixando ${voiceId} no navegador: ${pct}%`);
    }
  });
  onProgress?.(100, `Voz ${voiceId} armazenada no navegador.`);
}

export async function removeBrowserPiperVoice(voiceId: string): Promise<void> {
  const vits = await import('@diffusionstudio/vits-web');
  const vitsId = resolveVitsVoiceId(voiceId);
  await vits.remove(vitsId);
}

export async function synthesizePiperBrowser(
  text: string,
  voiceId: string,
  onProgress?: (percent: number, label: string) => void
): Promise<Blob> {
  const vits = await import('@diffusionstudio/vits-web');
  const vitsId = resolveVitsVoiceId(voiceId);
  const storedIds = await vits.stored().catch(() => [] as VitsVoiceId[]);
  if (!storedIds.includes(vitsId)) {
    onProgress?.(5, `Baixando modelo Piper ${voiceId} (~60 MB na 1ª execução)...`);
  }

  const blob = await vits.predict({ text: text.trim(), voiceId: vitsId }, (prog) => {
    if (prog.total > 0) {
      const pct = Math.max(1, Math.min(99, Math.round((prog.loaded / prog.total) * 100)));
      onProgress?.(pct, `Baixando ${voiceId} (OPFS): ${pct}%`);
    }
  });
  onProgress?.(100, 'Síntese Piper Navegador pronta.');
  return blob;
}
