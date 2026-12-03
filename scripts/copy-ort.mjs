import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DEST_DIR = path.join(PROJECT_ROOT, 'public', 'ort');

const ORT_FILES = [
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
];

const SEARCH_DIRS = [
  path.join(PROJECT_ROOT, 'node_modules', '@huggingface', 'transformers', 'dist'),
  path.join(PROJECT_ROOT, 'node_modules', 'onnxruntime-web', 'dist'),
];

async function copyOrtFiles() {
  await fs.mkdir(DEST_DIR, { recursive: true });
  let copiedCount = 0;

  for (const filename of ORT_FILES) {
    let sourcePath = null;
    for (const dir of SEARCH_DIRS) {
      const candidate = path.join(dir, filename);
      if (fsSync.existsSync(candidate)) {
        sourcePath = candidate;
        break;
      }
    }

    if (!sourcePath) {
      throw new Error(`Arquivo ONNX Runtime não encontrado em node_modules: ${filename}`);
    }

    const destPath = path.join(DEST_DIR, filename);
    await fs.copyFile(sourcePath, destPath);
    copiedCount += 1;
  }

  // Copy local piper-phonemize wrapper so browser Piper runs 100% same-origin with RAM-cached sessions
  const phonemizerSrc = path.join(
    PROJECT_ROOT,
    'node_modules',
    '@diffusionstudio',
    'vits-web',
    'dist',
    'piper-DeOu3H9E.js'
  );
  if (fsSync.existsSync(phonemizerSrc)) {
    await fs.copyFile(phonemizerSrc, path.join(DEST_DIR, 'piper-phonemize.mjs'));
    copiedCount += 1;
  }

  console.log(`[copy-ort] ${copiedCount} arquivos copiados para public/ort/.`);
}

copyOrtFiles().catch((err) => {
  console.error('[copy-ort] Erro:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
