import { mountConnect } from './connect.js';
import { connectRPC } from './connect-api.js';
import { questionRows } from './core/imports.js';
import { EMPTY, checkedState, effects, libraryFrom, planAdd, remove, sameBook, sectionsOf } from './core/library.js';
import { makeAssistant } from './core/pipeline.js';
import { plain } from './core/answer.js';
import { visitList, visRules, parseDate } from './core/visits.js';
import { readRegister, exportCSV, toCSV, remainingRecords } from './core/csv.js';
import { readings } from './core/readings.js';
import { syncEnabled, signIn, signUp, upload, refresh, downloadAll, latestRegister, SyncError, beginAuth, completeAuth, logout, updatePassword, digest, progressKey, mergeProgress, downloadProgress } from './core/sync.js';

const $ = id => document.getElementById(id);
// h('div', {class: 'x'}, 'text', child) -> element. textContent only: protocol text is never parsed as HTML.
const h = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  if (props.class) e.className = props.class;
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
};
const icon = name => {
  const svg = $('icon').content.firstElementChild.cloneNode(true);
  svg.firstElementChild.setAttribute('href', '#i-' + name);
  return svg;
};
function notify(key) {
  $('notice').hidden = !key;
  $('notice').textContent = key ? t(key) : '';
}
const local = {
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
// Optional cloud sync: only active when the build ships a valid sync-config.json (see docs/supabase_setup.sql).
const syncCfg = await fetch('sync-config.json').then(r => r.ok ? r.json() : null).catch(() => null);
const t0 = performance.now();
// The app ships with the default protocol book. The user may add, replace or delete protocols; the result belongs to this
// phone, not to an account. Nothing saved yet (first launch, or unreadable data) means the default book.
const visDefault = data.vis;
const defaults = libraryFrom(data.sections), saved = local.get('hc18:library', null);
let library = saved?.docs && typeof saved.docs === 'object' ? checkedState(saved) : defaults;
data.sections = sectionsOf(library);
data.vis = visRules(data.sections, visDefault).vis;
let ask = makeAssistant(data);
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

const project = syncEnabled(syncCfg) ? new URL(syncCfg.url).host : '';
const sessionKey = 'hc18:'+project+':session', flowKey = sessionKey+':flow';
let session = project ? local.get(sessionKey,null) : null;
if (!session?.uid || !session.access || !session.refresh || !session.email) session=null;
const guestIcon = $('account').firstElementChild;
// Without an account, data belongs to this phone ('guest') and is never copied into a later account.
const scoped = k => 'hc18:'+project+':'+(session?.uid ?? 'guest')+':'+k;
const store = {
  get: (k,d) => local.get(scoped(k),d),
  set: (k,v) => local.set(scoped(k),v)
};
let progress = store.get('progress',{});
let custom=null, importID='';
const sourceName = () => importID || 'unassigned';
$('columns').textContent = data.registerColumns.join(', ');
const register = () => custom ?? [];
function defaultDay() {
  const now = new Date();
  return new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// ---- Records waiting to be sent: ticked visits and danger alerts. Nothing leaves the phone by itself.
// Every record gets a stable id, so an optional cloud sync can be retried without duplicates.
const withIds = q => q.every(r => r.id) ? q : q.map(r => r.id ? r : { ...r, id: crypto.randomUUID() });
const queue = () => {
  const q = store.get('queue', []), full = withIds(q);
  if (full !== q) store.set('queue', full);
  return full;
};
function saveQueue(q) {
  const ok = store.set('queue', withIds(q));
  renderQueue();
  return ok;
}

// Native offline recognition only. A worker must review and explicitly submit the draft.
const voice = globalThis.Capacitor?.Plugins?.OfflineVoice;
let listening = false, attempt = 0;
function micState(active) {
  listening = active;
  $('voice').setAttribute('aria-pressed',String(active));
  // "Please wait" until the phone is really listening, so first words are not lost.
  $('voiceLabel').textContent = t(active ? 'sync_wait' : 'speak');
}
let micReady = false, draft = '';
const withDraft = text => [draft, text.trim()].filter(Boolean).join(' ');
voice?.addListener?.('ready', () => {
  if (!listening) return;
  micReady = true;
  $('voiceLabel').textContent = t('listening');
});
voice?.addListener?.('partial', ({ text }) => { if (listening) $('q').value = withDraft(text); });
function stopListening() {
  attempt++;
  if (!listening) return;
  micState(false);
  voice?.cancel?.().catch(() => {});
}
$('voice').addEventListener('click', async () => {
  if (listening) {
    // A second tap means "done": keep the words and finish now.
    if (micReady && voice.stop) voice.stop().catch(() => {});
    else stopListening();
    return;
  }
  $('q').blur();
  micReady = false;
  draft = $('q').value.trim();
  last = null;
  renderResult();
  const id = ++attempt;
  micState(true);
  $('voiceStatus').textContent = '';
  const language = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', hinglish: 'hi-IN', tenglish: 'te-IN' }[lang];
  try {
    if (!voice || !(await voice.available()).available) {
      if (id === attempt) $('voiceStatus').textContent = t('micUnavailable');
      return;
    }
    if (id !== attempt) return;
    const result = await voice.listen({ language });
    if (id !== attempt) return;
    if (!result.text?.trim()) throw Error('silent');
    $('q').value = withDraft(result.text);
    $('voiceStatus').textContent = t('review');
  } catch (err) {
    const key = {permission:'micDenied', language:'micLanguage', silent:'micSilent', unavailable:'micUnavailable'}[err.message];
    if (id === attempt) $('voiceStatus').textContent = t(key || 'voiceError');
  } finally {
    if (id === attempt) micState(false);
  }
});
document.addEventListener('click', e => {
  if (e.isTrusted && e.target.matches('textarea,input:is([type=search],[type=email],[type=password])')) {
    if (document.activeElement !== e.target) e.target.focus();
    voice?.keyboard?.().catch(() => {});
  }
});
$('q').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    if (!e.repeat && $('q').value.trim()) $('askForm').requestSubmit();
  }
});
// A permission prompt may pause the WebView. Native lifecycle handles capture.
$('q').addEventListener('focus', () => {
  setTimeout(() => {
    if (document.activeElement === $('q')) $('askForm').scrollIntoView({block:'nearest'});
  }, 280);
});

// ---- Tabs
const tabs = document.querySelectorAll('nav button');
let connect = null;
$('homeConnect').onclick = () => document.querySelector('[data-tab=connect]').click();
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
    if (b.dataset.tab === 'connect') connect?.open();
    if (b.dataset.tab === 'visits') { openSaved(); renderVisits(); } else { ++renderToken; }
    pageTitle();
    document.querySelector('main').scrollTop = 0;
  });
});

