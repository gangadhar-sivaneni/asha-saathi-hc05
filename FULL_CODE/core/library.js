// The protocol documents on this phone: the original book plus what the user added, replaced or deleted.
// State is small and plain: { removed: ['NUT'], docs: { EYE: { title, file, at, sections: [{id, group, title, text}] } } }.
// One document = one code (ANC, IMM, EYE). Pure functions; the app decides where the state is saved.
import { parseDocument } from './protocols.js';
import { adapt } from './edition.js';
import { visRules } from './visits.js';

export const EMPTY = { removed: [], docs: {} };
export const codeOf = s => s.id.split('-')[0];
export const MAX_FILE = 1_000_000, MAX_SECTIONS = 1500;

const byCode = sections => {
  const m = new Map();
  for (const s of sections) m.has(codeOf(s)) ? m.get(codeOf(s)).push(s) : m.set(codeOf(s), [s]);
  return m;
};
// All sections in use, original order first, then the user's new documents.
export function sectionsOf(original, state) {
  const base = byCode(original), out = [];
  for (const [code, list] of base) if (!state.removed.includes(code)) out.push(...(state.docs[code]?.sections.map(s => ({ ...s, doc: list[0].doc })) ?? list));
  for (const [code, d] of Object.entries(state.docs)) if (!base.has(code)) out.push(...d.sections.map(s => ({ ...s, doc: d.title })));
  return out;
}
// Saved data can be old or damaged: keep only what still has the right shape.
export function checkedState(x) {
  const docs = {};
  for (const [code, d] of Object.entries(x?.docs ?? {})) {
    if (/^[A-Z]{2,6}$/.test(code) && Array.isArray(d?.sections) && d.sections.length &&
      d.sections.every(s => typeof s?.text === 'string' && typeof s.title === 'string' && new RegExp(`^${code}-\\d+\\.\\d+$`).test(s.id))) docs[code] = d;
  }
  return { removed: (Array.isArray(x?.removed) ? x.removed : []).filter(c => typeof c === 'string'), docs };
}

// What adding these files would do. Nothing is applied: the app shows `changes` and the user decides.
export function planAdd(original, state, files, now = new Date().toISOString()) {
  const base = byCode(original), next = { removed: [...state.removed], docs: { ...state.docs } }, changes = [];
  for (const { name, text } of files) {
    if (text.length > MAX_FILE) throw Error('size');
    const inUse = new Set(sectionsOf(original, next).map(codeOf));
    for (const c of base.keys()) inUse.add(c); // a deleted original keeps its code, so "restore" can never clash
    // The same file added twice updates the first copy instead of making a second one.
    const same = Object.entries(next.docs).find(([, d]) => d.file === name && !base.has(codeOf(d.sections[0])));
    if (same) inUse.delete(same[0]);
    const parsed = parseDocument(text, name, inUse);
    for (const [code, list] of byCode(parsed.sections)) {
      const current = next.removed.includes(code) ? null : next.docs[code]?.sections ?? base.get(code) ?? null;
      let sections = list, kind = current ? 'replace' : 'new';
      if (current) {
        const fresh = new Map(list.map(s => [s.id, s]));
        // A file with under half of the document's sections is a partial update: the other sections stay.
        if (current.filter(s => fresh.has(s.id)).length < current.length / 2) {
          kind = 'update';
          const had = new Set(current.map(s => s.id));
          sections = [...current.map(s => fresh.get(s.id) ?? s), ...list.filter(s => !had.has(s.id))];
        }
      }
      next.removed = next.removed.filter(c => c !== code);
      next.docs[code] = { title: parsed.codes.length === 1 ? parsed.title : list[0].group || code, file: name, at: now,
        sections: sections.map(({ id, group, title, text: body }) => ({ id, group, title, text: body })) };
      changes.push({ code, kind, n: list.length, title: next.docs[code].title });
    }
  }
  if (!changes.length) throw Error('empty');
  if (sectionsOf(original, next).length > MAX_SECTIONS) throw Error('size');
  return { next, changes };
}
export function remove(original, state, code) {
  const { [code]: gone, ...docs } = state.docs;
  return { docs, removed: original.some(s => codeOf(s) === code) ? [...new Set([...state.removed, code])] : state.removed };
}
export function restore(state, code) {
  const { [code]: gone, ...docs } = state.docs;
  return { docs, removed: state.removed.filter(c => c !== code) };
}
// Safety effects of going from one book to another, for the review sheet.
export function effects(data, before, after) {
  const key = x => JSON.stringify(x), a = adapt({ ...data, sections: before }), b = adapt({ ...data, sections: after });
  const fresh = k => { const had = new Set(a[k].map(key)); return b[k].filter(x => !had.has(key(x))); };
  const v0 = visRules(before, data.visOriginal), v1 = visRules(after, data.visOriginal);
  return { limits: fresh('limits'), signs: fresh('signs'), warnings: fresh('warnings'),
    visits: key(v0.vis) !== key(v1.vis), visitProblems: v1.problems.filter(p => !v0.problems.includes(p)) };
}
