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
    // "i always get confuse", "mujhe confusion hai": the worker is unsure, nobody is confused.
    (/^confus/.test(t[i]) && t.slice(Math.max(0, i - 4), i).some(w => /^(i|me|mujhe|mujhko|hame|humko|hum|bahut|मुझे)$/.test(w)) && !t.slice(Math.max(0, i - 4), i).some(w => /^(he|she|wo|woh|patient|unko|usko|maa)$/.test(w))) ||
    (t[i - 1] === 'no' && /^(bleed|bleeding|vaginal bleeding|headache|swelling|spotting|pet dard|leaking|chest indrawing|indrawing|fits|chest pain|jaundiced?|ribs pulling in|breathless*(?:ness)?|fever|vomiting|convulsions?|chest pulling|pain)$/.test(p.join(' '))) ||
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

// A general question ABOUT a danger sign ("bukhar kitne se upar maante hain", "which signs are danger signs"), not a
// report of someone who has it. It is answered from the protocol instead of escalated (SCP-1.1: ESC is a covered topic).
// Any hint of a real person or a real reading switches this off, so a case report always escalates (ESC-1.2).
const ABOUT = new RegExp([
  String.raw`(?:sirf|only|just) (?:jaa?nkari|information|info)\b`, String.raw`\b(?:jaa?nkari|information|training|quiz|poster|revision) (?:quiz )?(?:ke|ka|for) (?:liye|baare|bare)\b`,
  String.raw`\bfull form\b|\bcut ?off\b|\bdefinition\b|\bmatlab kitn|\bcounts? as\b|\bconsidered\b|\bwhat counts\b`,
  String.raw`\b(?:kise|kya|kisko) (?:kehte|kahte|bolte|naam)\b`,
  String.raw`\b(?:maante|mante|ginte) (?:hai|hain|h)\b|\b(?:maana|mana|gina|maani|mani) (?:jaa?ta|jaa?ti|jaa?te|jaye)\b`,
  String.raw`\b(?:danger|warning|khatre ke|khatre ki) ?(?:sign|nishan|nishani|sanket|lakshan)s? (?:kaun|kya|kon|list|ki list|ginte|batao|bata|sunao)`,
  String.raw`\b(?:kaun|kon|kaunse|kaunsi|kaunsa|kya kya|which|what are the|list)\b[^?.]{0,40}\b(?:danger|warning|khatre|lakshan|signs?|nishan)`,
  String.raw`\b(?:kitn[aei]|how many|how much|how high|how low|what)\b[^?.,]{0,45}\b(?:se|than|above|below|over|under|par|pe|baad|after)\b[^?.,]{0,40}\b(?:refer|danger|bhej|maan|high|bukhar|fever|serious|count)`,
].join('|'), 'i');
const CASE = new RegExp([
  // A report may share a sentence with a definition or a training question.
  String.raw`\b(?:my|our|this|the|a|her|his)?\s*(?:baby|newborn|infant|child|toddler|mother|woman|lady|girl|boy|man|she|he)\s+(?:is|has|was|had|cannot|can't|isn't|won't|stopped|started|keeps|with)\b`,
  String.raw`\b(?:my|our|this) (?:pregnant )?(?:baby|newborn|infant|child|mother|wife|daughter|son|patient)\b`,
  String.raw`\d{2,3} ?(?:/|by|bata) ?\d{2,3}`, String.raw`\b(?:uska|uski|usko|uske|iska|iski|isko|iske|meri|mere|mera|hamari|hamare|patient|abhi|aaj|kal|subah|raat|achanak|since|today|yesterday|now)\b`,
  String.raw`\b(?:ek|one) (?:aurat|mahila|bachch|bacch|didi|bahu|jachcha|pregnant|woman|lady|child|baby|aadmi|uncle|aunty|marij|mareej|mariz)`,
  String.raw`\b\d+ ?(?:din|hafte|week|weeks|mahine|month|months|saal|day|days|year|years) (?:ka|ki|ke|se|old|pregnant)\b`,
  String.raw`\b(?:raha|rahi|rahe|rha|rhi|rhe) (?:hai|hain|h)\b`, String.raw`\b(?:ho gaya|ho gayi|aa gaya|aa gayi|nikla|nikli|aaya|aayi)\b`,
].join('|'), 'i');
export const asksAbout = norm => ABOUT.test(norm.raw) && !CASE.test(norm.raw.replace(/\b(?:pooch|puch|puchh|poochh|bol|seekh|padh|bana) (?:raha|rahi|rahe|rha|rhi) (?:hai|hain|h|hu|hun|hoon)\b/g, ' '));
