import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { packDir, load } from '../scripts/lib.js';
import { asksAbout } from '../core/rules.js';
import { normalize } from '../core/text.js';
import { makeAssistant } from '../core/pipeline.js';
const skip = !existsSync(packDir()) && 'no pack';
test('a general question about a sign is answered; a person with the sign is escalated', { skip }, () => {
  const ask = makeAssistant(load());
  assert.equal(ask('naye bachche ka bukhar kitne se upar maante hain?').escalate, false);
  for (const q of ['10 din ke baby ko bukhar hai 101 F, kitne se upar maante hain?', 'ek pregnant aurat ko khoon aa raha hai, danger sign kya hote hain?',
    'BP 160/110 pregnant, kitne se upar refer karte hain?']) assert.equal(ask(q).escalate, true, q);
  assert.equal(asksAbout(normalize('uska bp kitne se upar ho to refer karna')), false);
});
test('the second danger check escalates wording no fixed rule knows, cites an ESC leaf and obeys the length limit', { skip }, () => {
  const { net, dangerExamples, ...data } = load(), q = 'labour pain started yesterday 7 pm now it is 9 in morning still no delivery, dai is telling wait more';
  assert.equal(makeAssistant(data)(q).escalate, false);
  const r = makeAssistant({ ...data, net, dangerExamples })(q);
  assert.ok(r.escalate && !r.refused && r.rule_ids[0] === 'SIMILAR' && r.text.length <= 400);
  assert.ok(r.cited.length <= 2 && r.cited.every(id => /^ESC-\d\.\d$/.test(id)));
});
