import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '@/game/rng';
import { CLIFF, MONTHS, accept, answer, askFact, buyCost, buyShares, chapter, goodCalls, ifBig, leave, mine, nextChapter, odds, offerEv, offerScore, openCareer, payout, sliceEv, stepCareer, vested, vestedAt, type CareerWithRng, type Level, type Offer } from '@/game/sims/startupOffer';

type Bot = { pick: (d: CareerWithRng, r: Rng) => number; go: (d: CareerWithRng, r: Rng) => boolean; yes?: (d: CareerWithRng, r: Rng) => boolean; buy?: (d: CareerWithRng) => boolean };
const top = (d: CareerWithRng, f: (o: Offer) => number) => chapter(d).offers.reduce((a, o) => (f(o) > f(a) ? o : a)).id;
/** Leaves a company that is running out of cash, once the first year is in. */
const wise = (d: CareerWithRng) => d.known && !chapter(d).strong && d.month >= Math.min(CLIFF + 0.2, chapter(d).end - 0.4);
const fair = (d: CareerWithRng) => {
  const a = chapter(d).ask;
  return a.kind === 'swap' ? sliceEv(mine(d)!, odds(d)) * a.extra > a.cost * 4 : a.cost > (sliceEv(mine(d)!, odds(d)) * vested(d)) / 2;
};
const BOTS: Record<string, Bot> = {
  student: { pick: (d) => top(d, offerEv), go: wise, yes: fair, buy: (d) => sliceEv(mine(d)!, odds(d)) * vested(d) > buyCost(mine(d)!, vested(d)) },
  // Reads the offers roughly, right to within about 40k
  rough: { pick: (d, r) => { const n = chapter(d).offers.map((o) => offerEv(o) + r.range(-45, 45)); return n.indexOf(Math.max(...n)); }, go: wise, yes: (d, r) => (r.chance(0.8) ? fair(d) : !fair(d)) },
  salary: { pick: (d) => top(d, (o) => o.pay), go: () => false, yes: () => false },
  mostOptions: { pick: (d) => top(d, (o) => o.options), go: () => false, yes: () => true },
  dreamer: { pick: (d) => top(d, ifBig), go: () => false, yes: (d) => chapter(d).ask.kind === 'swap' },
  quitter: { pick: (d) => top(d, (o) => o.pay), go: (d) => d.month > 6, yes: () => false },
  random: { pick: (_, r) => r.int(0, 2), go: (_, r) => r.chance(0.003), yes: (_, r) => r.chance(0.5) },
};
function play(bot: Bot, rank: number, seed: number, level: Level) {
  const d = openCareer(rank, makeRng(seed), level);
  const r = makeRng(seed + 99);
  for (let i = 0; d.phase !== 'over' && i < 9000; i++) {
    if (d.phase === 'choose') accept(d, bot.pick(d, r));
    else if (d.phase === 'ask') answer(d, bot.yes?.(d, r) ?? false);
    else if (d.phase === 'buy') buyShares(d, bot.buy?.(d) ?? true);
    else if (d.phase === 'done') nextChapter(d);
    else {
      if (d.phase === 'years' && bot.go(d, r)) leave(d);
      stepCareer(d, 0.1);
    }
  }
  expect(d.phase).toBe('over');
  return d;
}
const N = 200;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const LEVELS: [Level, number][] = [['entry', 0], ['advanced', 0], ['advanced', 1], ['advanced', 2], ['advanced', 3]];

describe('Your Startup Offer', () => {
  const t: Record<string, number[]> = {};
  const cash: Record<string, number[]> = {};
  for (const [name, bot] of Object.entries(BOTS)) {
    const runs = LEVELS.map(([l, rank]) => Array.from({ length: N }, (_, s) => play(bot, rank, s + 1, l)));
    t[name] = runs.map((x) => Math.round(mean(x.map(offerScore))));
    cash[name] = runs.map((x) => Math.round(mean(x.map((d) => d.money))));
    if (process.env.SHOW) {
      const m = (f: (o: NonNullable<CareerWithRng['chapters'][number]['out']>) => number) => runs.map((x) => Math.round(mean(x.flatMap((d) => d.chapters.map((c) => f(c.out!)))))).join(' ');
      console.log(name.padEnd(12), t[name].join('\t'), '| good calls', runs.map((x) => mean(x.map(goodCalls)).toFixed(1)).join(' '), '| offer', m((o) => o.offer), '| leave', m((o) => o.leave), '| ask', m((o) => o.ask ?? 0), '| money', cash[name].join(' '), '| big', m((o) => (o.ending === 'big' ? 100 : 0)));
    }
  }
  it('weighing pay, slice and odds beats every habit, in stars and in money', () => {
    t.student.forEach((s, i) => {
      expect(s).toBeGreaterThan(88);
      for (const k of ['salary', 'mostOptions', 'dreamer', 'quitter', 'random']) {
        expect(s - t[k][i], `${k} ${i}`).toBeGreaterThan(20);
        expect(cash.student[i], `${k} money ${i}`).toBeGreaterThan(cash[k][i]);
      }
    });
  });
  it('being roughly right is worth stars', () => t.rough.forEach((s) => expect(s).toBeGreaterThan(65)));
  it('nothing is yours before the first year', () => {
    expect(vestedAt(CLIFF - 0.1)).toBe(0);
    expect(vestedAt(CLIFF)).toBe(0.25);
    expect(vestedAt(MONTHS)).toBe(1);
  });
  it('investors are paid back first in a small sale', () => {
    const o = { slice: 0.01, held: 0.4, first: 50 } as Offer;
    expect(payout(o, 40, 1)).toBe(0);
    expect(payout(o, 80, 1)).toBeCloseTo((30 * 0.01 * 1000) / 0.6);
    // In a large one everyone shares
    expect(payout(o, 500, 1)).toBeCloseTo(5000);
  });
  it('the odds in an offer hold on average, whatever the news', () => {
    let big = 0;
    let want = 0;
    for (let s = 1; s < 700; s++) {
      const d = openCareer(0, makeRng(s), 'entry');
      accept(d, s % 3);
      want += mine(d)!.odds;
      for (let i = 0; d.phase !== 'done' && i < 4000; i++) {
        if (d.phase === 'ask') answer(d, false);
        stepCareer(d, 0.1);
      }
      if (chapter(d).out!.ending === 'big') big++;
    }
    expect(Math.abs(big - want) / want).toBeLessThan(0.15);
  });
  it('questions are limited, and only Advanced needs them', () => {
    const d = openCareer(0, makeRng(4), 'advanced');
    let n = 0;
    for (const o of [0, 1, 2]) for (const f of ['shares', 'odds'] as const) if (askFact(d, o, f)) n++;
    expect(n).toBe(d.rank.asks);
    expect(askFact(openCareer(0, makeRng(4), 'entry'), 0, 'shares')).toBe(false);
  });
  it('the best offer is clear, and the obvious one is often wrong', () => {
    let rich = 0;
    let n = 0;
    for (let s = 1; s < 80; s++)
      for (const c of openCareer(s % 4, makeRng(s), 'advanced').chapters) {
        const ev = c.offers.map(offerEv);
        const best = ev.indexOf(Math.max(...ev));
        expect([...ev].sort((a, b) => b - a)[0] - [...ev].sort((a, b) => b - a)[1]).toBeGreaterThan(20);
        if (c.offers.every((o) => o.pay <= c.offers[best].pay)) rich++;
        n++;
      }
    expect(rich / n).toBeLessThan(0.5);
  });
});
