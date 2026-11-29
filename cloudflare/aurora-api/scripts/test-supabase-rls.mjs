import assert from 'node:assert/strict';

const rawOrigin = (process.env.AURORA_WORKER_URL || '').trim();
if (!rawOrigin) throw new Error('Set AURORA_WORKER_URL to the deployed Worker HTTPS origin.');
const origin = new URL(rawOrigin);
assert.equal(origin.protocol, 'https:', 'AURORA_WORKER_URL must use HTTPS');
assert.equal(origin.pathname, '/', 'AURORA_WORKER_URL must be a bare origin');
assert.equal(origin.search, '', 'AURORA_WORKER_URL must not include a query');
assert.equal(origin.hash, '', 'AURORA_WORKER_URL must not include a fragment');

const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\\/$/, '');
const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
const emailA = (process.env.AURORA_RLS_TEST_USER_EMAIL || '').trim();
const passwordA = process.env.AURORA_RLS_TEST_USER_PASSWORD || '';
const emailB = (process.env.AURORA_RLS_TEST_OTHER_EMAIL || '').trim();
const passwordB = process.env.AURORA_RLS_TEST_OTHER_PASSWORD || '';
const credentials = [emailA, passwordA, emailB, passwordB];
if (credentials.every(value => !value)) {
  console.log('Supabase RLS integration test skipped: configure the six Supabase test-login GitHub Actions secrets to enable it.');
  process.exit(0);
}
assert.ok(supabaseUrl && anonKey && emailA && passwordA && emailB && passwordB,
  'SUPABASE_URL, SUPABASE_ANON_KEY and both test-account email/password pairs are required.');
assert.notEqual(emailA.toLowerCase(), emailB.toLowerCase(), 'RLS verification requires two different test accounts.');

async function signIn(email, password, label) {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(15000),
    redirect: 'manual'
  });
  const data = await response.json().catch(() => null);
  assert.ok(response.ok && typeof data?.access_token === 'string',
    `${label} Supabase sign-in failed (HTTP ${response.status}); check the test-account credentials and Supabase Auth settings.`);
  return data.access_token;
}
const tokenA = await signIn(emailA, passwordA, 'User A');
const tokenB = await signIn(emailB, passwordB, 'User B');

async function request(path, token, method = 'GET', body, prefer) {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(new URL(path, origin), {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000), redirect: 'manual'
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { status: response.status, data, text };
}
function assertOk(result, message) {
  assert.ok(result.status >= 200 && result.status < 300,
    `${message}: HTTP ${result.status} ${String(result.text).slice(0, 240)}`);
}
const userAResult = await request('/api/auth/user', tokenA);
const userBResult = await request('/api/auth/user', tokenB);
assertOk(userAResult, 'User A authentication');
assertOk(userBResult, 'User B authentication');
const userA = userAResult.data?.user?.id;
const userB = userBResult.data?.user?.id;
assert.ok(userA && userB, 'AURORA auth endpoint must return verified user IDs.');
assert.notEqual(userA, userB, 'RLS verification requires two different Supabase users.');

const nonce = `aurora-rls-${Date.now()}`;
let rowId = '';
try {
  const inserted = await request('/api/data/aurora_rls_probe?select=id,owner_id,payload', tokenA,
    'POST', { owner_id: userA, payload: nonce }, 'return=representation');
  assertOk(inserted, 'User A insert');
  assert.ok(Array.isArray(inserted.data) && inserted.data.length === 1, 'User A must receive its inserted row.');
  rowId = inserted.data[0].id;
  assert.equal(inserted.data[0].owner_id, userA, 'Inserted row must belong to User A.');

  const ownRead = await request(`/api/data/aurora_rls_probe?select=id,owner_id,payload&id=eq.${encodeURIComponent(rowId)}`, tokenA);
  assertOk(ownRead, 'User A own-row read');
  assert.equal(ownRead.data?.length, 1, 'User A must be able to read its own row.');

  const ownUpdate = await request(`/api/data/aurora_rls_probe?id=eq.${encodeURIComponent(rowId)}`, tokenA,
    'PATCH', { payload: nonce + '-owner-updated' }, 'return=representation');
  assertOk(ownUpdate, 'User A own-row update');
  assert.equal(ownUpdate.data?.length, 1, 'User A must be able to update its own row.');

  const crossRead = await request(`/api/data/aurora_rls_probe?select=id&id=eq.${encodeURIComponent(rowId)}`, tokenB);
  assertOk(crossRead, 'User B cross-user read');
  assert.deepEqual(crossRead.data, [], 'User B must not see User A row.');

  const crossUpdate = await request(`/api/data/aurora_rls_probe?id=eq.${encodeURIComponent(rowId)}`, tokenB,
    'PATCH', { payload: nonce + '-tampered' }, 'return=representation');
  assertOk(crossUpdate, 'User B cross-user update request');
  assert.deepEqual(crossUpdate.data, [], 'User B must not update User A row.');

  const afterUpdate = await request(`/api/data/aurora_rls_probe?select=payload&id=eq.${encodeURIComponent(rowId)}`, tokenA);
  assertOk(afterUpdate, 'User A post-update verification');
  assert.equal(afterUpdate.data?.[0]?.payload, nonce + '-owner-updated', 'Cross-user update must leave User A row unchanged.');

  const crossDelete = await request(`/api/data/aurora_rls_probe?id=eq.${encodeURIComponent(rowId)}`, tokenB,
    'DELETE', undefined, 'return=representation');
  assertOk(crossDelete, 'User B cross-user delete request');
  assert.deepEqual(crossDelete.data, [], 'User B must not delete User A row.');

  const afterDelete = await request(`/api/data/aurora_rls_probe?select=id&id=eq.${encodeURIComponent(rowId)}`, tokenA);
  assertOk(afterDelete, 'User A post-delete verification');
  assert.equal(afterDelete.data?.length, 1, 'Cross-user delete must leave User A row intact.');

  const ownDelete = await request(`/api/data/aurora_rls_probe?id=eq.${encodeURIComponent(rowId)}`, tokenA,
    'DELETE', undefined, 'return=representation');
  assertOk(ownDelete, 'User A own-row delete');
  assert.equal(ownDelete.data?.length, 1, 'User A must be able to delete its own row.');
  rowId = '';
  console.log('Supabase RLS integration passed: two distinct users authenticated; owner insert, read, update, and delete work; cross-user read, update, and delete are blocked.');
} finally {
  if (rowId) {
    const cleanup = await request(`/api/data/aurora_rls_probe?id=eq.${encodeURIComponent(rowId)}`, tokenA,
      'DELETE', undefined, 'return=minimal');
    if (!(cleanup.status >= 200 && cleanup.status < 300)) {
      console.error(`Warning: probe row cleanup returned HTTP ${cleanup.status}; remove the disposable row from Supabase SQL Editor if needed.`);
    }
  }
}
