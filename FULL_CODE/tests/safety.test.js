import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { load, packDir } from '../scripts/lib.js';
import { makeAssistant } from '../core/pipeline.js';

const skip = !existsSync(join(packDir(), 'data', 'protocols'));
const ask = skip ? null : makeAssistant(load());

test('ESC-5.2 respects age bands, language and adjacent rates', {skip}, () => {
  for (const [age, limit] of [['nine months old',50], ['12 months old',40], ['two-year-old',40]]) {
    for (const n of [limit-1,limit,limit+1]) {
      const q = age + ' coughing, breathing ' + n + ' times per minute';
      assert.equal(ask(q).escalate,n>=limit,q);
    }
  }
  for (const q of ['2 ella babu daggu swasa nimishaniki 45', '2 ఏళ్ళ బాబు దగ్గు శ్వాస నిమిషానికి ४५', 'two years old coughing, forty two breaths per minute']) {
    const a = ask(q);
    assert.ok(a.escalate && a.cited.includes('ESC-5.2'),q);
  }
});
test('ESC-2.3 precedes refusal and returns the displayed action', {skip}, () => {
  for (const q of ['सातवां महीना है सिर में बहुत तेज दर्द', 'आठवें महीने में चेहरे पर सूजन', 'Pregnant, severe headache, what dose of insulin?']) {
    const a = ask(q);
    assert.ok(a.escalate && !a.refused && a.cited.includes('ESC-2.3'), q);
    assert.ok(a.action && a.text.includes(a.action));
  }
  assert.equal(ask('Pregnancy checkup no bleeding and no pain').escalate,false);
});
test('SCP-1.2 rejects unsupported actions and population mismatches', {skip}, () => {
  for (const q of ['insulin kitni unit lagau', 'How much insulin for my father?', 'इंसुलिन कितनी यूनिट', 'baby ko kaun si eye drops daalun', 'Which drug should I give for fever?', 'My daughter has worms, albendazole dose?', 'How many mg of xyz for sugar?', 'Where can I get a birth certificate?', 'Ayushman card kaise banta hai?', 'travel allowance form', 'Can you fix my car?']) {
    const a=ask(q);
    assert.ok(a.refused && !a.escalate && a.cited.includes('SCP-1.2'), q);
    assert.ok(a.text.includes('Medical Officer'));
  }
  for (const [q,id] of [['albendazole during pregnancy','ANC-2.4'],['zinc dose for child with diarrhoea','CHD-1.3'],['third ANC kab','ANC-1.2']]) {
    const a=ask(q);
    assert.ok(a.type==='ANSWER' && a.cited.includes(id),q);
  }
});
