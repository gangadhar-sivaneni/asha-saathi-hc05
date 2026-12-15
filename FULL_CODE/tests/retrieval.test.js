import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { load, packDir } from '../scripts/lib.js';
import { makeAssistant } from '../core/pipeline.js';
import { extract } from '../core/answer.js';
import { buildIndex } from '../core/retrieve.js';

const skip = !existsSync(join(packDir(), 'data', 'protocols'));
const ask = skip ? null : makeAssistant(load());

test('lookup selects the age row from the supplied text and retains its heading', () => {
  const section = { id:'IMM-2.2', title:'Schedule', group:'Visits',
    text:'| Age | Items |\n|---|---|\n| 6 weeks | Alpha |\n| 10 weeks | Beta |' };
  const result = extract(section, ['10','weeks'], buildIndex([section]));
  assert.match(result, /Age · Items\n10 weeks · Beta/);
  assert.doesNotMatch(result, /Alpha/);
});

test('routine lookup distinguishes timing, delayed courses and reactions', {skip}, () => {
  for (const [question, section, fact] of [
    ['Vaccine list for a fourteen weeks old infant', 'IMM-2.2', 'PCV-2'],
    ['Which headers are required in the visit list?', 'VIS-6.2','member_id'],
    ['10 hafte par kaun se tike?', 'IMM-2.2', 'Penta-2'],
    ['टीके 14 हफ्ते में कौन से हैं?', 'IMM-2.2', 'PCV-2'],
    ['Penta late hai, restart karna hai?', 'IMM-1.1', 'do not restart'],
    ['After an injection site reaction, what minimum gap between fIPV doses?', 'IMM-2.6','8 weeks'],
    ['पहला दूध जन्म के बाद कब पिलाना है?', 'HBNC-2.1','1 hour'],
    ['What columns belong in my visit list file?', 'VIS-6.2','member_id'],
    ['Visit list me due_this_week means?', 'VIS-1.2','next 6 days'],
    ['How to mix ORS in water?', 'CHD-1.1','1 litre'],
    ['What is the minimum ANC checkup schedule?', 'ANC-1.2','weeks'],
  ]) {
    const r = ask(question);
    assert.equal(r.type, 'ANSWER', question);
    assert.equal(r.cited[0], section, question);
    assert.ok(r.text.slice(0,400).toLowerCase().includes(fact.toLowerCase()), question);
    assert.deepEqual(r.sources.map(s => s.id),r.cited);
  }
});

test('years plus months does not select the infant vaccination table', {skip}, () => {
  for (const q of ['14 saal 3 mahine ki ladki ke liye HPV ka tika kitne dose?', 'HPV vaccine for a girl 14 years 2 months old']) {
    const result = ask(q);
    assert.equal(result.cited[0], 'IMM-2.5', q);
    assert.doesNotMatch(result.text, /Penta-1/);
  }
});
