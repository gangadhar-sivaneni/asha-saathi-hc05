// The cases bundled for the in-app "Safety check" must all pass on the shipped engine (so a failure on a phone means something broke).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CODE, packDir, load } from '../scripts/lib.js';
import { makeAssistant } from '../core/pipeline.js';
import { selftestCases } from '../scripts/selftest_cases.js';

const cases = selftestCases(CODE);
test('safety-check sample is balanced and non-empty', () => {
  const n = c => cases.filter(x => x[1] === c).length;
  assert.ok(n('E') >= 100 && n('N') >= 60 && n('R') >= 15, JSON.stringify([n('E'), n('N'), n('R')]));
});
test('every bundled safety-check case passes', { skip: !existsSync(join(packDir(), 'data', 'protocols')) && 'no pack' }, () => {
  const ask = makeAssistant(load());
  const bad = cases.filter(([text, want]) => {
    const r = ask(text);
    return want === 'E' ? !r.escalate : want === 'N' ? r.escalate : !r.refused;
  });
  assert.deepEqual(bad.map(b => b.join(' => ')), []);
});
