import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

const serverProc = spawn(process.execPath, [path.join(__dirname, 'index.mjs')], {
  cwd: PROJECT_ROOT,
  stdio: 'inherit',
  windowsHide: true,
});

const viteProc = spawn(
  process.execPath,
  [path.join(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '127.0.0.1', '--port', '5178'],
  {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    windowsHide: true,
  }
);

function shutdown(signal) {
  if (!serverProc.killed) serverProc.kill(signal);
  if (!viteProc.killed) viteProc.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

serverProc.on('exit', (code) => {
  if (code !== null && code !== 0) {
    if (!viteProc.killed) viteProc.kill('SIGTERM');
    process.exit(code);
  }
});

viteProc.on('exit', (code) => {
  if (code !== null && code !== 0) {
    if (!serverProc.killed) serverProc.kill('SIGTERM');
    process.exit(code);
  }
});
