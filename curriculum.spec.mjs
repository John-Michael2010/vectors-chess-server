// Curriculum spec. Verified by tools/build-curriculum.mjs before it reaches the app:
// every position must be legal, every expected move must be legal and do what the
// task says, and every tactical task must match Stockfish's own best move.
// kind: 'move' (exact move), 'mate' (any move that mates - must be unique), 'rule' (castling etc.)

export const LEVELS = [
  {
    id: 1, name: 'The pieces', blurb: 'How each piece moves, and the three special moves.',
    lessons: [
      { id: 'L1-1', title: 'The rook', concept: 'A rook moves any number of squares along a rank or a file, and never through another piece.',
        tasks: [
          { fen: '7k/8/8/8/8/8/8/R6K w - - 0 1', prompt: 'Slide the rook along the first rank to d1.', uci: 'a1d1', why: 'The rook travels in a straight line and nothing stood in the way.' },
          { fen: '7k/8/8/8/8/8/8/R6K w - - 0 1', prompt: 'Now give check: take the rook up to a8.', uci: 'a1a8', why: 'Same piece, the other direction. The rook checks along the file.' }
        ] },
      { id: 'L1-2', title: 'The bishop', concept: 'A bishop stays on its own colour for the whole game and moves diagonally.',
        tasks: [
          { fen: '7k/8/8/8/8/8/8/2B4K w - - 0 1', prompt: 'Send the bishop to the long diagonal: play it to g5.', uci: 'c1g5', why: 'c1 to g5 is one diagonal, so the bishop travels it in a single move.' },
          { fen: '7k/8/8/8/8/8/8/2B4K w - - 0 1', prompt: 'A bishop can never leave its colour. Play it to a3.', uci: 'c1a3', why: 'c1 and a3 are both dark squares. That is the only kind of square this bishop will ever see.' }
        ] },
      { id: 'L1-3', title: 'The knight', concept: 'Two squares one way, one square the other. The only piece that jumps.',
        tasks: [
          { fen: '7k/8/8/8/8/8/8/1N5K w - - 0 1', prompt: 'Develop the knight to c3.', uci: 'b1c3', why: 'One across, two up. The knight lands on c3.' },
          { fen: '7k/8/8/8/3p4/5N2/8/7K w - - 0 1', prompt: 'The pawn on d4 is loose. Take it with the knight.', uci: 'f3d4', why: 'f3 to d4 is a knight move, and the pawn had nothing defending it.' }
        ] },
      { id: 'L1-4', title: 'The queen', concept: 'Rook and bishop in one piece: the most powerful piece on the board.',
        tasks: [
          { fen: '7k/8/8/8/8/8/8/3Q3K w - - 0 1', prompt: 'Play the queen out to h5.', uci: 'd1h5', why: 'A diagonal for the queen. She reaches h5 and eyes the h-file.' },
          { fen: '7k/8/8/8/8/8/8/3Q3K w - - 0 1', prompt: 'Now play her straight up the board to d8.', uci: 'd1d8', why: 'The same piece, the other direction: a file, not a diagonal.' }
        ] },
      { id: 'L1-5', title: 'The pawn', concept: 'One square forward, two from home, captures diagonally, never backwards.',
        tasks: [
          { fen: '7k/8/8/8/8/8/4P3/7K w - - 0 1', prompt: 'Take the pawn two squares forward from its home square.', uci: 'e2e4', why: 'Only a pawn that has never moved may jump two squares.' },
          { fen: '7k/8/8/8/3p4/4P3/8/7K w - - 0 1', prompt: 'Capture the pawn on d4.', uci: 'e3d4', why: 'A pawn captures one square diagonally forward. That is the only way it ever takes.' }
        ] },
      { id: 'L1-6', title: 'Castling, en passant, promotion', concept: 'The three moves that surprise beginners.',
        tasks: [
          { fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', prompt: 'Castle short. One move, king and rook together.', san: 'O-O', why: 'The king goes two squares towards the rook and the rook jumps over it. It is the only move where two pieces move at once.' },
          { fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', prompt: 'The black pawn just ran past your pawn. Capture it en passant.', uci: 'e5d6', why: 'You take the pawn as if it had only moved one square. It only works on the very next move.' },
          { fen: '7k/4P3/8/8/8/8/8/4K3 w - - 0 1', prompt: 'Promote the pawn, and make it a queen.', uci: 'e7e8q', why: 'Reaching the last rank turns the pawn into any piece you like. Almost always choose a queen.' }
        ] }
    ]
  },
  {
    id: 2, name: 'Checkmate', blurb: 'The pictures that end a game.',
    lessons: [
      { id: 'L2-1', title: 'Check, mate, stalemate', concept: 'Check attacks the king. Mate is check with no answer. Stalemate is no check and no move: a draw.',
        tasks: [
          { fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1', prompt: 'Mate on the back rank.', mate: true, why: 'The king is behind his own pawns. The rook takes the eighth rank and there is nowhere to go.' },
          { fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', prompt: 'Mate in one, without touching the king.', mate: true, why: 'The queen takes the eighth rank. The king has nothing behind him: it is mate.' }
        ] },
      { id: 'L2-2', title: 'Queen and king mate', concept: 'The queen cannot mate alone. Your king takes the escape squares, the queen delivers.',
        tasks: [
          { fen: '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', prompt: 'Mate in one with the queen.', mate: true, why: 'The queen takes the eighth rank from b1. Your king covers g7 and h7, so there is no escape.' },
          { fen: '6k1/8/6K1/8/8/8/8/7Q w - - 0 1', prompt: 'Mate in one again.', mate: true, why: 'Qh7 is mate because the king on g6 guards h7 and covers g7, h8 and g8.' }
        ] },
      { id: 'L2-3', title: 'Rook and king mate', concept: 'The rook cuts the board. The king does the walking.',
        tasks: [
          { fen: '7k/8/6K1/8/8/8/8/R7 w - - 0 1', prompt: 'Mate in one with the rook.', mate: true, why: 'Ra8 cuts the eighth rank and your king already covers g7 and h7.' },
          { fen: '7k/R7/8/8/8/8/8/1R5K w - - 0 1', prompt: 'The ladder: mate in one.', mate: true, why: 'One rook holds the seventh rank, the other takes the eighth. This ladder works from anywhere.' }
        ] },
      { id: 'L2-4', title: 'Smothered mate', concept: 'A king boxed in by his own pieces can be mated by a single knight.',
        tasks: [
          { fen: '6rk/6pp/8/6N1/8/8/8/7K w - - 0 1', prompt: 'Mate in one with the knight.', mate: true, why: 'Nf7 is check, the king cannot move because his own rook and pawns fill every square, and nothing can capture the knight.' }
        ] },
      { id: 'L2-5', title: 'Look at checks first', concept: 'Most mates are found by looking at every check before anything else. A back rank with his own pawns in front of the king is the commonest mate in chess.',
        tasks: [
          { fen: '6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', prompt: 'Mate in one. The king is trapped by his own pawns.', mate: true, why: 'Rb8 is mate: the eighth rank is empty, the king has no square and nothing can block.' },
          { fen: '7k/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', prompt: 'Same idea from the other side. Mate in one.', mate: true, why: 'Ra8 does exactly the same job from the a-file. The file does not matter, the rank does.' }
        ] }
    ]
  },
  {
    id: 3, name: 'Tactics', blurb: 'Forks, pins, skewers, discovered attacks.',
    lessons: [
      { id: 'L3-1', title: 'The fork', concept: 'One move, two targets. The knight is the best forker because nothing it attacks can attack it back.',
        tasks: [
          { fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', prompt: 'Fork the king and the rook.', uci: 'd5c7', why: 'Nc7 checks the king and attacks the rook on a8. The king must move, and then the rook is yours.' },
        ] },
      { id: 'L3-2', title: 'The pin', concept: 'A pinned piece cannot move, because something more valuable sits behind it.',
        tasks: [
          { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', prompt: 'Pin the knight on c6 to the king.', uci: 'c4b5', why: 'From b5 the bishop stares through the knight at the king. The knight cannot move: doing so would expose the king.' }
        ] },
      { id: 'L3-3', title: 'The skewer', concept: 'A pin in reverse: the valuable piece is in front and must move, and you take what is behind it.',
        tasks: [
          { fen: '4k3/8/8/8/8/8/8/4K2R w - - 0 1', prompt: 'Skewer the king to the eighth rank.', uci: 'h1h8', why: 'The check forces the king off the eighth rank, and the rook then owns it.' }
        ] },
      { id: 'L3-4', title: 'Discovered attack', concept: 'Move one piece and the piece behind it suddenly attacks.',
        tasks: [
          { fen: '4k3/8/8/8/8/8/4B3/4KR2 w - - 0 1', prompt: 'Move the bishop with tempo so the rook behind it attacks the king.', uci: 'e2b5', why: 'The bishop steps aside with a threat of its own, and the rook on f1 now stares down the f-file.' }
        ] },
      { id: 'L3-5', title: 'Free material', concept: 'Before any clever move, check what is simply hanging.',
        tasks: [
          { fen: '4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', prompt: 'Take the free queen.', uci: 'd1d5', why: 'Nothing defended her. Take free material before you look for anything else.' }
        ] }
    ]
  },
  {
    id: 4, name: 'Endgames', blurb: 'The positions you have to be able to win.',
    lessons: [
      { id: 'L4-1', title: 'Queen against king', concept: 'Cut, walk up, mate. Never stalemate: always leave the king one square until the very end.',
        tasks: [
          { fen: '7k/8/8/8/8/8/8/K5Q1 w - - 0 1', prompt: 'Cut the board in half: play the queen to the seventh rank.', uci: 'g1g7', why: 'The queen takes the seventh rank away. His box is now the eighth rank only.' },
          { fen: '7k/6Q1/8/8/8/8/8/K7 w - - 0 1', prompt: 'He is on the back rank. Bring your king closer, keeping the queen where it is.', uci: 'a1b2', why: 'Slow and safe: the king walks up while the queen holds the box. That is how this mate is won.' }
        ] },
      { id: 'L4-2', title: 'Rook against king', concept: 'The rook cuts, your king walks. It takes longer than the queen and it always works.',
        tasks: [
          { fen: '7k/8/8/8/8/8/8/K6R w - - 0 1', prompt: 'Cut the king off on the back rank.', uci: 'h1h7', why: 'The rook on the seventh rank boxes him in. Now bring the king.' },
          { fen: '7k/R7/8/8/8/8/8/K7 w - - 0 1', prompt: 'Your king is far away. Improve it, do not touch the rook.', uci: 'a1b2', why: 'The rook holds the seventh rank on its own. Use the free moves to bring the king up.' }
        ] },
      { id: 'L4-3', title: 'The pawn race', concept: 'In a pawn race, count the moves. One tempo decides everything.',
        tasks: [
          { fen: '7k/8/8/8/8/8/4P3/7K w - - 0 1', prompt: 'Start the pawn. Two squares.', uci: 'e2e4', why: 'A double step is a free tempo. In a race, that tempo is the whole game.' },
          { fen: '8/8/8/8/3k4/8/4P3/7K w - - 0 1', prompt: 'The black king is close. Push the pawn, do not move your king.', uci: 'e2e4', why: 'Only the pawn can win this. Push it while the king is still out of range.' }
        ] },
      { id: 'L4-4', title: 'Lucena position', concept: 'The classic rook endgame win: build a bridge with the rook so the king can step out.',
        tasks: [
          { fen: '1k1K4/1P6/8/8/8/8/r7/5R2 w - - 0 1', prompt: 'The king is in front of the pawn. Cut the checking rook off: play the rook to f4.', uci: 'f1f4', why: 'The rook on the fourth rank is the bridge. When the checks come, the king steps behind it.' }
        ] },
      { id: 'L4-5', title: 'Philidor position', concept: 'The drawing method with rook against rook and pawn: hold the third rank, then check from behind.',
        tasks: [
          { fen: '8/8/8/8/8/8/1k1K4/5r2 b - - 0 1', prompt: 'You are Black and defending. Put the rook on the third rank to stop the king advancing.', uci: 'f1f3', why: 'The third-rank defence: while the pawn is not on the sixth rank, the rook patrols that rank and the king cannot come forward.' }
        ] }
    ]
  },
  {
    id: 5, name: 'Openings', blurb: 'The openings you actually play, move by move.',
    lessons: [
      { id: 'L5-1', title: 'Opening principles', concept: 'Pawn in the centre, knights and bishops out, castle early, do not move the same piece twice for nothing.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', prompt: 'Take the centre with a pawn.', uci: 'e2e4', why: 'A centre pawn opens lines for your bishop and queen and stops his pawns from taking the middle.' },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1', prompt: 'Develop a knight towards the centre.', uci: 'g1f3', why: 'Knights before bishops, and towards the centre. Nf3 also attacks e5.' },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', prompt: 'Get the king safe.', san: 'Bc4', why: 'Bc4 develops and eyes f7, the weakest square in Black\'s camp. Castling comes next move.' }
        ] },
      { id: 'L5-2', title: 'London System, White', concept: 'd4, Bf4, e3, Nf3, Bd3, c3, Nbd2, then a plan on the kingside. Solid, hard to hurt, easy to remember.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', prompt: 'Move one: the London pawn.', uci: 'd2d4', why: 'Every London System game starts here.' },
          { fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1', prompt: 'Black answered. Put the bishop outside the pawn chain.', uci: 'c1f4', why: 'Bf4 is the move that makes it the London. The bishop is active before e3 shuts it in.' },
          { fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR w KQkq - 0 1', prompt: 'Support the centre and open the bishop on f1.', uci: 'e2e3', why: 'e3 builds the pawn triangle d4-e3-c3. The dark bishop is already out, so this pawn does not trap it.' },
          { fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/4P3/PPP2PPP/RN1QKBNR w KQkq - 0 1', prompt: 'Develop the knight towards the centre.', uci: 'g1f3', why: 'Nf3 supports d4 and h4. Next: Bd3 and castling.' }
        ] },
      { id: 'L5-3', title: 'London System, the setup', concept: 'Bd3, c3, Nbd2, castle. Then the plan: Ne5, f4, and attack on the kingside.',
        tasks: [
          { fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq - 0 1', prompt: 'Point the light bishop at the kingside.', uci: 'f1d3', why: 'Bd3 aims at h7 and supports Ne5 later. It is the London bishop\'s home.' },
          { fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/3BPN2/PPP2PPP/RN1QK2R w KQkq - 0 1', prompt: 'Build the pawn triangle.', uci: 'c2c3', why: 'c3 makes d4 a rock. With the dark bishop outside, the pawn on c3 costs nothing.' },
          { fen: 'rnbqkbnr/ppp1pppp/8/3p4/3P1B2/2PBPN2/PP3PPP/RN1QK2R w KQkq - 0 1', prompt: 'Get the king out of the centre.', san: 'O-O', why: 'Castle before the middlegame starts. Safe king, rook connected.' }
        ] },
      { id: 'L5-4', title: 'Englund Gambit, Black', concept: '1.d4 e5. A pawn sacrifice for fast development and a trap: if White grabs the pawn carelessly, the queen comes out with tempo.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1', prompt: 'You are Black. Play the Englund Gambit move.', uci: 'e7e5', why: '1...e5. It hits d4 at once. White who takes on e5 has to be careful.' },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 2', prompt: 'White takes the pawn. Punish it: bring the queen out.', uci: 'd8e7', why: 'Qe7 eyes e5 and the e-file. If White defends the pawn with Bf4, there is ...Qb4+ and the trap closes.' },
          { fen: 'rnb1kbnr/ppppqppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1', prompt: 'White defends with Bf4? You are White here: play the safest developing move against the gambit.', uci: 'g1f3', why: 'Simple development beats a gambit. Take the centre, do not chase the pawn, and the sacrifice is just a pawn down.' }
        ] },
      { id: 'L5-5', title: 'Opening mistakes', concept: 'The four things that lose games in the first ten moves: too many pawn moves, moving the same piece twice, an early queen, a king stuck in the centre.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', prompt: 'Which of these is a developing move? Play it.', uci: 'g1f3', why: 'A knight out is development. Pawn moves that do not take the centre are not.' },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1', prompt: 'Do not bring the queen out yet. Develop a bishop instead.', uci: 'f1c4', why: 'An early queen gets chased by knights and bishops and loses time. A bishop on c4 is a real threat.' }
        ] }
    ]
  },
  {
    id: 6, name: 'Middlegame plans', blurb: 'What to do when there is no tactic.',
    lessons: [
      { id: 'L6-1', title: 'Improve your worst piece', concept: 'No tactics? Ask which piece is doing the least, and give it a job.',
        tasks: [
          { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1', prompt: 'The bishop on c1 is the worst piece. Bring it into the game.', uci: 'c1g5', why: 'Bg5 develops, pins nothing yet, and gets the bishop off the back rank before the position locks.' },
          { fen: 'r2q1rk1/ppp2ppp/2npbn2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1', prompt: 'The rook on a1 is doing nothing. Put it on the open file.', uci: 'a1b1', why: 'Rooks belong on open files. b1 is the file that will open when the b-pawn moves.' }
        ] },
      { id: 'L6-2', title: 'King safety', concept: 'Most games are decided by an attack on the king. Count the attackers before you push pawns in front of him.',
        tasks: [
          { fen: 'r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1', prompt: 'Do not weaken your king. Play a move that improves a piece instead of moving a pawn in front of the king.', uci: 'c1g5', why: 'g-pawn or h-pawn moves leave holes. A developed bishop costs nothing and keeps the king safe.' }
        ] },
      { id: 'L6-3', title: 'Pawn breaks', concept: 'A break is a pawn move that opens the position when you are better developed.',
        tasks: [
          { fen: 'r1bq1rk1/pp2ppbp/2np1np1/8/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 1', prompt: 'Open the centre while your pieces are ready.', uci: 'd4d5', why: 'd5 hits the knight on c6 and opens the position for your bishops. That is a break, not a random pawn push.' }
        ] },
      { id: 'L6-4', title: 'The open file', concept: 'Double rooks on an open file, then invade on the seventh rank.',
        tasks: [
          { fen: 'r4rk1/pp3ppp/8/8/8/8/PP3PPP/R4RK1 w - - 0 1', prompt: 'Take the open file with a rook.', uci: 'a1c1', why: 'No pawns on the c-file, so the rook owns it. The next step is doubling.' }
        ] }
    ]
  },
  {
    id: 7, name: 'Calculation', blurb: 'Forcing moves first: checks, captures, threats.',
    lessons: [
      { id: 'L7-1', title: 'Checks first', concept: 'When you calculate, look at every check before anything else. A check limits his replies to a handful, which makes the line short enough to see to the end.',
        tasks: [
          { fen: '7k/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', prompt: 'Find the check that ends the game.', mate: true, why: 'Ra8 is the only check, and it is mate. Two seconds of looking at checks beats two minutes of guessing.' }
        ] },
      { id: 'L7-2', title: 'Forcing moves', concept: 'A forcing move gives him no choice. Checks and captures first, quiet moves last.',
        tasks: [
          { fen: '6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', prompt: 'Play the most forcing move you have.', uci: 'b1b8', why: 'Rb8 is a check: he has no choice about how to answer it. That is why forcing moves come first in calculation.' }
        ] },
      { id: 'L7-3', title: 'Count the attackers', concept: 'An attack on the king needs more attackers than defenders. Count them before you sacrifice.',
        tasks: [
          { fen: 'r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1', prompt: 'Bring one more piece towards his king.', uci: 'c1g5', why: 'The bishop joins the attack on f6 and h6. Count attackers against defenders before every sacrifice.' }
        ] },
      { id: 'L7-4', title: 'Quiet moves', concept: 'Sometimes the winning move is not a check. Look for the move that creates two threats at once.',
        tasks: [
          { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1', prompt: 'Create a threat against f7 without moving the queen out early.', uci: 'c1g5', why: 'Bg5 adds a second attacker to the f6 knight and prepares Nd5 ideas. Quiet, but it asks a question.' }
        ] }
    ]
  },
  {
    id: 8, name: 'Towards 2000', blurb: 'Harder positions, longer lines.',
    lessons: [
      { id: 'L8-1', title: 'Back rank combinations', concept: 'A back-rank mate is usually preceded by a deflection or a sacrifice. Look at what is defending the eighth rank.',
        tasks: [
          { fen: '7k/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', prompt: 'Finish the game in one move.', mate: true, why: 'Ra8. Nothing defends the eighth rank, so the mate is there before any combination is needed.' }
        ] },
      { id: 'L8-2', title: 'Two weaknesses', concept: 'When you attack one side, he defends. Switch to the other side and his pieces cannot come back in time.',
        tasks: [
          { fen: 'r4rk1/pp3ppp/8/8/8/8/PP3PPP/R4RK1 w - - 0 1', prompt: 'Take the file that leads to his weak side.', uci: 'a1c1', why: 'One rook on the open file, the other ready to double. Two files, two weaknesses, one defender.' }
        ] },
      { id: 'L8-3', title: 'The sacrifice', concept: 'A sacrifice is only sound if the follow-up is forced. Calculate to the end before you play it.',
        tasks: [
          { fen: '6rk/6pp/8/6N1/8/8/8/7K w - - 0 1', prompt: 'The knight sacrifice that mates.', mate: true, why: 'Nf7 is not really a sacrifice: it is mate, because his own pieces block every square.' }
        ] }
    ]
  }
];
