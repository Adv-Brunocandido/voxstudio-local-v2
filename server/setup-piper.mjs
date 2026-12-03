import { ensurePiperBinary, installPiperVoice } from './piper-engine.mjs';

const ALL_PT_VOICES = [
  'pt_BR-dii-high',
  'pt_BR-faber-medium',
  'pt_BR-miro-high',
  'pt_BR-cadu-medium',
  'pt_BR-jeff-medium',
  'pt_BR-edresson-low',
  'pt_PT-tugao-medium',
];

const installAllPt = process.argv.includes('--all-pt');
const targets = installAllPt ? ALL_PT_VOICES : [process.argv[2] ?? 'pt_BR-faber-medium'];

console.log('[VoxStudio 2.0] Verificando motor Piper...');
const bin = await ensurePiperBinary();
console.log(`[VoxStudio 2.0] Piper pronto em: ${bin}`);

for (const voiceId of targets) {
  console.log(`[VoxStudio 2.0] Instalando voz neural "${voiceId}"...`);
  const installed = await installPiperVoice(voiceId);
  console.log(`[VoxStudio 2.0] Pronto: ${installed.name}`);
}

console.log(`[VoxStudio 2.0] ${targets.length} voz(es) neural(is) verificada(s).`);
