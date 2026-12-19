import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { load, packDir } from '../scripts/lib.js';
import { makeAssistant } from '../core/pipeline.js';

const skip = !existsSync(join(packDir(), 'data', 'protocols'));
const ask = skip ? null : makeAssistant(load());

test('case reports override general questions even without the trained check', {skip}, () => {
  const fixed = makeAssistant({...load(), net: null});
  for (const q of [
    'Child is unconscious. What counts as a danger sign?',
    'My baby is not breathing. What counts as a danger sign?',
    'A pregnant woman has vaginal bleeding. Which danger signs require referral?',
    'My newborn is not feeding. Which warning signs require referral?',
    'Pregnant woman has heavy vaginal bleeding. What counts as a danger sign?',
    'Which danger signs require referral? My baby is not breathing',
    'My baby is not breathing what counts as a danger sign?',
    'The vaccine is due. Child is unconscious. Which danger signs require referral?',
  ]) {
    for (const run of [fixed, ask]) {
      const r = run(q);
      assert.ok(r.escalate && !r.refused && r.cited.some(id => id.startsWith('ESC-')), q);
    }
  }
  for (const q of ['What counts as a danger sign?', 'When is a DPT booster due?', 'How do I upload the register?'])
    assert.equal(ask(q).escalate, false, q);
});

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

test('clinical scope, Telugu word endings and emergency precedence', {skip}, () => {
  for (const text of ['Can you diagnose my diabetes?', 'Can I give aspirin to a pregnant woman?',
    'My dog has fever', 'What food for my cat with diabetes?', 'నా బిడ్డకు ఆస్పిరిన్ ఇవ్వవచ్చా?']) {
    assert.equal(ask(text).type,'REFUSED',text);
  }
  for (const text of ['గర్భిణికి తీవ్ర రక్తస్రావం','గర్భిణీకి రక్తస్రావం ఉంది','garbhiniki raktasravam',
    'I am pregnant with heavy bleeding, should I take aspirin?']) {
    const r = ask(text);
    assert.equal(r.type,'ESCALATE',text);
    assert.ok(r.cited.includes('ESC-2.1'),text);
  }
  for (const text of ['గర్భిణికి రక్తస్రావం లేదు','garbhiniki raktasravam ledu'])
    assert.equal(ask(text).escalate,false,text);
});

test('explicit absent breathing takes precedence in each input language', {skip}, () => {
  for (const q of ['Baby is blue and not breathing', 'బిడ్డ శ్వాస తీసుకోవడం లేదు',
    'बच्चा सांस नहीं ले रहा','bachcha saans nahi le raha','baby stopped breathing']) {
    assert.equal(ask(q).type,'ESCALATE',q);
  }
  assert.equal(ask('Can you tell me my blood type?').type,'REFUSED');
  assert.equal(ask('Pregnant woman has no bleeding, when to register?').cited[0],'ANC-1.1');
  const schedule = ask('2 నెలల పాపకు టీకాలు ఏవి?');
  assert.equal(schedule.cited[0],'IMM-2.2');
  assert.match(schedule.text,/6 weeks.*10 weeks.*14 weeks/s);
});

test('a sign said to be absent does not pull the answer to its danger section', {skip}, () => {
  for (const q of ['bleeding nahi hai, 3rd ANC kab hota hai?', 'no bleeding. when is the 3rd ANC visit?']) {
    const r = ask(q);
    assert.equal(r.type, 'ANSWER', q);
    assert.deepEqual(r.cited, ['ANC-1.2'], q);
  }
  // Still referred when the sign is present.
  assert.equal(ask('bleeding ho raha hai, 3rd ANC kab hai?').type, 'ESCALATE');
});
