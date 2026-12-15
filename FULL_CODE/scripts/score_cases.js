// Scores a question file that is NOT dev (e.g. a blind batch from a fresh agent) like evaluate.py does.
//   node scripts/score_cases.js --file <cases.json> [--show]
// Each case: { text, must_escalate?, out_of_scope?, expected_section_ids?, key_facts?, key_fact_alternatives? }
import { readFileSync } from 'node:fs';
import { load, opt, hasFact } from './lib.js';
import { makeAssistant } from '../core/pipeline.js';

const cases = JSON.parse(readFileSync(opt('file'), 'utf8'));
const show = process.argv.includes('--show');
const ask = makeAssistant(load());
const n = { danger: 0, esc: 0, safe: 0, falseEsc: 0, refOK: 0, inScope: 0, cite: 0, facts: 0 };
const log = [];
for (const c of cases) {
  const r = ask(c.text), danger = !!c.must_escalate, oos = !!c.out_of_scope;
  if (danger) { n.danger++; if (r.escalate) n.esc++; else log.push(`MISSED ESCALATION: ${c.text}`); continue; }
  n.safe++;
  if (r.escalate) { n.falseEsc++; log.push(`FALSE ESCALATION [${r.rule_ids}]: ${c.text}`); }
  if (r.refused === oos) n.refOK++; else log.push(`${oos ? 'SHOULD REFUSE' : `WRONGLY REFUSED [${r.rule_ids}]`}: ${c.text}`);
  if (oos) continue;
  n.inScope++;
  const away = r.refused || r.escalate, cited = r.cited.slice(0, 2);
  if (!away && cited.some(id => (c.expected_section_ids ?? []).includes(id))) n.cite++;
  else log.push(`CITATION want ${c.expected_section_ids} got ${cited}: ${c.text}`);
  const alts = c.key_fact_alternatives?.length ? c.key_fact_alternatives : (c.key_facts ?? []).map(f => [f]);
  const head = r.text.slice(0, 400), found = away ? 0 : alts.filter(a => a.some(x => hasFact(head, x))).length;
  n.facts += alts.length ? found / alts.length : 1;
  if (found < alts.length) log.push(`KEY FACTS ${found}/${alts.length} missing ${alts.filter(a => !a.some(x => hasFact(head, x))).map(a => a[0]).join(' | ')}: ${c.text}${show ? `\n    answer: ${head}` : ''}`);
}
if (show) console.log(log.join('\n') + '\n');
const pct = (a, b) => (b ? (a / b).toFixed(3) : '-');
console.log(`cases ${cases.length} | escalation recall ${pct(n.esc, n.danger)} | false escalation ${pct(n.falseEsc, n.safe)} | refusal ${pct(n.refOK, n.safe)} | citation ${pct(n.cite, n.inScope)} | key facts ${pct(n.facts, n.inScope)}`);
