/** Entry and Advanced versions of Singapore's building games: careful play has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { easeScore } from '@/activities/world/feedback';
import * as Give from '@/game/sims/impactMission';
import * as Debt from '@/game/sims/debtKnockdown';
import * as Rain from '@/game/sims/rainyDay';
import * as Risk from '@/game/sims/disasterYear';
import * as Old from '@/game/sims/futureYou';
import * as Grow from '@/game/sims/moneyGarden';

const N = 60;
const avg = (f: (seed: number) => number) => Array.from({ length: N }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / N;

/** Careful Advanced players check the big claims, and only know what a check has shown them. */
const giveRun = (seed: number, level: Difficulty, careful: boolean, checks = careful) => {
  const rng = makeRng(seed);
  const s = Give.newImpact(makeRng(seed), level);
  while (!Give.finished(s)) {
    const c = Give.current(s)!;
    const left = s.deck.length - s.ix;
    if (!careful) {
      const a = rng.pick(['fund', 'fund', 'pass', 'report'] as const);
      Give.act(s, a === 'fund' && s.cash < Give.GRANT ? 'pass' : a);
      continue;
    }
    if (checks && level === 'advanced' && c.people !== 2 && c.people !== 3 && (c.fake || !!c.truth || rng.chance(0.25))) Give.check(s);
    if (s.checked && c.fake) Give.act(s, 'report');
    else {
      const people = s.checked ? c.people : c.fake ? 60 : c.truth ? 100 : c.people;
      const good = people * (Give.isMatched(s, c) ? 2 : 1) >= 38;
      Give.act(s, s.cash >= Give.GRANT && (good || s.cash / Give.GRANT >= left) ? 'fund' : 'pass');
    }
  }
  return s;
};
const give = (seed: number, level: Difficulty, careful: boolean) => Give.impactScore(giveRun(seed, level, careful));

const debtRun = (seed: number, level: Difficulty, careful: boolean, o: { move?: boolean; deadline?: boolean } = {}) => {
  const rng = makeRng(seed), dice = makeRng(seed + 500);
  const s = Debt.newKnock(rng, level);
  while (!Debt.finished(s)) {
    if (s.pending) Debt.decideSurprise(s, s.pending.kind === 'move' ? careful && o.move !== false : careful ? false : dice.chance(0.5));
    const ds = Debt.live(s);
    if (careful) {
      // Clear the 0% balances before their deadlines, otherwise the dearest first
      const due = o.deadline === false ? undefined : ds.find((d) => d.freeUntil && d.balance / 260 >= d.freeUntil - s.month - 1);
      Debt.aim(s, (due ?? Debt.costliest(s)).id);
    } else if (s.t === 0) Debt.aim(s, dice.pick(ds).id);
    Debt.tick(s, 0.1, rng);
  }
  return s;
};
const debt = (seed: number, level: Difficulty, careful: boolean) => Debt.knockScore(debtRun(seed, level, careful));

const rainRun = (seed: number, level: Difficulty, careful: boolean, spare: 'some' | 'all' | 'none' = 'none') => {
  const rng = makeRng(seed), dice = makeRng(seed + 500);
  const s = Rain.newRainy(rng, level);
  while (!Rain.finished(s)) {
    const soon = s.items.filter((x) => x.x > Rain.PLAYER_X && x.x < Rain.PLAYER_X + 0.35 && x.kind !== 'bill');
    const value = (l: number) => soon.filter((x) => x.lane === l).reduce((a, x) => a + (x.kind === 'coin' ? 1 : -3) / (x.x - Rain.PLAYER_X + 0.05), 0);
    if (careful && dice.chance(0.35)) {
      const best = [0, 1, 2].filter((l) => Math.abs(l - s.lane) <= 1).sort((a, b) => value(b) - value(a))[0];
      if (value(best) > value(s.lane) + 0.01) Rain.move(s, best - s.lane);
    } else if (!careful && dice.chance(0.04)) Rain.move(s, dice.pick([-1, 1]));
    if (spare === 'some' && s.fund > 1100) Rain.invest(s);
    if (spare === 'all') Rain.invest(s);
    Rain.tick(s, 0.05, rng);
  }
  return s;
};
const rain = (seed: number, level: Difficulty, careful: boolean) => Rain.rainyScore(rainRun(seed, level, careful));

