import WebSocket from 'ws';
const BASE = process.env.BASE || 'http://127.0.0.1:8099';
const WSB = BASE.replace('http', 'ws') + '/ws';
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
function connect(j) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WSB, { headers: { cookie: j.cookie } });
    ws.inbox = []; ws.waiters = [];
    ws.on('message', d => {
      const m = JSON.parse(String(d));
      const i = ws.waiters.findIndex(w => w.match(m));
      if (i >= 0) { const w = ws.waiters.splice(i, 1)[0]; clearTimeout(w.t); w.resolve(m); } else ws.inbox.push(m);
    });
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });
}
function waitFor(ws, match, ms = 6000) {
  const i = ws.inbox.findIndex(match);
  if (i >= 0) return Promise.resolve(ws.inbox.splice(i, 1)[0]);
  return new Promise((resolve, reject) => { const w = { match, resolve }; w.t = setTimeout(() => reject(new Error('timeout')), ms); ws.waiters.push(w); });
}
const stamp = Date.now().toString(36);
const A = { handle: 'anna_' + stamp, password: 'anna password' };
const B = { handle: 'ben_' + stamp, password: 'ben password' };
const ja = jar(), jb = jar();
await call(ja, 'POST', '/api/auth/signup', A);
await call(jb, 'POST', '/api/auth/signup', B);
const wsa = await connect(ja), wsb = await connect(jb);
await waitFor(wsa, m => m.type === 'hello');
await waitFor(wsb, m => m.type === 'hello');

// ---- lobby
await new Promise(r => setTimeout(r, 300));
const lobby = await call(ja, 'GET', '/api/lobby');
const handles = lobby.json.online.map(u => u.handle);
ok('lobby lists both players online', handles.includes(A.handle) && handles.includes(B.handle), lobby.json.online);

// ---- queue matchmaking
const q1 = await call(ja, 'POST', '/api/queue/join', { clockMs: 180000, incrementMs: 1000 });
ok('first player waits in queue', q1.json.matched === false, q1.json);
const matchedOnB = waitFor(wsb, m => m.type === 'matched');
const q2 = await call(jb, 'POST', '/api/queue/join', { clockMs: 180000, incrementMs: 1000 });
const matchedA = await matchedOnB;
ok('second player gets matched immediately', q2.json.matched === true && !!q2.json.game.id, q2.json);
ok('waiting player is told over the socket', matchedA.game.id === q2.json.game.id, matchedA);
ok('matched game is playing with both seats filled', q2.json.game.status === 'playing' && q2.json.game.whiteId && q2.json.game.blackId, q2.json.game);
const lobby2 = await call(ja, 'GET', '/api/lobby');
ok('queue is empty after matching', lobby2.json.queue.length === 0, lobby2.json.queue);

// ---- tournament
const created = await call(ja, 'POST', '/api/tournaments', { name: 'Friday Arena ' + stamp, durationMin: 20, clockMs: 180000, incrementMs: 1000 });
ok('tournament created and live', created.status === 201 && created.json.tournament.status === 'live', created);
const tid = created.json.tournament.id;
const joined = await call(jb, 'POST', `/api/tournaments/${tid}/join`);
ok('second player joins the arena', joined.json.tournament.entries === 2, joined.json.tournament.entries);
const list = await call(ja, 'GET', '/api/tournaments');
ok('tournament appears in the list', list.json.tournaments.some(t => t.id === tid), list.json.tournaments.map(t => t.name));
const pair = await call(jb, 'POST', `/api/tournaments/${tid}/pair`);
ok('arena pairs the caller with an opponent', pair.status === 200 && !!pair.json.game.id, pair.json);
const gid = pair.json.game.id;
const white = pair.json.game.whiteId === (await call(ja, 'GET', '/api/me')).json.user.id ? ja : jb;
const black = white === ja ? jb : ja;
// fool's mate: black wins
await call(white, 'POST', `/api/games/${gid}/move`, { from: 'f2', to: 'f3' });
await call(black, 'POST', `/api/games/${gid}/move`, { from: 'e7', to: 'e5' });
await call(white, 'POST', `/api/games/${gid}/move`, { from: 'g2', to: 'g4' });
const last = await call(black, 'POST', `/api/games/${gid}/move`, { from: 'd8', to: 'h4' });
ok('tournament game finished by checkmate', last.json.game.status === 'finished' && last.json.game.result === '0-1', last.json.game && last.json.game.result);
const stand = await call(ja, 'GET', `/api/tournaments/${tid}`);
const winnerHandle = black === jb ? B.handle : A.handle;
const top = stand.json.tournament.standings[0];
ok('standings put the winner first with 2 points', top.handle === winnerHandle && top.score === 2 && top.won === 1, stand.json.tournament.standings);
ok('loser is on 0 with a loss recorded', stand.json.tournament.standings[1].score === 0 && stand.json.tournament.standings[1].lost === 1, stand.json.tournament.standings);
console.log('\nstandings: ' + JSON.stringify(stand.json.tournament.standings));
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
