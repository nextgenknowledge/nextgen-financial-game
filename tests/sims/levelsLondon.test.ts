/** Entry and Advanced versions of London's building games: careful play has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { easeScore } from '@/activities/world/feedback';
import * as Budget from '@/game/sims/budgetSurvival';
import * as Twins from '@/game/sims/twinLives';
import * as Rush from '@/game/sims/exchangeRush';
import * as Shop from '@/game/sims/shopkeeper';
import * as Sale from '@/game/sims/saleDay';
import * as Sweep from '@/game/sims/marketSweep';

const N = 200;
const avg = (f: (seed: number) => number) => Array.from({ length: N }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / N;

const budget = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Budget.newBudget(rng, level);
  while (!Budget.finished(s)) {
    if (s.toSplit > 0) {
      if (careful) {
        const need = Math.ceil((Budget.weeklyNeeds(s) + (s.yearly && s.day < 18 ? 30 : 0) - s.jars.needs) / 10);
        Budget.drop(s, 'needs', Math.max(0, Math.min(need, s.toSplit / 10)));
        Budget.drop(s, 'wants', Math.min(6, Math.floor(s.toSplit / 10)));
        Budget.drop(s, 'save', Math.floor(s.toSplit / 10));
      } else {
        Budget.drop(s, 'wants', 13);
        Budget.drop(s, 'needs', Math.floor(s.toSplit / 10));
      }
      Budget.payBills(s);
    }
    const c = Budget.drawCard(s, rng);
    Budget.answerCard(s, careful ? c.kind === 'free' || (c.kind === 'want' && c.cost <= s.jars.wants && s.mood < 75) : true);
    const r = Budget.endDay(s);
    if (r.weekEnd && !Budget.finished(s)) {
      Budget.offerPerks(s, rng);
      Budget.pickPerk(s, s.perkOffer![0]);
    }
  }
  return Budget.budgetScore(s);
};
/** Careful: right about nine times in ten. */
const twins = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Twins.newTwins(Twins.makeMarket(rng), level);
  while (!Twins.finished(s)) {
    for (const c of Twins.cardsFor(s)) {
      const wise = c.choices[0].wise ? 0 : 1;
      Twins.answer(s, c, rng.chance(careful ? 0.9 : 0.35) ? wise : wise ? 0 : 1);
    }
    Twins.advanceYear(s);
  }
  return Twins.twinScore(s);
};
const rush = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Rush.newRush(rng, { level });
  while (!Rush.finished(s)) {
    if (s.eur < 900) Rush.bankBuy(s);
    if (careful && Rush.newsSoon(s)) Rush.hedge(s);
    Rush.quote(s, careful && rng.chance(0.85) ? Rush.bestQuote(Rush.traveller(s)!, s) : rng.pick(Rush.QUOTES));
    if (level === 'advanced') Rush.drift(s, rng);
  }
  return Rush.rushScore(s);
};
const shop = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Shop.newShop({ level });
  while (!Shop.over(s)) {
    if (level === 'advanced') Shop.rollWeather(s, rng);
    for (const p of Shop.PRODUCTS) {
      s.price[p.id] = Math.round(Shop.refPrice(s, p) * 100) / 100;
      s.order[p.id] = careful ? Math.max(0, Math.round(Shop.demandFor(s, p)) - Shop.stock(s, p.id)) : 18;
    }
    if (!Shop.placeOrder(s, !careful && s.day === Shop.DEAL_DAY)) for (const p of Shop.PRODUCTS) s.order[p.id] = 0;
    for (const c of Shop.customersFor(s, rng)) {
      const paid = Shop.serve(s, c);
      if (c.note && c.note > paid && paid > 0) {
        const o = Shop.changeOptions(paid, c.note, rng);
        Shop.giveChange(s, paid, c.note, rng.chance(careful ? 0.9 : 0.5) ? Math.round((c.note - paid) * 100) / 100 : o[0]);
      }
    }
    Shop.closeDay(s);
  }
  return Shop.shopScore(s);
};
const sale = (seed: number, level: Difficulty, careful: boolean) => {
  const s = Sale.newSale(makeRng(seed), level);
  while (!Sale.cardsOver(s)) {
    const c = Sale.card(s)!;
    const want = careful ? c.wish && s.got[c.wish] === undefined && Sale.real(c) <= c.usual * 0.93 : Sale.discount(c) > 35;
    if (!want || Sale.buyNow(s) !== 'ok') Sale.skip(s);
  }
  Sale.openTill(s);
  while (!Sale.tillOver(s)) Sale.answerTill(s, !careful);
  return Sale.saleScore(Sale.settle(s));
};
const sweep = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Sweep.newSweep(level);
  while (!Sweep.done(s)) {
    Sweep.startTrip(s, rng);
    for (const item of [...s.list]) {
      const offers = s.offers.filter((o) => o.item === item);
      const o = careful && rng.chance(0.8) ? Sweep.bestOffer(s, item) : rng.pick(offers);
      Sweep.walk(s, o.stall);
      Sweep.tick(s, s.walking + 0.01 + (careful ? 3 : 2));
      if (s.t < s.seconds) Sweep.buy(s, o);
    }
    Sweep.endTrip(s);
  }
  return Sweep.sweepScore(s);
};

