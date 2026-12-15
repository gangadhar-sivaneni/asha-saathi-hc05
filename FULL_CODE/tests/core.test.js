// Unit checks for core/ with tiny inline inputs. FAKE data only: nothing here is protocol content.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, tokenize } from '../core/text.js';
import { parseCSV, toCSV } from '../core/csv.js';
import { parseProtocol } from '../core/protocols.js';
import { matchRules } from '../core/rules.js';
import { makeAssistant } from '../core/pipeline.js';
import { visitList, parseDate } from '../core/visits.js';

test('text: indic digits, decimals, repeated letters, synonyms append', () => {
  assert.equal(normalize('BP १५०/१००').raw, 'bp 150/100');
  assert.deepEqual(tokenize('MUAC 11.5cm'), ['muac', '11.5', 'cm']);
  assert.ok(normalize('BLEEDINGGG').tokens.includes('bleedingg'));
  assert.deepEqual(normalize('bacche ko dast', { dast: 'diarrhoea' }).tokens, ['bachche', 'ko', 'dast', 'diarrhoea']); // SMS spelling map
  assert.deepEqual(normalize('dast nhi hai', { dast: 'diarrhoea' }).tokens, ['dast', 'nahi', 'hai']);         // denied: nothing appended
});

test('csv: quotes, escaped quotes, BOM, CRLF; round trip', () => {
  const rows = parseCSV('﻿a,b\r\n"x, y","say ""hi"""\r\n1,\r\n');
  assert.deepEqual(rows, [{ a: 'x, y', b: 'say "hi"' }, { a: '1', b: '' }]);
  assert.deepEqual(parseCSV(toCSV(rows, ['a', 'b'])), rows);
});

test('protocols: leaves only, group kept, Sources excluded', () => {
  const md = '# Title\nDisclaimer\n## ANC-1 Visits\n### ANC-1.1 First\nline one\n\nline two\n### ANC-1.2 — Second\nmore\n## Sources\nhttp://x';
  const s = parseProtocol(md, 'anc');
  assert.deepEqual(s.map(x => [x.id, x.title, x.group]), [['ANC-1.1', 'First', 'Visits'], ['ANC-1.2', 'Second', 'Visits']]);
  assert.equal(s[0].text, 'line one\n\nline two');
  assert.equal(s[1].text, 'more');
});

test('rules: any / all / prefix / numeric / unless / fuzzy', () => {
  const rules = [
    { id: 'A', when: ['jhatke|convulsion*'] },
    { id: 'B', when: [['pregnan*|garbh*', 'khoon|bleeding']] },
    { id: 'C', when: [{ num: 'bp_sys', gte: 200 }] },
    { id: 'D', when: ['dose'], unless: 'ors' },
    { id: 'E', when: ['unconscious'] },
  ];
  const hit = q => matchRules(normalize(q), rules).map(r => r.id);
  assert.deepEqual(hit('baby ko jhatke aa rahe'), ['A']);
  assert.deepEqual(hit('convulsions since morning'), ['A']);
  assert.deepEqual(hit('pregnant hai khoon aa raha'), ['B']);
  assert.deepEqual(hit('khoon ki jaanch'), []);               // AND group needs both
  assert.deepEqual(hit('bp २१०/११०'), ['C']);
  assert.deepEqual(hit('bp 150/90'), []);
  assert.deepEqual(hit('antibiotic dose kitna'), ['D']);
  assert.deepEqual(hit('ORS dose kitna'), []);
  assert.deepEqual(hit('mother is unconcious'), ['E']);       // one typo
});

test('rules: @NAME word lists, numeric lists, unknown name throws', () => {
  const vocab = { PREG: 'pregnan*|garbh*', BABY: ['newborn', { num: String.raw`(\d+)\s*din ka`, lte: 60 }] };
  const rules = [{ id: 'P', when: [['@PREG', 'khoon aa*']] }, { id: 'B', when: [['@BABY', 'thanda']] }];
  const hit = q => matchRules(normalize(q), rules, { vocab }).map(r => r.id);
  assert.deepEqual(hit('garbhvati ko khoon aa raha'), ['P']);
  assert.deepEqual(hit('10 din ka bachcha thanda hai'), ['B']);
  assert.deepEqual(hit('90 din ka bachcha thanda hai'), []);
  assert.throws(() => matchRules(normalize('x'), [{ id: 'X', when: ['@NOPE'] }], { vocab }), /unknown vocab/);
});

test('rules: BP reading is not read out of a date', () => {
  const rules = [{ id: 'BP', when: [{ num: 'bp_dia', gte: 90 }] }];
  assert.deepEqual(matchRules(normalize('delivery 26/10/2026 ko hai'), rules).map(r => r.id), []);
  assert.deepEqual(matchRules(normalize('bp 130/92'), rules).map(r => r.id), ['BP']);
});

const FAKE = {
  sections: [
    { id: 'ESC-1.1', group: 'Fake danger', title: 'Fake fits', text: 'FAKE: fits means refer.' },
    { id: 'ANC-1.1', group: 'Fake ANC', title: 'Fake schedule', text: 'FAKE: visit two is at 20 weeks.\nFAKE: unrelated line.' },
  ],
  escalation: [{ id: 'ESC-FITS', section: 'ESC-1.1', sign: 'fits', action: 'Refer now.', when: ['jhatke|fits'] }],
  refusal: [{ id: 'REF-DOSE', reason: 'Medicine dosing needs a doctor', when: ['dose|kitna mg'] }],
  synonyms: { jhatke: 'fits' }, keywords: {},
  config: { escalate_prefix: 'REFER:', refusal_text: 'See a doctor.', min_score: 0.1 },
};

