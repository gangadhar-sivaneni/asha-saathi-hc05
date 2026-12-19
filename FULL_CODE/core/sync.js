// Optional cloud sync (Supabase). Plain fetch against the Supabase Auth and REST endpoints: no SDK, no dependency.
// Everything here is inert unless the build ships a sync-config.json. The core app never calls it.
// `fetchFn` is injected so Node tests can run without a network.

export class SyncError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

// Only an https Supabase project URL (<project>.supabase.co) is accepted, so a bad config can never send records elsewhere.
export function syncEnabled(cfg) {
  try {
    const u = new URL(cfg?.url);
    return u.protocol === 'https:' && /^[a-z0-9-]+\.supabase\.co$/.test(u.hostname) && !u.username && !u.password && !u.port && !u.search && !u.hash && u.pathname === '/' &&
      typeof cfg.anonKey === 'string' && cfg.anonKey.length > 20;
  } catch { return false; }
}

async function call(cfg, fetchFn, path, init) {
  let res;
  try {
    res = await fetchFn(new URL(path, cfg.url).href, {
      ...init, headers: { apikey: cfg.anonKey, 'Content-Type': 'application/json', ...init.headers },
    });
  } catch { throw new SyncError('network'); }
  const body = await res.json().catch(() => ({}));
  const authFailure = path.startsWith('/auth/') ? [400, 401, 403, 422] : [401, 403];
  if (!res.ok) throw new SyncError(authFailure.includes(res.status) ? 'auth' : 'server', res.status);
  return body;
}

const toSession = (b, now) => ({ access: b.access_token, refresh: b.refresh_token,
  expires: now + (b.expires_in ?? 3600) * 1000, email: b.user?.email ?? '', ...(b.user?.id ? {uid:b.user.id} : {}) });

export async function signIn(cfg, fetchFn, email, password, now = Date.now()) {
  const b = await call(cfg, fetchFn, '/auth/v1/token?grant_type=password',
    { method: 'POST', body: JSON.stringify({ email, password }) });
  return toSession(b, now);
}

// Returns a session, or null when the project wants the email confirmed first.
export async function signUp(cfg, fetchFn, email, password, now = Date.now()) {
  const b = await call(cfg, fetchFn, '/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) });
  return b.access_token ? toSession(b, now) : null;
}

export async function refresh(cfg, fetchFn, session, now = Date.now()) {
  const b = await call(cfg, fetchFn, '/auth/v1/token?grant_type=refresh_token',
    { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh }) });
  return toSession(b, now);
}

const COLS = ['id', 'time', 'source', 'kind', 'member_id', 'item', 'village', 'detail'];

// Idempotent: the row id is generated on the phone, and duplicates are ignored by the server,
// so a retry after a dropped connection can never create a second copy.
// Returns { session, count } (session may be a refreshed one the caller must store).
export async function upload(cfg, fetchFn, session, records, now = Date.now()) {
  if (!records.length) return { session, count: 0 };
  let s = session;
  if (s.expires - now < 60000) s = await refresh(cfg, fetchFn, s, now);
  const rows = records.map(r => Object.fromEntries(COLS.map(k => [k, String(r[k] ?? '')])));
  await call(cfg, fetchFn, '/rest/v1/field_records?on_conflict=id', {
    method: 'POST', body: JSON.stringify(rows),
    headers: { Authorization: 'Bearer ' + s.access, Prefer: 'resolution=ignore-duplicates,return=minimal' },
  });
  return { session: s, count: rows.length };
}

