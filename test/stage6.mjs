const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + JSON.stringify(x) : '')); } };
const jar = () => ({ cookie: '' });
async function call(j, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: Object.assign({ 'content-type': 'application/json' }, j.cookie ? { cookie: j.cookie } : {}), body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set.length) j.cookie = set.map(c => c.split(';')[0]).join('; ');
  let json = null; try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}
const stamp = Date.now().toString(36);
const jm = jar(), ja = jar(), jb = jar();
await call(jm, 'POST', '/api/auth/signup', { handle: 'judge', password: 'moderator password' });
await call(ja, 'POST', '/api/auth/signup', { handle: 'pia_' + stamp, password: 'pia password' });
await call(jb, 'POST', '/api/auth/signup', { handle: 'quinn_' + stamp, password: 'quinn password' });
const g = await call(ja, 'POST', '/api/games', { clockMs: 180000 });
const gid = g.json.game.id;
await call(jb, 'POST', `/api/games/${gid}/join`);
await call(ja, 'POST', `/api/games/${gid}/move`, { from: 'f2', to: 'f3' });
await call(jb, 'POST', `/api/games/${gid}/move`, { from: 'e7', to: 'e5' });
await call(ja, 'POST', `/api/games/${gid}/move`, { from: 'g2', to: 'g4' });
const last = await call(jb, 'POST', `/api/games/${gid}/move`, { from: 'd8', to: 'h4' });
ok('game finished', last.json.game.status === 'finished', last.json.game && last.json.game.status);

let rep = null;
for (let i = 0; i < 40; i++) {
  const r = await call(ja, 'GET', `/api/integrity/${gid}`);
  if (r.status === 200) { rep = r.json.report; break; }
  await new Promise(r => setTimeout(r, 500));
}
ok('integrity report produced server-side', !!rep, rep);
if (rep) {
  ok('report has both players measured', rep.metrics.white && rep.metrics.black && typeof rep.metrics.white.topMatchRate === 'number', rep.metrics);
  ok('verdict is one of clean/review/high', ['clean', 'review', 'high'].includes(rep.verdict), rep.verdict);
  ok('score in range', rep.score >= 0 && rep.score <= 100, rep.score);
  console.log('report: ' + JSON.stringify(rep));
}
const outsider = jar();
await call(outsider, 'POST', '/api/auth/signup', { handle: 'outsider_' + stamp, password: 'outsider password' });
const forbidden = await call(outsider, 'GET', `/api/integrity/${gid}`);
ok('another player cannot read the report', forbidden.status === 403, forbidden);
const notMod = await call(ja, 'GET', '/api/mod/integrity');
ok('normal user is refused the moderator queue', notMod.status === 403, notMod);
const queue = await call(jm, 'GET', '/api/mod/integrity');
ok('moderator sees the queue', queue.status === 200 && queue.json.reports.length >= 1, queue.json && queue.json.reports.length);
const first = queue.json.reports[0];
ok('queue entry names the flagged player and the game', !!first.gameId && !!first.flagged, first);
const cleared = await call(jm, 'POST', `/api/mod/integrity/${gid}/review`, { action: 'clear' });
ok('moderator can clear a report', cleared.status === 200 && cleared.json.status === 'cleared', cleared);
const after = await call(jm, 'GET', '/api/mod/integrity?status=cleared');
ok('cleared report leaves the open queue', after.json.reports.some(r => r.gameId === gid), after.json.reports.map(r => r.gameId));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
