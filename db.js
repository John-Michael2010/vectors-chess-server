'use strict';
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const file = process.env.DB_FILE || path.join(__dirname, 'data', 'chess.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  handle_lc TEXT NOT NULL UNIQUE,
  email TEXT,
  pass_hash TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 1200,
  rated_games INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  role TEXT NOT NULL DEFAULT 'player',
  plan TEXT NOT NULL DEFAULT 'free',
  puzzle_rating INTEGER NOT NULL DEFAULT 1200,
  banned_until TEXT,
  muted_until TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rating_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT,
  before INTEGER NOT NULL,
  after INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  opponent TEXT,
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  white_id TEXT NOT NULL,
  black_id TEXT,
  mode TEXT NOT NULL,              -- online | bot
  level TEXT,                      -- bot level key
  rated INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL,            -- waiting | playing | finished | aborted
  result TEXT,                     -- 1-0 | 0-1 | 1/2-1/2
  result_reason TEXT,
  fen TEXT NOT NULL,
  moves TEXT NOT NULL DEFAULT '[]',
  clock_ms INTEGER NOT NULL DEFAULT 300000,
  increment_ms INTEGER NOT NULL DEFAULT 2000,
  white_ms INTEGER NOT NULL,
  black_ms INTEGER NOT NULL,
  turn_started_at TEXT,
  started_at TEXT,
  ended_at TEXT,
  integrity TEXT,
  tournament_id TEXT
);
CREATE TABLE IF NOT EXISTS tournaments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'arena',
  duration_min INTEGER NOT NULL DEFAULT 30,
  starts_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming',
  clock_ms INTEGER NOT NULL DEFAULT 180000,
  increment_ms INTEGER NOT NULL DEFAULT 2000,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tournament_entries (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  played INTEGER NOT NULL DEFAULT 0,
  won INTEGER NOT NULL DEFAULT 0,
  drawn INTEGER NOT NULL DEFAULT 0,
  lost INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tournament_id, user_id)
);
CREATE TABLE IF NOT EXISTS integrity_reports (
  game_id TEXT PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  verdict TEXT NOT NULL,
  metrics TEXT NOT NULL,
  flags TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);
`);
module.exports = db;

function addColumn(table, ddl) {
  try { db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + ddl); } catch (e) { /* already there */ }
}
addColumn('users', "role TEXT NOT NULL DEFAULT 'player'");
addColumn('users', "plan TEXT NOT NULL DEFAULT 'free'");
addColumn('users', "puzzle_rating INTEGER NOT NULL DEFAULT 1200");
addColumn('users', "banned_until TEXT");
addColumn('users', "muted_until TEXT");
addColumn('users', "is_guest INTEGER NOT NULL DEFAULT 0");
addColumn('users', "email_lc TEXT");
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_lc ON users (email_lc) WHERE email_lc IS NOT NULL;');

db.exec(`
CREATE TABLE IF NOT EXISTS identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  next TEXT,
  created_at TEXT NOT NULL
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS follows (
  follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, followee_id)
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  target_id TEXT,
  game_id TEXT,
  reason TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  reviewed_by TEXT,
  reviewed_at TEXT
);
CREATE TABLE IF NOT EXISTS puzzles (
  id TEXT PRIMARY KEY,
  fen TEXT NOT NULL,
  side TEXT NOT NULL,
  solution TEXT NOT NULL,
  motif TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  rating INTEGER NOT NULL,
  source TEXT NOT NULL,
  themes TEXT,
  plays INTEGER NOT NULL DEFAULT 0,
  solves INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS puzzle_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  solved INTEGER NOT NULL,
  at TEXT NOT NULL,
  UNIQUE (user_id, puzzle_id)
);
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL,
  stars INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS analysis_jobs (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  result TEXT,
  created_at TEXT NOT NULL
);
`);
