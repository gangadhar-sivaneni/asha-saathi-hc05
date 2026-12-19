import test from 'node:test';
import assert from 'node:assert/strict';
import { syncEnabled, signIn, signUp, upload, SyncError } from '../core/sync.js';

const cfg = { url: 'https://abcd.supabase.co', anonKey: 'x'.repeat(40) };
const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
const spy = (...replies) => { const calls = []; const fn = async (url, init) => { calls.push({ url, init }); return replies.shift(); }; fn.calls = calls; return fn; };
const token = { access_token: 'A', refresh_token: 'R', expires_in: 3600, user: { email: 'w@example.org' } };

test('sync only accepts an https *.supabase.co project with a key', () => {
  assert.equal(syncEnabled(cfg), true);
  for (const bad of [null, {}, { ...cfg, url: 'http://abcd.supabase.co' }, { ...cfg, url: 'https://evil.example.com' },
    { ...cfg, url: 'https://abcd.supabase.co.evil.com' }, { ...cfg, url: 'https://abcd.supabase.co/x' }, { ...cfg, anonKey: 'short' }])
    assert.equal(syncEnabled(bad), false, JSON.stringify(bad));
});

test('signIn posts the password grant and builds a session', async () => {
  const f = spy(reply(200, token));
  const s = await signIn(cfg, f, 'w@example.org', 'secret1', 1000);
  assert.equal(f.calls[0].url, 'https://abcd.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(f.calls[0].init.headers.apikey, cfg.anonKey);
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { email: 'w@example.org', password: 'secret1' });
  assert.deepEqual(s, { access: 'A', refresh: 'R', expires: 1000 + 3600000, email: 'w@example.org' });
});

test('signUp returns null while the email still needs confirming', async () => {
  assert.equal(await signUp(cfg, spy(reply(200, { id: 'u', email: 'w@example.org' })), 'w@example.org', 'secret1'), null);
  assert.equal((await signUp(cfg, spy(reply(200, token)), 'w@example.org', 'secret1', 0)).access, 'A');
});

test('errors are classified: network, auth, server', async () => {
  const code = p => p.then(() => 'ok', e => (assert.ok(e instanceof SyncError), e.code));
  assert.equal(await code(signIn(cfg, async () => { throw new TypeError('offline'); }, 'a', 'b')), 'network');
  assert.equal(await code(signIn(cfg, spy(reply(400, { error: 'invalid_grant' })), 'a', 'b')), 'auth');
  assert.equal(await code(signIn(cfg, spy(reply(500)), 'a', 'b')), 'server');
});

const rec = { id: '11111111-1111-4111-8111-111111111111', time: '2026-10-26T05:00:00.000Z', source: 'sample', kind: 'visit_done',
  member_id: 'M-1', item: 'ANC-2', village: 'V', detail: '2026-10-20', visitKey: 'local-only', extra: 'dropped' };

test('upload sends only the table columns, idempotently, with the user token', async () => {
  const f = spy(reply(201));
  const out = await upload(cfg, f, { access: 'A', refresh: 'R', expires: 10 ** 12, email: '' }, [rec], 0);
  assert.equal(out.count, 1);
  const c = f.calls[0];
  assert.equal(c.url, 'https://abcd.supabase.co/rest/v1/field_records?on_conflict=id');
  assert.equal(c.init.headers.Authorization, 'Bearer A');
  assert.match(c.init.headers.Prefer, /ignore-duplicates/);
  const row = JSON.parse(c.init.body)[0];
  assert.deepEqual(Object.keys(row).sort(), ['detail', 'id', 'item', 'kind', 'member_id', 'source', 'time', 'village']);
});

test('upload refreshes an expiring token first and hands back the new session', async () => {
  const f = spy(reply(200, { ...token, access_token: 'A2' }), reply(201));
  const out = await upload(cfg, f, { access: 'A', refresh: 'R', expires: 5000, email: 'w@example.org' }, [rec], 4000);
  assert.match(f.calls[0].url, /grant_type=refresh_token/);
  assert.equal(f.calls[1].init.headers.Authorization, 'Bearer A2');
  assert.equal(out.session.access, 'A2');
});

test('upload with nothing queued makes no request; a 401 from the table means sign in again', async () => {
  const f = spy();
  assert.equal((await upload(cfg, f, { expires: 0 }, [])).count, 0);
  assert.equal(f.calls.length, 0);
  await assert.rejects(upload(cfg, spy(reply(401)), { access: 'A', expires: 10 ** 12 }, [rec], 0), { code: 'auth' });
  await assert.rejects(upload(cfg, spy(reply(400)), { access: 'A', expires: 10 ** 12 }, [rec], 0), { code: 'server' });
});

test('downloadAll pages through every row of this user; latestRegister asks for the newest backup only', async () => {
  const { downloadAll, latestRegister } = await import('../core/sync.js');
  const page = n => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  const f = spy(reply(200, page(500)), reply(200, page(3)));
  const rows = await downloadAll(cfg, f, { uid: 'u1', access: 'A' });
  assert.equal(rows.length, 503);
  assert.match(f.calls[0].url, /user_id=eq\.u1/); assert.match(f.calls[1].url, /offset=500/);
  assert.equal(f.calls[0].init.headers.Authorization, 'Bearer A');
  const g = spy(reply(200, [{ time: 't', item: '3 members', detail: 'member_id,dob\n' }]));
  assert.equal((await latestRegister(cfg, g, { uid: 'u1', access: 'A' })).item, '3 members');
  assert.match(g.calls[0].url, /kind=eq\.register_backup/); assert.match(g.calls[0].url, /limit=1/);
  assert.equal(await latestRegister(cfg, spy(reply(200, [])), { uid: 'u1', access: 'A' }), null);
});
