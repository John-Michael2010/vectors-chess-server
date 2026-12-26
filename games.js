'use strict';
const crypto = require('crypto');
const { Chess } = require('chess.js');
const db = require('./db');
const now = () => new Date().toISOString();
const gid = () => 'g_' + crypto.randomBytes(8).toString('base64url');

function row(id) { return db.prepare('SELECT * FROM games WHERE id = ?').get(id); }
function hydrate(r) { if (!r) return null; const o = Object.assign({}, r); o.moves = JSON.parse(r.moves || '[]'); return o; }
function publicGame(r) {
  const g = hydrate(r);
  if (!g) return null;
  return {
    id: g.id, mode: g.mode, level: g.level, rated: !!g.rated, status: g.status,
    whiteId: g.white_id, blackId: g.black_id, result: g.result, resultReason: g.result_reason,
    fen: g.fen, moves: g.moves, clockMs: g.clock_ms, incrementMs: g.increment_ms,
    whiteMs: g.white_ms, blackMs: g.black_ms, turnStartedAt: g.turn_started_at,
    startedAt: g.started_at, endedAt: g.ended_at
  };
}

function createGame(opts) {
  const id = gid();
  const clock = opts.clockMs || 300000, inc = opts.incrementMs || 2000;
  db.prepare(`INSERT INTO games (id, white_id, black_id, mode, level, rated, status, fen, moves, clock_ms, increment_ms, white_ms, black_ms, turn_started_at, started_at, tournament_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, opts.whiteId, opts.blackId || null, opts.mode || 'online', opts.level || null,
    opts.rated === 0 ? 0 : 1, opts.blackId ? 'playing' : 'waiting',
    new Chess().fen(), '[]', clock, inc, clock, clock,
    opts.blackId ? now() : null, opts.blackId ? now() : null, opts.tournamentId || null);
  return publicGame(row(id));
}

function joinGame(id, userId) {
  const g = row(id);
  if (!g) return { error: 'no such game' };
  if (g.status !== 'waiting') return { error: 'game is not open' };
  if (g.white_id === userId) return { error: 'you are already in this game' };
  db.prepare('UPDATE games SET black_id = ?, status = ?, started_at = ?, turn_started_at = ? WHERE id = ?')
    .run(userId, 'playing', now(), now(), id);
  return { game: publicGame(row(id)) };
}

function clockLeft(g) {
  const turn = g.moves.length % 2 === 0 ? 'w' : 'b';
  const base = turn === 'w' ? g.white_ms : g.black_ms;
  const elapsed = g.turn_started_at ? Date.now() - Date.parse(g.turn_started_at) : 0;
  return { turn: turn, left: Math.max(0, base - elapsed) };
}

/* The server is the only judge of legality, turn order and time. */
function applyMove(id, userId, mv) {
  const g = hydrate(row(id));
  if (!g) return { error: 'no such game' };
  if (g.status !== 'playing') return { error: 'game is not in play' };
  const chess = new Chess(g.fen);
  const turn = chess.turn();
  const isWhite = g.white_id === userId;
  const isBlack = g.black_id === userId;
  if (!isWhite && !isBlack) return { error: 'you are not in this game' };
  if ((turn === 'w') !== isWhite) return { error: 'not your turn' };
  const clk = clockLeft(g);
  if (clk.left <= 0) {
    finish(id, isWhite ? '0-1' : '1-0', 'flag');
    return { error: 'your time ran out', game: publicGame(row(id)) };
  }
  let made;
  try { made = chess.move({ from: mv.from, to: mv.to, promotion: mv.promotion || 'q' }); } catch (e) { made = null; }
  if (!made) return { error: 'illegal move' };
  const used = Date.now() - Date.parse(g.turn_started_at || now());
  const whiteMs = isWhite ? Math.max(0, g.white_ms - used) + g.increment_ms : g.white_ms;
  const blackMs = isBlack ? Math.max(0, g.black_ms - used) + g.increment_ms : g.black_ms;
  const moves = g.moves.concat([{ ply: g.moves.length + 1, side: turn, uci: made.from + made.to + (made.promotion || ''), san: made.san, at: now(), ms: used }]);
  db.prepare('UPDATE games SET fen = ?, moves = ?, white_ms = ?, black_ms = ?, turn_started_at = ? WHERE id = ?')
    .run(chess.fen(), JSON.stringify(moves), whiteMs, blackMs, now(), id);
  if (chess.in_checkmate()) {
    finish(id, turn === 'w' ? '1-0' : '0-1', 'checkmate');
  } else if (chess.in_stalemate()) {
    finish(id, '1/2-1/2', 'stalemate');
  } else if (chess.in_draw()) {
    finish(id, '1/2-1/2', 'draw');
  }
  return { game: publicGame(row(id)) };
}

function eloApply(elo, score, oppRating, k) {
  const e = 1 / (1 + Math.pow(10, (oppRating - elo) / 400));
  return Math.round(elo + k * (score - e));
}

function finish(id, result, reason) {
  const g = row(id);
  if (!g || g.status === 'finished') return publicGame(g);
  db.prepare('UPDATE games SET status = ?, result = ?, result_reason = ?, ended_at = ? WHERE id = ?')
    .run('finished', result, reason || 'finished', now(), id);
  const fresh = row(id);
  if (fresh.rated && fresh.black_id && fresh.mode === 'online') {
    const w = db.prepare('SELECT * FROM users WHERE id = ?').get(fresh.white_id);
    const b = db.prepare('SELECT * FROM users WHERE id = ?').get(fresh.black_id);
    if (w && b) {
      const sw = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
      const kw = w.rated_games < 10 ? 40 : 20, kb = b.rated_games < 10 ? 40 : 20;
      const aw = eloApply(w.rating, sw, b.rating, kw);
      const ab = eloApply(b.rating, 1 - sw, w.rating, kb);
      db.prepare('UPDATE users SET rating = ?, rated_games = rated_games + 1 WHERE id = ?').run(aw, w.id);
      db.prepare('UPDATE users SET rating = ?, rated_games = rated_games + 1 WHERE id = ?').run(ab, b.id);
      db.prepare('INSERT INTO rating_history (user_id, game_id, before, after, delta, opponent, at) VALUES (?,?,?,?,?,?,?)').run(w.id, id, w.rating, aw, aw - w.rating, b.handle, now());
      db.prepare('INSERT INTO rating_history (user_id, game_id, before, after, delta, opponent, at) VALUES (?,?,?,?,?,?,?)').run(b.id, id, b.rating, ab, ab - b.rating, w.handle, now());
      if (fresh.tournament_id) {
        /* arena scoring: win 2, draw 1, loss 0 */
        const bump = function (userId, score, won, drawn, lost) {
          db.prepare(`UPDATE tournament_entries SET played = played + 1, won = won + ?, drawn = drawn + ?, lost = lost + ?, score = score + ?
                      WHERE tournament_id = ? AND user_id = ?`).run(won, drawn, lost, score, fresh.tournament_id, userId);
        };
        const ws = sw === 1 ? [2, 1, 0, 0] : sw === 0.5 ? [1, 0, 1, 0] : [0, 0, 0, 1];
        const bs = sw === 1 ? [0, 0, 0, 1] : sw === 0.5 ? [1, 0, 1, 0] : [2, 1, 0, 0];
        bump(w.id, ws[0], ws[1], ws[2], ws[3]);
        bump(b.id, bs[0], bs[1], bs[2], bs[3]);
      }
    }
  }
  return publicGame(row(id));
}

function applyEngineMove(id, uci) {
  const g = hydrate(row(id));
  if (!g || g.status !== 'playing' || !uci) return null;
  const chess = new Chess(g.fen);
  let made;
  try { made = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch (e) { made = null; }
  if (!made) return null;
  const moves = g.moves.concat([{ ply: g.moves.length + 1, side: made.color, uci: made.from + made.to + (made.promotion || ''), san: made.san, at: now(), ms: 0 }]);
  db.prepare('UPDATE games SET fen = ?, moves = ?, turn_started_at = ? WHERE id = ?').run(chess.fen(), JSON.stringify(moves), now(), id);
  if (chess.in_checkmate()) finish(id, made.color === 'w' ? '1-0' : '0-1', 'checkmate');
  else if (chess.in_stalemate()) finish(id, '1/2-1/2', 'stalemate');
  else if (chess.in_draw()) finish(id, '1/2-1/2', 'draw');
  return publicGame(row(id));
}

module.exports = { createGame, joinGame, applyMove, applyEngineMove, finish, publicGame, row, hydrate, clockLeft };
