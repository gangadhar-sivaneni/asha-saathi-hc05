// Deterministic sample of the saved regression questions that ships inside the app for the on-phone "Safety check".
// [text, expected]: E = must refer, N = must not refer, R = must be refused. Known false alarms are left out.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function selftestCases(root) {
  const read = f => JSON.parse(readFileSync(join(root, 'tests', f), 'utf8'));
  const every = (a, n) => { const k = Math.max(1, Math.floor(a.length / n)); return a.filter((_, i) => i % k === 0).slice(0, n); };
  const cases = read('cases.json').filter(c => !c.known_false_alarm), answers = read('answer_cases.json'); // routine and out-of-scope questions come from the answer set
  return [
    ...every(cases.filter(c => c.escalate), 160).map(c => [c.text, 'E']),
    ...every(answers.filter(c => !c.out_of_scope), 100).map(c => [c.text, 'N']),
    ...every(answers.filter(c => c.out_of_scope), 30).map(c => [c.text, 'R']),
  ];
}
