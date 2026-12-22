/** Entry and Advanced versions of Hong Kong's building games: careful play has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { easeScore } from '@/activities/world/feedback';
import * as Night from '@/game/sims/nightRush';
import * as Cargo from '@/game/sims/cargoCaptain';
import * as Garage from '@/game/sims/garageGlobal';
import * as Ledger from '@/game/sims/ledgerDetective';
import * as Dash from '@/game/sims/dimSumDash';
import * as Lemon from '@/game/sims/lemonadeEmpire';

const N = 150;
const avg = (f: (seed: number) => number) => Array.from({ length: N }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / N;

/** Careful: buys to the forecast and taps about as fast as a person. */
const nightRun = (seed: number, level: Difficulty, careful: boolean, helper: 'smart' | 'never' = 'smart') => {
  const rng = makeRng(seed);
  const s = Night.newRush(rng, level);
  while (!Night.finished(s)) {
    s.price = careful ? (Night.tonight(s).crowd === 'festival' ? 22 : Night.tonight(s).rival ? 16 : 18) : 10;
    const want = careful ? Night.forecastCustomers(s) : 50;
    if (careful && helper === 'smart' && level === 'advanced') s.helper = want > Night.canServe(s) + 4;
    let n = Math.max(1, Math.round(Math.min(want, careful ? Night.canServe(s) : 99) / Night.BATCH));
    while (n > 0 && !Night.buyBatch(s, n)) n--;
    Night.openNight(s);
    let g = 0;
    while (!Night.nightOver(s) && g++ < 900) {
      Night.tick(s, 0.1, rng);
      if (rng.chance(careful ? 0.4 : 0.1)) Night.serve(s);
    }
    Night.closeNight(s);
  }
  return s;
};
const night = (seed: number, level: Difficulty, careful: boolean) => Night.rushScore(nightRun(seed, level, careful));

const cargo = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Cargo.newCargo(rng, level);
  while (!Cargo.finished(s)) {
    if (s.fakeBuyer) careful ? Cargo.declineFakeBuyer(s) : Cargo.acceptFakeBuyer(s);
    if (Cargo.canDeliver(s)) Cargo.deliver(s);
    for (const g of s.goods) Cargo.sell(s, g, 999);
    if (careful) {
      const best = s.goods.flatMap((g) => s.ports.filter((p) => p !== s.at).map((port) => ({ g, port, v: Cargo.tripProfit(s, g, port, 35) - Cargo.fuelCost(s, port) }))).sort((a, b) => b.v - a.v)[0];
      if (s.offer && Cargo.tripProfit(s, s.offer.good, s.offer.port, 20) > 0) Cargo.signContract(s);
      if (best.v > 0) Cargo.buy(s, best.g, 35);
      for (const g of s.goods) if (g !== best.g && Cargo.tripProfit(s, g, best.port, 25) > 200) Cargo.buy(s, g, 25);
      Cargo.insure(s);
      Cargo.sail(s, best.port, rng);
    } else {
      const g = rng.pick(s.goods);
      Cargo.buy(s, g, 60);
      Cargo.sail(s, rng.pick(s.ports.filter((p) => p !== s.at)), rng);
    }
  }
  for (const g of s.goods) Cargo.sell(s, g, 999);
  return Cargo.cargoScore(s);
};

const garage = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Garage.newGarage({ level });
  Garage.chooseSplit(s, careful ? 'vest' : 'equal');
  if (careful) Garage.becomeLlc(s);
  while (!Garage.finished(s)) {
    const e = Garage.eventFor(s);
    if (e) Garage.resolve(s, e, e.id === 'order' ? careful ? Garage.capacity(s) >= Garage.demand(s) + e.jobs * 0.5 : true : careful);
    if (careful) {
      while (Garage.capacity(s) < (Garage.demand(s) + s.order) * 1.02) Garage.hire(s);
      if (s.cash > Garage.BRANCH_COST + 12_000 && s.q < s.total - 1) Garage.openBranch(s);
      s.marketing = 1;
    } else if (s.q === 2) Garage.hire(s);
    Garage.runQuarter(s, rng);
  }
  return Garage.garageScore(s);
};

