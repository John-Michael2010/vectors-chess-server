'use strict';
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const bcrypt = require('bcryptjs');
const http = require('http');
const db = require('./db');
const games = require('./games');
const botMod = require('./bot');
const bot = botMod.Bot;
const integrity = require('./integrity');
const { WebSocketServer } = require('ws');

const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SESSION_COOKIE = 'vc_sid';
const SESSION_DAYS = 30;
const now = () => new Date().toISOString();
const id = (p) => p + '_' + crypto.randomBytes(9).toString('base64url');

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(function (part) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function publicUser(u) {
  return u ? { id: u.id, handle: u.handle, rating: u.rating, ratedGames: u.rated_games, createdAt: u.created_at } : null;
}
function newSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?,?,?,?)').run(token, userId, now(), expires);
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', maxAge: SESSION_DAYS * 86400000 });
  return token;
}
function auth(req, res, next) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return res.status(401).json({ error: 'not signed in' });
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires_at < now()) return res.status(401).json({ error: 'session expired' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
  if (!u) return res.status(401).json({ error: 'no such user' });
  req.user = u;
  req.sessionToken = token;
  db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(now(), u.id);
  next();
}

app.get('/api/health', function (req, res) {
  res.json({ ok: true, service: 'vectors-chess-server', version: 3, at: now() });
});

app.post('/api/auth/signup', function (req, res) {
  const handle = String((req.body && req.body.handle) || '').trim();
  const password = String((req.body && req.body.password) || '');
  if (!/^[A-Za-z0-9_]{3,20}$/.test(handle)) return res.status(400).json({ error: 'handle must be 3-20 letters, numbers or _' });
  if (password.length < 8) return res.status(400).json({ error: 'password must be at least 8 characters' });
  const exists = db.prepare('SELECT id FROM users WHERE handle_lc = ?').get(handle.toLowerCase());
  if (exists) return res.status(409).json({ error: 'that handle is taken' });
  const user = { id: id('u'), handle: handle, handle_lc: handle.toLowerCase(), hash: bcrypt.hashSync(password, 10), at: now() };
  db.prepare('INSERT INTO users (id, handle, handle_lc, pass_hash, rating, rated_games, created_at, last_seen_at) VALUES (?,?,?,?,1200,0,?,?)')
    .run(user.id, user.handle, user.handle_lc, user.hash, user.at, user.at);
  newSession(res, user.id);
  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

app.post('/api/auth/signin', function (req, res) {
  const handle = String((req.body && req.body.handle) || '').trim().toLowerCase();
  const password = String((req.body && req.body.password) || '');
  const u = db.prepare('SELECT * FROM users WHERE handle_lc = ?').get(handle);
  if (!u || !bcrypt.compareSync(password, u.pass_hash)) return res.status(401).json({ error: 'wrong handle or password' });
  newSession(res, u.id);
  res.json({ user: publicUser(u) });
});

app.post('/api/auth/signout', auth, function (req, res) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

app.post('/api/auth/password', auth, function (req, res) {
  const current = String((req.body && req.body.current) || '');
  const next = String((req.body && req.body.next) || '');
  if (!bcrypt.compareSync(current, req.user.pass_hash)) return res.status(401).json({ error: 'current password is wrong' });
  if (next.length < 8) return res.status(400).json({ error: 'new password must be at least 8 characters' });
  db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(bcrypt.hashSync(next, 10), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(req.user.id, req.sessionToken);
  res.json({ ok: true });
});

app.get('/api/me', auth, function (req, res) {
  res.json({ user: publicUser(req.user) });
});

/* ---------------- games over HTTP ---------------- */
app.post('/api/games', auth, function (req, res) {
  const g = games.createGame({ whiteId: req.user.id, mode: 'online', clockMs: req.body && req.body.clockMs, incrementMs: req.body && req.body.incrementMs });
  res.status(201).json({ game: g });
});
app.get('/api/games/open', auth, function (req, res) {
  const rows = db.prepare("SELECT * FROM games WHERE status = 'waiting' ORDER BY started_at DESC LIMIT 50").all();
  res.json({ games: rows.map(games.publicGame) });
});
app.get('/api/games/:id', auth, function (req, res) {
  const g = games.publicGame(games.row(req.params.id));
  if (!g) return res.status(404).json({ error: 'no such game' });
  res.json({ game: g });
});
app.post('/api/games/:id/join', auth, function (req, res) {
  const r = games.joinGame(req.params.id, req.user.id);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json({ game: r.game });
});
app.post('/api/games/:id/move', auth, function (req, res) {
  const r = games.applyMove(req.params.id, req.user.id, req.body || {});
  if (r.error) return res.status(400).json({ error: r.error, game: r.game || null });
  const g = games.publicGame(games.row(req.params.id));
  if (g && g.mode === 'bot' && g.status === 'playing') {
    return botTurn(req.params.id).then(function () { res.json({ game: games.publicGame(games.row(req.params.id)) }); });
  }
  if (g && g.status === 'finished' && g.mode === 'online') integrity.schedule(g.id);
  res.json({ game: r.game });
});
app.post('/api/games/:id/resign', auth, function (req, res) {
  const g = games.row(req.params.id);
  if (!g) return res.status(404).json({ error: 'no such game' });
  if (g.white_id !== req.user.id && g.black_id !== req.user.id) return res.status(403).json({ error: 'not your game' });
  const result = g.white_id === req.user.id ? '0-1' : '1-0';
  res.json({ game: games.finish(g.id, result, 'resign') });
});

app.post('/api/games/bot', auth, function (req, res) {
  const level = String((req.body && req.body.level) || 'l4');
  const g = games.createGame({ whiteId: req.user.id, blackId: 'bot', mode: 'bot', level: level, rated: 0 });
  db.prepare("UPDATE games SET status = 'playing', started_at = ?, turn_started_at = ? WHERE id = ?").run(now(), now(), g.id);
  res.status(201).json({ game: games.publicGame(games.row(g.id)) });
});

function botTurn(gameId) {
  const g = games.publicGame(games.row(gameId));
  if (!g || g.mode !== 'bot' || g.status !== 'playing') return Promise.resolve(null);
  const turn = g.moves.length % 2 === 0 ? 'w' : 'b';
  if (turn !== 'b') return Promise.resolve(null);
  return bot.start().then(function () { return bot.search(g.fen, g.level); })
    .then(function (uci) { return games.applyEngineMove(gameId, uci); })
    .catch(function (e) { console.error('bot move failed:', e.message); return null; });
}

function requireMod(req, res, next) {
  const mods = String(process.env.MODS || '').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
  if (!mods.length) return res.status(503).json({ error: 'no moderators configured (set MODS=handle1,handle2)' });
  if (mods.indexOf(String(req.user.handle).toLowerCase()) < 0) return res.status(403).json({ error: 'moderators only' });
  next();
}

/* ---------------- integrity ---------------- */
app.get('/api/integrity/:gameId', auth, function (req, res) {
  const g = games.row(req.params.gameId);
  if (!g) return res.status(404).json({ error: 'no such game' });
  if (g.white_id !== req.user.id && g.black_id !== req.user.id) return res.status(403).json({ error: 'not your game' });
  const r = db.prepare('SELECT * FROM integrity_reports WHERE game_id = ?').get(req.params.gameId);
  if (!r) return res.status(404).json({ error: 'not analysed yet' });
  res.json({ report: { gameId: r.game_id, score: r.score, verdict: r.verdict, status: r.status, metrics: JSON.parse(r.metrics), flags: JSON.parse(r.flags), createdAt: r.created_at } });
});
app.get('/api/mod/integrity', auth, requireMod, function (req, res) {
  const status = String(req.query.status || 'open');
  const rows = status === 'all'
    ? db.prepare('SELECT * FROM integrity_reports ORDER BY created_at DESC LIMIT 100').all()
    : db.prepare('SELECT * FROM integrity_reports WHERE status = ? ORDER BY created_at DESC LIMIT 100').all(status);
  const users = {};
  db.prepare('SELECT id, handle, rating FROM users').all().forEach(function (u) { users[u.id] = u; });
  res.json({
    reports: rows.map(function (r) {
      const g = games.row(r.game_id);
      return {
        gameId: r.game_id, score: r.score, verdict: r.verdict, status: r.status,
        flagged: users[r.user_id] ? users[r.user_id].handle : r.user_id,
        players: g ? [users[g.white_id] && users[g.white_id].handle, users[g.black_id] && users[g.black_id].handle] : [],
        flags: JSON.parse(r.flags), createdAt: r.created_at, reviewedAt: r.reviewed_at
      };
    })
  });
});
app.post('/api/mod/integrity/:gameId/review', auth, requireMod, function (req, res) {
  const action = String((req.body && req.body.action) || '');
  if (['clear', 'confirm'].indexOf(action) < 0) return res.status(400).json({ error: 'action must be clear or confirm' });
  const r = db.prepare('SELECT * FROM integrity_reports WHERE game_id = ?').get(req.params.gameId);
  if (!r) return res.status(404).json({ error: 'no report for that game' });
  db.prepare('UPDATE integrity_reports SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE game_id = ?')
    .run(action === 'clear' ? 'cleared' : 'confirmed', req.user.id, now(), req.params.gameId);
  res.json({ ok: true, gameId: req.params.gameId, status: action === 'clear' ? 'cleared' : 'confirmed' });
});

/* ---------------- lobby + queue ---------------- */
const queue = []; /* { userId, handle, rating, clockMs, incrementMs, since } */

function lobbyState() {
  const open = db.prepare("SELECT * FROM games WHERE status = 'waiting' ORDER BY started_at DESC LIMIT 30").all().map(games.publicGame);
  return { online: onlineList(), queue: queue.map(function (q) { return { handle: q.handle, rating: q.rating, clockMs: q.clockMs }; }), openGames: open };
}
function broadcastLobby() {
  const msg = JSON.stringify(Object.assign({ type: 'lobby' }, lobbyState()));
  Array.from(wss.clients).forEach(function (c) { if (c.readyState === 1) c.send(msg); });
}

app.get('/api/lobby', auth, function (req, res) { res.json(lobbyState()); });

app.post('/api/queue/join', auth, function (req, res) {
  const clockMs = Math.max(30000, Math.min(1800000, Number(req.body && req.body.clockMs) || 300000));
  const inc = Math.max(0, Math.min(60000, Number(req.body && req.body.incrementMs) || 2000));
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].userId === req.user.id) queue.splice(i, 1);
  const i = queue.findIndex(function (q) { return q.clockMs === clockMs && q.userId !== req.user.id; });
  if (i >= 0) {
    const other = queue.splice(i, 1)[0];
    const game = games.createGame({ whiteId: other.userId, blackId: req.user.id, mode: 'online', clockMs: clockMs, incrementMs: inc });
    [other.userId, req.user.id].forEach(function (uid) {
      const ws = online.get(uid);
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'matched', game: game }));
    });
    broadcastLobby();
    return res.json({ matched: true, game: game });
  }
  queue.push({ userId: req.user.id, handle: req.user.handle, rating: req.user.rating, clockMs: clockMs, incrementMs: inc, since: now() });
  broadcastLobby();
  res.json({ matched: false, position: queue.length });
});

