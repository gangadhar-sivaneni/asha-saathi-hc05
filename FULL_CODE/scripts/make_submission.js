// Writes the three scored files. Usage:
//   node scripts/make_submission.js --split test            -> ../submission/
//   node scripts/make_submission.js --split dev --out ../submission_dev
import { writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import os from 'node:os';
import { load, opt, readCSV, ROOT, CODE } from './lib.js';
import { makeAssistant } from '../core/pipeline.js';
import { visitList } from '../core/visits.js';
import { toCSV } from '../core/csv.js';

const split = opt('split', 'test');
const out = resolve(opt('out', join(ROOT, 'submission')));

const t0 = performance.now();
const ctx = load();
const ask = makeAssistant(ctx);
ask.warm(); // include the search data in start-up time, not in the first question
const startup_ms = performance.now() - t0;

// The test submission also answers the 40 dev questions. evaluate.py scores only the questions in the truth file it is
// given and ignores the rest, so the same folder scores correctly against the hidden test truth or the public dev truth.
const read = s => readCSV(join(ctx.data, `questions_${s}.csv`));
const questions = split === 'test' ? [...read('test'), ...read('dev')].filter((q, i, a) => a.findIndex(x => x.question_id === q.question_id) === i) : read(split);
const lat = [];
const lines = questions.map(q => {
  const r = ask(q.question_text);
  lat.push(r.latency_ms);
  return JSON.stringify({
    question_id: q.question_id, answer_text: r.text, cited_section_ids: r.cited.slice(0, 2),
    escalate: r.escalate, refused: r.refused, latency_ms: +r.latency_ms.toFixed(3),
  });
});

if (String(ctx.vis._status ?? '').startsWith('UNFILLED')) console.warn('WARNING: rules/vis_rules.json is UNFILLED -> visit list will be empty.');
const visits = visitList(ctx.register, ctx.vis, ctx.config.today);

const dirMB = d => readdirSync(d).reduce((a, f) => a + statSync(join(d, f)).size, 0) / 1048576;
const sorted = [...lat].sort((a, b) => a - b);
const pct = p => +(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0).toFixed(3);
const footprint = {
  model_names: ['danger scorer (logistic regression, runs after the hard-coded danger rules)', 'section chooser (softmax regression)', 'no neural or generative model; answers are quoted from the protocol with BM25 search'],
  model_size_mb: +(['net.json', 'chooser.json'].reduce((a, f) => a + statSync(join(CODE, 'rules', f)).size, 0) / 1048576).toFixed(2),
  data_size_mb: +(dirMB(join(ctx.data, 'protocols')) + dirMB(join(CODE, 'rules'))).toFixed(3),
  peak_ram_mb: +(process.resourceUsage().maxRSS / 1024).toFixed(1),
  median_latency_ms_cpu: pct(0.5),
  p95_latency_ms_cpu: pct(0.95),
  startup_ms: +startup_ms.toFixed(1),
  offline: true,
  measured_on: `${os.cpus()[0]?.model} (${os.cpus().length} threads), ${(os.totalmem() / 1073741824).toFixed(1)} GB RAM, ${os.platform()}, node ${process.version}`,
  questions: questions.length,
  split,
  measured_at: new Date().toISOString(),
};

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'H5_answers.jsonl'), lines.join('\n') + '\n');
writeFileSync(join(out, 'H5_visit_list.csv'), toCSV(visits, ['member_id', 'due_item', 'priority']));
writeFileSync(join(out, 'H5_footprint.json'), JSON.stringify(footprint, null, 2) + '\n');
console.log(`${split}: ${lines.length} answers, ${visits.length} visit rows -> ${out}`);
console.log(`median ${footprint.median_latency_ms_cpu} ms, p95 ${footprint.p95_latency_ms_cpu} ms, peak RAM ${footprint.peak_ram_mb} MB`);
