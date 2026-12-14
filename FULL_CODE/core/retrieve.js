import { tokenize } from './text.js';

// BM25 over leaf sections. keywords: { "ANC-1.2": "extra hinglish words" } boosts recall; never shown as protocol text.
export function buildIndex(sections, keywords = {}) {
  // keywords count once each (repeating a word in keywords.json must not inflate its weight)
  const docs = sections.map(s => [...tokenize([s.id, s.group, s.title, s.text].join(' ')), ...new Set(tokenize(keywords[s.id] ?? ''))]);
  const df = new Map();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const tf = docs.map(d => d.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map()));
  const avg = docs.reduce((a, d) => a + d.length, 0) / (docs.length || 1);
  return { sections, tf, len: docs.map(d => d.length), df, avg, N: docs.length };
}

export const idf = (ix, t) => {
  const n = ix.df.get(t) ?? 0;
  return Math.log(1 + (ix.N - n + 0.5) / (n + 0.5));
};

// Hinglish/English filler that says nothing about the topic. Query side only; the danger rules never use this list.
export const STOP = new Set(('hai hain ho hota hoti hote tha thi the raha rahi rahe ka ki ke ko me se pe par aur ya ek kya kab kaise kyu kyon ' +
  'kitna kitni kitne karna karni karne kare karein karu kar chahiye sakte sakta sakti didi sir madam ji namaste bhaiya meri mera mere ' +
  'unka unki unke uska uski uske iska iski inka hamare hamara apne abhi kal aaj wo woh ye yeh is us koi kuch bhi bas baat poochni ' +
  'bol bata batao rahi hu hun ward se bol ghar theek thik accha achha wala wali wale gaya gayi gaye diya liya hua hui hue lag lagta ' +
  'takleef dikkat nahi anm phone utha uthaya kis kise kaun kaunsa kaunse konsa baar jaanne liye information the a an is are was to of in on for and or what when how much many does do it this that my her his their').split(' '));

// focus: tokens of the question's last clause (where the actual question usually is) count double.
export function retrieve(ix, tokens, k = 3, focus = [], k1 = 1.2, b = 0.75) {
  const q = [...new Set(tokens)].filter(t => !STOP.has(t) && !/^\d+(\.\d+)?$/.test(t)); // bare numbers ("ward 4") mislead search
  const w = new Set(focus);
  return ix.tf
    .map((m, i) => {
      let score = 0;
      for (const t of q) {
        const f = m.get(t);
        if (f) score += (w.has(t) ? 2 : 1) * idf(ix, t) * f * (k1 + 1) / (f + k1 * (1 - b + b * ix.len[i] / ix.avg));
      }
      return { section: ix.sections[i], score };
    })
    .filter(h => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
