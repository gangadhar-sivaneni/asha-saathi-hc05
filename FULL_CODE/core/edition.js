// Makes the fixed rules follow the protocol text the user has loaded.
//   limits: a number changed in a danger-sign section changes the limit in that section's rules
//   signs:  a danger sign that is not in the original book becomes a rule built from its own words
// Removing text never removes a danger check: the built-in rules are a safety floor.
// rules/baseline.json (npm run baseline) remembers the book the rules were written from: section ids with a hash of each
// title, each limit with the words around it, and a hash of every danger line. It holds no protocol text.
import { tokenize, negatedAt } from './text.js';

const NUMBER = /^\d+(?:\.\d+)?$/;
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); };
const words = s => String(s).toLowerCase().replace(/[*_`]/g, '').match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? [];

// "BP 150/100 or more" -> [[150,'bp','or'], [100,'bp','or']]: each number with the nearest word before and after it.
export function anchors(text) {
  const w = words(text), out = [];
  w.forEach((t, i) => {
    if (!NUMBER.test(t)) return;
    let a = i - 1, b = i + 1;
    while (NUMBER.test(w[a] ?? '')) a--;
    while (NUMBER.test(w[b] ?? '')) b++;
    out.push([+t, w[a] ?? '', w[b] ?? '']);
  });
  return out;
}
// Order-preserving alignment of two anchor lists. Returns the numbers that changed, and how many found no partner.
export function changedNumbers(before, after) {
  const fit = (x, y) => (x[1] === y[1] ? 2 : 0) + (x[2] === y[2] ? 2 : 0) + (x[0] === y[0] ? 1 : 0);
  const n = before.length, m = after.length, best = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    const f = fit(before[i], after[j]);
    best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], f >= 2 ? f + best[i + 1][j + 1] : 0);
  }
  const changed = new Map();
  let lost = 0, i = 0, j = 0;
  while (i < n) {
    if (j >= m) { lost++; i++; continue; }
    const f = fit(before[i], after[j]);
    if (f >= 2 && best[i][j] === f + best[i + 1][j + 1]) {
      if (before[i][0] !== after[j][0] && !changed.has(before[i][0])) changed.set(before[i][0], after[j][0]);
      i++; j++;
    } else if (best[i][j] === best[i + 1][j]) { lost++; i++; } else j++;
  }
  return { changed, lost };
}

const titleKey = s => hash(words(s.title).join(' '));
const BOUNDS = ['gte', 'gt', 'lte', 'lt'];
// The same limit can also be stored in another unit: 1.8 kg = 1800 g, 14 days = 2 weeks.
const withUnits = changed => {
  const all = new Map();
  for (const [a, b] of changed) { all.set(a * 1000, b * 1000); if (a >= 14 && a % 7 === 0) all.set(a / 7, b / 7); }
  for (const [a, b] of changed) all.set(a, b);
  return all;
};
function moveLimits(c, map, vocab) {
  if (Array.isArray(c)) { const out = c.map(x => moveLimits(x, map, vocab)); return out.some((x, i) => x !== c[i]) ? out : c; }
  if (typeof c === 'string') {
    const parts = c.split('|'), moved = parts.map(p => {
      const name = p.trim(), list = name.startsWith('@') ? vocab[name.slice(1)] : null;
      return Array.isArray(list) ? moveLimits(list, map, vocab) : null;
    });
    // Only lists that really hold a changed limit are copied into the rule.
    if (!moved.some((x, i) => x && x !== vocab[parts[i].trim().slice(1)])) return c;
    return parts.map((p, i) => moved[i] && moved[i] !== vocab[p.trim().slice(1)] ? moved[i] : p);
  }
  const hit = BOUNDS.filter(b => c[b] !== undefined && map.has(c[b]));
  return hit.length ? { ...c, ...Object.fromEntries(hit.map(b => [b, map.get(c[b])])) } : c;
}
const reword = (s, map) => s && String(s).replace(/\d+(?:\.\d+)?/g, n => (map.has(+n) ? map.get(+n) : n));

// ---- New danger signs
const QUALIFIER = new Set(('severe any very high low bad sudden continuous persistent excessive extreme heavy strong new acute serious sign signs danger present ' +
  'child children baby infant newborn person patient woman women man pregnant pregnancy mother adult during after before within with without and or the a an of in on at to for from is are be by as if ' +
  'not no than more less least most over under above below whole entire body all both one two this that these those her his their its it has have having who whose which when while day days hour hours ' +
  'week weeks month months year years refer immediately same call go hospital send take see doctor medical officer anm may can must should also even only other such like especially including per minute breaths degree ' +
  'poore pure sharir badan bahut tez zyada lagatar achanak bachche bachcha mahila hona aana jana wala wali hai hain aur nahi koi ' +
  'पूरे पूरा पूरी शरीर बदन में का की के को से पर और या बहुत तेज तेज़ ज्यादा ज़्यादा लगातार अचानक बच्चे बच्चा महिला गर्भवती नवजात होना आना जाना है हैं नहीं कोई तुरंत रेफर करें ' +
  'చాలా తీవ్రమైన శరీరం శరీరమంతా అంతా ఎక్కువ నిరంతర అకస్మాత్తుగా బిడ్డ గర్భిణి లేదా మరియు వెంటనే రావడం ఉండటం').split(' '));
export const stem = w => (w.length > 4 ? w.replace(/(?:ings?|edly|ed|ies|es|s|y)$/, '') : w);
const DANGER_HEADING = /danger|emergenc|warning sign|red flag|refer (?:immediately|urgently|at once|same)|immediate referral|urgent referral|खतर|ख़तर|ప్రమాద/i;
const dangerLines = text => text.split('\n').map(l => l.trim()).filter(l => /^(?:[-*+•]|\d+[.)])\s+/.test(l) || /\*\*.+?\*\*/.test(l));
const lineKey = l => hash(words(l).filter(w => !NUMBER.test(w)).join(' '));
const GROUPS = [[/pregnan|labour|garbh/i, '@PREG'], [/after delivery|postnatal|postpartum|mother after/i, '@POST'], [/newborn|young infant|neonat/i, '@NEWBORN'], [/child|infant/i, '@CHILD|@NEWBORN']];
const LIMIT = /(?:(more than|over|above|greater than|at least|less than|below|under)\s+)?(\d+(?:\.\d+)?)\s*(?:°\s*)?(days?|weeks?|months?|hours?|minutes?|times?|c|f|cm|kg|mg|per minute)?\b(\s*(?:or (?:more|above|longer|less|below)))?/i;

// "Severe itching over the whole body" -> needs: itch. Commas, semicolons and "or" separate alternatives.
// Each needed word is a list: the word itself and its English meanings, so a Hindi book and a Hinglish question meet.
export function signRule(line, section, expand = () => []) {
  const bold = [...line.matchAll(/\*\*(.+?)\*\*/g)].map(m => m[1]);
  const said = (bold.length ? bold.join('; ') : line.replace(/^(?:[-*+•]|\d+[.)])\s+/, '').split(/\s[—–-]\s|→/)[0]).replace(/\([^)]*\)/g, ' ');
  const ways = said.split(/[,;/]|\bor\b|\bया\b|లేదా/i).map(part => {
    const m = part.match(LIMIT);
    const limit = m && (m[1] || m[4]) ? { n: +m[2], unit: (m[3] ?? '').toLowerCase().replace(/s$/, ''), least: !/less|below|under/i.test((m[1] ?? '') + (m[4] ?? '')), equal: !!m[4] || /at least/i.test(m[1] ?? '') } : null;
    const need = [...new Set(tokenize(part).filter(w => !NUMBER.test(w) && !QUALIFIER.has(w) && w.length > 2))].map(w => [...new Set([w, ...expand(w)].map(stem))]);
    return { need, limit };
  }).filter(w => w.need.length);
  const sign = (bold.length ? bold.join('; ') : said).replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 150);
  const who = GROUPS.find(([re]) => re.test(section.group + ' ' + section.title))?.[1];
  return ways.length ? { id: 'BOOK-' + section.id, section: section.id, sign, action: 'Refer immediately.', who, ways } : null;
}
// Does the question describe this sign? terms: one Set of stemmed meanings per question word, in order.
export function signHit(rule, terms, tokens, raw) {
  return rule.ways.some(({ need, limit }) => {
    const at = need.map(any => terms.findIndex((set, i) => any.some(n => set.has(n)) && !negatedAt(tokens, i + 1) && tokens[i - 1] !== 'no'));
    const found = at.filter(i => i >= 0).length;
    if (found < (need.length > 2 ? Math.ceil(need.length * 0.67) : need.length)) return false;
    if (!limit) return true;
    const unit = { day: 'days?|din|दिन|rojulu|rojula|రోజు\\S*', week: 'weeks?|haft\\w*|हफ्त\\S*', month: 'months?|mahin\\w*|महीन\\S*', hour: 'hours?|ghant\\w*|घंट\\S*', minute: 'min\\w*|मिनट' }[limit.unit] ?? limit.unit;
    return [...raw.matchAll(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:°\\s*)?(?:${unit || ''})`, 'giu'))].some(m => {
      const v = +m[1];
      return limit.least ? (limit.equal ? v >= limit.n : v > limit.n) : (limit.equal ? v <= limit.n : v < limit.n);
    });
  });
}

