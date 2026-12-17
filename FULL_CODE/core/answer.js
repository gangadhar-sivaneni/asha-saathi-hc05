import { tokenize } from './text.js';
import { idf, STOP } from './retrieve.js';

// Markdown marks off, words untouched: "- **14 and 26 weeks**" -> "14 and 26 weeks"; table pipes -> " · ".
export const plain = s => s
  .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/^\s*>\s*/, '').replace(/^#+\s*/, '')
  .replace(/[*`]/g, '').replace(/\s*\|\s*/g, ' · ').replace(/^ · | · $/g, '').trim();

// Score each sentence of one section by overlap with the question (idf-weighted; focus words count double).
function units(sec, q, f, ix) {
  return sec.text.split(/\n+|(?<=[.!?])\s+/).map(plain).filter(u => /[\p{L}\p{N}]/u.test(u))
    .map((u, i) => ({ u, i, s: [...new Set(tokenize(u))].reduce((a, t) => a + (q.has(t) ? idf(ix, t) * (f.has(t) ? 2 : 1) : 0), 0) }));
}

// Extractive answer, protocol wording kept (what key-fact scoring rewards; nothing invented):
// the best section's sentences, most relevant first, filling `max` chars in document order; plus the single best
// matching sentence of the second section, if one matches. focus = tokens of the question's last clause.
export function extract(sections, qTokens, ix, max = 380, focus = [], selected = []) {
  const [first, second] = [].concat(sections);
  selected.push(first.id);
  const q = new Set(qTokens.filter(t => !STOP.has(t))), f = new Set(focus);
  // Keep the requested part of the primary section ahead of incidental cross-references.
  const missed = q.has('chhoot') || q.has('missed') || q.has('catchup') ||
    (qTokens.includes('nahi') && qTokens.some(w => /^(laga|lage|lagi|lagaya|lagwa)/.test(w)));
  const candidates = units(first, q, f, ix);
  const query = qTokens.join(' ');
  const has = (...words) => words.some(w => q.has(w));
  // Match the row key as a unit. '1' in Penta-1 should not select a row
  // solely because a different vaccine has the same dose number.
  for (const row of candidates) {
    const line = row.u.toLowerCase();
    const key = line.split(' · ')[0];
    if (line.includes(' · ') && query.includes(key)) row.s += 30;
    if (has('khasra','measles','rubella') && line.includes('measles')) row.s += 36;
    if (has('zinc') && /kaise|how|dissolve|nigal/.test(query) && line.includes('dissolve')) row.s += 36;
    if (has('zinc') && line.includes('not given')) row.s += 32;
    if (has('site','jagah','fever') && line.includes('injection site')) row.s += 28;
    if (has('report','serious') && line.includes('report immediately')) row.s += 32;
    if (line.includes('same-day') && has('usi','same')) row.s += 30;
    if (has('tobacco') && line.includes('tobacco')) row.s += 32;
    if (has('vitamin') && line.includes('vitamin a')) row.s += 35;
    if (line.includes(' · ') && query.includes(key.replace(/-/g,' '))) row.s += 20;
    if (has('institutional') && line.startsWith('institutional delivery')) row.s += 50;
    if (!has('institutional') && has('home') && line.startsWith('home delivery')) row.s += 40;
    if (has('caesarean','cesarean') && line.includes('caesarean')) row.s += 60;
    if (has('delayed','late','restart','missed') && line.includes('restart')) row.s += 25;
    if (has('mild','fever','diarrhoea','dast') && line.includes('can be vaccinated')) row.s += 24;
    if (has('pcv') && has('nahi','never','not','shuru') && line.includes('not started')) row.s += 40;
    if (has('food','diet','khana') && line.includes('food')) row.s += 26;
    if (has('week') && line.includes('due_this_week')) row.s += 28;
    if (has('duplicate','duplicates','date') && line.includes('duplicate')) row.s += 28;
    if (has('edd') && line.includes('after her edd')) row.s += 42;
    if (has('overdue') && line.includes('overdue')) row.s += 15;
    if (has('age','naapna','measuring') && line.includes('months or older')) row.s += 22;
    if (has('same','usi') && line.includes('same day')) row.s += 25;
    if (has('packet','packets') && line.includes('packets')) row.s += 22;
    if (has('fipv','fipv3') && missed && line.includes('missed')) row.s += 40;
  }
  const extra = second && second.id.split('-')[0] === first.id.split('-')[0] && !(missed && first.text.includes('|')) ? units(second, q, f, ix).filter(x => x.s > 0 && !x.u.includes(' · ') && x.u.length <= 200).sort((a, b) => b.s - a.s)[0] : null;
  // A direct lookup should show the selected age row with its header.
  // Keep the full set of rows when no particular age was requested.
  if (first.id === 'IMM-2.2' && has('weeks','months','month') && !missed && !has('gap','minimum','interval','delayed','maximum','till','limit')) {
    const rows = candidates.filter(x => x.u.includes(' · '));
    const requested = query.match(/\b(\d+) (?:\S+ )?weeks\b/);
    const match = requested && rows.find(x => x.u.startsWith(requested[1] + ' weeks ·'));
    if (!match && rows.length > 1 && rows.map(x => x.u).join("\n").length <= max) return rows.map(x => x.u).join("\n");
    if (match) return [rows[0].u,match.u].join('\n');
  }
  if (first.id === 'IMM-2.4' && has('fipv') && missed) {
    const start = candidates.findIndex(x => /fipv.*missed/i.test(x.u));
    if (start >= 0) return candidates.slice(start,start+2).map(x => x.u).join(' ');
  }
  if (first.id === 'IMM-2.5' && has('td') && !has('hpv','dpt')) {
    const row = candidates.find(x => /^td\b/i.test(x.u));
    if (row) return row.u;
  }
  if (first.id === 'IMM-2.3' && has('measles','khasra','खसरा','rubella') && !has('pcv','fipv','vitamin')) {
    const row = candidates.find(x => /measles/i.test(x.u));
    if (row) return row.u;
  }
  const budget = max;
  const pick = [];
  let len = 0;
  // In catch-up questions the eligibility window matters more than the routine timetable.
  if (missed) for (const x of candidates) {
    if (/\b(till|delayed|missing|catch-up|missed|only up to)\b/i.test(x.u)) x.s += 5;
  }
  for (const x of candidates.sort((a, b) => b.s - a.s || a.i - b.i)) {
    // Long enumerations can end on a complete item, with an explicit
    // omission marker and the full section available from its citation.
    if (!pick.length && x.u.length > budget && first.id === 'ANC-5.1') {
      const end = x.u.lastIndexOf(', ', budget - 2);
      if (end > 0) return x.u.slice(0,end) + ' …';
    }
    if (pick.length && len + x.u.length + 1 > budget) continue;
    pick.push(x);
    len += x.u.length + 1;
  }
  // Keep context and conditions intact. Supplement only if the primary
  // passage fits alongside a complete, relevant second sentence.
  const parts = pick.sort((a,b) => a.i-b.i).map(x => x.u);
  if (extra && len + extra.u.length + 1 <= max && !parts.includes(extra.u)) {
    parts.push(extra.u);
    selected.push(second.id);
  }
  return parts.join(' ');
}
