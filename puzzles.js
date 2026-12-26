'use strict';
const crypto = require('crypto');
const { Chess } = require('chess.js');
const db = require('./db');
const botMod = require('./bot');

const now = () => new Date().toISOString();
const engine = botMod.create();
let generating = false;
let engineReady = null;
function ensureEngine() {
  if (!engineReady) engineReady = engine.start().catch(function () { engineReady = null; });
  return engineReady;
}

function motifFromThemes(themes) {
  const t = themes || [];
  if (t.indexOf('mateIn1') >= 0) return 'mate in 1';
  if (t.indexOf('mateIn2') >= 0) return 'mate in 2';
  if (t.indexOf('mateIn3') >= 0) return 'mate in 3';
  if (t.indexOf('fork') >= 0) return 'fork';
  if (t.indexOf('pin') >= 0) return 'pin';
  if (t.indexOf('skewer') >= 0) return 'skewer';
  if (t.indexOf('discoveredAttack') >= 0) return 'discovered attack';
  if (t.indexOf('hangingPiece') >= 0) return 'hanging piece';
  if (t.indexOf('backRankMate') >= 0) return 'back rank';
  return 'tactic';
}
function difficultyFromRating(r) {
  if (r < 1100) return 'easy';
  if (r < 1600) return 'medium';
  if (r < 2100) return 'hard';
  return 'expert';
}
function insertPuzzle(p) {
  const id = p.id || ('pz_' + crypto.randomBytes(8).toString('base64url'));
  try {
    db.prepare(`INSERT OR IGNORE INTO puzzles (id, fen, side, solution, motif, difficulty, rating, source, themes, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).run(id, p.fen, p.side, p.solution, p.motif, difficultyFromRating(p.rating), p.rating, p.source, JSON.stringify(p.themes || []), now());
  } catch (e) { return null; }
  return id;
}

async function fetchLichessPuzzle() {
  const res = await fetch('https://lichess.org/api/puzzle/next', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('lichess HTTP ' + res.status);
  const data = await res.json();
  const puz = data.puzzle || data;
  const pgn = (data.game && data.game.pgn) || '';
  const moves = (pgn.match(/\d+\.\s*(\S+)/g) || []).map(function (m) { return m.replace(/^\d+\.\s*/, ''); });
  const chess = new Chess();
  const upto = puz.initialPly != null ? puz.initialPly : moves.length;
  for (let i = 0; i < upto; i++) {
    const san = moves[i];
    if (!san || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) break;
    try { chess.move(san); } catch (e) { return null; }
  }
  const solution = (puz.solution || [])[0];
  if (!solution) return null;
  const probe = new Chess(chess.fen());
  let made;
  try { made = probe.move({ from: solution.slice(0, 2), to: solution.slice(2, 4), promotion: solution[4] || 'q' }); } catch (e) { made = null; }
  if (!made) return null;
  return insertPuzzle({
    id: 'li_' + puz.id,
    fen: chess.fen(),
    side: chess.turn(),
    solution: solution,
    motif: motifFromThemes(puz.themes),
    rating: puz.rating || 1500,
    source: 'lichess',
    themes: puz.themes
  });
}

/* ---------- generated puzzles ----------
   A generated puzzle is proved, not guessed: the mating position is built and
   checked with exact rules, then the mating piece is put back on an earlier
   square, and the result is only kept when the position is legal, the move
   mates, and no other move mates. Stockfish has to agree that this move is its
   own best move before the puzzle is stored, so no unsound puzzle is served. */

const FILES = 'abcdefgh';
const sqName = function (f, r) { return FILES[f] + r; };

function emptyBoard() {
  const b = {};
  for (let f = 0; f < 8; f++) for (let r = 1; r <= 8; r++) b[sqName(f, r)] = null;
  return b;
}
function toFen(board, turn) {
  let placement = '';
  for (let r = 8; r >= 1; r--) {
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const pc = board[sqName(f, r)];
      if (!pc) { empty++; continue; }
      if (empty) { placement += empty; empty = 0; }
      placement += pc;
    }
    if (empty) placement += empty;
    if (r > 1) placement += '/';
  }
  return placement + ' ' + (turn || 'b') + ' - - 0 1';
}
function safeChess(fen) {
  try { const c = new Chess(fen); if (c.moves().length === 0 && !c.in_checkmate() && !c.in_stalemate()) return null; return c; } catch (e) { return null; }
}
function matingMoves(chess) {
  return chess.moves({ verbose: true }).filter(function (m) {
    const probe = new Chess(chess.fen());
    probe.move(m.san);
    return probe.in_checkmate();
  });
}

/* Templates for a real checkmate with white to move and black mated. */
const MATE_TEMPLATES = [
  { name: 'back rank', pieces: { g8: 'k', f7: 'p', g7: 'p', h7: 'p', e8: 'R', a1: 'K' }, to: 'e8', rating: 800 },
  { name: 'queen and king', pieces: { a8: 'k', b6: 'K', b7: 'Q' }, to: 'b7', rating: 750 },
  { name: 'queen and king', pieces: { h8: 'k', g6: 'K', g7: 'Q' }, to: 'g7', rating: 750 },
  { name: 'ladder', pieces: { h8: 'k', g7: 'R', a8: 'R', c3: 'K' }, to: 'a8', rating: 800 },
  { name: 'rook on the eighth', pieces: { d8: 'k', c7: 'p', d7: 'p', e7: 'p', a8: 'R', h1: 'K' }, to: 'a8', rating: 850 },
  { name: 'queen next to the king', pieces: { c8: 'k', b7: 'p', c7: 'p', d7: 'p', d6: 'Q', a2: 'K' }, to: 'd6', rating: 900 },
  { name: 'two rooks', pieces: { g8: 'k', f7: 'p', g7: 'p', h7: 'p', a7: 'R', b8: 'R', e2: 'K' }, to: 'b8', rating: 850 }
];

function buildPuzzleFromTemplate(tpl, rng) {
  const board = emptyBoard();
  Object.keys(tpl.pieces).forEach(function (sq) { board[sq] = tpl.pieces[sq]; });
  const mateFen = toFen(board, 'b');
  const matePos = safeChess(mateFen);
  if (!matePos || !matePos.in_checkmate()) return null;

  const piece = tpl.pieces[tpl.to];
  const toFile = tpl.to.charCodeAt(0) - 97, toRank = Number(tpl.to[1]);
  const fromSquares = [];
  for (let f = 0; f < 8; f++) for (let r = 1; r <= 8; r++) {
    if (f === toFile && r === toRank) continue;
    const from = sqName(f, r);
    if (board[from]) continue;
    if (piece === 'p' && (r === 1 || r === 8)) continue;
    fromSquares.push(from);
  }
  /* shuffle so the generator does not always give the same puzzle */
  for (let i = fromSquares.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = fromSquares[i]; fromSquares[i] = fromSquares[j]; fromSquares[j] = t;
  }
  for (const from of fromSquares) {
    const before = Object.assign({}, board);
    before[tpl.to] = null;
    before[from] = piece;
    const fen = toFen(before, 'w');
    const chess = safeChess(fen);
    if (!chess) continue;
    if (chess.in_check()) continue;                 /* the solver must not be in check */
    const mates = matingMoves(chess);
    if (mates.length !== 1) continue;               /* exactly one winning line */
    const m = mates[0];
    if (m.from !== from || m.to !== tpl.to) continue;
    return { fen: fen, uci: m.from + m.to + (m.promotion || ''), motif: 'mate in 1',
             rating: tpl.rating + Math.floor(rng() * 120), theme: 'mateIn1' };
  }
  return null;
}

async function generatePuzzle(opts) {
  const rng = (opts && opts.rng) || Math.random;
  try { await ensureEngine(); } catch (e) {}
  for (let attempt = 0; attempt < 40; attempt++) {
    const tpl = MATE_TEMPLATES[Math.floor(rng() * MATE_TEMPLATES.length)];
    const made = buildPuzzleFromTemplate(tpl, rng);
    if (!made) continue;
    let best = null;
    try { best = await engine.search(made.fen, 'l3'); } catch (e) { best = null; }
    if (!best || best.slice(0, 4) !== made.uci.slice(0, 4)) continue;
    const id = insertPuzzle({
      fen: made.fen, side: 'w', solution: made.uci, motif: made.motif,
      rating: made.rating, source: 'generated', themes: [made.theme]
    });
    if (id) return id;
  }
  return null;
}

function stockCount() { return db.prepare('SELECT COUNT(*) c FROM puzzles').get().c; }

/* Fill the stock in the background: the request path only ever reads what is
   already there, so a player never waits on the engine. */
async function fillStock(min) {
  let made = 0;
  while (stockCount() < min && made < 40) {
    let id = null;
    if (online) { try { id = await fetchLichessPuzzle(); } catch (e) { id = null; } }
    if (!id) id = await generatePuzzle();
    if (!id) break;
    made++;
  }
  return stockCount();
}

async function ensureStock(min) {
  const count = stockCount();
  if (count >= min) return count;
  if (!generating) {
    generating = true;
    fillStock(min).catch(function () {}).then(function () { generating = false; });
  }
  return count;
}

let online = true;
function setOnline(v) { online = !!v; }

function nextPuzzle(user) {
  const seen = db.prepare('SELECT puzzle_id FROM puzzle_attempts WHERE user_id = ?').all(user.id).map(function (r) { return r.puzzle_id; });
  const rows = db.prepare('SELECT * FROM puzzles ORDER BY ABS(rating - ?) ASC, RANDOM() LIMIT 60').all(user.puzzle_rating || 1200);
  for (const p of rows) if (seen.indexOf(p.id) < 0) return p;
  return null;
}
function publicPuzzle(p) {
  return { id: p.id, fen: p.fen, side: p.side, motif: p.motif, difficulty: p.difficulty, rating: p.rating, source: p.source };
}
function submit(user, puzzleId, uci) {
  const p = db.prepare('SELECT * FROM puzzles WHERE id = ?').get(puzzleId);
  if (!p) return { error: 'no such puzzle' };
  const already = db.prepare('SELECT 1 FROM puzzle_attempts WHERE user_id = ? AND puzzle_id = ?').get(user.id, puzzleId);
  if (already) return { error: 'already attempted' };
  const solved = String(uci || '') === p.solution ? 1 : 0;
  db.prepare('INSERT INTO puzzle_attempts (user_id, puzzle_id, solved, at) VALUES (?,?,?,?)').run(user.id, puzzleId, solved, now());
  db.prepare('UPDATE puzzles SET plays = plays + 1, solves = solves + ? WHERE id = ?').run(solved, puzzleId);
  const pr = user.puzzle_rating || 1200;
  const expected = 1 / (1 + Math.pow(10, (p.rating - pr) / 400));
  const next = Math.max(400, Math.round(pr + 32 * (solved - expected)));
  db.prepare('UPDATE users SET puzzle_rating = ? WHERE id = ?').run(next, user.id);
  return { solved: !!solved, solution: p.solution, motif: p.motif, puzzleRatingBefore: pr, puzzleRatingAfter: next, delta: next - pr };
}

module.exports = { ensureStock, fillStock, stockCount, setOnline, nextPuzzle, submit, publicPuzzle, fetchLichessPuzzle, generatePuzzle, motifFromThemes, difficultyFromRating };
