'use strict';
/* Game analysis: every move of a finished game is replayed, the engine's
   evaluation before and after each move is compared, and the difference is
   turned into blunders, mistakes, inaccuracies and an accuracy percentage.
   This is coaching, not a verdict: the numbers say how much a move cost, they
   do not say why a person played it. */
const { Chess } = require('chess.js');
const db = require('./db');
const botMod = require('./bot');

const engine = botMod.create();
let engineReady = null;
function ensureEngine() {
  if (!engineReady) engineReady = engine.start().catch(function () { engineReady = null; });
  return engineReady;
}

const MATE_CP = 10000;

function cpOf(res) {
  if (!res) return 0;
  if (res.mate != null) return res.mate > 0 ? MATE_CP - res.mate * 100 : -MATE_CP - res.mate * 100;
  return res.cp == null ? 0 : res.cp;
}
/* win probability from the mover's point of view */
function winProb(cp) {
  return 1 / (1 + Math.exp(-cp / 300));
}

function classify(loss) {
  if (loss >= 300) return 'blunder';
  if (loss >= 150) return 'mistake';
  if (loss >= 70) return 'inaccuracy';
  if (loss <= 10) return 'best';
  return 'good';
}

async function analyseGame(gameId) {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId);
  if (!g) throw new Error('no such game');
  const moves = JSON.parse(g.moves || '[]');
  if (!moves.length) throw new Error('that game has no moves to analyse');
  await ensureEngine();

  const chess = new Chess();
  const plies = [];
  for (const m of moves) {
    const before = chess.fen();
    let made;
    try { made = chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] || 'q' }); } catch (e) { break; }
    plies.push({ uci: m.uci, san: made.san, side: made.color, before: before, after: chess.fen(), ms: m.ms || 0 });
  }

  const out = [];
  const summary = {
    white: { blunders: 0, mistakes: 0, inaccuracies: 0, best: 0, moves: 0, accuracySum: 0 },
    black: { blunders: 0, mistakes: 0, inaccuracies: 0, best: 0, moves: 0, accuracySum: 0 }
  };
  let prevAfter = null;
  for (let i = 0; i < plies.length; i++) {
    const p = plies[i];
    /* evaluation of the position before the move, from the mover's side */
    let before;
    if (prevAfter != null) before = -prevAfter;      /* the last search already told us */
    else before = cpOf(await engine.searchEval(p.before, 'l3'));
    const after = cpOf(await engine.searchEval(p.after, 'l3'));
    const loss = Math.max(0, Math.round(before - (-after)));
    const quality = classify(loss);
    const acc = Math.max(0, Math.min(100, 100 * (1 - Math.abs(winProb(before) - winProb(-after)))));
    const s = summary[p.side === 'w' ? 'white' : 'black'];
    s.moves++;
    s.accuracySum += acc;
    if (quality === 'blunder') s.blunders++;
    else if (quality === 'mistake') s.mistakes++;
    else if (quality === 'inaccuracy') s.inaccuracies++;
    else if (quality === 'best') s.best++;
    out.push({ ply: i + 1, side: p.side, san: p.san, uci: p.uci, loss: loss, quality: quality, accuracy: Math.round(acc) });
    prevAfter = after;
  }

  const res = {
    gameId: gameId,
    engine: 'Stockfish (server)',
    method: 'engine evaluation before and after every move, win-probability difference for accuracy',
    plies: out,
    white: {
      moves: summary.white.moves,
      accuracy: summary.white.moves ? Math.round(summary.white.accuracySum / summary.white.moves) : 0,
      blunders: summary.white.blunders, mistakes: summary.white.mistakes,
      inaccuracies: summary.white.inaccuracies, best: summary.white.best
    },
    black: {
      moves: summary.black.moves,
      accuracy: summary.black.moves ? Math.round(summary.black.accuracySum / summary.black.moves) : 0,
      blunders: summary.black.blunders, mistakes: summary.black.mistakes,
      inaccuracies: summary.black.inaccuracies, best: summary.black.best
    },
    at: new Date().toISOString()
  };
  return res;
}

module.exports = { analyseGame, classify, winProb };