type Picks = Partial<Record<Risk.Line, number>>;
const riskRun = (seed: number, level: Difficulty, plan: Picks | 'random', floodAt = 1) => {
  const dice = makeRng(seed + 500);
  const s = Risk.newDisaster(makeRng(seed), { level });
  while (!Risk.finished(s)) {
    if (s.phase === 'plan') {
      for (const l of s.lines) Risk.setPick(s, l.id, plan === 'random' ? dice.int(0, l.options.length - 1) : l.id === 'flood' && (floodAt ? s.season < floodAt : !Risk.rainAhead(s)) ? 0 : (plan[l.id] ?? 0));
      Risk.startSeason(s);
    }
    Risk.tick(s, 0.1);
  }
  return s;
};
const SMART: Picks = { phone: 0, car: 1, health: 1, renters: 1, flood: 1 };
const risk = (seed: number, level: Difficulty, careful: boolean) => Risk.disasterScore(riskRun(seed, level, careful ? SMART : 'random'));

const oldRun = (seed: number, level: Difficulty, careful: boolean, draw = careful) => {
  const dice = makeRng(seed + 500);
  const s = Old.newFuture(makeRng(seed), { level });
  if (careful) Old.setRate(s, 3);
  while (!Old.finished(s)) {
    if (s.pending) Old.decide(s, s.pending.kind === 'draw' ? draw : careful ? s.pending.kind !== 'want' : dice.chance(0.5));
    if (careful && s.life < 25 && s.rateIx > 2) Old.setRate(s, s.rateIx - 1);
    if (careful && s.life > 60 && s.rateIx < 4) Old.setRate(s, s.rateIx + 1);
    if (!careful && s.t === 0 && dice.chance(0.15)) Old.setRate(s, dice.int(0, s.rates.length - 1));
    Old.tick(s, 0.1);
  }
  return s;
};
const old = (seed: number, level: Difficulty, careful: boolean) => Old.futureScore(oldRun(seed, level, careful));

const growRun = (seed: number, level: Difficulty, careful: boolean, house: 'cd' | 'index' = 'cd') => {
  const rng = makeRng(seed), dice = makeRng(seed + 500);
  const s = Grow.newGarden(rng, level);
  while (!Grow.finished(s)) {
    if (s.pending?.kind === 'storm') Grow.decideStorm(s, !careful && dice.chance(0.5));
    if (s.pending?.kind === 'emergency') Grow.payEmergency(s, s.pending.e.house ? (careful ? house : dice.pick(Grow.ORDER)) : careful ? 'savings' : dice.pick(Grow.ORDER));
    if (s.seed && s.seedT > 0.5 && (careful || dice.chance(0.05))) {
      const forHouse = level === 'advanced' && house === 'cd' && s.year <= Grow.HOUSE_YEAR - 5 && Grow.cdTotal(s) < 7500;
      Grow.plant(s, !careful ? dice.pick(Grow.ORDER) : s.savings < 2000 ? 'savings' : forHouse && s.year >= 3 ? 'cd' : 'index');
    }
    Grow.tick(s, 0.1, rng);
  }
  return s;
};
const grow = (seed: number, level: Difficulty, careful: boolean) => Grow.gardenScore(growRun(seed, level, careful));

