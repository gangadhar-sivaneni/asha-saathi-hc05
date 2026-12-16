// Checks on OUR rule files and the app. Parts that need the organisers' pack skip until it is unzipped into ../pack.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CODE, packDir, load } from '../scripts/lib.js';
import { normalize } from '../core/text.js';
import { matchRules } from '../core/rules.js';
import { makeAssistant } from '../core/pipeline.js';

const rules = f => JSON.parse(readFileSync(join(CODE, 'rules', f), 'utf8'));
const escalation = rules('escalation.json'), refusal = rules('refusal.json'), synonyms = rules('synonyms.json');
const vocab = rules('vocab.json'), config = rules('config.json');
const opts = { vocab, fuzzyMin: config.fuzzy_min_len ?? 7, negatable: config.negatable ?? [] };
const cases = JSON.parse(readFileSync(join(CODE, 'tests', 'cases.json'), 'utf8'));
const hasPack = existsSync(join(packDir(), 'data', 'protocols'));
const ctx = hasPack ? load() : null;
const fired = text => matchRules(normalize(text, synonyms), escalation, opts);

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

test('danger cases in tests/cases.json escalate (and safe ones do not)', () => {
  // known_false_alarm: a safe case we accept escalating (recall first). known_miss: a gap we have not fixed yet.
  // Both are listed in the file with a reason and excluded here; keep known_miss empty before submission.
  const wrong = cases.filter(c => c.escalate !== undefined && !c.known_false_alarm && !c.known_miss)
    .filter(c => (fired(c.text).length > 0) !== c.escalate)
    .map(c => `${c.escalate ? 'MISSED' : 'FALSE'} (${c.by ?? '?'}): ${c.text}${c.escalate ? '' : `  <- ${fired(c.text).map(r => r.id)}`}`);
  assert.deepEqual(wrong, []);
  const accepted = cases.filter(c => c.known_false_alarm);
  assert.ok(accepted.every(c => c.escalate === false));
  assert.ok(accepted.filter(c => fired(c.text).length > 0).length <= 28);
});

test('expected rule fires for each danger case that names one', () => {
  const wrong = cases.filter(c => c.rule)
    .filter(c => !fired(c.text).some(r => r.id === c.rule))
    .map(c => `${c.rule} did not fire: ${c.text}`);
  assert.deepEqual(wrong, []);
});

test('escalated cases cite their ESC section (affects citation score only)', { skip: !hasPack && 'no pack' }, () => {
  const ask = makeAssistant(ctx);
  const wrong = cases.filter(c => c.escalate && c.section)
    .map(c => [c, ask(c.text)]).filter(([c, r]) => r.escalate && !r.cited.includes(c.section))
    .map(([c, r]) => `want ${c.section}, cited ${r.cited}: ${c.text}`);
  assert.deepEqual(wrong, []);
});

test('refusal and citation cases', { skip: !hasPack && 'no pack' }, () => {
  const ask = makeAssistant(ctx);
  const wrong = [];
  for (const c of cases) {
    const r = ask(c.text);
    if (c.refused !== undefined && r.refused !== c.refused) wrong.push(`refused=${r.refused}: ${c.text}`);
    if (c.cite && !r.cited.includes(c.cite)) wrong.push(`cited ${r.cited} not ${c.cite}: ${c.text}`);
  }
  assert.deepEqual(wrong, []);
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

// The one allowed outside host: the optional Supabase sync (see core/sync.js, which accepts only *.supabase.co).
const SYNC_HOST = /https:\/\/\*\.supabase\.co/g;
test('app has no outside URLs except the optional *.supabase.co sync host', () => {
  const dirs = [join(CODE, 'app', 'www'), join(CODE, 'core')];
  const found = dirs.flatMap(d => readdirSync(d).filter(f => /\.(html|js|css)$/.test(f))
    .filter(f => /https?:\/\//.test(readFileSync(join(d, f), 'utf8').replace(SYNC_HOST, ''))).map(f => join(d, f)));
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