// Both external browser flows exchange one short-lived code on the initiating device.
const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export async function digest(text) {
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));
}
export async function beginAuth(cfg, fetchFn, redirect, email = '') {
  if (!syncEnabled(cfg)) throw new SyncError('config');
  const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = await digest(verifier);
  const flow = {verifier, redirect, recovery:!!email, started:Date.now()};
  const params = new URLSearchParams({redirect_to:redirect});
  if (email) {
    await call(cfg,fetchFn,'/auth/v1/recover?'+params,{method:'POST',
      body:JSON.stringify({email,code_challenge:challenge,code_challenge_method:'s256'})});
    return {flow};
  }
  const settings = await call(cfg,fetchFn,'/auth/v1/settings',{method:'GET'});
  if (!settings.external?.google) throw new SyncError('googleOff');
  params.set('provider','google');
  params.set('code_challenge',challenge);
  params.set('code_challenge_method','s256');
  return {flow,url:new URL('/auth/v1/authorize?'+params,cfg.url).href};
}
export async function completeAuth(cfg,fetchFn,flow,callback) {
  const url = new URL(callback);
  const code = url.searchParams.get('code');
  url.search = url.hash = '';
  if (!code || !flow?.verifier || url.href !== flow.redirect || Date.now()-flow.started>3600000)
    throw new SyncError('auth');
  return toSession(await call(cfg,fetchFn,'/auth/v1/token?grant_type=pkce',{
    method:'POST',body:JSON.stringify({auth_code:code,code_verifier:flow.verifier})
  }),Date.now());
}
export function updatePassword(cfg,fetchFn,s,password) {
  return call(cfg,fetchFn,'/auth/v1/user',{method:'PUT',headers:{Authorization:'Bearer '+s.access},body:JSON.stringify({password})});
}
export function logout(cfg,fetchFn,s) {
  return call(cfg,fetchFn,'/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+s.access}});
}

export const progressKey = r => JSON.stringify([r.source,r.member_id,r.item,r.detail]);
export function mergeProgress(existing, rows) {
  const next = {...existing};
  for (const row of rows) {
    if (!['visit_done','visit_undone'].includes(row.kind) || !Number.isFinite(Date.parse(row.time))) continue;
    const key = progressKey(row), prior = next[key];
    const delta = prior ? Date.parse(row.time)-Date.parse(prior.time) : 1;
    if (delta>0 || (delta===0 && row.id>prior.id)) next[key] = row;
  }
  return next;
}
export async function downloadProgress(cfg,fetchFn,s,source) {
  const rows = [];
  if (!source || !s.uid) return rows;
  const params = new URLSearchParams({select:'id,time,source,kind,member_id,item,detail,user_id',
    user_id:'eq.'+s.uid,source:'eq.'+source,kind:'in.(visit_done,visit_undone)',order:'time.asc,id.asc',limit:'250'});
  for (;;) {
    params.set('offset',String(rows.length));
    const part = await call(cfg,fetchFn,'/rest/v1/field_records?'+params,
      {method:'GET',headers:{Authorization:'Bearer '+s.access},cache:'no-store'});
    if (!Array.isArray(part) || part.some(r=>r.user_id!==s.uid || r.source!==source)) throw new SyncError('server');
    rows.push(...part);
    if (part.length<250) return rows;
  }
}

// Everything this account has synced (all registers), newest last, for "Download my synced data".
export async function downloadAll(cfg, fetchFn, s) {
  const rows = [];
  if (!s?.uid) return rows;
  const params = new URLSearchParams({ select: 'id,time,source,kind,member_id,item,village,detail', user_id: 'eq.' + s.uid, order: 'time.asc,id.asc', limit: '500' });
  for (;;) {
    params.set('offset', String(rows.length));
    const part = await call(cfg, fetchFn, '/rest/v1/field_records?' + params, { method: 'GET', headers: { Authorization: 'Bearer ' + s.access }, cache: 'no-store' });
    if (!Array.isArray(part)) throw new SyncError('server');
    rows.push(...part);
    if (part.length < 500) return rows;
  }
}
// The newest register backup of this account (kind "register_backup": the CSV is kept in detail), or null.
export async function latestRegister(cfg, fetchFn, s) {
  const params = new URLSearchParams({ select: 'time,item,detail', user_id: 'eq.' + s.uid, kind: 'eq.register_backup', order: 'time.desc', limit: '1' });
  const part = await call(cfg, fetchFn, '/rest/v1/field_records?' + params, { method: 'GET', headers: { Authorization: 'Bearer ' + s.access }, cache: 'no-store' });
  return Array.isArray(part) && part[0]?.detail ? part[0] : null;
}
