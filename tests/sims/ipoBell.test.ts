import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '@/game/rng';
import { IPO_RANKS, ROWS, allIn, allocate, check, dayPrice, deal, demand, fairRow, goodOpenings, ipoScore, landed, nextDeal, openIpo, outlook, priceOf, putFirst, ring, setRow, settleShoe, stepIpo, type Ipo, type Level } from '@/game/sims/ipoBell';

type Bot = { price: (d: Ipo, r: Rng) => void; shoe?: (d: Ipo) => 'market' | 'option' };
const sum = (s: { keep: number; flip: number; unknown: number }) => s.keep + s.flip + s.unknown;
const highest = (d: Ipo, ok: (row: number) => boolean) => {
  for (let row = ROWS - 1; row > 0; row--) if (ok(row)) return row;
  return 0;
};
const cheaper = (d: Ipo) => (deal(d).out!.mid < deal(d).out!.price ? 'market' : 'option') as 'market' | 'option';
/** Checks the biggest orders, then prices on buyers known to stay plus a guess at the rest. */
const careful = (d: Ipo, line: boolean) => {
  const k = deal(d);
  [...landed(d)].filter((o) => !o.known).sort((a, b) => Math.abs(a.row - 5) - Math.abs(b.row - 5) + (b.ask - a.ask) / k.shares).forEach((o) => check(d, o.id));
  const guess = (row: number) => landed(d).reduce((x, o) => x + (o.row < row ? 0 : o.known ? (o.kind === 'keep' ? o.real : 0) : /Hedge|Trading/.test(o.type) ? 0 : o.ask * 0.72), 0);
  setRow(d, highest(d, (row) => guess(row) >= k.shares * 0.93));
  if (line) landed(d).filter((o) => o.row >= k.row && (o.known ? o.kind === 'keep' : !/Hedge|Trading/.test(o.type))).sort((a, b) => b.real - a.real).slice(0, 3).forEach((o) => putFirst(d, o.id));
};
const BOTS: Record<string, Bot> = {
  perfect: { price: (d) => { setRow(d, fairRow(landed(d), deal(d).shares)); landed(d).filter((o) => o.kind === 'keep' && o.row >= deal(d).row).sort((a, b) => b.real - a.real).slice(0, 3).forEach((o) => putFirst(d, o.id)); }, shoe: cheaper },
  student: { price: (d) => careful(d, true), shoe: cheaper },
  casual: { price: (d) => careful(d, false) },
  fullWall: { price: (d) => { setRow(d, highest(d, (row) => landed(d).reduce((x, o) => x + (o.row >= row ? o.ask : 0), 0) >= deal(d).shares)); } },
  twiceCovered: { price: (d) => { setRow(d, highest(d, (row) => sum(demand(landed(d), row)) >= deal(d).shares * 2)); } },
  founder: { price: (d) => { setRow(d, deal(d).hope); } },
  middle: { price: () => {} },
  lowest: { price: (d) => { setRow(d, 1); } },
  random: { price: (d, r) => { setRow(d, r.int(0, ROWS - 1)); } },
};
function play(bot: Bot, rank: number, seed: number, level: Level) {
  const d = openIpo(rank, makeRng(seed), level);
  const r = makeRng(seed + 777);
  for (let i = 0; d.phase !== 'over' && i < 20000; i++) {
    const k = deal(d);
    if (d.phase === 'book' && allIn(d) && (k.wobble === null || k.hit)) {
      bot.price(d, r);
      expect(ring(d)).toBe(true);
    } else if (d.phase === 'shoe') settleShoe(d, bot.shoe?.(d) ?? 'option');
    else if (d.phase === 'done') nextDeal(d);
    stepIpo(d, 0.1);
  }
  expect(d.phase).toBe('over');
  return d;
}
const N = 200;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const LEVELS: [Level, number][] = [['entry', 0], ['advanced', 0], ['advanced', 1], ['advanced', 2], ['advanced', 3]];

