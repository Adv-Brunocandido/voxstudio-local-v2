import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  ensurePiperBinary,
  getInstallProgress,
  getPiperDataDir,
  installPiperVoice,
  listPiperVoices,
  parseWavDurationMs,
  removePiperVoice,
  sanitizeCustomVoiceId,
  saveCustomVoiceMetadata,
  synthesizePiper,
} from './piper-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const SAPI_VOICES_SCRIPT_PATH = path.join(__dirname, 'sapi-voices.ps1');
const SAPI_SYNTH_SCRIPT_PATH = path.join(__dirname, 'sapi-synth.ps1');

const HOST = '127.0.0.1';
const PORT = Number.parseInt(process.env['PORT'] ?? '4178', 10) || 4178;
const SERVE_DIST = process.argv.includes('--serve-dist');
const MAX_JSON_BODY_BYTES = 512 * 1024;

let cachedSapiVoices = null;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function applySecurityHeaders(res, isStatic = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
  if (isStatic) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: data:; connect-src 'self' blob: https://huggingface.co https://*.hf.co https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; worker-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    );
  }
}

function sendJson(res, statusCode, payload) {
  applySecurityHeaders(res, false);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { ok: false, error: message });
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        req.destroy();
        reject(Object.assign(new Error('Payload exceeds 512 KB limit.'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON body.'), { statusCode: 400 }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function runPowerShellScript(scriptText, extraEnv = {}, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(scriptText, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-EncodedCommand', encoded],
      {
        env: { ...process.env, ...extraEnv },
        timeout: timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

function escapeXml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function inferLocaleFromVoiceName(voiceName) {
  const match = /^([a-z]{2,3}-[A-Z]{2})-/i.exec(voiceName);
  return match?.[1] ?? 'pt-BR';
}

async function getSapiVoices(forceRefresh = false) {
  if (process.platform !== 'win32') {
    return [];
  }
  if (cachedSapiVoices && !forceRefresh) {
    return cachedSapiVoices;
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'voxstudio-voices-'));
  const outFile = path.join(tmpDir, 'voices.json');
  try {
    const scriptText = await fs.readFile(SAPI_VOICES_SCRIPT_PATH, 'utf8');
    await runPowerShellScript(scriptText, { VOX_OUT_FILE: outFile }, 20000);
    const raw = await fs.readFile(outFile, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : [];
    cachedSapiVoices = list.map((v) => ({
      id: String(v.id ?? v.name ?? ''),
      name: String(v.name ?? v.id ?? ''),
      locale: String(v.locale ?? 'und'),
      gender: v.gender === 'Male' || v.gender === 'Female' ? v.gender : 'Neutral',
      description: String(v.description ?? ''),
      provider: 'sapi',
    }));
    return cachedSapiVoices;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function handleSapiSynthesize(body) {
  if (process.platform !== 'win32') {
    throw Object.assign(new Error('Windows SAPI is only available on win32 hosts.'), { statusCode: 400 });
  }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) {
    throw Object.assign(new Error('Text is required.'), { statusCode: 400 });
  }
  if (text.length > 20000) {
    throw Object.assign(new Error('Segment exceeds 20,000 characters.'), { statusCode: 400 });
  }

  const voice = typeof body.voice === 'string' ? body.voice.trim() : '';
  const ratePercent = typeof body.ratePercent === 'number' && Number.isFinite(body.ratePercent) ? body.ratePercent : 0;
  const sapiRate = Math.max(-5, Math.min(5, Math.round(ratePercent / 10)));

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'voxstudio-synth-'));
  const jobFile = path.join(tmpDir, 'job.json');
  const wavPath = path.join(tmpDir, 'out.wav');
  const metaPath = path.join(tmpDir, 'meta.json');

  try {
    await fs.writeFile(
      jobFile,
      JSON.stringify({ text, voice, rate: sapiRate, wavPath, metaPath }),
      'utf8'
    );
    const scriptText = await fs.readFile(SAPI_SYNTH_SCRIPT_PATH, 'utf8');
    await runPowerShellScript(scriptText, { VOX_JOB_FILE: jobFile }, 60000);

    const [wavBuffer, metaRaw] = await Promise.all([
      fs.readFile(wavPath),
      fs.readFile(metaPath, 'utf8').catch(() => '[]'),
    ]);

    const wavDurationMs = parseWavDurationMs(wavBuffer);
    const parsedMeta = JSON.parse(metaRaw);
    const boundaries = Array.isArray(parsedMeta) ? parsedMeta : [];
    if (boundaries.length > 0 && wavDurationMs !== null) {
      const last = boundaries[boundaries.length - 1];
      const computedLastDur = Math.max(80, wavDurationMs - Number(last.offsetMs ?? 0));
      last.durationMs = computedLastDur;
    }

    return {
      ok: true,
      audioBase64: wavBuffer.toString('base64'),
      mimeType: 'audio/wav',
      wordBoundaries: boundaries,
      durationMs: wavDurationMs,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function handleAzureVoices(body) {
  const key = typeof body.key === 'string' ? body.key.trim() : '';
  const region = typeof body.region === 'string' ? body.region.trim().toLowerCase() : '';
  if (!key || !/^[a-z0-9-]+$/.test(region)) {
    throw Object.assign(new Error('Valid Azure subscription key and region are required.'), { statusCode: 400 });
  }

  const upstream = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/voices/list`, {
    headers: { 'Ocp-Apim-Subscription-Key': key },
  });
  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => '');
    throw Object.assign(new Error(`Azure voices failed (${upstream.status}): ${errText.slice(0, 200)}`), {
      statusCode: upstream.status,
    });
  }
  const voices = await upstream.json();
  const normalized = (Array.isArray(voices) ? voices : []).map((v) => ({
    id: String(v.ShortName ?? ''),
    name: `${v.LocalName || v.DisplayName || v.ShortName} (${v.Locale})`,
    locale: String(v.Locale ?? 'en-US'),
    gender: v.Gender === 'Male' || v.Gender === 'Female' ? v.Gender : 'Neutral',
    description: String(v.VoiceType ?? 'Neural'),
    provider: 'azure',
  }));
  return { ok: true, voices: normalized };
}

async function handleAzureSynthesize(body) {
  const key = typeof body.key === 'string' ? body.key.trim() : '';
  const region = typeof body.region === 'string' ? body.region.trim().toLowerCase() : '';
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const voice = typeof body.voice === 'string' ? body.voice.trim() : '';
  const ratePercent = typeof body.ratePercent === 'number' && Number.isFinite(body.ratePercent) ? body.ratePercent : 0;
  const pitchSemitones =
    typeof body.pitchSemitones === 'number' && Number.isFinite(body.pitchSemitones)
      ? Math.max(-12, Math.min(12, body.pitchSemitones))
      : null;
  const pitchPercent = typeof body.pitchPercent === 'number' && Number.isFinite(body.pitchPercent) ? body.pitchPercent : 0;
  const format = typeof body.format === 'string' ? body.format : 'riff-24khz-16bit-mono-pcm';

  if (!key || !/^[a-z0-9-]+$/.test(region) || !text || !voice) {
    throw Object.assign(new Error('Azure key, region, voice, and text are required.'), { statusCode: 400 });
  }

  const locale = inferLocaleFromVoiceName(voice);
  const rateStr = `${ratePercent >= 0 ? '+' : ''}${Math.round(ratePercent)}%`;
  const pitchStr =
    pitchSemitones !== null
      ? `${pitchSemitones >= 0 ? '+' : ''}${pitchSemitones}st`
      : `${pitchPercent >= 0 ? '+' : ''}${Math.round(pitchPercent)}%`;
  const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${escapeXml(locale)}'><voice name='${escapeXml(voice)}'><prosody rate='${rateStr}' pitch='${pitchStr}'>${escapeXml(text)}</prosody></voice></speak>`;

  const upstream = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': format,
      'User-Agent': 'VoxStudioLocal/2.0',
    },
    body: ssml,
  });

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => '');
    throw Object.assign(new Error(`Azure synthesis failed (${upstream.status}): ${errText.slice(0, 200)}`), {
      statusCode: upstream.status,
    });
  }

  const arrayBuf = await upstream.arrayBuffer();
  const mimeType = format.includes('mp3') ? 'audio/mpeg' : 'audio/wav';
  return {
    ok: true,
    audioBase64: Buffer.from(arrayBuf).toString('base64'),
    mimeType,
    wordBoundaries: [],
  };
}

