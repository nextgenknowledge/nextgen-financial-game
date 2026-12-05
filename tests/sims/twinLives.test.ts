import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { YEARS, advanceYear, answer, cardsFor, finished, lossCause, makeMarket, netWorth, newTwins, takeaway, twinScore, wisePlay, type TwinState } from '@/game/sims/twinLives';

function play(seed: number, how: 'wise' | 'foolish' | 'random') {
  const rng = makeRng(seed);
  const s: TwinState = newTwins(makeMarket(rng));
  let cards = 0;
  while (!finished(s)) {
    for (const c of cardsFor(s)) {
      cards++;
      const wiseK = c.choices[0].wise ? 0 : 1;
      answer(s, c, how === 'wise' ? wiseK : how === 'foolish' ? (1 - wiseK as 0 | 1) : rng.chance(0.5) ? 0 : 1);
    }
    advanceYear(s);
  }
  return { s, cards };
}

describe('Twin Lives', () => {
  it('wise play scores 100, has thirteen decisions and both twins end up ahead of where they started', () => {
    let rWins = 0;
    for (let seed = 1; seed < 60; seed++) {
      const { s, cards } = play(seed, 'wise');
      expect(cards).toBe(13);
      expect(twinScore(s)).toBe(100);
      expect(netWorth(s.renter)).toBeGreaterThan(35_000);
      expect(netWorth(s.buyer)).toBeGreaterThan(35_000);
      if (netWorth(s.renter) > netWorth(s.buyer)) rWins++;
      expect(s.year).toBe(YEARS + 1);
    }
    // Neither path should always win
    expect(rWins).toBeGreaterThan(3);
    expect(rWins).toBeLessThan(56);
    console.log('renter wins', rWins, 'of 59');
  });

  it('foolish choices score low and name a cause', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { s } = play(seed, 'foolish');
      expect(twinScore(s)).toBeLessThan(45);
      expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/£\d/);
      const r = play(seed, 'random').s;
      expect(twinScore(r)).toBeLessThanOrEqual(100);
      expect(netWorth(wisePlay(s.market).renter)).toBeGreaterThan(netWorth(s.renter));
    }
  });
});
