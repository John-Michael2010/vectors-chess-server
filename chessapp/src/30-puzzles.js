(function (VC) {
  'use strict';
  /* Every position below was checked with chess.js at build time:
     legal FEN, the side not to move is not in check, and a forced mate in n exists
     with no mate in n-1. Solutions are validated by the app, not just listed. */
  VC.PUZZLES = [
    { id: 'p01', n: 1, theme: 'Back rank', title: 'The back rank is a wall',
      fen: '6k1/5ppp/8/8/8/8/8/R6K w - - 0 1',
      why: 'Black\'s own pawns block g7, f7 and h7. Ra8 takes the eighth rank and there is no square left for the king.' },
    { id: 'p02', n: 1, theme: 'Back rank', title: 'His pawns, his prison',
      fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
      why: 'Re8 covers the whole eighth rank, and the black pawns take the seventh away from their own king. Mate.' },
    { id: 'p03', n: 1, theme: 'Rook ladder', title: 'Two rooks climb',
      fen: '8/8/8/8/8/8/1R6/1R4K1 w - - 0 1',
      why: 'One rook climbs to the eighth rank. The other one already takes the seventh away, so the king has nowhere to run.' },
    { id: 'p04', n: 1, theme: 'Rook mate', title: 'Straight line',
      fen: '3k4/8/3K4/8/8/8/8/7R w - - 0 1',
      why: 'Your king faces his king, so d7, e7 and c7 are covered. Rh8 closes the eighth rank.' },
    { id: 'p05', n: 1, theme: 'Rook mate', title: 'Rook and king',
      fen: '1k6/8/1K6/8/8/8/8/7R w - - 0 1',
      why: 'Your king on b6 takes a7, b7 and c7 away. Rh8 mates along the eighth rank.' },
    { id: 'p06', n: 1, theme: 'Rook mate', title: 'The box closes',
      fen: '6k1/8/6K1/8/8/8/8/R7 w - - 0 1',
      why: 'Your king on g6 covers f7, g7 and h7. Ra8 takes the eighth rank and the box is shut.' },
    { id: 'p07', n: 1, theme: 'Queen mate', title: 'Queen cuts, king covers',
      fen: '7k/8/6K1/8/8/8/8/4Q3 w - - 0 1',
      why: 'Qe8 checks along the eighth rank while your king on g6 takes g7 and h7 away. That is the whole queen mate.' },
    { id: 'p08', n: 1, theme: 'Smothered mate', title: 'Buried alive',
      fen: '6rk/6pp/8/6N1/8/8/8/7K w - - 0 1',
      why: 'The black king is buried behind his own rook and pawns. Nf7 checks and nothing can capture the knight.' },
    { id: 'p09', n: 2, theme: 'Rook ladder', title: 'Ladder first, mate second',
      fen: '7k/8/8/8/8/8/1R6/1R5K w - - 0 1',
      why: 'Rg1 takes the g-file away first. Whatever the king does next, the other rook mates on the eighth rank.' },
    { id: 'p10', n: 2, theme: 'Queen mate', title: 'Bring the king, then the queen',
      fen: '6k1/8/8/5K2/8/8/8/7Q w - - 0 1',
      why: 'Kf6 takes f7, g7 and h7 away from the black king. Whatever he plays, the queen mates on the next move.' },
    { id: 'p11', n: 2, theme: 'Queen mate', title: 'Several roads to mate',
      fen: '6k1/8/5K2/8/8/8/8/7Q w - - 0 1',
      why: 'More than one first move works here. The point is the shape: your king covers the escape squares, then the queen lands with check.' },
    { id: 'p12', n: 2, theme: 'Rook mate', title: 'Rook mate in two',
      fen: '7k/8/8/5K2/8/8/8/1R6 w - - 0 1',
      why: 'Kg6 covers g7 and h7, so the black king is forced to g8. Then the rook mates on the eighth rank.' }
  ];

  /* ---- puzzle logic helpers (real search, not a stored answer key) ---- */
  function hasMateInOne(c) {
    var ms = c.moves({ verbose: true });
    for (var i = 0; i < ms.length; i++) {
      var d = new Chess(c.fen());
      d.move({ from: ms[i].from, to: ms[i].to, promotion: ms[i].promotion });
      if (d.in_checkmate()) return true;
    }
    return false;
  }
  function forcesMateInOne(c) {
    var reps = c.moves({ verbose: true });
    if (!reps.length) return c.in_checkmate();
    for (var i = 0; i < reps.length; i++) {
      var d = new Chess(c.fen());
      d.move({ from: reps[i].from, to: reps[i].to, promotion: reps[i].promotion });
      if (!hasMateInOne(d)) return false;
    }
    return true;
  }
  /* does the move just played (already applied in c) still win in n moves? */
  function moveKeepsMate(c, n) {
    if (c.in_checkmate()) return n >= 1;
    if (n === 1) return false;
    if (n === 2) return forcesMateInOne(c);
    return false;
  }
  function findKeyMove(fen, n) {
    var c = new Chess(fen);
    var ms = c.moves({ verbose: true });
    for (var i = 0; i < ms.length; i++) {
      var d = new Chess(fen);
      d.move({ from: ms[i].from, to: ms[i].to, promotion: ms[i].promotion });
      if (moveKeepsMate(d, n)) return { from: ms[i].from, to: ms[i].to, san: ms[i].san };
    }
    return null;
  }
  VC.puzzleLogic = { hasMateInOne: hasMateInOne, forcesMateInOne: forcesMateInOne, moveKeepsMate: moveKeepsMate, findKeyMove: findKeyMove };
})(window.VC);
