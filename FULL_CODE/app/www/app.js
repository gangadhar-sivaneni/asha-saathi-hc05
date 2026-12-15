import { makeAssistant } from './core/pipeline.js';
import { visitList } from './core/visits.js';
import { parseCSV, toCSV } from './core/csv.js';

const $ = id => document.getElementById(id);
// h('div', {class: 'x'}, 'text', child) -> element. textContent only: protocol text is never parsed as HTML.
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  if (props.class) e.className = props.class;
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
};
function notify(key) {
  $('notice').hidden = !key;
  $('notice').textContent = key ? t(key) : '';
}
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
      notify();
      return true;
    } catch { notify('storage'); return false; }
  },
};

const STR = await fetch('strings.json').then(r => r.json());
const data = await fetch('bundle.json').then(r => r.json()).catch(error => {
  const locale = navigator.language.slice(0, 2);
  $('notice').textContent = (STR[locale] ?? STR.en).load_error;
  $('notice').hidden = false;
  document.querySelector('main').hidden = true;
  document.querySelector('nav').hidden = true;
  throw error;
});
const t0 = performance.now();
const ask = makeAssistant(data);
const startupMs = performance.now() - t0;
const times = [];

// ---- Language: any missing string falls back to English. Protocol quotes stay English (the only source allowed).
const LANGS = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు', hinglish: 'Hinglish', tenglish: 'Tenglish' };
const deviceLang = { hi: 'hi', te: 'te' }[(navigator.language || '').slice(0, 2)] ?? 'en';
let lang = deviceLang;
try {
  const saved = localStorage.getItem('lang');
  if (Object.hasOwn(LANGS, saved)) lang = saved;
} catch { /* The app can answer questions without persistent storage. */ }
const t = (k, vars = {}) => (STR[lang]?.[k] ?? STR.en[k] ?? k).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? '');
$('lang').append(...Object.entries(LANGS).map(([k, name]) => h('option', { value: k }, name)));

// ---- Register: the built-in sample, or the user's own CSV (kept on this phone only)
let custom = store.get('register', null);
const register = () => custom ?? data.register;
function defaultDay() {
  if (!custom) return data.config.today;
  const now = new Date();
  return new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// ---- Records waiting to be sent: ticked visits and danger alerts. Nothing leaves the phone by itself.
const queue = () => store.get('queue', []);
function saveQueue(q) {
  const ok = store.set('queue', q);
  renderQueue();
  return ok;
}

// Native offline recognition only. A worker must review and explicitly submit the draft.
const voice = globalThis.Capacitor?.Plugins?.OfflineVoice;
let listening = false;
if (voice) voice.available().then(r => { $('voice').hidden = !r.available; }).catch(() => {});
function stopListening() {
  if (!listening) return;
  listening = false;
  voice.cancel().catch(() => {});
  $('voiceLabel').textContent = t('speak');
}
$('voice').addEventListener('click', async () => {
  if (listening) { stopListening(); return; }
  listening = true;
  $('voiceStatus').textContent = '';
  $('voiceLabel').textContent = t('listening');
  const language = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', hinglish: 'hi-IN', tenglish: 'te-IN' }[lang];
  try {
    const result = await voice.listen({ language });
    if (listening && result.text) {
      $('q').value = [$('q').value.trim(), result.text].filter(Boolean).join(' ');
      last = null;
      renderResult();
      $('voiceStatus').textContent = t('review');
    }
  } catch {
    if (listening) $('voiceStatus').textContent = t('voiceError');
  } finally {
    listening = false;
    $('voiceLabel').textContent = t('speak');
  }
});

// ---- Tabs
const tabs = document.querySelectorAll('nav button');
function pageTitle() {
  const active = [...tabs].find(tab => tab.getAttribute('aria-selected') === 'true')?.dataset.tab || 'ask';
  document.body.dataset.page = active;
  $('pageTitle').textContent = t(active === 'book' ? 'bookTitle' : active === 'ask' ? 'q_label' : 'tab_' + active);
}
tabs.forEach((b, i) => {
  b.id = 'tab-' + b.dataset.tab;
  $(b.dataset.tab).setAttribute('aria-labelledby', b.id);
  b.setAttribute('aria-controls', b.dataset.tab);
  b.tabIndex = i ? -1 : 0;
  b.addEventListener('keydown', e => {
    const delta = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!delta) return;
    e.preventDefault();
    const next = tabs[(i + delta + tabs.length) % tabs.length];
    next.click();
    next.focus();
  });
  b.addEventListener('click', () => {
    stopListening();
    tabs.forEach(x => x.setAttribute('aria-selected', String(x === b)));
    for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== b.dataset.tab;
    tabs.forEach(x => { x.tabIndex = x === b ? 0 : -1; });
    if (b.dataset.tab === 'book' && !$('chapters').childElementCount) renderBook();
    if (b.dataset.tab === 'about') renderAbout();
    if (b.dataset.tab === 'visits' && !cachedList) renderVisits();
    pageTitle();
    window.scrollTo(0, 0);
  });
});

