/**
 * The Competition Manager's API (/api/compete/organizer/...). Only reachable with a valid
 * Cloudflare Access sign-in for an email on ORGANIZER_EMAILS (checked in server.ts before this
 * runs). This is the only place contact details ever leave the database.
 */
import { ASSETS } from './assets';
import type { D1Database } from './db';
import { stepAt, type Day } from './market';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export const PRIZE_STATUSES = ['not contacted', 'contacted', 'confirmed', 'paid'] as const;
/** An order this soon after a headline came out is faster than a person can read it. */
export const TOO_FAST_MS = 900;

interface EntrantRow {
  id: string;
  nickname: string;
  full_name: string | null;
  contact: string | null;
  age: number;
  age_group: string;
  parent_name: string | null;
  parent_contact: string | null;
  parent_ok: number;
  best_return: number | null;
  best_at: number | null;
  best_run: string | null;
  test: number;
  disqualified: number;
  dq_reason: string | null;
  prize_status: string;
  created_at: number;
  ip_hash: string | null;
  contacts_deleted: number;
  runs?: number;
  browsers?: number;
}

const testFlag = (url: URL) => (url.searchParams.get('test') === '1' ? 1 : 0);

async function entrants(db: D1Database, test: number) {
  const rows = (
    await db
      .prepare(
        `SELECT e.*, (SELECT COUNT(*) FROM runs r WHERE r.entrant_id = e.id AND r.status = 'finished') AS runs,
                (SELECT COUNT(*) FROM players p WHERE p.entrant_id = e.id OR p.test_entrant_id = e.id) AS browsers
         FROM entrants e WHERE e.test = ?
         ORDER BY e.disqualified ASC, e.best_return IS NULL ASC, e.best_return DESC, e.best_at ASC`,
      )
      .bind(test)
      .all<EntrantRow>()
  ).results;
  let rank = 0;
  return rows.map((e) => ({
    id: e.id,
    rank: !e.disqualified && e.best_return !== null ? ++rank : null,
    nickname: e.nickname,
    fullName: e.full_name,
    contact: e.contact,
    age: e.age,
    ageGroup: e.age_group,
    parentName: e.parent_name,
    parentContact: e.parent_contact,
    parentOk: !!e.parent_ok,
    best: e.best_return,
    bestAt: e.best_at,
    bestRun: e.best_run,
    runs: e.runs ?? 0,
    browsers: e.browsers ?? 0,
    disqualified: !!e.disqualified,
    dqReason: e.dq_reason,
    prizeStatus: e.prize_status,
    joinedAt: e.created_at,
    ipHash: e.ip_hash,
    contactsDeleted: !!e.contacts_deleted,
  }));
}

type Listed = Awaited<ReturnType<typeof entrants>>[number];