async function handleOpenAiCompatSynthesize(body) {
  const baseUrlRaw = typeof body.baseUrl === 'string' ? body.baseUrl.trim() : '';
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'tts-1';
  const voice = typeof body.voice === 'string' && body.voice.trim() ? body.voice.trim() : 'alloy';
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const speed = typeof body.speed === 'number' && Number.isFinite(body.speed) ? Math.max(0.25, Math.min(4.0, body.speed)) : 1.0;
  const responseFormat = body.responseFormat === 'mp3' ? 'mp3' : 'wav';

  let parsedUrl;
  try {
    parsedUrl = new URL(baseUrlRaw);
  } catch {
    throw Object.assign(new Error('Valid baseUrl is required.'), { statusCode: 400 });
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw Object.assign(new Error('Only http: and https: baseUrl protocols are allowed.'), { statusCode: 400 });
  }
  if (!text) {
    throw Object.assign(new Error('Text is required.'), { statusCode: 400 });
  }

  const endpoint = `${baseUrlRaw.replace(/\/+$/, '')}/audio/speech`;
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  let upstream;
  try {
    upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        input: text,
        voice,
        speed,
        response_format: responseFormat,
      }),
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw Object.assign(
      new Error(
        `Não foi possível conectar a ${baseUrlRaw}. Inicie seu servidor Kokoro-FastAPI local (porta 8880) ou clique em Provedores para configurar outra URL/API. (${detail})`
      ),
      { statusCode: 502 }
    );
  }

  if (!upstream.ok) {
    const errText = await upstream.text().catch(() => '');
    throw Object.assign(new Error(`OpenAI-compat synthesis failed (${upstream.status}): ${errText.slice(0, 200)}`), {
      statusCode: upstream.status,
    });
  }

  const arrayBuf = await upstream.arrayBuffer();
  return {
    ok: true,
    audioBase64: Buffer.from(arrayBuf).toString('base64'),
    mimeType: responseFormat === 'mp3' ? 'audio/mpeg' : 'audio/wav',
    wordBoundaries: [],
  };
}

