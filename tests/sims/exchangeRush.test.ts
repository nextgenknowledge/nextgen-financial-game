import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { QUOTES, bankBuy, bankSell, bestQuote, dayProfit, drift, finished, lossCause, newRush, newsSoon, quote, rushScore, takeaway, traveller, type RushState } from '@/game/sims/exchangeRush';

function play(seed: number, how: 'smart' | 'greedy' | 'cheap' | 'hoard') {
  const rng = makeRng(seed);
  const s: RushState = newRush(rng);
  while (!finished(s)) {
    const t = traveller(s)!;
    if (how === 'smart') {
      if (newsSoon(s) && s.newsMove > 0) while (s.eur > 1500 && bankSell(s));
      if (s.eur < 900) bankBuy(s);
    }
    if (how === 'hoard' && s.i < 3) for (let k = 0; k < 2; k++) bankBuy(s);
    quote(s, how === 'smart' || how === 'hoard' ? bestQuote(t) : how === 'greedy' ? QUOTES[3] : QUOTES[0]);
    drift(s, rng);
  }
  return s;
}

describe('Exchange Booth Rush', () => {
  it('reading each traveller beats one-size quotes', () => {
    let smart = 0, greedy = 0, cheap = 0;
    for (let seed = 1; seed < 50; seed++) {
      const a = play(seed, 'smart');
      smart += rushScore(a);
      greedy += rushScore(play(seed, 'greedy'));
      cheap += rushScore(play(seed, 'cheap'));
      expect(dayProfit(a)).toBeGreaterThan(0);
    }
    expect(smart / 49).toBeGreaterThan(75);
    expect(smart).toBeGreaterThan(greedy);
    expect(smart).toBeGreaterThan(cheap);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 30; seed++) {
      for (const how of ['greedy', 'cheap', 'hoard'] as const) {
        const s = play(seed, how);
        if (rushScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/€\d/);
      }
    }
  });
});