async function runDetail(db: D1Database, id: string) {
  const run = await db.prepare('SELECT id, entrant_id, player_id, started_at, ends_at, status, test, final_cash, final_return, results, counted FROM runs WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!run) return null;
  const orders = (await db.prepare('SELECT at, day, step, side, asset, share, qty, price, fee, cash_after, auto FROM orders WHERE run_id = ? ORDER BY id').bind(id).all()).results;
  const days = (await db.prepare('SELECT day, data FROM days WHERE run_id = ? ORDER BY day').bind(id).all<{ day: number; data: string }>()).results.map((r) => {
    const d = JSON.parse(r.data) as Day;
    return {
      day: d.index,
      headlines: d.headlines.map((h) => ({ ...h, at: (run.started_at as number) + stepAt(d.index, h.step) })),
      events: d.events,
      prices: d.prices,
    };
  });
  return { ...run, results: run.results ? JSON.parse(run.results as string) : null, orders, days };
}

/** Orders placed faster than a person could have read the headline. */
async function fastTrades(db: D1Database, runId: string) {
  const run = await db.prepare('SELECT started_at FROM runs WHERE id = ?').bind(runId).first<{ started_at: number }>();
  if (!run) return { fast: 0, orders: 0, quickest: null as number | null };
  const orders = (await db.prepare('SELECT at, day, asset FROM orders WHERE run_id = ? AND auto = 0').bind(runId).all<{ at: number; day: number; asset: string }>()).results;
  const days = (await db.prepare('SELECT day, data FROM days WHERE run_id = ?').bind(runId).all<{ day: number; data: string }>()).results;
  const times = new Map<number, number[]>();
  for (const r of days) times.set(r.day, (JSON.parse(r.data) as Day).headlines.map((h) => run.started_at + stepAt(r.day, h.step)));
  let fast = 0;
  let quickest: number | null = null;
  for (const o of orders) {
    const before = (times.get(o.day) ?? []).filter((t) => t <= o.at).map((t) => o.at - t);
    if (!before.length) continue;
    const gap = Math.min(...before);
    quickest = quickest === null ? gap : Math.min(quickest, gap);
    if (gap < TOO_FAST_MS) fast++;
  }
  return { fast, orders: orders.length, quickest };
}

async function flags(db: D1Database, test: number) {
  const list = await entrants(db, test);
  const out: { kind: string; who: string[]; detail: string }[] = [];
  const group = (key: (e: Listed) => string | null, kind: string, detail: (n: number) => string) => {
    const by = new Map<string, Listed[]>();
    for (const e of list) {
      const k = key(e);
      if (k) by.set(k, [...(by.get(k) ?? []), e]);
    }
    for (const g of by.values()) if (g.length > 1) out.push({ kind, who: g.map((e) => e.id), detail: detail(g.length) });
  };
  group((e) => e.fullName?.toLowerCase().replace(/[^a-z]/g, '') || null, 'duplicate', (n) => `${n} entries share the same full name`);
  group((e) => (e.parentContact ? e.parentContact.toLowerCase().replace(/[^a-z0-9@.]/g, '') : null), 'duplicate', (n) => `${n} entries give the same parent contact`);
  group((e) => e.ipHash, 'same connection', (n) => `${n} entries signed up from the same connection (could be a classroom)`);
  for (const e of list) if (e.browsers >= 3) out.push({ kind: 'duplicate', who: [e.id], detail: `Entry joined from ${e.browsers} browsers` });

  const ranked = list.filter((e) => e.rank !== null);
  for (const e of ranked.slice(0, 10)) {
    if (!e.bestRun) continue;
    const f = await fastTrades(db, e.bestRun);
    if (f.fast >= 2) out.push({ kind: 'too fast', who: [e.id], detail: `${f.fast} of ${f.orders} trades in their best run came less than ${TOO_FAST_MS / 1000}s after a headline (quickest ${f.quickest} ms)` });
  }
  const scores = ranked.slice(0, 20).map((e) => e.best!).sort((a, b) => a - b);
  const median = scores.length ? scores[Math.floor(scores.length / 2)] : 0;
  if (ranked.length >= 2 && ranked[0].best! - ranked[1].best! > 0.1) out.push({ kind: 'far ahead', who: [ranked[0].id], detail: `Best score is ${pts(ranked[0].best! - ranked[1].best!)} points above second place` });
  for (const e of ranked.slice(0, 10)) if (e.best! > 0.6 || (scores.length >= 5 && e.best! - median > 0.3)) out.push({ kind: 'far ahead', who: [e.id], detail: `Score ${pts(e.best!)}% is far above the usual top scores (median of the top 20 is ${pts(median)}%)` });
  return out;
}

const pts = (x: number) => (x * 100).toFixed(1);

function csvCell(v: unknown) {
  let s = v === null || v === undefined ? '' : String(v);
  // Stop spreadsheets from running a cell as a formula
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function organizer(route: string, req: Request, db: D1Database, now: number, email: string): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'POST' && req.headers.get('Origin') !== url.origin) return json({ error: 'forbidden' }, 403);
  const body = req.method === 'POST' ? ((await req.json().catch(() => ({}))) as Record<string, unknown>) : {};
  const test = testFlag(url);

  switch (`${req.method} ${route}`) {
    case 'GET me':
      return json({ email, now });

    case 'GET overview': {
      const n = async (sql: string, ...v: unknown[]) => ((await db.prepare(sql).bind(...v).first<{ n: number }>())?.n ?? 0);
      const top = await db.prepare('SELECT nickname, best_return FROM entrants WHERE test = ? AND disqualified = 0 AND best_return IS NOT NULL ORDER BY best_return DESC, best_at ASC LIMIT 1').bind(test).first<{ nickname: string; best_return: number }>();
      const settings = (await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>()).results;
      return json({
        signups: await n('SELECT COUNT(*) AS n FROM entrants WHERE test = ?', test),
        runs: await n("SELECT COUNT(*) AS n FROM runs WHERE test = ? AND status = 'finished'", test),
        runsToday: await n("SELECT COUNT(*) AS n FROM runs WHERE test = ? AND status = 'finished' AND started_at > ?", test, now - 86_400_000),
        playing: await n("SELECT COUNT(*) AS n FROM runs WHERE test = ? AND status = 'active' AND ends_at > ?", test, now),
        players: await n('SELECT COUNT(DISTINCT player_id) AS n FROM runs WHERE test = ?', test),
        under13: await n('SELECT COUNT(*) AS n FROM players WHERE under13 = 1'),
        disqualified: await n('SELECT COUNT(*) AS n FROM entrants WHERE test = ? AND disqualified = 1', test),
        top: top ? { nickname: top.nickname, ret: top.best_return } : null,
        start: Number(settings.find((s) => s.key === 'start')?.value) || null,
        end: Number(settings.find((s) => s.key === 'end')?.value) || null,
        now,
      });
    }

    case 'GET entrants': {
      const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
      let list = await entrants(db, test);
      if (q) list = list.filter((e) => [e.nickname, e.fullName, e.contact, e.parentName, e.parentContact].some((v) => v?.toLowerCase().includes(q)));
      return json({ entrants: list });
    }

    case 'GET entrant': {
      const id = url.searchParams.get('id') ?? '';
      const e = (await entrants(db, 0)).concat(await entrants(db, 1)).find((x) => x.id === id);
      if (!e) return json({ error: 'not found' }, 404);
      const runs = (
        await db
          .prepare("SELECT id, started_at, ends_at, status, final_return, final_cash, counted, (SELECT COUNT(*) FROM orders o WHERE o.run_id = runs.id AND o.auto = 0) AS trades FROM runs WHERE entrant_id = ? OR player_id IN (SELECT id FROM players WHERE entrant_id = ? OR test_entrant_id = ?) ORDER BY started_at DESC LIMIT 200")
          .bind(id, id, id)
          .all()
      ).results;
      return json({ entrant: e, runs });
    }

    case 'GET run': {
      const d = await runDetail(db, url.searchParams.get('id') ?? '');
      return d ? json({ run: d, assets: ASSETS.map((a) => ({ id: a.id, name: a.name })) }) : json({ error: 'not found' }, 404);
    }

    case 'GET flags':
      return json({ flags: await flags(db, test) });

    case 'POST settings': {
      const read = (k: string) => (body[k] === null || body[k] === '' ? null : Number(body[k]));
      const start = read('start');
      const end = read('end');
      if ((start !== null && !Number.isFinite(start)) || (end !== null && !Number.isFinite(end))) return json({ error: 'bad date' }, 400);
      if (start !== null && end !== null && end <= start) return json({ error: 'The end must be after the start.' }, 400);
      await db.batch([
        db.prepare("INSERT INTO settings (key, value) VALUES ('start', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(start === null ? '' : String(start)),
        db.prepare("INSERT INTO settings (key, value) VALUES ('end', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(end === null ? '' : String(end)),
      ]);
      return json({ ok: true, start, end });
    }

    case 'POST disqualify': {
      const id = String(body.id ?? '');
      const undo = body.undo === true;
      const r = await db.prepare('UPDATE entrants SET disqualified = ?, dq_reason = ? WHERE id = ?').bind(undo ? 0 : 1, undo ? null : String(body.reason ?? '').slice(0, 300) || 'No reason given', id).run();
      return r.meta?.changes ? json({ ok: true }) : json({ error: 'not found' }, 404);
    }

    case 'POST prize': {
      const status = String(body.status ?? '');
      if (!PRIZE_STATUSES.includes(status as 'paid')) return json({ error: 'bad status' }, 400);
      const r = await db.prepare('UPDATE entrants SET prize_status = ? WHERE id = ?').bind(status, String(body.id ?? '')).run();
      return r.meta?.changes ? json({ ok: true }) : json({ error: 'not found' }, 404);
    }

    case 'POST purge': {
      // 30 days after prizes are paid: forget everyone's contact details, keep the scores
      if (body.confirm !== 'DELETE') return json({ error: 'Type DELETE to confirm.' }, 400);
      const r = await db.prepare('UPDATE entrants SET full_name = NULL, contact = NULL, parent_name = NULL, parent_contact = NULL, contacts_deleted = 1 WHERE test = ?').bind(test).run();
      return json({ ok: true, cleared: r.meta?.changes ?? 0 });
    }

    case 'GET export': {
      const list = await entrants(db, test);
      const cols: [string, (e: Listed) => unknown][] = [
        ['Rank', (e) => e.rank],
        ['Nickname', (e) => e.nickname],
        ['Full name', (e) => e.fullName],
        ['Phone or email', (e) => e.contact],
        ['Age', (e) => e.age],
        ['Best return %', (e) => (e.best === null ? '' : (e.best * 100).toFixed(2))],
        ['Best set at (UTC)', (e) => (e.bestAt ? new Date(e.bestAt).toISOString() : '')],
        ['Runs', (e) => e.runs],
        ['Parent or guardian', (e) => e.parentName],
        ['Parent contact', (e) => e.parentContact],
        ['Parent said yes', (e) => (e.ageGroup === '13-17' ? (e.parentOk ? 'yes' : 'no') : '')],
        ['Prize status', (e) => e.prizeStatus],
        ['Disqualified', (e) => (e.disqualified ? `yes: ${e.dqReason ?? ''}` : '')],
        ['Joined (UTC)', (e) => new Date(e.joinedAt).toISOString()],
        ['Entry id', (e) => e.id],
      ];
      const csv = [cols.map(([h]) => h).join(','), ...list.map((e) => cols.map(([, f]) => csvCell(f(e))).join(','))].join('\r\n');
      const stamp = new Date(now).toISOString().slice(0, 10);
      return new Response('\ufeff' + csv, {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="fin-city-competition-${test ? 'test-' : ''}entries-${stamp}.csv"`, 'Cache-Control': 'no-store' },
      });
    }

    default:
      return json({ error: 'not found' }, 404);
  }
}
