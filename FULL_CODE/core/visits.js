// Daily visit list, following the VIS protocol document section by section. All numbers (windows, ages, gaps,
// grace, thresholds) are read from the tables in the loaded VIS text (visRules below). rules/vis_rules.json holds the
// original values, used only when the VIS document or one of its tables is missing.
const DAY = 86400000;

export function parseDate(s = '') {
  let r, y, m, d;
  s = String(s).trim();
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) [, y, m, d] = r;
  else if ((r = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s))) [, d, m, y] = r;
  else return null;
  const t = Date.UTC(+y, m - 1, +d), dt = new Date(t);
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === +d ? t : null;
}
const iso = t => new Date(t).toISOString().slice(0, 10);
const key = c => String(c ?? '').toUpperCase().replace(/[\s_-]/g, ''); // VIS-1.4: penta1 = PENTA 1 = Penta-1
const days = (a, b) => Math.round((b - a) / DAY);
const num = v => (v === '' || v == null ? NaN : parseFloat(v));
const bp = (s, notRecorded) => { // "150/96" -> [150, 96]; blank or 0/0 -> null (VIS-1.4)
  if (!s || notRecorded.includes(s.trim())) return null;
  const [a, b] = s.split('/').map(Number);
  return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
};

// CODE:YYYY-MM-DD;... -> { canonicalItem: earliest date }. Duplicates count once, earliest date (VIS-1.4).
function doses(cell, items) {
  const canon = new Map(items.map(i => [key(i), i]));
  const out = {};
  for (const part of String(cell ?? '').split(';')) {
    const [code, date] = part.split(':');
    const item = canon.get(key(code)), t = parseDate(date);
    if (item && t !== null && (out[item] === undefined || t < out[item])) out[item] = t;
  }
  return out;
}

