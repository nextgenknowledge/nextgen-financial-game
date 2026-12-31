/**
 * The trading competition's server: every /api/compete route (functions/api/compete/[[path]].ts
 * passes requests here). The server owns the clock, the prices, the balances and the score. The
 * browser may only start a run, ask what has happened so far, and send "buy this with 25%, 50%
 * or all of my cash" or "sell all of this". Never send future prices or news, never trust a
 * number from the browser. Until the contest dates are set, only browsers signed in with the
 * team's admin code may start runs or enter, and everything they do is marked as a test.
 */
import { nicknameProblem } from '../../../src/game/nickname';
import { ASSETS, ASSET_INDEX, publicAssets } from './assets';
import { ensureSchema, type D1Database } from './db';
import { RUN_MS, STEPS, clock, makeRun, secureRand, stepAt, type Day, type Rand } from './market';
import { ADMIN_COOKIE, ADMIN_DAYS, PLAYER_COOKIE, adminToken, codeMatches, cookie, ipHash, isAdmin, limitLeft, randomId, readCookie, sha256, turnstileOk, useLimit, type CompeteEnv } from './security';
import { SHARES, buy, closeDay, newBook, results, sell, value, type Book, type Fill } from './trade';
import { organizer } from './organizer';
import { syncSheet } from './sheet';

export interface Deps {
  now: () => number;
  rand: () => Rand;
  fetcher: typeof fetch;
  /** Who is signed in to the Competition Manager (Cloudflare Access), or null. */
  organizerEmail: (req: Request, env: CompeteEnv, now: number) => Promise<string | null>;
}

export const BOARD_SIZE = 20;
const MAX_BODY = 4096;
const PLAYER_DAYS = 400;
/** Wrong admin codes allowed per connection per 15 minutes, and per day from everyone. */
const ADMIN_TRIES = 5;
const ADMIN_TRIES_ALL = 200;
/** Sign-ups per connection per day: enough for a whole classroom on one school network. */
const SIGNUPS_PER_IP = 60;
/** Settle up to this many abandoned runs whenever someone asks for the status. */
const SWEEP = 5;

type Headers = Record<string, string>;

export function json(body: unknown, status = 200, headers: Headers = {}, cookies: string[] = []) {
  const h = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(JSON.stringify(body), { status, headers: h });
}

export interface RunRow {
  id: string;
  player_id: string;
  entrant_id: string | null;
  started_at: number;
  ends_at: number;
  status: 'active' | 'finished' | 'quit';
  test: number;
  book: string;
  closed_days: number;
  version: number;
  final_cash: number | null;
  final_return: number | null;
  results: string | null;
  counted: number;
  finished_at: number | null;
}

interface PlayerRow {
  id: string;
  entrant_id: string | null;
  under13: number;
  created_at: number;
}

interface Settings {
  start: number | null;
  end: number | null;
}

export type ContestState = 'soon' | 'open' | 'closed';

/* ---------- small helpers ---------- */

export async function getSettings(db: D1Database): Promise<Settings> {
  const rows = (await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()).results;
  const num = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value;
    return v ? Number(v) || null : null;
  };
  return { start: num('start'), end: num('end') };
}

export function contestState(s: Settings, now: number): ContestState {
  if (!s.start || !s.end || now < s.start) return 'soon';
  return now < s.end ? 'open' : 'closed';
}

/** Days are big and never change: keep the last few in memory. */
const dayCache = new Map<string, Day>();
async function loadDay(db: D1Database, runId: string, day: number): Promise<Day> {
  const key = `${runId}:${day}`;
  const hit = dayCache.get(key);
  if (hit) return hit;
  const row = await db.prepare('SELECT data FROM days WHERE run_id = ? AND day = ?').bind(runId, day).first<{ data: string }>();
  if (!row) throw new Error('missing day');
  const d = JSON.parse(row.data) as Day;
  dayCache.set(key, d);
  if (dayCache.size > 300) dayCache.delete(dayCache.keys().next().value as string);
  return d;
}