// ---- Bottom sheets replace the phone's own list, calendar and confirm pop-ups.
// The select or date input stays the source of truth; a button over it opens the sheet.
function openSheet(title, ...body) {
  stopListening();
  $('sheetTitle').textContent = title;
  $('sheetBody').replaceChildren(...body);
  if (!$('sheet').open) $('sheet').showModal();
  $('sheetBody').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
}
for (const d of [$('sheet'), $('profile')]) d.addEventListener('click', e => { if (e.target === d) d.close(); });
const fieldName = el => el.closest('label')?.querySelector('span')?.textContent || el.ariaLabel;
function choose(el, value) {
  $('sheet').close();
  if (el.value === value) return;
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
function openOptions(el) {
  openSheet(fieldName(el), h('div', { class: 'options' }, [...el.options].map(o => {
    const b = h('button', { type: 'button', onclick: () => choose(el, o.value) }, h('span', {}, o.textContent), o.selected && icon('check'));
    b.setAttribute('aria-current', String(o.selected));
    return b;
  })));
}
function openCalendar(el, month = el.value.slice(0, 7)) {
  const [y, m] = month.split('-').map(Number);
  const iso = (dy, dm, dd) => new Date(Date.UTC(dy, dm - 1, dd)).toISOString().slice(0, 10);
  const first = new Date(iso(y, m, 1)), count = new Date(Date.UTC(y, m, 0)).getUTCDate(), today = defaultDay();
  const step = (n, name) => h('button', { type: 'button', class: name, ariaLabel: dateText(new Date(iso(y, m + n, 1)), { month: 'long', year: 'numeric' }),
    onclick: () => openCalendar(el, iso(y, m + n, 1).slice(0, 7)) }, icon('chevron-right'));
  openSheet(fieldName(el),
    h('div', { class: 'month' }, step(-1, 'prev'), h('strong', {}, dateText(first, { month: 'long', year: 'numeric' })), step(1, 'next')),
    h('div', { class: 'days' },
      // 1 Feb 2026 is a Sunday.
      [...Array(7)].map((_, i) => h('small', {}, dateText(new Date(iso(2026, 2, 1 + i)), { weekday: 'narrow' }))),
      [...Array(first.getUTCDay())].map(() => h('span')),
      [...Array(count)].map((_, i) => {
        const day = iso(y, m, i + 1);
        const b = h('button', { type: 'button', class: day === today ? 'today' : '', ariaLabel: dateText(new Date(day), { dateStyle: 'long' }),
          onclick: () => choose(el, day) }, String(i + 1));
        b.setAttribute('aria-current', String(day === el.value));
        return b;
      })));
}
const confirmSheet = (text, action, danger = false, detail = null) => new Promise(resolve => {
  openSheet(text, ...[detail].filter(Boolean), h('div', { class: 'actions' },
    h('button', { type: 'button', class: 'btn ghost', onclick: () => $('sheet').close() }, t('closeAccount')),
    h('button', { type: 'button', class: danger ? 'btn danger' : 'btn', onclick: () => { resolve(true); $('sheet').close(); } }, action)));
  $('sheet').addEventListener('close', () => resolve(false), { once: true });
});
const pickers = ['lang', 'topic', 'village', 'worker', 'day', 'batchFilter'].map(id => {
  const el = $(id), b = h('button', { type: 'button', onclick: () => el.type === 'date' ? openCalendar(el) : openOptions(el) });
  const wrap = h('span', { class: 'pick' });
  el.replaceWith(wrap);
  wrap.append(el, b);
  // Tapping the label text would open Android's own picker; send it to the sheet too.
  wrap.closest('label')?.addEventListener('click', e => { if (!b.contains(e.target)) { e.preventDefault(); b.click(); } });
  el.tabIndex = -1;
  return [el, b];
});
// Android back button (see MainActivity): true means the app handled it.
window.onBack = () => {
  const open = [...document.querySelectorAll('dialog[open]')].pop();
  if (open) open.close();
  else if (document.body.dataset.page !== 'ask') $('tab-ask').click();
  else return false;
  return true;
};

// ---- Ask
let last = null;
$('q').addEventListener('input', () => {
  stopListening();
  $('voiceStatus').textContent = '';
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
// Put quoted table rows on their own lines. Display only: the words of the answer do not change.
const withRows = r => r.sources.flatMap(s => s.text.split('\n')).filter(l => l.trim().startsWith('|')).map(plain).filter(Boolean)
  .reduce((text, row) => text.replace(row, () => `\n${row}\n`), r.text).replace(/\s*\n\s*/g, '\n').trim();
function renderResult() {
  if (!last) return $('result').replaceChildren();
  const r = last;
  const body = r.type === 'ESCALATE'
    ? [h('p', { class: 'text' }, t('lead_ESCALATE')), r.action && h('p', { class: 'text', lang: 'en' }, r.action), r.signs && h('p', { class: 'text' }, `${t('sign_label')}: ${r.signs}`)]
    : r.type === 'EMPTY' ? [h('p', { class: 'text' }, t('lead_EMPTY'))]
    : r.type === 'REFUSED'
      ? [h('p', { class: 'text' }, t('lead_REFUSED')), r.reason && h('p', { class: 'meta' }, r.reason)]
      : [h('p', { class: 'text', lang: 'en' }, withRows(r))];
  const meta = r.type === 'ESCALATE' ? (r.rule_ids[0] === 'SIMILAR' ? t('meta_ESCALATE') : `${t('meta_ESCALATE')} ${r.rule_ids[0]}`) : t(`meta_${r.type}`);
  $('result').replaceChildren(h('div', { class: `card ${r.type.toLowerCase()}` },
    h('div', { class: 'cardHead' }, h('i', {}, icon({ ESCALATE: 'triangle-alert', REFUSED: 'stethoscope', EMPTY: 'book-open', ANSWER: 'shield-check' }[r.type])),
      h('h2', {}, t('head_' + r.type))),
    r.values?.length && h('p', { class: 'values' }, h('strong', {}, t('fromQuestion') + ': '), r.values.join(' · ')),
    body,
    r.escalate && h('div', { class: 'calls' }, [108, 102].map(n =>
      h('a', { href: 'tel:' + n }, icon('phone'), t('call', { n })))),
    r.escalate && h('button', {class:'btn ghost wide',type:'button',onclick:()=>{document.querySelector('[data-tab=connect]').click();connect?.open('Protocol reference: '+r.cited.join(', '));}}, t('connectHelp')),
    r.sources.map(s => h('details', {}, h('summary', { lang: 'en' }, h('b', {}, s.id), h('span', {}, s.title)), sourceBody(s.text))),
    r.escalate && !r.sources.length && h('p', { class: 'meta' }, t('builtInRule')),
    h('p', { class: 'meta' }, `${meta} · ${r.latency_ms.toFixed(1)} ${t('ms_phone')}`)));
}
$('askForm').addEventListener('submit', e => {
  e.preventDefault();
  stopListening();
  $('voiceStatus').textContent = '';
  const q = $('q').value.trim();
  if (!q) { $('q').focus(); return; }
  last = ask(q);
  last.values = readings(q);
  // With no protocol on the phone a refusal would wrongly say "outside my book".
  if (last.type === 'REFUSED' && !data.sections.length) last = { ...last, type: 'EMPTY', reason: '' };
  audit(last, q);
  times.unshift(last.latency_ms);
  times.length = Math.min(times.length, 10);
  renderResult();
  $('q').blur();
  $('result').focus({ preventScroll: true });
  requestAnimationFrame(() => $('result').scrollIntoView({ block: 'start' }));
  if (last.escalate) saveQueue([...queue(), { time: new Date().toISOString(), source:sourceName(), kind: 'danger_alert', member_id: '', item: last.rule_ids[0], village: '', detail: `${q} | ${last.cited.join(' ')}` }]);
});

// ---- Offline book. Render supplied text with DOM nodes, never as HTML.
const chapter = section => section.id.split('-')[0];
let topics = [...new Set(data.sections.map(chapter))];
// Built-in topics have translated names; a document the user added has its own title.
const topicName = (code, book = ask, docs = library.docs) => (Object.hasOwn(STR.en, code) && docs[code]?.sections.some(s => !book.edition.added.has(s.id)) ? t(code) : docs[code]?.title ?? code);
const TOPIC_ICON = { ANC: 'stethoscope', IMM: 'syringe', ESC: 'triangle-alert', HBNC: 'baby', NUT: 'ruler',
  NCD: 'heart-pulse', CHD: 'thermometer', SCP: 'signpost', VIS: 'calendar-days' };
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
    ...topics.map(id => h('option',{value:id},topicName(id))));
  $('topic').value = topics.includes(current) ? current : '';
}
function renderBook() {
  const query = $('lookup').value.trim().toLowerCase();
  const topic = $('topic').value;
  const terms = query.split(/\s+/);
  const matches = data.sections.filter(s => {
    if (/^[a-z]+-\d+\.\d+$/i.test(query)) return (!topic || chapter(s) === topic) && s.id.toLowerCase() === query;
    const code = chapter(s);
    if (topic && code !== topic) return false;
    const index = [s.id, topicName(code), s.title, s.group, data.keywords[s.id], s.text].join(' ').toLowerCase();
    return terms.every(w => index.includes(w) || (Object.hasOwn(data.synonyms,w) && index.includes(data.synonyms[w])));
  });
  $('matches').textContent = t('sections',{n:matches.length});
  $('bookReset').hidden = !topic && !query;
  $('noSections').hidden = !!matches.length;
  $('noSections').textContent = t(data.sections.length ? 'bookEmpty' : 'noBook');
  $('chapters').replaceChildren(...topics.flatMap(code => {
    const items = matches.filter(s => chapter(s) === code);
    if (!items.length) return [];
    const group = h('details',{class:'chapter '+code,open:!!(topic || query)},
      h('summary',{},h('i',{},icon(TOPIC_ICON[code] ?? 'book-open')),h('span',{},topicName(code),h('small',{},`${code} · ${t('sections',{n:items.length})}`))));
    for (const s of items) {
      const leaf = h('details',{class:'leaf'},h('summary',{lang:'en'},h('b',{},s.id),s.title));
      leaf.addEventListener('toggle', () => {
        if (leaf.open && leaf.childElementCount === 1) leaf.append(sourceBody(s.text));
      });
      group.append(leaf);
    }
    group.append(h('div',{class:'docActions'},
      h('button',{type:'button',class:'danger',onclick:() => deleteDoc(code)},icon('trash-2'),t('delDoc'))));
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
const doneKey = v => JSON.stringify([sourceName(), v.member_id, v.due_item, v.due_date]);
const visited = key => progress[key]?.kind === 'visit_done';
let cachedList = null;
const STATUS = { overdue: 'st_overdue', due_today: 'st_due_today', due_this_week: 'st_due_this_week' };

const dateText = (date, opts) =>
  new Intl.DateTimeFormat({ hi: 'hi-IN', te: 'te-IN' }[lang] ?? 'en-IN', { timeZone: 'UTC', ...opts }).format(date);
// "2026-10-26" -> weekday / day / month block. Dates are calendar days, so format in UTC.
function dateBlock(iso) {
  const part = opts => dateText(new Date(iso), opts);
  return h('time', { dateTime: iso }, h('span', {}, part({ weekday: 'short' })), h('b', {}, part({ day: 'numeric' })), h('span', {}, part({ month: 'short' })));
}

let workers = new Map(), visible = [];
function fillVillages() {
  workers = new Map(register().map(m => [m.member_id,m.asha_id || '']));
  const ids = [...new Set(workers.values())].filter(Boolean).sort();
  const prev = $('worker').value;
  $('workerRow').hidden = !ids.length;
  $('worker').replaceChildren(h('option',{value:''},t('all')), ...ids.map(id => h('option',{value:id},id)));
  $('worker').value = ids.includes(prev) ? prev : '';
  const cur = $('village').value;
  const vs = [...new Set(register().map(m => m.village).filter(Boolean))].sort();
  $('village').replaceChildren(h('option', { value: '' }, t('all')), ...vs.map(v => h('option', { value: v }, v)));
  $('village').value = vs.includes(cur) ? cur : '';
}

let mode = 'all', tile = -1;
function clearFilters() {
  mode = 'all';
  tile = -1;
  $('worker').value = $('search').value = $('village').value = '';
}
$('visitReset').onclick = () => { clearFilters(); renderVisits(); $('search').focus(); };
for (const button of $('completion').children) button.onclick = () => {
  mode = button.dataset.mode;
  renderVisits();
};
// Test panel (About): check a visits CSV without leaving the tester. Loading and deleting reuse the register import above.
function renderVisitCheck() {
  $('visitCsvDelete').hidden = $('visitCsvOpen').hidden = !custom;
  if (!custom) { $('visitCsvState').textContent = $('regMsg').textContent; return; }
  const n = p => cachedList.filter(v => v.priority === p).length;
  $('visitCsvState').textContent = t('visitCsvCheck', { n: custom.length, v: cachedList.length,
    day: $('day').value || defaultDay(), p1: n(1), p2: n(2), p3: n(3) });
}
function renderVisits() {
  $('filters').hidden = $('visitResults').hidden = !custom;
  $('workspace').classList.toggle('empty',!custom);
  if (!custom) document.querySelector('.data').open = true;
  cachedList ??= visitList(register(), data.vis, $('day').value || defaultDay());
  const term = $('search').value.trim().toLowerCase();
  const rows = cachedList.filter(v => (!$('village').value || v.village === $('village').value)
    && (!$('worker').value || workers.get(v.member_id) === $('worker').value)
    && (!term || (v.name + ' ' + v.member_id).toLowerCase().includes(term))
    && (mode === 'all' || visited(doneKey(v)) === (mode === 'visited')));
  for (const button of $('completion').children) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  const filters = [v => v.priority === 1, v => ['overdue','due_today'].includes(v.status), v => v.status === 'due_this_week'];
  const list = tile < 0 ? rows : rows.filter(filters[tile]);
  visible = list;
  $('report').disabled = !list.length;
  $('empty').hidden = list.length > 0;
  $('visitReset').hidden = tile < 0 && !$('worker').value && !term && !$('village').value && mode === 'all';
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
  renderVisitCheck();
  // Rows are built in small batches so a long list (hundreds of visits) never freezes a low-end phone.
  const token = ++renderToken, pending = [];
  if ($('visits').hidden) { $('visitList').replaceChildren(); return; }
  $('visitList').replaceChildren(...[1, 2, 3].map(p => {
    const rows = list.filter(v => v.priority === p);
    if (!rows.length) return null;
    const group = h('div', {}, h('h3', {}, `${t(`group_${p}`)} (${rows.length})`));
    for (const v of rows) pending.push([group, v, p]);
    return group;
  }).filter(Boolean));
  let cursor=0;
  const fill = () => {
    if (token !== renderToken || $('visits').hidden) return;
    const end=Math.min(cursor+40,pending.length);
    while(cursor<end){const [group,v,p]=pending[cursor++];group.append(visitRow(v,p));}
    if (cursor<pending.length) setTimeout(fill, 0);
  };
  fill();
}
let renderToken = 0;
// After a sync, update ticks in place. Rebuilding hundreds of rows after every sync made the app stall.
function refreshTicks() {
  let changed = false;
  for (const box of $('visitList').querySelectorAll('input[type=checkbox]')) {
    const now = visited(box.dataset.k);
    if (box.checked !== now) { box.checked = now; changed = true; }
  }
  if (changed && mode !== 'all') renderVisits();
}
function visitRow(v, p) {
  const key = doneKey(v);
  const box = h('input', { type: 'checkbox', checked: visited(key),
    ariaLabel: [t('visited'), v.name || v.member_id, v.due_item].join(' ') });
  box.dataset.k = key;
  box.addEventListener('change', () => {
    if (!custom || !box.isConnected) return;
    const updated = queue().filter(r => r.visitKey !== key);
    const row = {id:crypto.randomUUID(),time:new Date(Math.max(Date.now(),
      (Date.parse(progress[key]?.time)||0)+1)).toISOString(),source:sourceName(),
      kind:box.checked?'visit_done':'visit_undone',member_id:v.member_id,item:v.due_item,
      detail:v.due_date,dirty:true};
    if (box.checked) updated.push({...row,village:v.village,visitKey:key});
    const next = {...progress,[key]:row};
    if (!store.set('progress',next)) {box.checked=!box.checked;return;}
    progress=next;
    saveQueue(updated);
    renderSync();
    schedule();
    if (mode !== 'all') {
      const index = [...$('visitList').querySelectorAll('input')].indexOf(box);
      renderVisits();
      const left = $('visitList').querySelectorAll('input');
      (left[Math.min(index,left.length-1)] || $('completion').querySelector('[aria-pressed=true]')).focus();
    }
  });
  return h('label', { class: `visit p${v.priority}` }, dateBlock(v.due_date),
    h('span', {}, h('b', {}, v.name || v.member_id),
      h('span', { class: 'identity' }, [v.village, v.member_id].filter(Boolean).join(' · ')),
      h('span', { class: 'item' }, v.due_item),
      h('span', { class: 'pills' }, h('small', { class: v.status }, t(STATUS[v.status])), h('small', {}, `P${p}`))), box);
}
$('worker').addEventListener('change', renderVisits);
$('day').addEventListener('change', () => { if (!$('day').value) $('day').value = defaultDay(); cachedList = null; renderVisits(); });
$('search').addEventListener('input', renderVisits);
$('village').addEventListener('change', renderVisits);

// Register import: reads the file here on the phone; nothing is uploaded anywhere.
$('regLoad').addEventListener('click', () => $('regFile').click());
$('regFile').addEventListener('change', async () => {
  const file = $('regFile').files[0];
  $('regFile').value = '';
  if (file) loadRegisterText(await file.text());
});
// Shared by file import and "Restore register from account". Bad rows are skipped and reported, not fatal.
async function loadRegisterText(text) {
  const owner=epoch;
  $('regLoad').disabled = $('regReset').disabled = true;
  try {
    const { rows: next, skipped } = readRegister(text, parseDate, data.vis);
    if (owner!==epoch) return false;
    const id='csv-'+await digest(JSON.stringify([session?.uid ?? 'guest',next]));
    if (owner!==epoch || !store.set('register',{id,rows:next})) return;
    importID=id;
    custom = next;
    cachedList = null;
    clearFilters();
    $('day').value = defaultDay();
    $('regMsg').textContent = t('reg_ok', { n: custom.length }) +
      (skipped.length ? ' · ' + t('reg_skipped', { n: skipped.length, list: skipped.slice(0, 3).map(x => `row ${x.row}: ${x.field}`).join(', ') }) : '');
    fillVillages(); renderVisits(); document.querySelector('.data').open=!!skipped.length; schedule(0);
    return true;
  } catch (err) {
    if(owner!==epoch)return false;
    $('regMsg').textContent = err.row ? t('badRow',err) : t('reg_err');
    $('visitCsvState').textContent = $('regMsg').textContent;
    return false;
  } finally {
    $('regLoad').disabled = $('regReset').disabled = false;
  }
}
function openSaved() {
  const saved=store.get('register',null);
  if(custom || !saved?.rows?.length)return;
  custom=saved.rows; importID=saved.id; cachedList=null;
  clearFilters(); fillVillages(); renderVisits(); document.querySelector('.data').open=false; schedule(0);
}
$('visitCsvLoad').onclick = () => $('regFile').click();
$('visitCsvDelete').onclick = () => $('regReset').click();
$('visitCsvOpen').onclick = () => document.querySelector('[data-tab=visits]').click();
$('regReset').addEventListener('click', async () => {
  const owner = epoch;
  if (!await confirmSheet(t('removeConfirm'), t('reg_reset')) || owner !== epoch) return;
  if (!store.set('register', null)) return;
  importID='';
  custom = cachedList = null;
  clearFilters();
  $('day').value = defaultDay(); $('regMsg').textContent = '';
  fillVillages(); renderVisits();
});

// A share sheet cannot confirm delivery. Keep a snapshot until manual acknowledgement.
const COLS = ['time','source','kind','member_id','item','village','detail'];
let shared = [], sharing = false;
function renderQueue() {
  const current = queue(), n = current.length;
  $('queueText').textContent = n ? t('q_count', { n }) : t('q_empty');
  $('qShare').disabled = !n || sharing;
  const count = n - remainingRecords(current, shared).length;
  $('qSent').hidden = !count;
  $('qSent').disabled = sharing;
  $('qSent').textContent = t('sentCount',{n:count});
  $('review').hidden = !n;

  if (!n) $('onlineQueue').hidden = true;
  if ($('review').open) renderPending();
}
// The list of waiting records is only built while it is open (ticking many visits used to rebuild it every time).
function renderPending() {
  $('pendingRows').replaceChildren(...queue().map(row =>
    h('p',{},h('strong',{},[row.source,row.member_id,row.item].filter(Boolean).join(' · ')),
      '\n' + [row.village,row.detail].filter(Boolean).join(' · '),h('br'),h('small',{},row.time))));
}
$('review').addEventListener('toggle', () => { if ($('review').open) renderPending(); });
async function sendCSV(csv, name, type='text/csv') {
  const native = window.Capacitor?.Plugins?.Share;
  const file = new File([csv],name,{type});
  if (navigator.share && navigator.canShare?.({files:[file]})) {
    await navigator.share({title:name,files:[file]});
  } else if (native) {
    await native.share({title:name,text:csv,dialogTitle:t('q_share')});
  } else {
    const a = h('a',{href:URL.createObjectURL(file),download:name});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  }
}
$('report').onclick = async () => {
  const day = $('day').value || defaultDay();
  const rows = visible.map(v => ({...v, asha_id:workers.get(v.member_id),
    visit_day:day,source:sourceName(),visited:visited(doneKey(v)) ? 'Y' : 'N'}));
  if (!rows.length) return;
  const csv = exportCSV(rows,['visit_day','source','asha_id','village','member_id','name','due_item','due_date','status','priority','visited']);
  try { await sendCSV(csv,'visits-' + day + '.csv'); }
  catch (err) { if (err.name !== 'AbortError') notify('shareError'); }
};
$('qShare').onclick = async () => {
  const owner = epoch;
  const batch = queue();
  if (!batch.length || sharing) return;
  sharing = true;
  shared = [];
  renderQueue();
  try {
    await sendCSV(exportCSV(batch,COLS),'asha-saathi-records.csv');
    if(owner===epoch) shared = batch;
  } catch (err) {
    if (err.name !== 'AbortError') notify('shareError');
  } finally {
    sharing = false;
    renderQueue();
  }
};
$('qSent').onclick = async () => {
  const current = queue(), remaining = remainingRecords(current,shared);
  const n = current.length - remaining.length;
  const owner = epoch;
  if (sharing || !n || !await confirmSheet(t('confirm',{n}), t('q_sent')) || owner !== epoch) return;
  // Recompute: a visit may have been ticked or synced while the sheet was open.
  if (saveQueue(remainingRecords(queue(), shared))) {
    shared = [];
    renderQueue();
  }
};
// Visits belong to one Supabase identity. Never adopt the unowned legacy register.
const net = async (url, init) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try { return await fetch(url,{...init, signal:controller.signal,redirect:'error'}); }
  finally { clearTimeout(timeout); }
};
const browser = globalThis.Capacitor?.Plugins?.AccountBrowser;
const redirect = browser ? 'org.zenith.hc05://auth/callback' : location.origin + location.pathname;
let recovery = null, working = false, syncing = false, syncMsg = '', timer, epoch = 0;
function openProfile() {
  stopListening();
  renderSync();
  if (!$('profile').open) $('profile').showModal();
}
function setSyncMsg(key) { syncMsg = key; renderSync(); }
function renderSync() {
  const on = syncEnabled(syncCfg);
  $('noService').hidden = on;
  $('syncForm').hidden = !on || !!session || !!recovery;
  $('resetForm').hidden = !recovery;
  $('welcome').hidden = !!session;
  $('profileTitle').hidden = !session;
  $('syncUser').hidden = !session;
  if (!session) {
    $('syncAs').textContent = $('syncState').textContent = '';
    $('who').hidden = !on;
    $('who').replaceChildren(h('span', {class: 'whoInfo'}, h('strong', {}, t('sync_in')), h('small', {}, t('loginLead'))));
  }
  $('account').ariaLabel = t('profile');
  $('closeProfile').ariaLabel = t('closeAccount');
  $('account').classList.toggle('active',!!session);
  $('account').replaceChildren(session ? session.email.slice(0,1).toUpperCase() : guestIcon);
  if (session) {
    const pending = Object.values(progress).filter(r=>r.dirty).length;
    const lastTime = store.get('lastSync',null);
    const status = syncing ? t('sync_wait') : !navigator.onLine ? t('offlinePending') :
      syncMsg === 'sync_err' || syncMsg === 'sync_err_net' ? t(syncMsg) :
      pending ? t('q_count',{n:pending}) : lastTime ? t('lastSync',{time:new Date(lastTime).toLocaleString()}) : t('q_empty');
    $('syncAs').textContent = t('sync_as',{email:session.email});
    $('who').hidden = false;
    $('who').replaceChildren(h('span', {class: 'whoInfo'}, h('strong', {}, session.email), h('small', {}, status)));
    $('syncState').textContent = status;
    $('autoSync').checked = store.get('auto',true);
    $('syNow').disabled = syncing || !navigator.onLine;
  }
  for (const id of ['syIn','syUp','forgot','google']) $(id).disabled = working;
  $('resetForm').querySelector('button').disabled = working;
  $('syncMsg').textContent = syncMsg ? t(syncMsg) : '';
  $('syncMsg').classList.toggle('error', /err|Error|googleOff/.test(syncMsg));
  $('syncForm').setAttribute('aria-busy', String(working));
}
function switchUser(next) {
  if (next && (!next.uid || !next.access || !next.refresh || !next.email)) throw Error('session');
  if (!local.set(sessionKey,next)) {
    if (next) throw Error('storage');
    notify('storage');
  }
  epoch++;
  clearTimeout(timer);
  session = next;
  syncing = false;
  recovery = null;
  progress = store.get('progress',{});
  shared = [];
  sharing = false;
  custom = cachedList = null;
  importID = '';
  visible = [];
  clearFilters();
  stopListening();
  $('syncForm').reset();
  $('resetForm').reset();
  $('day').value = defaultDay();
  $('lookup').value = $('topic').value = '';
  $('regMsg').textContent = $('voiceStatus').textContent = '';
  $('regFile').value = '';
  $('onlineQueue').hidden = true;
  for (const el of document.querySelectorAll('#workspace details')) el.open=false;
  clearBatch();
  fillVillages(); renderVisits(); renderQueue(); renderAbout();
  connect?.reset();
  setSyncMsg('');
  $('profile').close();
  document.querySelector('main').scrollTop=0;
  if (session) schedule(0);
}
async function signOut() {
  const previous = session;
  if(previous && navigator.onLine) {try {await Promise.race([connect?.disablePush(),new Promise(resolve=>setTimeout(resolve,1500))]);}catch{ /* generic push expires on server; no case details are included */ }}
  if(session?.uid!==previous?.uid)return;
  local.set(flowKey,null);
  switchUser(null);
  if (previous && navigator.onLine) logout(syncCfg,net,previous).catch(()=>{});
}
function fail(e) {
  setSyncMsg(e.code === 'googleOff' ? 'googleOff' : e.code === 'network' ? 'sync_err_net' :
    e.code === 'auth' ? 'sync_err_auth' : 'accountError');
}
async function authenticate(kind) {
  if (working || session || !syncEnabled(syncCfg)) return;
  if (kind === 'forgot' && !$('syEmail').reportValidity()) return;
  if (['in','up'].includes(kind) && !$('syncForm').reportValidity()) return;
  const email = $('syEmail').value.trim(), password = $('syPass').value;
  working = true;
  setSyncMsg('sync_wait');
  try {
    if (kind === 'forgot' || kind === 'google') {
      const {flow,url} = await beginAuth(syncCfg,net,redirect,kind === 'forgot' ? email : '');
      if (!local.set(flowKey,flow)) throw Error('storage');
      if (!url) setSyncMsg('recoverySent');
      else {
        setSyncMsg('');
        if (browser) await browser.open({url});
        else location.assign(url);
      }
    } else {
      const next = await (kind === 'up' ? signUp : signIn)(syncCfg,net,email,password);
      if (next) {
        local.set(flowKey,null);
        switchUser(next);
      } else setSyncMsg('sync_confirm');
    }
  } catch (e) { fail(e); }
  finally { $('syPass').value=''; working=false; renderSync(); }
}
async function callback(url) {
  const flow=local.get(flowKey,null);
  if (session || !flow || flow.redirect!==redirect || !syncEnabled(syncCfg) || working) return;
  working=true;
  openProfile();
  setSyncMsg('sync_wait');
  try {
    const next=await completeAuth(syncCfg,net,flow,url);
    local.set(flowKey,null);
    if (flow.recovery) { recovery=next; setSyncMsg('newPass'); }
    else switchUser(next);
  } catch(e) { fail(e); }
  finally { working=false; renderSync(); }
}
$('resetForm').onsubmit = async e => {
  e.preventDefault();
  if (working || !recovery) return;
  working = true;
  setSyncMsg('sync_wait');
  try {
    await updatePassword(syncCfg,net,recovery,$('newPass').value);
    logout(syncCfg,net,recovery).catch(()=>{});
    recovery=null;
    $('resetForm').reset();
    setSyncMsg('passwordSaved');
  } catch(e) { fail(e); }
  finally { working=false; renderSync(); }
};
$('account').onclick = $('who').onclick = openProfile;
const showPassword = on => {
  $('syPass').type = on ? 'text' : 'password';
  $('showPass').setAttribute('aria-pressed', String(on));
};
$('showPass').onclick = () => showPassword($('syPass').type === 'password');
$('closeProfile').onclick = $('guest').onclick = () => $('profile').close();
$('profile').onclose = () => {
  showPassword(false);
  $('syPass').value=$('newPass').value='';
  if (!working && recovery) { recovery=null; setSyncMsg(''); }
};
$('syncForm').onsubmit=e=>{e.preventDefault();authenticate('in');};
$('syUp').onclick=()=>authenticate('up');
$('forgot').onclick=()=>authenticate('forgot');
$('google').onclick=()=>authenticate('google');
$('syOut').onclick=signOut;
// ---- Account data: back up the loaded register, restore it on another phone, download everything synced.
async function freshSession() {
  if (session.expires - Date.now() < 90000) {
    const f = await refresh(syncCfg, net, session);
    if (f.uid !== session.uid) throw new SyncError('auth');
    session = f; local.set(sessionKey, f);
  }
  return session;
}
async function accountTask(fn) {
  if (!session) return;
  const owner = epoch, buttons = ['syBackup', 'syRestore', 'syExport'].map($);
  buttons.forEach(b => b.disabled = true); $('syData').textContent = t('sync_wait');
  try { const msg = await fn(); if (owner === epoch) $('syData').textContent = msg; }
  catch (e) { if (owner === epoch) $('syData').textContent = t(e.code === 'network' ? 'sync_err_net' : 'sync_err'); }
  finally { buttons.forEach(b => b.disabled = false); }
}
$('syBackup').onclick = () => accountTask(async () => {
  if (!custom) return t('needRegister');
  const cols = [...new Set([...data.registerColumns, ...custom.flatMap(Object.keys)])];
  const s = await freshSession();
  await upload(syncCfg, net, s, [{ id: crypto.randomUUID(), time: new Date().toISOString(), source: importID, kind: 'register_backup',
    member_id: '', item: `${custom.length} members`, village: '', detail: toCSV(custom, cols) }]);
  return t('backupDone', { n: custom.length });
});
$('syRestore').onclick = () => accountTask(async () => {
  const rec = await latestRegister(syncCfg, net, await freshSession());
  if (!rec) return t('restoreNone');
  return await loadRegisterText(rec.detail) ? t('restoreDone', { n: custom.length, time: new Date(rec.time).toLocaleString() }) : $('regMsg').textContent;
});
$('syExport').onclick = () => accountTask(async () => {
  const rows = (await downloadAll(syncCfg, net, await freshSession()))
    .map(r => r.kind === 'register_backup' ? { ...r, detail: `(register backup: ${r.item})` } : r);
  if (!rows.length) return t('q_empty');
  await sendCSV(exportCSV(rows, ['time', 'kind', 'source', 'member_id', 'item', 'village', 'detail', 'id']), 'asha-saathi-synced-data.csv');
  return t('exportDone', { n: rows.length });
});
$('autoSync').onchange=()=>{
  store.set('auto',$('autoSync').checked);
  clearTimeout(timer);
  renderSync();
  schedule(0);
};
$('syNow').onclick=()=>syncNow(true);
function schedule(ms=1800) {
  clearTimeout(timer);
  if (session && navigator.onLine && store.get('auto',true)) timer=setTimeout(()=>syncNow(false),ms);
}
async function syncNow(manual) {
  if (!session || syncing || !navigator.onLine || (!manual && !store.get('auto',true))) return;
  const owner = epoch, source = importID, uid = session.uid;
  const same = () => owner===epoch && session?.uid===uid && local.get(sessionKey,null)?.uid===uid;
  const batch = Object.values(progress).filter(r=>r.dirty);
  if (!batch.length && !source && !manual) return;
  syncing=true;
  setSyncMsg('');
  try {
    if (session.expires-Date.now()<90000) {
      const fresh=await refresh(syncCfg,net,session);
      if (!same()) return;
      if (fresh.uid!==uid || !fresh.access || !fresh.refresh) throw new SyncError('auth');
      session=fresh;
      if (!local.set(sessionKey,fresh)) throw Error('storage');
    }
    if (!same()) return;
    if (batch.length) {
      for (let i=0;i<batch.length;i+=200) {
        if (!same()) return;
        await upload(syncCfg,net,session,batch.slice(i,i+200));
      }
      if (!same()) return;
      const next={...progress};
      for (const row of batch) {
        const key=progressKey(row);
        if (next[key]?.id===row.id) next[key]={...row,dirty:false};
      }
      if (!store.set('progress',next)) throw Error('storage');
      progress=next;
      const sent=new Set(batch.map(r=>r.id));
      saveQueue(queue().filter(r=>!sent.has(r.id)));
    }
    const remote=await downloadProgress(syncCfg,net,session,source);
    if (!same()) return;
    const merged=mergeProgress(progress,remote);
    if (!store.set('progress',merged)) throw Error('storage');
    progress=merged;
    store.set('lastSync',Date.now());
    if (source===importID && custom) refreshTicks();
  } catch(e) {
    if (!same()) return;
    if (e.code==='auth' && (e.status===400 || e.status===401)) {
      switchUser(null); openProfile(); setSyncMsg('expired');
    } else setSyncMsg(e.code==='network'?'sync_err_net':'sync_err');
  } finally {
    if (same()) {
      syncing=false;
      renderSync();
      if (Object.values(progress).some(r=>r.dirty) || source!==importID) schedule(syncMsg ? 30000 : 1500);
    }
  }
}
window.addEventListener('online',()=>{renderSync();schedule(0);});
window.addEventListener('offline',renderSync);
window.addEventListener('storage',e=>{
  if (e.key===sessionKey || e.key===null) {
    const current=local.get(sessionKey,null);
    if (current && current.uid===session?.uid) session=current;
    else location.reload();
  }
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden) schedule(0);});
setInterval(()=>{if(!document.hidden && !syncing) schedule(0);},120000);
// ---- About
function renderAbout() {
  const sorted = [...times].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length ? ((sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2).toFixed(1) : '-';
  const facts = [
    ['version', VERSION],
    ['ab_net', t('ab_net_v')], ['ab_model', t('ab_model_v')],
    ['ab_refusal', data.refusal.length],
    ['ab_register', register().length], ['ab_start', `${startupMs.toFixed(1)} ms`],
    ['ab_last', times.map(x => x.toFixed(1)).join(', ') || '-'], ['ab_median', `${med} ms`], ['ab_built', data.built_at],
  ];
  $('stats').replaceChildren(...[['ab_docs', topics.length], ['ab_sections', data.sections.length], ['ab_rules', data.escalation.length + ask.edition.signs.length]]
    .map(([k, v]) => h('p', {}, h('strong', {}, String(v)), t(k))));
  $('facts').replaceChildren(...facts.map(([k, v]) => h('div', {}, h('dt', {}, t(k)), h('dd', {}, String(v)))));
  renderLog();
  $('safePrint').textContent = '';
  $('safeResult').textContent = '';
}

// ---- Safety check and decision log (About). Both run on this phone only.
const VERSION = '1.19.1';
const AUDIT_COLS = ['time', 'version', 'decision', 'rules', 'signs', 'values', 'cited', 'question'];
const auditRows = () => store.get('audit', []);
// Every red card and refusal is recorded (rule, signs found, section) so a reviewer can reproduce it. Never synced.
function audit(r, question) {
  if (!r.escalate && !r.refused) return;
  const rows = auditRows();
  rows.push({ time: new Date().toISOString(), version: VERSION, decision: r.escalate ? 'REFER' : 'REFUSE',
    rules: (r.rule_ids ?? []).join(' '), signs: r.signs || r.reason || '', values: (r.values ?? []).join('; '), cited: (r.cited ?? []).join(' '), question });
  store.set('audit', rows.slice(-300));
  renderLog();
}
function renderLog() {
  const rows = auditRows();
  $('logCount').textContent = rows.length ? t('logCount', { n: rows.length }) : t('logEmpty');
  $('logExport').disabled = $('logClear').disabled = !rows.length;
  $('logList').replaceChildren(...rows.slice(-5).reverse().map(r =>
    h('p', {}, h('strong', {}, `${t(r.decision === 'REFER' ? 'logRefer' : 'logRefuse')} · ${r.rules || '-'}`),
      h('small', {}, [new Date(r.time).toLocaleString(), r.cited, r.signs].filter(Boolean).join(' · ')))));
}
$('logExport').onclick = async () => {
  try { await sendCSV(exportCSV(auditRows(), AUDIT_COLS), 'asha-saathi-decision-log.csv'); }
  catch (err) { if (err.name !== 'AbortError') notify('shareError'); }
};
$('logClear').onclick = async () => {
  const n = auditRows().length, owner = epoch;
  if (!n || !await confirmSheet(t('logClearConfirm', { n }), t('logClear'), true) || owner !== epoch) return;
  if (store.set('audit', null)) renderLog();
};
let safeCases = null, safeRunning = false;
async function safetyFingerprints() {
  const short = async x => (await digest(JSON.stringify(x))).slice(0, 12);
  return t('safePrint', { v: VERSION, a: await short([data.escalation, data.refusal]), b: await short(data.sections.map(s => [s.id, s.text])) });
}
$('safeRun').onclick = async () => {
  if (safeRunning) return;
  safeRunning = true; $('safeRun').disabled = true; $('safeFails').replaceChildren();
  const owner = epoch;
  try {
    safeCases ??= await fetch('selftest.json').then(r => r.json());
    const bad = [], t0 = performance.now();
    for (let i = 0; i < safeCases.length; i++) {
      const [text, want] = safeCases[i], r = ask(text);
      if (want === 'E' ? !r.escalate : want === 'N' ? r.escalate : !r.refused) bad.push([text, want]);
      if (i % 20 === 0) { $('safeResult').textContent = t('safeRunning', { done: i, n: safeCases.length }); await new Promise(res => setTimeout(res, 0)); }
      if (owner !== epoch) return;
    }
    const sec = ((performance.now() - t0) / 1000).toFixed(1);
    $('safeResult').textContent = t('safeResult', { ok: safeCases.length - bad.length, n: safeCases.length, sec });
    $('safeFails').replaceChildren(...(bad.length ? [h('li', {}, t('safeFailHead'))] : []),
      ...bad.slice(0, 5).map(([text, want]) => h('li', {}, `${text.slice(0, 80)} (${t('safe' + want)})`)));
    $('safePrint').textContent = await safetyFingerprints();
  } catch { $('safeResult').textContent = t('batchInvalid'); }
  finally { safeRunning = false; $('safeRun').disabled = false; }
};

// A question file is checked in memory only. Its questions are never queued or saved.
let results = [], busy = false, state = '';
function fileStatus(key) {
  state = key;
  $('fileState').textContent = key ? t(key) : '';
}
function showBatch() {
  const filter = $('batchFilter').value;
  const rows = results.filter(x => !filter || filter === x.r.type);
  $('batchPanel').hidden = !results.length;
  $('batchList').replaceChildren(h('p',{class:'meta'},rows.length+' / '+results.length),
    ...rows.map(({q,r}) => h('button',{onclick() {
      stopListening();
      $('voiceStatus').textContent = '';
      $('q').value = q.question_text;
      last = r;
      renderResult();
      $('tab-ask').click();
      $('result').focus();
      $('result').scrollIntoView({block:'start'});
    }},h('strong',{class:r.escalate?'urgent':''},q.question_id+' · '+t('head_'+r.type)+' · '+r.cited.join(', ')),q.question_text)));
}
function clearBatch() {
  results = [];
  $('batchFilter').value = '';
  showBatch();
  last = null;
  $('q').value = '';
  renderResult();
  fileStatus('');
}
// ---- Protocol library: add, replace, delete. Saved first, then used, so a restart never shows another book.
function applyLibrary(next) {
  const sections = sectionsOf(next);
  const ready = makeAssistant({ ...data, sections }); // throws before anything is changed
  if (!local.set('hc18:library', next)) return false;
  library = next;
  stopListening();
  data.sections = sections;
  data.vis = visRules(sections, visDefault).vis;
  ask = ready;
  setTimeout(() => ready.warm(), 400);
  topics = [...new Set(sections.map(chapter))];
  cachedList = null;
  clearBatch();
  libraryState();
  renderVisits();
  renderAbout();
  return true;
}
function libraryState() {
  const empty = !data.sections.length;
  document.querySelector('.setup').hidden = !empty;
  document.querySelector('.examples').hidden = $('homeBook').hidden = $('removeAll').hidden = empty;
  $('restoreDefault').hidden = sameBook(library, defaults);
  for (const id of ['lookup', 'topic']) $(id).closest('.search,.lineHead').hidden = empty;
  $('visRules').hidden = topics.includes('VIS');
  // Danger signs have their own tile; scope and visit planning are for the app, not for daily reading.
  $('topicTiles').replaceChildren(...topics.filter(c => !['ESC', 'SCP', 'VIS'].includes(c)).slice(0, 9).map(code =>
    h('button', { type: 'button', onclick: () => openBook(code) }, h('i', {}, icon(TOPIC_ICON[code] ?? 'book-open')), h('span', {}, topicName(code)))));
  $('bookCount').textContent = t('sections', { n: data.sections.length });
  bookLabels();
  renderBook();
}
let bookState = '';
function bookStatus(key) {
  bookState = key;
  $('bookMsg').hidden = !key;
  $('bookMsg').textContent = key ? t(key) : '';
  $('bookMsg').classList.toggle('error', key === 'bookInvalid');
}
const use = next => { if (applyLibrary(next)) bookStatus('bookUpdated'); };
async function deleteDoc(code) {
  const text = t('deleteAsk', { name: topicName(code) }) + (code === 'ESC' ? ' ' + t('deleteSafe') : '');
  if (await confirmSheet(text, t('delDoc'), true)) use(remove(library, code));
}
for (const b of document.querySelectorAll('[data-restore]')) b.onclick = async () => { if (await confirmSheet(t('restoreDefaultAsk'), t('restoreDefault'))) use(defaults); };
$('removeAll').onclick = async () => { if (await confirmSheet(t('removeAllAsk'), t('removeAll'), true)) use(EMPTY); };
for (const b of document.querySelectorAll('[data-add]')) b.onclick = () => $('bookFile').click();
$('bookFile').onchange = async () => {
  const files = [...$('bookFile').files];
  $('bookFile').value = '';
  if (!files.length || busy) return;
  bookStatus('processing');
  notify();
  try {
    if (files.length > 30 || files.reduce((n, f) => n + f.size, 0) > 2_000_000) throw Error('size');
    const { next, changes } = planAdd(library, await Promise.all(files.map(async f => ({ name: f.name, text: await f.text() }))));
    const e = effects({ ...data, visDefault }, data.sections, sectionsOf(next)), book = makeAssistant({ ...data, sections: sectionsOf(next) });
    bookStatus('');
    const kind = { new: 'addNew', replace: 'addReplace', update: 'addUpdate' };
    const line = (text, cls) => h('li', { class: cls ?? '' }, text);
    // The worker sees every safety effect before the new text is used.
    const ok = await confirmSheet(t('reviewAdd'), t('useDocs'), false, h('ul', { class: 'review' },
      changes.map(c => line(t(kind[c.kind], { n: c.n, name: topicName(c.code, book, next.docs) }))),
      e.limits.map(x => line(t('limitLine', { a: x.from, b: x.to, id: x.section }), 'alert')),
      e.signs.slice(0, 20).map(x => line(t('signLine', { sign: x.sign, id: x.section }), 'alert')),
      e.warnings.map(x => line(t('warnLine', { id: x.section }), 'alert')),
      e.visits && line(t('visLine')), e.visitProblems.map(name => line(t('visWarn', { name }), 'alert'))));
    if (ok) use(next);
  } catch { bookStatus('bookInvalid'); notify('bookInvalid'); }
};
$('batchFilter').onchange = showBatch;
$('clearBatch').onclick = clearBatch;
$('saveBatch').onclick = async () => {
  const lines = results.map(({q,r}) => JSON.stringify({
    question_id:q.question_id,answer_text:r.text,cited_section_ids:r.cited.slice(0,2),
    escalate:r.escalate,refused:r.refused,latency_ms:+r.latency_ms.toFixed(3)
  }));
  try { await sendCSV(lines.join('\n')+'\n','H5_answers.jsonl','application/x-ndjson'); }
  catch (err) { if (err.name !== 'AbortError') notify('shareError'); }
};
$('batchLoad').onclick = () => $('batchFile').click();
$('batchFile').onchange = async () => {
  const file = $('batchFile').files[0], owner = epoch;
  $('batchFile').value = '';
  if (busy || !file) return;
  const lock = value => {
    busy = value;
    for (const b of document.querySelectorAll('.fileActions button')) b.disabled = value;
  };
  lock(true);
  fileStatus('processing');
  try {
    if (file.size > 2_000_000) throw Error('size');
    const questions = questionRows(await file.text()), next = [];
    for (const q of questions) {
      if (owner !== epoch) return;
      next.push({ q, r: ask(q.question_text) });
      if (next.length % 5 === 0) {
        $('fileState').textContent = next.length + ' / ' + questions.length;
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    if (owner !== epoch) return;
    clearBatch();
    results = next;
    showBatch();
  } catch { fileStatus('batchInvalid'); }
  finally { lock(false); }
};

// ---- Apply the language to everything on screen
function applyLang() {
  stopListening();
  $('voiceStatus').textContent = '';
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = { hi: 'hi', te: 'te' }[lang] ?? 'en';
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-t-ph]').forEach(e => { e.placeholder = t(e.dataset.tPh); });
  document.querySelectorAll('[data-call]').forEach(e => { e.textContent = t('call', { n: e.dataset.call }); });
  bookStatus(bookState);
  libraryState();
  $('lang').value = lang;
  $('lang').ariaLabel = t('language');
  $('search').ariaLabel = t('search');
  $('lookup').ariaLabel = t('bookSearch');
  $('showPass').ariaLabel = t('showPass');
  pageTitle();
  bookLabels();
  for (const [el, b] of pickers) b.ariaLabel = fieldName(el);
  fillVillages();
  renderVisits();
  renderQueue(); renderSync(); renderResult(); renderAbout(); showBatch(); if (!busy) fileStatus(state);
}
$('lang').addEventListener('change', () => { lang = $('lang').value;
  try { localStorage.setItem('lang', lang); } catch { notify('storage'); }
  applyLang(); });
$('day').value = defaultDay();
applyLang();
connect = mountConnect({
  root:$('connect'), identity:()=>session,
  store: uid => ({
    get:(key,fallback)=>local.get('hc18:'+project+':'+uid+':'+key,fallback),
    set:(key,value)=>local.set('hc18:'+project+':'+uid+':'+key,value)
  }),
  openAccount:openProfile,
  api:async(name,params)=>{
    if(!session)throw Error('Sign in required.');
    const uid=session.uid, owner=epoch;
    if(session.expires-Date.now()<90000){
      await syncNow(true);
      if(owner!==epoch||session?.uid!==uid)throw Error('Account changed.');
    }
    const result=await connectRPC(syncCfg,net,session,name,params);
    if(owner!==epoch||session?.uid!==uid)throw Error('Account changed.');
    return result;
  },
  badge:n=>{ const b=$('connectBadge');b.hidden=!n;b.textContent=String(n); },
  // Separate experiences: a family sees "My ASHA" (no register, no test tools); an ASHA sees Visits and an "Inbox".
  onRole:role=>{
    const before=document.body.dataset.role;
    document.body.dataset.role = role ?? 'guest';
    const label=document.querySelector('[data-tab=connect] span[data-t]');
    label.dataset.t = role==='citizen' ? 'tab_myasha' : ['asha','anm','coordinator'].includes(role) ? 'tab_inbox' : 'tab_connect';
    label.textContent = t(label.dataset.t);
    if(role==='citizen' && before!=='citizen' && !document.querySelector('[data-tab=ask][aria-selected=true]')) document.querySelector('[data-tab=connect]').click();
  },
  openVisits:()=>document.querySelector('[data-tab=visits]').click(),
  askTraining:q=>ask(q),
  validMember:id=>register().some(r=>String(r.member_id)===id),
  lookupHousehold:id=>{
    if(!id)return [];
    return (cachedList??=visitList(register(),data.vis,$('day').value||defaultDay())).filter(v=>String(v.member_id)===id);
  },
  readVisits:()=>{
    const rows=(cachedList??=visitList(register(),data.vis,$('day').value||defaultDay())),pending=rows.filter(v=>!visited(doneKey(v)));
    const counts={'High priority':pending.filter(v=>v.priority===1).length,'Overdue':pending.filter(v=>v.status==='overdue').length,'Pending':pending.length,'Completed':rows.length-pending.length};
    const byVillage=new Map();for(const v of pending){const item=byVillage.get(v.village)??{name:v.village,count:0,high:0};item.count++;if(v.priority===1)item.high++;byVillage.set(v.village,item);}
    const villages=[...byVillage.values()].sort((a,b)=>b.high-a.high||b.count-a.count);
    return {counts,villages};
  },
  shareText:text=>sendCSV(text,'ASHA-Saathi-training-referral.txt','text/plain').catch(()=>notify('shareError'))
});
setTimeout(() => ask.warm(), 400);

if (browser) browser.addListener('callback',({url})=>callback(url));
else if (new URL(location.href).searchParams.has('code') || new URL(location.href).searchParams.has('error')) {
  const url=location.href;
  history.replaceState(null,'',location.pathname);
  callback(url);
}
schedule(0);
