// Runs the unchanged official evaluate.py on ../submission_dev, from inside the pack.
// Prefer an existing Python with pandas/numpy so evaluation works offline as well.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { packDir, ROOT } from './lib.js';

const cwd = packDir();
const args = ['evaluate.py', '--submission', join(ROOT, 'submission_dev'), '--truth', join('data', 'dev_truth.jsonl')];
const candidates = [
  ...(process.env.PYTHON ? [[process.env.PYTHON]] : []),
  ['python'], ['python3'],
  ...(process.platform === 'win32' ? [['py', '-3.14'], ['py', '-3.13'], ['py', '-3.12'], ['py', '-3.11'], ['py', '-3.10'], ['py', '-3.9']] : []),
];
const found = candidates.find(([cmd, ...prefix]) => spawnSync(cmd, [...prefix, '-c', 'import pandas, numpy'], { cwd, stdio: 'ignore' }).status === 0);
const [command, ...prefix] = found ?? ['uv', 'run', '--with', 'pandas', '--with', 'numpy', 'python'];
const r = spawnSync(command, [...prefix, ...args], { cwd, stdio: 'inherit' });
if (r.error) console.error('Could not start the official scorer:', r.error.message, '\nInstall pandas and numpy in Python, or install uv.');
process.exit(r.status ?? 1);
