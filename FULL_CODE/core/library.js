// The protocol documents on this phone: the default book that ships with the app, plus what the user added, replaced or deleted.
// State is small and plain: { docs: { ANC: { title, file, at, sections: [{id, group, title, text}] } } }.
// One document = one code (ANC, IMM, EYE). Pure functions; the app decides where the state is saved.
import { parseDocument } from './protocols.js';
import { adapt } from './edition.js';
import { visRules } from './visits.js';

export const EMPTY = { docs: {} };
export const codeOf = s => s.id.split('-')[0];
export const MAX_FILE = 1_000_000, MAX_SECTIONS = 1500;

const byCode = sections => {
  const m = new Map();
  for (const s of sections) m.has(codeOf(s)) ? m.get(codeOf(s)).push(s) : m.set(codeOf(s), [s]);
  return m;
};
// The shipped book as library state, one document per code.
export const libraryFrom = sections => ({ docs: Object.fromEntries([...byCode(sections)].map(([code, list]) => [code, {
  title: String(list[0].doc ?? code).replace(/^\d+_[A-Z]+_/, '').replace(/_/g, ' '), file: `${list[0].doc ?? code}.md`, at: '',
  sections: list.map(({ id, group, title, text }) => ({ id, group, title, text })) }])) });
export const sameBook = (a, b) => JSON.stringify(sectionsOf(a).map(s => [s.id, s.title, s.text])) === JSON.stringify(sectionsOf(b).map(s => [s.id, s.title, s.text]));
export const sectionsOf = state => Object.values(state.docs).flatMap(d => d.sections.map(s => ({ ...s, doc: d.title })));

// Saved data can be old or damaged: keep only what still has the right shape.
export function checkedState(x) {
  const docs = {};
  for (const [code, d] of Object.entries(x?.docs ?? {})) {
    if (/^[A-Z]{2,6}$/.test(code) && typeof d?.title === 'string' && Array.isArray(d.sections) && d.sections.length &&
      d.sections.every(s => typeof s?.text === 'string' && typeof s.title === 'string' && new RegExp(`^${code}-\\d+\\.\\d+$`).test(s.id))) docs[code] = d;
  }
  return { docs };
}

// What adding these files would do. Nothing is applied: the app shows `changes` and the user decides.
export function planAdd(state, files, now = new Date().toISOString()) {
  const docs = { ...state.docs }, changes = [];
  // File pickers return files in any order; names like 01_ANC, 02_IMM keep the book in its own order.
  for (const { name, text } of [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (text.length > MAX_FILE) throw Error('size');
    const inUse = new Set(Object.keys(docs));
    // The same file added twice updates the first copy instead of making a second one.
    const same = Object.keys(docs).find(code => docs[code].file === name);
    if (same) inUse.delete(same);
    const parsed = parseDocument(text, name, inUse);
    for (const [code, list] of byCode(parsed.sections)) {
      const current = docs[code]?.sections ?? null;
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
      docs[code] = { title: kind === 'update' ? docs[code].title : parsed.codes.length === 1 ? parsed.title : list[0].group || code, file: name, at: now,
        sections: sections.map(({ id, group, title, text: body }) => ({ id, group, title, text: body })) };
      changes.push({ code, kind, n: list.length, title: docs[code].title });
    }
  }
  if (!changes.length) throw Error('empty');
  const next = { docs };
  if (sectionsOf(next).length > MAX_SECTIONS) throw Error('size');
  return { next, changes };
}
export function remove(state, code) {
  const { [code]: gone, ...docs } = state.docs;
  return { docs };
}
// Safety effects of going from one book to another, for the review sheet.
export function effects(data, before, after) {
  const key = x => JSON.stringify(x), a = adapt({ ...data, sections: before }), b = adapt({ ...data, sections: after });
  const fresh = k => { const had = new Set(a[k].map(key)); return b[k].filter(x => !had.has(key(x))); };
  const v0 = visRules(before, data.visDefault), v1 = visRules(after, data.visDefault);
  return { limits: fresh('limits'), signs: fresh('signs'), warnings: fresh('warnings'),
    visits: key(v0.vis) !== key(v1.vis), visitProblems: v1.problems.filter(p => !v0.problems.includes(p)) };
}