export function visitList(register, vis, todayISO) {
  const T = parseDate(todayISO), H = vis.horizon_days, G = vis.grace_days, hr = vis.high_risk;
  const out = [];
  for (const m of register) {
    const items = []; // [item, due date (ms), status]
    // Grace-period items (vaccines, Td, MUAC, NCD): due_today from the due date, overdue after grace_days (VIS-1.3).
    const graced = (item, due, overdueEarly = false) => {
      if (due > T) { if (days(T, due) <= H) items.push([item, due, 'due_this_week']); return; }
      items.push([item, due, overdueEarly || days(due, T) > G ? 'overdue' : 'due_today']);
    };
    const dob = parseDate(m.dob), age = dob === null ? null : days(dob, T);
    const pregnant = m.pregnant?.trim().toUpperCase() === 'Y';
    const hb = num(m.last_hb_gdl), ancBp = bp(m.last_anc_bp, vis.bp_not_recorded), ncdBp = bp(m.last_bp_reading, vis.bp_not_recorded);
    const highBp = r => r && (r[0] >= hr.systolic_at_or_above || r[1] >= hr.diastolic_at_or_above);
    const hrp = pregnant && (hb < hr.pregnancy_hb_below_gdl || highBp(ancBp));

    if (pregnant) {
      // VIS-2.1 ANC: next = done + 1; due over the whole window, overdue after it closes (also after EDD).
      const lmp = parseDate(m.lmp_date);
      const ancDates = [...new Set(String(m.anc_visit_dates ?? '').split(';').map(parseDate).filter(t => t !== null))].sort((a, b) => a - b);
      const next = vis.anc[ancDates.length];
      if (lmp !== null && next) {
        const open = lmp + next.open * DAY, close = lmp + next.close * DAY;
        if (T > close) items.push([next.item, open, 'overdue']);
        else if (T >= open) items.push([next.item, open, 'due_today']);
        else if (days(T, open) <= H) items.push([next.item, open, 'due_this_week']);
      }
      // VIS-2.2 Td: Td-1 or Td-BST due on the first ANC date; Td-2 td2_gap_days after Td-1 was given.
      const td = doses(m.td_doses, ['Td-1', 'Td-2', 'Td-BST']);
      if (ancDates.length) {
        if (m.td_booster_eligible?.trim().toUpperCase() === 'Y') { if (td['Td-BST'] === undefined) graced('Td-BST', ancDates[0]); }
        else if (td['Td-1'] === undefined) graced('Td-1', ancDates[0]);
        else if (td['Td-2'] === undefined) graced('Td-2', td['Td-1'] + vis.td2_gap_days * DAY);
      }
      // VIS-2.3 high-risk pregnancy: every day, due_today.
      if (hrp) items.push(['HRP-followup', T, 'due_today']);
    }

    if (age !== null && age >= 0 && age <= vis.vaccine_list_age_to_days) {
      // VIS-3.1 vaccines.
      const given = doses(m.child_vaccines, vis.vaccines.map(v => v.item));
      for (const v of vis.vaccines) {
        if (given[v.item] !== undefined || age > v.not_after) continue;
        if (v.prev && given[v.prev] === undefined) continue;
        const due = Math.max(dob + v.due * DAY, v.prev ? given[v.prev] + (v.gap ?? 0) * DAY : -Infinity);
        if (due > dob + v.not_after * DAY) continue;
        graced(v.item, due, age >= v.not_after);
      }
      // VIS-4.1 HBNC: the latest visit dated on or before today if not done, else the next one within the horizon.
      if (age <= vis.hbnc_age_to_days) {
        const sched = vis.hbnc_days[m.place_of_delivery?.trim().toLowerCase() === 'home' ? 'home' : 'institution'];
        const done = new Set(String(m.hbnc_visits_done ?? '').split(';').map(s => parseInt(s, 10)));
        const at = d => dob + (d - 1) * DAY;
        const last = sched.filter(d => at(d) <= T).pop(), next = sched.find(d => at(d) > T);
        if (last !== undefined && !done.has(last)) items.push([`HBNC-D${last}`, at(last), at(last) < T ? 'overdue' : 'due_today']);
        else if (next !== undefined && !done.has(next) && days(T, at(next)) <= H) items.push([`HBNC-D${next}`, at(next), 'due_this_week']);
      }
      // VIS-5.2 MUAC: 30 days after the last check, or at 184 days if never measured.
      if (age >= vis.muac_consider_from_days && age <= vis.muac_age_to_days) {
        const last = parseDate(m.last_muac_date);
        graced('MUAC-check', last !== null ? last + vis.followup_interval_days * DAY : dob + vis.muac_age_from_days * DAY);
      }
    }

    // VIS-5.3 NCD follow-up: 30 days after the last check; no check date recorded -> overdue.
    const ncd = key(m.ncd_condition);
    for (const [cond, item, col] of [['HTN', 'BP-followup', 'last_bp_check_date'], ['DM', 'Sugar-followup', 'last_sugar_check_date']]) {
      if (!ncd.split('+').includes(cond)) continue;
      const last = parseDate(m[col]);
      if (last === null) items.push([item, T, 'overdue']);
      else graced(item, last + vis.followup_interval_days * DAY);
    }

    // VIS-5.1 high-risk member -> priority 1 for every overdue/due_today item (VIS-6.1).
    const muac = num(m.last_muac_cm);
    const risky = hrp
      || (age !== null && age >= 0 && age <= hr.newborn_age_max_days)
      || (age !== null && age >= vis.muac_age_from_days && age <= vis.muac_age_to_days && (muac < hr.muac_below_cm || m.bilateral_pitting_oedema?.trim().toUpperCase() === 'Y'))
      || (ncd !== '' && highBp(ncdBp));
    for (const [item, due, status] of items) {
      out.push({
        member_id: m.member_id, household_id: m.household_id, village: m.village ?? '', name: m.name ?? '',
        due_item: item, due_date: iso(due), status, priority: status === 'due_this_week' ? 3 : risky ? 1 : 2,
      });
    }
  }
  return out.sort((a, b) => a.priority - b.priority || a.due_date.localeCompare(b.due_date) || a.village.localeCompare(b.village));
}

