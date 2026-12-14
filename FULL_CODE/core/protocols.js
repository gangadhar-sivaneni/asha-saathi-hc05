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
