// Text normalisation shared by rules, retrieval and answers. Pure functions, no I/O.

// Devanagari, Bengali and Telugu digits -> ASCII. Each block's zero sits at a code point ending in hex 6
// (U+0966, U+09E6, U+0C66), so (cp - 6) & 0xF is the digit.
const INDIC_DIGIT = /[०-९০-৯౦-౯]/g;

// SMS / Roman-Hindi spellings -> one form, so a rule written once matches all of them. Language only, no clinical facts.
const SPELL = {
  nhi: 'nahi', nahin: 'nahi', nahee: 'nahi', rha: 'raha', rhaa: 'raha', rhi: 'rahi', rhe: 'rahe', kr: 'kar', krna: 'karna', krke: 'karke',
  bhut: 'bahut', bht: 'bahut', bohot: 'bahut', bahot: 'bahut', bohut: 'bahut', jyada: 'zyada', jada: 'zyada', jiyada: 'zyada', zada: 'zyada',
  h: 'hai', hy: 'hai', thik: 'theek', thk: 'theek', mein: 'me', pr: 'par', bukhaar: 'bukhar', bukar: 'bukhar', bhukhar: 'bukhar',
  baccha: 'bachcha', bachha: 'bachcha', bacche: 'bachche', bachhe: 'bachche', bachi: 'bachchi', khun: 'khoon', ulty: 'ulti', ultee: 'ulti',
  pani: 'paani', sans: 'saans', swas: 'saans', ankh: 'aankh', ankhen: 'aankhen', aankhe: 'aankhen', taapman: 'tapman',
};
// Emphasis words carry no meaning for matching; dropping them lets "hil hi nahi raha" match "hil nahi raha".
const DROP = new Set(['hi', 'bhi', 'toh', 'to']); // not 'ekdum'/'bilkul': "ekdum safed" must stay stronger than "safed"

// rules/lexicon.json turned round: local word -> English words. An English key also means itself.
export function meaningsOf(lexicon) {
  const m = new Map();
  const put = (w, en) => m.set(w, [...new Set([...(m.get(w) ?? []), ...en])]);
  for (const [key, local] of Object.entries(lexicon)) if (!key.startsWith('_')) {
    for (const w of tokenize(local)) put(w, key.split(' '));
    if (!key.includes(' ')) put(key, [key]);
  }
  return m;
}

export function clean(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(INDIC_DIGIT, d => String((d.charCodeAt(0) - 6) & 0xf))
    .replace(/(\p{L})\1{2,}/gu, '$1$1'); // "bleedinggg" -> "bleedingg" (fuzzy match catches the rest)
}

// Words and numbers; keeps decimals ("11.5cm" -> "11.5", "cm"). Works for Latin, Devanagari, Bengali, Telugu.
export const tokenize = s => (clean(s).match(/[\p{L}\p{M}\p{N}]+(?:\.\d+)?/gu) ?? []).map(t => SPELL[t] ?? t).filter(t => !DROP.has(t));

// "bukhar nahi hai", "jhatke bhi nahi aaye": the sign at tokens[..k) is denied when the next word (after one filler)
// is a negation, unless the word after it says the sign goes on: "bukhar nahi utar raha", "khoon nahi ruk raha".
// Hindi, English, Telugu, Bengali and Marathi words for "not" or "is not there".
const NEG = new Set(['nahi', 'not', 'नहीं', 'नही', 'ledu', 'లేదు', 'na', 'nai', 'না', 'nei', 'নেই', 'नाही', 'nahin']);
const FILLER = new Set(['to', 'koi', 'abhi', 'bilkul', 'ekdum']);
const GOES_ON = /^(utar|ruk|ja|jaa|ghat|kam|band|tham|gaya|gayi|gaye|chhod|nikal|mit|hat)/;
export function negatedAt(tokens, k) {
  if (FILLER.has(tokens[k])) k++;
  return NEG.has(tokens[k]) && !GOES_ON.test(tokens[k + 1] ?? '');
}

// synonyms: { "variant phrase": "canonical words" }. A hit APPENDS the canonical words; the original stays.
// A denied variant ("dast nahi hai") appends nothing.
// ponytail: scans every synonym per call; fine for a few hundred entries.
// Keep the original tokens for retrieval. Only numeric rule matching uses this reading.
const units = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const values = new Map(units.map((word, i) => [word, i]));
'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w,i) => values.set(w, 20+i*10));
'ek do teen chaar paanch chhe saat aath nau das'.split(' ').forEach((w,i) => values.set(w,i+1));
for (const [w,n] of Object.entries({char:4,panch:5,chhah:6,terah:13,bees:20,tees:30,chalis:40,chaalis:40,pachas:50,sattar:70,assi:80,nabbe:90})) values.set(w,n);
const words = [...values.keys()].join('|');
const reading = new RegExp(String.raw`\b(?:(one|two|ek|do)[ -]+(?:(hundred|sau)(?:[ -]+and)?[ -]+)?(?=(?:${words})\b))?(${words})(?:[ -]+(one|two|three|four|five|six|seven|eight|nine))?(?: point (${words}))?\b`, 'g');
function numericText(raw) {
  if (!/\b(bp|pressure|hb|haemoglobin|hemoglobin|sugar|glucose|temperature|temp|thermometer|breaths?|breathing|coughing|cough|swasa|swaasa|saans|shwas|shwaas|swas|rr|muac|fever|bukhar|pad|bumps|days?|hours?|ghante|minutes|pustules|weeks|jaundice)\b/.test(raw)) return raw;
  return raw.replace(reading, (all, lead, hundred, word, digit, fraction) => {
    let n = values.get(word);
    if (lead && !hundred && n < 20 || digit && n < 20 || values.get(fraction) > 9) return all;
    if (lead) n += values.get(lead)*100;
    if (digit) n += values.get(digit);
    return String(n) + (fraction ? '.' + values.get(fraction) : '');
  });
}

const variants = new WeakMap(); // tokenised synonyms, so thousands of calls do not re-tokenise them
export function normalize(text, synonyms = {}) {
  if (!variants.has(synonyms)) variants.set(synonyms, Object.entries(synonyms).map(([v, c]) => [tokenize(v), tokenize(c)]));
  const tokens = tokenize(text);
  const own = [...tokens];
  for (const [v, canonical] of variants.get(synonyms)) {
    for (let i = 0; v.length && i + v.length <= own.length; i++) {
      if (v.every((w, j) => own[i + j] === w) && !negatedAt(own, i + v.length)) { tokens.push(...canonical); break; }
    }
  }
  return { raw: clean(text), numeric: numericText(clean(text)), tokens, joined: ` ${tokens.join(' ')} ` };
}