async function loadRun(db: D1Database, id: unknown) {
  if (typeof id !== 'string' || id.length > 40) return null;
  return db.prepare('SELECT * FROM runs WHERE id = ?').bind(id).first<RunRow>();
}

const PUBLIC_BOOK = (book: Book, prices: Record<string, number>) => ({
  cash: book.cash,
  value: value(book, prices),
  fees: book.fees,
  pos: Object.entries(book.pos).map(([asset, p]) => ({ asset, qty: p.qty, paid: p.paid })),
});

function pricesAt(day: Day, step: number): Record<string, number> {
  return Object.fromEntries(ASSETS.map((a, i) => [a.id, day.prices[i][Math.max(0, step)]]));
}

/**
 * Brings a run up to date with the server's clock: sells everything at each day's close that
 * has passed, and finishes the run once time is up. Called on every request about a run, and
 * for abandoned runs by the sweep, so runs close by themselves.
 */
export async function settle(db: D1Database, run: RunRow, now: number): Promise<RunRow> {
  for (let attempt = 0; attempt < 4 && run.status === 'active'; attempt++) {
    const c = clock(now - run.started_at);
    const closeThrough = c.done ? 5 : c.day; // days before this one are over
    if (run.closed_days >= closeThrough) return run;
    const book = JSON.parse(run.book) as Book;
    const autos: Fill[] = [];
    const autoDays: number[] = [];
    for (let d = run.closed_days; d < closeThrough; d++) {
      const fills = closeDay(book, await loadDay(db, run.id, d));
      autos.push(...fills);
      autoDays.push(...fills.map(() => d));
    }
    const done = closeThrough >= 5;
    let res: string | null = null;
    if (done) {
      const days = await Promise.all([0, 1, 2, 3, 4].map((d) => loadDay(db, run.id, d)));
      res = JSON.stringify(results(book, { days }));
    }
    const upd = await db
      .prepare(
        `UPDATE runs SET book = ?, closed_days = ?, version = version + 1, status = ?, final_cash = ?, final_return = ?, results = ?, finished_at = ?
         WHERE id = ? AND version = ?`,
      )
      .bind(JSON.stringify(book), closeThrough, done ? 'finished' : 'active', done ? book.cash : null, done ? (JSON.parse(res!) as { ret: number }).ret : null, res, done ? run.started_at + RUN_MS : null, run.id, run.version)
      .run();
    if (upd.meta?.changes) {
      if (autos.length)
        await db.batch(
          autos.map((f, i) =>
            db
              .prepare('INSERT INTO orders (run_id, at, day, step, side, asset, share, qty, price, fee, cash_after, auto) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1)')
              .bind(run.id, run.started_at + stepAt(autoDays[i], STEPS - 1) + 500, autoDays[i], STEPS - 1, f.side, f.asset, f.qty, f.price, f.fee, f.cash),
          ),
        );
      const fresh = (await loadRun(db, run.id))!;
      if (fresh.status === 'finished') await credit(db, fresh);
      return (await loadRun(db, run.id))!;
    }
    run = (await loadRun(db, run.id))!;
  }
  return run;
}

/** Adds a finished run to its player's entry, if they have one, and keeps their best. */
export async function credit(db: D1Database, run: RunRow) {
  if (run.status !== 'finished' || run.counted || run.final_return === null) return;
  const player = await db.prepare('SELECT * FROM players WHERE id = ?').bind(run.player_id).first<PlayerRow & { test_entrant_id: string | null }>();
  if (!player || player.under13) return;
  const entrantId = run.test ? player.test_entrant_id : player.entrant_id;
  if (!entrantId) return;
  if (!run.test) {
    // A real run counts only if it was played inside the contest window
    const s = await getSettings(db);
    if (!s.start || !s.end || run.started_at < s.start || run.ends_at > s.end) return;
  }
  await db.batch([
    db.prepare('UPDATE runs SET counted = 1, entrant_id = ? WHERE id = ?').bind(entrantId, run.id),
    db.prepare('UPDATE entrants SET rev = rev + 1 WHERE id = ?').bind(entrantId),
    db
      .prepare('UPDATE entrants SET best_return = ?, best_at = ?, best_run = ? WHERE id = ? AND disqualified = 0 AND (best_return IS NULL OR best_return < ?)')
      .bind(run.final_return, run.finished_at ?? run.ends_at, run.id, entrantId, run.final_return),
  ]);
}

