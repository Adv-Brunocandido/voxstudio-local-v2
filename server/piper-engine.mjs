import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { PIPER_CATALOG, PIPER_HF_BASE, findCatalogVoice } from './piper-catalog.mjs';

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

async function downloadFile(url, destPath) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'VoxStudioLocal/2.0' },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`Download falhou (${res.status}) para ${path.basename(destPath)}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  const tempPath = `${destPath}.part-${Date.now()}`;
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(tempPath, Buffer.from(arrayBuffer));
  await fs.rename(tempPath, destPath);
}

let binaryInstallPromise = null;

export async function ensurePiperBinary() {
  // Remove obsolete 2023.11.14-2 bin folder if present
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
    ? [catalogEntry.localFilename]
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
  const entry = findCatalogVoice(voiceId);
  if (!entry) {
    throw Object.assign(new Error(`Voz Piper não reconhecida no catálogo: ${voiceId}`), { statusCode: 400 });
  }

  const inFlight = activeVoiceInstalls.get(voiceId);
  if (inFlight) return inFlight;

  const job = (async () => {
    await ensurePiperBinary();
    const existing = resolveModelPaths(voiceId);
    if (existing) {
      return { ...entry, installed: true };
    }

    const destDir = getPiperDataDir();
    const modelDest = path.join(destDir, entry.localFilename);
    const configDest = `${modelDest}.json`;
    const modelUrl = `${PIPER_HF_BASE}/${entry.modelPath}`;
    const configUrl = `${modelUrl}.json`;

    await Promise.all([
      downloadFile(modelUrl, modelDest),
      downloadFile(configUrl, configDest),
    ]);

    return { ...entry, installed: true };
  })();

  activeVoiceInstalls.set(voiceId, job);
  try {
    return await job;
  } finally {
    activeVoiceInstalls.delete(voiceId);
  }
}

export async function listPiperVoices() {
  const catalogIds = new Set();
  const result = PIPER_CATALOG.map((entry) => {
    catalogIds.add(entry.localFilename);
    const found = resolveModelPaths(entry.id);
    return {
      id: entry.id,
      name: entry.name,
      locale: entry.locale,
      gender: entry.gender,
      quality: entry.quality,
      recommended: entry.recommended,
      sizeMb: entry.sizeMb,
      description: entry.description,
      provider: 'piper',
      installed: Boolean(found),
    };
  });

  for (const dir of [getPiperDataDir(), getLegacyPiperDir()]) {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const item of entries) {
        if (!item.isFile() || !item.name.endsWith('.onnx')) continue;
        if (catalogIds.has(item.name)) continue;
        const modelPath = path.join(dir, item.name);
        if (!fsSync.existsSync(`${modelPath}.json`)) continue;
        catalogIds.add(item.name);
        const id = item.name.replace(/\.onnx$/i, '');
        result.push({
          id,
          name: `${id} (Local Custom)`,
          locale: id.startsWith('pt_BR') ? 'pt-BR' : id.startsWith('pt_PT') ? 'pt-PT' : 'und',
          gender: 'Neutral',
          quality: 'custom',
          recommended: false,
          sizeMb: Math.round((fsSync.statSync(modelPath).size / (1024 * 1024)) * 10) / 10,
          description: 'Modelo ONNX Piper personalizado no diretório local',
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

export async function synthesizePiper({ text, voiceId, ratePercent = 0, signal }) {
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
      new Error(`Modelo Piper "${voiceId}" não está baixado localmente. Clique em "Instalar" ao lado da voz no catálogo.`),
      { statusCode: 400 }
    );
  }

  const clampedRate = Math.max(-50, Math.min(50, Number.isFinite(ratePercent) ? ratePercent : 0));
  const lengthScale = Math.max(0.55, Math.min(1.85, 1 / (1 + clampedRate / 100)));

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'voxstudio-piper-'));
  const wavPath = path.join(tmpDir, 'out.wav');

  try {
    await new Promise((resolve, reject) => {
      const child = execFile(
        piperExe,
        [
          '--model',
          resolved.modelPath,
          '--config',
          resolved.configPath,
          '--output-file',
          wavPath,
          '--length-scale',
          lengthScale.toFixed(2),
        ],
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
