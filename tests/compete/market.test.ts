import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ASSETS, ASSET_INDEX, START_SPREAD } from '../../functions/_lib/compete/assets';
import { ASSET_TEMPLATES, WORLD_TEMPLATES, fill } from '../../functions/_lib/compete/headlines';
import { DAYS, DAY_STEPS, HISTORY, RUN_MS, STEPS, clock, dayOf, makeRun, secureRand, startPrices, stepAt } from '../../functions/_lib/compete/market';
import { FEE, START_CASH, buy, closeOut, newBook, results, sell, totalReturn } from '../../functions/_lib/compete/trade';
import { testRand } from '../../tools/compete/bots';
import news from '@/data/news.json';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('competition headlines', () => {
  const all = [...ASSET_TEMPLATES, ...WORLD_TEMPLATES];

  it('has far more templates than a run uses: six per asset and 40 world news', () => {
    expect(ASSET_TEMPLATES.length).toBeGreaterThanOrEqual(78);
    expect(WORLD_TEMPLATES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  });

  it('splits good and bad news evenly, and every asset gets both', () => {
    for (const set of [ASSET_TEMPLATES, WORLD_TEMPLATES]) {
      const good = set.filter((t) => t.good).length;
      expect(Math.abs(good - (set.length - good))).toBeLessThanOrEqual(2);
    }
    for (const a of ASSETS) {
      const mine = ASSET_TEMPLATES.filter((t) => t.asset === a.id);
      expect(mine.filter((t) => t.good).length, a.id).toBeGreaterThanOrEqual(3);
      expect(mine.filter((t) => !t.good).length, a.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps every headline to ten words, with no em dashes', () => {
    for (const t of all) {
      const asset = 'asset' in t ? ASSETS[ASSET_INDEX[t.asset]] : undefined;
      const text = fill(t.text, { n: 40 });
      expect(words(text), text).toBeLessThanOrEqual(10);
      expect(t.text).not.toMatch(/[\u2014\u2013]/);
      if (asset) expect(t.text.includes(asset.name) || (asset.id === 'META' && /Instagram/.test(t.text)), t.text).toBe(true);
    }
  });

  it('lists more possible links than any run uses, each with a reason', () => {
    for (const t of ASSET_TEMPLATES) {
      expect(t.links.length, t.id).toBeGreaterThanOrEqual(3);
      for (const [a, , why] of t.links) {
        expect(ASSET_INDEX[a], `${t.id} ${a}`).toBeDefined();
        expect(a).not.toBe(t.asset);
        expect(why.length).toBeGreaterThan(10);
        expect(why).not.toMatch(/[\u2014\u2013]/);
      }
    }
    for (const t of WORLD_TEMPLATES) {
      expect(t.effects.length, t.id).toBeGreaterThanOrEqual(3);
      for (const [a, , why] of t.effects) {
        expect(ASSET_INDEX[a], `${t.id} ${a}`).toBeDefined();
        expect(why).not.toMatch(/[\u2014\u2013]/);
      }
    }
  });

  it('keeps made-up news about real companies to everyday business', () => {
    for (const t of all) expect(t.text).not.toMatch(/fraud|crime|criminal|lawsuit|sued|arrest|illegal|scandal|hack|breach|death|dead|kill|injur|crash|explo|bankrupt|cheat|lied|CEO|Musk/i);
  });

  it("doesn't reuse the game's own news headlines", () => {
    const theirs = new Set((news as { headlines: { text?: string; headline?: string }[] }).headlines.map((h) => (h.text ?? h.headline ?? '').toLowerCase()));
    for (const t of all) expect(theirs.has(t.text.toLowerCase())).toBe(false);
  });
});

describe('competition market', () => {
  it('has ten stocks and three coins, each starting within 10% of its real price', () => {
    expect(ASSETS.filter((a) => a.kind === 'stock')).toHaveLength(10);
    expect(ASSETS.filter((a) => a.kind === 'coin')).toHaveLength(3);
    const rand = testRand(2);
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++)
      startPrices(rand).forEach((p, a) => {
        expect(Math.abs(p / ASSETS[a].base - 1)).toBeLessThanOrEqual(START_SPREAD);
        if (a === 0) seen.add(Math.round((p / ASSETS[a].base) * 50));
      });
    expect(seen.size).toBeGreaterThan(8);
  });

  it('makes 100 days of prices, after 60 days of history that lead up to them', () => {
    const run = makeRun(testRand(7));
    expect(DAYS).toBe(100);
    expect(run.prices).toHaveLength(ASSETS.length);
    run.prices.forEach((p, a) => {
      expect(p).toHaveLength(STEPS);
      for (const x of p) expect(x).toBeGreaterThan(0);
      expect(run.history[a]).toHaveLength(HISTORY);
      for (const [o, h, l, c] of run.history[a]) {
        expect(h).toBeGreaterThanOrEqual(Math.max(o, c));
        expect(l).toBeLessThanOrEqual(Math.min(o, c));
      }
      // Prices move on smoothly from the last day of history
      expect(run.history[a][HISTORY - 1][3] / p[0]).toBeCloseTo(1, 2);
    });
  });

  it('puts a headline out every 5 to 10 days', () => {
    for (let seed = 1; seed < 60; seed++) {
      const days = makeRun(testRand(seed)).headlines.map((h) => dayOf(h.step));
      expect(days[0]).toBeLessThanOrEqual(5);
      expect(days[days.length - 1]).toBeGreaterThanOrEqual(86);
      for (let i = 1; i < days.length; i++) {
        expect(days[i] - days[i - 1]).toBeGreaterThanOrEqual(5);
        expect(days[i] - days[i - 1]).toBeLessThanOrEqual(10);
      }
    }
  });

  it('never repeats a template within a run', () => {
    for (let seed = 1; seed < 60; seed++) {
      const used = makeRun(testRand(seed)).events.map((e) => e.template).filter(Boolean);
      expect(new Set(used).size).toBe(used.length);
    }
  });

  it('mixes company news, world news, rumors, moves with no news, jumps and crashes', () => {
    const c: Record<string, number> = { asset: 0, world: 0, silent: 0, confirmed: 0, rumor: 0, cYes: 0, cNone: 0, cNo: 0, rYes: 0, rNone: 0, rNo: 0, big: 0, moved: 0, headlines: 0, quiet: 0, links: 0, lYes: 0, lNo: 0 };
    const runs = 1000;
    const rand = testRand(11);
    for (let r = 0; r < runs; r++) {
        const d = makeRun(rand);
        c.headlines += d.headlines.length;
        for (const e of d.events) {
          c[e.kind]++;
          if (e.kind === 'silent' && e.moves[0].big) c.quiet++;
          if (e.kind !== 'asset') continue;
          const h = d.headlines[e.headline!];
          const direct = e.moves.find((m) => m.kind === 'direct');
          const key = h.tag === 'confirmed' ? 'c' : 'r';
          c[h.tag as 'confirmed' | 'rumor']++;
          if (!direct) c[`${key}None`]++;
          else {
            c.moved++;
            if (direct.big) c.big++;
            c[direct.expected ? `${key}Yes` : `${key}No`]++;
          }
          for (const m of e.moves.filter((x) => x.kind === 'link')) {
            c.links++;
            if (m.expected) c.lYes++;
            else c.lNo++;
          }
        }
      }
    expect(c.asset / (c.asset + c.world)).toBeCloseTo(0.6, 1);
    // Not every move is explained by news
    expect(c.silent / runs).toBeCloseTo(6, 0);
    expect(c.confirmed / c.asset).toBeCloseTo(0.6, 1);
    const cAll = c.cYes + c.cNone + c.cNo;
    expect(c.cYes / cAll).toBeCloseTo(0.85, 1);
    expect(c.cNo / cAll).toBeCloseTo(0.05, 1);
    const rAll = c.rYes + c.rNone + c.rNo;
    expect(c.rYes / rAll).toBeCloseTo(0.4, 1);
    expect(c.rNo / rAll).toBeCloseTo(0.27, 1);
    // About one big jump or crash per run, half of them out of nowhere
    expect((c.big + c.quiet) / runs).toBeGreaterThan(0.7);
    expect((c.big + c.quiet) / runs).toBeLessThan(1.3);
    expect(c.headlines / runs).toBeGreaterThan(11);
    expect(c.headlines / runs).toBeLessThan(15);
    // Linked moves that happen: 80% expected, 8% the other way (12% do nothing and leave no move)
    expect(c.lYes / c.links).toBeCloseTo(0.8 / 0.88, 1);
  });

  it('gives two runs in a row different markets with secure randomness', () => {
    const a = makeRun(secureRand());
    const b = makeRun(secureRand());
    expect(a.prices[0][0]).not.toBe(b.prices[0][0]);
    expect(a.headlines.map((h) => h.text)).not.toEqual(b.headlines.map((h) => h.text));
  });

  it('plays 100 days in five minutes', () => {
    expect(RUN_MS).toBe(300_000);
    expect(clock(0)).toEqual({ day: 0, step: 0, done: false });
    expect(clock(stepAt(36, 2) + 10)).toEqual({ day: 36, step: 36 * DAY_STEPS + 2, done: false });
    expect(clock(RUN_MS)).toEqual({ day: 99, step: STEPS - 1, done: true });
  });
});

describe('competition trading', () => {
  it('buys by the dollar and charges 0.4% on every buy and sell', () => {
    const b = newBook();
    buy(b, 'AAPL', 5000, 40, 10);
    expect(b.cash).toBe(5000);
    expect(b.fees).toBe(20);
    expect(b.pos.AAPL.qty).toBeCloseTo(4980 / 40);
    sell(b, 'AAPL', 'all', 40, 20);
    expect(b.cash).toBeCloseTo(5000 + 4980 * (1 - FEE), 1);
    expect(b.trades[0].pnl).toBeCloseTo(4980 * (1 - FEE) - 5000, 1);
  });

  it('sells part of a holding, and sweeps up a few cents left over', () => {
    const b = newBook();
    buy(b, 'TSLA', 4000, 100, 0);
    const f = sell(b, 'TSLA', 1000, 100, 5);
    expect(f).toMatchObject({ side: 'sell', fee: 4, total: 996 });
    expect(b.pos.TSLA.qty).toBeCloseTo(39.84 - 10);
    expect(b.pos.TSLA.paid + b.trades[0].paid).toBeCloseTo(4000, 2);
    // Worth $2,984: asking for $2,983.50 sells it all
    sell(b, 'TSLA', 2983.5, 100, 6);
    expect(b.pos.TSLA).toBeUndefined();
    expect(b.trades.reduce((s, t) => s + t.pnl, 0)).toBeCloseTo(b.cash - START_CASH, 1);
  });

  it('refuses unknown assets, bad amounts, too much money and empty sells', () => {
    const b = newBook();
    expect(buy(b, 'NOPE', 100, 10, 0)).toBe('unknown asset');
    for (const x of [0, -50, 0.5, NaN, Infinity]) expect(buy(b, 'AAPL', x, 10, 0)).toBe('bad amount');
    expect(buy(b, 'AAPL', 10_000.01, 10, 0)).toBe('not enough cash');
    expect(sell(b, 'AAPL', 'all', 10, 0)).toBe('nothing to sell');
    buy(b, 'AAPL', 10_000, 10, 0);
    expect(b.cash).toBe(0);
    for (const x of [0, -50, NaN]) expect(sell(b, 'AAPL', x, 10, 0)).toBe('bad amount');
    expect(buy(b, 'F', 1, 10, 1)).toBe('not enough cash');
  });

  it('carries holdings to day 100 and counts them at the last price with no fee', () => {
    const run = makeRun(testRand(3));
    const b = newBook();
    const i = ASSET_INDEX.NVDA;
    buy(b, 'NVDA', 10_000, run.prices[i][5], 5);
    const worth = b.pos.NVDA.qty * run.prices[i][STEPS - 1];
    expect(closeOut(b, run)).toHaveLength(1);
    expect(b.pos).toEqual({});
    expect(b.cash).toBeCloseTo(worth, 1);
    expect(totalReturn(11_500)).toBe(0.15);
    expect(totalReturn(START_CASH)).toBe(0);
    const r = results(b, run);
    expect(r).toMatchObject({ trades: 1, ret: totalReturn(b.cash) });
  });

  it('explains one knock-on effect the player missed', () => {
    const run = makeRun(testRand(5));
    expect(results(newBook(), run).missed).toMatch(/^".+" (also )?(lifted|pulled) .+\d+%. .+/);
  });
});

describe('competition code stays on the server', () => {
  it('is never imported by the game or the site', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = path.join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|mjs)$/.test(f)) files.push(p);
      }
    };
    walk('src');
    walk('app');
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/(from|import\()\s*['"][^'"]*_lib\/compete/);
  });
});
