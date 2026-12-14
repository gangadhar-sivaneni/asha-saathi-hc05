// Runs the official evaluate.py on ../submission_dev, from inside the pack (pandas + numpy via uv).
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { packDir, ROOT } from './lib.js';

const r = spawnSync('uv', ['run', '--with', 'pandas', '--with', 'numpy', 'python', 'evaluate.py',
  '--submission', join(ROOT, 'submission_dev'), '--truth', join('data', 'dev_truth.jsonl')], { cwd: packDir(), stdio: 'inherit' });
process.exit(r.status ?? 1);
