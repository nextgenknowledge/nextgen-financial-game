import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { BATCH, NIGHTS, buyBatch, closeNight, finished, forecastCustomers, lossCause, newRush, nightOver, openNight, profit, rushScore, serve, takeaway, tick, tonight, type RushState } from '@/game/sims/nightRush';

function play(seed: number, how: 'smart' | 'overbuy' | 'cheap') {
  const rng = makeRng(seed);
  const s: RushState = newRush(rng);
  while (!finished(s)) {
    s.price = how === 'cheap' ? 9 : tonight(s).crowd === 'festival' ? 22 : tonight(s).rival ? 16 : 18;
    const want = how === 'overbuy' ? 60 : Math.min(forecastCustomers(s), 40);
    buyBatch(s, Math.max(1, Math.round(want / BATCH)));
    openNight(s);
    let guard = 0;
    while (!nightOver(s) && guard++ < 2000) {
      tick(s, 0.1, rng);
      serve(s);
    }
    closeNight(s);
  }
  return s;
}

describe('Night Market Rush', () => {
  it('reading the forecast and pricing for the crowd beats overbuying and underpricing', () => {
    let smart = 0, over = 0, cheap = 0;
    for (let seed = 1; seed < 50; seed++) {
      const s = play(seed, 'smart');
      expect(s.log.length).toBe(NIGHTS);
      smart += rushScore(s);
      over += rushScore(play(seed, 'overbuy'));
      cheap += rushScore(play(seed, 'cheap'));
      expect(profit(s)).toBeGreaterThan(0);
    }
    expect(smart / 49).toBeGreaterThan(65);
    expect(smart).toBeGreaterThan(over);
    expect(smart).toBeGreaterThan(cheap);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 25; seed++)
      for (const how of ['overbuy', 'cheap'] as const) {
        const s = play(seed, how);
        if (rushScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/HK\$\d/);
      }
  });
});
