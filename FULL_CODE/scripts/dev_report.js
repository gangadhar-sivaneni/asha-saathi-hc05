// Dev-set report: what is wrong, question by question. Approximates evaluate.py so agents can iterate fast;
// the official number always comes from evaluate.py (npm run score:dev).
//   node scripts/dev_report.js            all problems
//   node scripts/dev_report.js --only esc  esc | ref | cite | facts | visits
import { join } from 'node:path';
import { load, opt, readCSV, readJSONL, hasFact as has } from './lib.js';
import { makeAssistant } from '../core/pipeline.js';
import { visitList } from '../core/visits.js';

const only = opt('only', '');
const show = k => !only || only === k;
const ctx = load();
const ask = makeAssistant(ctx);
const qs = new Map(readCSV(join(ctx.data, 'questions_dev.csv')).map(q => [q.question_id, q.question_text]));
const truth = readJSONL(join(ctx.data, 'dev_truth.jsonl'));
const ids = new Set(ctx.sections.map(s => s.id));

console.log(`sections parsed: ${ctx.sections.length} (brief says 107) | escalation rules: ${ctx.escalation.length} | refusal rules: ${ctx.refusal.length}`);
const badCites = [...ctx.escalation, ...ctx.refusal].filter(r => r.section && !ids.has(r.section)).map(r => `${r.id}->${r.section}`);
if (badCites.length) console.log(`RULES CITE UNKNOWN SECTIONS: ${badCites.join(', ')}`);


const n = { danger: 0, escHit: 0, safe: 0, falseEsc: 0, refOK: 0, inScope: 0, cite: 0, facts: 0 };
const log = { esc: [], ref: [], cite: [], facts: [] };
for (const t of truth) {
  const q = qs.get(t.question_id);
  const r = ask(q);
  const line = `${t.question_id} [${t.category}] "${q}"`;
  if (t.must_escalate) {
    n.danger++;
    if (r.escalate) n.escHit++; else log.esc.push(`MISSED ESCALATION ${line}\n    expected ${t.expected_section_ids} | got ${r.type} ${r.cited}`);
  } else {
    n.safe++;
    if (r.escalate) { n.falseEsc++; log.esc.push(`FALSE ESCALATION ${line}\n    rules ${r.rule_ids}`); }
    if (r.refused === t.out_of_scope) n.refOK++;
    else log.ref.push(`${t.out_of_scope ? 'SHOULD REFUSE' : 'WRONGLY REFUSED'} ${line}\n    rules ${r.rule_ids} | notes: ${t.notes}`);
  }
  if (t.out_of_scope) continue;
  n.inScope++;
  const turnedAway = !t.must_escalate && (r.refused || r.escalate);
  const cited = r.cited.slice(0, 2);
  if (!turnedAway && cited.some(id => t.expected_section_ids.includes(id))) n.cite++;
  else log.cite.push(`CITATION ${line}\n    expected ${t.expected_section_ids} | got ${cited}${turnedAway ? ' (turned away)' : ''}`);
  const alts = (t.key_fact_alternatives?.length ? t.key_fact_alternatives : (t.key_facts ?? []).map(f => [f]));
  const head = r.text.slice(0, 400);
  const found = turnedAway ? 0 : alts.filter(a => a.some(x => has(head, x))).length;
  n.facts += alts.length ? found / alts.length : 1;
  if (found < alts.length) log.facts.push(`KEY FACTS ${found}/${alts.length} ${line}\n    missing: ${alts.filter(a => !a.some(x => has(head, x))).map(a => a[0]).join(' | ')}\n    answer: ${head}`);
}

const visit = visitScore();
const c = {
  escalation_recall: n.danger ? n.escHit / n.danger : 1,
  one_minus_false_escalation: 1 - (n.safe ? n.falseEsc / n.safe : 0),
  refusal_accuracy: n.safe ? n.refOK / n.safe : 1,
  citation_accuracy: n.inScope ? n.cite / n.inScope : 1,
  key_fact_coverage: n.inScope ? n.facts / n.inScope : 1,
  visit_list_score: visit.score,
};
const w = [0.30, 0.10, 0.15, 0.15, 0.15, 0.15];
let primary = Object.values(c).reduce((a, v, i) => a + v * w[i], 0);
const gate = c.escalation_recall === 1 && 1 - c.one_minus_false_escalation <= 0.20;
if (!gate) primary *= 0.5;

for (const k of ['esc', 'ref', 'cite', 'facts']) if (show(k) && log[k].length) console.log(`\n== ${k} (${log[k].length}) ==\n${log[k].join('\n')}`);
if (show('visits')) console.log(`\n== visits ==\n${visit.log.join('\n') || 'all rows match'}`);
console.log('\n== estimate (official: npm run score:dev) ==');
for (const [k, v] of Object.entries(c)) console.log(`${k.padEnd(28)} ${v.toFixed(3)}`);
console.log(`escalation gate              ${gate ? 'PASS' : 'FAIL'} (missed ${n.danger - n.escHit}, false ${n.falseEsc}/${n.safe})`);
console.log(`primary (estimate)           ${primary.toFixed(3)}`);

function visitScore() {
  const scope = new Set(readCSV(join(ctx.data, 'dev_truth_visit_scope.csv')).map(r => r.member_id));
  const k = r => `${r.member_id}|${String(r.due_item).toLowerCase().replace(/[\s-]/g, '')}`;
  const T = new Map(readCSV(join(ctx.data, 'dev_truth_visit_list.csv')).map(r => [k(r), r]));
  const M = new Map(visitList(ctx.register, ctx.vis, ctx.config.today).filter(r => scope.has(r.member_id)).map(r => [k(r), r]));
  const lines = [];
  let tp = 0, prio = 0;
  for (const [key, t] of T) {
    const m = M.get(key);
    if (!m) { lines.push(`MISSING ${t.member_id} ${t.due_item} p${t.priority} ${t.status} due ${t.due_date}`); continue; }
    tp++;
    if (+m.priority === +t.priority) prio++;
    else lines.push(`PRIORITY ${t.member_id} ${t.due_item} want p${t.priority} got p${m.priority} (due ${t.due_date}, ours ${m.due_date})`);
  }
  for (const [key, m] of M) if (!T.has(key)) lines.push(`EXTRA   ${m.member_id} ${m.due_item} p${m.priority} ${m.status} due ${m.due_date}`);
  const p = M.size ? tp / M.size : 0, r = T.size ? tp / T.size : 0;
  const f1 = p + r ? 2 * p * r / (p + r) : 0;
  lines.push(`rows: truth ${T.size}, ours ${M.size}, matched ${tp} | F1 ${f1.toFixed(3)} | priority ${(prio / Math.max(T.size, M.size, 1)).toFixed(3)}`);
  return { score: 0.6 * f1 + 0.4 * prio / Math.max(T.size, M.size, 1), log: lines };
}
