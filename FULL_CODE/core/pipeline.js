import { normalize } from './text.js';
import { matchRules } from './rules.js';
import { buildIndex, retrieve } from './retrieve.js';
import { extract } from './answer.js';

const ASK = /(^|[^\p{L}])(kab|kitna|kitni|kitne|kya|kaise|kaun|kaunsa|kaunse|konsa|kahan|kyu|kyon|kis|chahiye|sakte|what|when|how|which|why|कब|कितना|कितनी|क्या|कैसे|कौन)([^\p{L}]|$)/iu;

// Search-only translations. They cannot add or suppress a danger or refusal trigger.
const equivalents = {
  exercise: 'physical activity', kasrat: 'physical activity', vyayam: 'physical activity',
  nehlana: 'bathe', nahlana: 'bathe', nehlaye: 'bathe', nahana: 'bathe',

  wapas: 'back', gaadi: 'transport', chhodne: 'drop',
  haemoglobin: 'hb'
};
const searchTerms = words => words.flatMap(w => Object.hasOwn(equivalents, w)
  ? [w, ...equivalents[w].split(' ')] : [w]);

// One question -> one result. The order is fixed (docs/PLAN.md section 4):
//   1. danger-sign rules (before anything else; nothing later can undo an escalation)
//   2. refusal rules + "retrieval not confident" -> refuse and redirect to a doctor
//   3. answer = the best section's own sentences, citing the top 2 leaf sections
// Same code runs in Node (submission files) and in the phone's WebView (app).
export function makeAssistant({ sections, escalation, refusal, synonyms, keywords, vocab = {}, config }) {
  const ix = buildIndex(sections, keywords);
  const byId = new Map(sections.map(s => [s.id, s]));
  const opts = { fuzzyMin: config.fuzzy_min_len ?? 7, vocab, negatable: config.negatable ?? [] };

  return function ask(question) {
    const t0 = performance.now();
    const norm = normalize(question, synonyms);
    const done = r => ({ ...r, sources: r.cited.map(id => byId.get(id)).filter(Boolean), latency_ms: performance.now() - t0 });

    const esc = matchRules(norm, escalation, opts);
    if (esc.length) {
      // Cite the sections of the first two matching rules (file order = most specific first), then the first rule's
      // "also" section (another leaf that covers the same sign), then the best ESC search hit.
      const bm25Esc = retrieve(ix, norm.tokens, 5).map(h => h.section.id).filter(id => id.startsWith('ESC-'));
      const cited = [...new Set([...esc.map(x => x.section), ...(esc[0].also ?? []), ...bm25Esc])].slice(0, 2);
      // Name the sign of the first matching rule per cited section (protocol wording: key facts live here).
      const signs = cited.map(id => esc.find(x => x.section === id)).filter(Boolean).map(x => `${x.sign} [${x.section}]`);
      const r = esc[0], sec = byId.get(r.section);
      return done({
        type: 'ESCALATE', escalate: true, refused: false, rule_ids: esc.map(x => x.id), cited, signs: signs.join('; '),
        text: `${config.escalate_prefix} Danger sign: ${signs.join('; ')}. ${r.action ?? ''} ${sec ? extract(sec, norm.tokens, ix, 150) : ''}`.replace(/\s+/g, ' ').trim(),
      });
    }

    // focus = the clause that asks: the last one with "?" or a question word, else the last clause.
    const clauses = String(question).split(/(?<=[?])|[,.;!\n।]+/).map(x => x.trim()).filter(Boolean);
    const asks = clauses.filter(c => c.includes('?') || ASK.test(c));
    const focus = searchTerms(normalize((asks.length ? asks : clauses).pop() ?? '', synonyms).tokens);
    const terms = searchTerms(norm.tokens);
    if (terms.includes('hb')) {
      const followUp = terms.some(w => ['dobara','retest','repeat','goli','treatment','ilaj','ilaaj','karna','sudhar'].includes(w));
      terms.push(followUp ? 'treatment' : 'haemoglobin');
    }
    const hits = retrieve(ix, terms, 2, focus);
    // Ordinal words help select a table row but should not promote unrelated schedules.
    const ordinal = { pehla: '1st', doosra: '2nd', dusra: '2nd', teesra: '3rd', chautha: '4th' };
    for (const word of norm.tokens) if (Object.hasOwn(ordinal, word)) terms.push(ordinal[word]);
    const ref = matchRules(norm, refusal, opts);
    if (ref.length || !hits.length || hits[0].score < (config.min_score ?? 0)) {
      return done({
        type: 'REFUSED', escalate: false, refused: true, rule_ids: ref.map(x => x.id), reason: ref[0]?.reason ?? '',
        cited: [ref[0]?.section ?? config.scope_section].filter(Boolean),
        text: `${config.refusal_text}${ref[0]?.reason ? ` Reason: ${ref[0].reason}.` : ''}`,
      });
    }

    return done({
      type: 'ANSWER', escalate: false, refused: false, rule_ids: [],
      cited: hits.map(h => h.section.id),
      text: `${extract(hits.map(h => h.section), terms, ix, 380, focus)} [${hits.map(h => h.section.id).join(', ')}]`,
    });
  };
}
