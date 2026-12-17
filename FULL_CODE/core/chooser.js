// Which section does this question belong to? A softmax regression over words, word pairs, 4-letter pieces and English
// meanings, trained offline by scripts/train_chooser.js on labelled example questions and the book's own sentences.
// It only re-orders sections that search already found; the answer text is still quoted from the protocol.
import { STOP } from './retrieve.js';
export function chooserFeatures(tokens, meanings) {
  const w = tokens.filter(t => !STOP.has(t) && !/^\d+(\.\d+)?$/.test(t)), out = new Set(w);
  w.slice(1).forEach((t, i) => out.add(w[i] + ' ' + t));
  for (const t of w) {
    if (t.length > 4) for (let i = 0; i <= t.length - 4; i++) out.add('_' + t.slice(i, i + 4));
    for (const en of meanings.get(t) ?? []) out.add('=' + en);
  }
  return [...out];
}
// model: { ids: [section id], b: [bias], w: { feature: [class, weight*10, class, weight*10, ...] } } -> Map id -> 0..1
export function chooseSection(model, tokens, meanings) {
  const f = chooserFeatures(tokens, meanings), z = model.b.slice(), k = 0.1 / Math.sqrt(f.length || 1);
  for (const x of f) {
    const row = Object.hasOwn(model.w, x) ? model.w[x] : [];
    for (let i = 0; i < row.length; i += 2) z[row[i]] += row[i + 1] * k;
  }
  const top = Math.max(...z), e = z.map(v => Math.exp(v - top)), sum = e.reduce((a, v) => a + v, 0);
  return new Map(model.ids.map((id, i) => [id, Math.log(1 + 99 * e[i] / sum) / Math.log(100)]));
}
