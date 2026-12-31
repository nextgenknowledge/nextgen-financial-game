/**
 * Keeps the team's private Google Sheet in step with the contest (docs/COMPETE.md, and the sheet's
 * own script in docs/compete/competition-sheet.gs). The database stays the scorekeeper: after a
 * sign-up or a finished run, each player who changed is sent as one whole row (their details and
 * what every counted run made), so sending one twice does no harm. The sheet answers with the
 * players ticked "Off the board", and those are taken off the game's leaderboard too.
 */
import type { D1Database } from './db';
import { useLimit, type CompeteEnv } from './security';
import { START_CASH } from './trade';

const BATCH = 25;
const MAX_BATCHES = 4;
/** Sends after a run or a sign-up are at least this far apart; one that has to wait tries again. */
const PUSH_MS = 3000;
/** Someone looking at the contest page checks the sheet's ticks this often at most. */
const POLL_MS = 60_000;

interface Row {
  id: string;
  test: number;
  nickname: string;
  full_name: string | null;
  contact: string | null;
  age: number;
  parent_name: string | null;
  parent_contact: string | null;
  created_at: number;
  best_at: number | null;
  disqualified: number;
  dq_push: number;
  rev: number;
}

/**
 * Takes an entry off the leaderboard or puts it back. Putting it back counts any runs it played
 * meanwhile. `push`: the change came from the Competition Manager, so the sheet's tick must follow.
 */
export async function setDisqualified(db: D1Database, id: string, off: boolean, reason: string | null, push: boolean) {
  const r = await db
    .prepare(`UPDATE entrants SET disqualified = ?, dq_reason = ?${push ? ', dq_push = 1, rev = rev + 1' : ''} WHERE id = ?`)
    .bind(off ? 1 : 0, off ? reason : null, id)
    .run();
  if (!off) {
    const best = await db
      .prepare('SELECT id, final_return, finished_at, ends_at FROM runs WHERE entrant_id = ? AND counted = 1 ORDER BY final_return DESC, finished_at ASC LIMIT 1')
      .bind(id)
      .first<{ id: string; final_return: number; finished_at: number | null; ends_at: number }>();
    if (best) await db.prepare('UPDATE entrants SET best_return = ?, best_at = ?, best_run = ?, rev = rev + 1 WHERE id = ? AND best_run IS NOT ?').bind(best.final_return, best.finished_at ?? best.ends_at, best.id, id, best.id).run();
  }
  return !!r.meta?.changes;
}

async function sendBatch(db: D1Database, url: string, fetcher: typeof fetch): Promise<number> {
  const rows = (await db.prepare('SELECT * FROM entrants WHERE sent < rev ORDER BY created_at LIMIT ?').bind(BATCH).all<Row>()).results;
  const players = await Promise.all(
    rows.map(async (e) => ({
      id: e.id,
      test: !!e.test,
      nickname: e.nickname,
      fullName: e.full_name,
      contact: e.contact,
      age: e.age,
      parentName: e.parent_name,
      parentContact: e.parent_contact,
      joined: e.created_at,
      bestAt: e.best_at,
      ...(e.dq_push ? { off: !!e.disqualified } : {}),
      // What each counted run made or lost, in dollars, oldest first
      runs: (await db.prepare('SELECT final_cash FROM runs WHERE entrant_id = ? AND counted = 1 ORDER BY started_at, id').bind(e.id).all<{ final_cash: number }>()).results.map((r) => Math.round((r.final_cash - START_CASH) * 100) / 100),
    })),
  );
  const res = await fetcher(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ players }) });
  // Google answers a wrong link or a crashed script with a web page, so only the script's own reply counts
  const reply = (await res.json()) as { ok?: boolean; off?: unknown };
  if (reply.ok !== true || !Array.isArray(reply.off)) throw new Error('sheet refused');
  if (rows.length)
    await db.batch(rows.map((e) => db.prepare('UPDATE entrants SET sent = ?, dq_push = CASE WHEN rev = ? THEN 0 ELSE dq_push END WHERE id = ?').bind(e.rev, e.rev, e.id)));

  // Follow the sheet's ticks, except where the Competition Manager has a newer answer on its way
  const off = new Set(reply.off.map(String));
  const known = (await db.prepare('SELECT id, disqualified FROM entrants WHERE dq_push = 0 AND sent > 0').all<{ id: string; disqualified: number }>()).results;
  for (const e of known) if (!!e.disqualified !== off.has(e.id)) await setDisqualified(db, e.id, off.has(e.id), 'Ticked off the board in the Google Sheet', false);
  return rows.length;
}

/** Brings the sheet up to date. Runs after the reply has gone out, and never breaks a request. */
export async function syncSheet(db: D1Database, env: CompeteEnv, clock: () => number, changed: boolean, fetcher: typeof fetch, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))) {
  if (!env.COMPETE_SHEET_URL) return;
  try {
    if (changed) {
      if (!(await useLimit(db, 'sheet:push', 1, PUSH_MS, clock()))) {
        await wait(PUSH_MS + 500);
        if (!(await useLimit(db, 'sheet:push', 1, PUSH_MS, clock()))) return; // another request is sending it
      }
    } else if (!(await useLimit(db, 'sheet:poll', 1, POLL_MS, clock()))) return;
    for (let i = 0; i < MAX_BATCHES; i++) if ((await sendBatch(db, env.COMPETE_SHEET_URL, fetcher)) < BATCH) return;
  } catch {
    // Nothing is marked as sent, so the next sync sends it again
  }
}