// The VIS document's own tables -> the rules visitList needs. Returns { vis, changed: [names], problems: [names] }.
// Every table is checked as a whole: one unreadable value keeps that table's previous rules.
export function visRules(sections, fallback) {
  const text = sections.filter(s => s.id.startsWith('VIS-')).map(s => s.text).join('\n\n');
  const vis = structuredClone(fallback), problems = [];
  if (!text) return { vis, changed: [], problems };
  const tables = [];
  let t = null;
  for (const line of text.split('\n').map(l => l.trim())) {
    if (!line.startsWith('|')) { t = null; continue; }
    if (/^[|\s:-]+$/.test(line)) continue;
    if (!t) tables.push(t = []);
    t.push(line.replace(/^\||\|$/g, '').split('|').map(c => c.replace(/[*`]/g, '').trim()));
  }
  const find = (...heads) => tables.find(x => heads.every(h => x[0].some(c => c.toLowerCase().includes(h))));
  const whole = v => (/^\d+(?:\.\d+)?$/.test(v) ? +v : NaN), blank = v => /^[-–—]?$/.test(v);
  const read = (name, table, build) => {
    if (!table) { problems.push(name); return; }
    try { build(table.slice(1)); } catch { problems.push(name); }
  };
  const need = v => { if (Number.isNaN(v)) throw Error('number'); return v; };
  const pairs = (rows, target, names) => {
    const got = Object.fromEntries(rows.map(r => [r[0], r[1]]));
    const next = names.map(([key, name]) => [key, need(whole(got[name] ?? ''))]);
    for (const [key, v] of next) target[key] = v;
  };
  read('Counting', find('parameter', 'value'), rows => {
    pairs(rows, vis, [['horizon_days', 'upcoming_horizon_days'], ...['grace_days', 'followup_interval_days', 'td2_gap_days', 'vaccine_list_age_to_days', 'hbnc_age_to_days', 'muac_age_from_days', 'muac_age_to_days'].map(k => [k, k])]);
    vis.muac_consider_from_days = vis.muac_age_from_days - vis.horizon_days;
  });
  read('High-risk limits', find('threshold', 'value'), rows => pairs(rows, vis.high_risk, Object.keys(fallback.high_risk).map(k => [k, k])));
  read('ANC', find('item', 'opens', 'closes'), rows => {
    const anc = rows.map(r => ({ item: r[0], open: need(whole(r[1])), close: need(whole(r[2])) }));
    if (!anc.length || anc.some(a => a.open > a.close)) throw Error('order');
    vis.anc = anc;
  });
  read('Vaccines', find('item', 'due from', 'not after'), rows => {
    const seen = new Set();
    const vaccines = rows.map(r => {
      const v = { item: r[0], due: need(whole(r[1])), not_after: blank(r[2]) ? vis.vaccine_list_age_to_days : need(whole(r[2])) };
      if (!blank(r[3] ?? '')) { if (!seen.has(r[3])) throw Error('previous dose'); v.prev = r[3]; }
      if (!blank(r[4] ?? '')) v.gap = need(whole(r[4]));
      if (!v.item || seen.has(v.item)) throw Error('item');
      seen.add(v.item);
      return v;
    });
    if (!vaccines.length) throw Error('empty');
    vis.vaccines = vaccines;
  });
  read('HBNC days', find('place of delivery', 'visit days'), rows => {
    const days = Object.fromEntries(rows.map(r => [r[0].toLowerCase(), r[1].split(/[,\s]+/).filter(Boolean).map(d => need(whole(d))).sort((a, b) => a - b)]));
    if (!days.institution?.length || !days.home?.length) throw Error('rows');
    vis.hbnc_days = { institution: days.institution, home: days.home };
  });
  const same = k => JSON.stringify(vis[k]) === JSON.stringify(fallback[k]);
  return { vis, changed: Object.keys(fallback).filter(k => !k.startsWith('_') && k !== 'muac_consider_from_days' && !same(k)), problems };
}
