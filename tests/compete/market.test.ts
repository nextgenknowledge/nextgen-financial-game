import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { ASSETS, ASSET_INDEX, CITIES } from '../../functions/_lib/compete/assets';
import { ASSET_TEMPLATES, WORLD_TEMPLATES, fill } from '../../functions/_lib/compete/headlines';
import { CARD_MS, DAYS, DAY_MS, RUN_MS, STEPS, clock, makeRun, secureRand, stepAt } from '../../functions/_lib/compete/market';
import { FEE, START_CASH, buy, closeDay, newBook, results, sell, totalReturn } from '../../functions/_lib/compete/trade';
import { testRand } from '../../tools/compete/bots';
import news from '@/data/news.json';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const longest = (xs: string[]) => xs.reduce((a, b) => (words(b) > words(a) ? b : a));

describe('competition headlines', () => {
  const all = [...ASSET_TEMPLATES, ...WORLD_TEMPLATES];

  it('has at least 150 templates, about 90 on one asset and 60 world news', () => {
    expect(all.length).toBeGreaterThanOrEqual(150);
    expect(ASSET_TEMPLATES.length).toBeGreaterThanOrEqual(90);
    expect(WORLD_TEMPLATES.length).toBeGreaterThanOrEqual(60);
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
      const text = fill(t.text, { product: longest(asset?.products ?? ['Fin City']), city: longest(CITIES), n: 40 });
      expect(words(text), text).toBeLessThanOrEqual(10);
      expect(t.text).not.toMatch(/[\u2014\u2013]/);
      if (asset) expect(t.text.includes(asset.name) || t.text.includes(asset.name.split(' ')[0]) || t.text.includes('{product}'), t.text).toBe(true);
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

  it("doesn't reuse the game's own news headlines", () => {
    const theirs = new Set((news as { headlines: { text?: string; headline?: string }[] }).headlines.map((h) => (h.text ?? h.headline ?? '').toLowerCase()));
    for (const t of all) expect(theirs.has(t.text.toLowerCase())).toBe(false);
  });
});

describe('competition market', () => {
  it('makes five days of 15 assets and 120 steps', () => {
    const run = makeRun(testRand(7));
    expect(run.days).toHaveLength(DAYS);
    for (const d of run.days) {
      expect(d.prices).toHaveLength(ASSETS.length);
      for (const p of d.prices) {
        expect(p).toHaveLength(STEPS);
        for (const x of p) expect(x).toBeGreaterThan(0);
      }
    }
    // Money carries over: each day opens near the last close
    for (let i = 1; i < DAYS; i++)
      for (let a = 0; a < ASSETS.length; a++) {
        const r = run.days[i].prices[a][0] / run.days[i - 1].prices[a][STEPS - 1];
        expect(r).toBeGreaterThan(0.9);
        expect(r).toBeLessThan(1.1);
      }
  });

  it('times events 6 to 8 seconds apart, the first at 4 to 7 seconds and none in the last 8', () => {
    for (let seed = 1; seed < 40; seed++)
      for (const d of makeRun(testRand(seed)).days) {
        const steps = d.events.map((e) => e.step);
        expect(steps[0]).toBeGreaterThanOrEqual(8);
        expect(steps[0]).toBeLessThanOrEqual(14);
        expect(steps[steps.length - 1]).toBeLessThanOrEqual(STEPS - 16);
        for (let i = 1; i < steps.length; i++) {
          expect(steps[i] - steps[i - 1]).toBeGreaterThanOrEqual(12);
          expect(steps[i] - steps[i - 1]).toBeLessThanOrEqual(16);
        }
      }
  });

  it('never repeats a template within a run', () => {
    for (let seed = 1; seed < 60; seed++) {
      const used = makeRun(testRand(seed)).days.flatMap((d) => d.events.map((e) => e.template).filter(Boolean));
      expect(new Set(used).size).toBe(used.length);
    }
  });

  it('follows the brief: mix of events, tags, outcomes and big moves', () => {
    const c: Record<string, number> = { asset: 0, world: 0, silent: 0, confirmed: 0, rumor: 0, cYes: 0, cNone: 0, cNo: 0, rYes: 0, rNone: 0, rNo: 0, big: 0, moved: 0, headlines: 0, days: 0, links: 0, lYes: 0, lNo: 0 };
    const runs = 400;
    const rand = testRand(11);
    for (let r = 0; r < runs; r++)
      for (const d of makeRun(rand).days) {
        c.days++;
        c.headlines += d.headlines.length;
        for (const e of d.events) {
          c[e.kind]++;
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
    const ev = c.asset + c.world + c.silent;
    expect(c.asset / ev).toBeCloseTo(0.5, 1);
    expect(c.world / ev).toBeCloseTo(0.35, 1);
    expect(c.silent / ev).toBeCloseTo(0.15, 1);
    expect(c.confirmed / c.asset).toBeCloseTo(0.6, 1);
    const cAll = c.cYes + c.cNone + c.cNo;
    expect(c.cYes / cAll).toBeCloseTo(0.85, 1);
    expect(c.cNo / cAll).toBeCloseTo(0.05, 1);
    const rAll = c.rYes + c.rNone + c.rNo;
    expect(c.rYes / rAll).toBeCloseTo(0.4, 1);
    expect(c.rNo / rAll).toBeCloseTo(0.27, 1);
    expect(c.big / c.moved).toBeCloseTo(0.07, 1);
    // About one big jump or crash per run, about 6 headlines a day
    expect(c.big / runs).toBeGreaterThan(0.7);
    expect(c.big / runs).toBeLessThan(1.3);
    expect(c.headlines / c.days).toBeGreaterThan(5.5);
    expect(c.headlines / c.days).toBeLessThan(7.5);
    // Linked moves that happen: 80% expected, 8% the other way (12% do nothing and leave no move)
    expect(c.lYes / c.links).toBeCloseTo(0.8 / 0.88, 1);
  });

  it('gives two runs in a row different markets with secure randomness', () => {
    const a = makeRun(secureRand());
    const b = makeRun(secureRand());
    expect(a.days[0].prices[0][0]).not.toBe(b.days[0].prices[0][0]);
    expect(a.days.map((d) => d.headlines.map((h) => h.text).join('|'))).not.toEqual(b.days.map((d) => d.headlines.map((h) => h.text).join('|')));
  });

  it('runs on a clock of five 3-second cards and 60-second days', () => {
    expect(RUN_MS).toBe(5 * (CARD_MS + DAY_MS));
    expect(clock(0)).toEqual({ day: 0, step: -1, done: false });
    expect(clock(CARD_MS)).toEqual({ day: 0, step: 0, done: false });
    expect(clock(stepAt(2, 37) + 10)).toEqual({ day: 2, step: 37, done: false });
    expect(clock(CARD_MS + DAY_MS + 1).step).toBe(-1);
    expect(clock(RUN_MS).done).toBe(true);
  });
});

describe('competition trading', () => {
  it('charges 0.4% on every buy and sell', () => {
    const b = newBook();
    const f = buy(b, 'BYTE', 0.5, 40, 0, 10);
    expect(typeof f).toBe('object');
    expect(b.cash).toBe(5000);
    expect(b.fees).toBe(20);
    expect(b.pos.BYTE.qty).toBeCloseTo(4980 / 40);
    sell(b, 'BYTE', 40, 0, 20);
    expect(b.cash).toBeCloseTo(5000 + 4980 * (1 - FEE), 1);
    expect(b.trades[0].pnl).toBeCloseTo(4980 * (1 - FEE) - 5000, 1);
  });

  it('refuses unknown assets, odd sizes and empty sells', () => {
    const b = newBook();
    expect(buy(b, 'NOPE', 0.5, 10, 0, 0)).toBe('unknown asset');
    expect(buy(b, 'BYTE', 0.3, 10, 0, 0)).toBe('bad share');
    expect(sell(b, 'BYTE', 10, 0, 0)).toBe('nothing to sell');
    buy(b, 'BYTE', 1, 10, 0, 0);
    expect(buy(b, 'LEAF', 1, 10, 0, 1)).toBe('no cash');
    expect(b.cash).toBe(0);
  });

  it('sells everything at the close and scores the total return', () => {
    const run = makeRun(testRand(3));
    const b = newBook();
    buy(b, 'KITE', 1, run.days[0].prices[ASSET_INDEX.KITE][5], 0, 5);
    const fills = closeDay(b, run.days[0]);
    expect(fills).toHaveLength(1);
    expect(Object.keys(b.pos)).toHaveLength(0);
    expect(totalReturn(11_500)).toBe(0.15);
    expect(totalReturn(START_CASH)).toBe(0);
    const r = results(b, run);
    expect(r.trades).toBe(1);
    expect(r.ret).toBe(totalReturn(b.cash));
  });

  it('explains one knock-on effect the player missed', () => {
    const run = makeRun(testRand(5));
    const r = results(newBook(), run);
    expect(r.missed).toMatch(/^".+" (also )?(lifted|pulled) .+\d+%. .+/);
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
