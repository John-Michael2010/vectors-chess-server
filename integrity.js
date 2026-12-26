'use strict';
const { Chess } = require('chess.js');
const db = require('./db');
const botMod = require('./bot');

const now = () => new Date().toISOString();
const engine = botMod.create();
let chain = Promise.resolve();

function winPct(cp) { const c = Math.max(-1500, Math.min(1500, cp || 0)); return 1 / (1 + Math.exp(-0.00368208 * c)); }
function accuracy(bestCp, playedCp) {
  const drop = Math.abs(winPct(bestCp) - winPct(playedCp)) * 100;
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));
}
function median(a) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); }
function stdev(a) { if (a.length < 2) return 0; const mean = a.reduce((x, y) => x + y, 0) / a.length; return Math.round(Math.sqrt(a.reduce((x, y) => x + (y - mean) * (y - mean), 0) / (a.length - 1))); }

async function analyseSide(moves, side) {
  const mine = moves.filter(m => m.side === side);
  const out = [];
  for (const m of mine) {
    const after = new Chess(m.fenAfter);
    if (after.in_checkmate()) { out.push({ uci: m.uci, top: true, ms: m.ms, terminal: true }); continue; }
    const best = await engine.search(m.fenBefore, 'l9');
    out.push({ uci: m.uci, top: best === m.uci, bestUci: best, ms: m.ms });
  }
  const tops = out.filter(o => o.top).length;
  const times = mine.map(m => m.ms);
  return {
    moves: out.length,
    topMatchRate: out.length ? Math.round((tops / out.length) * 100) / 100 : 0,
    topMatches: tops,
    medianMs: median(times),
    stdevMs: stdev(times),
    instantStrong: out.filter(o => o.top && o.ms < 900 && (o.legal || 20) >= 15).length
  };
}

function scoreReport(white, black) {
  const flags = [];
  const worst = (white.topMatchRate >= black.topMatchRate) ? { side: 'white', m: white } : { side: 'black', m: black };
  if (worst.m.moves >= 8 && worst.m.topMatchRate >= 0.8) flags.push({ code: 'engine-match-high', weight: 30, detail: worst.side + ' played the engine top move on ' + worst.m.topMatches + ' of ' + worst.m.moves });
  if (worst.m.instantStrong >= 3) flags.push({ code: 'instant-strong', weight: 25, detail: worst.m.instantStrong + ' near-instant top moves' });
  if (worst.m.moves >= 8 && worst.m.stdevMs < 150) flags.push({ code: 'uniform-timing', weight: 15, detail: 'think-time spread only ' + worst.m.stdevMs + 'ms' });
  if (worst.m.moves >= 8 && worst.m.medianMs < 700) flags.push({ code: 'very-fast', weight: 15, detail: 'median think time ' + worst.m.medianMs + 'ms' });
  const score = Math.max(0, Math.min(100, 100 - flags.reduce((a, f) => a + f.weight, 0)));
  return { score, verdict: score >= 85 ? 'clean' : score >= 65 ? 'review' : 'high', flags, flaggedSide: worst.side };
}

function analyseGame(gameId) {
  const g = db.prepare('SELECT * FROM games WHERE id = ?').get(gameId);
  if (!g || g.status !== 'finished' || !g.black_id || g.mode !== 'online') return Promise.resolve(null);
  const rebuilt = [];
  const chess = new Chess();
  for (const m of JSON.parse(g.moves || '[]')) {
    const before = chess.fen();
    const made = chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] || 'q' });
    if (!made) break;
    rebuilt.push({ side: made.color, uci: m.uci, ms: m.ms || 0, legal: new Chess(before).moves().length, fenBefore: before, fenAfter: chess.fen() });
  }
  return engine.start().then(async function () {
    const white = await analyseSide(rebuilt, 'w');
    const black = await analyseSide(rebuilt, 'b');
    const rep = scoreReport(white, black);
    const flaggedUser = rep.flaggedSide === 'white' ? g.white_id : g.black_id;
    db.prepare(`INSERT INTO integrity_reports (game_id, user_id, score, verdict, metrics, flags, status, created_at)
      VALUES (?,?,?,?,?,?, 'open', ?)
      ON CONFLICT(game_id) DO UPDATE SET score=excluded.score, verdict=excluded.verdict, metrics=excluded.metrics, flags=excluded.flags, created_at=excluded.created_at`)
      .run(gameId, flaggedUser, rep.score, rep.verdict, JSON.stringify({ white, black }), JSON.stringify(rep.flags), now());
    return rep;
  });
}

function schedule(gameId) {
  chain = chain.then(function () { return analyseGame(gameId).catch(function (e) { console.error('integrity failed for', gameId, e.message); }); });
  return chain;
}

module.exports = { analyseGame, schedule, analyseSide, scoreReport };
