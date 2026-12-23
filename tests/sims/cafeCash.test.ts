import { describe, expect, it } from 'vitest';
import { makeRng, type Rng } from '@/game/rng';
import { CAFE_RANKS, answer, answered, bestChoice, borrow, cafeScore, canDelay, choicesOf, collectNow, forecast, gained, openCafe, openOffer, payLater, pending, plan, repay, room, soundCalls, stepCafe, type Cafe, type Choice, type Level } from '@/game/sims/cafeCash';

type Bot = { pick: (d: Cafe, r: Rng) => Choice; manage?: boolean; simple?: boolean; max?: boolean };
/** Borrows only when the next weeks dip below zero, and pays it back when there is plenty. */
function manage(d: Cafe, simple = false) {
  const low = Math.min(...forecast(d, null, 3, true));
  if (low < 0 && !borrow(d) && !simple) {
    const bill = pending(d).find((f) => canDelay(f) && f.at < d.t + 3);
    if (bill) payLater(d, bill.id);
    const job = pending(d).find((f) => f.dir === 'in' && f.grade !== 'shaky');
    if (job) collectNow(d, job.id);
  }
  if (d.loan > 0 && Math.min(...forecast(d, null, 3, true)) > 1500) repay(d);
}
function play(bot: Bot, rank: number, seed: number, level: Level) {
  const d = openCafe(rank, makeRng(seed), level);
  const r = makeRng(seed + 999);
  if (bot.max) while (borrow(d));
  for (let i = 0; d.phase === 'open' && i < 20000; i++) {
    if (openOffer(d)) answer(d, bot.pick(d, r));
    if (bot.manage && i % 5 === 0) manage(d, bot.simple);
    stepCafe(d, 0.1);
  }
  expect(d.phase).toBe('over');
  return d;
}
const has = (d: Cafe, c: Choice): Choice => (choicesOf(d, openOffer(d)!).includes(c) ? c : 'lease');
const BOTS: Record<string, Bot> = {
  student: { pick: (d) => bestChoice(d, openOffer(d)!), manage: true },
  // Same choices, but only ever uses the loan
  loanOnly: { pick: (d) => bestChoice(d, openOffer(d)!), manage: true, simple: true },
  // Reads the chart, forgets late payers and the credit line's limit
  casual: { pick: (d) => { const o = openOffer(d)!; const ok = Math.min(...forecast(d, plan(d, o, 'take'))) > (o.kind === 'machine' ? 0 : -3500); return o.kind === 'machine' ? (ok ? 'take' : 'lease') : plan(d, o, 'take').value > 0 && ok ? 'take' : 'pass'; }, manage: true },
  yes: { pick: () => 'take' },
  yesManaged: { pick: () => 'take', manage: true },
  no: { pick: (d) => has(d, 'pass'), manage: true },
  maxLoan: { pick: () => 'take', max: true },
  random: { pick: (d, r) => r.pick(choicesOf(d, openOffer(d)!)) },
};
const N = 150;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const LEVELS: [Level, number][] = [['entry', 0], ['advanced', 0], ['advanced', 1], ['advanced', 2], ['advanced', 3]];

describe('Corner Café Cash Flow', () => {
  const table: Record<string, number[]> = {};
  const closed: Record<string, number[]> = {};
  const dry: Record<string, number[]> = {};
  for (const [k, bot] of Object.entries(BOTS)) {
    const runs = LEVELS.map(([l, rank]) => Array.from({ length: N }, (_, s) => play(bot, rank, s + 1, l)));
    table[k] = runs.map((x) => Math.round(mean(x.map(cafeScore))));
    closed[k] = runs.map((x) => Math.round(mean(x.map((d) => (d.closed ? 100 : 0)))));
    dry[k] = runs.map((x) => Math.round(mean(x.map((d) => (d.strikes ? 100 : 0)))));
    if (process.env.SHOW) console.log(k.padEnd(11), table[k].join('\t'), '| closed %', closed[k].join('\t'), '| dry %', dry[k].join(' '), '| sound', runs.map((x) => mean(x.map((d) => soundCalls(d) / answered(d))).toFixed(2)).join(' '), '| gained', runs.map((x) => Math.round(mean(x.map(gained)))).join(' '));
  }
  it('planning beats every habit', () => {
    table.student.forEach((s, i) => {
      expect(s).toBeGreaterThan(80);
      for (const k of ['yes', 'yesManaged', 'no', 'maxLoan', 'random']) expect(s - table[k][i], `${k} ${i}`).toBeGreaterThan(25);
    });
  });
  it('a rough sum in your head is worth stars', () => {
    table.casual.forEach((s) => expect(s).toBeGreaterThan(33));
  });
  it('saying yes to everything closes a profitable café', () => {
    closed.yes.slice(1).forEach((c) => expect(c).toBeGreaterThan(40));
    closed.student.forEach((c) => expect(c).toBeLessThan(10));
  });
  it('sound choices keep the tank from running dry, on Entry with the loan alone', () => {
    expect(dry.loanOnly[0]).toBeLessThan(5);
    dry.student.forEach((c) => expect(c).toBeLessThan(14));
  });
  it('profit adds up to what the café gained', () => {
    for (const [l, rank] of LEVELS)
      for (let s = 1; s < 40; s++)
        for (const k of ['student', 'yes', 'random']) {
          const d = play(BOTS[k], rank, s, l);
          if (!d.closed) expect(Math.abs(d.profit - gained(d)), `${k} ${l} ${rank} ${s}`).toBeLessThan(200);
        }
  });
  it('the first offer is always worth taking, and the chart shows what it does', () => {
    for (const [l, rank] of LEVELS)
      for (let s = 1; s < 60; s++) {
        const d = openCafe(rank, makeRng(s), l);
        while (!openOffer(d)) stepCafe(d, 0.1);
        const o = openOffer(d)!;
        expect(bestChoice(d, o), `${l} ${rank} ${s}`).toBe('take');
        // The guide says it stays out of the red
        expect(Math.min(...forecast(d, plan(d, o, 'take')))).toBeGreaterThan(300);
        expect(Math.min(...forecast(d, plan(d, o, 'take')))).toBeLessThan(Math.min(...forecast(d)));
      }
  });
  it('some bills cannot wait, and tools work once', () => {
    const d = openCafe(0, makeRng(2), 'advanced');
    const by = (k: string) => pending(d).find((f) => f.kind === k)!;
    for (const k of ['payroll', 'rent', 'tax']) expect(payLater(d, by(k).id)).toBe(false);
    const beans = by('supplier');
    expect(payLater(d, beans.id)).toBe(true);
    expect(beans.amount).toBe(1575);
    expect(payLater(d, beans.id)).toBe(false);
    while (borrow(d));
    expect(room(d)).toBe(0);
  });
  it('Entry stops the clock while you decide', () => {
    const d = openCafe(0, makeRng(2), 'entry');
    while (!openOffer(d)) stepCafe(d, 0.1);
    const t = d.t;
    stepCafe(d, 5);
    expect(d.t).toBe(t);
    expect(CAFE_RANKS).toHaveLength(4);
  });
});