async function sweep(db: D1Database, now: number) {
  const stale = (await db.prepare("SELECT * FROM runs WHERE status = 'active' AND ends_at <= ? LIMIT ?").bind(now, SWEEP).all<RunRow>()).results;
  for (const r of stale) await settle(db, r, now).catch(() => {});
}

export async function board(db: D1Database, test: boolean) {
  const rows = (
    await db
      .prepare('SELECT id, nickname, best_return, best_at FROM entrants WHERE test = ? AND disqualified = 0 AND best_return IS NOT NULL ORDER BY best_return DESC, best_at ASC LIMIT ?')
      .bind(test ? 1 : 0, BOARD_SIZE)
      .all<{ id: string; nickname: string; best_return: number; best_at: number }>()
  ).results;
  return rows.map((r, i) => ({ rank: i + 1, nickname: r.nickname, ret: r.best_return, id: r.id }));
}

async function rankOf(db: D1Database, entrantId: string) {
  const me = await db.prepare('SELECT best_return, best_at, test, disqualified, nickname FROM entrants WHERE id = ?').bind(entrantId).first<{ best_return: number | null; best_at: number; test: number; disqualified: number; nickname: string }>();
  if (!me) return null;
  if (me.best_return === null || me.disqualified) return { nickname: me.nickname, best: me.best_return, rank: null as number | null };
  const above = await db
    .prepare('SELECT COUNT(*) AS n FROM entrants WHERE test = ? AND disqualified = 0 AND best_return IS NOT NULL AND (best_return > ? OR (best_return = ? AND best_at < ?))')
    .bind(me.test, me.best_return, me.best_return, me.best_at)
    .first<{ n: number }>();
  return { nickname: me.nickname, best: me.best_return, rank: (above?.n ?? 0) + 1 };
}

/* ---------- contact details ---------- */

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

/** "email", "phone" or null for a box that holds neither. */
export function contactKind(raw: string): 'email' | 'phone' | null {
  const s = raw.trim();
  if (EMAIL.test(s) && !/\.\./.test(s)) return 'email';
  const digits = s.replace(/[\s().-]/g, '');
  if (/^\+?\d{7,15}$/.test(digits)) return 'phone';
  return null;
}

export function contactKey(raw: string) {
  const s = raw.trim().toLowerCase();
  return contactKind(s) === 'email' ? s : s.replace(/\D/g, '');
}

/* ---------- the handler ---------- */

/** Routes after which the Google Sheet may have something new to hear, or to say. */
const SHEET_ROUTES = new Set(['POST enter', 'POST finish', 'POST organizer/disqualify', 'POST organizer/purge']);

/** Answers a request, then brings the Google Sheet up to date in the background (`later`). */
export async function handle(req: Request, env: CompeteEnv, deps: Deps, later: (work: Promise<unknown>) => void = () => {}): Promise<Response> {
  const res = await answer(req, env, deps);
  const url = new URL(req.url);
  const key = `${req.method} ${url.pathname.replace(/^\/api\/compete\/?/, '').replace(/\/$/, '')}`;
  const changed = SHEET_ROUTES.has(key);
  if (env.COMPETE_DB && env.COMPETE_SHEET_URL && res.ok && (changed || (key === 'GET status' && !url.searchParams.get('lite')))) later(syncSheet(env.COMPETE_DB, env, deps.now, changed, deps.fetcher));
  return res;
}

