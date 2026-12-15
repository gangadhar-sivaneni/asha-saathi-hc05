import { parseCSV } from './csv.js';
import { parseProtocol } from './protocols.js';

export function questionRows(text) {
  const rows = parseCSV(text, true);
  const ids = new Set();
  if (!rows.length || rows.length > 500) throw Error('count');
  for (const {question_id:id, question_text:q} of rows) {
    if (!id || id.length > 128 || ids.has(id) || !q || q.length > 2000 || /[\0\uFFFD]/u.test(id+q)) throw Error('row');
    ids.add(id);
  }
  return rows;
}

// Replace a whole compatible edition atomically. Section IDs drive ranking,
// and safety, scope and visit rules are compiled against specific text.
export function checkedEdition(texts, original) {
  const pending = new Map(original.map(s => [s.id,s]));
  const found = new Map();
  for (const text of texts) {
    const sections = parseProtocol(text.replace(/^\uFEFF/, ''), '');
    if (!sections.length || /[\0\uFFFD]/u.test(text) ||
        sections.length !== (text.match(/^###\s+/gm) || []).length) throw Error('format');
    for (const s of sections) {
      const base = pending.get(s.id);
      if (!base || !s.text || s.title !== base.title || s.group !== base.group) throw Error('section');
      if (/^(ESC|SCP|VIS)-/.test(s.id) && s.text !== base.text) throw Error('rules');
      found.set(s.id, {...base, text:s.text});
      pending.delete(s.id);
    }
  }
  if (pending.size) throw Error('incomplete');
  return original.map(s => found.get(s.id));
}
