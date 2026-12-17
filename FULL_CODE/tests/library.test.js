import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { load, packDir, CODE } from '../scripts/lib.js';
import { makeAssistant } from '../core/pipeline.js';
import { parseDocument } from '../core/protocols.js';
import { visRules, visitList } from '../core/visits.js';
import { EMPTY, checkedState, effects, planAdd, remove, sectionsOf } from '../core/library.js';

const skip = !existsSync(packDir()) && 'no pack';
const L = skip ? null : load(), visDefault = JSON.parse(readFileSync(join(CODE, 'rules', 'vis_rules.json'), 'utf8'));
const dir = join(packDir(), 'data', 'protocols');
const file = part => { const f = readdirSync(dir).find(x => x.includes(part)); return { name: f, text: readFileSync(join(dir, f), 'utf8') }; };
const allFiles = skip ? [] : readdirSync(dir).filter(f => f.endsWith('.md')).map(f => ({ name: f, text: readFileSync(join(dir, f), 'utf8') }));
// OFFICIAL = a new user who has added the nine official files. EMPTY = the app as installed.
const OFFICIAL = skip ? EMPTY : planAdd(EMPTY, allFiles).next;
const add = (files, state = OFFICIAL) => planAdd(state, [].concat(files)).next;
const ask = (state, q) => makeAssistant({ ...L, sections: sectionsOf(state) })(q);
const edit = (part, from, to) => { const f = file(part); assert.ok(f.text.includes(from), from); return { ...f, text: f.text.replaceAll(from, to) }; };
const TB = { name: 'tb_protocol.md', text: `# TB — Tuberculosis screening
## TB-1 Screening
### TB-1.1 Who to screen
- Ask every household member about **cough for 2 weeks or more**, fever, weight loss and night sweats.
- Send the person with the sputum slip to the PHC within 2 days.
### TB-1.2 Treatment support
- TB medicine is free and is taken for **6 months**. Visit the patient every week and tick the treatment card.
## TB-2 Danger signs
### TB-2.1 Refer immediately
- **Coughing up blood**
- Severe breathlessness
` };
const EYE = { name: 'eye care.txt', text: 'Eye care for school children\n\n1. Vision screening\nSchool children should have a vision screening once every year. Refer a child who cannot read the 6/9 line to the ophthalmic assistant.\n\n2. Glasses\nFree glasses are given within 15 days of the test.\n' };

