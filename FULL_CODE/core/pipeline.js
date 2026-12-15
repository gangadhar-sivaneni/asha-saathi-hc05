import { normalize } from './text.js';
import { matchRules } from './rules.js';
import { buildIndex, retrieve, STOP } from './retrieve.js';
import { extract } from './answer.js';

const ASK = /(^|[^\p{L}])(kab|kitna|kitni|kitne|kya|kaise|kaun|kaunsa|kaunse|konsa|kahan|kyu|kyon|kis|chahiye|sakte|what|when|how|which|why|कब|कितना|कितनी|क्या|कैसे|कौन)([^\p{L}]|$)/iu;

// Search-only translations. They cannot add or suppress a danger or refusal trigger.
const equivalents = {
  exercise: 'physical activity', kasrat: 'physical activity', vyayam: 'physical activity',
  nehlana: 'bathe', nahlana: 'bathe', nehlaye: 'bathe', nahana: 'bathe',

  wapas: 'back', gaadi: 'transport', chhodne: 'drop',
  haemoglobin: 'hb', second: '2nd', third: '3rd', fourth: '4th'
};
const searchTerms = words => words.flatMap(w => Object.hasOwn(equivalents, w)
  ? [w, ...equivalents[w].split(' ')] : [w]);

// SCP-1.2: verify that the requested use and patient group are covered.
// Filter both excerpts. A matching drug name alone does not establish scope.
const generic = new Set(('i can you help could should would tell please me about where which who give take need want ' +
  'hospital clinic village patient family health medical home baby boy girl child mother man woman doctor children old years ' +
  'year day days months month hours age time now taken after before today get at hospital in the have has had be with by if ' +
  'this there all problem new good one two first for form during late normal aap mujhe saal din mahine bachcha bachche').split(' '));

function applicableHits(hits, norm, terms, ix) {
  const q = norm.raw;
  const child = /\b(?:bach+[aei]|bacch[aei]|bachw[ae]|babu|baby|babies|infant|kids?|child(?:ren)?|toddler|pediatric|paediatric|newborn|son|daughter|ladk[ai]|bet[ai]|pillav\w*|paapa|papa)\b|बच्च|शिशु|बेट[ाी]|పిల్ల|బాబు|పాప/u.test(q)
    || /\b(?:[1-9]|1[0-7])[- ]*(?:year[s]?[- ]*old|yr[- ]*old|saal (?:ka|ke|ki))\b/.test(q);
  const maternal = /pregnan|garbh|antenatal|trimester|\b(?:anc|lmp|edd|pregnent|prasav|postpartum)\b|गर्भ|प्रेग|గర్భ/.test(q);
  const deworm = /albendazol|deworm|keede|keedo|kide|worm tablet|कीड़|एल्बेंड|అల్బెండ/.test(q);
  const dose = /\b(?:dosage|dosing|dose|mg|ml|milligrams?|kitn[ai]|units?|how much|enni|entha)\b|कितन|खुराक|डोज|మోతాదు/.test(q);
  const supplement = /\b(?:calcium|folic|iron|ifa|lal goli)\b|आयरन|कैल्शियम/.test(q);
  if (child && (deworm || (supplement && dose && !maternal))) return [];
  if (deworm && !maternal) return [];
  // A generic demographic or a location alone cannot support an answer.
  const anchors = terms.filter(t => !STOP.has(t) && !generic.has(t) && !/^\d/.test(t));
  if (/\b(?:which|what|choose|recommend|suggest)\s+(?:\w+ ){0,2}(?:drug|medication|medicine|antibiotic|syrup|pill|ointment|cream|tablet)s?\b/.test(q)
      || /\b(?:drug|medicine|pill|syrup|tablet) (?:should|can|could) i give\b/.test(q)) return [];
  const knownTopic = terms.some(w => /^(?:zinc|ors|iron|ifa|folic|calcium|vitamin|vaccine|tika|td|tt|bcg|opv|ipv|fipv|rvv|pcv|dpt|penta|pentavalent|mr|hpv|hepb|rota|rotavirus|hep|hepatitis)$/.test(w));
  if (dose && !knownTopic && !deworm && !supplement &&
      /\b(?:dose|dosage|dosing|mg|medicine|syrup|injection|tablet|capsule|drug|ointment|cream|antibiotic|pill|drops)\b|दवा|మందు/.test(q)) return [];
  return hits.filter(({section: {id}}) => {
    if (!anchors.some(t => ix.tf[ix.positions.get(id)].has(t))) return false;
    if (child && !maternal && /^(ANC-|HBNC-3\.|IMM-4\.1$)/.test(id)) return false;
    if (deworm) return id === 'ANC-2.4';
    if (dose && /\bzinc\b/.test(q)) return id === 'CHD-1.3';
    if (dose && /\bors\b/.test(q)) return id.startsWith('CHD-1.');
    return true;
  });
}

// One question -> one result. The order is fixed (docs/PLAN.md section 4):
//   1. danger-sign rules (before anything else; nothing later can undo an escalation)
//   2. refusal rules + "retrieval not confident" -> refuse and redirect to a doctor
//   3. answer = the best section's own sentences, citing the top 2 leaf sections
// Same code runs in Node (submission files) and in the phone's WebView (app).
export function makeAssistant({ sections, escalation, refusal, synonyms, keywords, vocab = {}, config }) {
  const ix = buildIndex(sections, keywords);
  ix.positions = new Map(sections.map((s, i) => [s.id, i]));
  const byId = new Map(sections.map(s => [s.id, s]));
  const opts = { fuzzyMin: config.fuzzy_min_len ?? 7, vocab, negatable: config.negatable ?? [] };

  return function ask(question) {
    const t0 = performance.now();
    const norm = normalize(question, synonyms);
    const done = r => ({ ...r, sources: r.cited.map(id => byId.get(id)).filter(Boolean), latency_ms: performance.now() - t0 });

    const esc = matchRules(norm, escalation, opts);
    if (esc.length) {
      const cited = [...new Set([...esc.map(x => x.section), ...(esc[0].also ?? [])])].slice(0, 2);
      // Name the sign of the first matching rule per cited section (protocol wording: key facts live here).
      const signs = cited.map(id => esc.find(x => x.section === id)).filter(Boolean).map(x => `${x.sign} [${x.section}]`);
      const r = esc[0], sec = byId.get(r.section);
      return done({
        type: 'ESCALATE', escalate: true, refused: false, rule_ids: esc.map(x => x.id), cited, action: r.action ?? '', signs: signs.join('; '),
        text: `${config.escalate_prefix} ${r.action ?? ''} Danger sign: ${signs.join('; ')}. ${sec ? extract(sec, norm.tokens, ix, 150) : ''}`.replace(/\s+/g, ' ').trim(),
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
    const hits = applicableHits(retrieve(ix, terms, 8, focus), norm, terms, ix).slice(0, 2);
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