async function answer(req: Request, env: CompeteEnv, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/compete\/?/, '').replace(/\/$/, '');
  const now = deps.now();
  const db = env.COMPETE_DB;

  if (route.startsWith('organizer')) {
    if (!db) return json({ error: 'not set up' }, 503);
    await ensureSchema(db);
    const email = await deps.organizerEmail(req, env, now);
    if (!email) return json({ error: 'organizers only' }, 403);
    return organizer(route.slice('organizer'.length).replace(/^\//, ''), req, db, now, email);
  }

  if (req.method === 'POST') {
    // Only this site's own pages may post (no other site can use a player's cookies)
    if (req.headers.get('Origin') !== url.origin) return json({ error: 'forbidden' }, 403);
  }

  // Until the database is connected, the contest is simply "coming soon"
  if (!db && route === 'admin') return json({ error: "The contest's database isn't connected on Cloudflare yet, so no code can work. See docs/COMPETE.md, step 1." }, 503);
  if (!db) return route === 'status' ? json({ state: 'soon', start: null, end: null, now, board: [], me: { admin: false }, assets: publicAssets() }) : json({ error: 'coming soon' }, 403);
  await ensureSchema(db);

  const admin = await isAdmin(req, env, now);
  const cookies: string[] = [];
  let playerId = readCookie(req, PLAYER_COOKIE);
  if (!playerId || !/^[\w-]{16,40}$/.test(playerId)) playerId = undefined;
  const ensurePlayer = async () => {
    if (!playerId) {
      playerId = randomId();
      cookies.push(cookie(PLAYER_COOKIE, playerId, PLAYER_DAYS * 86_400));
    }
    await db.prepare('INSERT OR IGNORE INTO players (id, created_at, ip_hash) VALUES (?, ?, ?)').bind(playerId, now, await ipHash(req, db)).run();
    return playerId;
  };

  let body: Record<string, unknown> = {};
  if (req.method === 'POST') {
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'too big' }, 413);
    try {
      body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      return json({ error: 'bad request' }, 400);
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return json({ error: 'bad request' }, 400);
  }

  const settings = await getSettings(db);
  const state = contestState(settings, now);
  /** Real players may play only while the contest is open; the team may always test. */
  const mayPlay = admin || state === 'open';
  const reply = (b: unknown, status = 200) => json(b, status, {}, cookies);

  switch (`${req.method} ${route}`) {
    case 'GET status': {
      // The game's own quick check: just the state, for its Compete button and card
      if (url.searchParams.get('lite')) return reply({ state, me: { admin } });
      await sweep(db, now);
      const me: Record<string, unknown> = { admin };
      if (playerId) {
        const p = await db.prepare('SELECT * FROM players WHERE id = ?').bind(playerId).first<PlayerRow & { test_entrant_id: string | null }>();
        if (p) {
          me.under13 = !!p.under13;
          const eid = admin ? p.test_entrant_id : p.entrant_id;
          me.entered = !!eid;
          if (eid) Object.assign(me, await rankOf(db, eid));
          const active = await db.prepare("SELECT id FROM runs WHERE player_id = ? AND status = 'active' AND ends_at > ? ORDER BY started_at DESC LIMIT 1").bind(playerId, now).first<{ id: string }>();
          if (active) me.activeRun = active.id;
        }
      }
      const showDates = state !== 'soon' || admin;
      return reply({
        state,
        start: showDates ? settings.start : null,
        end: showDates ? settings.end : null,
        now,
        board: (await board(db, admin)).map(({ id: _id, ...r }) => r),
        test: admin,
        me,
        assets: publicAssets(),
        turnstileSiteKey: env.TURNSTILE_SITE_KEY ?? null,
      });
    }

    case 'POST admin': {
      if (body.logout) return json({ ok: true }, 200, {}, [cookie(ADMIN_COOKIE, '', 0, 'Strict')]);
      const ip = await ipHash(req, db);
      if (!(await limitLeft(db, `admin:${ip}`, ADMIN_TRIES, now)) || !(await limitLeft(db, 'admin:all', ADMIN_TRIES_ALL, now)))
        return json({ error: 'Too many wrong codes. Try again in 15 minutes.' }, 429);
      if (typeof body.code !== 'string' || body.code.length > 64 || !(await codeMatches(env, body.code))) {
        await useLimit(db, `admin:${ip}`, ADMIN_TRIES, 15 * 60_000, now);
        await useLimit(db, 'admin:all', ADMIN_TRIES_ALL, 86_400_000, now);
        return json({ error: 'That code is not right.' }, 401);
      }
      return json({ ok: true }, 200, {}, [cookie(ADMIN_COOKIE, adminToken(body.code, now), ADMIN_DAYS * 86_400, 'Strict')]);
    }

    case 'POST run': {
      if (!mayPlay) return reply({ error: state === 'closed' ? 'The contest has ended.' : 'The contest is coming soon.' }, 403);
      const pid = await ensurePlayer();
      // One run at a time: a second start rejoins the run already going
      const active = await db.prepare("SELECT * FROM runs WHERE player_id = ? AND status = 'active' ORDER BY started_at DESC LIMIT 1").bind(pid).first<RunRow>();
      if (active) {
        const s = await settle(db, active, now);
        if (s.status === 'active') return reply({ run: s.id, rejoined: true, startedAt: s.started_at, endsAt: s.ends_at, now });
      }
      const market = makeRun(deps.rand());
      const id = randomId();
      await db.batch([
        db.prepare("INSERT INTO runs (id, player_id, started_at, ends_at, status, test, book) VALUES (?, ?, ?, ?, 'active', ?, ?)").bind(id, pid, now, now + RUN_MS, admin ? 1 : 0, JSON.stringify(newBook())),
        ...market.days.map((d) => db.prepare('INSERT INTO days (run_id, day, data) VALUES (?, ?, ?)').bind(id, d.index, JSON.stringify(d))),
      ]);
      return reply({ run: id, startedAt: now, endsAt: now + RUN_MS, now, test: admin, countsUntil: settings.end });
    }

    case 'GET tick': {
      const run = await loadRun(db, url.searchParams.get('run'));
      if (!run || run.player_id !== playerId) return reply({ error: 'not found' }, 404);
      const s = await settle(db, run, now);
      const c = clock(now - s.started_at);
      const book = JSON.parse(s.book) as Book;
      const out: Record<string, unknown> = { run: s.id, now, startedAt: s.started_at, endsAt: s.ends_at, day: c.day, step: c.step, test: !!s.test };
      if (s.status !== 'active') {
        out.phase = 'done';
        out.status = s.status;
        out.book = { cash: book.cash, value: book.cash, fees: book.fees, pos: [] };
        return reply(out);
      }
      const day = await loadDay(db, s.id, c.day);
      out.phase = c.step < 0 ? 'card' : 'open';
      const want = Number(url.searchParams.get('day')) === c.day ? Math.max(0, Math.floor(Number(url.searchParams.get('have')) || 0)) : 0;
      // Only what has happened: prices up to this step and headlines already out
      if (c.step >= 0) {
        out.from = Math.min(want, c.step + 1);
        out.prices = day.prices.map((p) => p.slice(out.from as number, c.step + 1));
        out.headlines = day.headlines.filter((h) => h.step <= c.step).map(({ id, step, text, tag, asset }) => ({ id, step, text, tag, asset }));
      }
      // At the card, value at yesterday's close (everything was sold)
      out.book = PUBLIC_BOOK(book, c.step >= 0 ? pricesAt(day, c.step) : {});
      return reply(out);
    }

    case 'POST order': {
      const run = await loadRun(db, body.run);
      if (!run || run.player_id !== playerId) return reply({ error: 'not found' }, 404);
      const asset = typeof body.asset === 'string' ? body.asset : '';
      if (ASSET_INDEX[asset] === undefined) return reply({ error: 'unknown asset' }, 400);
      if (body.side !== 'buy' && body.side !== 'sell') return reply({ error: 'bad side' }, 400);
      const share = Number(body.share);
      if (body.side === 'buy' && !SHARES.includes(share as 0.25)) return reply({ error: 'bad share' }, 400);
      let r = await settle(db, run, now);
      for (let attempt = 0; attempt < 4; attempt++) {
        if (r.status !== 'active') return reply({ error: 'The run is over.' }, 409);
        const c = clock(now - r.started_at);
        if (c.step < 0 || c.done) return reply({ error: 'The market is closed.' }, 409);
        const day = await loadDay(db, r.id, c.day);
        // The server's own price at the moment the order arrives
        const price = day.prices[ASSET_INDEX[asset]][c.step];
        const book = JSON.parse(r.book) as Book;
        const fill = body.side === 'buy' ? buy(book, asset, share, price, c.day, c.step) : sell(book, asset, price, c.day, c.step);
        if (typeof fill === 'string') return reply({ error: fill }, 409);
        const upd = await db.prepare('UPDATE runs SET book = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(book), r.id, r.version).run();
        if (upd.meta?.changes) {
          await db
            .prepare('INSERT INTO orders (run_id, at, day, step, side, asset, share, qty, price, fee, cash_after, auto) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)')
            .bind(r.id, now, c.day, c.step, fill.side, asset, fill.side === 'buy' ? share : null, fill.qty, fill.price, fill.fee, fill.cash)
            .run();
          return reply({ ok: true, fill, book: PUBLIC_BOOK(book, pricesAt(day, c.step)) });
        }
        r = (await loadRun(db, r.id))!;
      }
      return reply({ error: 'busy' }, 409);
    }

    case 'POST finish': {
      const run = await loadRun(db, body.run);
      if (!run || run.player_id !== playerId) return reply({ error: 'not found' }, 404);
      if (body.quit === true && run.status === 'active') {
        // Quitting ends the run with no score
        await db.prepare("UPDATE runs SET status = 'quit', finished_at = ?, version = version + 1 WHERE id = ? AND status = 'active'").bind(now, run.id).run();
        return reply({ ok: true, status: 'quit' });
      }
      const s = await settle(db, run, now);
      if (s.status === 'active') return reply({ error: 'The run is not over yet.' }, 409);
      if (s.status === 'quit') return reply({ status: 'quit' });
      return reply(await runSummary(db, s, playerId!, settings, now));
    }

    case 'POST enter':
      return enter(req, env, deps, db, body, admin, mayPlay, state, ensurePlayer, reply, now, settings);

    default:
      return reply({ error: 'not found' }, 404);
  }
}

/** What the results screen shows: the run's numbers, and the player's place if they've entered. */
async function runSummary(db: D1Database, run: RunRow, playerId: string, settings: Settings, now: number) {
  const res = JSON.parse(run.results ?? '{}');
  const p = await db.prepare('SELECT * FROM players WHERE id = ?').bind(playerId).first<PlayerRow & { test_entrant_id: string | null }>();
  const eid = run.test ? p?.test_entrant_id : p?.entrant_id;
  const counts = !!run.test || (!!settings.start && !!settings.end && run.started_at >= settings.start && run.ends_at <= settings.end);
  return {
    status: run.status,
    run: run.id,
    test: !!run.test,
    results: res,
    counts,
    entered: !!eid,
    under13: !!p?.under13,
    me: eid ? await rankOf(db, eid) : null,
    now,
  };
}

async function enter(
  req: Request,
  env: CompeteEnv,
  deps: Deps,
  db: D1Database,
  body: Record<string, unknown>,
  admin: boolean,
  mayPlay: boolean,
  state: ContestState,
  ensurePlayer: () => Promise<string>,
  reply: (b: unknown, status?: number) => Response,
  now: number,
  settings: Settings,
) {
  if (!mayPlay) return reply({ error: state === 'closed' ? 'The contest has ended.' : 'The contest is coming soon.' }, 403);
  const pid = await ensurePlayer();
  const player = (await db.prepare('SELECT * FROM players WHERE id = ?').bind(pid).first<PlayerRow & { test_entrant_id: string | null }>())!;
  const test = admin ? 1 : 0;
  const col = admin ? 'test_entrant_id' : 'entrant_id';
  const str = (k: string, max = 120) => (typeof body[k] === 'string' ? (body[k] as string).trim().replace(/\s+/g, ' ').slice(0, max) : '');

  const attach = async (entrantId: string) => {
    const last = await db.prepare("SELECT * FROM runs WHERE player_id = ? AND test = ? AND status = 'finished' AND counted = 0 ORDER BY started_at DESC LIMIT 1").bind(pid, test).first<RunRow>();
    if (last) await credit(db, last);
    const run = last ? await loadRun(db, last.id) : null;
    return reply({ ok: true, me: await rankOf(db, entrantId), summary: run ? await runSummary(db, run, pid, settings, now) : null });
  };

  // Already entered on this browser: just add the run
  const existing = player[col as 'entrant_id'];
  if (existing) return attach(existing);

  const age = Number(body.age);
  if (!Number.isInteger(age) || age < 5 || age > 120) return reply({ error: 'Please enter your age.' }, 400);
  if (age < 13) {
    // Under 13s keep playing for fun, off the leaderboard, and nothing personal is saved
    await db.prepare('UPDATE players SET under13 = 1 WHERE id = ?').bind(pid).run();
    return reply({ ok: true, under13: true });
  }
  if (player.under13) return reply({ ok: true, under13: true });

  const nickname = str('nickname', 16);
  const fullName = str('fullName', 80);
  const contact = str('contact', 120);
  const nick = nicknameProblem(nickname);
  if (nick) return reply({ error: nick, field: 'nickname' }, 400);
  if (fullName.length < 2 || !/^[\p{L}][\p{L}' .-]*$/u.test(fullName)) return reply({ error: 'Please enter your full name.', field: 'fullName' }, 400);
  if (!contactKind(contact)) return reply({ error: 'Enter a phone number or an email address we can reach you at.', field: 'contact' }, 400);
  const minor = age < 18;
  const parentName = minor ? str('parentName', 80) : '';
  const parentContact = minor ? str('parentContact', 120) : '';
  if (minor) {
    if (parentName.length < 2) return reply({ error: "Please enter your parent or guardian's name.", field: 'parentName' }, 400);
    if (!contactKind(parentContact)) return reply({ error: "Enter your parent or guardian's phone number or email.", field: 'parentContact' }, 400);
    if (body.parentOk !== true) return reply({ error: 'Your parent or guardian needs to say you can enter.', field: 'parentOk' }, 400);
  }
  if (body.agreeRules !== true) return reply({ error: 'Please agree to the contest rules.', field: 'agreeRules' }, 400);

  const ip = await ipHash(req, db);
  // Turnstile on every real entry; team tests skip it only while it isn't set up
  if (!(admin && !env.TURNSTILE_SECRET)) {
    const ok = await turnstileOk(env, typeof body.turnstile === 'string' ? body.turnstile : '', req.headers.get('CF-Connecting-IP'), deps.fetcher);
    if (!ok) return reply({ error: 'Please finish the "I am human" check.', field: 'turnstile' }, 400);
  }

  const key = await sha256(contactKey(contact));
  // The same phone number or email on another device joins the same entry, without showing or changing it
  const same = await db.prepare('SELECT id FROM entrants WHERE contact_key = ? AND test = ?').bind(key, test).first<{ id: string }>();
  if (same) {
    await db.prepare(`UPDATE players SET ${col} = ? WHERE id = ?`).bind(same.id, pid).run();
    return attach(same.id);
  }
  if (!(await useLimit(db, `signup:${ip}`, SIGNUPS_PER_IP, 86_400_000, now))) return reply({ error: 'Too many sign-ups from this connection today. Try again tomorrow.' }, 429);

  const id = randomId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO entrants (id, nickname, full_name, contact, contact_key, age, age_group, parent_name, parent_contact, parent_ok, agreed_rules, test, created_at, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .bind(id, nickname, fullName, contact, key, age, minor ? '13-17' : '18+', parentName || null, parentContact || null, minor ? 1 : 0, test, now, ip),
    db.prepare(`UPDATE players SET ${col} = ? WHERE id = ?`).bind(id, pid),
  ]);
  return attach(id);
}

/** Production wiring. */
export const liveDeps = (organizerEmail: Deps['organizerEmail']): Deps => ({ now: () => Date.now(), rand: secureRand, fetcher: fetch, organizerEmail });
