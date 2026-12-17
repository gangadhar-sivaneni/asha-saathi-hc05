// node scripts/train_chooser.js -> rules/chooser.json. Deterministic. Same rule as train_net.js: never train on tests/holdout.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CODE, opt, readSections } from './lib.js';
import { meaningsOf, normalize } from '../core/text.js';
import { chooserFeatures } from '../core/chooser.js';
const read = f => JSON.parse(readFileSync(join(CODE, 'rules', f), 'utf8'));
const sections = readSections(), synonyms = read('synonyms.json'), keywords = read('keywords.json'), meanings = meaningsOf(read('lexicon.json'));
const feats = q => chooserFeatures(normalize(q, synonyms).tokens, meanings), keep = +opt('keep', 0.6), EPOCHS = 25, RATE = 2;
const rows = [...read('examples.json').map(e => ({ f: feats(e.q), ids: e.ids, w: 1 })),
  ...sections.flatMap(s => [s.title, `${s.group} ${s.title}`, keywords[s.id] ?? s.title, ...s.text.split(/\n+|(?<=[.!?])\s+/).filter(x => x.length > 15)].map(q => ({ f: feats(q), ids: [s.id], w: 0.5 })))];
const ids = sections.map(s => s.id), n = ids.length, at = new Map(ids.map((id, i) => [id, i])), W = new Map(), B = new Float64Array(n);
for (let e = 0; e < EPOCHS; e++) for (let r = 0; r < rows.length; r++) {
  const row = rows[(r * 7919 + e) % rows.length], y = row.ids.map(id => at.get(id)).filter(i => i !== undefined);
  if (!y.length) continue;
  const z = Float64Array.from(B), k = 1 / Math.sqrt(row.f.length || 1), g = RATE / (1 + e * 0.15) * row.w;
  for (const x of row.f) { const w = W.get(x); if (w) for (let i = 0; i < n; i++) z[i] += w[i] * k; }
  const top = Math.max(...z);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += z[i] = Math.exp(z[i] - top);
  for (let i = 0; i < n; i++) { z[i] = ((y.includes(i) ? 1 / y.length : 0) - z[i] / sum) * g; B[i] += z[i] * 0.05; }
  for (const x of row.f) { let w = W.get(x); if (!w) W.set(x, w = new Float32Array(n)); for (let i = 0; i < n; i++) w[i] += z[i] * k; }
}
const w = {};
let kept = 0;
for (const [x, v] of [...W].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const row = [];
  v.forEach((value, i) => { if (Math.abs(value) >= keep) { row.push(i, Math.round(value * 10)); kept++; } });
  if (row.length) w[x] = row;
}
writeFileSync(opt('out', join(CODE, 'rules', 'chooser.json')), JSON.stringify({ ids, b: [...B].map(v => +v.toFixed(2)), w }) + '\n');
console.log(`trained on ${rows.length} texts, ${Object.keys(w).length} features, ${kept} weights`);
