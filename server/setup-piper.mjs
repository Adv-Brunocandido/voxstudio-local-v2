import { ensurePiperBinary, installPiperVoice } from './piper-engine.mjs';

const DEFAULT_VOICE = process.argv[2] ?? 'pt_BR-faber-medium';

console.log('[VoxStudio 2.0] Verificando binário Piper...');
const bin = await ensurePiperBinary();
console.log(`[VoxStudio 2.0] Piper pronto em: ${bin}`);

console.log(`[VoxStudio 2.0] Baixando voz neural "${DEFAULT_VOICE}"...`);
const installed = await installPiperVoice(DEFAULT_VOICE);
console.log(`[VoxStudio 2.0] Voz "${installed.name}" instalada com sucesso!`);
