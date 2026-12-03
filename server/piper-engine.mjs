import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  PIPER_HF_BASE,
  findCatalogVoice,
  findCatalogVoiceAsync,
  getFullPiperCatalog,
} from './piper-catalog.mjs';

const WORKER_SCRIPT_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'piper-worker.py');

export function getPiperDataDir() {
  if (process.platform === 'win32') {
    const appData = process.env['APPDATA'] ?? path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'voxstudio-piper');
  }
  return path.join(os.homedir(), '.local', 'share', 'voxstudio-piper');
}

function getLegacyPiperDir() {
  if (process.platform === 'win32') {
    const appData = process.env['APPDATA'] ?? path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'piper');
  }
  return path.join(os.homedir(), '.local', 'share', 'piper');
}

function getVenvDir() {
  return path.join(getPiperDataDir(), 'venv');
}

function getVenvPythonPath() {
  return process.platform === 'win32'
    ? path.join(getVenvDir(), 'Scripts', 'python.exe')
    : path.join(getVenvDir(), 'bin', 'python');
}

function getVenvPiperPath() {
  return process.platform === 'win32'
    ? path.join(getVenvDir(), 'Scripts', 'piper.exe')
    : path.join(getVenvDir(), 'bin', 'piper');
}

function execFileAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, ...options }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr?.trim() || stdout?.trim() || err.message));
        return;
      }
      resolve({ stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

export function findPiperBinary() {
  const explicit = process.env['VOXSTUDIO_PIPER_BIN'];
  if (explicit && fsSync.existsSync(explicit)) {
    return explicit;
  }

  const venvPiper = getVenvPiperPath();
  if (fsSync.existsSync(venvPiper)) {
    return venvPiper;
  }

  return null;
}

async function findCompatiblePython() {
  const candidates =
    process.platform === 'win32'
      ? [
          ['py', ['-3.12']],
          ['py', ['-3.13']],
          ['py', ['-3.14']],
          ['py', ['-3.11']],
          ['python', []],
          ['python3', []],
        ]
      : [
          ['python3.12', []],
          ['python3.13', []],
          ['python3.11', []],
          ['python3', []],
          ['python', []],
        ];

  for (const [cmd, baseArgs] of candidates) {
    try {
      const { stdout } = await execFileAsync(
        cmd,
        [...baseArgs, '-c', 'import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")'],
        { timeout: 10000 }
      );
      const parts = stdout.trim().split('.');
      const major = Number.parseInt(parts[0] ?? '0', 10);
      const minor = Number.parseInt(parts[1] ?? '0', 10);
      if (major === 3 && minor >= 9 && minor < 15) {
        return { cmd, baseArgs };
      }
    } catch {
      // Try next candidate
    }
  }

  throw new Error('Nenhum Python compatível (3.9–3.14) encontrado para instalar piper-tts.');
}

const installProgressByVoice = new Map();

export function getInstallProgress() {
  return Array.from(installProgressByVoice.entries()).map(([voiceId, info]) => ({
    voiceId,
    percent: info.percent,
    stage: info.stage,
  }));
}

async function downloadFile(url, destPath, onProgress) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'VoxStudioLocal/2.1' },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Download falhou (${res.status}) para ${path.basename(destPath)}`);
  }

  const totalBytes = Number(res.headers.get('content-length') ?? 0);
  const reader = res.body?.getReader();
  const tempPath = `${destPath}.part-${Date.now()}`;
  await fs.mkdir(path.dirname(destPath), { recursive: true });

  if (!reader) {
    const arrayBuffer = await res.arrayBuffer();
    await fs.writeFile(tempPath, Buffer.from(arrayBuffer));
    await fs.rename(tempPath, destPath);
    onProgress?.(100);
    return;
  }

  const chunks = [];
  let loaded = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.length;
        if (totalBytes > 0) {
          onProgress?.(Math.max(1, Math.min(99, Math.round((loaded / totalBytes) * 100))));
        }
      }
    }
    await fs.writeFile(tempPath, Buffer.concat(chunks));
    await fs.rename(tempPath, destPath);
    onProgress?.(100);
  } catch (err) {
    await fs.rm(tempPath, { force: true }).catch(() => {});
    throw err;
  }
}

let binaryInstallPromise = null;

export async function ensurePiperBinary() {
  const obsoleteBinDir = path.join(getPiperDataDir(), 'bin');
  if (fsSync.existsSync(obsoleteBinDir)) {
    await fs.rm(obsoleteBinDir, { recursive: true, force: true }).catch(() => {});
  }

  const existing = findPiperBinary();
  if (existing) return existing;

  if (binaryInstallPromise) return binaryInstallPromise;

  binaryInstallPromise = (async () => {
    const venvDir = getVenvDir();
    const venvPython = getVenvPythonPath();
    const venvPiper = getVenvPiperPath();

    await fs.mkdir(getPiperDataDir(), { recursive: true });

    if (!fsSync.existsSync(venvPython)) {
      const py = await findCompatiblePython();
      await execFileAsync(py.cmd, [...py.baseArgs, '-m', 'venv', venvDir], { timeout: 120000 });
    }

    await execFileAsync(
      venvPython,
      ['-m', 'pip', 'install', '--upgrade', '--disable-pip-version-check', 'piper-tts>=1.5.0'],
      { timeout: 300000, maxBuffer: 8 * 1024 * 1024 }
    );

    if (!fsSync.existsSync(venvPiper)) {
      throw new Error('piper executável não encontrado após instalar piper-tts.');
    }

    return venvPiper;
  })();

  try {
    return await binaryInstallPromise;
  } finally {
    binaryInstallPromise = null;
  }
}

function resolveModelPaths(voiceId) {
  const catalogEntry = findCatalogVoice(voiceId);
  const candidateNames = catalogEntry
    ? [catalogEntry.localFilename, `${voiceId}.onnx`]
    : [voiceId.endsWith('.onnx') ? voiceId : `${voiceId}.onnx`];

  const searchDirs = [getPiperDataDir(), getLegacyPiperDir()];
  for (const dir of searchDirs) {
    for (const fileName of candidateNames) {
      const modelPath = path.join(dir, fileName);
      const configPath = `${modelPath}.json`;
      if (fsSync.existsSync(modelPath) && fsSync.existsSync(configPath)) {
        return { modelPath, configPath };
      }
    }
  }
  return null;
}

const activeVoiceInstalls = new Map();

export async function installPiperVoice(voiceId) {
  const dataDir = getPiperDataDir();
  const entry = await findCatalogVoiceAsync(dataDir, voiceId);
  if (!entry) {
    throw Object.assign(new Error(`Voz Piper não reconhecida no catálogo oficial: ${voiceId}`), { statusCode: 400 });
  }

  const inFlight = activeVoiceInstalls.get(entry.id);
  if (inFlight) return inFlight;

  const job = (async () => {
    installProgressByVoice.set(entry.id, { percent: 5, stage: 'Preparando motor Piper...' });
    await ensurePiperBinary();
    const existing = resolveModelPaths(entry.id);
    if (existing) {
      return { ...entry, installed: true };
    }

    const modelDest = path.join(dataDir, entry.localFilename);
    const configDest = `${modelDest}.json`;
    const modelUrl = entry.modelUrl ?? `${PIPER_HF_BASE}/${entry.modelPath}`;
    const configUrl = entry.configUrl ?? `${modelUrl}.json`;

    await Promise.all([
      downloadFile(modelUrl, modelDest, (pct) => {
        installProgressByVoice.set(entry.id, { percent: pct, stage: `Baixando modelo (${pct}%)` });
      }),
      downloadFile(configUrl, configDest),
    ]);

    return { ...entry, installed: true };
  })();

  activeVoiceInstalls.set(entry.id, job);
  try {
    return await job;
  } finally {
    activeVoiceInstalls.delete(entry.id);
    installProgressByVoice.delete(entry.id);
  }
}

export function sanitizeCustomVoiceId(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\.onnx(\.json)?$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  if (cleaned.length < 2) {
    return null;
  }
  return cleaned;
}

const CUSTOM_VOICES_META_FILE = 'custom-voices.json';

export async function loadCustomVoicesMetadata() {
  const metaPath = path.join(getPiperDataDir(), CUSTOM_VOICES_META_FILE);
  try {
    const raw = await fs.readFile(metaPath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveCustomVoiceMetadata(entry) {
  const dataDir = getPiperDataDir();
  await fs.mkdir(dataDir, { recursive: true });
  const current = await loadCustomVoicesMetadata();
  current[entry.id] = {
    name: String(entry.name || entry.id),
    locale: String(entry.locale || 'pt-BR'),
    gender: entry.gender === 'Male' || entry.gender === 'Female' ? entry.gender : 'Neutral',
    addedAt: new Date().toISOString(),
  };
  await fs.writeFile(path.join(dataDir, CUSTOM_VOICES_META_FILE), JSON.stringify(current, null, 2), 'utf8');
}

export async function removeCustomVoiceMetadata(voiceId) {
  const dataDir = getPiperDataDir();
  const metaPath = path.join(dataDir, CUSTOM_VOICES_META_FILE);
  try {
    const current = await loadCustomVoicesMetadata();
    if (Object.prototype.hasOwnProperty.call(current, voiceId)) {
      delete current[voiceId];
      await fs.writeFile(metaPath, JSON.stringify(current, null, 2), 'utf8');
    }
  } catch {
    // Ignore cleanup error
  }
}

export async function removePiperVoice(voiceId) {
  const cleanId = path.basename(String(voiceId || '').trim()).replace(/\.onnx$/i, '');
  if (!cleanId) {
    throw Object.assign(new Error('voiceId inválido.'), { statusCode: 400 });
  }

  const dataDir = getPiperDataDir();
  const targets = [
    path.join(dataDir, `${cleanId}.onnx`),
    path.join(dataDir, `${cleanId}.onnx.json`),
  ];

  let removed = false;
  for (const target of targets) {
    if (fsSync.existsSync(target)) {
      await fs.rm(target, { force: true });
      removed = true;
    }
  }
  await removeCustomVoiceMetadata(cleanId);
  return { removed, voiceId: cleanId };
}

export async function listPiperVoices(options = {}) {
  const dataDir = getPiperDataDir();
  const [catalog, customMeta] = await Promise.all([
    getFullPiperCatalog(dataDir, Boolean(options.refresh)),
    loadCustomVoicesMetadata(),
  ]);
  const catalogFilenames = new Set();
  let installedDiskMb = 0;

  const result = catalog.map((entry) => {
    catalogFilenames.add(entry.localFilename);
    const found = resolveModelPaths(entry.id);
    if (found) {
      try {
        installedDiskMb += fsSync.statSync(found.modelPath).size / (1024 * 1024);
      } catch {
        // Ignore stat error
      }
    }
    return {
      id: entry.id,
      name: entry.name,
      locale: entry.locale,
      languageName: entry.languageName,
      gender: entry.gender,
      quality: entry.quality,
      recommended: entry.recommended,
      sizeMb: entry.sizeMb,
      numSpeakers: entry.numSpeakers ?? 1,
      description: entry.description,
      provider: 'piper',
      installed: Boolean(found),
    };
  });

  for (const dir of [dataDir, getLegacyPiperDir()]) {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const item of entries) {
        if (!item.isFile() || !item.name.endsWith('.onnx')) continue;
        if (catalogFilenames.has(item.name)) continue;
        const modelPath = path.join(dir, item.name);
        if (!fsSync.existsSync(`${modelPath}.json`)) continue;
        catalogFilenames.add(item.name);
        const sizeMb = Math.round((fsSync.statSync(modelPath).size / (1024 * 1024)) * 10) / 10;
        installedDiskMb += sizeMb;
        const id = item.name.replace(/\.onnx$/i, '');
        const meta = customMeta[id];
        const locale = meta?.locale || (id.startsWith('pt_BR') ? 'pt-BR' : id.startsWith('pt_PT') ? 'pt-PT' : 'und');
        const gender = meta?.gender || 'Neutral';
        result.push({
          id,
          name: meta?.name ? `${meta.name} (Personalizada)` : `${id} (Local Custom)`,
          locale,
          languageName: 'Personalizado',
          gender,
          quality: 'custom',
          recommended: false,
          sizeMb,
          numSpeakers: 1,
          description: 'Pacote ONNX Piper personalizado enviado pelo usuário',
          provider: 'piper',
          installed: true,
        });
      }
    } catch {
      // Directory may not exist yet
    }
  }

  return {
    binaryInstalled: Boolean(findPiperBinary()),
    installedDiskMb: Math.round(installedDiskMb * 10) / 10,
    voices: result,
  };
}

export function parseWavDurationMs(wavBuffer) {
  if (wavBuffer.length < 44) return null;
  if (wavBuffer.toString('ascii', 0, 4) !== 'RIFF' || wavBuffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }
  const byteRate = wavBuffer.readUInt32LE(28);
  if (!byteRate) return null;
  let offset = 12;
  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    if (chunkId === 'data') {
      return Math.round((chunkSize / byteRate) * 1000);
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return null;
}

let workerProcess = null;
let workerReadyPromise = null;
let workerNextReqId = 1;
let workerStdoutBuffer = '';
const workerPending = new Map();

function resetWorkerState(reason) {
  for (const [, job] of workerPending) {
    job.reject(new Error(reason));
  }
  workerPending.clear();
  workerStdoutBuffer = '';
  workerProcess = null;
  workerReadyPromise = null;
}

function ensureWarmPiperWorker() {
  const pyExe = getVenvPythonPath();
  if (!fsSync.existsSync(pyExe) || !fsSync.existsSync(WORKER_SCRIPT_PATH)) {
    return null;
  }
  if (workerReadyPromise && workerProcess && !workerProcess.killed) {
    return workerReadyPromise;
  }

  workerReadyPromise = new Promise((resolve, reject) => {
    const child = spawn(pyExe, ['-u', WORKER_SCRIPT_PATH], {
      cwd: path.dirname(pyExe),
      env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    workerProcess = child;
    workerStdoutBuffer = '';
    let settled = false;

    const readyTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Timeout iniciando worker Piper'));
      }
    }, 15000);

    child.stdout.on('data', (chunk) => {
      workerStdoutBuffer += chunk.toString('utf8');
      let nlIdx;
      while ((nlIdx = workerStdoutBuffer.indexOf('\n')) !== -1) {
        const line = workerStdoutBuffer.slice(0, nlIdx).trim();
        workerStdoutBuffer = workerStdoutBuffer.slice(nlIdx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.ready && !settled) {
            settled = true;
            clearTimeout(readyTimer);
            resolve(child);
            continue;
          }
          if (msg.id !== undefined && msg.id !== null) {
            const job = workerPending.get(msg.id);
            if (job) {
              workerPending.delete(msg.id);
              if (msg.ok) job.resolve();
              else job.reject(new Error(msg.error || 'Erro no worker Piper'));
            }
          }
        } catch {
          // Ignore non-JSON log lines
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(readyTimer);
      if (!settled) {
        settled = true;
        reject(err);
      }
      resetWorkerState(err.message);
    });

    child.on('exit', (code) => {
      clearTimeout(readyTimer);
      if (!settled) {
        settled = true;
        reject(new Error(`Worker Piper encerrou (${code ?? 'exit'})`));
      }
      resetWorkerState(`Worker Piper encerrou (${code ?? 'exit'})`);
    });
  });

  return workerReadyPromise;
}

async function synthesizeViaWarmWorker(payload, signal) {
  const ready = ensureWarmPiperWorker();
  if (!ready) return false;
  const child = await ready;
  if (!child.stdin || child.killed) return false;

  const id = workerNextReqId++;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      workerPending.delete(id);
      reject(new Error('Timeout na síntese Piper'));
    }, 90000);

    const onAbort = () => {
      clearTimeout(timer);
      workerPending.delete(id);
      reject(Object.assign(new Error('Síntese cancelada'), { name: 'AbortError' }));
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    workerPending.set(id, {
      resolve: () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve();
      },
      reject: (err) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
    });

    child.stdin.write(`${JSON.stringify({ id, ...payload })}\n`, 'utf8');
  });
  return true;
}

export function shutdownPiperWorker() {
  if (workerProcess && !workerProcess.killed) {
    workerProcess.kill();
  }
  resetWorkerState('Worker finalizado');
}

export async function synthesizePiper({ text, voiceId, ratePercent = 0, speaker, signal }) {
  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText) {
    throw Object.assign(new Error('Texto é obrigatório para síntese Piper.'), { statusCode: 400 });
  }
  if (cleanText.length > 20000) {
    throw Object.assign(new Error('Segmento excede o limite de 20.000 caracteres.'), { statusCode: 400 });
  }

  const piperExe = findPiperBinary();
  if (!piperExe) {
    throw Object.assign(
      new Error('Motor Piper não instalado ainda. Clique em "Instalar" em uma voz Piper ou execute `npm.cmd run setup:piper`.'),
      { statusCode: 400 }
    );
  }

  const resolved = resolveModelPaths(voiceId);
  if (!resolved) {
    throw Object.assign(
      new Error(`Modelo Piper "${voiceId}" não está baixado localmente. Clique em "Instalar" ao lado da voz no catálogo ou em Pacotes de Voz.`),
      { statusCode: 400 }
    );
  }

  const clampedRate = Math.max(-50, Math.min(100, Number.isFinite(ratePercent) ? ratePercent : 0));
  const lengthScale = Math.max(0.45, Math.min(2.0, 1 / (1 + clampedRate / 100)));

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'voxstudio-piper-'));
  const wavPath = path.join(tmpDir, 'out.wav');

  try {
    let usedWarm = false;
    try {
      usedWarm = await synthesizeViaWarmWorker(
        {
          text: cleanText,
          modelPath: resolved.modelPath,
          configPath: resolved.configPath,
          wavPath,
          lengthScale: Number(lengthScale.toFixed(2)),
          speaker: typeof speaker === 'number' && Number.isInteger(speaker) && speaker >= 0 ? speaker : null,
        },
        signal
      );
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        throw err;
      }
      usedWarm = false;
    }

    if (!usedWarm) {
      const args = [
        '--model',
        resolved.modelPath,
        '--config',
        resolved.configPath,
        '--output-file',
        wavPath,
        '--length-scale',
        lengthScale.toFixed(2),
      ];
      if (typeof speaker === 'number' && Number.isInteger(speaker) && speaker >= 0) {
        args.push('--speaker', String(speaker));
      }

      await new Promise((resolve, reject) => {
        const child = execFile(
          piperExe,
          args,
          {
            cwd: path.dirname(piperExe),
            env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
            timeout: 90000,
            maxBuffer: 2 * 1024 * 1024,
            windowsHide: true,
            ...(signal ? { signal } : {}),
          },
          (err, _stdout, stderr) => {
            if (err) {
              reject(new Error(stderr?.trim() || err.message));
              return;
            }
            resolve();
          }
        );
        child.stdin?.end(`${cleanText}\n`, 'utf8');
      });
    }

    const wavBuffer = await fs.readFile(wavPath);
    return {
      ok: true,
      audioBase64: wavBuffer.toString('base64'),
      mimeType: 'audio/wav',
      durationMs: parseWavDurationMs(wavBuffer),
      wordBoundaries: [],
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