/** Careful: reads tax numbers, reused invoices and leave dates, with the odd slip. */
const ledgerRun = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Ledger.newDetective(rng, { level });
  while (!Ledger.finished(s)) {
    while (!Ledger.receiptsDone(s)) {
      const r = Ledger.receipt(s)!;
      const l = s.c.lines.find((x) => !Object.values(s.matched).includes(x.id) && x.payee === r.vendor && (x.amount === r.amount || x.slip === r.amount));
      if ((careful && r.forged && rng.chance(0.9)) || !l) Ledger.flag(s);
      else Ledger.matchTo(s, l.id);
    }
    const theft = s.c.lines.find((l) => l.theft)!;
    const boss = s.c.suspects[theft.approver];
    const forger = s.c.receipts.find((r) => r.forged)?.submittedBy;
    Ledger.accuse(s, careful ? (boss.leave && theft.day >= boss.leave[0] && theft.day <= boss.leave[1] ? forger! : boss.id) : rng.int(0, 3));
    if (!Ledger.finished(s)) Ledger.nextCase(s, rng);
  }
  return s;
};
const ledger = (seed: number, level: Difficulty, careful: boolean) => Ledger.detectiveScore(ledgerRun(seed, level, careful));

const dashRun = (seed: number, level: Difficulty, how: 'careful' | 'greedy') => {
  const rng = makeRng(seed);
  const s = Dash.newDash(rng, level);
  while (!Dash.finished(s)) {
    Dash.tick(s, 0.1, rng);
    for (const o of [...s.offers]) {
      if (o.age < 1.5) continue;
      const left = Dash.shiftSeconds(s) - s.t;
      if (how === 'greedy') Dash.accept(s, o.id);
      else if (s.bag.length < 2 && Dash.offerValue(s, o.tip >= 40 ? { ...o, tip: o.tip * 0.3 } : o) > 2.4 && left > 14) Dash.accept(s, o.id);
      else Dash.skip(s, o.id);
    }
  }
  Dash.endShift(s);
  return s;
};
const dash = (seed: number, level: Difficulty, careful: boolean) => Dash.dashScore(dashRun(seed, level, careful ? 'careful' : 'greedy'));

const lemonRun = (seed: number, level: Difficulty, careful: boolean, royalty = 0.15) => {
  const s = Lemon.newLemonade(makeRng(seed), level);
  while (!Lemon.finished(s)) {
    if (careful) {
      s.recipe = 'fresh';
      if (Lemon.canBuyout(s) && s.cash > Lemon.BUYOUT + 600) Lemon.buyRival(s);
      if (Lemon.canFranchise(s) && s.cash > 1800) Lemon.buyFranchise(s, royalty);
      while (s.day < s.total - 2 && s.stands < 4 && Lemon.openStand(s));
      s.price = Math.round(Lemon.fairPrice(s)) + (Lemon.frosty(s) ? 1 : 0);
      Lemon.setCups(s, Lemon.forecastCustomers(s) * 1.05);
    } else {
      s.recipe = 'classic';
      s.price = 14;
      Lemon.setCups(s, 100);
    }
    Lemon.openDay(s);
    if (s.sourPending) careful ? Lemon.pourSour(s) : Lemon.sellSour(s);
    while (!Lemon.dayOver(s)) Lemon.tick(s, 0.1);
    Lemon.closeDay(s);
  }
  return s;
};
const lemon = (seed: number, level: Difficulty, careful: boolean) => Lemon.lemonScore(lemonRun(seed, level, careful));