async function handleUploadCustomVoiceFile(req) {
  const voiceId = sanitizeCustomVoiceId(req.headers['x-voice-id']);
  const fileKind = String(req.headers['x-file-kind'] ?? '').trim().toLowerCase();
  if (!voiceId || (fileKind !== 'onnx' && fileKind !== 'json')) {
    throw Object.assign(new Error('Cabeçalhos x-voice-id e x-file-kind (onnx|json) são obrigatórios.'), {
      statusCode: 400,
    });
  }

  const maxBytes = fileKind === 'onnx' ? 200 * 1024 * 1024 : 2 * 1024 * 1024;
  const dataDir = getPiperDataDir();
  await fs.mkdir(dataDir, { recursive: true });
  const finalName = fileKind === 'onnx' ? `${voiceId}.onnx` : `${voiceId}.onnx.json`;
  const destPath = path.join(dataDir, finalName);
  const partPath = `${destPath}.part-${Date.now()}`;

  let totalBytes = 0;
  await new Promise((resolve, reject) => {
    const out = fsSync.createWriteStream(partPath);
    let aborted = false;

    const fail = (err) => {
      if (aborted) return;
      aborted = true;
      req.destroy();
      out.destroy();
      reject(err);
    };

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        fail(
          Object.assign(new Error(`Arquivo excede o limite de ${Math.round(maxBytes / (1024 * 1024))} MB.`), {
            statusCode: 413,
          })
        );
      }
    });
    req.on('error', fail);
    out.on('error', fail);
    out.on('finish', resolve);
    req.pipe(out);
  }).catch(async (err) => {
    await fs.rm(partPath, { force: true }).catch(() => {});
    throw err;
  });

  if (fileKind === 'json') {
    try {
      const rawJson = await fs.readFile(partPath, 'utf8');
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || (!parsed.audio && !parsed.phoneme_id_map)) {
        throw new Error('Configuração .onnx.json inválida para modelo Piper.');
      }
    } catch (err) {
      await fs.rm(partPath, { force: true }).catch(() => {});
      throw Object.assign(new Error(err instanceof Error ? err.message : 'Arquivo .onnx.json inválido.'), {
        statusCode: 400,
      });
    }
  } else if (totalBytes < 1024) {
    await fs.rm(partPath, { force: true }).catch(() => {});
    throw Object.assign(new Error('Arquivo .onnx vazio ou corrompido.'), { statusCode: 400 });
  }

  await fs.rename(partPath, destPath);

  if (fileKind === 'onnx') {
    await ensurePiperBinary().catch(() => {});
    const rawNameHeader = String(req.headers['x-voice-name'] ?? voiceId);
    let decodedName = rawNameHeader;
    try {
      decodedName = decodeURIComponent(rawNameHeader);
    } catch {
      decodedName = rawNameHeader;
    }
    const voiceName = decodedName.trim().slice(0, 80);
    const voiceLocale = String(req.headers['x-voice-locale'] ?? 'pt-BR').trim().slice(0, 20);
    const voiceGender = String(req.headers['x-voice-gender'] ?? 'Neutral').trim();
    await saveCustomVoiceMetadata({
      id: voiceId,
      name: voiceName || voiceId,
      locale: voiceLocale || 'pt-BR',
      gender: voiceGender,
    });
  }

  const piperState = await listPiperVoices();
  return { ok: true, voiceId, fileKind, ...piperState };
}

