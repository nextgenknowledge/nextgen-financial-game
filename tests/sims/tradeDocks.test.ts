/** Trade Finance Docks: matching the deal to who can pay has to beat one habit for every ship. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { CAPITAL, DOCK_RANKS, RESALE, advanceOf, atSea, bestFor, check, decline, docked, dockScore, dockTakeaway, finance, foreign, lockRate, openDock, profit, riskOf, sellDebt, shouldSell, soundDeals, stepDock, swinging, worth, type Dock, type Method } from '@/game/sims/tradeDocks';

type Plan = 'student' | 'nocheck' | 'loans' | 'letters' | 'invoices' | 'random' | 'nobody';
/** The rule of thumb the game teaches, using only what is on screen. */
function choose(d: Dock, s: Dock['ships'][number]): Method | null {
  if (s.checked && s.fake) return null;
  if (s.sellerGrade === 'strong' && (d.entry || s.buyerGrade !== 'weak')) return 'loan';
  if (s.buyerGrade === 'strong') return 'invoice';
  return s.bank === 'sound' ? 'lc' : null;
}
function play(rank: number, seed: number, p: Plan, level: Difficulty): Dock {
  const d = openDock(rank, makeRng(seed), [], level);
  const r = makeRng(seed + 500);
  let think = 0;
  for (let i = 0; i < 20000 && d.phase === 'open'; i++) {
    stepDock(d, 0.1);
    think -= 0.1;
    if (p === 'student') for (const s of atSea(d)) {
      if (s.troubled && shouldSell(d, s)) sellDebt(d, s.id);
      if (!s.hedged && d.fx[s.cur].mode === 'rumour') lockRate(d, s.id);
    }
    const s = docked(d)[0];
    if (!s || think > 0 || s.checking > 0) continue;
    if (p === 'student' && !s.checked && (s.odd || choose(d, s) === 'lc') && check(d, s.id)) continue;
    think = 4;
    const m = p === 'student' || p === 'nocheck' ? choose(d, s) : p === 'loans' ? 'loan' : p === 'letters' ? 'lc' : p === 'invoices' ? 'invoice' : p === 'nobody' ? null : r.pick<Method | null>(['lc', 'invoice', 'loan', null]);
    if (!m || (p === 'student' && s.odd && !s.checked)) {
      decline(d, s.id);
      continue;
    }
    const hedge = p === 'student' || p === 'nocheck' ? swinging(d, s.cur) : p === 'random' ? r.chance(0.5) : false;
    if (finance(d, s.id, m, p === 'student' ? (s.mood === 'rival' ? 'low' : s.mood === 'rush' ? 'high' : 'normal') : 'normal', hedge) === 'short') think = 1;
  }
  expect(d.phase).toBe('over');
  return d;
}

