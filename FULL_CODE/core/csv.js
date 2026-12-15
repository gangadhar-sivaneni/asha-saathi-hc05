// Minimal RFC 4180 CSV: quoted fields, "" escapes, CRLF, BOM. Returns objects keyed by header.
export function parseCSV(text, strict = false) {
  const rows = [];
  let row = [], f = '', q = false, closed = false;
  text = String(text).replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (strict && closed && ![',','\r','\n'].includes(c)) throw Error('after quote');
    if (q) {
      if (c !== '"') f += c;
      else if (text[i + 1] === '"') { f += '"'; i++; }
      else { q = false; closed = true; }
    } else if (c === '"') { if (strict && f) throw Error('quote'); q = true; }
    else if (c === ',') { row.push(f); f = ''; closed = false; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = ''; closed = false;
    } else f += c;
  }
  if (strict && q) throw Error('quote');
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const [head = [], ...body] = rows.filter(r => r.length > 1 || r[0] !== '');
  if (strict) {
    const keys = head.map(k => k.trim());
    if (keys.includes('') || new Set(keys).size !== keys.length || body.some(r => r.length !== keys.length)) throw Error('columns');
  }
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

const cell = v => (v = String(v ?? ''), /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export const toCSV = (rows, cols) => [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\n') + '\n';

// Imported registers get stricter checks than the supplied competition inputs.
export function parseRegister(text, parseDate, vis) {
  const rows = parseCSV(text, true);
  if (!rows.length || !Object.hasOwn(rows[0], 'member_id') || !Object.hasOwn(rows[0], 'dob')) throw Error('columns');
  const seen = new Set();
  const dates = ['dob','lmp_date','edd','last_muac_date','last_bp_check_date','last_sugar_check_date'];
  const canonical = s => s.toUpperCase().replace(/[\s_-]/g,'');
  const vaccines = new Set(vis.vaccines.map(v => canonical(v.item)));
  return rows.map((row, i) => {
    const bad = field => { throw Object.assign(Error(field), {field, row:i + 2}); };
    if (!row.member_id || seen.has(row.member_id)) bad('member_id');
    seen.add(row.member_id);
    if (!row.dob) bad('dob');
    for (const name of dates) if (row[name] && parseDate(row[name]) == null) bad(name);
    if (row.anc_visit_dates?.split(';').some(v => v && parseDate(v) == null)) bad('anc_visit_dates');
    for (const field of ['child_vaccines','td_doses']) {
      for (const pair of (row[field] || '').split(';').filter(Boolean)) {
        const [code, date, extra] = pair.split(':');
        const valid = field === 'child_vaccines' ? vaccines.has(canonical(code)) : ['TD1','TD2','TDBST'].includes(canonical(code));
        if (!valid || extra !== undefined || parseDate(date) == null) bad(field);
      }
    }
    for (const field of ['last_anc_bp','last_bp_reading']) {
      if (row[field] && !/^\d+\s*\/\s*\d+$/.test(row[field])) bad(field);
    }
    for (const field of ['last_hb_gdl','last_muac_cm']) {
      if (row[field] && !/^\d+(\.\d+)?$/.test(row[field])) bad(field);
    }
    for (const field of ['pregnant','td_booster_eligible','bilateral_pitting_oedema']) {
      if (row[field] && !/^[yn]$/i.test(row[field])) bad(field);
    }
    if (row.ncd_condition && !/^(htn|dm|htn\+dm|dm\+htn)$/i.test(row.ncd_condition)) bad('ncd_condition');
    if (row.place_of_delivery && !/^(home|institution)$/i.test(row.place_of_delivery)) bad('place_of_delivery');
    return Object.fromEntries(Object.entries(row).filter(([,v]) => v !== ''));
  });
}

export function exportCSV(rows, columns) {
  return toCSV(rows.map(row => Object.fromEntries(columns.map(key => {
    const text = String(row[key] ?? '');
    return [key, /^\s*[=+@-]/.test(text) ? "'" + text : text];
  }))), columns);
}

// Only acknowledge the shared snapshot. Even identical new entries must survive.
export function remainingRecords(current, batch) {
  const counts = new Map();
  for (const row of batch) {
    const key = JSON.stringify(row);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return current.filter(row => {
    const key = JSON.stringify(row), n = counts.get(key);
    if (!n) return true;
    counts.set(key, n - 1);
    return false;
  });
}
