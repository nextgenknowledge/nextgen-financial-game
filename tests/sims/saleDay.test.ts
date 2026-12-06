import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { WISHES, answerTill, buyNow, card, cardsOver, lossCause, newSale, openTill, payLater, saleScore, settle, skip, takeaway, tillOver, type SaleState } from '@/game/sims/saleDay';

function play(seed: number, how: 'smart' | 'impulse' | 'later') {
  const s: SaleState = newSale(makeRng(seed));
  const bestOf = (w: string) => Math.min(...s.cards.filter((c) => c.wish === w).map((c) => c.now));
  while (!cardsOver(s)) {
    const c = card(s)!;
    if (how === 'smart') {
      if (c.wish && s.got[c.wish] === undefined && c.now <= bestOf(c.wish)) buyNow(s);
      else skip(s);
    } else if (how === 'impulse') {
      if (c.now < c.was * 0.6 || (c.wish && s.got[c.wish] === undefined)) (buyNow(s) === 'ok') || skip(s);
      else skip(s);
    } else {
      if (c.payLater && payLater(s) === 'ok') continue;
      skip(s);
    }
  }
  openTill(s);
  while (!tillOver(s)) answerTill(s, how !== 'smart');
  return { s, b: settle(s) };
}

describe('Sale Day Mayhem', () => {
  it('every list item has a real deal, and the plan fits the budget', () => {
    for (let seed = 1; seed < 40; seed++) {
      const { s, b } = play(seed, 'smart');
      for (const w of WISHES) expect(s.got[w.id]).toBeLessThan(w.usual * 0.8);
      expect(b.saved).toBe(b.best);
      expect(saleScore(b)).toBe(100);
    }
  });

  it('impulse buying and pay-later sprees score worse and name a cause', () => {
    for (let seed = 1; seed < 40; seed++) {
      const smart = saleScore(play(seed, 'smart').b);
      for (const how of ['impulse', 'later'] as const) {
        const { s, b } = play(seed, how);
        expect(saleScore(b)).toBeLessThan(smart);
        if (saleScore(b) < 45) expect(lossCause(s, b)).toBeTruthy();
        expect(takeaway(s, b)).toMatch(/£\d/);
      }
    }
  });
});