describe('IPO Bell', () => {
  const t: Record<string, number[]> = {};
  for (const [name, bot] of Object.entries(BOTS)) {
    const runs = LEVELS.map(([l, rank]) => Array.from({ length: N }, (_, s) => play(bot, rank, s + 1, l)));
    t[name] = runs.map((x) => Math.round(mean(x.map(ipoScore))));
    if (process.env.SHOW) console.log(name.padEnd(13), t[name].join('\t'), '| good', runs.map((x) => mean(x.map((d) => goodOpenings(d) / d.deals.length)).toFixed(2)).join(' '), '| pop', runs.map((x) => mean(x.flatMap((d) => d.deals.map((k) => k.out!.close / k.out!.price - 1))).toFixed(2)).join(' '), '| fees $M', runs.map((x) => mean(x.map((d) => d.fees)).toFixed(0)).join(' '));
  }
  it('reading the buyers beats every habit', () => {
    t.perfect.forEach((s) => expect(s).toBeGreaterThan(94));
    t.student.forEach((s, i) => {
      expect(s).toBeGreaterThan(75);
      expect(s - t.twiceCovered[i]).toBeGreaterThan(15);
      for (const k of ['fullWall', 'founder', 'middle', 'lowest', 'random']) expect(s - t[k][i], `${k} ${i}`).toBeGreaterThan(22);
    });
  });
  it('getting the price roughly right is worth stars', () => t.casual.forEach((s) => expect(s).toBeGreaterThan(50)));
  it('buyers who stay fill the deal at the fair price and not one row up', () => {
    for (const [l, rank] of LEVELS)
      for (let s = 1; s < 80; s++) {
        const d = openIpo(rank, makeRng(s), l);
        for (const k of d.deals) {
          expect(fairRow(k.orders, k.shares)).toBe(k.fair);
          expect(k.fair).toBeGreaterThan(0);
          // The wall always looks fuller than it is
          if (k.fair < ROWS - 1) expect(k.orders.reduce((x, o) => x + (o.row > k.fair ? o.ask : 0), 0)).toBeGreaterThan(k.shares);
          expect(new Set(k.orders.map((o) => o.who)).size).toBe(k.orders.length);
        }
      }
  });
  it('one row off the best price is never better', () => {
    for (let s = 1; s < 80; s++) {
      const d = openIpo(0, makeRng(s), 'entry');
      while (!allIn(d)) stepIpo(d, 0.1);
      const k = deal(d);
      const pop = outlook(d, k, k.fair).pop;
      expect(pop).toBeGreaterThan(0.06);
      expect(pop).toBeLessThan(0.18);
      if (k.fair < ROWS - 2) expect(outlook(d, k, k.fair + 2).pop).toBeLessThan(0.01);
    }
  });
  it('hands out no more shares than there are, or than anyone wants', () => {
    for (let s = 1; s < 80; s++) {
      const d = openIpo(2, makeRng(s), 'advanced');
      for (const k of d.deals)
        for (let row = 0; row < ROWS; row++) {
          const a = allocate(k.orders, row, k.shares, (o) => o.id % 3 === 0);
          expect([...a.got.values()].reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(k.shares + 1e-6);
          for (const o of k.orders) expect(a.got.get(o.id) ?? 0).toBeLessThanOrEqual(o.real + 1e-6);
        }
    }
  });
  it('bad news lowers what everyone will pay', () => {
    for (let s = 1; s < 60; s++) {
      const d = openIpo(1, makeRng(s), 'advanced');
      expect(d.deals.filter((k) => k.wobble !== null)).toHaveLength(IPO_RANKS[1].wobbles);
      expect(d.deals[0].wobble).toBeNull();
    }
  });
  it('time running out rings the bell, and day one ends at the close', () => {
    const d = openIpo(0, makeRng(4), 'advanced');
    for (let i = 0; d.phase === 'book' && i < 2000; i++) stepIpo(d, 0.1);
    expect(d.phase).toBe('trade');
    const k = deal(d);
    expect(dayPrice(k, 0)).toBe(priceOf(k, k.row));
    expect(Math.abs(dayPrice(k, 1) - k.out!.close)).toBeLessThan(0.02);
    expect(Math.abs(dayPrice(k, 0.5) - k.out!.mid) / k.out!.price).toBeLessThan(0.02);
  });
});
