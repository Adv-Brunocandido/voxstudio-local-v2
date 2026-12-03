import { execFileSync, execSync } from 'node:child_process';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensurePiperBinary, getPiperDataDir, installPiperVoice } from './piper-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

const PERMANENT_PT_VOICES = [
  'pt_BR-dii-high',
  'pt_BR-faber-medium',
  'pt_BR-miro-high',
  'pt_BR-cadu-medium',
  'pt_BR-jeff-medium',
  'pt_BR-edresson-low',
  'pt_PT-tugao-medium',
];

function createWindowsShortcut(lnkPath, targetCmd, workingDir, description) {
  const psScript = [
    '$ws = New-Object -ComObject WScript.Shell',
    `$sc = $ws.CreateShortcut('${lnkPath.replace(/'/g, "''")}')`,
    `$sc.TargetPath = '${targetCmd.replace(/'/g, "''")}'`,
    `$sc.WorkingDirectory = '${workingDir.replace(/'/g, "''")}'`,
    `$sc.Description = '${description.replace(/'/g, "''")}'`,
    '$sc.Save()',
  ].join('; ');

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  execFileSync('powershell.exe', ['-NoProfile', '-EncodedCommand', encoded], {
    windowsHide: true,
    stdio: 'pipe',
  });
}

async function main() {
  console.log('=== Instalador Local — VoxStudio Local v2.4.0 ===');

  if (!fsSync.existsSync(path.join(PROJECT_ROOT, 'node_modules'))) {
    console.log('[1/4] Instalando dependências Node.js...');
    execSync('npm.cmd install', { cwd: PROJECT_ROOT, stdio: 'inherit' });
  } else {
    console.log('[1/4] Dependências Node.js já instaladas.');
  }

  if (!fsSync.existsSync(path.join(PROJECT_ROOT, 'dist', 'index.html')) || process.argv.includes('--rebuild')) {
    console.log('[2/4] Compilando aplicativo web/local (dist/)...');
    execSync('npm.cmd run build', { cwd: PROJECT_ROOT, stdio: 'inherit' });
  } else {
    console.log('[2/4] Build dist/ pronto.');
  }

  console.log(`[3/4] Instalando motor Piper e pacotes permanentes PT-BR/PT-PT em: ${getPiperDataDir()}`);
  const bin = await ensurePiperBinary();
  console.log(`      Piper ativo: ${bin}`);

  for (const voiceId of PERMANENT_PT_VOICES) {
    const res = await installPiperVoice(voiceId);
    console.log(`      ✓ ${res.name}`);
  }

  if (process.platform === 'win32') {
    console.log('[4/4] Criando atalhos de acesso rápido no Windows...');
    const startCmd = path.join(PROJECT_ROOT, 'Iniciar_VoxStudio.cmd');
    const desktopDir = path.join(os.homedir(), 'Desktop');
    const startMenuDir = path.join(
      process.env['APPDATA'] ?? path.join(os.homedir(), 'AppData', 'Roaming'),
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs'
    );
    const parentAppsLnk = path.join(path.dirname(PROJECT_ROOT), 'VoxStudio Local 2.0.lnk');

    const targets = [
      path.join(desktopDir, 'VoxStudio Local.lnk'),
      path.join(startMenuDir, 'VoxStudio Local.lnk'),
      parentAppsLnk,
    ];

    for (const lnk of targets) {
      if (fsSync.existsSync(path.dirname(lnk))) {
        createWindowsShortcut(
          lnk,
          startCmd,
          PROJECT_ROOT,
          'VoxStudio Local v2.4 — Estúdio & Leitor Neural Offline'
        );
        console.log(`      ✓ Atalho: ${lnk}`);
      }
    }
  }

  console.log('\nInstalação concluída! Dê um duplo clique no atalho "VoxStudio Local" ou em Iniciar_VoxStudio.cmd.');
}

main().catch((err) => {
  console.error('\nErro na instalação:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
