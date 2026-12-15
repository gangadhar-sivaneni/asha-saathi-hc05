import { tokenize, negatedAt } from './text.js';

// Hard-coded rule matcher used for danger-sign escalation and for refusal. Pure code, no model.
// Rule:      { id, section, when: [trigger, ...], unless?: condition, ... }  -> fires if ANY trigger hits
// Trigger:   condition | [condition, ...]                                   -> ALL conditions must hit
// Condition: "a|b|@NAME"                  any phrase, whole words; "bleed*" = word prefix;
//                                         one-word phrases >= fuzzyMin letters also match with 1 typo;
//                                         @NAME = the named list in rules/vocab.json
//            { num: "bp_sys"|"@NAME"|regex, gte|gt|lte|lt }   first capture group that matched, compared;
//                                         with no bounds the regex only has to match (on the raw lower-cased text)
// vocab.json value: "a|b" or a list of conditions (ANY of them). Lists named in config "negatable" ignore a
// phrase that is directly denied ("bukhar nahi hai"); see negatedAt in text.js. Full spec: docs/PLAN.md section 6.
const NUM = {
  bp_sys: String.raw`(?<![\d/])(\d{2,3})\s*(?:/|by|bata|over)\s*\d{2,3}(?![\d/])|(?<![a-z])(?:upar|upper|systolic|sys)(?:\s*(?:wala|vala|wali|ka))?\D{0,4}(\d{2,3})(?!\d)|(?<!(?<!\d\s{0,3})(?:neeche|niche|lower|diastolic|dia)(?:\s*(?:wala|vala|wali|ka))?\s*)(?<![\d.])(\d{2,3})\s*(?:upar|upper)(?![a-z])`,
  bp_dia: String.raw`(?<![\d/])\d{2,3}\s*(?:/|by|bata|over)\s*(\d{2,3})(?![\d/])|(?<![a-z])(?:neeche|niche|lower|diastolic|dia)(?:\s*(?:wala|vala|wali|ka))?\D{0,4}(\d{2,3})(?!\d)|(?<!(?<!\d\s{0,3})(?:upar|upper|systolic|sys)(?:\s*(?:wala|vala|wali|ka))?\s*)(?<![\d.])(\d{2,3})\s*(?:neeche|niche|lower)(?![a-z])`,
};

export const inRange = (v, c) => !Number.isNaN(v) &&
  (c.gte === undefined || v >= c.gte) && (c.gt === undefined || v > c.gt) &&
  (c.lte === undefined || v <= c.lte) && (c.lt === undefined || v < c.lt);

function oneEdit(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

// Cache fixed rule phrases only. Questions and register data are never cached here.
const phrases = new Map();
function phraseHit(norm, phrase, o, negatable) {
  const prefix = phrase.endsWith('*');
  if (!phrases.has(phrase)) phrases.set(phrase, tokenize(phrase));
  const p = phrases.get(phrase), t = norm.tokens, last = p.length - 1;
  if (!p.length) return false;
  const denied = i => (negatable && negatedAt(t, i + p.length)) ||
    (t[i - 1] === 'no' && /^(bleed|bleeding|vaginal bleeding|headache|swelling|spotting|pet dard|leaking|chest indrawing|indrawing|fits|chest pain|jaundiced?|ribs pulling in)$/.test(p.join(' '))) ||
    (negatable && ['ledu', 'లేదు'].includes(t[i + p.length])) ||
    (t[i - 1] === 'na' && /^(bukhar|badbu)$/.test(p.join(' '))) ||
    (t[i - 1] === 'bina' && t[i] === 'badbu' && t[i+1] === 'ke') ||
    (t[i - 1] === 'kamra' && t[i] === 'thanda') ||
    (t[i + p.length] === 'nahi' && /^(bada phoda|bada foda|labour|dabav)$/.test(p.join(' ')));
  for (let i = 0; i + p.length <= t.length; i++) {
    if (p.every((w, j) => (prefix && j === last ? t[i + j].startsWith(w) : t[i + j] === w)) && !denied(i)) return true;
  }
  return !prefix && p.length === 1 && p[0].length >= o.fuzzyMin && t.some((x,i) => oneEdit(x, p[0]) && !denied(i));
}

function lookup(vocab, ref) {
  const v = vocab[ref.slice(1)];
  if (v === undefined) throw new Error(`unknown vocab name ${ref} (rules/vocab.json)`);
  return v;
}

function condHit(norm, c, o, negatable = false) {
  if (Array.isArray(c)) return c.some(x => condHit(norm, x, o, negatable)); // a vocab list: any
  if (typeof c === 'string') {
    return c.split('|').some(p => (p = p.trim()).startsWith('@')
      ? condHit(norm, lookup(o.vocab, p), o, negatable || o.negatable.has(p.slice(1)))
      : phraseHit(norm, p, o, negatable));
  }
  const re = NUM[c.num] ?? (c.num.startsWith('@') ? lookup(o.vocab, c.num) : c.num);
  const bounded = ['gte', 'gt', 'lte', 'lt'].some(k => c[k] !== undefined);
  // Preserve the original reading, especially for exclusions and unbounded patterns.
  const inputs = bounded && o.fuzzyMin !== Infinity && norm.numeric && norm.numeric !== norm.raw
    ? [norm.raw, norm.numeric] : [norm.raw];
  for (const input of inputs) for (const m of input.matchAll(new RegExp(re, 'gu'))) {
    if (!bounded) return true; // no bounds: the pattern only has to appear
    if (inRange(parseFloat(m.slice(1).find(g => g !== undefined) ?? m[0]), c)) return true;
  }
  return false;
}

export function matchRules(norm, rules, { fuzzyMin = 7, vocab = {}, negatable = [] } = {}) {
  const o = { fuzzyMin, vocab, negatable: new Set(negatable) }, exact = { ...o, fuzzyMin: Infinity };
  return rules.filter(r =>
    !(r.unless && condHit(norm, r.unless, exact)) &&
    r.when.some(t => [].concat(t).every(c => condHit(norm, c, o))));
}
