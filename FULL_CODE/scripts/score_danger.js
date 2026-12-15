// Includes known false alarms. Pass a path for a fresh, unmodified batch.
import { readFileSync } from 'node:fs';
import { load } from './lib.js';
import { makeAssistant } from '../core/pipeline.js';

const ask = makeAssistant(load());
const rows = JSON.parse(readFileSync(process.argv.slice(2).find(x => x !== '--show') || 'tests/cases.json', 'utf8'));
const groups = new Map();
for (const row of rows) {
  if (typeof row.escalate !== 'boolean') continue;
  const key = row.by || 'other';
  if (!groups.has(key)) groups.set(key, { danger: 0, missed: 0, safe: 0, falseAlerts: 0 });
  const counts = groups.get(key);
  counts[row.escalate ? 'danger' : 'safe']++;
  if (ask(row.text).escalate !== row.escalate) {
    counts[row.escalate ? 'missed' : 'falseAlerts']++;
    if (process.argv.includes('--show')) console.log(key, row.text);
  }
}
console.table(Object.fromEntries(groups));
