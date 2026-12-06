import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { BRANCH_COST, PER_STAFF, QUARTERS, becomeLlc, capacity, chooseSplit, demand, eventFor, finished, garageScore, hire, lossCause, newGarage, openBranch, ownPct, resolve, runQuarter, takeaway, yourWealth, type GarageState } from '@/game/sims/garageGlobal';

function play(seed: number, how: 'smart' | 'naive' | 'reckless') {
  const rng = makeRng(seed);
  const s: GarageState = newGarage();
  chooseSplit(s, how === 'smart' ? 'vest' : 'equal');
  if (how === 'smart') becomeLlc(s);
  while (!finished(s)) {
    const e = eventFor(s);
    if (e) resolve(s, e, how === 'reckless' ? true : e.id === 'investor' ? how === 'smart' : e.id === 'order' ? capacity(s) >= demand(s) + 600 : false);
    if (how !== 'naive') {
      while (capacity(s) < demand(s) * 1.05) hire(s);
      if (s.cash > BRANCH_COST + 25_000 && s.q < 11) openBranch(s);
      s.marketing = how === 'reckless' ? 2 : 1;
    }
    runQuarter(s, rng);
  }
  return s;
}

describe('Garage to Global', () => {
  it('a careful founder ends richer than one who never grows or one who takes every risk', () => {
    let smart = 0, naive = 0, reckless = 0;
    for (let seed = 1; seed < 40; seed++) {
      const s = play(seed, 'smart');
      expect(s.q).toBe(QUARTERS + 1);
      smart += garageScore(s);
      naive += garageScore(play(seed, 'naive'));
      reckless += garageScore(play(seed, 'reckless'));
    }
    console.log('scores', smart / 39, naive / 39, reckless / 39, [1, 2, 3].map((k) => ['smart', 'naive', 'reckless'].map((h) => Math.round(yourWealth(play(k, h as 'smart')) / 1000)).join('/')).join(' '));
    expect(smart / 39).toBeGreaterThan(80);
    expect(smart).toBeGreaterThan(naive);
    expect(smart).toBeGreaterThan(reckless);
  });

  it('the LLC protects personal savings from the lawsuit', () => {
    const a = newGarage(), b = newGarage();
    becomeLlc(b);
    a.cash = b.cash = 5000;
    a.q = b.q = 6;
    resolve(a, eventFor(a)!, false);
    resolve(b, eventFor(b)!, false);
    expect(a.personal).toBeLessThan(b.personal);
    expect(b.personal).toBe(40_000);
  });

  it('losses name a cause and every takeaway has a number', () => {
    for (let seed = 1; seed < 20; seed++)
      for (const how of ['naive', 'reckless'] as const) {
        const s = play(seed, how);
        if (garageScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/\d/);
        expect(ownPct(s)).toBeGreaterThan(0);
        expect(yourWealth(s)).toBeGreaterThanOrEqual(0);
      }
    expect(PER_STAFF).toBeGreaterThan(0);
  });
});
