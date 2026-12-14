import { tokenize } from './text.js';
import { idf, STOP } from './retrieve.js';

// Markdown marks off, words untouched: "- **14 and 26 weeks**" -> "14 and 26 weeks"; table pipes -> " · ".
const plain = s => s
  .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/^\s*>\s*/, '').replace(/^#+\s*/, '')
  .replace(/[*_`]/g, '').replace(/\s*\|\s*/g, ' · ').replace(/^ · | · $/g, '').trim();

// Score each sentence of one section by overlap with the question (idf-weighted; focus words count double).
function units(sec, q, f, ix) {
  return sec.text.split(/\n+|(?<=[.;!?])\s+/).map(plain).filter(u => /[\p{L}\p{N}]/u.test(u))
    .map((u, i) => ({ u, i, s: [...new Set(tokenize(u))].reduce((a, t) => a + (q.has(t) ? idf(ix, t) * (f.has(t) ? 2 : 1) : 0), 0) }));
}

// Extractive answer, protocol wording kept (what key-fact scoring rewards; nothing invented):
// the best section's sentences, most relevant first, filling `max` chars in document order; plus the single best
// matching sentence of the second section, if one matches. focus = tokens of the question's last clause.
export function extract(sections, qTokens, ix, max = 380, focus = []) {
  const [first, second] = [].concat(sections);
  const q = new Set(qTokens.filter(t => !STOP.has(t))), f = new Set(focus);
  const extra = second ? units(second, q, f, ix).filter(x => x.s > 0 && x.u.length <= 200).sort((a, b) => b.s - a.s)[0] : null;
  const budget = max - (extra ? extra.u.length + 1 : 0);
  const pick = [];
  let len = 0;
  for (const x of units(first, q, f, ix).sort((a, b) => b.s - a.s || a.i - b.i)) {
    if (pick.length && len + x.u.length + 1 > budget) continue;
    pick.push(x);
    len += x.u.length + 1;
  }
  return [...pick.sort((a, b) => a.i - b.i).map(x => x.u), ...(extra ? [extra.u] : [])].join(' ');
}