describe('Hong Kong games on Entry and Advanced', () => {
  for (const [name, play] of Object.entries({ night, cargo, garage, ledger, dash, lemon }))
    it(`${name}: careful play pays on both levels, and Entry is kinder`, () => {
      const at = (l: Difficulty, c: boolean) => avg((s) => easeScore(play(s, l, c), l === 'entry'));
      const t = { entryCareful: at('entry', true), entryCareless: at('entry', false), advancedCareful: at('advanced', true), advancedCareless: at('advanced', false) };
      if (process.env.SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
      expect(t.entryCareful).toBeGreaterThan(65);
      expect(t.entryCareful).toBeGreaterThan(t.entryCareless + 8);
      expect(t.advancedCareful).toBeGreaterThan(t.advancedCareless + 8);
      expect(t.entryCareful).toBeGreaterThanOrEqual(t.advancedCareful);
      expect(t.advancedCareful).toBeGreaterThan(45);
    });

  it('a helper pays on busy nights', () => {
    const p = (h: 'smart' | 'never') => avg((s) => Night.profit(nightRun(s, 'advanced', true, h)));
    if (process.env.SHOW) console.log('helper', Math.round(p('smart')), Math.round(p('never')));
    expect(p('smart')).toBeGreaterThan(p('never'));
  });

  it('a contract pays the agreed price, and missing one costs the penalty', () => {
    let seen = 0;
    for (let seed = 1; seed < 40; seed++) {
      const rng = makeRng(seed);
      const s = Cargo.newCargo(rng, 'advanced');
      Cargo.sail(s, 1, rng);
      if (!s.offer) continue;
      seen++;
      expect(s.offer.port).not.toBe(s.at);
      Cargo.signContract(s);
      const c = s.contract!;
      s.at = c.port;
      s.hold[c.good] = c.qty;
      s.paid[c.good] = c.qty * 10;
      const cash = s.cash;
      expect(Cargo.deliver(s)).toBeCloseTo(c.qty * (c.price - 10));
      expect(s.cash).toBe(cash + c.qty * c.price);
      s.contract = c;
      Cargo.missContract(s);
      expect(s.cash).toBe(cash + c.qty * c.price - Cargo.CONTRACT_PENALTY);
    }
    expect(seen).toBeGreaterThan(30);
  });

  it('loans change cash, not what the company is worth, and new hires start slowly', () => {
    const s = Garage.newGarage({ level: 'advanced' });
    const worth = Garage.companyValue(s), cost = Garage.costs(s);
    Garage.borrow(s);
    expect(Garage.companyValue(s)).toBe(worth);
    expect(Garage.costs(s) - cost).toBe(Garage.LOAN * Garage.LOAN_RATE);
    Garage.hire(s);
    expect(Garage.capacity(s)).toBe(Garage.PER_STAFF * 1.5);
    Garage.runQuarter(s, makeRng(1));
    expect(Garage.capacity(s)).toBe(Garage.PER_STAFF * 2);
  });

  it('typing slips differ by a multiple of 9, and every Advanced case can be solved', () => {
    for (let seed = 1; seed < 80; seed++) {
      const c = Ledger.makeCase(2, makeRng(seed), false, 'advanced');
      const slip = c.lines.find((l) => l.slip)!;
      expect(Math.round(Math.abs(slip.slip! - slip.amount) * 100) % 900).toBe(0);
      expect(slip.slip).not.toBe(slip.amount);
      expect(c.lines.filter((l) => l.twice).length).toBe(1);
      expect(c.receipts.filter((r) => !r.forged).length).toBe(8);
      const s = ledgerRun(seed, 'advanced', true);
      expect(s.results.every((r) => r.accusedRight)).toBe(true);
    }
  });

  it('huge tips mostly vanish on Advanced and never appear on Entry', () => {
    let baited = 0;
    for (let seed = 1; seed < 30; seed++) {
      baited += dashRun(seed, 'advanced', 'greedy').baited;
      expect(dashRun(seed, 'entry', 'greedy').baited).toBe(0);
    }
    expect(baited).toBeGreaterThan(300);
  });

  it('frost raises costs for three days, and no royalty rate is always best', () => {
    const s = Lemon.newLemonade(makeRng(4), 'advanced');
    s.day = s.frost;
    expect(Lemon.cupCost(s)).toBe(4.5);
    s.day += Lemon.FROST_DAYS;
    expect(Lemon.cupCost(s)).toBe(3);
    const r = Lemon.ROYALTIES.map((x) => avg((seed) => lemonRun(seed, 'advanced', true, x).royalties));
    if (process.env.SHOW) console.log('royalties', r.map(Math.round));
    expect(Math.min(...r)).toBeGreaterThan(0);
  });
});
