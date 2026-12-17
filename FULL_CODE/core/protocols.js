// Protocol markdown -> leaf sections. "## ANC-1 ..." is a group, "### ANC-1.2 ..." is a leaf (the citable unit).
// A leaf runs until the next heading of any level, so "## Sources" and the disclaimer are never part of a leaf.
const LEAF = /^###\s+([A-Z]{2,6}-\d+\.\d+)\b[\s:.)\-–—]*(.*)$/;
const GROUP = /^##\s+([A-Z]{2,6}-\d+)\b[\s:.)\-–—]*(.*)$/;

export function parseProtocol(md, doc) {
  const out = [];
  let group = '', cur = null, m;
  for (const line of String(md).split(/\r?\n/)) {
    if ((m = line.match(LEAF))) { cur = { id: m[1], doc, group, title: m[2].trim(), text: '' }; out.push(cur); }
    else if (/^#{1,6}\s/.test(line)) { cur = null; if ((m = line.match(GROUP))) group = m[2].trim(); }
    else if (cur) cur.text += line + '\n';
  }
  for (const s of out) s.text = s.text.trim(); // verbatim otherwise: never rewrite protocol text
  return out;
}

// Any text or Markdown document -> { title, code, sections }. Documents in the book's own format keep their section ids.
// Others get ids made from the title: "Eye care" -> EYE-1.1, EYE-1.2 ... `taken` = codes already used by other documents.
export function parseDocument(text, filename = '', taken = new Set()) {
  text = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (/[\0�]/.test(text) || !/[\p{L}]{3}/u.test(text)) throw Error('format');
  const name = filename.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').replace(/^\d+\s*/, '').trim();
  // Without a "# title", a short first line standing alone is the title.
  const firstLine = text.match(/^\s*([^\n#|>*-][^\n]{2,90}[^\n.!?।:])\n\s*\n/)?.[1] ?? '';
  const title = (text.match(/^#\s+(.+)$/m)?.[1] ?? firstLine).replace(/^[A-Z]{2,6}\s*[—–-]\s*/, '').replace(/[*_`]/g, '').trim();
  const own = parseProtocol(text, '');
  if (own.length) {
    const ids = new Set(own.map(s => s.id));
    if (ids.size !== own.length) throw Error('duplicate');
    if (own.some(s => !s.text)) throw Error('empty');
    return { title: title || name || own[0].id.split('-')[0], codes: [...new Set(own.map(s => s.id.split('-')[0]))], sections: own };
  }
  // Headings: "# x", "**x**" alone on a line, "1. x" / "1.2 x" without a full stop at the end, or a short line in capitals.
  const heading = l => l.match(/^#{1,6}\s+(.+?)\s*#*$/)?.[1] ?? l.match(/^\*\*([^*]{3,90})\*\*:?$/)?.[1]
    ?? l.match(/^(?:section|chapter)?\s*\d+(?:\.\d+)*[.)]?\s+([\p{Lu}\p{Lo}][^.!?।]{2,80})$/iu)?.[1] ?? (/^[\p{Lu}\d][\p{Lu}\d &/()-]{3,70}$/u.test(l) ? l : null);
  const parts = [];
  let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim(), h = line && heading(line);
    if (!parts.length && line.replace(/[*_`]/g, '') === title) continue;
    if (h && h.replace(/[*_`]/g, '').trim() === title && !parts.length) continue;
    if (h) parts.push(cur = { title: h.replace(/[*_`:]/g, '').trim(), text: '' });
    else if (line.startsWith('>') || /^(sources?|references?)\b/i.test(cur?.title ?? '')) continue;
    else if (line) { if (!cur) parts.push(cur = { title: '', text: '' }); cur.text += raw.trimEnd() + '\n'; }
    else if (cur) cur.text += '\n';
  }
  const docTitle = title || name || 'Protocol';
  // A part without a heading, or a very long one, is split at blank lines so each citation stays readable.
  const leaves = parts.filter(p => p.text.trim()).flatMap(p => {
    const t = p.text.trim();
    if (t.length <= 1500 && p.title) return [{ ...p, text: t }];
    const out = [];
    for (const para of t.split(/\n\s*\n/)) {
      const last = out.at(-1);
      if (last && last.text.length + para.length < 900) last.text += '\n\n' + para;
      else out.push({ title: p.title || para.replace(/^[-*#\d.)\s]+/, '').split(/(?<=[.!?।:])\s|\n/)[0].replace(/[*_`:]/g, '').slice(0, 70), text: para });
    }
    return out;
  });
  if (!leaves.length) throw Error('empty');
  const letters = docTitle.normalize('NFKD').toUpperCase().replace(/[^A-Z ]/g, '').trim();
  const base = (letters.split(/\s+/).filter(w => !/^(THE|AND|OF|FOR|A|IN|ON|PROTOCOL|GUIDELINES?)$/.test(w))[0] ?? '').slice(0, 4);
  let code = base.length >= 2 ? base : 'DOC';
  for (let i = 0; taken.has(code); i++) code = (base || 'DOC').slice(0, 4) + String.fromCharCode(65 + (i % 26)) + (i > 25 ? String.fromCharCode(65 + Math.floor(i / 26)) : '');
  return { title: docTitle, codes: [code], sections: leaves.map((p, i) => ({ id: `${code}-${Math.floor(i / 9) + 1}.${(i % 9) + 1}`, doc: '', group: docTitle, title: p.title, text: p.text.trim() })) };
}