test('pipeline: escalation first, then refusal, then cited answer', () => {
  const ask = makeAssistant(FAKE);
  const e = ask('jhatke aaye, kitna mg dose dein?');          // matches danger AND refusal -> danger wins
  assert.equal(e.escalate, true); assert.equal(e.refused, false); assert.equal(e.cited[0], 'ESC-1.1');
  const r = ask('paracetamol kitna mg');
  assert.equal(r.refused, true); assert.equal(r.escalate, false);
  const a = ask('ANC visit two kab weeks');
  assert.equal(a.type, 'ANSWER'); assert.equal(a.cited[0], 'ANC-1.1'); assert.match(a.text, /20 weeks/);
  assert.equal(ask('cricket score batao').refused, true);     // nothing retrieved -> refuse
  assert.ok(a.cited.length <= 2 && a.latency_ms >= 0);
});

test('visits: VIS logic (ANC window, Td, HRP, vaccines, HBNC, MUAC, NCD, priority)', () => {
  // FAKE small config in the vis_rules.json shape; real numbers live in rules/vis_rules.json.
  const vis = {
    horizon_days: 6, grace_days: 28, followup_interval_days: 30, td2_gap_days: 28, vaccine_list_age_to_days: 2554,
    hbnc_age_to_days: 42, muac_age_from_days: 184, muac_consider_from_days: 178, muac_age_to_days: 1824, bp_not_recorded: ['0/0'],
    anc: [{ item: 'ANC-1', open: 0, close: 84 }, { item: 'ANC-2', open: 98, close: 182 }],
    vaccines: [{ item: 'Penta-1', due: 42, not_after: 365 }, { item: 'Penta-2', due: 70, not_after: 365, prev: 'Penta-1', gap: 28 }],
    hbnc_days: { institution: [3, 7, 14, 21, 28, 42], home: [1, 3, 7, 14, 21, 28, 42] },
    high_risk: { pregnancy_hb_below_gdl: 7, systolic_at_or_above: 140, diastolic_at_or_above: 90, muac_below_cm: 11.5, newborn_age_max_days: 42 },
  };
  const reg = [
    // LMP 2026-06-01: day 147 -> ANC-2 window open; 1 ANC done; Td-1 given 2026-07-01 -> Td-2 due 07-29, >28 d -> overdue; Hb 6.5 -> HRP, high-risk
    { member_id: 'W1', pregnant: 'Y', lmp_date: '2026-06-01', anc_visit_dates: '2026-07-01', td_booster_eligible: 'N', td_doses: 'Td-1:2026-07-01', last_hb_gdl: '6.5' },
    // born 2026-08-01 (86 d): Penta-1 'penta 1' given 09-12 -> Penta-2 due max(dob+70, 09-12+28=10-10) = 10-10 -> due_today
    { member_id: 'C1', dob: '2026-08-01', child_vaccines: 'penta 1:2026-09-12;PENTA1:2026-09-15', last_muac_date: '' },
    // born 2026-10-20 (6 d, day 7), institution, D3 done -> HBNC-D7 due today; newborn -> priority 1
    { member_id: 'N1', dob: '2026-10-20', place_of_delivery: 'institution', hbnc_visits_done: '3' },
    // MUAC never measured, 180 d old -> due at 184 d = this week
    { member_id: 'K1', dob: '2026-04-29' },
    // NCD: HTN no check date -> overdue; DM checked 09-28 -> due 10-28 this week; BP 0/0 = not recorded -> not high-risk
    { member_id: 'D1', dob: '1960-01-01', ncd_condition: 'htn+dm', last_bp_reading: '0/0', last_sugar_check_date: '2026-09-28' },
  ];
  const got = visitList(reg, vis, '2026-10-26').map(v => [v.member_id, v.due_item, v.status, v.priority]);
  assert.deepEqual(got.sort(), [
    ['C1', 'Penta-2', 'due_today', 2],
    ['D1', 'BP-followup', 'overdue', 2],
    ['D1', 'Sugar-followup', 'due_this_week', 3],
    ['K1', 'MUAC-check', 'due_this_week', 3],
    ['K1', 'Penta-1', 'overdue', 2],          // no vaccines recorded at 180 d: due at 42 d, > 28 d ago
    ['N1', 'HBNC-D7', 'due_today', 1],
    ['W1', 'ANC-2', 'due_today', 1],
    ['W1', 'HRP-followup', 'due_today', 1],
    ['W1', 'Td-2', 'overdue', 1],
  ].sort());
  assert.equal(parseDate('31/02/2026'), null);
});

test('numeric readings preserve the original question for rules', async () => {
  const { normalize } = await import('../core/text.js');
  for (const [input, expected] of [['BP one-forty by ninety','bp 140 by 90'],
    ['BP ek sau chaalis bata nabbe','bp 140 bata 90'],['Hb six point two','hb 6.2'],
    ['Hb chhe point do','hb 6.2'],['BP 130/84','bp 130/84']]) {
    assert.equal(normalize(input).numeric, expected);
    assert.equal(normalize(input).raw, input.toLowerCase());
  }
});