describe('London games on Entry and Advanced', () => {
  for (const [name, play] of Object.entries({ budget, twins, rush, shop, sale, sweep }))
    it(`${name}: careful play pays on both levels, and Entry is kinder`, () => {
      const at = (l: Difficulty, c: boolean) => avg((s) => easeScore(play(s, l, c), l === 'entry'));
      const t = { entryCareful: at('entry', true), entryCareless: at('entry', false), advancedCareful: at('advanced', true), advancedCareless: at('advanced', false) };
      if (process.env.SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
      expect(t.entryCareful).toBeGreaterThan(65);
      expect(t.entryCareful).toBeGreaterThan(t.entryCareless + 8);
      expect(t.advancedCareful).toBeGreaterThan(t.advancedCareless + 8);
      expect(t.entryCareful).toBeGreaterThanOrEqual(t.advancedCareful);
      expect(t.advancedCareful).toBeGreaterThan(35);
    });

  it('a hedge cancels the news, whichever way the pound moves', () => {
    for (let seed = 1; seed < 9; seed++) {
      const s = Rush.newRush(makeRng(seed), { level: 'advanced' });
      Rush.hedge(s);
      const before = Rush.value(s);
      s.i = Rush.NEWS_AT;
      Rush.applyNews(s);
      expect(s.newsDone).toBe(true);
      expect(Math.abs(s.newsResult)).toBeGreaterThan(50);
      expect(Rush.value(s)).toBeCloseTo(before, 5);
    }
  });
  it('the Bank of England news lands during the shift', () => {
    expect(Rush.NEWS_AT).toBeLessThan(Rush.TRAVELLERS);
  });
  it('the price paid counts the small print', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = Sale.newSale(makeRng(seed), 'advanced');
      for (const w of Sale.WISHES) expect(Math.min(...s.cards.filter((c) => c.wish === w.id).map(Sale.real))).toBeLessThan(w.usual * 0.8);
      const c = Sale.card(s)!;
      const cash = s.cash;
      Sale.buyNow(s);
      expect(cash - s.cash).toBe(Sale.real(c));
    }
  });
  it('the wise answer is worth more by year 15', () => {
    for (let seed = 1; seed < 15; seed++) {
      const s = Twins.newTwins(Twins.makeMarket(makeRng(seed)), 'advanced');
      while (!Twins.finished(s)) {
        for (const c of Twins.cardsFor(s)) {
          const wise = c.choices[0].wise ? 0 : 1;
          expect(Twins.WHY[c.id] && Twins.CALLS[c.id]).toBeTruthy();
          if (['fund', 'interestonly', 'boiler', 'slump'].includes(c.id)) expect(Twins.effect(s, c, wise)).toBeGreaterThan(0);
          Twins.answer(s, c, wise);
        }
        Twins.advanceYear(s);
      }
    }
  });
});