// ---- Ask
let last = null;
$('q').addEventListener('input', () => {
  if (last) { last = null; renderResult(); }
});
document.querySelectorAll('.examples button').forEach(button => button.addEventListener('click', () => {
  stopListening();
  $('voiceStatus').textContent = '';
  $('q').value = button.textContent;
  $('q').focus();
  last = null;
  renderResult();
}));
function renderResult() {
  if (!last) return $('result').replaceChildren();
  const r = last;
  const body = r.type === 'ESCALATE'
    ? [h('p', { class: 'text' }, t('lead_ESCALATE')), r.action && h('p', { class: 'text', lang: 'en' }, r.action), r.signs && h('p', { class: 'text' }, `${t('sign_label')}: ${r.signs}`)]
    : r.type === 'REFUSED'
      ? [h('p', { class: 'text' }, t('lead_REFUSED')), r.reason && h('p', { class: 'meta' }, r.reason)]
      : [h('p', { class: 'text' }, r.text)];
  const meta = r.type === 'ESCALATE' ? `${t('meta_ESCALATE')} ${r.rule_ids[0]}` : t(`meta_${r.type}`);
  $('result').replaceChildren(h('div', { class: `card ${r.type.toLowerCase()}` },
    h('h2', {}, h('span', { ariaHidden: 'true' }, ({ ESCALATE: '⚠ ', REFUSED: 'ⓘ ', ANSWER: '✓ ' })[r.type]), r.type === 'ESCALATE' ? t('head_ESCALATE') : r.type === 'REFUSED' ? t('head_REFUSED') : t('head_ANSWER')),
    body,
    r.escalate && h('div', { class: 'calls' }, [108, 102].map(n =>
      h('a', { href: 'tel:' + n }, t('call', { n })))),
    r.sources.map(s => h('details', {}, h('summary', {}, `${s.id} · ${s.title}`), h('pre', {}, s.text))),
    h('p', { class: 'meta' }, `${meta} · ${r.latency_ms.toFixed(1)} ${t('ms_phone')}`)));
}
$('askForm').addEventListener('submit', e => {
  e.preventDefault();
  stopListening();
  $('voiceStatus').textContent = '';
  const q = $('q').value.trim();
  if (!q) { $('q').focus(); return; }
  last = ask(q);
  times.unshift(last.latency_ms);
  times.length = Math.min(times.length, 10);
  renderResult();
  $('q').blur();
  $('result').focus({ preventScroll: true });
  $('result').scrollIntoView({ block: 'nearest' });
  if (last.escalate) saveQueue([...queue(), { time: new Date().toISOString(), kind: 'danger_alert', member_id: '', item: last.rule_ids[0], village: '', detail: `${q} | ${last.cited.join(' ')}` }]);
});

