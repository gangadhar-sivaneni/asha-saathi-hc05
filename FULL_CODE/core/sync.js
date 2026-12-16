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
    return u.protocol === 'https:' && u.hostname.endsWith('.supabase.co') && u.pathname === '/' &&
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
  expires: now + (b.expires_in ?? 3600) * 1000, email: b.user?.email ?? '' });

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
