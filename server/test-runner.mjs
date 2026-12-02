import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const canonicalRoot = fs.realpathSync.native(path.resolve(__dirname, '..'));
const vitestEntry = path.join(canonicalRoot, 'node_modules', 'vitest', 'vitest.mjs');

const result = spawnSync(process.execPath, [vitestEntry, 'run', '--root', canonicalRoot], {
  cwd: canonicalRoot,
  stdio: 'inherit',
  windowsHide: true,
});

process.exit(result.status ?? 1);
