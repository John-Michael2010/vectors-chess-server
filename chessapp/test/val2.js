const { Chess } = require('chess.js');
function m1(fen){const c=new Chess(fen);const o=[];for(const m of c.moves({verbose:true})){const d=new Chess(fen);d.move({from:m.from,to:m.to,promotion:m.promotion});if(d.in_checkmate())o.push(m.san);}return o;}
function keys2(fen){const c=new Chess(fen);const k=[];for(const m of c.moves({verbose:true})){const d1=new Chess(fen);d1.move({from:m.from,to:m.to,promotion:m.promotion});if(d1.in_checkmate()||d1.in_stalemate()||d1.in_draw())continue;const reps=d1.moves({verbose:true});if(!reps.length)continue;let all=true;for(const r of reps){const d2=new Chess(d1.fen());d2.move({from:r.from,to:r.to,promotion:r.promotion});if(!m1(d2.fen()).length){all=false;break;}}if(all)k.push(m.san);}return k;}
function check(fen,label){
  const c=new Chess(fen);
  const sideNotToMove = c.turn()==='w' ? 'b' : 'w';
  // is the side not to move in check? build a flipped probe by playing a null-ish test:
  const probe = new Chess(fen);
  // check by asking: does the side to move have a move capturing the enemy king? no -> use attack test
  const enemyKingSq = (()=>{ for(const row of probe.board()) for(const p of row) if(p && p.type==='k' && p.color===sideNotToMove) return p.square; })();
  const attacked = probe.moves({verbose:true}).some(m=>m.to===enemyKingSq);
  const legal = (()=>{try{new Chess(fen).fen();return true}catch(e){return false}})();
  console.log(label.padEnd(22), 'legal='+legal, 'oppInCheck='+attacked, 'm1='+JSON.stringify(m1(fen)), 'keys2='+JSON.stringify(keys2(fen).slice(0,4)), 'n2='+keys2(fen).length);
}
console.log('--- mate in 1 candidates ---');
["6k1/5ppp/8/8/8/8/8/R6K w - - 0 1","6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1","7k/8/6K1/8/8/8/8/4Q3 w - - 0 1","6k1/8/6K1/8/8/8/8/R7 w - - 0 1","8/8/8/8/8/8/1R6/1R4K1 w - - 0 1","6rk/6pp/8/6N1/8/8/8/7K w - - 0 1","1k6/8/1K6/8/8/8/8/7R w - - 0 1","3k4/8/3K4/8/8/8/8/7R w - - 0 1"].forEach((f,i)=>check(f,'m1 #'+(i+1)));
console.log('--- mate in 2 candidates ---');
["6k1/8/8/5K2/8/8/8/1R6 w - - 0 1","7k/8/8/5K2/8/8/8/1R6 w - - 0 1","6k1/8/5K2/8/8/8/8/7Q w - - 0 1","7k/8/8/8/8/8/1R6/1R5K w - - 0 1","6k1/8/8/5K2/8/8/8/7Q w - - 0 1","7k/8/8/8/8/5K2/8/7R w - - 0 1","6k1/8/8/8/8/5K2/8/7R w - - 0 1","8/8/8/8/3k4/8/8/K2R4 w - - 0 1"].forEach((f,i)=>check(f,'m2 #'+(i+1)));
console.log('--- lesson positions ---');
["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1","6k1/8/8/8/3N4/8/8/6K1 w - - 0 1","6k1/8/8/8/3Q4/8/8/6K1 w - - 0 1","6k1/8/8/8/3P4/8/8/6K1 w - - 0 1","4k3/8/8/8/8/8/8/4R1K1 b - - 0 1","7k/5Q2/6K1/8/8/8/8/8 b - - 0 1","7k/6Q1/6K1/8/8/8/8/8 b - - 0 1","7k/8/6K1/8/8/8/8/7Q w - - 0 1","8/3Q4/8/4k3/8/8/8/6K1 w - - 0 1","8/8/8/4k3/8/8/8/K6R w - - 0 1","r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 4 4"].forEach((f,i)=>check(f,'lesson '+(i+1)));
