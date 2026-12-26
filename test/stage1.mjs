// Stage 1: two accounts, sessions, password change. Run with the server up.
const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + JSON.stringify(extra) : '')); } }
function jar() { return { cookie: '' }; }
async function call(j, method, path, body) {
  const res = await fetch(BASE + path, {
    method, headers: Object.assign({ 'content-type': 'application/json' }, j.cookie ? { cookie: j.cookie } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set && set.length) j.cookie = set.map(c => c.split(';')[0]).join('; ');
  let json = null; try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}
const stamp = Date.now().toString(36);
const A = { handle: 'alice_' + stamp, password: 'correct horse 1' };
const B = { handle: 'bob_' + stamp, password: 'correct horse 2' };

const h = await call(jar(), 'GET', '/api/health');
ok('health endpoint', h.status === 200 && h.json.ok === true, h);

const ja = jar(), jb = jar();
const sa = await call(ja, 'POST', '/api/auth/signup', A);
ok('alice signs up (201)', sa.status === 201 && sa.json.user.handle === A.handle, sa);
const sb = await call(jb, 'POST', '/api/auth/signup', B);
ok('bob signs up (201)', sb.status === 201 && sb.json.user.handle === B.handle, sb);
ok('new accounts start at 1200', sb.json.user.rating === 1200, sb.json);

const dup = await call(jar(), 'POST', '/api/auth/signup', A);
ok('duplicate handle refused (409)', dup.status === 409, dup);
const weak = await call(jar(), 'POST', '/api/auth/signup', { handle: 'short_' + stamp, password: 'abc' });
ok('short password refused (400)', weak.status === 400, weak);

const meA = await call(ja, 'GET', '/api/me');
ok('alice session works', meA.status === 200 && meA.json.user.handle === A.handle, meA);
const anon = await call(jar(), 'GET', '/api/me');
ok('no cookie means 401', anon.status === 401, anon);

const bad = await call(jar(), 'POST', '/api/auth/signin', { handle: A.handle, password: 'wrong password' });
ok('wrong password refused (401)', bad.status === 401, bad);
const good = await call(jar(), 'POST', '/api/auth/signin', { handle: A.handle, password: A.password });
ok('sign in with right password', good.status === 200 && good.json.user.handle === A.handle, good);

const out = await call(ja, 'POST', '/api/auth/signout');
ok('sign out', out.status === 200, out);
const afterOut = await call(ja, 'GET', '/api/me');
ok('session dead after sign out', afterOut.status === 401, afterOut);

const jb2 = jar();
await call(jb2, 'POST', '/api/auth/signin', B);
const pw = await call(jb2, 'POST', '/api/auth/password', { current: B.password, next: 'brand new pass 9' });
ok('password change accepted', pw.status === 200, pw);
const oldPw = await call(jar(), 'POST', '/api/auth/signin', { handle: B.handle, password: B.password });
ok('old password no longer works', oldPw.status === 401, oldPw);
const newPw = await call(jar(), 'POST', '/api/auth/signin', { handle: B.handle, password: 'brand new pass 9' });
ok('new password works', newPw.status === 200, newPw);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