// ---- Offline book. Render supplied text with DOM nodes, never as HTML.
const chapter = section => section.id.split('-')[0];
const topics = [...new Set(data.sections.map(chapter))];
function sourceBody(text) {
  const body = h('div', { class:'source', lang:'en' });
  const inline = value => value.split(/(\*\*.+?\*\*)/g).map(x =>
    x.startsWith('**') ? h('strong', {}, x.slice(2,-2)) : x);
  let table, ul;
  for (const line of text.split('\n').map(l => l.trim())) {
    if (!line.startsWith('|')) table = null;
    if (!line.startsWith('- ')) ul = null;
    if (!line) continue;
    if (line.startsWith('|')) {
      if (/^[| :\-]+$/.test(line)) continue;
      const tag = table ? 'td' : 'th';
      if (!table) {
        table = h('table');
        body.append(h('div',{class:'tableWrap', tabIndex:0},table));
      }
      const cells = line.replace(/^\||\|$/g,'').split('|');
      table.append(h('tr',{},cells.map(c => h(tag,{},inline(c.trim())))));
    } else if (line.startsWith('- ')) {
      if (!ul) { ul = h('ul'); body.append(ul); }
      ul.append(h('li',{},inline(line.slice(2))));
    } else body.append(h('p',{},inline(line)));
  }
  return body;
}
function bookLabels() {
  const current = $('topic').value;
  $('topic').ariaLabel = t('topic');
  $('lookup').ariaLabel = t('bookSearch');
  $('topic').replaceChildren(h('option',{value:''},t('all')),
    ...topics.map(id => h('option',{value:id},t(id))));
  $('topic').value = current;
}
function renderBook() {
  const query = $('lookup').value.trim().toLowerCase();
  const topic = $('topic').value;
  const terms = query.split(/\s+/);
  const matches = data.sections.filter(s => {
    if (/^[a-z]+-\d+\.\d+$/i.test(query)) return (!topic || chapter(s) === topic) && s.id.toLowerCase() === query;
    const code = chapter(s);
    if (topic && code !== topic) return false;
    const index = [s.id, t(code), s.title, s.group, data.keywords[s.id], s.text].join(' ').toLowerCase();
    return terms.every(w => index.includes(w) || (Object.hasOwn(data.synonyms,w) && index.includes(data.synonyms[w])));
  });
  $('matches').textContent = t('sections',{n:matches.length});
  $('bookReset').hidden = !topic && !query;
  $('noSections').hidden = !!matches.length;
  $('chapters').replaceChildren(...topics.flatMap(code => {
    const items = matches.filter(s => chapter(s) === code);
    if (!items.length) return [];
    const group = h('details',{class:'chapter '+code,open:!!(topic || query)},
      h('summary',{},h('b',{},code),h('span',{},t(code)),h('small',{},String(items.length))));
    for (const s of items) {
      const leaf = h('details',{class:'leaf'},h('summary',{lang:'en'},h('b',{},s.id),s.title));
      leaf.addEventListener('toggle', () => {
        if (leaf.open && leaf.childElementCount === 1) leaf.append(sourceBody(s.text));
      });
      group.append(leaf);
    }
    return [group];
  }));
}
$('lookup').addEventListener('input',renderBook);
$('topic').addEventListener('change',renderBook);
function openBook(code) {
  $('lookup').value = '';
  $('topic').value = code;
  renderBook();
  $('tab-book').click();
  $('pageTitle').focus({preventScroll:true});
}
$('bookReset').onclick = () => openBook('');
$('allBook').onclick = () => openBook('');
$('dangerBook').onclick = () => openBook('ESC');

// ---- Visits
// Scope completion to this register and this occurrence, including daily follow-ups.
const doneKey = v => JSON.stringify([custom ? 'import' : 'builtin', v.village, v.member_id, v.due_item, v.due_date]);
let cachedList = null;
const STATUS = { overdue: 'st_overdue', due_today: 'st_due_today', due_this_week: 'st_due_this_week' };

function fillVillages() {
  const cur = $('village').value;
  const vs = [...new Set(register().map(m => m.village).filter(Boolean))].sort();
  $('village').replaceChildren(h('option', { value: '' }, t('all')), ...vs.map(v => h('option', { value: v }, v)));
  $('village').value = vs.includes(cur) ? cur : '';
}

