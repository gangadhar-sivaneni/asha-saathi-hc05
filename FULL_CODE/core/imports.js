import { parseCSV } from './csv.js';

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
