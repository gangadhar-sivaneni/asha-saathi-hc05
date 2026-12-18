// End-to-end check of the real app in headless Edge or Chrome, driven like a user. No dependencies.
//   npm run build:app && npm run e2e            (add --shots <dir> to save screenshots)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { CODE, opt, packDir } from '../../scripts/lib.js';

const www = join(CODE, 'app', 'www'), work = mkdtempSync(join(tmpdir(), 'asha-e2e-')), shots = opt('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((q, r) => {
  const p = join(www, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
  // Accounts are switched off here, so no test can ever reach a real project.
  if (p.endsWith('sync-config.json') || !existsSync(p)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`, port = 9400 + (process.pid % 500);
const browser = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(work, 'profile')}`, '--lang=en-US', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(300); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`,{signal:AbortSignal.timeout(1500)})).json()).find(x => x.type === 'page'); } catch { /* starting */ } }
if(!target) { browser.kill(); server.close(); throw Error('Browser debugging endpoint did not start'); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Browser websocket open timed out')),8000);ws.onopen=()=>{clearTimeout(timeout);resolve();};ws.onerror=()=>{clearTimeout(timeout);reject(Error('Browser websocket failed'));};});
let seq = 0;
const waiting = new Map(), problems = [], outside = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map(a => a.value).join(' '));
  if (m.method === 'Network.requestWillBeSent' && !m.params.request.url.startsWith(url) && !/^(data|blob|about):/.test(m.params.request.url)) outside.push(m.params.request.url);
};
const cdp = (method, params = {}) => new Promise((ok, no) => { const id=++seq,timer=setTimeout(()=>{waiting.delete(id);no(Error(method+' timed out'));},20000);waiting.set(id,m=>{clearTimeout(timer);m.error?no(Error(method+': '+m.error.message)):ok(m.result);});ws.send(JSON.stringify({id,method,params})); });
const js = async code => {
  const r = await cdp('Runtime.evaluate', { expression: `(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];${code}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw Error((r.exceptionDetails.exception?.description ?? '').split('\n')[0] + ' in: ' + code.slice(0, 120));
  return r.result.value;
};
const until = async (code, what = code, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (await js(`return !!(${code})`)) return; await sleep(100); } throw Error('timed out waiting for ' + what); };
// A real tap: scroll to the element, wait until it stops moving (sheets slide in), make sure nothing covers it, press and release the pointer there.
const tap = async (sel, nth = 0, again = true) => {
  const at = await js(`const e=$$(${JSON.stringify(sel)})[${nth}];if(!e)return null;e.scrollIntoView({block:'center',inline:'center'});let b=e.getBoundingClientRect();for(let i=0,still=0;i<60&&still<2;i++){await new Promise(r=>setTimeout(r,30));const n=e.getBoundingClientRect();still=n.x===b.x&&n.y===b.y?still+1:0;b=n}const x=b.x+b.width/2,y=b.y+b.height/2,top=document.elementFromPoint(x,y);return {x,y,w:b.width,h:b.height,hit:!!top&&(e===top||e.contains(top)||top.contains(e)),top:top?.outerHTML.slice(0,80)}`);
  if (!at || !at.w) throw Error('not visible: ' + sel);
  // Nothing found at the point usually means the page was still scrolling; measure once more before failing.
  if (!at.hit && again) { await sleep(400); return tap(sel, nth, false); }
  if (!at.hit) throw Error(`covered: ${sel} by ${at.top}`);
  for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await sleep(80);
};
const type = text => cdp('Input.insertText', { text });
const key = async (k, code, mods = 0) => { for (const t of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type: t, key: k, code: k, windowsVirtualKeyCode: code, modifiers: mods, ...(t === 'keyDown' && k === 'Enter' && { text: '\r' }) }); };
const give = async (sel, ...files) => {
  const { root } = await cdp('DOM.getDocument'), { nodeId } = await cdp('DOM.querySelector', { nodeId: root.nodeId, selector: sel });
  await cdp('DOM.setFileInputFiles', { nodeId, files });
};
const size = (width, height, mobile = true) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
const open = async () => { await cdp('Page.navigate', { url }); await until(`$('nav [data-tab=ask] span')?.textContent`, 'app start'); await sleep(700); };
const tab = name => tap(`[data-tab=${name}]`);
const ask = async q => { await tab('ask'); await js(`$('#q').value=''`); await tap('#q'); await type(q); await tap('#askForm [type=submit]'); await until(`$('.card')`); return js(`const c=$('.card');return {type:c.className.replace('card ',''),text:c.innerText,ids:[...c.querySelectorAll('summary b')].map(b=>b.textContent),calls:[...c.querySelectorAll('.calls a')].map(a=>a.getAttribute('href'))}`); };
const shot = async name => { if (shots) writeFileSync(join(shots, name + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64')); };
const file = (name, text) => { const p = join(work, name); writeFileSync(p, text); return p; };

const results = [];
const check = async (name, fn) => {
  if(process.argv.includes('--layout-only')&&!name.startsWith('nothing overflows'))return;
  const before = problems.length;
  const limit = new Promise((_, no) => setTimeout(() => no(Error('took longer than 90 s')), 90000).unref());
  try { await Promise.race([fn(), limit]); if (problems.length > before) throw Error('page error: ' + problems.slice(before).join(' | ')); results.push(true); console.log('  ok   ' + name); }
  catch (e) { results.push(false); console.log('  FAIL ' + name + '\n       ' + e.message + problems.slice(before).map(p => '\n       page error: ' + p).join('')); await js(`$$('dialog[open]').forEach(d=>d.close())`).catch(() => {}); }
};
const same = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const yes = (v, what) => { if (!v) throw Error(what); };

const protocols = join(packDir(), 'data', 'protocols'), official = readdirSync(protocols).filter(f => f.endsWith('.md')).map(f => join(protocols, f)), source = part => readFileSync(join(protocols, readdirSync(protocols).find(f => f.includes(part))), 'utf8');
const register = join(packDir(), 'data', 'household_register.csv');
const eye = file('eye care.txt', 'Eye care for school children\n\n1. Vision screening\nSchool children should have a vision screening once every year. Refer a child who cannot read the 6/9 line.\n\n2. Danger signs - refer immediately\n- Sudden loss of vision\n- Chemical splash in the eye\n');
const accept = async () => { await until(`$('#sheet[open] .review')`, 'review sheet'); await tap('#sheet .btn:not(.ghost)'); await until(`!$('#sheet[open]')`); await sleep(200); };
const LANGS = ['en', 'hi', 'te', 'hinglish', 'tenglish'];

try {
  for (const d of ['Page', 'Runtime', 'Network', 'DOM']) await cdp(d + '.enable');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  // A busy headless browser may draw no frames, so a sliding sheet would never arrive. The app honours this setting.
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await size(360, 728);
  await open();
  await cdp('Emulation.setScrollbarsHidden', { hidden: true });
  await shot('start');

  console.log('First launch');
  await check('the default protocol book is loaded; no household row or test answer is in the app', async () => {
    const all = readdirSync(www, { recursive: true }).filter(f => /\.(json|js|html|css)$/.test(f)).map(f => readFileSync(join(www, f), 'utf8')).join('\n');
    yes(!all.includes('Manoj Paswan') && !/"question_id":"Q-/.test(all), 'household or question');
    same(await js(`return [$('.setup').hidden,$$('#topicTiles button').length,$('#bookCount').textContent]`), [true, 6, '107 sections']);
    same((await ask('3rd ANC kab hota hai?')).ids[0], 'ANC-1.2');
    await tab('book'); same(await js(`return [$$('.chapter').length,$('#restoreDefault').hidden,!!$('[data-add]')]`), [9, true, true]);
  });
  await check('delete all: setup screen; danger signs still caught; other questions ask for protocols', async () => {
    await tap('#removeAll'); await until(`$('#sheet[open]')`); await tap('#sheet .btn.danger'); await sleep(300);
    await tab('ask'); same(await js(`return [!$('.setup').hidden,$('.examples').hidden,$('#homeBook').hidden]`), [true, true, true]); await shot('start');
    const r = await ask('BP 150/100, 32 hafte pregnant'); same([r.type, r.calls.length, r.ids], ['escalate', 2, []]); await shot('start-danger');
    same((await ask('3rd ANC kab hota hai?')).type, 'empty'); await shot('start-ask');
    await open(); yes(await js(`return !$('.setup').hidden`), 'an empty book must stay empty after a restart');
  });
  await check('restore the default book from the setup screen', async () => { await tap('.setup [data-restore]'); await until(`$('#sheet[open]')`); await tap('#sheet .btn:not(.ghost)'); await sleep(400); same(await js(`return [$('.setup').hidden,$('#bookCount').textContent]`), [true, '107 sections']); same((await ask('3rd ANC kab hota hai?')).ids[0], 'ANC-1.2'); });
  await check('upload all nine official files together: same book', async () => { await tab('book'); await give('#bookFile', ...official.slice().reverse()); await until(`$('#sheet[open] .review')`, 'review'); same(await js(`return [$$('.review li').length,$$('.review .alert').length]`), [9, 0]); await shot('review-nine'); await tap('#sheet .btn:not(.ghost)'); await until(`!$('#sheet[open]')`); await sleep(400); same(await js(`return [$$('.chapter').length,$('#bookCount').textContent]`), [9, '107 sections']); });
  await check('the book is still there after a restart', async () => { await open(); same(await js(`return $('#bookCount').textContent`), '107 sections'); });
  await tab('ask');
  await js(`document.querySelector('main').scrollTop=0`);
  await shot('home');

  console.log('Ask');
  await check('danger sign: red card, call buttons, section', async () => { const r = await ask('BP 150/100, 32 hafte pregnant'); same(r.type, 'escalate'); same(r.calls, ['tel:108', 'tel:102']); yes(r.ids.includes('ESC-2.3'), r.ids); await shot('danger'); });
  await check('normal answer is quoted with its section, which opens', async () => { const r = await ask('3rd ANC kab hota hai?'); same([r.type, r.ids[0]], ['answer', 'ANC-1.2']); yes(/28 and 34 weeks/.test(r.text), r.text); await tap('.card summary'); yes(await js(`return $('.card details').open&&$('.card table')`.replace('return ', 'return !!(') + ')'), 'table'); await shot('answer'); });
  await check('medicine dose is refused, not escalated', async () => { const r = await ask('Paracetamol dose kitna du?'); same(r.type, 'refused'); same(r.calls, []); });
  await check('normal BP in pregnancy is not an alarm', async () => { same((await ask('7 mahine pregnant, BP 118/76, sab theek hai, agli jaanch kab?')).type, 'answer'); });
  await check('Enter submits, Shift+Enter adds a line, empty does nothing', async () => {
    await js(`$('#q').value='';$('#q').dispatchEvent(new Event('input'))`); await tap('#q'); await key('Enter', 13); yes(!(await js(`return !!$('.card')`)), 'empty question answered');
    await type('BCG kab'); await key('Enter', 13, 8); await type('lagta hai?'); yes(await js(`return $('#q').value.includes('\\n')`), 'no new line'); await key('Enter', 13); await until(`$('.card')`); });
  await check('editing the question clears the old result', async () => { await tap('#q'); await type(' x'); yes(!(await js(`return !!$('.card')`)), 'old card stays'); });
  await check('typed HTML is shown as text only', async () => { await ask('<img src=x onerror=window.bad=1> bukhar'); yes(!(await js(`return window.bad||!!$('.card img')`)), 'injected'); });
  await check('very long, emoji and symbol questions do not break', async () => { for (const q of ['bukhar '.repeat(400), '🤒🤒', '???', '1234567890', 'a']) await ask(q); });
  await check('examples fill the box; topic tile and danger tile open the book', async () => { await tab('ask'); await tap('.examples button', 1); yes((await js(`return $('#q').value`)).includes('150/100'), 'example'); await tap('#topicTiles button', 1); same(await js(`return [document.body.dataset.page,$('#topic').value]`), ['book', 'IMM']); await tab('ask'); await tap('#dangerBook'); same(await js(`return $('#topic').value`), 'ESC'); });

  console.log('Languages and pickers');
  await check('each language: every visible label is translated, choice survives restart', async () => {
    for (const l of LANGS) { await tap('#lang+button'); await until(`$('#sheet[open]')`); await tap(`.options button`, LANGS.indexOf(l)); same(await js(`return $('#lang').value`), l);
      const bad = await js(`const S=await (await fetch('strings.json')).json(),keys=new Set(Object.keys(S.en).filter(k=>/[_A-Z]/.test(k)));return $$('[data-t]').filter(e=>!e.textContent.trim()||keys.has(e.textContent)).map(e=>e.dataset.t)`); same(bad, [], l); if (l === 'hi') { await tab('ask'); await shot('hindi'); } }
    await open(); same(await js(`return $('#lang').value`), 'tenglish'); await js(`$('#lang').value='en';$('#lang').dispatchEvent(new Event('change'))`); });
  await check('Back closes a sheet, then returns to Ask, then leaves', async () => { await tab('book'); await tap('#lang+button'); same(await js(`return [onBack(),!!$('#sheet[open]'),onBack(),document.body.dataset.page,onBack()]`), [true, false, true, 'ask', false]); });

  console.log('Protocol library');
  await check('all 107 sections open; search finds by word and code', async () => { await tab('book'); same(await js(`let n=0;for(const d of $$('.chapter')){d.open=true;for(const l of d.querySelectorAll('.leaf')){l.open=true;await new Promise(r=>setTimeout(r));if(l.querySelector('.source')?.textContent.trim())n++}}return n`), 107); await tap('#lookup'); await type('ANC-1.2'); same(await js(`return $$('.leaf').length`), 1); await js(`$('#lookup').value='zinc';$('#lookup').dispatchEvent(new Event('input'))`); yes(await js(`return $$('.leaf').length`) > 0, 'zinc'); await tap('#bookReset'); });
  await check('cancelling the review changes nothing', async () => { await tab('book'); await give('#bookFile', eye); await until(`$('#sheet[open] .review')`); await shot('review'); await tap('#sheet .btn.ghost'); await sleep(200); same(await js(`return [$$('.chapter').length,localStorage.getItem('hc18:library').includes('EYE')]`), [9, false]); });
  await check('add a new protocol: listed, answered in Hinglish, danger sign works', async () => { await give('#bookFile', eye); await accept(); same(await js(`return [$$('.chapter').length,$('#bookMsg').hidden]`), [10, false]); await shot('book-added');
    const r = await ask('school ke bachchon ki aankh ki jaanch saal me kitni baar?'); same([r.type, r.ids[0]], ['answer', 'EYE-1.1']); same((await ask('bachche ki aankh me chemical splash ho gaya')).type, 'escalate'); });
  await check('it is still there after a restart', async () => { await open(); same((await ask('school ke bachchon ki aankh ki jaanch saal me kitni baar?')).ids[0], 'EYE-1.1'); });
  await check('changed danger limit: shown in the review, then used', async () => { await tab('book'); await give('#bookFile', file('esc.md', source('ESC').replaceAll('140/90', '150/100'))); await until(`$('#sheet[open] .review')`); const t = await js(`return $('.review').innerText`); yes(/140 → 150/.test(t) && /90 → 100/.test(t), t); await accept();
    yes((await ask('BP 142/92, 32 hafte pregnant')).type !== 'escalate', '142/92 escalated'); const r = await ask('BP 152/92, 32 hafte pregnant'); same(r.type, 'escalate'); yes(r.text.includes('150/100') && !r.text.includes('140/90'), r.text); });
  await check('adding the original danger document again brings its limit back', async () => { await tab('book'); await give('#bookFile', join(protocols, readdirSync(protocols).find(f => f.includes('ESC')))); await accept(); same((await ask('BP 142/92, 32 hafte pregnant')).type, 'escalate'); });
  await check('delete the added protocol', async () => { await tab('book'); await js(`$('.chapter.EYE').open=true`); await tap('.chapter.EYE .docActions .danger'); await until(`$('#sheet[open]')`); await shot('delete'); await tap('#sheet .btn.danger'); await sleep(300); same(await js(`return $$('.chapter').length`), 9); yes(!(await ask('school ke bachchon ki aankh ki jaanch saal me kitni baar?')).ids.includes('EYE-1.1'), 'still answers'); });
  await check('delete one, then all; danger checks stay; add everything again', async () => { await tab('book'); await js(`$('.chapter.IMM').open=true`); await tap('.chapter.IMM .docActions .danger'); await until(`$('#sheet[open]')`); await tap('#sheet .btn.danger'); await sleep(300); await tab('ask'); same(await js(`return $$('#topicTiles button').length`), 5); yes(!(await ask('BCG kab lagta hai?')).ids.some(i => i.startsWith('IMM')), 'IMM cited'); await tab('book'); await tap('#removeAll'); await until(`$('#sheet[open]')`); await tap('#sheet .btn.danger'); await sleep(300); same(await js(`return [$$('.chapter').length,JSON.parse(localStorage.getItem('hc18:library')).docs,$('#removeAll').hidden,$('#restoreDefault').hidden]`), [0, {}, true, false]); const r = await ask('BP 150/100, 32 hafte pregnant'); same([r.type, r.ids], ['escalate', []]); await give('#bookFile', ...official); await accept(); same(await js(`return $$('#topicTiles button').length`), 6); });
  await check('unusable files are refused with a message', async () => { await tab('book'); for (const [n, t] of [['empty.md', ''], ['bin.txt', 'PK\0\0abc'], ['twice.md', '### ANC-1.1 A\nx\n### ANC-1.1 B\ny']]) { await give('#bookFile', file(n, t)); await until(`$('#bookMsg').classList.contains('error')`, n); same(await js(`return [$$('.chapter').length,!!$('#sheet[open]')]`), [9, false], n); } });
  await check('damaged saved data does not stop the app', async () => { for (const v of ['{bad', '5', '{"docs":{"EYE":{"sections":5}}}']) { await js(`localStorage.setItem('hc18:library',${JSON.stringify(v)})`); await open(); yes(await js(`return $$('.chapter').length===9||!$('.setup').hidden`), v); } await give('#bookFile', ...official); await accept(); same((await ask('3rd ANC kab hota hai?')).ids[0], 'ANC-1.2'); });

  console.log('Visits');
  const day = d => js(`$('#day').value='${d}';$('#day').dispatchEvent(new Event('change'))`);
  await check('opens without an account; a wrong file is explained', async () => { await tab('visits'); await give('#regFile', file('bad.csv', 'name,age\nA,3')); await until(`$('#regMsg').textContent`); yes(!(await js(`return $$('.visit').length`)), 'rows from bad file'); });
  await check('register loads; 346 visits on 26 Oct 2026, priority first', async () => { await give('#regFile', register); await until(`$$('.visit').length`); await day('2026-10-26'); await until(`$$('.visit').length===346`); same(await js(`return [$$('.visit').length,$('.visit').classList.contains('p1')]`), [346, true]); await shot('visits'); });
  await check('calendar sheet picks a day', async () => { await tap('#day+button'); await until(`$('#sheet[open] .days')`); await tap('.month .next'); await tap('.days button', 9); same(await js(`return $('#day').value`), '2026-11-10'); await day('2026-10-26'); });
  await check('tapping a field name opens the same sheet, not the system picker', async () => { for (const n of [0, 1, 2]) { await tap('#filters .row label > span:first-child', n); await until(`$('#sheet[open]')`, 'sheet ' + n); await js(`onBack()`); } });
  await check('village, worker, search and tile filters, then clear', async () => { await tap('#village+button'); await tap('.options button', 1); const v = await js(`return $('#village').value`); yes(await js(`return $$('.identity').every(e=>e.textContent.startsWith(${JSON.stringify('')}+$('#village').value))`), v); await tap('#visitReset'); await tap('#worker+button'); await tap('.options button', 1); yes(await js(`return $$('.visit').length<346`), 'worker'); await tap('#visitReset'); await tap('#search'); await type('zzzz'); yes(await js(`return !$('#empty').hidden`), 'empty message'); await tap('#visitReset'); await tap('#tiles button'); same(await js(`return $$('.visit:not(.p1)').length`), 0); await tap('#visitReset'); await until(`$$('.visit').length===346`); same(await js(`return $$('.visit').length`), 346); });
  await check('tick, filter, undo; progress survives restart', async () => { await tap('.visit'); await tap('.visit', 1); await tap('#completion [data-mode=visited]'); same(await js(`return $$('.visit').length`), 2); await tap('.visit'); same(await js(`return $$('.visit').length`), 1); await open(); await tab('visits'); await day('2026-10-26'); same(await js(`return $$('.visit input:checked').length`), 1); });
  await check('changed visit rules in the protocol change the list', async () => { await tab('book'); await give('#bookFile', file('vis.md', source('VIS').replace('| followup_interval_days | 30 |', '| followup_interval_days | 60 |'))); await accept(); await tab('visits'); await day('2026-10-26'); await until(`$$('.visit').length===Number($('#visitSummary').textContent.match(/[0-9]+/)?.[0])`); yes(await js(`return $$('.visit').length`) !== 346, 'same list'); await tab('book'); await give('#bookFile', join(protocols, readdirSync(protocols).find(f => f.includes('VIS')))); await accept(); await tab('visits'); await day('2026-10-26'); await until(`$$('.visit').length===346`); same(await js(`return $$('.visit').length`), 346); });
  await check('danger alerts and visits wait in the queue; remove register', async () => { yes(/\d/.test(await js(`return $('#queueText').textContent`)), 'queue'); await js(`$('.data').open=true`); await tap('#regReset'); await until(`$('#sheet[open]')`); await tap('#sheet .btn:not(.ghost)'); await sleep(200); same(await js(`return $$('.visit').length`), 0); });

  console.log('Connect');
  await check('guest emergency options and training never require cloud or submit requests', async () => {
    await tab('connect');
    yes(await js(`return $('#connect').innerText.includes('Call 112') && $('#connect').innerText.includes('Sign in')`),'guest controls');
    await js(`[...$('#connect').querySelectorAll('button')].find(b=>b.textContent==='Training').click()`);
    await js(`[...$('#connect').querySelectorAll('button')].find(b=>b.textContent==='ESCALATE').click()`);
    yes(await js(`return $('#connect').innerText.includes('Correct training choice')`),'training result');
    yes(await js(`return $('#connect').innerText.includes('Training progress: 1 / 3')`),'guest training progress');
    same(outside,[]);
    await tab('ask');
  });
  console.log('Other');
  await check('question CSV runs and opens a result', async () => { await tab('about'); await js(`$('.inputs').open=true`); await give('#batchFile', file('q.csv', 'question_id,question_text\nQ1,BCG kab lagta hai?\nQ2,pregnant ko jhatke aa rahe hain\n')); await until(`$$('#batchList button').length===2`); await tap('#batchList button', 1); same(await js(`return [document.body.dataset.page,$('.card').classList.contains('escalate')]`), ['ask', true]); });
  await check('the 200 test questions give the same answers in the app as in submission/', async () => {
    const kind = r => (r.escalate ? 'ESCALATE' : r.refused ? 'REFUSED' : 'ANSWER');
    const want = readFileSync(join(CODE, '..', 'submission', 'H5_answers.jsonl'), 'utf8').trim().split('\n').slice(0, 200).map(l => JSON.parse(l)).map(r => [r.question_id, kind(r), r.cited_section_ids.join(', ')].join(' ')); // the 200 test answers come first, then the 40 dev answers
    await tab('about');
    await js(`$('.inputs').open=true`);
    await give('#batchFile', join(packDir(), 'data', 'questions_test.csv'));
    await until(`$$('#batchList button').length===200`, '200 results', 60000);
    const got = await js(`const S=(await (await fetch('strings.json')).json()).en,k=Object.fromEntries(['ESCALATE','REFUSED','ANSWER'].map(x=>[S['head_'+x],x]));return $$('#batchList button strong').map(e=>{const [id,head,ids]=e.textContent.split(' · ');return [id,k[head],ids].join(' ')})`);
    const bad = want.filter((w, i) => w !== got[i]);
    if (bad.length) throw Error(bad.length + ' differ, first: ' + bad[0]);
  });
  await check('no training or fictional-data wording anywhere', async () => { const s = readFileSync(join(www, 'strings.json'), 'utf8') + readFileSync(join(www, 'index.html'), 'utf8'); yes(!/fiction|training only|fake data|kalpanik|kalpita|काल्पनिक|కల్పిత/i.test(s), 'found'); });
  await check('works offline after start, and no request ever left the app', async () => { await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); same((await ask('zinc kitne din dena hai dast me?')).type, 'answer'); await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); same(outside, []); });
  await check('account screen opens, says accounts are off here, closes', async () => { await tap('#account'); await until(`$('#profile[open]')`); yes(await js(`return !$('#noService').hidden`), 'message'); await tap('#closeProfile'); same(await js(`return !!$('#profile[open]')`), false); });
  await check('nothing overflows or is cut: 5 languages, 5 widths, 5 tabs and sheets', async () => {
    await give('#regFile', register); await sleep(800); const bad = [];
    for (const [w, h] of [[320, 568], [360, 728], [412, 800], [768, 1000], [1200, 800]]) { await size(w, h, w < 700);
      for (const l of LANGS) { await js(`$('#lang').value='${l}';$('#lang').dispatchEvent(new Event('change'))`);
        for (const p of ['ask', 'visits', 'book', 'connect', 'about', 'sheet']) { await js(p === 'sheet' ? `$('#lang+button').click()` : `$('[data-tab=${p}]').click()`); await sleep(30);
          const o = await js(`const root=$('dialog[open]')||document.body;return [...root.querySelectorAll('*')].filter(e=>e.offsetParent&&!e.closest('svg,.examples,.tableWrap,.sr,option,select')&&getComputedStyle(e).display!=='inline'&&e.clientWidth&&e.scrollWidth>e.clientWidth+1&&!e.querySelector('.examples,.sr')).map(e=>e.tagName+'#'+e.id+'.'+e.className+' '+e.textContent.trim().slice(0,25)).slice(0,3)`);
          if (o.length) bad.push([w, l, p, ...o].join(' ')); if (p === 'sheet') await js(`$('#sheet').close()`); } } }
    if (bad.length) throw Error(bad.slice(0, 8).join('\n       ')); });
} finally {
  const failed = results.filter(x => !x).length;
  console.log(`\n${results.length - failed}/${results.length} end-to-end checks passed`);
  process.exitCode = failed || !results.length ? 1 : 0;
  await cdp('Browser.close').catch(() => {});
  ws.close(); server.close(); browser.kill();
  await sleep(800);
  try { rmSync(work, { recursive: true, force: true }); } catch { /* the browser may still hold its profile for a moment */ }
  process.exit();
}