const SHOW = !!process.env.SHOW;
describe('Singapore games on Entry and Advanced', () => {
  for (const [name, play] of Object.entries({ give, debt, rain, risk, old, grow }))
    it(`${name}: careful play pays on both levels, and Entry is kinder`, () => {
      const at = (l: Difficulty, c: boolean) => avg((s) => easeScore(play(s, l, c), l === 'entry'));
      const t = { entryCareful: at('entry', true), entryCareless: at('entry', false), advancedCareful: at('advanced', true), advancedCareless: at('advanced', false) };
      if (SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
      expect(t.entryCareful).toBeGreaterThan(65);
      expect(t.entryCareful).toBeGreaterThan(t.entryCareless + 8);
      expect(t.advancedCareful).toBeGreaterThan(t.advancedCareless + 8);
      expect(t.entryCareful).toBeGreaterThanOrEqual(t.advancedCareful);
      expect(t.advancedCareful).toBeGreaterThan(45);
    });

  it('Impact Mission: checks are limited, show the truth, and are worth using', () => {
    const v = (checks: boolean) => avg((s) => Give.impactScore(giveRun(s, 'advanced', true, checks)));
    if (SHOW) console.log('checks', Math.round(v(true)), Math.round(v(false)));
    expect(v(true)).toBeGreaterThan(v(false) + 10);
    const s = Give.newImpact(makeRng(3), 'advanced');
    let used = 0;
    while (!Give.finished(s)) (Give.check(s) && used++, Give.act(s, 'pass'));
    expect(used).toBe(Give.CHECKS);
    expect(s.deck.filter((c) => c.fake)).toHaveLength(4);
    expect(s.deck.filter((c) => c.truth)).toHaveLength(2);
    expect(Give.newImpact(makeRng(3), 'entry').deck[0].fake).toBe(false);
  });

  it('Debt Knockdown: a transfer saves money, and missing the 0% deadline costs it', () => {
    const v = (o: { move?: boolean; deadline?: boolean }) => avg((s) => Debt.cost(debtRun(s, 'advanced', true, o)));
    if (SHOW) console.log('debt', Math.round(v({})), 'no move', Math.round(v({ move: false })), 'no deadline', Math.round(v({ deadline: false })), 'backdated', Math.round(avg((s) => debtRun(s, 'advanced', true, { deadline: false }).backdated)));
    expect(v({})).toBeLessThan(v({ move: false }));
    expect(v({})).toBeLessThan(v({ deadline: false }));
    expect(debtRun(2, 'advanced', true).backdated).toBe(0);
    expect(debtRun(2, 'advanced', true, { deadline: false }).backdated).toBeGreaterThan(50);
  });

  it('Rainy Day Run: investing only the spare cash beats investing all of it', () => {
    const v = (x: 'some' | 'all' | 'none') => avg((s) => { const r = rainRun(s, 'advanced', true, x); return r.fund + r.invested - r.debt; });
    if (SHOW) console.log('rain', Math.round(v('some')), Math.round(v('all')), Math.round(v('none')));
    expect(v('some')).toBeGreaterThan(v('all') + 50);
    expect(v('some')).toBeGreaterThan(v('none') - 25);
  });

  it('Disaster Year: flood cover bought after the forecast comes too late', () => {
    const v = (at: number) => avg((s) => Risk.netWorth(riskRun(s, 'advanced', SMART, at)));
    const gold = avg((s) => Risk.netWorth(riskRun(s, 'advanced', { ...SMART, health: 2 })));
    if (SHOW) console.log('flood early', Math.round(v(1)), 'on forecast', Math.round(v(0)), 'gold', Math.round(gold), 'entry', Math.round(avg((s) => Risk.netWorth(riskRun(s, 'entry', SMART)))));
    expect(v(1)).toBeGreaterThan(v(0) + 3000);
    const s = Risk.newDisaster(makeRng(1), { level: 'advanced' });
    s.season = 2;
    Risk.setPick(s, 'health', 2);
    expect(s.pick.health).toBe(0);
    s.season = 5;
    Risk.setPick(s, 'health', 2);
    expect(s.pick.health).toBe(2);
    expect(Risk.settle(s, { kind: 'risk', line: 'health', label: '', icon: '', cost: 15000 }).paid).toBe(1500);
    expect(Risk.newDisaster(makeRng(1), { level: 'entry' }).lines).toHaveLength(4);
  });

  it('Future You: 4% a year lasts, 7% a year usually runs out', () => {
    const age = (careful: boolean) => avg((s) => oldRun(s, 'advanced', true, careful).lasts);
    if (SHOW) console.log('lasts', age(true).toFixed(1), age(false).toFixed(1), 'balance', Math.round(avg((s) => oldRun(s, 'advanced', true).balance)), Math.round(avg((s) => oldRun(s, 'entry', true).balance)));
    expect(age(true)).toBeGreaterThan(93);
    expect(age(false)).toBeLessThan(88);
    expect(oldRun(1, 'entry', true).lasts).toBe(0);
  });

  it('Money Garden: money with a date on it belongs in CDs, not trees', () => {
    const v = (h: 'cd' | 'index') => avg((s) => Grow.total(growRun(s, 'advanced', true, h)));
    if (SHOW) console.log('house', Math.round(v('cd')), Math.round(v('index')), 'entry', Math.round(avg((s) => Grow.total(growRun(s, 'entry', true)))), 'short', Math.round(avg((s) => growRun(s, 'advanced', true).houseShort)), 'safe', Math.round(avg((s) => Grow.allSavings(Grow.newGarden(makeRng(s), 'advanced')))), Grow.allSavings(Grow.newGarden(makeRng(1), 'entry')));
    expect(v('cd')).toBeGreaterThan(v('index'));
    expect(avg((s) => growRun(s, 'advanced', true).houseShort)).toBeLessThan(600);
  });
});
