window.VC = window.VC || {};
(function (VC) {
  'use strict';
  /* Verified curriculum: every position is legal, every expected move does what
     the lesson says, and every mate task has exactly one answer. Built and
     checked by tools/build-curriculum.mjs, not written by hand into the app. */
  VC.CURRICULUM = [
 {
  "id": 1,
  "name": "The pieces",
  "blurb": "How each piece moves, and the three special moves.",
  "lessons": [
   {
    "id": "L1-1",
    "title": "The rook",
    "concept": "A rook moves any number of squares along a rank or a file, and never through another piece.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/8/R6K w - - 0 1",
      "side": "w",
      "prompt": "Slide the rook along the first rank to d1.",
      "kind": "uci",
      "expect": "a1d1",
      "solution": "Rd1",
      "solutionUci": "a1d1",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The rook travels in a straight line and nothing stood in the way.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on a1.",
       "Play Rd1."
      ],
      "level": 1
     },
     {
      "fen": "7k/8/8/8/8/8/8/R6K w - - 0 1",
      "side": "w",
      "prompt": "Now give check: take the rook up to a8.",
      "kind": "uci",
      "expect": "a1a8",
      "solution": "Ra8+",
      "solutionUci": "a1a8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Same piece, the other direction. The rook checks along the file.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on a1.",
       "Play Ra8+."
      ],
      "level": 1
     }
    ]
   },
   {
    "id": "L1-2",
    "title": "The bishop",
    "concept": "A bishop stays on its own colour for the whole game and moves diagonally.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/8/2B4K w - - 0 1",
      "side": "w",
      "prompt": "Send the bishop to the long diagonal: play it to g5.",
      "kind": "uci",
      "expect": "c1g5",
      "solution": "Bg5",
      "solutionUci": "c1g5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "c1 to g5 is one diagonal, so the bishop travels it in a single move.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Bg5."
      ],
      "level": 1
     },
     {
      "fen": "7k/8/8/8/8/8/8/2B4K w - - 0 1",
      "side": "w",
      "prompt": "A bishop can never leave its colour. Play it to a3.",
      "kind": "uci",
      "expect": "c1a3",
      "solution": "Ba3",
      "solutionUci": "c1a3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "c1 and a3 are both dark squares. That is the only kind of square this bishop will ever see.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Ba3."
      ],
      "level": 1
     }
    ]
   },
   {
    "id": "L1-3",
    "title": "The knight",
    "concept": "Two squares one way, one square the other. The only piece that jumps.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/8/1N5K w - - 0 1",
      "side": "w",
      "prompt": "Develop the knight to c3.",
      "kind": "uci",
      "expect": "b1c3",
      "solution": "Nc3",
      "solutionUci": "b1c3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "One across, two up. The knight lands on c3.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on b1.",
       "Play Nc3."
      ],
      "level": 1
     },
     {
      "fen": "7k/8/8/8/3p4/5N2/8/7K w - - 0 1",
      "side": "w",
      "prompt": "The pawn on d4 is loose. Take it with the knight.",
      "kind": "uci",
      "expect": "f3d4",
      "solution": "Nxd4",
      "solutionUci": "f3d4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "f3 to d4 is a knight move, and the pawn had nothing defending it.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on f3.",
       "Play Nxd4."
      ],
      "level": 1
     }
    ]
   },
   {
    "id": "L1-4",
    "title": "The queen",
    "concept": "Rook and bishop in one piece: the most powerful piece on the board.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/8/3Q3K w - - 0 1",
      "side": "w",
      "prompt": "Play the queen out to h5.",
      "kind": "uci",
      "expect": "d1h5",
      "solution": "Qh5+",
      "solutionUci": "d1h5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "A diagonal for the queen. She reaches h5 and eyes the h-file.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white queen on d1.",
       "Play Qh5+."
      ],
      "level": 1
     },
     {
      "fen": "7k/8/8/8/8/8/8/3Q3K w - - 0 1",
      "side": "w",
      "prompt": "Now play her straight up the board to d8.",
      "kind": "uci",
      "expect": "d1d8",
      "solution": "Qd8+",
      "solutionUci": "d1d8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The same piece, the other direction: a file, not a diagonal.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white queen on d1.",
       "Play Qd8+."
      ],
      "level": 1
     }
    ]
   },
   {
    "id": "L1-5",
    "title": "The pawn",
    "concept": "One square forward, two from home, captures diagonally, never backwards.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/4P3/7K w - - 0 1",
      "side": "w",
      "prompt": "Take the pawn two squares forward from its home square.",
      "kind": "uci",
      "expect": "e2e4",
      "solution": "e4",
      "solutionUci": "e2e4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Only a pawn that has never moved may jump two squares.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e2.",
       "Play e4."
      ],
      "level": 1
     },
     {
      "fen": "7k/8/8/8/3p4/4P3/8/7K w - - 0 1",
      "side": "w",
      "prompt": "Capture the pawn on d4.",
      "kind": "uci",
      "expect": "e3d4",
      "solution": "exd4",
      "solutionUci": "e3d4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "A pawn captures one square diagonally forward. That is the only way it ever takes.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e3.",
       "Play exd4."
      ],
      "level": 1
     }
    ]
   },
   {
    "id": "L1-6",
    "title": "Castling, en passant, promotion",
    "concept": "The three moves that surprise beginners.",
    "tasks": [
     {
      "fen": "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
      "side": "w",
      "prompt": "Castle short. One move, king and rook together.",
      "kind": "san",
      "expect": "O-O",
      "solution": "O-O",
      "solutionUci": "e1g1",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The king goes two squares towards the rook and the rook jumps over it. It is the only move where two pieces move at once.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white king on e1.",
       "Play O-O."
      ],
      "level": 1
     },
     {
      "fen": "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
      "side": "w",
      "prompt": "The black pawn just ran past your pawn. Capture it en passant.",
      "kind": "uci",
      "expect": "e5d6",
      "solution": "exd6",
      "solutionUci": "e5d6",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "You take the pawn as if it had only moved one square. It only works on the very next move.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e5.",
       "Play exd6."
      ],
      "level": 1
     },
     {
      "fen": "7k/4P3/8/8/8/8/8/4K3 w - - 0 1",
      "side": "w",
      "prompt": "Promote the pawn, and make it a queen.",
      "kind": "uci",
      "expect": "e7e8q",
      "solution": "e8=Q+",
      "solutionUci": "e7e8q",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Reaching the last rank turns the pawn into any piece you like. Almost always choose a queen.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e7.",
       "Play e8=Q+."
      ],
      "level": 1
     }
    ]
   }
  ]
 },
 {
  "id": 2,
  "name": "Checkmate",
  "blurb": "The pictures that end a game.",
  "lessons": [
   {
    "id": "L2-1",
    "title": "Check, mate, stalemate",
    "concept": "Check attacks the king. Mate is check with no answer. Stalemate is no check and no move: a draw.",
    "tasks": [
     {
      "fen": "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
      "side": "w",
      "prompt": "Mate on the back rank.",
      "kind": "mate",
      "expect": null,
      "solution": "Re8#",
      "solutionUci": "e1e8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The king is behind his own pawns. The rook takes the eighth rank and there is nowhere to go.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on e1.",
       "Play Re8#."
      ],
      "level": 2
     },
     {
      "fen": "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1",
      "side": "w",
      "prompt": "Mate in one, without touching the king.",
      "kind": "mate",
      "expect": null,
      "solution": "Qf8#",
      "solutionUci": "f1f8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The queen takes the eighth rank. The king has nothing behind him: it is mate.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white queen on f1.",
       "Play Qf8#."
      ],
      "level": 2
     }
    ]
   },
   {
    "id": "L2-2",
    "title": "Queen and king mate",
    "concept": "The queen cannot mate alone. Your king takes the escape squares, the queen delivers.",
    "tasks": [
     {
      "fen": "7k/8/6K1/8/8/8/8/1Q6 w - - 0 1",
      "side": "w",
      "prompt": "Mate in one with the queen.",
      "kind": "mate",
      "expect": null,
      "solution": "Qb8#",
      "solutionUci": "b1b8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The queen takes the eighth rank from b1. Your king covers g7 and h7, so there is no escape.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white queen on b1.",
       "Play Qb8#."
      ],
      "level": 2
     },
     {
      "fen": "6k1/8/6K1/8/8/8/8/7Q w - - 0 1",
      "side": "w",
      "prompt": "Mate in one again.",
      "kind": "mate",
      "expect": null,
      "solution": "Qa8#",
      "solutionUci": "h1a8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Qh7 is mate because the king on g6 guards h7 and covers g7, h8 and g8.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white queen on h1.",
       "Play Qa8#."
      ],
      "level": 2
     }
    ]
   },
   {
    "id": "L2-3",
    "title": "Rook and king mate",
    "concept": "The rook cuts the board. The king does the walking.",
    "tasks": [
     {
      "fen": "7k/8/6K1/8/8/8/8/R7 w - - 0 1",
      "side": "w",
      "prompt": "Mate in one with the rook.",
      "kind": "mate",
      "expect": null,
      "solution": "Ra8#",
      "solutionUci": "a1a8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Ra8 cuts the eighth rank and your king already covers g7 and h7.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on a1.",
       "Play Ra8#."
      ],
      "level": 2
     },
     {
      "fen": "7k/R7/8/8/8/8/8/1R5K w - - 0 1",
      "side": "w",
      "prompt": "The ladder: mate in one.",
      "kind": "mate",
      "expect": null,
      "solution": "Rb8#",
      "solutionUci": "b1b8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "One rook holds the seventh rank, the other takes the eighth. This ladder works from anywhere.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on b1.",
       "Play Rb8#."
      ],
      "level": 2
     }
    ]
   },
   {
    "id": "L2-4",
    "title": "Smothered mate",
    "concept": "A king boxed in by his own pieces can be mated by a single knight.",
    "tasks": [
     {
      "fen": "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1",
      "side": "w",
      "prompt": "Mate in one with the knight.",
      "kind": "mate",
      "expect": null,
      "solution": "Nf7#",
      "solutionUci": "g5f7",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Nf7 is check, the king cannot move because his own rook and pawns fill every square, and nothing can capture the knight.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white knight on g5.",
       "Play Nf7#."
      ],
      "level": 2
     }
    ]
   },
   {
    "id": "L2-5",
    "title": "Look at checks first",
    "concept": "Most mates are found by looking at every check before anything else. A back rank with his own pawns in front of the king is the commonest mate in chess.",
    "tasks": [
     {
      "fen": "6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1",
      "side": "w",
      "prompt": "Mate in one. The king is trapped by his own pawns.",
      "kind": "mate",
      "expect": null,
      "solution": "Rb8#",
      "solutionUci": "b1b8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Rb8 is mate: the eighth rank is empty, the king has no square and nothing can block.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on b1.",
       "Play Rb8#."
      ],
      "level": 2
     },
     {
      "fen": "7k/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      "side": "w",
      "prompt": "Same idea from the other side. Mate in one.",
      "kind": "mate",
      "expect": null,
      "solution": "Ra8#",
      "solutionUci": "a1a8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Ra8 does exactly the same job from the a-file. The file does not matter, the rank does.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on a1.",
       "Play Ra8#."
      ],
      "level": 2
     }
    ]
   }
  ]
 },
 {
  "id": 3,
  "name": "Tactics",
  "blurb": "Forks, pins, skewers, discovered attacks.",
  "lessons": [
   {
    "id": "L3-1",
    "title": "The fork",
    "concept": "One move, two targets. The knight is the best forker because nothing it attacks can attack it back.",
    "tasks": [
     {
      "fen": "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1",
      "side": "w",
      "prompt": "Fork the king and the rook.",
      "kind": "uci",
      "expect": "d5c7",
      "solution": "Nc7+",
      "solutionUci": "d5c7",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Nc7 checks the king and attacks the rook on a8. The king must move, and then the rook is yours.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on d5.",
       "Play Nc7+."
      ],
      "level": 3
     }
    ]
   },
   {
    "id": "L3-2",
    "title": "The pin",
    "concept": "A pinned piece cannot move, because something more valuable sits behind it.",
    "tasks": [
     {
      "fen": "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1",
      "side": "w",
      "prompt": "Pin the knight on c6 to the king.",
      "kind": "uci",
      "expect": "c4b5",
      "solution": "Bb5",
      "solutionUci": "c4b5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "From b5 the bishop stares through the knight at the king. The knight cannot move: doing so would expose the king.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c4.",
       "Play Bb5."
      ],
      "level": 3
     }
    ]
   },
   {
    "id": "L3-3",
    "title": "The skewer",
    "concept": "A pin in reverse: the valuable piece is in front and must move, and you take what is behind it.",
    "tasks": [
     {
      "fen": "4k3/8/8/8/8/8/8/4K2R w - - 0 1",
      "side": "w",
      "prompt": "Skewer the king to the eighth rank.",
      "kind": "uci",
      "expect": "h1h8",
      "solution": "Rh8+",
      "solutionUci": "h1h8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The check forces the king off the eighth rank, and the rook then owns it.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on h1.",
       "Play Rh8+."
      ],
      "level": 3
     }
    ]
   },
   {
    "id": "L3-4",
    "title": "Discovered attack",
    "concept": "Move one piece and the piece behind it suddenly attacks.",
    "tasks": [
     {
      "fen": "4k3/8/8/8/8/8/4B3/4KR2 w - - 0 1",
      "side": "w",
      "prompt": "Move the bishop with tempo so the rook behind it attacks the king.",
      "kind": "uci",
      "expect": "e2b5",
      "solution": "Bb5+",
      "solutionUci": "e2b5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The bishop steps aside with a threat of its own, and the rook on f1 now stares down the f-file.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on e2.",
       "Play Bb5+."
      ],
      "level": 3
     }
    ]
   },
   {
    "id": "L3-5",
    "title": "Free material",
    "concept": "Before any clever move, check what is simply hanging.",
    "tasks": [
     {
      "fen": "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1",
      "side": "w",
      "prompt": "Take the free queen.",
      "kind": "uci",
      "expect": "d1d5",
      "solution": "Rxd5",
      "solutionUci": "d1d5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Nothing defended her. Take free material before you look for anything else.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on d1.",
       "Play Rxd5."
      ],
      "level": 3
     }
    ]
   }
  ]
 },
 {
  "id": 4,
  "name": "Endgames",
  "blurb": "The positions you have to be able to win.",
  "lessons": [
   {
    "id": "L4-1",
    "title": "Queen against king",
    "concept": "Cut, walk up, mate. Never stalemate: always leave the king one square until the very end.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/8/K5Q1 w - - 0 1",
      "side": "w",
      "prompt": "Cut the board in half: play the queen to the seventh rank.",
      "kind": "uci",
      "expect": "g1g7",
      "solution": "Qg7+",
      "solutionUci": "g1g7",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The queen takes the seventh rank away. His box is now the eighth rank only.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white queen on g1.",
       "Play Qg7+."
      ],
      "level": 4
     },
     {
      "fen": "7k/6Q1/8/8/8/8/8/K7 w - - 0 1",
      "side": "w",
      "prompt": "He is on the back rank. Bring your king closer, keeping the queen where it is.",
      "kind": "uci",
      "expect": "a1b2",
      "solution": "Kb2+",
      "solutionUci": "a1b2",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Slow and safe: the king walks up while the queen holds the box. That is how this mate is won.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white king on a1.",
       "Play Kb2+."
      ],
      "level": 4
     }
    ]
   },
   {
    "id": "L4-2",
    "title": "Rook against king",
    "concept": "The rook cuts, your king walks. It takes longer than the queen and it always works.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/8/K6R w - - 0 1",
      "side": "w",
      "prompt": "Cut the king off on the back rank.",
      "kind": "uci",
      "expect": "h1h7",
      "solution": "Rh7+",
      "solutionUci": "h1h7",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The rook on the seventh rank boxes him in. Now bring the king.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on h1.",
       "Play Rh7+."
      ],
      "level": 4
     },
     {
      "fen": "7k/R7/8/8/8/8/8/K7 w - - 0 1",
      "side": "w",
      "prompt": "Your king is far away. Improve it, do not touch the rook.",
      "kind": "uci",
      "expect": "a1b2",
      "solution": "Kb2",
      "solutionUci": "a1b2",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The rook holds the seventh rank on its own. Use the free moves to bring the king up.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white king on a1.",
       "Play Kb2."
      ],
      "level": 4
     }
    ]
   },
   {
    "id": "L4-3",
    "title": "The pawn race",
    "concept": "In a pawn race, count the moves. One tempo decides everything.",
    "tasks": [
     {
      "fen": "7k/8/8/8/8/8/4P3/7K w - - 0 1",
      "side": "w",
      "prompt": "Start the pawn. Two squares.",
      "kind": "uci",
      "expect": "e2e4",
      "solution": "e4",
      "solutionUci": "e2e4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "A double step is a free tempo. In a race, that tempo is the whole game.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e2.",
       "Play e4."
      ],
      "level": 4
     },
     {
      "fen": "8/8/8/8/3k4/8/4P3/7K w - - 0 1",
      "side": "w",
      "prompt": "The black king is close. Push the pawn, do not move your king.",
      "kind": "uci",
      "expect": "e2e4",
      "solution": "e4",
      "solutionUci": "e2e4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Only the pawn can win this. Push it while the king is still out of range.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e2.",
       "Play e4."
      ],
      "level": 4
     }
    ]
   },
   {
    "id": "L4-4",
    "title": "Lucena position",
    "concept": "The classic rook endgame win: build a bridge with the rook so the king can step out.",
    "tasks": [
     {
      "fen": "1k1K4/1P6/8/8/8/8/r7/5R2 w - - 0 1",
      "side": "w",
      "prompt": "The king is in front of the pawn. Cut the checking rook off: play the rook to f4.",
      "kind": "uci",
      "expect": "f1f4",
      "solution": "Rf4",
      "solutionUci": "f1f4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The rook on the fourth rank is the bridge. When the checks come, the king steps behind it.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on f1.",
       "Play Rf4."
      ],
      "level": 4
     }
    ]
   },
   {
    "id": "L4-5",
    "title": "Philidor position",
    "concept": "The drawing method with rook against rook and pawn: hold the third rank, then check from behind.",
    "tasks": [
     {
      "fen": "8/8/8/8/8/8/1k1K4/5r2 b - - 0 1",
      "side": "b",
      "prompt": "You are Black and defending. Put the rook on the third rank to stop the king advancing.",
      "kind": "uci",
      "expect": "f1f3",
      "solution": "Rf3",
      "solutionUci": "f1f3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The third-rank defence: while the pawn is not on the sixth rank, the rook patrols that rank and the king cannot come forward.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the black rook on f1.",
       "Play Rf3."
      ],
      "level": 4
     }
    ]
   }
  ]
 },
 {
  "id": 5,
  "name": "Openings",
  "blurb": "The openings you actually play, move by move.",
  "lessons": [
   {
    "id": "L5-1",
    "title": "Opening principles",
    "concept": "Pawn in the centre, knights and bishops out, castle early, do not move the same piece twice for nothing.",
    "tasks": [
     {
      "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Take the centre with a pawn.",
      "kind": "uci",
      "expect": "e2e4",
      "solution": "e4",
      "solutionUci": "e2e4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "A centre pawn opens lines for your bishop and queen and stops his pawns from taking the middle.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e2.",
       "Play e4."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Develop a knight towards the centre.",
      "kind": "uci",
      "expect": "g1f3",
      "solution": "Nf3",
      "solutionUci": "g1f3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Knights before bishops, and towards the centre. Nf3 also attacks e5.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on g1.",
       "Play Nf3."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1",
      "side": "w",
      "prompt": "Get the king safe.",
      "kind": "san",
      "expect": "Bc4",
      "solution": "Bc4",
      "solutionUci": "f1c4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Bc4 develops and eyes f7, the weakest square in Black's camp. Castling comes next move.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on f1.",
       "Play Bc4."
      ],
      "level": 5
     }
    ]
   },
   {
    "id": "L5-2",
    "title": "London System, White",
    "concept": "d4, Bf4, e3, Nf3, Bd3, c3, Nbd2, then a plan on the kingside. Solid, hard to hurt, easy to remember.",
    "tasks": [
     {
      "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Move one: the London pawn.",
      "kind": "uci",
      "expect": "d2d4",
      "solution": "d4",
      "solutionUci": "d2d4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Every London System game starts here.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on d2.",
       "Play d4."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Black answered. Put the bishop outside the pawn chain.",
      "kind": "uci",
      "expect": "c1f4",
      "solution": "Bf4",
      "solutionUci": "c1f4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Bf4 is the move that makes it the London. The bishop is active before e3 shuts it in.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Bf4."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Support the centre and open the bishop on f1.",
      "kind": "uci",
      "expect": "e2e3",
      "solution": "e3",
      "solutionUci": "e2e3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "e3 builds the pawn triangle d4-e3-c3. The dark bishop is already out, so this pawn does not trap it.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on e2.",
       "Play e3."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/ppp1pppp/8/3p4/3P1B2/4P3/PPP2PPP/RN1QKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Develop the knight towards the centre.",
      "kind": "uci",
      "expect": "g1f3",
      "solution": "Nf3",
      "solutionUci": "g1f3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Nf3 supports d4 and h4. Next: Bd3 and castling.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on g1.",
       "Play Nf3."
      ],
      "level": 5
     }
    ]
   },
   {
    "id": "L5-3",
    "title": "London System, the setup",
    "concept": "Bd3, c3, Nbd2, castle. Then the plan: Ne5, f4, and attack on the kingside.",
    "tasks": [
     {
      "fen": "rnbqkbnr/ppp1pppp/8/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq - 0 1",
      "side": "w",
      "prompt": "Point the light bishop at the kingside.",
      "kind": "uci",
      "expect": "f1d3",
      "solution": "Bd3",
      "solutionUci": "f1d3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Bd3 aims at h7 and supports Ne5 later. It is the London bishop's home.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on f1.",
       "Play Bd3."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/ppp1pppp/8/3p4/3P1B2/3BPN2/PPP2PPP/RN1QK2R w KQkq - 0 1",
      "side": "w",
      "prompt": "Build the pawn triangle.",
      "kind": "uci",
      "expect": "c2c3",
      "solution": "c3",
      "solutionUci": "c2c3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "c3 makes d4 a rock. With the dark bishop outside, the pawn on c3 costs nothing.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on c2.",
       "Play c3."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/ppp1pppp/8/3p4/3P1B2/2PBPN2/PP3PPP/RN1QK2R w KQkq - 0 1",
      "side": "w",
      "prompt": "Get the king out of the centre.",
      "kind": "san",
      "expect": "O-O",
      "solution": "O-O",
      "solutionUci": "e1g1",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Castle before the middlegame starts. Safe king, rook connected.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white king on e1.",
       "Play O-O."
      ],
      "level": 5
     }
    ]
   },
   {
    "id": "L5-4",
    "title": "Englund Gambit, Black",
    "concept": "1.d4 e5. A pawn sacrifice for fast development and a trap: if White grabs the pawn carelessly, the queen comes out with tempo.",
    "tasks": [
     {
      "fen": "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1",
      "side": "b",
      "prompt": "You are Black. Play the Englund Gambit move.",
      "kind": "uci",
      "expect": "e7e5",
      "solution": "e5",
      "solutionUci": "e7e5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "1...e5. It hits d4 at once. White who takes on e5 has to be careful.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the black pawn on e7.",
       "Play e5."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 2",
      "side": "b",
      "prompt": "White takes the pawn. Punish it: bring the queen out.",
      "kind": "uci",
      "expect": "d8e7",
      "solution": "Qe7",
      "solutionUci": "d8e7",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Qe7 eyes e5 and the e-file. If White defends the pawn with Bf4, there is ...Qb4+ and the trap closes.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the black queen on d8.",
       "Play Qe7."
      ],
      "level": 5
     },
     {
      "fen": "rnb1kbnr/ppppqppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "White defends with Bf4? You are White here: play the safest developing move against the gambit.",
      "kind": "uci",
      "expect": "g1f3",
      "solution": "Nf3",
      "solutionUci": "g1f3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Simple development beats a gambit. Take the centre, do not chase the pawn, and the sacrifice is just a pawn down.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on g1.",
       "Play Nf3."
      ],
      "level": 5
     }
    ]
   },
   {
    "id": "L5-5",
    "title": "Opening mistakes",
    "concept": "The four things that lose games in the first ten moves: too many pawn moves, moving the same piece twice, an early queen, a king stuck in the centre.",
    "tasks": [
     {
      "fen": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      "side": "w",
      "prompt": "Which of these is a developing move? Play it.",
      "kind": "uci",
      "expect": "g1f3",
      "solution": "Nf3",
      "solutionUci": "g1f3",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "A knight out is development. Pawn moves that do not take the centre are not.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white knight on g1.",
       "Play Nf3."
      ],
      "level": 5
     },
     {
      "fen": "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1",
      "side": "w",
      "prompt": "Do not bring the queen out yet. Develop a bishop instead.",
      "kind": "uci",
      "expect": "f1c4",
      "solution": "Bc4",
      "solutionUci": "f1c4",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "An early queen gets chased by knights and bishops and loses time. A bishop on c4 is a real threat.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on f1.",
       "Play Bc4."
      ],
      "level": 5
     }
    ]
   }
  ]
 },
 {
  "id": 6,
  "name": "Middlegame plans",
  "blurb": "What to do when there is no tactic.",
  "lessons": [
   {
    "id": "L6-1",
    "title": "Improve your worst piece",
    "concept": "No tactics? Ask which piece is doing the least, and give it a job.",
    "tasks": [
     {
      "fen": "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1",
      "side": "w",
      "prompt": "The bishop on c1 is the worst piece. Bring it into the game.",
      "kind": "uci",
      "expect": "c1g5",
      "solution": "Bg5",
      "solutionUci": "c1g5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Bg5 develops, pins nothing yet, and gets the bishop off the back rank before the position locks.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Bg5."
      ],
      "level": 6
     },
     {
      "fen": "r2q1rk1/ppp2ppp/2npbn2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1",
      "side": "w",
      "prompt": "The rook on a1 is doing nothing. Put it on the open file.",
      "kind": "uci",
      "expect": "a1b1",
      "solution": "Rb1",
      "solutionUci": "a1b1",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Rooks belong on open files. b1 is the file that will open when the b-pawn moves.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on a1.",
       "Play Rb1."
      ],
      "level": 6
     }
    ]
   },
   {
    "id": "L6-2",
    "title": "King safety",
    "concept": "Most games are decided by an attack on the king. Count the attackers before you push pawns in front of him.",
    "tasks": [
     {
      "fen": "r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1",
      "side": "w",
      "prompt": "Do not weaken your king. Play a move that improves a piece instead of moving a pawn in front of the king.",
      "kind": "uci",
      "expect": "c1g5",
      "solution": "Bg5",
      "solutionUci": "c1g5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "g-pawn or h-pawn moves leave holes. A developed bishop costs nothing and keeps the king safe.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Bg5."
      ],
      "level": 6
     }
    ]
   },
   {
    "id": "L6-3",
    "title": "Pawn breaks",
    "concept": "A break is a pawn move that opens the position when you are better developed.",
    "tasks": [
     {
      "fen": "r1bq1rk1/pp2ppbp/2np1np1/8/2PP4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 1",
      "side": "w",
      "prompt": "Open the centre while your pieces are ready.",
      "kind": "uci",
      "expect": "d4d5",
      "solution": "d5",
      "solutionUci": "d4d5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "d5 hits the knight on c6 and opens the position for your bishops. That is a break, not a random pawn push.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white pawn on d4.",
       "Play d5."
      ],
      "level": 6
     }
    ]
   },
   {
    "id": "L6-4",
    "title": "The open file",
    "concept": "Double rooks on an open file, then invade on the seventh rank.",
    "tasks": [
     {
      "fen": "r4rk1/pp3ppp/8/8/8/8/PP3PPP/R4RK1 w - - 0 1",
      "side": "w",
      "prompt": "Take the open file with a rook.",
      "kind": "uci",
      "expect": "a1c1",
      "solution": "Rac1",
      "solutionUci": "a1c1",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "No pawns on the c-file, so the rook owns it. The next step is doubling.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on a1.",
       "Play Rac1."
      ],
      "level": 6
     }
    ]
   }
  ]
 },
 {
  "id": 7,
  "name": "Calculation",
  "blurb": "Forcing moves first: checks, captures, threats.",
  "lessons": [
   {
    "id": "L7-1",
    "title": "Checks first",
    "concept": "When you calculate, look at every check before anything else. A check limits his replies to a handful, which makes the line short enough to see to the end.",
    "tasks": [
     {
      "fen": "7k/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      "side": "w",
      "prompt": "Find the check that ends the game.",
      "kind": "mate",
      "expect": null,
      "solution": "Ra8#",
      "solutionUci": "a1a8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Ra8 is the only check, and it is mate. Two seconds of looking at checks beats two minutes of guessing.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on a1.",
       "Play Ra8#."
      ],
      "level": 7
     }
    ]
   },
   {
    "id": "L7-2",
    "title": "Forcing moves",
    "concept": "A forcing move gives him no choice. Checks and captures first, quiet moves last.",
    "tasks": [
     {
      "fen": "6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1",
      "side": "w",
      "prompt": "Play the most forcing move you have.",
      "kind": "uci",
      "expect": "b1b8",
      "solution": "Rb8#",
      "solutionUci": "b1b8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Rb8 is a check: he has no choice about how to answer it. That is why forcing moves come first in calculation.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on b1.",
       "Play Rb8#."
      ],
      "level": 7
     }
    ]
   },
   {
    "id": "L7-3",
    "title": "Count the attackers",
    "concept": "An attack on the king needs more attackers than defenders. Count them before you sacrifice.",
    "tasks": [
     {
      "fen": "r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1",
      "side": "w",
      "prompt": "Bring one more piece towards his king.",
      "kind": "uci",
      "expect": "c1g5",
      "solution": "Bg5",
      "solutionUci": "c1g5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "The bishop joins the attack on f6 and h6. Count attackers against defenders before every sacrifice.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Bg5."
      ],
      "level": 7
     }
    ]
   },
   {
    "id": "L7-4",
    "title": "Quiet moves",
    "concept": "Sometimes the winning move is not a check. Look for the move that creates two threats at once.",
    "tasks": [
     {
      "fen": "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1",
      "side": "w",
      "prompt": "Create a threat against f7 without moving the queen out early.",
      "kind": "uci",
      "expect": "c1g5",
      "solution": "Bg5",
      "solutionUci": "c1g5",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Bg5 adds a second attacker to the f6 knight and prepares Nd5 ideas. Quiet, but it asks a question.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white bishop on c1.",
       "Play Bg5."
      ],
      "level": 7
     }
    ]
   }
  ]
 },
 {
  "id": 8,
  "name": "Towards 2000",
  "blurb": "Harder positions, longer lines.",
  "lessons": [
   {
    "id": "L8-1",
    "title": "Back rank combinations",
    "concept": "A back-rank mate is usually preceded by a deflection or a sacrifice. Look at what is defending the eighth rank.",
    "tasks": [
     {
      "fen": "7k/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      "side": "w",
      "prompt": "Finish the game in one move.",
      "kind": "mate",
      "expect": null,
      "solution": "Ra8#",
      "solutionUci": "a1a8",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Ra8. Nothing defends the eighth rank, so the mate is there before any combination is needed.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white rook on a1.",
       "Play Ra8#."
      ],
      "level": 8
     }
    ]
   },
   {
    "id": "L8-2",
    "title": "Two weaknesses",
    "concept": "When you attack one side, he defends. Switch to the other side and his pieces cannot come back in time.",
    "tasks": [
     {
      "fen": "r4rk1/pp3ppp/8/8/8/8/PP3PPP/R4RK1 w - - 0 1",
      "side": "w",
      "prompt": "Take the file that leads to his weak side.",
      "kind": "uci",
      "expect": "a1c1",
      "solution": "Rac1",
      "solutionUci": "a1c1",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "One rook on the open file, the other ready to double. Two files, two weaknesses, one defender.",
      "hints": [
       "Look for the most forcing move you have: a check, a capture, or a direct threat.",
       "The piece that does the job is the white rook on a1.",
       "Play Rac1."
      ],
      "level": 8
     }
    ]
   },
   {
    "id": "L8-3",
    "title": "The sacrifice",
    "concept": "A sacrifice is only sound if the follow-up is forced. Calculate to the end before you play it.",
    "tasks": [
     {
      "fen": "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1",
      "side": "w",
      "prompt": "The knight sacrifice that mates.",
      "kind": "mate",
      "expect": null,
      "solution": "Nf7#",
      "solutionUci": "g5f7",
      "replies": [],
      "followFen": null,
      "follow": null,
      "why": "Nf7 is not really a sacrifice: it is mate, because his own pieces block every square.",
      "hints": [
       "Look at every check you have. One of them leaves the king with no answer.",
       "The piece that does the job is the white knight on g5.",
       "Play Nf7#."
      ],
      "level": 8
     }
    ]
   }
  ]
 }
];
})(window.VC);
