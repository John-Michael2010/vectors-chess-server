const { Chess } = require('chess.js');
const sq = (f, r) => String.fromCharCode(97 + f) + (r + 1);
function matesIn1(fen) {
  const c = new Chess(fen); const out = [];
  for (const m of c.moves({ verbose: true })) { const d = new Chess(fen); d.move({ from: m.from, to: m.to, promotion: m.promotion }); if (d.in_checkmate()) out.push(m); }
  return out;
}
function mateIn2Keys(fen) {
  const c = new Chess(fen); const keys = [];
  for (const m of c.moves({ verbose: true })) {
    const d1 = new Chess(fen); d1.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (d1.in_checkmate() || d1.in_stalemate() || d1.in_draw()) continue;
    const reps = d1.moves({ verbose: true }); if (!reps.length) continue;
    let all = true;
    for (const r of reps) { const d2 = new Chess(d1.fen()); d2.move({ from: r.from, to: r.to, promotion: r.promotion }); if (!matesIn1(d2.fen()).length) { all = false; break; } }
    if (all) keys.push(m);
  }
  return keys;
}
const knightDist = (a, b) => {
  const dx = Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), dy = Math.abs(+a[1] - +b[1]);
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};
// ---- queen mate-in-1 with unique solution
console.log('== unique Q mate-in-1 ==');
let found1 = [];
const edges = [];
for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) { if (f===0||f===7||r===0||r===7) edges.push([f,r]); }
outer:
for (const [bf, br] of edges) {
  for (let wf = 0; wf < 8; wf++) for (let wr = 0; wr < 8; wr++) {
    const bk = sq(bf, br), wk = sq(wf, wr);
    if (bk === wk) continue;
    if (Math.max(Math.abs(bf-wf), Math.abs(br-wr)) < 2) continue; // kings must not touch
    for (let qf = 0; qf < 8; qf++) for (let qr = 0; qr < 8; qr++) {
      const q = sq(qf, qr);
      if (q === bk || q === wk) continue;
      if (Math.max(Math.abs(qf-bf), Math.abs(qr-br)) < 1) continue;
      const fen = `8/8/8/8/8/8/8/8 w - - 0 1`.replace('8/8/8/8/8/8/8/8', (function(){
        const rows = [];
        for (let r = 7; r >= 0; r--) { let row = ''; for (let f = 0; f < 8; f++) { const s = sq(f, r); row += s === wk ? 'K' : s === bk ? 'k' : s === q ? 'Q' : '1'; } rows.push(row.replace(/1+/g, m => String(m.length))); }
        return rows.join('/');
      })());
      const c = new Chess(fen);
      if (c.in_check()) continue;
      const m1 = matesIn1(fen);
      if (m1.length === 1) { found1.push({ fen, san: m1[0].san, key: m1[0].from + m1[0].to }); if (found1.length >= 400) break outer; }
    }
  }
}
// prefer queen key moves at knight distance, king boxed
const nice1 = found1.filter(p => p.key[0] === 'q').filter(p => knightDist(p.key.slice(0,2), p.fen.split(' ')[0].split('/').length ? findBK(p.fen) : 'a1'));
function findBK(fen) {
  const c = new Chess(fen);
  for (const row of c.board()) for (const s of row) if (s && s.type === 'k') return s.square;
}
const nn = found1.filter(p => { const bk = findBK(p.fen); return p.key[0] === 'q' && knightDist(p.key.slice(0,2), bk); });
console.log('total unique Q m1:', found1.length, ' knight-dist keys:', nn.length);
console.log(nn.slice(0, 6).map(p => p.fen + '   -> ' + p.san).join('\n'));
console.log('sample others:', found1.slice(0,3).map(p=>p.fen+' -> '+p.san).join(' | '));

// ---- queen mate-in-2, unique key, key is a knight-move queen move
console.log('\n== unique Q mate-in-2 (knight-distance keys) ==');
const out2 = [];
for (const [bf, br] of edges) {
  for (let wf = 0; wf < 8; wf++) for (let wr = 0; wr < 8; wr++) {
    const bk = sq(bf, br), wk = sq(wf, wr);
    if (bk === wk) continue;
    if (Math.max(Math.abs(bf-wf), Math.abs(br-wr)) < 2) continue;
    for (let qf = 0; qf < 8; qf++) for (let qr = 0; qr < 8; qr++) {
      const q = sq(qf, qr);
      if (q === bk || q === wk) continue;
      if (Math.max(Math.abs(qf-bf), Math.abs(qr-br)) < 1) continue;
      const rows = [];
      for (let r = 7; r >= 0; r--) { let row = ''; for (let f = 0; f < 8; f++) { const s = sq(f, r); row += s === wk ? 'K' : s === bk ? 'k' : s === q ? 'Q' : '1'; } rows.push(row.replace(/1+/g, m => String(m.length))); }
      const fen = rows.join('/') + ' w - - 0 1';
      const c = new Chess(fen);
      if (c.in_check()) continue;
      if (matesIn1(fen).length) continue;
      const keys = mateIn2Keys(fen);
      if (keys.length !== 1) continue;
      const k = keys[0];
      if (k.from[0] !== 'q') continue;
      if (!knightDist(k.from, bk) && !knightDist(k.to, bk)) continue;
      out2.push({ fen, san: k.san, key: k.from + k.to, knightKey: knightDist(k.to, bk) });
      if (out2.length > 60) break;
    }
  }
  if (out2.length > 60) break;
}
console.log('candidates:', out2.length);
console.log(out2.slice(0, 8).map(p => `${p.fen}  -> ${p.san}  (knightKey=${p.knightKey})`).join('\n'));
