// Minimal RFC 4180 CSV: quoted fields, "" escapes, CRLF, BOM. Returns objects keyed by header.
export function parseCSV(text, strict = false, delim = ',') {
  const rows = [];
  let row = [], f = '', q = false, closed = false;
  text = String(text).replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (strict && closed && ![delim,'\r','\n'].includes(c)) throw Error('after quote');
    if (q) {
      if (c !== '"') f += c;
      else if (text[i + 1] === '"') { f += '"'; i++; }
      else { q = false; closed = true; }
    } else if (c === '"') { if (strict && f) throw Error('quote'); q = true; }
    else if (c === delim) { row.push(f); f = ''; closed = false; }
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

// One register row -> the first field that is wrong, or '' when the row is usable.
function rowProblem(row, parseDate, vaccines, canonical) {
  const dates = ['dob','lmp_date','edd','last_muac_date','last_bp_check_date','last_sugar_check_date'];
  if (!row.member_id) return 'member_id';
  if (!row.dob) return 'dob';
  for (const name of dates) if (row[name] && parseDate(row[name]) == null) return name;
  if (row.anc_visit_dates?.split(';').some(v => v && parseDate(v) == null)) return 'anc_visit_dates';
  for (const field of ['child_vaccines','td_doses']) {
    for (const pair of (row[field] || '').split(';').filter(Boolean)) {
      const [code, date, extra] = pair.split(':');
      const valid = field === 'child_vaccines' ? vaccines.has(canonical(code)) : ['TD1','TD2','TDBST'].includes(canonical(code));
      if (!valid || extra !== undefined || parseDate(date) == null) return field;
    }
  }
  for (const field of ['last_anc_bp','last_bp_reading']) if (row[field] && !/^\d+\s*\/\s*\d+$/.test(row[field])) return field;
  for (const field of ['last_hb_gdl','last_muac_cm']) if (row[field] && !/^\d+(\.\d+)?$/.test(row[field])) return field;
  for (const field of ['pregnant','td_booster_eligible','bilateral_pitting_oedema']) if (row[field] && !/^[yn]$/i.test(row[field])) return field;
  if (row.ncd_condition && !/^(htn|dm|htn\+dm|dm\+htn)$/i.test(row.ncd_condition)) return 'ncd_condition';
  if (row.place_of_delivery && !/^(home|institution)$/i.test(row.place_of_delivery)) return 'place_of_delivery';
  return '';
}
const canonicalCode = s => s.toUpperCase().replace(/[\s_-]/g,'');
const clean = row => Object.fromEntries(Object.entries(row).filter(([,v]) => v !== ''));

// Imported registers get stricter checks than the supplied competition inputs.
export function parseRegister(text, parseDate, vis) {
  const rows = parseCSV(text, true);
  if (!rows.length || !Object.hasOwn(rows[0], 'member_id') || !Object.hasOwn(rows[0], 'dob')) throw Error('columns');
  const seen = new Set(), vaccines = new Set(vis.vaccines.map(v => canonicalCode(v.item)));
  return rows.map((row, i) => {
    const field = seen.has(row.member_id) ? 'member_id' : rowProblem(row, parseDate, vaccines, canonicalCode);
    if (field) throw Object.assign(Error(field), {field, row:i + 2});
    seen.add(row.member_id);
    return clean(row);
  });
}

// The app's forgiving import: header spellings ("Member ID", "Date of birth"), ; or tab separators, dates like
// 18/12/2026 or 18-Dec-2026, Yes/No words. Bad rows are skipped and listed instead of rejecting the whole file.
const ALIAS = { id:'member_id', member:'member_id', memberid:'member_id', household:'household_id', hh_id:'household_id', householdid:'household_id',
  village_name:'village', asha:'asha_id', ashaid:'asha_id', full_name:'name', gender:'sex', date_of_birth:'dob', birth_date:'dob', birthdate:'dob',
  lmp:'lmp_date', last_menstrual_period:'lmp_date', due_date:'edd', expected_delivery_date:'edd' };
const MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const DATE_FIELDS = ['dob','lmp_date','edd','last_muac_date','last_bp_check_date','last_sugar_check_date'];
function isoDate(v, parseDate) {
  const t = parseDate(v);
  if (t != null) return new Date(t).toISOString().slice(0, 10);
  const m = /^(\d{1,2})[\s/.-]*([a-z]{3})[a-z]*[\s/.,-]*(\d{4})$/i.exec(v.trim());
  const mi = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  const iso = mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return iso && parseDate(iso) != null ? iso : v;
}
export function readRegister(text, parseDate, vis) {
  text = String(text).replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/, 1)[0], count = c => first.split(c).length - 1;
  const delim = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const key = k => { const n = k.trim().toLowerCase().replace(/[^a-z0-9+]+/g, '_').replace(/^_+|_+$/g, ''); return ALIAS[n] ?? n; };
  const raw = parseCSV(text, false, delim);
  const rows = raw.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [key(k), v])));
  if (!rows.length || !Object.hasOwn(rows[0], 'member_id') || !Object.hasOwn(rows[0], 'dob')) throw Error('columns');
  const yn = v => /^(y|yes|true|1|haan|ha|avunu)$/i.test(v) ? 'Y' : /^(n|no|false|0|nahi|nahin|ledu|kaadu)$/i.test(v) ? 'N' : v;
  const seen = new Set(), vaccines = new Set(vis.vaccines.map(v => canonicalCode(v.item))), good = [], skipped = [];
  rows.forEach((row, i) => {
    for (const f of DATE_FIELDS) if (row[f]) row[f] = isoDate(row[f], parseDate);
    for (const f of ['pregnant','td_booster_eligible','bilateral_pitting_oedema']) if (row[f]) row[f] = yn(row[f]);
    if (row.ncd_condition) row.ncd_condition = row.ncd_condition.replace(/\s+/g, '').toUpperCase();
    if (row.place_of_delivery && /^inst/i.test(row.place_of_delivery)) row.place_of_delivery = 'institution';
    const field = seen.has(row.member_id) ? 'member_id' : rowProblem(row, parseDate, vaccines, canonicalCode);
    if (field) { skipped.push({ row: i + 2, field }); return; }
    seen.add(row.member_id);
    good.push(clean(row));
  });
  if (!good.length) throw Object.assign(Error('rows'), { row: skipped[0]?.row, field: skipped[0]?.field });
  return { rows: good, skipped };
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
