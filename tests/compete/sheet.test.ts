import { describe, expect, it } from 'vitest';
import { handle, type Deps } from '../../functions/_lib/compete/server';
import { RUN_MS, stepAt } from '../../functions/_lib/compete/market';
import { syncSheet } from '../../functions/_lib/compete/sheet';
import { codeMatches, type CompeteEnv } from '../../functions/_lib/compete/security';
import { testRand } from '../../tools/compete/bots';
import { fakeD1 } from './fakeD1';

const ORIGIN = 'https://fincity.dev';
const SHEET = 'https://sheet.example/exec?key=k';

/** The server with a pretend Google Sheet: rows by entry id, and whoever is ticked off. */
function world() {
  const db = fakeD1();
  const clock = { t: 1_800_000_000_000 };
  const sheet = { rows: new Map<string, Record<string, any>>(), off: new Set<string>(), down: false, posts: 0 };
  const env: CompeteEnv = { COMPETE_DB: db, COMPETE_ADMIN_CODE: 'TEST', TURNSTILE_SECRET: 's', COMPETE_SHEET_URL: SHEET };
  let seed = 1;
  const fetcher = (async (url: string, init: RequestInit) => {
    if (url !== SHEET) return new Response('{"success":true}');
    sheet.posts++;
    if (sheet.down) return new Response('<html>Sorry</html>');
    for (const p of JSON.parse(init.body as string).players) {
      sheet.rows.set(p.id, p);
      if (p.off === true) sheet.off.add(p.id);
      if (p.off === false) sheet.off.delete(p.id);
    }
    return new Response(JSON.stringify({ ok: true, off: [...sheet.off] }));
  }) as unknown as typeof fetch;
  const deps: Deps = { now: () => clock.t, rand: () => testRand(seed++), fetcher, organizerEmail: async () => 'team@example.org' };
  const client = (ip: string) => {
    let jar = '';
    return async (method: string, route: string, body?: unknown) => {
      const work: Promise<unknown>[] = [];
      const res = await handle(new Request(`${ORIGIN}/api/compete/${route}`, { method, headers: { Origin: ORIGIN, Cookie: jar, 'CF-Connecting-IP': ip }, body: body === undefined ? undefined : JSON.stringify(body) }), env, deps, (p) => work.push(p));
      await Promise.all(work);
      for (const c of res.headers.getSetCookie()) jar = [jar, c.split(';')[0]].filter(Boolean).join('; ');
      return (await res.json()) as Record<string, any>;
    };
  };
  const later = (ms = 61_000) => (clock.t += ms);
  const run = async (call: ReturnType<typeof client>) => {
    const s = await call('POST', 'run', {});
    clock.t = s.startedAt + stepAt(3);
    await call('POST', 'order', { run: s.run, asset: 'NVDA', side: 'buy', amount: 10_000 });
    clock.t = s.startedAt + RUN_MS + 10;
    const { results } = await call('POST', 'finish', { run: s.run });
    later(5000); // reading the results before doing anything else
    return results as { final: number; ret: number };
  };
  return { db, env, deps, clock, sheet, client, later, run, open: () => client('9')('POST', 'organizer/settings', { start: clock.t - 1000, end: clock.t + 1e10 }) };
}

const person = (contact: string, nickname: string) => ({ age: 19, nickname, fullName: 'Tess Example', contact, agreeRules: true, turnstile: 'ok' });
const names = (s: Record<string, any>) => s.board.map((r: { nickname: string }) => r.nickname);