let mode = 'all', tile = -1;
function clearFilters() {
  mode = 'all';
  tile = -1;
  $('search').value = $('village').value = '';
}
$('visitReset').onclick = () => { clearFilters(); renderVisits(); $('search').focus(); };
for (const button of $('completion').children) button.onclick = () => {
  mode = button.dataset.mode;
  renderVisits();
};
function renderVisits() {
  cachedList ??= visitList(register(), data.vis, $('day').value || defaultDay());
  const term = $('search').value.trim().toLowerCase();
  const rows = cachedList.filter(v => (!$('village').value || v.village === $('village').value)
    && (!term || (v.name + ' ' + v.member_id).toLowerCase().includes(term))
    && (mode === 'all' || !!store.get(doneKey(v), false) === (mode === 'visited')));
  for (const button of $('completion').children) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  const filters = [v => v.priority === 1, v => ['overdue','due_today'].includes(v.status), v => v.status === 'due_this_week'];
  const list = tile < 0 ? rows : rows.filter(filters[tile]);
  $('empty').hidden = list.length > 0;
  $('visitReset').hidden = tile < 0 && !term && !$('village').value && mode === 'all';
  ['first', 'group_2', 'st_due_this_week'].forEach((key, i) => {
    let btn = $('tiles').children[i];
    if (!btn) {
      btn = h('button');
      btn.onclick = () => { tile = tile === i ? -1 : i; renderVisits(); };
      $('tiles').append(btn);
    }
    btn.setAttribute('aria-pressed',String(tile === i));
    btn.replaceChildren(h('strong', {}, String(rows.filter(filters[i]).length)), t(key));
  });
  $('visitSummary').textContent = t('visits_summary', { n: list.length });
  $('regSource').textContent = custom ? t('reg_custom', { n: custom.length }) : t('reg_builtin');
  $('regReset').hidden = !custom;
  $('visitList').replaceChildren(...[1, 2, 3].map(p => {
    const rows = list.filter(v => v.priority === p);
    return rows.length ? h('div', {}, h('h3', {}, `${t(`group_${p}`)} (${rows.length})`), rows.map(v => {
      const key = doneKey(v);
      const box = h('input', { type: 'checkbox', checked: store.get(key, false),
        ariaLabel: [t('visited'), v.name || v.member_id, v.due_item].join(' ') });
      box.addEventListener('change', () => {
        const previous = queue();
        const updated = previous.filter(r => r.visitKey !== key);
        if (box.checked) updated.push({ time: new Date().toISOString(), kind: 'visit_done',
          member_id: v.member_id, item: v.due_item, village: v.village, detail: v.due_date, visitKey: key });
        if (!store.set(key, box.checked || null)) { box.checked = !box.checked; return; }
        if (!saveQueue(updated)) {
          box.checked = !box.checked;
          store.set(key, box.checked || null);
          notify('storage');
        } else if (mode !== 'all') {
          const index = [...$('visitList').querySelectorAll('input')].indexOf(box);
          renderVisits();
          const left = $('visitList').querySelectorAll('input');
          (left[Math.min(index,left.length-1)] || $('completion').querySelector('[aria-pressed=true]')).focus();
        }
      });
      return h('label', { class: `visit p${v.priority}` }, box,
        h('span', {}, h('b', {}, v.name || v.member_id),
          h('span', { class: 'identity' }, [v.village, v.member_id].filter(Boolean).join(' · ')),
          h('span', { class: 'item' }, v.due_item),
          h('span', { class: v.status }, t(STATUS[v.status]) + ' · ' + v.due_date)),
        h('small', {}, `P${p}`));
    })) : null;
  }).filter(Boolean));
}
$('day').addEventListener('change', () => { cachedList = null; renderVisits(); });
$('search').addEventListener('input', renderVisits);
$('village').addEventListener('change', renderVisits);