// Everything the app needs to know about the loaded book compared with the original one.
export function adapt({ sections, escalation, vocab = {}, baseline, expand }) {
  if (!baseline) return { escalation, signs: [], limits: [], warnings: [], added: new Set() };
  // Another hospital may use the code ANC-1.2 for something else, so an id counts as known only with its own title.
  const known = new Set(sections.filter(s => baseline.titles[s.id] === titleKey(s)).map(s => s.id)), lines = new Set(baseline.lines), limits = [], warnings = [], signs = [], maps = new Map();
  for (const s of sections) {
    const before = baseline.limits[s.id];
    if (before) {
      const { changed, lost } = changedNumbers(before, anchors(s.text));
      if (!known.has(s.id) && lost > before.length / 2) { warnings.push({ section: s.id, lost }); changed.clear(); }
      else if (changed.size) { maps.set(s.id, changed); for (const [a, b] of changed) limits.push({ section: s.id, from: a, to: b }); }
      if (lost && !warnings.some(w => w.section === s.id)) warnings.push({ section: s.id, lost });
    }
    // ESC-1.1 to 1.3 say what to do; they are not signs.
    const danger = known.has(s.id) ? /^ESC-/.test(s.id) && !/^ESC-1\.[123]$/.test(s.id) : /^ESC-/.test(s.id) || DANGER_HEADING.test(s.title + ' ' + s.group);
    if (danger) for (const l of dangerLines(s.text)) {
      if (lines.has(lineKey(l))) continue;
      const rule = signRule(l, s, expand);
      if (rule) signs.push(rule);
    }
  }
  const moved = escalation.map(r => {
    if (!maps.has(r.section)) return r;
    const raw = maps.get(r.section), map = withUnits(raw);
    return { ...r, sign: reword(r.sign, raw), action: reword(r.action, raw), when: moveLimits(r.when, map, vocab), ...(r.unless && { unless: moveLimits(r.unless, map, vocab) }) };
  });
  return { escalation: moved, signs, limits, warnings, added: new Set(sections.filter(s => !known.has(s.id)).map(s => s.id)) };
}
export const makeBaseline = sections => ({
  ids: sections.map(s => s.id),
  titles: Object.fromEntries(sections.map(s => [s.id, titleKey(s)])),
  limits: Object.fromEntries(sections.filter(s => /^ESC-/.test(s.id)).map(s => [s.id, anchors(s.text)]).filter(([, a]) => a.length)),
  lines: [...new Set(sections.filter(s => /^ESC-/.test(s.id)).flatMap(s => dangerLines(s.text)).map(lineKey))],
});
