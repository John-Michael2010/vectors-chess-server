const { Chess } = require('chess.js');
const sq = (f, r) => String.fromCharCode(97 + f) + (r + 1);
function matesIn1(fen){const c=new Chess(fen);const o=[];for(const m of c.moves({verbose:true})){const d=new Chess(fen);d.move({from:m.from,to:m.to,promotion:m.promotion});if(d.in_checkmate())o.push(m);}return o;}
function mateIn2Keys(fen){const c=new Chess(fen);const k=[];for(const m of c.moves({verbose:true})){const d1=new Chess(fen);d1.move({from:m.from,to:m.to,promotion:m.promotion});if(d1.in_checkmate()||d1.in_stalemate()||d1.in_draw())continue;const reps=d1.moves({verbose:true});if(!reps.length)continue;let all=true;for(const r of reps){const d2=new Chess(d1.fen());d2.move({from:r.from,to:r.to,promotion:r.promotion});if(!matesIn1(d2.fen()).length){all=false;break;}}if(all)k.push(m);}return k;}
function build(wk, bk, pieces){ const rows=[]; for(let r=7;r>=0;r--){let row='';for(let f=0;f<8;f++){const s=sq(f,r);row += s===wk?'K':s===bk?'k':(pieces[s]||'1');}rows.push(row.replace(/1+/g, m=>String(m.length)));} return rows.join('/')+' w - - 0 1'; }
// extra mate-in-1 candidates
const extra1 = [
  "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1",
  "6rk/6pp/8/8/8/8/8/5N1K w - - 0 1",
  "7k/6pp/8/8/8/8/8/5BK1 w - - 0 1",
  "7k/8/6K1/8/8/8/8/2B4Q w - - 0 1",
  "k7/8/1K6/8/8/8/8/7Q w - - 0 1",
  "k7/2K5/8/8/8/8/8/7Q w - - 0 1",
];
console.log('== extra mate-in-1 ==');
for (const f of extra1) { const m1 = matesIn1(f); console.log(JSON.stringify({fen:f, m1:m1.map(m=>m.san), n:m1.length})); }

// targeted search for unique mate-in-2 with a queen key
console.log('\n== mate-in-2 search ==');
const t0 = Date.now();
const edge = [];
for (let f=0;f<8;f++) for (let r=0;r<8;r++) if (f===0||f===7||r===0||r===7) edge.push([f,r]);
const found = [];
const knight = (a,b)=>{const dx=Math.abs(a.charCodeAt(0)-b.charCodeAt(0)),dy=Math.abs(+a[1]-+b[1]);return (dx===1&&dy===2)||(dx===2&&dy===1);};
outer:
for (const [bf,br] of edge) {
  for (const [wf,wr] of edge.concat([[3,3],[3,4],[4,3],[4,4],[2,3],[3,2]])) {
    const bk=sq(bf,br), wk=sq(wf,wr);
    if (bk===wk) continue;
    const kd = Math.max(Math.abs(bf-wf), Math.abs(br-wr));
    if (kd < 2 || kd > 4) continue;
    for (let qf=0;qf<8;qf++) for (let qr=0;qr<8;qr++) {
      const q=sq(qf,qr);
      if (q===bk||q===wk) continue;
      if (Math.max(Math.abs(qf-bf), Math.abs(qr-br)) < 1) continue;
      if (!knight(q,bk)) continue;   // queen already at knight distance (ladder rule)
      const fen = build(wk,bk,{[q]:'Q'});
      if (new Chess(fen).in_check()) continue;
      if (matesIn1(fen).length) continue;
      const keys = mateIn2Keys(fen);
      if (keys.length !== 1) continue;
      const k = keys[0];
      if (k.from[0] !== 'q') continue;
      found.push({fen, san:k.san, from:k.from, to:k.to});
      if (found.length >= 6) break outer;
      if (Date.now()-t0 > 95000) break outer;
    }
  }
}
console.log('elapsed', Date.now()-t0, 'ms  found', found.length);
found.forEach(f => console.log(f.fen + '   key=' + f.san + ' (' + f.from + f.to + ')'));