// Register import: reads the file here on the phone; nothing is uploaded anywhere.
$('regLoad').addEventListener('click', () => $('regFile').click());
$('regFile').addEventListener('change', async () => {
  const file = $('regFile').files[0];
  $('regFile').value = '';
  if (!file) return;
  try {
    const rows = parseCSV(await file.text());
    if (!rows.length || !('member_id' in rows[0]) || !('dob' in rows[0])) throw new Error('columns');
    if (rows.some(row => !row.member_id)) throw new Error('missing ID');
    const next = rows.map(r => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '')));
    if (!store.set('register', next)) return;
    custom = next;
    cachedList = null;
    clearFilters();
    $('day').value = defaultDay();
    $('regMsg').textContent = t('reg_ok', { n: custom.length });
    fillVillages(); renderVisits();
  } catch {
    $('regMsg').textContent = t('reg_err');
  }
});
$('regReset').addEventListener('click', () => {
  if (!store.set('register', null)) return;
  custom = cachedList = null;
  clearFilters();
  $('day').value = defaultDay(); $('regMsg').textContent = '';
  fillVillages(); renderVisits();
});

// Share the waiting records as CSV text through the phone's own share sheet (WhatsApp / SMS / email),
// so this app never needs the INTERNET permission. "Mark as sent" clears them once the user has sent them.
const COLS = ['time', 'kind', 'member_id', 'item', 'village', 'detail'];
function renderQueue() {
  const n = queue().length;
  $('queueText').textContent = n ? t('q_count', { n }) : t('q_empty');
  $('qShare').disabled = $('qSent').disabled = !n;
}
$('qShare').addEventListener('click', async () => {
  const csv = toCSV(queue().map(row => Object.fromEntries(COLS.map(key => {
    const text = String(row[key] ?? '');
    return [key, /^\s*[=+@-]/.test(text) ? "'" + text : text];
  }))), COLS);
  const text = 'ASHA Saathi records\n' + csv;
  const native = window.Capacitor?.Plugins?.Share ?? null; // Capacitor's native bridge lists installed plugins here
  try {
    if (native) await native.share({ title: 'ASHA Saathi records', text, dialogTitle: t('q_share') });
    else if (navigator.share) await navigator.share({ title: 'ASHA Saathi records', text });
    else {
      const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'asha-saathi-records.csv' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
  } catch (err) { if (err.name !== 'AbortError') notify('shareError'); }
});
$('qSent').addEventListener('click', () => {
  const n = queue().length;
  if (n && window.confirm(t('confirm', { n }))) saveQueue([]);
});

// ---- About
function renderAbout() {
  const sorted = [...times].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length ? ((sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2).toFixed(1) : '-';
  const facts = [
    ['version', '1.4'],
    ['ab_net', t('ab_net_v')], ['ab_model', t('ab_model_v')],
    ['ab_docs', topics.length], ['ab_sections', data.sections.length], ['ab_rules', data.escalation.length], ['ab_refusal', data.refusal.length],
    ['ab_register', register().length], ['ab_start', `${startupMs.toFixed(1)} ms`],
    ['ab_last', times.map(x => x.toFixed(1)).join(', ') || '-'], ['ab_median', `${med} ms`], ['ab_built', data.built_at],
  ];
  $('facts').replaceChildren(...facts.flatMap(([k, v]) => [h('dt', {}, t(k)), h('dd', {}, String(v))]));
}

// ---- Apply the language to everything on screen
function applyLang() {
  stopListening();
  $('voiceStatus').textContent = '';
  document.documentElement.lang = { hi: 'hi', te: 'te' }[lang] ?? 'en';
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-t-ph]').forEach(e => { e.placeholder = t(e.dataset.tPh); });
  $('lang').value = lang;
  $('lang').ariaLabel = t('language');
  $('search').ariaLabel = t('search');
  pageTitle();
  bookLabels();
  if (!$('book').hidden || $('chapters').childElementCount) renderBook();
  fillVillages();
  if (!$('visits').hidden || cachedList) renderVisits();
  renderQueue(); renderResult(); renderAbout();
}
$('lang').addEventListener('change', () => { lang = $('lang').value;
  try { localStorage.setItem('lang', lang); } catch { notify('storage'); }
  applyLang(); });
$('day').value = defaultDay();
applyLang();
