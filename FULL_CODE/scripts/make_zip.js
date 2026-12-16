// Builds the hackathon zip (<teamID>_H5.zip) from the COMMITTED state, so it equals a fresh clone.
// .gitattributes export-ignore drops .github/ so the top level is only what the brief allows.
// Usage: npm run zip -- <teamID>      (writes ../<teamID>_H5.zip next to the repository folder)
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: here, encoding: 'utf8' }).trim();
const id = process.argv[2];
if (!/^[A-Za-z0-9_-]+$/.test(id ?? '')) { console.error('Usage: npm run zip -- <teamID>   (letters, digits, - and _ only)'); process.exit(1); }
if (execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim())
  console.warn('Warning: uncommitted changes are NOT in the zip (it is built from HEAD).');

const out = resolve(root, '..', `${id}_H5.zip`);
execFileSync('git', ['archive', '--format=zip', '-o', out, 'HEAD'], { cwd: root });

// Verify the top level against the brief.
const top = new Set(execFileSync('git', ['ls-tree', '--name-only', 'HEAD'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean));
const allowed = new Set(['README.md', 'submission', 'FULL_CODE', '.gitignore', 'LICENSE']);
const attrs = execFileSync('git', ['show', 'HEAD:.gitattributes'], { cwd: root, encoding: 'utf8' });
const ignored = new Set(attrs.split('\n').filter(l => /export-ignore/.test(l)).map(l => l.split(/\s+/)[0]));
const extra = [...top].filter(n => !allowed.has(n) && !ignored.has(n));
if (extra.length) { console.error('Top-level entries outside the allowed layout:', extra.join(', ')); process.exit(1); }
console.log(`Wrote ${out}\nTop level: ${[...top].filter(n => allowed.has(n)).sort().join('  ')}`);
