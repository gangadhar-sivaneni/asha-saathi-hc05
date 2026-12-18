// Second danger check. It runs only when no fixed rule fired, and it can only ADD a referral, never remove one.
// A logistic regression over words and word pairs: score = bias + sum of learned weights. Trained offline by
// scripts/train_net.js on labelled example questions; on the phone it is a table lookup. Wording it recognises as
// danger-like is treated as a danger sign, as ESC-1.2 asks ("if you are not sure ... treat it as present and refer").
// meanings: local word -> English words (rules/lexicon.json), so "jwaram", "bukhar" and "fever" share one weight.
import { negatedAt } from './text.js';

export function netFeatures(tokens, meanings = new Map()) {
  // A word that is denied ("khoon nahi", "రక్తస్రావం లేదు") is a different feature from the word itself.
  const words = tokens.map((t, i) => /^\d/.test(t) ? '#' : negatedAt(tokens, i + 1) ? '!' + t : t); // numbers are the fixed rules' job
  const en = tokens.flatMap((t, i) => (meanings.get(t) ?? []).map(w => (negatedAt(tokens, i + 1) ? '!=' : '=') + w));
  return [...new Set([...words, ...words.slice(1).map((w, i) => words[i] + ' ' + w), ...en])];
}
export function dangerScore(net, tokens, meanings) {
  const known = netFeatures(tokens, meanings);
  let z = 0;
  for (const f of known) z += Object.hasOwn(net.w, f) ? net.w[f] : 0;
  return 1 / (1 + Math.exp(-(net.b + z / Math.sqrt(known.length || 1))));
}
