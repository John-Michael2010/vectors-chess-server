const BASE = process.env.BASE || 'http://127.0.0.1:8161';
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x ? ' :: ' + JSON.stringify(x).slice(0, 200) : '')); } };
const jar = () => ({ cookie: '' });
async function call(j, method, path, body) {
  const res = await fetch(BASE + path, { method, headers: Object.assign({ 'content-type': 'application/json' }, j.cookie ? { cookie: j.cookie } : {}), body: body ? JSON.stringify(body) : undefined });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set.length) j.cookie = set.map(c => c.split(';')[0]).join('; ');
  let json = null; try { json = await res.json(); } catch (e) {}
  return { status: res.status, json };
}
const stamp = Date.now().toString(36).slice(-4);
const admin = jar(), player = jar();
await call(admin, 'POST', '/api/auth/signup', { handle: 'judge', password: 'judge password' });
/* admin comes from the secret, never from a name */
const claim = await call(admin, 'POST', '/api/auth/admin-claim', { secret: process.env.ADMIN_SECRET || 'test-admin-secret' });
await call(player, 'POST', '/api/auth/signup', { handle: 'pat' + stamp, password: 'pat password' });
const meAdmin = await call(admin, 'GET', '/api/me');
ok('the admin secret turns the account into an admin', claim.status === 200 && claim.json.user.role === 'admin', claim.json);
const mePlayer = await call(player, 'GET', '/api/me');
ok('normal account is player + free', mePlayer.json.user.role === 'player' && mePlayer.json.user.plan === 'free', mePlayer.json.user);
const forbidden = await call(player, 'GET', '/api/admin/users');
ok('player refused the admin API (403)', forbidden.status === 403, forbidden);
const modQ = await call(player, 'GET', '/api/mod/reports');
ok('player refused the moderator API (403)', modQ.status === 403, modQ);
const list = await call(admin, 'GET', '/api/admin/users');
ok('admin lists users', list.status === 200 && list.json.users.length >= 2, list.json && list.json.users.length);
const pid = list.json.users.find(u => u.handle === 'pat' + stamp).id;
const promoted = await call(admin, 'POST', '/api/admin/users/' + pid + '/role', { role: 'moderator' });
ok('admin promotes to moderator', promoted.status === 200 && promoted.json.user.role === 'moderator', promoted.json);
const modQ2 = await call(player, 'GET', '/api/mod/reports');
ok('new moderator reads the reports queue', modQ2.status === 200, modQ2);
const rep = await call(player, 'POST', '/api/reports', { reason: 'stalling', note: 'let the clock run', targetHandle: 'judge' });
ok('player files a report', rep.status === 201, rep.json);
const queue = await call(player, 'GET', '/api/mod/reports');
ok('report is in the moderator queue', queue.json.reports.some(r => r.id === rep.json.report.id), queue.json && queue.json.reports.length);
const reviewed = await call(player, 'POST', '/api/mod/reports/' + rep.json.report.id + '/review', { action: 'dismiss' });
ok('moderator dismisses it', reviewed.status === 200 && reviewed.json.status === 'dismissed', reviewed.json);
const banAdmin = await call(player, 'POST', '/api/mod/users/' + meAdmin.json.user.id + '/ban', { minutes: 10 });
ok('moderator cannot ban an admin', banAdmin.status === 403, banAdmin);
const premium = await call(admin, 'POST', '/api/admin/users/' + pid + '/plan', { plan: 'premium' });
ok('admin sets premium', premium.status === 200 && premium.json.user.plan === 'premium', premium.json);
const mePremium = await call(player, 'GET', '/api/me');
/* Infinity serialises to null over JSON: null means no limit */
const unl = (v) => v === null || v === undefined || !isFinite(v) || v > 1000;
ok('premium puzzle limit is unlimited', unl(mePremium.json.limits.puzzlesPerDay) && unl(mePremium.json.limits.analysesPerDay), mePremium.json.limits);
let puzzle = null;
for (let i = 0; i < 20; i++) {
  const r = await call(player, 'GET', '/api/puzzles/next');
  if (r.status === 200) { puzzle = r.json.puzzle; break; }
  await new Promise(res => setTimeout(res, 1500));
}
ok('server serves a puzzle', !!puzzle && !!puzzle.fen && !!puzzle.id, puzzle);
if (puzzle) {
  console.log('   puzzle:', JSON.stringify(puzzle));
  const wrong = await call(player, 'POST', '/api/puzzles/' + puzzle.id + '/solve', { uci: 'a1a2' });
  ok('wrong move marked wrong', wrong.status === 200 && wrong.json.solved === false, wrong.json);
  const again = await call(player, 'POST', '/api/puzzles/' + puzzle.id + '/solve', { uci: 'a1a2' });
  ok('cannot attempt the same puzzle twice', again.status === 400, again.json);
  /* the stock fills in the background, so give it a moment for a second puzzle */
  let next = null;
  for (let i = 0; i < 20; i++) {
    next = await call(player, 'GET', '/api/puzzles/next');
    if (next.status === 200 && next.json.puzzle && next.json.puzzle.id !== puzzle.id) break;
    await new Promise((res) => setTimeout(res, 700));
  }
  ok('next puzzle differs', !!next && next.status === 200 && next.json.puzzle.id !== puzzle.id, next && next.json && next.json.puzzle);
  const stats = await call(player, 'GET', '/api/puzzles/stats');
  ok('stats count the attempt', stats.json.tried >= 1, stats.json);
}
const backFree = await call(admin, 'POST', '/api/admin/users/' + pid + '/plan', { plan: 'free' });
ok('admin returns them to free', backFree.json.user.plan === 'free', backFree.json);
const meFree = await call(player, 'GET', '/api/me');
const cap = meFree.json.limits.puzzlesPerDay;
let capped = false;
for (let i = 0; i < cap + 3; i++) {
  const r = await call(player, 'GET', '/api/puzzles/next');
  if (r.status === 402) { capped = true; break; }
  if (r.status === 200) await call(player, 'POST', '/api/puzzles/' + r.json.puzzle.id + '/solve', { uci: 'a1a2' });
  else await new Promise(res => setTimeout(res, 800));
}
ok('free tier hits the daily cap (402)', capped, { cap: cap });
const prof = await call(admin, 'GET', '/api/players/pat' + stamp);
ok('profile returns stats + history', prof.status === 200 && !!prof.json.stats && Array.isArray(prof.json.history), prof.json && prof.json.stats);
const follow = await call(admin, 'POST', '/api/follow/pat' + stamp);
ok('follow works', follow.status === 200 && follow.json.following, follow.json);
const following = await call(admin, 'GET', '/api/following');
ok('following list includes them', following.json.following.some(f => f.handle === 'pat' + stamp), following.json);
const self = await call(admin, 'POST', '/api/follow/judge');
ok('cannot follow yourself', self.status === 400, self);
const board = await call(admin, 'GET', '/api/leaderboard');
ok('leaderboard answers', board.status === 200 && Array.isArray(board.json.leaders), board.json);
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