async function serveStatic(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(DIST_DIR, `.${cleanPath}`);
  if (!resolved.startsWith(DIST_DIR)) {
    sendError(res, 403, 'Forbidden');
    return;
  }

  let targetPath = resolved;
  try {
    const stat = await fs.stat(targetPath);
    if (stat.isDirectory()) {
      targetPath = path.join(DIST_DIR, 'index.html');
    }
  } catch {
    if (path.extname(cleanPath) !== '') {
      sendError(res, 404, 'Asset not found.');
      return;
    }
    targetPath = path.join(DIST_DIR, 'index.html');
  }

  try {
    const data = await fs.readFile(targetPath);
    const ext = path.extname(targetPath).toLowerCase();
    applySecurityHeaders(res, true);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': targetPath.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(data);
  } catch {
    sendError(res, 404, 'Not found. Run "npm.cmd run build" before starting with --serve-dist.');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      const piperState = await listPiperVoices();
      const installedCount = piperState.voices.filter((v) => v.installed).length;
      sendJson(res, 200, {
        ok: true,
        version: '2.5.0',
        engine: 'voxstudio-local-v2',
        platform: process.platform,
        sapiAvailable: process.platform === 'win32',
        piperBinaryInstalled: piperState.binaryInstalled,
        piperInstalledCount: installedCount,
      });
      return;
    }

    if (req.method === 'GET' && (pathname === '/api/piper/voices' || pathname === '/api/piper/catalog')) {
      const refresh = url.searchParams.get('refresh') === '1';
      const piperState = await listPiperVoices({ refresh });
      sendJson(res, 200, { ok: true, ...piperState });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/piper/install-status') {
      sendJson(res, 200, { ok: true, active: getInstallProgress() });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/piper/install') {
      const body = await readJsonBody(req);
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId.trim() : '';
      if (!voiceId) {
        sendError(res, 400, 'voiceId is required.');
        return;
      }
      const installedVoice = await installPiperVoice(voiceId);
      const piperState = await listPiperVoices();
      sendJson(res, 200, { ok: true, voice: installedVoice, ...piperState });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/piper/upload-custom') {
      const result = await handleUploadCustomVoiceFile(req);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/piper/remove') {
      const body = await readJsonBody(req);
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId.trim() : '';
      if (!voiceId) {
        sendError(res, 400, 'voiceId is required.');
        return;
      }
      const removal = await removePiperVoice(voiceId);
      const piperState = await listPiperVoices();
      sendJson(res, 200, { ok: true, ...removal, ...piperState });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/piper/synthesize') {
      const body = await readJsonBody(req);
      const ac = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) ac.abort();
      };
      res.on('close', onClose);
      try {
        const result = await synthesizePiper({
          text: body.text,
          voiceId: typeof body.voice === 'string' ? body.voice.trim() : 'pt_BR-faber-medium',
          ratePercent: typeof body.ratePercent === 'number' ? body.ratePercent : 0,
          speaker: typeof body.speaker === 'number' ? body.speaker : undefined,
          signal: ac.signal,
        });
        sendJson(res, 200, result);
      } finally {
        res.off('close', onClose);
      }
      return;
    }

    if (req.method === 'GET' && pathname === '/api/sapi/voices') {
      const refresh = url.searchParams.get('refresh') === '1';
      const voices = await getSapiVoices(refresh);
      sendJson(res, 200, { ok: true, voices });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/sapi/synthesize') {
      const body = await readJsonBody(req);
      const result = await handleSapiSynthesize(body);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/azure/voices') {
      const body = await readJsonBody(req);
      const result = await handleAzureVoices(body);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/azure/synthesize') {
      const body = await readJsonBody(req);
      const result = await handleAzureSynthesize(body);
      sendJson(res, 200, result);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/openai-compat/synthesize') {
      const body = await readJsonBody(req);
      const result = await handleOpenAiCompatSynthesize(body);
      sendJson(res, 200, result);
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendError(res, 404, 'Unknown API endpoint.');
      return;
    }

    if (SERVE_DIST && (req.method === 'GET' || req.method === 'HEAD')) {
      await serveStatic(pathname, res);
      return;
    }

    sendError(res, 404, 'Not found.');
  } catch (err) {
    const statusCode = typeof err === 'object' && err !== null && 'statusCode' in err ? Number(err.statusCode) : 500;
    const message = err instanceof Error ? err.message : 'Internal server error';
    sendError(res, statusCode || 500, message);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[VoxStudio Local v2.5] API listening on http://${HOST}:${PORT}${SERVE_DIST ? ' (serving dist/)' : ''}`);
});
