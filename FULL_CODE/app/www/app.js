import { checkedEdition, questionRows } from './core/imports.js';
import { makeAssistant } from './core/pipeline.js';
import { visitList, parseDate } from './core/visits.js';
import { parseRegister, exportCSV, remainingRecords } from './core/csv.js';
import { syncEnabled, signIn, signUp, upload } from './core/sync.js';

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
// Optional cloud sync: only active when the build ships a valid sync-config.json (see docs/supabase_setup.sql).
const syncCfg = await fetch('sync-config.json').then(r => r.ok ? r.json() : null).catch(() => null);
const t0 = performance.now();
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

// ---- Register: the built-in sample, or the user's own CSV (kept on this phone only)
const saved = store.get('register', null);
let custom = Array.isArray(saved) ? saved : saved?.rows ?? null;
let importID = saved?.id ?? 'import';
const sourceName = () => custom ? importID : 'builtin';
$('columns').textContent = Object.keys(data.register[0]).join(', ');
const register = () => custom ?? data.register;
function defaultDay() {
  if (!custom) return data.config.today;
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
  $('voiceLabel').textContent = t(active ? 'listening' : 'speak');
}
function stopListening() {
  attempt++;
  if (!listening) return;
  micState(false);
  voice.cancel().catch(() => {});
}
$('voice').addEventListener('click', async () => {
  if (listening) { stopListening(); return; }
  $('q').blur();
  const id = ++attempt;
  $('voiceStatus').textContent = '';
  const language = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', hinglish: 'hi-IN', tenglish: 'te-IN' }[lang];
  try {
    if (!voice || !(await voice.available()).available) {
      if (id === attempt) $('voiceStatus').textContent = t('micUnavailable');
      return;
    }
    if (id !== attempt) return;
    micState(true);
    const result = await voice.listen({ language });
    if (id !== attempt) return;
    if (!result.text?.trim()) throw Error('silent');
    $('q').value = [$('q').value.trim(), result.text.trim()].filter(Boolean).join(' ');
    last = null;
    renderResult();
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
    e.target.focus();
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
    document.querySelector('main').scrollTop = 0;
  });
});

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
  requestAnimationFrame(() => $('result').scrollIntoView({ block: 'start' }));
  if (last.escalate) saveQueue([...queue(), { time: new Date().toISOString(), source:sourceName(), kind: 'danger_alert', member_id: '', item: last.rule_ids[0], village: '', detail: `${q} | ${last.cited.join(' ')}` }]);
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
const doneKey = v => JSON.stringify([sourceName(), v.village, v.member_id, v.due_item, v.due_date]);
let cachedList = null;
const STATUS = { overdue: 'st_overdue', due_today: 'st_due_today', due_this_week: 'st_due_this_week' };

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
function renderVisits() {
  cachedList ??= visitList(register(), data.vis, $('day').value || defaultDay());
  const term = $('search').value.trim().toLowerCase();
  const rows = cachedList.filter(v => (!$('village').value || v.village === $('village').value)
    && (!$('worker').value || workers.get(v.member_id) === $('worker').value)
    && (!term || (v.name + ' ' + v.member_id).toLowerCase().includes(term))
    && (mode === 'all' || !!store.get(doneKey(v), false) === (mode === 'visited')));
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
  $('visitList').replaceChildren(...[1, 2, 3].map(p => {
    const rows = list.filter(v => v.priority === p);
    return rows.length ? h('div', {}, h('h3', {}, `${t(`group_${p}`)} (${rows.length})`), rows.map(v => {
      const key = doneKey(v);
      const box = h('input', { type: 'checkbox', checked: store.get(key, false),
        ariaLabel: [t('visited'), v.name || v.member_id, v.due_item].join(' ') });
      box.addEventListener('change', () => {
        const previous = queue();
        const updated = previous.filter(r => r.visitKey !== key);
        if (box.checked) updated.push({ time: new Date().toISOString(), source:sourceName(), kind: 'visit_done',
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
$('worker').addEventListener('change', renderVisits);
$('day').addEventListener('change', () => { if (!$('day').value) $('day').value = defaultDay(); cachedList = null; renderVisits(); });
$('search').addEventListener('input', renderVisits);
$('village').addEventListener('change', renderVisits);

// Register import: reads the file here on the phone; nothing is uploaded anywhere.
$('regLoad').addEventListener('click', () => $('regFile').click());
$('regFile').addEventListener('change', async () => {
  const file = $('regFile').files[0];
  $('regFile').value = '';
  if (!file) return;
  $('regLoad').disabled = $('regReset').disabled = true;
  try {
    const next = parseRegister(await file.text(), parseDate, data.vis);
    // Exactly the same register keeps progress. A replacement gets its own namespace.
    const id = custom && JSON.stringify(custom) === JSON.stringify(next)
      ? importID : 'import-' + crypto.getRandomValues(new Uint32Array(3)).join('-');
    if (!store.set('register', {id,rows:next})) return;
    importID = id;
    custom = next;
    cachedList = null;
    clearFilters();
    $('day').value = defaultDay();
    $('regMsg').textContent = t('reg_ok', { n: custom.length });
    fillVillages(); renderVisits();
  } catch (err) {
    $('regMsg').textContent = err.row ? t('badRow',err) : t('reg_err');
  } finally {
    $('regLoad').disabled = $('regReset').disabled = false;
  }
});
$('regReset').addEventListener('click', () => {
  if (!store.set('register', null)) return;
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
  if (syncEnabled(syncCfg)) $('syNow').disabled = syncing || !n;
  if (!n) $('onlineQueue').hidden = true;
  $('pendingRows').replaceChildren(...current.map(row =>
    h('p',{},h('strong',{},[row.source,row.member_id,row.item].filter(Boolean).join(' · ')),
      '\n' + [row.village,row.detail].filter(Boolean).join(' · '),h('br'),h('small',{},row.time))));
}
window.addEventListener('online', () => {
  if (queue().length) {
    $('onlineQueue').hidden = false;
    $('onlineQueue').closest('.queue').open = true;
  }
});
window.addEventListener('offline', () => { $('onlineQueue').hidden = true; });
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
    visit_day:day,source:sourceName(),visited:store.get(doneKey(v),false) ? 'Y' : 'N'}));
  if (!rows.length) return;
  const csv = exportCSV(rows,['visit_day','source','asha_id','village','member_id','name','due_item','due_date','status','priority','visited']);
  try { await sendCSV(csv,'visits-' + day + '.csv'); }
  catch (err) { if (err.name !== 'AbortError') notify('shareError'); }
};
$('qShare').onclick = async () => {
  const batch = queue();
  if (!batch.length || sharing) return;
  sharing = true;
  shared = [];
  renderQueue();
  try {
    await sendCSV(exportCSV(batch,COLS),'asha-saathi-records.csv');
    shared = batch;
  } catch (err) {
    if (err.name !== 'AbortError') notify('shareError');
  } finally {
    sharing = false;
    renderQueue();
  }
};
$('qSent').onclick = () => {
  const current = queue(), remaining = remainingRecords(current,shared);
  const n = current.length - remaining.length;
  if (!sharing && n && window.confirm(t('confirm',{n})) && saveQueue(remaining)) {
    shared = [];
    renderQueue();
  }
};
// ---- Optional cloud sync (Supabase). Manual: nothing is sent until the worker signs in and taps Sync now.
const net = (url, init) => fetch(url, init);
let session = store.get('syncSession', null), syncing = false, syncMsg = null;
function setSyncMsg(key, vars) { syncMsg = key ? { key, vars } : null; renderSync(); }
function renderSync() {
  const on = syncEnabled(syncCfg);
  $('syncBox').hidden = !on;
  if (!on) return;
  $('syncForm').hidden = !!session;
  $('syncUser').hidden = !session;
  if (session) $('syncAs').textContent = t('sync_as', { email: session.email });
  for (const id of ['syIn', 'syUp']) $(id).disabled = syncing;
  $('syNow').disabled = syncing || !queue().length;
  $('syncMsg').textContent = syncMsg ? t(syncMsg.key, syncMsg.vars) : '';
}
const syncFail = e => e.code === 'network' ? 'sync_err_net' : e.code === 'auth' ? 'sync_err_auth' : 'sync_err';
async function authenticate(create) {
  if (syncing || !$('syncForm').reportValidity()) return;
  syncing = true; setSyncMsg('sync_wait');
  try {
    const s = await (create ? signUp : signIn)(syncCfg, net, $('syEmail').value.trim(), $('syPass').value);
    $('syPass').value = '';
    if (s) { session = s; store.set('syncSession', s); syncing = false; setSyncMsg(''); }
    else { syncing = false; setSyncMsg('sync_confirm'); }
  } catch (e) { syncing = false; setSyncMsg(syncFail(e)); }
}
$('syncForm').addEventListener('submit', e => { e.preventDefault(); authenticate(false); });
$('syUp').onclick = () => authenticate(true);
$('syOut').onclick = () => { session = null; store.set('syncSession', null); setSyncMsg(''); };
$('syNow').onclick = async () => {
  const batch = queue();
  if (!batch.length || syncing || !session) return;
  syncing = true; setSyncMsg('sync_wait');
  try {
    const r = await upload(syncCfg, net, session, batch);
    session = r.session; store.set('syncSession', session);
    saveQueue(remainingRecords(queue(), batch));
    syncing = false; setSyncMsg('sync_ok', { n: r.count });
  } catch (e) {
    syncing = false;
    if (e.code === 'auth') { session = null; store.set('syncSession', null); }
    setSyncMsg(syncFail(e));
  }
};
// ---- About
function renderAbout() {
  const sorted = [...times].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length ? ((sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2).toFixed(1) : '-';
  const facts = [
    ['version', '1.7.1'],
    ['ab_net', t('ab_net_v')], ['ab_model', t('ab_model_v')],
    ['ab_docs', topics.length], ['ab_sections', data.sections.length], ['ab_rules', data.escalation.length], ['ab_refusal', data.refusal.length],
    ['ab_register', register().length], ['ab_start', `${startupMs.toFixed(1)} ms`],
    ['ab_last', times.map(x => x.toFixed(1)).join(', ') || '-'], ['ab_median', `${med} ms`], ['ab_built', data.built_at],
  ];
  $('facts').replaceChildren(...facts.flatMap(([k, v]) => [h('dt', {}, t(k)), h('dd', {}, String(v))]));
}

// Temporary judge files stay in memory. Never enqueue batch questions.
const bundled = data.sections;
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
function switchEdition(sections) {
  const next = makeAssistant({...data,sections});
  stopListening();
  data.sections = sections;
  ask = next;
  clearBatch();
  $('edition').hidden = $('bookDefault').hidden = sections === bundled;
  renderBook();
  fileStatus(sections === bundled ? 'bookDefault' : 'edition');
}
$('bookDefault').onclick = () => switchEdition(bundled);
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
for (const type of ['book','batch']) {
  const input = $(type+'File');
  $(type+'Load').onclick = () => input.click();
  input.onchange = async () => {
    const files = Array.from(input.files);
    input.value = '';
    if (busy || !files.length) return;
    const lock = value => {
      busy = value;
      for (const b of document.querySelectorAll('.fileActions button')) b.disabled = value;
    };
    lock(true);
    fileStatus('processing');
    try {
      if (files.length > 9 || files.reduce((n,f)=>n+f.size,0) > 2000000) throw Error('size');
      const texts = await Promise.all(files.map(f=>f.text()));
      if (type === 'book') {
        switchEdition(checkedEdition(texts,bundled));
      } else {
        const questions = questionRows(texts[0]), next = [];
        for (const q of questions) {
          next.push({q,r:ask(q.question_text)});
          if (next.length % 5 === 0) {
            $('fileState').textContent = next.length+' / '+questions.length;
            await new Promise(resolve => setTimeout(resolve,0));
          }
        }
        clearBatch();
        results = next;
        showBatch();
      }
    } catch { fileStatus(type+'Invalid'); }
    finally { lock(false); }
  };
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
  renderQueue(); renderSync(); renderResult(); renderAbout(); showBatch(); if (!busy) fileStatus(state);
}
$('lang').addEventListener('change', () => { lang = $('lang').value;
  try { localStorage.setItem('lang', lang); } catch { notify('storage'); }
  applyLang(); });
$('day').value = defaultDay();
applyLang();
