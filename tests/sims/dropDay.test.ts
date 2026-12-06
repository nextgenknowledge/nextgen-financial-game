import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { DROPS, DROP_SECONDS, FAIR_PRICE, closeDrop, dropScore, launch, newStudio, profit, takeaway, tick, type DropPlan } from '@/game/sims/dropDay';

function play(seed: number, plan: (cash: number) => DropPlan) {
  const rng = makeRng(seed);
  const s = newStudio();
  while (s.drop < DROPS && !s.lost) {
    if (!launch(s, plan(s.cash))) break;
    for (let t = 0; t < DROP_SECONDS; t += 0.25) tick(s, 0.25, rng);
    closeDrop(s);
  }
  return s;
}

describe('Drop Day', () => {
  it('a sensible run at a fair price makes money', () => {
    let total = 0;
    for (let seed = 1; seed < 50; seed++) total += profit(play(seed, () => ({ fabric: 'premium', units: 70, price: FAIR_PRICE.premium })));
    expect(total / 49).toBeGreaterThan(1000);
  });

  it('making far too many at too high a price loses money', () => {
    let total = 0;
    for (let seed = 1; seed < 50; seed++) total += profit(play(seed, (cash) => ({ fabric: 'premium', units: Math.floor(cash / 16), price: 90 })));
    expect(total / 49).toBeLessThan(0);
  });

  it('scores stay in range and takeaways carry numbers', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = play(seed, (cash) => ({ fabric: seed % 2 ? 'basic' : 'premium', units: Math.min(150, Math.floor(cash / 16)), price: 20 + seed }));
      const sc = dropScore(s);
      expect(sc).toBeGreaterThanOrEqual(0);
      expect(sc).toBeLessThanOrEqual(100);
      expect(takeaway(s)).toMatch(/\d/);
    }
  });
});
