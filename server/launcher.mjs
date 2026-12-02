import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PID_FILE = path.join(os.tmpdir(), 'voxstudio-local-v2.pid');
const HOST = '127.0.0.1';
const PORT = Number.parseInt(process.env['PORT'] ?? '4178', 10) || 4178;
const APP_URL = `http://${HOST}:${PORT}`;

const args = process.argv.slice(2);
const command = args.find((a) => !a.startsWith('--')) ?? 'start';
const noBrowser = args.includes('--no-browser');

async function isHealthy() {
  try {
    const res = await fetch(`${APP_URL}/api/health`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.ok === true);
  } catch {
    return false;
  }
}

function ensureBuilt() {
  const distIndex = path.join(PROJECT_ROOT, 'dist', 'index.html');
  if (fs.existsSync(distIndex)) return;

  console.log('[VoxStudio 2.0] Build de produção não encontrado. Compilando dist/...');
  const tscBin = path.join(PROJECT_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  const viteBin = path.join(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

  const tscRes = spawnSync(process.execPath, [tscBin, '--noEmit'], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (tscRes.status !== 0) {
    throw new Error('Falha na verificação TypeScript antes de iniciar.');
  }

  const viteRes = spawnSync(process.execPath, [viteBin, 'build'], {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (viteRes.status !== 0) {
    throw new Error('Falha no vite build antes de iniciar.');
  }
}

function openBrowserApp() {
  const browserCandidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];

  const browserExe = browserCandidates.find((p) => fs.existsSync(p));
  if (browserExe) {
    const browserProc = spawn(browserExe, [`--app=${APP_URL}`], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    browserProc.unref();
    return;
  }

  if (process.platform === 'win32') {
    const opener = spawn('cmd.exe', ['/c', 'start', '', APP_URL], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    opener.unref();
  }
}

async function handleStart() {
  ensureBuilt();

  if (await isHealthy()) {
    console.log(`[VoxStudio 2.0] Servidor já está ativo em ${APP_URL}`);
  } else {
    const serverScript = path.join(__dirname, 'index.mjs');
    const child = spawn(process.execPath, [serverScript, '--serve-dist'], {
      cwd: PROJECT_ROOT,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    if (child.pid) {
      fs.writeFileSync(PID_FILE, String(child.pid), 'utf8');
    }
    child.unref();

    const deadline = Date.now() + 8000;
    let ready = false;
    while (Date.now() < deadline) {
      if (await isHealthy()) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    if (!ready) {
      throw new Error(`Servidor não respondeu em ${APP_URL} dentro de 8 segundos.`);
    }
    console.log(`[VoxStudio 2.0] Servidor iniciado em ${APP_URL} (PID ${child.pid ?? '?'})`);
  }

  if (!noBrowser) {
    openBrowserApp();
  }
}

async function handleStop() {
  if (!fs.existsSync(PID_FILE)) {
    console.log('[VoxStudio 2.0] Nenhum arquivo PID encontrado.');
    return;
  }

  const raw = fs.readFileSync(PID_FILE, 'utf8').trim();
  const pid = Number.parseInt(raw, 10);
  if (Number.isFinite(pid) && pid > 0) {
    try {
      process.kill(pid);
      console.log(`[VoxStudio 2.0] Servidor encerrado (PID ${pid}).`);
    } catch {
      console.log(`[VoxStudio 2.0] Processo ${pid} já não estava ativo.`);
    }
  }
  fs.rmSync(PID_FILE, { force: true });
}

async function handleStatus() {
  const healthy = await isHealthy();
  const pid = fs.existsSync(PID_FILE) ? fs.readFileSync(PID_FILE, 'utf8').trim() : null;
  console.log(JSON.stringify({ healthy, url: APP_URL, pid }));
}

if (command === 'start') {
  await handleStart();
} else if (command === 'stop') {
  await handleStop();
} else if (command === 'status') {
  await handleStatus();
} else {
  console.error(`Comando desconhecido: ${command}. Use: start | stop | status`);
  process.exit(1);
}
