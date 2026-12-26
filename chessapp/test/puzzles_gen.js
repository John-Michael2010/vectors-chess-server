const { Chess } = require('chess.js');

function legalMoves(fen) { const c = new Chess(fen); return c.moves({ verbose: true }); }
function after(fen, m) { const c = new Chess(fen); c.move({ from: m.from, to: m.to, promotion: m.promotion }); return c.fen(); }

function matesIn1(fen) {
  const out = [];
  for (const m of legalMoves(fen)) {
    const c = new Chess(fen);
    c.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (c.in_checkmate()) out.push(m);
  }
  return out;
}
// keys that force mate on white's next move regardless of black's reply
function mateIn2Keys(fen) {
  const keys = [];
  for (const m of legalMoves(fen)) {
    const c1 = new Chess(fen);
    c1.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (c1.in_checkmate() || c1.in_stalemate() || c1.in_draw()) continue;
    const replies = c1.moves({ verbose: true });
    if (!replies.length) continue;
    let all = true;
    for (const r of replies) {
      const c2 = new Chess(c1.fen());
      c2.move({ from: r.from, to: r.to, promotion: r.promotion });
      if (!matesIn1(c2.fen()).length) { all = false; break; }
    }
    if (all) keys.push(m);
  }
  return keys;
}
function desc(fen) {
  const c = new Chess(fen);
  const m1 = matesIn1(fen);
  const k2 = mateIn2Keys(fen);
  return { fen, m1: m1.map(m => m.san), k2: k2.map(m => m.san), k2u: k2.length === 1 };
}
const cands = [
  "6k1/5ppp/8/8/8/8/8/R6K w - - 0 1",
  "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
  "7k/8/6K1/8/8/8/8/7Q w - - 0 1",
  "6k1/8/6K1/8/8/8/8/R7 w - - 0 1",
  "6k1/R7/8/8/8/8/8/1R5K w - - 0 1",
  "7k/R7/6K1/8/8/8/8/8 w - - 0 1",
  "8/8/8/8/8/8/1R6/1R4K1 w - - 0 1",
  "6k1/6pp/8/8/8/8/8/R5K1 w - - 0 1",
  "5rk1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
  "r5k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
  "3q2k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
  "6k1/8/6K1/8/8/8/8/1R6 w - - 0 1",
  "7k/8/8/8/8/8/1R6/1R5K w - - 0 1",
  "8/8/8/8/8/1k6/8/K1R5 w - - 0 1",
  "1k6/8/1K6/8/8/8/8/7R w - - 0 1",
  "8/8/8/8/8/2k5/8/K1R5 w - - 0 1",
];
console.log('=== handcrafted ===');
for (const f of cands) { const d = desc(f); console.log(JSON.stringify(d)); }