test('the app starts empty: danger signs work, nothing else is answered', { skip }, () => {
  const r = ask(EMPTY, 'BP 150/100, 32 hafte pregnant');
  assert.ok(r.escalate && !r.cited.length && !/\[ESC/.test(r.text), r.text);
  for (const q of ['3rd ANC kab hota hai?', 'zinc kitne din dena hai', 'EDD kaise nikale']) assert.equal(ask(EMPTY, q).type, 'REFUSED', q);
});
test('adding the official files in any order gives the official book and identical answers', { skip }, () => {
  const plain = x => x.map(({ id, group, title, text }) => ({ id, group, title, text }));
  assert.deepEqual(plain(sectionsOf(OFFICIAL)), plain(L.sections));
  assert.deepEqual(plain(sectionsOf(planAdd(EMPTY, [...allFiles].reverse()).next)), plain(L.sections));
  assert.deepEqual(plain(sectionsOf(planAdd(EMPTY, [{ name: 'book.md', text: allFiles.map(f => f.text).join('\n\n') }]).next)), plain(L.sections));
  const a = makeAssistant(L), b = makeAssistant({ ...L, sections: sectionsOf(OFFICIAL) });
  for (const c of JSON.parse(readFileSync(join(CODE, 'tests', 'answer_cases.json'), 'utf8')).slice(0, 60)) assert.deepEqual([b(c.text).text, b(c.text).cited], [a(c.text).text, a(c.text).cited], c.text);
});
test('another hospital using the same codes for other topics is not mixed up with the official book', { skip }, () => {
  const s = planAdd(EMPTY, [{ name: 'anc.md', text: `# ANC — Anganwadi nutrition centre
## ANC-1 Meals
### ANC-1.1 Hot meal timing
Hot cooked meals are served at **11 am** every day except Sunday.
### ANC-1.2 Egg days
Every child gets one egg on **Tuesday and Friday**.
` }]).next;
  assert.deepEqual([ask(s, 'anda kis din milta hai bachchon ko?').cited, ask(s, 'hot meal kitne baje milta hai').cited], [['ANC-1.2'], ['ANC-1.1']]);
  assert.ok(!/11 am|Tuesday/.test(ask(s, 'pregnancy registration kitne hafte tak karna hai?').text));
});
test('a changed danger limit moves the check, its wording and nothing else', { skip }, () => {
  const s = add(edit('ESC', '140/90', '150/100'));
  for (const [bp, yes] of [['142/92', false], ['149/99', false], ['150/90', true], ['130/100', true], ['160/104', true]]) {
    const r = ask(s, `BP ${bp}, 32 hafte pregnant`);
    assert.equal(r.escalate, yes, bp);
    if (yes) assert.ok(r.text.includes('150/100') && !r.text.includes('140/90'), r.text);
  }
  assert.equal(ask(OFFICIAL, 'BP 142/92, 32 hafte pregnant').escalate, true);
  const low = add(edit('ESC', '140/90', '130/85'));
  assert.equal(ask(low, 'BP 134/80, 32 hafte pregnant').escalate, true);
  const temp = add({ ...file('ESC'), text: file('ESC').text.replace('more than 38 °C** (100.4 °F)', 'more than 39 °C** (102.2 °F)') });
  assert.equal(ask(temp, 'pregnant hai, thermometer me 103 F').escalate, true);
});
test('a new danger sign in the danger document is recognised in other languages', { skip }, () => {
  const f = file('ESC'), s = add({ ...f, text: f.text.replace('- **Vomits everything.**', '- **Vomits everything.**\n- **Severe itching over the whole body.**') });
  for (const q of ['3 saal ke bachche ko poore sharir me bahut khujli hai', 'my 2 year old child has severe itching all over', '3 साल के बच्चे को बहुत खुजली है']) {
    const r = ask(s, q);
    assert.ok(r.escalate && r.cited.includes('ESC-5.1'), q + r.text);
    assert.ok(!ask(OFFICIAL, q).cited.includes('ESC-5.1'), q);
  }
  assert.equal(ask(s, '3 saal ke bachche ko khujli nahi hai, tika kab lagega?').escalate, false);
});
test('a new topic is answered with its own section, in scope, with its own danger signs', { skip }, () => {
  const s = add([TB, EYE]);
  for (const [q, id] of [['TB ki dawai kitne mahine chalti hai?', 'TB-1.2'], ['khansi kitne hafte ho to TB ki jaanch karani hai?', 'TB-1.1'], ['how long is TB treatment', 'TB-1.2'],
    ['school ke bachchon ki aankh ki jaanch kitni baar karni hai?', 'EYE-1.1'], ['स्कूल के बच्चों की नज़र की जांच साल में कितनी बार', 'EYE-1.1'], ['chashma kitne din me milta hai?', 'EYE-1.2']]) {
    const r = ask(s, q);
    assert.ok(r.type === 'ANSWER' && r.cited.includes(id), `${q} -> ${r.type} ${r.cited} ${r.text}`);
  }
  assert.equal(ask(OFFICIAL, 'TB ki dawai kitne mahine chalti hai?').refused, true);
  const blood = ask(s, 'TB patient ko khansi me khoon aa raha hai');
  assert.ok(blood.escalate, blood.text);
  for (const q of ['amoxicillin ki dose kitni du?', 'paracetamol kitna dena hai', 'dengue ka ilaaj kya hai?', 'meri salary kab aayegi?']) assert.equal(ask(s, q).refused, true, q);
  assert.deepEqual(ask(s, '3rd ANC kab hota hai?').cited, ask(OFFICIAL, '3rd ANC kab hota hai?').cited);
});
test('deleting a document stops its answers but never a danger check', { skip }, () => {
  let s = remove(OFFICIAL, 'IMM');
  assert.ok(!ask(s, 'BCG ka tika kab lagta hai?').cited.some(id => id.startsWith('IMM')));
  s = remove(s, 'ESC');
  const r = ask(s, 'BP 150/100, 32 hafte pregnant');
  assert.ok(r.escalate && !r.cited.length && !/\[ESC/.test(r.text), r.text);
  assert.deepEqual(Object.keys(OFFICIAL.docs).reduce((st, c) => remove(st, c), OFFICIAL), EMPTY);
  assert.equal(ask(EMPTY, 'pregnant ko jhatke aa rahe hain').escalate, true);
});
test('partial files update only their sections; the same file twice is one document', { skip }, () => {
  const one = add({ name: 'anc change.md', text: '## ANC-1 Registration\n### ANC-1.2 Minimum check-ups\nFour check-ups. The 3rd is between 29 and 35 weeks.' });
  assert.equal(sectionsOf(one).length, 107);
  assert.match(ask(one, '3rd ANC kab hota hai?').text, /29 and 35/);
  assert.deepEqual(Object.keys(add(EYE, add(EYE, EMPTY)).docs), ['EYE']);
});
test('visit rules come from the tables in the text; a broken table keeps the earlier rules', { skip }, () => {
  assert.deepEqual(visRules(L.sections, visDefault).vis, visDefault);
  const s = add(edit('VIS', '| followup_interval_days | 30 |', '| followup_interval_days | 60 |')), v = visRules(sectionsOf(s), visDefault);
  assert.deepEqual(v.changed, ['followup_interval_days']);
  assert.notDeepEqual(visitList(L.register, v.vis, '2026-10-26'), visitList(L.register, visDefault, '2026-10-26'));
  const extra = visRules(sectionsOf(add(edit('VIS', '| MR-1 | 276 |', '| NEW-1 | 60 | 365 | - | - |\n| MR-1 | 276 |'))), visDefault);
  assert.ok(visitList(L.register, extra.vis, '2026-10-26').some(x => x.due_item === 'NEW-1'));
  const bad = visRules(sectionsOf(add(edit('VIS', '| ANC-2 | 98 |', '| ANC-2 | soon |'))), visDefault);
  assert.deepEqual([bad.problems, bad.vis.anc], [['ANC'], visDefault.anc]);
});
test('the review lists limits, signs and visit changes; unusable files and saved data are rejected', { skip }, () => {
  const data = { ...L, visDefault }, next = add([edit('ESC', '140/90', '150/100'), TB]);
  const e = effects(data, L.sections, sectionsOf(next));
  assert.deepEqual(e.limits.map(x => [x.from, x.to]), [[140, 150], [90, 100]]);
  assert.ok(e.signs.some(x => /blood/i.test(x.sign)) && !e.visits && !e.warnings.length);
  for (const text of ['', '   ', 'a\0b some words', '### ANC-1.1 A\nx\n### ANC-1.1 B\ny', '### ANC-1.1 Title only\n']) assert.throws(() => planAdd(EMPTY, [{ name: 'x.md', text }]), undefined, JSON.stringify(text));
  assert.deepEqual(checkedState({ removed: ['IMM'], docs: { EYE: { sections: 'no' }, bad: {} } }), EMPTY);
  assert.deepEqual(checkedState(null), EMPTY);
});
test('documents without the book format still get readable sections', () => {
  const d = parseDocument('# Heat stroke\n\nKeep the person in the shade.\n\nGive ORS slowly.\n', 'h.md');
  assert.equal(d.sections[0].id, 'HEAT-1.1');
  const long = parseDocument(Array.from({ length: 40 }, (_, i) => `Paragraph ${i} about snake bite care and quick transport to hospital for every patient.`).join('\n\n'), 'snake bite.txt');
  assert.ok(long.sections.length > 2 && long.sections.every(s => s.text && s.title && s.text.length < 1200));
});

test('a Hindi document is split at its headings and answers Hinglish and English questions', { skip }, () => {
  const s = add({ name: 'malaria.txt', text: `मलेरिया प्रोटोकॉल

1. जांच
बुखार होने पर 24 घंटे के अंदर RDT से मलेरिया की जांच करें।

2. मच्छरदानी
हर परिवार को दवा वाली मच्छरदानी दें। मच्छरदानी को 20 बार धोने के बाद बदलें।

3. ख़तरे के संकेत
- पूरे शरीर में खुजली
` });
  const codes = Object.keys(s.docs).filter(c => !OFFICIAL.docs[c]);
  assert.equal(s.docs[codes[0]].sections.length, 3);
  for (const [q, n] of [['malaria ki jaanch kitne ghante me karni hai?', '1.1'], ['मच्छरदानी कितनी बार धोने के बाद बदलें?', '1.2'], ['machhardani kab badalni hai', '1.2'], ['malaria test within how many hours', '1.1']])
    assert.deepEqual([ask(s, q).type, ask(s, q).cited[0]], ['ANSWER', `${codes[0]}-${n}`], q + ask(s, q).text);
  assert.ok(ask(s, 'ek aadmi ko bahut khujli ho rahi hai').escalate);
  assert.equal(ask(s, '3rd ANC kab hota hai?').cited[0], 'ANC-1.2');
});

test('one small file is enough to start, and it does not answer about things it never mentions', { skip }, () => {
  const s = planAdd(EMPTY, [{ name: 'malaria.txt', text: 'Malaria care\n\n1. Testing\nTest every fever within 24 hours with RDT.\n\n2. Bed nets\nGive one treated net for two people. Wash it at most 20 times.\n' }]).next;
  assert.deepEqual(ask(s, 'machhardani kitni baar dho sakte hai').cited, ['MALA-1.2']);
  assert.equal(ask(s, 'dengue ka test kab').type, 'REFUSED');
  const w = planAdd(EMPTY, [{ name: 'water.txt', text: 'Boil drinking water for 10 minutes and cool it before use.' }]).next;
  assert.match(ask(w, 'paani kitni der ubalna hai').text, /10 minutes/);
  assert.equal(ask(w, 'ek pregnant aurat ko khoon aa raha hai').escalate, true);
});
