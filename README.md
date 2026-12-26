# Vectors Chess server

A small, real chess server for the Vectors Chess app: accounts, server-authoritative games over
WebSocket, a server-side Stockfish bot, Elo, a lobby with matchmaking, arena tournaments, and a
post-game integrity service with a moderator queue.

Node 22 + Express + `node:sqlite` + `ws` + `chess.js` + `bcryptjs`. One process, one database file,
no external services.

## Run it locally

```bash
cd chess-server
npm install
node server.js            # http://localhost:8080
```

Open http://localhost:8080/ in the browser: that is the client build, served by the same process,
so sign-in works without any CORS setup. The client's **Online** tab talks to this server.

Environment variables:

| name | default | meaning |
| --- | --- | --- |
| `PORT` | `8080` | port to listen on |
| `DB_FILE` | `./data/chess.db` | SQLite file; the directory is created if missing |
| `MODS` | *(empty)* | comma-separated handles allowed into `/api/mod/*`. Empty means the moderator API answers 503 instead of letting anyone in |

Tests (each needs the server running):

```bash
node test/stage1.mjs      # accounts, sessions, password change
node test/stage2.mjs      # two accounts play a game over WebSocket
node test/stage45.mjs     # lobby, queue matchmaking, arena tournament + standings
node test/stage6.mjs      # integrity report + moderator queue (start the server with MODS=judge)
```

## Deploy on Render (free tier)

1. Push this folder to a Git repository.
2. Render → New → Web Service → connect the repo.
3. Runtime **Node**, build command `npm install`, start command `node server.js`.
4. Add environment variables: `MODS=<your handle>` (optional), and leave `PORT` alone — Render sets it.
5. Free instances have an ephemeral disk. The SQLite file is lost on redeploy or restart. To keep data,
   attach a Render disk (paid) mounted at `/var/data` and set `DB_FILE=/var/data/chess.db`, or move to
   Postgres by swapping `db.js`.

`Dockerfile` and `render.yaml` are included for the same flow.

## API

All routes are JSON. Authentication is a session cookie (`vc_sid`, httpOnly, 30 days), set by sign-up
and sign-in. Send it with `credentials: 'include'`.

### Auth
| method | path | body | notes |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | `{handle, password}` | handle 3-20 `[A-Za-z0-9_]`, password >= 8, bcrypt cost 10, starts at 1200 |
| POST | `/api/auth/signin` | `{handle, password}` | 401 on mismatch |
| POST | `/api/auth/signout` | – | revokes the session row |
| POST | `/api/auth/password` | `{current, next}` | kills every other session |
| GET | `/api/me` | – | the signed-in user |

### Games
| method | path | body | notes |
| --- | --- | --- | --- |
| POST | `/api/games` | `{clockMs?, incrementMs?}` | opens a challenge, you are white |
| GET | `/api/games/open` | – | open challenges |
| POST | `/api/games/:id/join` | – | second player takes black |
| POST | `/api/games/:id/move` | `{from, to, promotion?}` | the server validates with chess.js and owns the clock |
| POST | `/api/games/:id/resign` | – | |
| GET | `/api/games/:id` | – | full game with every move, its server timestamp and think time |
| POST | `/api/games/bot` | `{level}` | bot game, unrated; the server replies on every move |

### Lobby and matchmaking
| method | path | notes |
| --- | --- | --- |
| GET | `/api/lobby` | who is online, who is queued, open challenges |
| POST | `/api/queue/join` | `{clockMs, incrementMs}`; matches you with a waiting player on the same clock |
| POST | `/api/queue/leave` | |

### Tournaments (arena)
| method | path | notes |
| --- | --- | --- |
| POST | `/api/tournaments` | `{name, durationMin?, clockMs?, incrementMs?, startsAt?}` |
| GET | `/api/tournaments` | list with standings counts |
| GET | `/api/tournaments/:id` | details + standings (2 for a win, 1 for a draw) |
| POST | `/api/tournaments/:id/join` | |
| POST | `/api/tournaments/:id/pair` | pairs you with the highest-scoring other entrant and starts the game |

### Integrity
| method | path | notes |
| --- | --- | --- |
| GET | `/api/integrity/:gameId` | the report for one of your games |
| GET | `/api/mod/integrity?status=open\|cleared\|confirmed\|all` | moderator queue |
| POST | `/api/mod/integrity/:gameId/review` | `{action: 'clear' \| 'confirm'}` |

### WebSocket `/ws`
Authenticated by the same cookie. Messages you send: `{type:'join', gameId}`, `{type:'move', gameId, from, to, promotion}`,
`{type:'resign', gameId}`, `{type:'online'}`. Messages the server sends: `hello`, `lobby`, `matched`,
`game` (the whole game state after every accepted move), `rejected` (with the reason), `online`.

## What the integrity service does, and what it cannot do

After a rated online game ends, the server replays the stored move list, rebuilds every position, and
runs Stockfish over it. For each player it records: how often they played the engine's top move, their
think times (measured by the server, not the client), the median, the spread, and how many near-instant
top moves they made. Those produce a 0-100 score and a verdict (`clean`, `review`, `high`) with the
reasons attached, stored in `integrity_reports` for a human moderator.

It cannot catch a cheater who plays a few strong moves slowly, it produces false positives for strong
players and for people who think fast, and it only ever flags for review. No account is ever punished
automatically — a moderator reads the report and decides. That is the same shape as Lichess's
Irwin/Kaladin approach, at a much smaller scale.

## Known limits of this build

- Bot games are unrated (the opponent has no rating to move).
- The clock is enforced when a move arrives (a stale game is flagged on the next move), not by a
  background timer that forfeits on time while nobody is looking.
- No email verification, no password reset by email, no OAuth yet.
- Single process, in-memory queue and socket map: run one instance, not a cluster.

## What round 2 added

- **Sign-in**: email + password, one-tap guest accounts with a 30-day token that survives reloads and restarts, and a Google OAuth 2.0 code flow that switches on from environment variables (see DEPLOY.md). Facebook uses the same provider layer and stays honestly off until a Meta app exists.
- **Lessons**: 8 levels, 37 lessons, 62 tasks, solved on a real board with drag or tap. Wrong moves are explained and put back, hints step down to the move, stars are recorded locally and synced to the account. Every position is engine-checked before it ships (tools/build-curriculum.mjs).
- **Puzzles**: endless supply, either from the Lichess puzzle API or generated on the server. A generated puzzle is proved with exact move generation (one legal mating move, no second winning line) and confirmed by Stockfish before it is stored. Rated per player and per puzzle; solved puzzles are never served again.
- **Plans**: Free and Premium tiers that gate analyses and puzzles per day. There is no payment code anywhere; an admin switches a tier on.
- **Feature screens**: game archive with replay and server analysis (blunders, mistakes, inaccuracies, accuracy % per side), following, leaderboard, Swiss and arena tournaments, a report form that lands in the moderator queue, and a moderator/admin panel.
- **Roles**: player, moderator and admin, enforced on the server with 403s, not just hidden in the UI.

## What is deliberately not here

- No payments, prices or checkout of any kind.
- Facebook login is wired but switched off until a Meta developer app exists.
- Swiss pairing is score-based with no repeat opponents; there is no multi-round scheduler, bye handling or Buchholz tiebreak.
- Analysis uses a fixed shallow server search: no opening names, no eval graph, no best-move arrows.
- Generated puzzles are mate puzzles; motif variety comes from Lichess when the server can reach it.
- No email verification, password reset, chat or notifications.
