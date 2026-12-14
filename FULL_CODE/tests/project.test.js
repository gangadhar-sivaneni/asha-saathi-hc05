// Checks on OUR rule files and the app. Parts that need the organisers' pack skip until it is unzipped into ../pack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CODE, packDir, load } from '../scripts/lib.js';

const rules = f => JSON.parse(readFileSync(join(CODE, 'rules', f), 'utf8'));
const escalation = rules('escalation.json'), refusal = rules('refusal.json');
const vocab = rules('vocab.json');
const hasPack = existsSync(join(packDir(), 'data', 'protocols'));
const ctx = hasPack ? load() : null;

test('rule files are well formed', () => {
  const ids = new Set();
  for (const r of [...escalation, ...refusal]) {
    assert.ok(r.id && !ids.has(r.id), `duplicate or missing id: ${r.id}`);
    ids.add(r.id);
    assert.ok(Array.isArray(r.when) && r.when.length, `${r.id}: "when" must be a non-empty list`);
  }
  for (const r of escalation) assert.ok(r.section && r.sign && r.action, `${r.id}: needs section, sign, action`);
});

test('escalation.json and vocab.json match their source rules/escalation.src.mjs', () => {
  const r = spawnSync(process.execPath, [join(CODE, 'rules', 'escalation.src.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('every @NAME used in rules and vocab exists in rules/vocab.json', () => {
  const refs = JSON.stringify([escalation, refusal, vocab]).match(/@[A-Z0-9_]+/g) ?? [];
  assert.deepEqual([...new Set(refs)].filter(r => !(r.slice(1) in vocab)), []);
});

test('every rule cites a real leaf section', { skip: !hasPack && 'no pack' }, () => {
  const ids = new Set(ctx.sections.map(s => s.id));
  assert.deepEqual([...escalation, ...refusal].filter(r => r.section && !ids.has(r.section)).map(r => r.id), []);
});

test('every ESC leaf section has at least one danger rule', { skip: !hasPack && 'no pack' }, () => {
  const covered = new Set(escalation.map(r => r.section));
  const notSign = ctx.config.esc_not_a_sign ?? {};
  const missing = ctx.sections.filter(s => s.id.startsWith('ESC-') && !covered.has(s.id) && !(s.id in notSign)).map(s => s.id);
  assert.deepEqual(missing, [], 'add a rule, or list the section in rules/config.json "esc_not_a_sign" with a reason');
});

test('protocol book parses into 107 leaf sections', { skip: !hasPack && 'no pack' }, () => {
  assert.equal(ctx.sections.length, 107);
});

test('app has no outside URLs (offline guarantee)', () => {
  const dirs = [join(CODE, 'app', 'www'), join(CODE, 'core')];
  const found = dirs.flatMap(d => readdirSync(d).filter(f => /\.(html|js|css)$/.test(f))
    .filter(f => /https?:\/\//.test(readFileSync(join(d, f), 'utf8'))).map(f => join(d, f)));
  assert.deepEqual(found, []);
});

test('app languages: every string exists in all 5 languages with the same {placeholders}', () => {
  const STR = JSON.parse(readFileSync(join(CODE, 'app', 'www', 'strings.json'), 'utf8'));
  assert.deepEqual(Object.keys(STR).sort(), ['en', 'hi', 'hinglish', 'te', 'tenglish']);
  const ph = v => (v.match(/\{\w+\}/g) ?? []).sort().join();
  const bad = [];
  for (const [lang, o] of Object.entries(STR)) {
    for (const k of Object.keys(STR.en)) if (!(k in o) || !o[k].trim() || ph(o[k]) !== ph(STR.en[k])) bad.push(`${lang}.${k}`);
    for (const k of Object.keys(o)) if (!(k in STR.en)) bad.push(`${lang}.${k} (not in en)`);
  }
  assert.deepEqual(bad, []);
});
