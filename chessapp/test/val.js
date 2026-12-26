const { Chess } = require('chess.js');
function matesIn1(fen){const c=new Chess(fen);const o=[];for(const m of c.moves({verbose:true})){const d=new Chess(fen);d.move({from:m.from,to:m.to,promotion:m.promotion});if(d.in_checkmate())o.push(m);}return o;}
function mateIn2Keys(fen){const c=new Chess(fen);const k=[];for(const m of c.moves({verbose:true})){const d1=new Chess(fen);d1.move({from:m.from,to:m.to,promotion:m.promotion});if(d1.in_checkmate()||d1.in_stalemate()||d1.in_draw())continue;const reps=d1.moves({verbose:true});if(!reps.length)continue;let all=true;for(const r of reps){const d2=new Chess(d1.fen());d2.move({from:r.from,to:r.to,promotion:r.promotion});if(!matesIn1(d2.fen()).length){all=false;break;}}if(all)k.push(m);}return k;}
const C = [
 "6k1/5ppp/8/8/8/8/8/R6K w - - 0 1",
 "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
 "6k1/8/6K1/8/8/8/8/R7 w - - 0 1",
 "8/8/8/8/8/8/1R6/1R4K1 w - - 0 1",
 "7k/R7/6K1/8/8/8/8/8 w - - 0 1",
 "1k6/8/1K6/8/8/8/8/7R w - - 0 1",
 "7k/8/6K1/8/8/8/8/4Q3 w - - 0 1",
 "6rk/6pp/8/8/8/8/8/6NK w - - 0 1",
 "7k/8/5K2/8/8/8/8/7Q w - - 0 1",
 "6k1/8/5K2/8/8/8/8/7Q w - - 0 1",
 "5rk1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
 "7k/8/8/8/8/8/1R6/1R5K w - - 0 1",
 "6k1/8/6K1/8/8/8/8/1R6 w - - 0 1",
 "k7/8/2K5/8/8/8/8/7Q w - - 0 1",
 "k7/8/8/1K6/8/8/8/7Q w - - 0 1",
 "8/8/8/8/8/1K6/8/k6R w - - 0 1",
 "6k1/6pp/8/8/8/8/8/R5K1 w - - 0 1",
 "5k2/8/5K2/8/8/8/8/7R w - - 0 1",
 "8/8/8/8/8/5K2/8/4k2R w - - 0 1",
 "3k4/8/3K4/8/8/8/8/7R w - - 0 1",
];
for (const f of C) {
  try {
    const m1 = matesIn1(f), k2 = mateIn2Keys(f);
    console.log(JSON.stringify({fen:f, m1:m1.map(m=>m.san), k2:k2.map(m=>m.san)}));
  } catch(e) { console.log('ERR', f, e.message); }
}
