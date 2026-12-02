// Quick live verification script – runs against localhost:5000
// Uses global fetch (Node 18+). Load env via dotenv before importing app.

const BASE = 'http://localhost:5000/api/v1';
let cookie = '';

async function req(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (cookie) headers['Cookie'] = cookie;
  let payload;
  if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const setCk = res.headers.get('set-cookie');
  if (setCk) cookie = setCk.split(';')[0];
  const data = await res.json().catch(() => null);
  return { status: res.status, data, headers: res.headers };
}

(async () => {
  // 1. Health check
  const h = await req('/healthz');
  console.log('[1] Health:', h.status === 200 ? 'PASS' : 'FAIL', h.data?.data?.db);

  // 2. Register unique test user
  const email = `v3live${Date.now()}@example.com`;
  const reg = await req('/auth/register', { method: 'POST', body: { name: 'Live Verify', email, password: 'Password123!' } });
  console.log('[2] Register:', reg.status === 201 ? 'PASS' : 'FAIL', reg.status);

  // 3. Duplicate email
  const dup = await req('/auth/register', { method: 'POST', body: { name: 'Dup', email, password: 'Password123!' } });
  console.log('[3] Duplicate email rejected:', dup.status === 409 ? 'PASS' : 'FAIL', dup.status);

  // 4. /me
  const me = await req('/auth/me');
  console.log('[4] /auth/me:', me.status === 200 ? 'PASS' : 'FAIL', me.data?.data?.user?.email);

  // 5. Create issue
  const issue = await req('/issues', {
    method: 'POST',
    body: { title: 'Live pipe burst test', category: 'leakage', severity: 'high', description: 'Live verification test pipe burst on main road near market.', lat: 18.52, lng: 73.85 },
  });
  console.log('[5] Create issue:', issue.status === 201 ? 'PASS' : 'FAIL', issue.data?.data?.issue?.ticketId);

  // 6. My reports
  const myR = await req('/issues/my/reports');
  console.log('[6] My reports:', myR.status === 200 ? 'PASS' : 'FAIL', 'count:', myR.data?.data?.issues?.length);

  // 7. Public issues (no PII)
  const pub = await req('/issues');
  const noPii = (pub.data?.data?.issues || []).every(i => !i.reporterId);
  console.log('[7] Public issues - no PII:', noPii ? 'PASS' : 'FAIL', 'total:', pub.data?.meta?.total);

  // 8. Logout
  const lo = await req('/auth/logout', { method: 'POST' });
  console.log('[8] Logout:', lo.status === 200 ? 'PASS' : 'FAIL');

  // 9. /me after logout (should 401)
  cookie = '';
  const meAfter = await req('/auth/me');
  console.log('[9] /me after logout 401:', meAfter.status === 401 ? 'PASS' : 'FAIL', meAfter.status);

  // 10. Admin blocked for citizen (use cleared cookie)
  const adminBlocked = await req('/admin/users');
  console.log('[10] Admin blocked (no cookie):', adminBlocked.status === 401 ? 'PASS' : 'FAIL', adminBlocked.status);

  // 11. Cloudinary signature 503 (not configured in .env likely – unless configured)
  // Re-login first
  const relog = await req('/auth/login', { method: 'POST', body: { email, password: 'Password123!' } });
  const sig = await req('/uploads/signature');
  console.log('[11] Upload sig (503 expected if no Cloudinary):', sig.status === 503 || sig.status === 200 ? 'PASS' : 'FAIL', sig.status, sig.data?.error?.code || 'ok');

  console.log('\nVerification complete. Clean up test user manually if needed (email: ' + email + ')');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