app.post('/api/queue/leave', auth, function (req, res) {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].userId === req.user.id) queue.splice(i, 1);
  broadcastLobby();
  res.json({ ok: true });
});

/* ---------------- tournaments ---------------- */
function tournamentView(t) {
  const entries = db.prepare('SELECT * FROM tournament_entries WHERE tournament_id = ?').all(t.id);
  const users = {};
  db.prepare('SELECT id, handle, rating FROM users').all().forEach(function (u) { users[u.id] = u; });
  const standings = entries.map(function (e) {
    const u = users[e.user_id] || {};
    return { handle: u.handle, rating: u.rating, score: e.score, played: e.played, won: e.won, drawn: e.drawn, lost: e.lost };
  }).sort(function (a, b) { return b.score - a.score || b.played - a.played; });
  return {
    id: t.id, name: t.name, format: t.format, status: t.status, startsAt: t.starts_at,
    durationMin: t.duration_min, clockMs: t.clock_ms, incrementMs: t.increment_ms,
    entries: standings.length, standings: standings
  };
}
app.post('/api/tournaments', auth, function (req, res) {
  const name = String((req.body && req.body.name) || '').trim().slice(0, 60);
  if (name.length < 3) return res.status(400).json({ error: 'name must be at least 3 characters' });
  const durationMin = Math.max(5, Math.min(240, Number(req.body.durationMin) || 30));
  const startsAt = (req.body && req.body.startsAt) || now();
  const t = {
    id: 't_' + crypto.randomBytes(8).toString('base64url'), name: name, createdBy: req.user.id,
    durationMin: durationMin, startsAt: startsAt, status: new Date(startsAt) <= new Date() ? 'live' : 'upcoming',
    clockMs: Math.max(30000, Math.min(1800000, Number(req.body && req.body.clockMs) || 180000)),
    inc: Math.max(0, Math.min(60000, Number(req.body && req.body.incrementMs) || 2000))
  };
  db.prepare(`INSERT INTO tournaments (id, name, created_by, format, duration_min, starts_at, status, clock_ms, increment_ms, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(t.id, t.name, t.createdBy, 'arena', t.durationMin, t.startsAt, t.status, t.clockMs, t.inc, now());
  db.prepare('INSERT INTO tournament_entries (tournament_id, user_id, joined_at) VALUES (?,?,?)').run(t.id, req.user.id, now());
  broadcastLobby();
  res.status(201).json({ tournament: tournamentView(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(t.id)) });
});
app.get('/api/tournaments', auth, function (req, res) {
  const rows = db.prepare('SELECT * FROM tournaments ORDER BY created_at DESC LIMIT 30').all();
  res.json({ tournaments: rows.map(tournamentView) });
});
app.get('/api/tournaments/:id', auth, function (req, res) {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'no such tournament' });
  res.json({ tournament: tournamentView(t) });
});
app.post('/api/tournaments/:id/join', auth, function (req, res) {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'no such tournament' });
  const already = db.prepare('SELECT 1 FROM tournament_entries WHERE tournament_id = ? AND user_id = ?').get(t.id, req.user.id);
  if (!already) db.prepare('INSERT INTO tournament_entries (tournament_id, user_id, joined_at) VALUES (?,?,?)').run(t.id, req.user.id, now());
  res.json({ tournament: tournamentView(db.prepare('SELECT * FROM tournaments WHERE id = ?').get(t.id)) });
});
app.post('/api/tournaments/:id/pair', auth, function (req, res) {
  const t = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'no such tournament' });
  const me = db.prepare('SELECT * FROM tournament_entries WHERE tournament_id = ? AND user_id = ?').get(t.id, req.user.id);
  if (!me) return res.status(400).json({ error: 'join the tournament first' });
  const others = db.prepare('SELECT * FROM tournament_entries WHERE tournament_id = ? AND user_id != ? ORDER BY score DESC').all(t.id, req.user.id);
  if (!others.length) return res.status(409).json({ error: 'nobody else has joined yet' });
  const opponent = others[0];
  const game = games.createGame({ whiteId: opponent.user_id, blackId: req.user.id, mode: 'online', clockMs: t.clock_ms, incrementMs: t.increment_ms, tournamentId: t.id });
  [opponent.user_id, req.user.id].forEach(function (uid) {
    const ws = online.get(uid);
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'matched', game: game }));
  });
  res.json({ game: game });
});

/* ---------------- websocket ---------------- */
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const online = new Map(); /* userId -> ws */

function userFromReq(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.split(';').map(function (c) { return c.trim(); }).find(function (c) { return c.indexOf(SESSION_COOKIE + '=') === 0; });
  if (!m) return null;
  const token = decodeURIComponent(m.slice(SESSION_COOKIE.length + 1));
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires_at < now()) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
}
function broadcastGame(gameId) {
  const g = games.publicGame(games.row(gameId));
  if (!g) return;
  [g.whiteId, g.blackId].forEach(function (uid) {
    const ws = online.get(uid);
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'game', game: g }));
  });
}
function onlineList() {
  return Array.from(online.keys()).map(function (uid) {
    const u = db.prepare('SELECT handle, rating FROM users WHERE id = ?').get(uid);
    return u ? { id: uid, handle: u.handle, rating: u.rating } : null;
  }).filter(Boolean);
}
wss.on('connection', function (ws, req) {
  const user = userFromReq(req);
  if (!user) { ws.send(JSON.stringify({ type: 'error', message: 'not signed in' })); ws.close(); return; }
  ws.userId = user.id;
  online.set(user.id, ws);
  ws.send(JSON.stringify({ type: 'hello', user: publicUser(user) }));
  Array.from(wss.clients).forEach(function (c) {
    if (c.readyState === 1) c.send(JSON.stringify({ type: 'online', users: onlineList() }));
  });
  ws.on('message', function (raw) {
    let msg; try { msg = JSON.parse(String(raw)); } catch (e) { return; }
    if (msg.type === 'join') {
      const g = games.publicGame(games.row(msg.gameId));
      if (g) ws.send(JSON.stringify({ type: 'game', game: g }));
    } else if (msg.type === 'move') {
      const r = games.applyMove(msg.gameId, user.id, msg);
      if (r.error) ws.send(JSON.stringify({ type: 'rejected', gameId: msg.gameId, error: r.error, game: r.game || null }));
      else {
        broadcastGame(msg.gameId);
        const g = games.publicGame(games.row(msg.gameId));
        if (g && g.mode === 'bot' && g.status === 'playing') botTurn(msg.gameId).then(function () { broadcastGame(msg.gameId); });
        if (g && g.status === 'finished' && g.mode === 'online') integrity.schedule(g.id);
      }
    } else if (msg.type === 'resign') {
      const g = games.row(msg.gameId);
      if (g && (g.white_id === user.id || g.black_id === user.id)) {
        games.finish(g.id, g.white_id === user.id ? '0-1' : '1-0', 'resign');
        broadcastGame(g.id);
      }
    } else if (msg.type === 'online') {
      ws.send(JSON.stringify({ type: 'online', users: onlineList() }));
    }
  });
  ws.on('close', function () {
    if (online.get(user.id) === ws) online.delete(user.id);
    Array.from(wss.clients).forEach(function (c) {
      if (c.readyState === 1) c.send(JSON.stringify({ type: 'online', users: onlineList() }));
    });
  });
});

const PORT = process.env.PORT || 8080;
if (require.main === module) {
  server.listen(PORT, function () { console.log('vectors-chess-server listening on http://127.0.0.1:' + PORT); });
}
module.exports = app;