describe('trade finance docks', () => {
  const N = Number(process.env.SHOW ?? 40);
  const of = (rank: number, p: Plan, level: Difficulty) => {
    const runs = Array.from({ length: N }, (_, i) => play(rank, i + 1, p, level));
    const avg = (f: (d: Dock) => number) => runs.reduce((a, d) => a + f(d), 0) / N;
    return { score: Math.round(avg(dockScore)), made: +avg(profit).toFixed(2), sound: +avg(soundDeals).toFixed(1), shut: Math.round(avg((d) => (d.closed ? 100 : 0))), secs: Math.round(avg((d) => d.t)) };
  };
  const levels: [string, number, Difficulty][] = [['entry', 0, 'entry'], ...DOCK_RANKS.map((k, i) => [k.name, i, 'advanced'] as [string, number, Difficulty])];
  const table = levels.map(([name, rank, level]) => {
    const t = Object.fromEntries((['student', 'nocheck', 'loans', 'letters', 'invoices', 'random', 'nobody'] as Plan[]).map((p) => [p, of(rank, p, level)])) as Record<Plan, ReturnType<typeof of>>;
    if (process.env.SHOW) console.log(name, JSON.stringify(t).replace(/},/g, '},\n  '));
    return t;
  });

  it('asking who pays you back beats any one habit, at every rank', () => {
    for (const t of table) {
      expect(t.student.score).toBeGreaterThan(75);
      expect(t.student.made).toBeGreaterThan(0.3);
      expect(t.student.shut).toBeLessThan(8);
      for (const p of ['loans', 'letters', 'invoices', 'random'] as Plan[]) expect(t.student.score, p).toBeGreaterThan(t[p].score + 25);
      expect(t.nobody.score).toBe(0);
    }
  }, 60000);
  it('on Advanced, checking the papers and fees matter', () => {
    for (const t of table.slice(1)) expect(t.student.score).toBeGreaterThan(t.nocheck.score + 15);
  });
  it('lasts about two minutes', () => {
    for (const t of table) {
      expect(t.student.secs).toBeLessThan(135);
      expect(t.student.secs).toBeGreaterThan(35);
    }
  });
  it('each kind of deal is paid back by someone different', () => {
    const d = openDock(0, makeRng(2), [], 'entry');
    const s = { ...d.ships[0], fake: false, flawed: false, sellerGrade: 'weak' as const, buyerGrade: 'strong' as const, bank: 'shaky' as const, cur: 'usd' as const };
    expect(bestFor(d, s)?.m).toBe('invoice');
    expect(bestFor(d, { ...s, sellerGrade: 'strong' })?.m).toBe('loan');
    expect(bestFor(d, { ...s, buyerGrade: 'weak', bank: 'sound' })?.m).toBe('lc');
    expect(bestFor(d, { ...s, buyerGrade: 'weak' })).toBeNull();
  });
  it('mistakes in the papers cancel a letter of credit until they are put right', () => {
    const d = openDock(0, makeRng(3));
    const s = Object.assign(d.ships[0], { flawed: true, fake: false, buyerGrade: 'weak', bank: 'sound' });
    stepDock(d, 0.1);
    expect(riskOf(d, s, 'lc')).toBeGreaterThan(0.3);
    expect(check(d, 0)).toBe(true);
    for (let i = 0; i < 30; i++) stepDock(d, 0.1);
    expect(s.checked).toBe(true);
    expect(riskOf(d, s, 'lc')).toBeLessThan(0.02);
  });
  it('locking pays when a currency is swinging and wastes money when it is steady', () => {
    const d = openDock(0, makeRng(4));
    const s = d.ships.find((k) => !k.fake && foreign(k))!;
    const clean = { ...s, buyerGrade: 'strong' as const };
    expect(worth(d, { ...clean, cur: 'real' }, 'invoice', 'normal', true)).toBeGreaterThan(worth(d, { ...clean, cur: 'real' }, 'invoice', 'normal', false));
    expect(worth(d, { ...clean, cur: 'eur' }, 'invoice', 'normal', true)).toBeLessThan(worth(d, { ...clean, cur: 'eur' }, 'invoice', 'normal', false));
  });
  it('selling a troubled debt hands back most of the cash and stops the risk', () => {
    const d = openDock(1, makeRng(5));
    stepDock(d, 0.1);
    Object.assign(d.ships[0], { mood: 'rush', fake: false, buyerGrade: 'fair' });
    expect(finance(d, 0, 'invoice', 'low', false)).toBe('sent');
    const s = d.ships[0];
    s.troubled = true;
    expect(shouldSell(d, s)).toBe(true);
    const before = d.cash;
    sellDebt(d, 0);
    expect(d.cash - before).toBeCloseTo(advanceOf(s, 'invoice') * RESALE, 6);
    expect(s.state).toBe('sold');
  });
  it('the books balance: cash at the end is what you started with plus profit', () => {
    for (let i = 1; i < 12; i++) for (const p of ['student', 'random'] as Plan[]) {
      const d = play(2, i, p, 'advanced');
      if (d.closed) continue;
      expect(d.cash).toBeCloseTo(CAPITAL + profit(d), 5);
      expect(dockTakeaway(d)).not.toMatch(/undefined|NaN|[—–]/);
    }
  });

  it('one bad letter of credit costs stars but cannot wipe out a run of sound deals', () => {
    const d = openDock(0, makeRng(3), [], 'advanced');
    d.sent = d.ships.length;
    d.ships.forEach((s) => Object.assign(s, { state: 'paid', got: 0.3, best: 0.3, sound: true }));
    expect(dockScore(d)).toBe(100);
    Object.assign(d.ships[0], { got: -2, sound: false });
    expect(dockScore(d)).toBeLessThan(95);
    expect(dockScore(d)).toBeGreaterThan(65);
  });
});