describe('competition Google Sheet', () => {
  it('sends one row per player with what every run made, oldest first', async () => {
    const w = world();
    await w.open();
    const c = w.client('1');
    const made = [(await w.run(c)).final];
    await c('POST', 'enter', person('tess@example.org', 'Tess'));
    for (let i = 0; i < 2; i++) {
      w.later();
      made.push((await w.run(c)).final);
    }
    expect(w.sheet.rows.size).toBe(1);
    const row = [...w.sheet.rows.values()][0];
    expect(row).toMatchObject({ nickname: 'Tess', fullName: 'Tess Example', contact: 'tess@example.org', test: false });
    expect(row.runs).toEqual(made.map((m) => Math.round((m - 10_000) * 100) / 100));
    // The sheet's own leaderboard (most made) agrees with the game's (best return)
    expect(Math.max(...row.runs) / 10_000).toBeCloseTo((await c('GET', 'status')).board[0].ret, 5);
  });

  it('keeps anything the sheet missed and sends it once the sheet is back', async () => {
    const w = world();
    await w.open();
    const c = w.client('1');
    w.sheet.down = true;
    await w.run(c);
    await c('POST', 'enter', person('tess@example.org', 'Tess'));
    expect(w.sheet.rows.size).toBe(0);
    w.sheet.down = false;
    w.later();
    await w.client('2')('GET', 'status');
    expect([...w.sheet.rows.values()][0].runs).toHaveLength(1);
  });

  it('takes players ticked off in the sheet off the leaderboard, and puts them back', async () => {
    const w = world();
    await w.open();
    const c = w.client('1');
    await w.run(c);
    await c('POST', 'enter', person('tess@example.org', 'Tess'));
    const id = [...w.sheet.rows.keys()][0];
    w.sheet.off.add(id);
    w.later();
    await c('GET', 'status');
    expect(names(await c('GET', 'status'))).toEqual([]);
    // Runs played meanwhile still count once they're back, and don't clear the tick
    w.later();
    const runs = [w.sheet.rows.get(id)!.runs[0], (await w.run(c)).final - 10_000];
    expect(w.sheet.off.has(id)).toBe(true);
    w.sheet.off.delete(id);
    w.later();
    await c('GET', 'status');
    const s = await c('GET', 'status');
    expect(names(s)).toEqual(['Tess']);
    expect(s.board[0].ret).toBeCloseTo(Math.max(...runs) / 10_000, 5);
  });

  it("ticks the sheet when the Competition Manager disqualifies someone, and clears contacts on purge", async () => {
    const w = world();
    await w.open();
    const c = w.client('1');
    await w.run(c);
    await c('POST', 'enter', person('tess@example.org', 'Tess'));
    const id = [...w.sheet.rows.keys()][0];
    w.later();
    await c('POST', 'organizer/disqualify', { id, reason: 'bot' });
    expect(w.sheet.off.has(id)).toBe(true);
    w.later();
    await c('POST', 'organizer/disqualify', { id, undo: true });
    expect(w.sheet.off.has(id)).toBe(false);
    w.later();
    await c('POST', 'organizer/purge', { confirm: 'DELETE' });
    expect(w.sheet.rows.get(id)).toMatchObject({ fullName: null, contact: null, nickname: 'Tess' });
  });

  it('marks team tests, and checks the sheet at most once a minute for visitors', async () => {
    const w = world();
    const c = w.client('1');
    await c('POST', 'admin', { code: 'test' });
    await w.run(c);
    await c('POST', 'enter', person('team@example.org', 'Tester'));
    expect([...w.sheet.rows.values()][0].test).toBe(true);
    w.later();
    const before = w.sheet.posts;
    for (let i = 0; i < 5; i++) await c('GET', 'status');
    expect(w.sheet.posts).toBe(before + 1);
  });

  it('sends two people who finish together, the second after a short wait', async () => {
    const w = world();
    await w.open();
    const c = w.client('1');
    await w.run(c);
    await c('POST', 'enter', person('a@example.org', 'Ann'));
    w.env.COMPETE_SHEET_URL = undefined;
    await w.client('2')('POST', 'enter', person('b@example.org', 'Bob'));
    w.env.COMPETE_SHEET_URL = SHEET;
    await syncSheet(w.db, w.env, () => w.clock.t, true, w.deps.fetcher, async (ms) => void w.later(ms));
    expect([...w.sheet.rows.values()].map((r) => r.nickname)).toEqual(['Ann', 'Bob']);
  });
});

describe('team code', () => {
  it('has a built-in hash, so a wrong code is refused with nothing set on Cloudflare', async () => {
    expect(await codeMatches({}, 'WRONG-CODE')).toBe(false);
    expect(await codeMatches({}, '')).toBe(false);
  });
});
