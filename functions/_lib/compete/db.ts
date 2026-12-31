/**
 * The trading competition's Cloudflare D1 database: the few D1 types we use, and the tables,
 * created on first use (so setting up needs no command line; see docs/COMPETE.md).
 *   settings  contest start and end (empty until launch), and the salt for hashed addresses
 *   players   one row per browser (a random id in an HttpOnly cookie), linked to its entry
 *             and, for the team, a separate test entry
 *   entrants  one row per person on the leaderboard: nickname, contact details, best return. `rev`
 *             goes up with every change and `sent` is the last one the Google Sheet has
 *   runs      every run: player, times, status, the book (cash and holdings), final return. A
 *             paused run has `paused_at`; `ends_at` moves later by each pause once it's over.
 *             (`closed_days` belongs to the first version of the contest and is unused.)
 *   markets   each run's full secret prices and news, as one JSON document
 *   orders    every trade: `at` is the run's start plus trading time (pauses left out), `day`
 *             counts from 0 and `step` within the day (`share` is from the first version)
 *   limits    counters for wrong admin codes and sign-ups per connection
 */

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  meta?: { changes?: number };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY, entrant_id TEXT, test_entrant_id TEXT, under13 INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, ip_hash TEXT)`,
  `CREATE TABLE IF NOT EXISTS entrants (
    id TEXT PRIMARY KEY, nickname TEXT NOT NULL, full_name TEXT, contact TEXT, contact_key TEXT NOT NULL,
    age INTEGER NOT NULL, age_group TEXT NOT NULL, parent_name TEXT, parent_contact TEXT, parent_ok INTEGER NOT NULL DEFAULT 0,
    agreed_rules INTEGER NOT NULL, best_return REAL, best_at INTEGER, best_run TEXT, test INTEGER NOT NULL,
    disqualified INTEGER NOT NULL DEFAULT 0, dq_reason TEXT, prize_status TEXT NOT NULL DEFAULT 'not contacted',
    created_at INTEGER NOT NULL, ip_hash TEXT, contacts_deleted INTEGER NOT NULL DEFAULT 0,
    rev INTEGER NOT NULL DEFAULT 1, sent INTEGER NOT NULL DEFAULT 0, dq_push INTEGER NOT NULL DEFAULT 0,
    UNIQUE (contact_key, test))`,
  `CREATE INDEX IF NOT EXISTS entrants_board ON entrants (test, disqualified, best_return DESC, best_at ASC)`,
  `CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY, player_id TEXT NOT NULL, entrant_id TEXT, started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
    status TEXT NOT NULL, test INTEGER NOT NULL, book TEXT NOT NULL, closed_days INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 0, final_cash REAL, final_return REAL, results TEXT, counted INTEGER NOT NULL DEFAULT 0,
    finished_at INTEGER, paused_at INTEGER, paused_ms INTEGER NOT NULL DEFAULT 0, pauses TEXT NOT NULL DEFAULT '[]')`,
  `CREATE INDEX IF NOT EXISTS runs_player ON runs (player_id, status)`,
  `CREATE INDEX IF NOT EXISTS runs_open ON runs (status, ends_at)`,
  `CREATE INDEX IF NOT EXISTS runs_entrant ON runs (entrant_id, status)`,
  `CREATE TABLE IF NOT EXISTS markets (run_id TEXT PRIMARY KEY, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT NOT NULL, at INTEGER NOT NULL, day INTEGER NOT NULL, step INTEGER NOT NULL,
    side TEXT NOT NULL, asset TEXT NOT NULL, share REAL, qty REAL NOT NULL, price REAL NOT NULL, fee REAL NOT NULL,
    cash_after REAL NOT NULL, auto INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS orders_run ON orders (run_id, id)`,
  `CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at INTEGER NOT NULL)`,
];

/** Columns added after the live database was first made. */
const ADDED: [table: string, column: string, type: string][] = [
  ['runs', 'paused_at', 'INTEGER'],
  ['runs', 'paused_ms', 'INTEGER NOT NULL DEFAULT 0'],
  ['runs', 'pauses', "TEXT NOT NULL DEFAULT '[]'"],
];

async function columns(db: D1Database, table: string) {
  return new Set((await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>()).results.map((c) => c.name));
}

const ready = new WeakSet<object>();

/** Creates the tables, and adds any newer columns, once per database per server instance. */
export async function ensureSchema(db: D1Database) {
  if (ready.has(db)) return;
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  for (const [table, column, type] of ADDED) {
    if ((await columns(db, table)).has(column)) continue;
    try {
      await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run();
    } catch (e) {
      // Another server instance may have added it a moment ago
      if (!(await columns(db, table)).has(column)) throw e;
    }
  }
  ready.add(db);
}
