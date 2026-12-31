import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { handle, type Deps } from '../../functions/_lib/compete/server';
import { RUN_MS, STEP_MS, stepAt } from '../../functions/_lib/compete/market';
import type { CompeteEnv } from '../../functions/_lib/compete/security';
import { testRand } from '../../tools/compete/bots';
import { fakeD1 } from './fakeD1';

const ORIGIN = 'https://fincity.dev';
const CODE = 'TEST-CODE-1234';

function world(extra: Partial<CompeteEnv> = {}, turnstile = true) {
  const db = fakeD1();
  const clock = { t: 1_800_000_000_000 };
  let seed = 1;
  const env: CompeteEnv = { COMPETE_DB: db, COMPETE_ADMIN_CODE: CODE, TURNSTILE_SECRET: 'test-secret', ...extra };
  const deps: Deps = {
    now: () => clock.t,
    rand: () => testRand(seed++),
    fetcher: (async () => new Response(JSON.stringify({ success: turnstile }))) as unknown as typeof fetch,
    organizerEmail: async (req) => req.headers.get('x-test-organizer'),
  };
  const client = (ip = '10.0.0.1') => {
    const jar = new Map<string, string>();
    const call = async (method: string, route: string, body?: unknown, headers: Record<string, string> = {}) => {
      const h: Record<string, string> = { 'CF-Connecting-IP': ip, ...headers };
      if (method === 'POST' && !('Origin' in headers)) h.Origin = ORIGIN;
      if (jar.size) h.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
      const res = await handle(new Request(`${ORIGIN}/api/compete/${route}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), env, deps);
      for (const c of res.headers.getSetCookie()) {
        const [kv] = c.split(';');
        const [k, v] = kv.split('=');
        if (/Max-Age=0/.test(c)) jar.delete(k);
        else jar.set(k, v);
      }
      const text = await res.text();
      let data: Record<string, any> = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { text };
      }
      return { status: res.status, data, text };
    };
    return { call, jar };
  };
  const open = async (startOffset = -1000, length = 10 * 86_400_000) => {
    const org = client('10.9.9.9');
    await org.call('POST', 'organizer/settings', { start: clock.t + startOffset, end: clock.t + length }, { 'x-test-organizer': 'team@example.org' });
  };
  return { db, env, deps, clock, client, open };
}

const adult = (contact: string, nickname = 'TraderTess') => ({ age: 19, nickname, fullName: 'Tess Example', contact, agreeRules: true, turnstile: 'ok' });

/** Plays a whole run with five buys, then lets time run out. */
async function playRun(w: ReturnType<typeof world>, c: ReturnType<ReturnType<typeof world>['client']>, share = 0.5) {
  let cash = 10_000;
  const start = await c.call('POST', 'run', {});
  expect(start.status).toBe(200);
  const run = start.data.run as string;
  for (let d = 0; d < 5; d++) {
    w.clock.t = start.data.startedAt + stepAt(d * 20);
    const amount = Math.floor(cash * share);
    if (amount >= 1) cash = (await c.call('POST', 'order', { run, asset: 'NVDA', side: 'buy', amount })).data.book.cash;
  }
  w.clock.t = start.data.startedAt + RUN_MS + 10;
  const fin = await c.call('POST', 'finish', { run });
  return { run, fin };
}

describe('competition server: coming soon', () => {
  it('stays on Coming soon with no database, and refuses to play', async () => {
    const res = await handle(new Request(`${ORIGIN}/api/compete/status`), {}, world().deps);
    expect((await res.json()).state).toBe('soon');
    const run = await handle(new Request(`${ORIGIN}/api/compete/run`, { method: 'POST', headers: { Origin: ORIGIN } }), {}, world().deps);
    expect(run.status).toBe(403);
  });

  it('refuses runs and entries before launch without the code, even called directly', async () => {
    const w = world();
    const c = w.client();
    expect((await c.call('GET', 'status')).data.state).toBe('soon');
    expect((await c.call('POST', 'run', {})).status).toBe(403);
    expect((await c.call('POST', 'enter', adult('tess@example.org'))).status).toBe(403);
    // Dates set for later: still Coming soon, and the dates stay hidden
    await w.open(86_400_000, 10 * 86_400_000);
    const s = (await c.call('GET', 'status')).data;
    expect(s.state).toBe('soon');
    expect(s.start).toBeNull();
    expect((await c.call('POST', 'run', {})).status).toBe(403);
  });

  it('checks the admin code on the server and limits wrong guesses', async () => {
    const w = world();
    const c = w.client();
    expect((await c.call('POST', 'admin', { code: 'WRONG' })).status).toBe(401);
    for (let i = 0; i < 4; i++) await c.call('POST', 'admin', { code: `nope${i}` });
    // Five wrong: even the right code is refused for a while
    expect((await c.call('POST', 'admin', { code: CODE })).status).toBe(429);
    w.clock.t += 16 * 60_000;
    const ok = await c.call('POST', 'admin', { code: CODE.toLowerCase() });
    expect(ok.status).toBe(200);
    expect(c.jar.get('fc_ca')).toBeTruthy();
    expect((await c.call('GET', 'status')).data.me.admin).toBe(true);
    // A forged or expired cookie is no good
    c.jar.set('fc_ca', `${w.clock.t + 1e9}.deadbeef`);
    expect((await c.call('GET', 'status')).data.me.admin).toBe(false);
  });

  it('signs the team in for 7 days and marks everything they do as a test', async () => {
    const w = world();
    const c = w.client();
    await c.call('POST', 'admin', { code: CODE });
    const r = await c.call('POST', 'run', {});
    expect(r.status).toBe(200);
    expect(r.data.test).toBe(true);
    w.clock.t += 8 * 86_400_000;
    expect((await c.call('GET', 'status')).data.me.admin).toBe(false);
  });

  it('refuses posts from other sites', async () => {
    const w = world();
    const c = w.client();
    expect((await c.call('POST', 'admin', { code: CODE }, { Origin: 'https://evil.example' })).status).toBe(403);
  });
});

describe('competition server: no cheating', () => {
  it('never sends a future price or headline', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const { data } = await c.call('POST', 'run', {});
    w.clock.t = data.startedAt + stepAt(30, 2) + 100;
    const t = await c.call('GET', `tick?run=${data.run}&have=0`);
    expect(t.data).toMatchObject({ day: 30, step: 182, paused: false, phase: 'open' });
    for (const p of t.data.prices) expect(p).toHaveLength(183);
    expect(t.data.headlines.length).toBeGreaterThan(1);
    for (const h of t.data.headlines) expect(h.step).toBeLessThanOrEqual(182);
    expect(t.data.history[0]).toHaveLength(60);
    // No secret parts of the market: outcomes, reasons, what comes next
    expect(t.text).not.toMatch(/"events"|"moves"|"why"|"expected"|"template"/);
    // Later requests only bring what's new
    w.clock.t += 1000;
    const next = await c.call('GET', `tick?run=${data.run}&have=183`);
    expect(next.data.from).toBe(183);
    for (const p of next.data.prices) expect(p).toHaveLength(2);
    expect(next.data.history).toBeUndefined();
  });

  it("fills at the server's price, whatever price the browser sends", async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const { data } = await c.call('POST', 'run', {});
    const run = data.run;
    w.clock.t = data.startedAt + stepAt(5) + 200;
    const tick = await c.call('GET', `tick?run=${run}`);
    const order = (o: object) => c.call('POST', 'order', { run, asset: 'NVDA', side: 'buy', ...o });
    const o = await order({ amount: 2500, price: 0.01, cash: 1e9 });
    expect(o.status).toBe(200);
    expect(o.data.fill.price).toBe(tick.data.prices[0][30]);
    expect(o.data.book.cash).toBe(7500);
    expect((await order({ amount: 7500.01 })).data.error).toBe('not enough cash');
    for (const amount of [-100, 0, '500', 'all', null, undefined]) expect((await order({ amount })).status).toBe(400);
    expect((await order({ asset: 'MOON', amount: 5 })).status).toBe(400);
    expect((await order({ side: 'sell', amount: 1000 })).data.book.pos[0].paid).toBeCloseTo(1496, 0);
    expect((await order({ side: 'sell', amount: 'all' })).data.book.pos).toEqual([]);
  });

  it('rejects a made-up score and keeps the real one', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const { data } = await c.call('POST', 'run', {});
    expect((await c.call('POST', 'finish', { run: data.run, score: 9.99, ret: 9.99, cash: 1e9 })).status).toBe(409);
    w.clock.t = data.startedAt + RUN_MS + 1;
    const fin = await c.call('POST', 'finish', { run: data.run, ret: 9.99, cash: 1e9 });
    expect(fin.status).toBe(200);
    expect(fin.data.results.ret).toBe(0);
    expect(fin.data.results.final).toBe(10_000);
  });

  it('keeps holdings overnight and refuses orders after day 100', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const { data } = await c.call('POST', 'run', {});
    await c.call('POST', 'order', { run: data.run, asset: 'F', side: 'buy', amount: 4000 });
    w.clock.t = data.startedAt + stepAt(60);
    const t = await c.call('GET', `tick?run=${data.run}`);
    expect(t.data.book).toMatchObject({ cash: 6000, pos: [{ asset: 'F', paid: 4000 }] });
    w.clock.t = data.startedAt + RUN_MS + 5;
    expect((await c.call('POST', 'order', { run: data.run, asset: 'F', side: 'sell', amount: 'all' })).status).toBe(409);
  });

  it('pauses the whole market, for as long as the player likes', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const { data } = await c.call('POST', 'run', {});
    const run = data.run;
    w.clock.t = data.startedAt + stepAt(20, 3);
    expect((await w.client('10.0.0.2').call('POST', 'pause', { run, on: true })).status).toBe(404);
    expect((await c.call('POST', 'pause', { run, on: 'yes' })).status).toBe(400);
    expect((await c.call('POST', 'pause', { run, on: true })).data.paused).toBe(true);
    w.clock.t += 3 * 3_600_000; // three hours away from the desk, with others keeping the site busy
    await w.client('10.0.0.8').call('GET', 'status');
    expect((await c.call('GET', 'status')).data.me.activeRun).toBe(run);
    const t = await c.call('GET', `tick?run=${run}`);
    expect(t.data).toMatchObject({ day: 20, step: 123, paused: true, phase: 'open' });
    expect(t.data.prices[0]).toHaveLength(124); // nothing extra to see while paused
    expect((await c.call('POST', 'order', { run, asset: 'F', side: 'buy', amount: 100 })).data.error).toBe('Trading is paused.');
    expect((await c.call('POST', 'pause', { run, on: true })).status).toBe(200); // twice does no harm
    expect((await c.call('POST', 'pause', { run, on: false })).data.paused).toBe(false);
    w.clock.t += stepAt(1);
    expect((await c.call('GET', `tick?run=${run}`)).data).toMatchObject({ day: 21, step: 129, paused: false });
    // The remaining days still take as long as they should
    w.clock.t += RUN_MS - stepAt(21, 3) - 1;
    expect((await c.call('POST', 'finish', { run })).status).toBe(409);
    w.clock.t += 1;
    expect((await c.call('POST', 'finish', { run })).data.status).toBe('finished');
  });

  it("doesn't count a run paused past the close of the contest", async () => {
    const w = world();
    await w.open(-1000, 400_000);
    const c = w.client();
    await c.call('POST', 'enter', adult('late@example.org'));
    const { data } = await c.call('POST', 'run', {});
    await c.call('POST', 'pause', { run: data.run, on: true });
    w.clock.t += 200_000;
    await c.call('POST', 'pause', { run: data.run, on: false });
    w.clock.t += RUN_MS;
    expect((await c.call('POST', 'finish', { run: data.run })).data.counts).toBe(false);
  });

  it('allows one run at a time: starting again rejoins it', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const a = await c.call('POST', 'run', {});
    w.clock.t += 20_000;
    const b = await c.call('POST', 'run', {});
    expect(b.data.run).toBe(a.data.run);
    expect(b.data.rejoined).toBe(true);
    // Quitting ends it with no score, then a new run can start
    expect((await c.call('POST', 'finish', { run: a.data.run, quit: true })).data.status).toBe('quit');
    const n = await c.call('POST', 'run', {});
    expect(n.data.run).not.toBe(a.data.run);
  });

  it("won't let anyone see or trade on someone else's run", async () => {
    const w = world();
    await w.open();
    const me = w.client();
    const them = w.client('10.0.0.2');
    const { data } = await me.call('POST', 'run', {});
    w.clock.t = data.startedAt + stepAt(2);
    expect((await them.call('GET', `tick?run=${data.run}`)).status).toBe(404);
    expect((await them.call('POST', 'order', { run: data.run, asset: 'AAPL', side: 'buy', amount: 100 })).status).toBe(404);
    expect((await them.call('POST', 'finish', { run: data.run, quit: true })).status).toBe(404);
  });

  it('gives every run a different market', async () => {
    const w = world();
    w.deps.rand = () => (globalThis.crypto ? (() => {
      const b = new Uint32Array(1);
      return () => (crypto.getRandomValues(b), b[0] / 4294967296);
    })() : Math.random);
    await w.open();
    const a = w.client();
    const b = w.client('10.0.0.3');
    const ra = await a.call('POST', 'run', {});
    const rb = await b.call('POST', 'run', {});
    w.clock.t = ra.data.startedAt + stepAt(1);
    const ta = await a.call('GET', `tick?run=${ra.data.run}`);
    const tb = await b.call('GET', `tick?run=${rb.data.run}`);
    expect(ta.data.prices[0][0]).not.toBe(tb.data.prices[0][0]);
  });

  it('closes runs by itself when time is up, even if the browser never calls finish', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    await c.call('POST', 'enter', adult('tess@example.org'));
    const { data } = await c.call('POST', 'run', {});
    w.clock.t = data.startedAt + stepAt(2);
    await c.call('POST', 'order', { run: data.run, asset: 'BTC', side: 'buy', amount: 10_000 });
    w.clock.t = data.startedAt + RUN_MS + 60_000;
    await w.client('10.0.0.8').call('GET', 'status');
    const row = w.db.raw.prepare('SELECT status, final_return, counted FROM runs WHERE id = ?').get(data.run) as { status: string; final_return: number; counted: number };
    expect(row.status).toBe('finished');
    expect(row.counted).toBe(1);
    const auto = w.db.raw.prepare('SELECT COUNT(*) AS n FROM orders WHERE run_id = ? AND auto = 1').get(data.run) as { n: number };
    expect(auto.n).toBe(1); // what was still held, counted on day 100
    const best = w.db.raw.prepare('SELECT best_return FROM entrants').get() as { best_return: number };
    expect(best.best_return).toBe(row.final_return);
  });
});

describe('competition server: entering and the leaderboard', () => {
  it('lets under 13s play for fun and saves nothing about them', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    await playRun(w, c);
    const r = await c.call('POST', 'enter', { age: 11, nickname: 'Kid', fullName: 'Real Name', contact: 'kid@example.org', agreeRules: true });
    expect(r.data.under13).toBe(true);
    expect(w.db.raw.prepare('SELECT COUNT(*) AS n FROM entrants').get()).toEqual({ n: 0 });
    expect(JSON.stringify(w.db.raw.prepare('SELECT * FROM players').all())).not.toMatch(/kid@example|Real Name/);
    // And they can keep playing
    expect((await c.call('POST', 'run', {})).status).toBe(200);
  });

  it('needs a phone number or email, and only a tick about a parent for under 18s', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    expect((await c.call('POST', 'enter', { ...adult(''), contact: '' })).data.field).toBe('contact');
    expect((await c.call('POST', 'enter', adult('not a contact'))).data.field).toBe('contact');
    expect((await c.call('POST', 'enter', adult('12345'))).data.field).toBe('contact');
    expect((await c.call('POST', 'enter', { ...adult('a@b.co'), nickname: 'b4dsh1t' })).data.field).toBe('nickname');
    expect((await c.call('POST', 'enter', { ...adult('a@b.co'), agreeRules: false })).data.field).toBe('agreeRules');
    const teen = { ...adult('+1 (415) 555-0134'), age: 15 };
    expect((await c.call('POST', 'enter', teen)).data.field).toBe('parentOk');
    // Anything about the parent that's sent anyway is not kept
    const ok = await c.call('POST', 'enter', { ...teen, parentOk: true, parentName: 'Pat', parentContact: 'pat@example.org' });
    expect(ok.data.ok).toBe(true);
    const row = w.db.raw.prepare('SELECT age_group, parent_ok, contact, parent_name, parent_contact FROM entrants').get() as Record<string, unknown>;
    expect(row).toEqual({ age_group: '13-17', parent_ok: 1, contact: '+1 (415) 555-0134', parent_name: null, parent_contact: null });
  });

  it('requires the "I am human" check for real entries', async () => {
    const w = world({ TURNSTILE_SECRET: 'x' }, false);
    await w.open();
    const c = w.client();
    expect((await c.call('POST', 'enter', adult('t@example.org'))).data.field).toBe('turnstile');
  });

  it('keeps one row per player with their best score, whatever they play', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const first = await playRun(w, c);
    const e = await c.call('POST', 'enter', adult('tess@example.org'));
    expect(e.data.me.rank).toBe(1);
    expect(e.data.me.best).toBe(first.fin.data.results.ret);
    const returns = [first.fin.data.results.ret];
    for (let i = 0; i < 4; i++) {
      w.clock.t += 1000;
      const r = await playRun(w, c, [0.25, 1, 0.5, 1][i]);
      returns.push(r.fin.data.results.ret);
      expect(r.fin.data.entered).toBe(true);
    }
    const rows = w.db.raw.prepare('SELECT best_return FROM entrants').all() as { best_return: number }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].best_return).toBe(Math.max(...returns));
    const board = (await w.client('10.0.0.4').call('GET', 'status')).data.board;
    expect(board).toHaveLength(1);
    expect(board[0].ret).toBe(Math.max(...returns));
  });

  it('joins the same entry from another device without showing or changing it', async () => {
    const w = world();
    await w.open();
    const phone = w.client();
    await phone.call('POST', 'enter', adult('Tess@Example.org', 'Tess'));
    const laptop = w.client('10.0.0.5');
    const r = await laptop.call('POST', 'enter', { ...adult('tess@example.org', 'Someone'), fullName: 'Other Name' });
    expect(r.data.ok).toBe(true);
    expect(r.text).not.toMatch(/Tess Example|example\.org/);
    const rows = w.db.raw.prepare('SELECT nickname, full_name FROM entrants').all();
    expect(rows).toEqual([{ nickname: 'Tess', full_name: 'Tess Example' }]);
  });

  it('keeps test entries off the real leaderboard, even after launch', async () => {
    const w = world();
    const team = w.client();
    await team.call('POST', 'admin', { code: CODE });
    await playRun(w, team);
    await team.call('POST', 'enter', adult('team@example.org', 'TeamTester'));
    expect((await team.call('GET', 'status')).data.board.map((r: { nickname: string }) => r.nickname)).toEqual(['TeamTester']);
    await w.open();
    const player = w.client('10.0.0.6');
    await playRun(w, player);
    await player.call('POST', 'enter', adult('real@example.org', 'RealOne'));
    const pub = (await w.client('10.0.0.7').call('GET', 'status')).data;
    expect(pub.board.map((r: { nickname: string }) => r.nickname)).toEqual(['RealOne']);
  });

  it('never shows a name, phone number or email in a public response', async () => {
    const w = world();
    await w.open();
    const c = w.client();
    await playRun(w, c);
    await c.call('POST', 'enter', { ...adult('secret@example.org'), fullName: 'Secret Person' });
    const s = await c.call('GET', 'status');
    expect(s.text).not.toMatch(/secret@example|Secret Person/);
    const r = await playRun(w, c);
    expect(JSON.stringify(r.fin.data)).not.toMatch(/secret@example|Secret Person/);
  });

  it("doesn't count a run that ends after the contest closes", async () => {
    const w = world();
    await w.open(-1000, 100_000); // closes 100 s from now, before a 300 s run ends
    const c = w.client();
    await c.call('POST', 'enter', adult('late@example.org'));
    const { fin } = await playRun(w, c);
    expect(fin.data.counts).toBe(false);
    expect((w.db.raw.prepare('SELECT best_return FROM entrants').get() as { best_return: null }).best_return).toBeNull();
    expect((await c.call('POST', 'run', {})).status).toBe(403);
  });
});

describe('competition server: organizers', () => {
  it('turns away anyone not signed in through Cloudflare Access', async () => {
    const w = world();
    const c = w.client();
    expect((await c.call('GET', 'organizer/entrants')).status).toBe(403);
    expect((await c.call('POST', 'organizer/settings', { start: 1, end: 2 })).status).toBe(403);
  });

  it('lists entries with contact details, flags fast trading, disqualifies and exports', async () => {
    const w = world();
    await w.open();
    const org = { 'x-test-organizer': 'team@example.org' };
    const c = w.client();
    await playRun(w, c);
    await c.call('POST', 'enter', adult('tess@example.org'));
    const b = w.client('10.0.0.2');
    const { data } = await b.call('POST', 'run', {});
    await b.call('POST', 'enter', adult('bot@example.org', 'Speedy'));
    // A bot trading 100 ms after each headline
    const market = JSON.parse((w.db.raw.prepare('SELECT data FROM markets WHERE run_id = ?').get(data.run) as { data: string }).data);
    for (const h of market.headlines.slice(0, 8)) {
      w.clock.t = data.startedAt + stepAt(0, h.step) + 100;
      await b.call('POST', 'order', { run: data.run, asset: 'NVDA', side: 'buy', amount: 100 });
    }
    w.clock.t = data.startedAt + RUN_MS + 1;
    await b.call('POST', 'finish', { run: data.run });

    const list = (await c.call('GET', 'organizer/entrants', undefined, org)).data.entrants;
    expect(list).toHaveLength(2);
    expect(list.map((e: { contact: string }) => e.contact).sort()).toEqual(['bot@example.org', 'tess@example.org']);
    const flags = (await c.call('GET', 'organizer/flags', undefined, org)).data.flags;
    expect(flags.some((f: { kind: string }) => f.kind === 'too fast')).toBe(true);

    const speedy = list.find((e: { nickname: string }) => e.nickname === 'Speedy');
    const hist = (await c.call('GET', `organizer/entrant?id=${speedy.id}`, undefined, org)).data;
    expect(hist.runs.length).toBeGreaterThan(0);
    const run = (await c.call('GET', `organizer/run?id=${hist.runs[0].id}`, undefined, org)).data.run;
    expect(run.orders.length).toBeGreaterThan(5);
    expect(run.headlines.length).toBeGreaterThan(10);

    await c.call('POST', 'organizer/disqualify', { id: speedy.id, reason: 'bot' }, org);
    const pub = (await w.client('10.0.0.9').call('GET', 'status')).data.board;
    expect(pub.map((r: { nickname: string }) => r.nickname)).not.toContain('Speedy');

    expect((await c.call('POST', 'organizer/prize', { id: speedy.id, status: 'paid' }, org)).status).toBe(200);
    expect((await c.call('POST', 'organizer/prize', { id: speedy.id, status: 'lost' }, org)).status).toBe(400);

    const csv = (await c.call('GET', 'organizer/export', undefined, org)).text;
    expect(csv.split('\r\n')[0]).toContain('Phone or email');
    expect(csv).toContain('tess@example.org');

    const ov = (await c.call('GET', 'organizer/overview', undefined, org)).data;
    expect(ov.signups).toBe(2);
    expect(ov.runs).toBe(2);
  });

  it("doesn't call a player too fast for pausing to read the news", async () => {
    const w = world();
    await w.open();
    const c = w.client();
    const { data } = await c.call('POST', 'run', {});
    await c.call('POST', 'enter', adult('calm@example.org', 'Calm'));
    const market = JSON.parse((w.db.raw.prepare('SELECT data FROM markets WHERE run_id = ?').get(data.run) as { data: string }).data);
    let away = 0;
    for (const h of market.headlines.slice(0, 4)) {
      w.clock.t = data.startedAt + away + stepAt(0, h.step) + 200;
      await c.call('POST', 'pause', { run: data.run, on: true });
      w.clock.t += 8000;
      away += 8000;
      await c.call('POST', 'pause', { run: data.run, on: false });
      w.clock.t += 300;
      await c.call('POST', 'order', { run: data.run, asset: 'NVDA', side: 'buy', amount: 100 });
    }
    w.clock.t = data.startedAt + away + RUN_MS + 1;
    await c.call('POST', 'finish', { run: data.run });
    const flags = (await c.call('GET', 'organizer/flags', undefined, { 'x-test-organizer': 'team@example.org' })).data.flags;
    expect(flags.filter((f: { kind: string }) => f.kind === 'too fast')).toEqual([]);
  });

  it('sets the contest dates, which open and close it by themselves', async () => {
    const w = world();
    const org = { 'x-test-organizer': 'team@example.org' };
    const c = w.client();
    expect((await c.call('POST', 'organizer/settings', { start: w.clock.t + 10, end: w.clock.t }, org)).status).toBe(400);
    await c.call('POST', 'organizer/settings', { start: w.clock.t + 60_000, end: w.clock.t + 120_000 }, org);
    expect((await c.call('GET', 'status')).data.state).toBe('soon');
    w.clock.t += 61_000;
    expect((await c.call('GET', 'status')).data.state).toBe('open');
    w.clock.t += 60_000;
    expect((await c.call('GET', 'status')).data.state).toBe('closed');
    await c.call('POST', 'organizer/settings', { start: null, end: null }, org);
    expect((await c.call('GET', 'status')).data.state).toBe('soon');
  });

  it('deletes contact details when asked, keeping the scores', async () => {
    const w = world();
    await w.open();
    const org = { 'x-test-organizer': 'team@example.org' };
    const c = w.client();
    await c.call('POST', 'enter', adult('tess@example.org'));
    expect((await c.call('POST', 'organizer/purge', {}, org)).status).toBe(400);
    expect((await c.call('POST', 'organizer/purge', { confirm: 'DELETE' }, org)).data.cleared).toBe(1);
    expect(w.db.raw.prepare('SELECT full_name, contact FROM entrants').get()).toEqual({ full_name: null, contact: null });
  });
});

describe('the live database from the first version', () => {
  it('gets the new columns and keeps its players, and ends a run left over from then', async () => {
    const w = world();
    w.db.raw.exec(`CREATE TABLE runs (
      id TEXT PRIMARY KEY, player_id TEXT NOT NULL, entrant_id TEXT, started_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
      status TEXT NOT NULL, test INTEGER NOT NULL, book TEXT NOT NULL, closed_days INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 0, final_cash REAL, final_return REAL, results TEXT, counted INTEGER NOT NULL DEFAULT 0, finished_at INTEGER);
      CREATE TABLE days (run_id TEXT NOT NULL, day INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (run_id, day));
      INSERT INTO runs (id, player_id, started_at, ends_at, status, test, book, final_return) VALUES
        ('old-done', 'p', 1, 2, 'finished', 1, '{"cash":10009,"pos":{},"fees":0,"trades":[],"orders":0}', 0.0009),
        ('old-open', 'p', 1, 2, 'active', 1, '{"cash":10000,"pos":{},"fees":0,"trades":[],"orders":0}', NULL)`);
    await w.open();
    expect((await w.client().call('GET', 'status')).status).toBe(200);
    expect(w.db.raw.prepare('SELECT id, status, paused_ms, pauses FROM runs ORDER BY id').all()).toEqual([
      { id: 'old-done', status: 'finished', paused_ms: 0, pauses: '[]' },
      { id: 'old-open', status: 'quit', paused_ms: 0, pauses: '[]' },
    ]);
    const old = await w.client().call('GET', 'organizer/run?id=old-done', undefined, { 'x-test-organizer': 'team@example.org' });
    expect(old.data.run).toMatchObject({ headlines: null, orders: [] });
    expect((await playRun(w, w.client('10.0.0.2'))).fin.status).toBe(200);
  });
});

describe('competition admin code stays secret', () => {
  it('is only ever read on the server', () => {
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = path.join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|json|html)$/.test(f) && readFileSync(p, 'utf8').includes('COMPETE_ADMIN_CODE')) hits.push(p);
      }
    };
    walk('src');
    walk('app');
    walk('public');
    expect(hits).toEqual([]);
  });

  it('uses half-second steps', () => {
    expect(STEP_MS).toBe(500);
  });
});
