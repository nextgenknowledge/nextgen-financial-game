import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { BUYOUT, DAYS, STAND_COST, buyFranchise, buyRival, canBuyout, canFranchise, closeDay, dayOver, fairPrice, finished, forecastCustomers, lemonScore, lossCause, newLemonade, openDay, openStand, pourSour, rivalOpen, sellSour, setCups, takeaway, tick, type LemonState } from '@/game/sims/lemonadeEmpire';

export function playLemon(seed: number, how: 'smart' | 'lazy' | 'greedy') {
  const rng = makeRng(seed);
  const s: LemonState = newLemonade(rng);
  let guard = 0;
  while (!finished(s) && guard++ < 100) {
    if (how === 'smart') {
      s.recipe = 'fresh';
      if (canBuyout(s) && s.cash > BUYOUT + 600) buyRival(s);
      if (canFranchise(s) && s.cash > 1800) buyFranchise(s);
      while (s.day < 8 && s.stands < 4 && openStand(s));
      s.price = Math.round(fairPrice(s));
      setCups(s, forecastCustomers(s) * 1.1);
    } else if (how === 'lazy') {
      s.price = 10;
      setCups(s, 40);
    } else {
      s.recipe = 'watery';
      s.price = 14;
      setCups(s, 200);
    }
    openDay(s);
    if (s.sourPending) (how === 'smart' ? pourSour(s) : sellSour(s));
    let g = 0;
    while (!dayOver(s) && g++ < 1000) tick(s, 0.1);
    closeDay(s);
  }
  return s;
}

describe('Lemonade to Empire', () => {
  it('reading the forecast and growing beats staying small or cutting corners', () => {
    let smart = 0, lazy = 0, greedy = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const s = playLemon(seed, 'smart');
      expect(s.log.length).toBe(DAYS);
      smart += lemonScore(s);
      lazy += lemonScore(playLemon(seed, 'lazy'));
      greedy += lemonScore(playLemon(seed, 'greedy'));
    }
    expect(smart / N).toBeGreaterThan(65);
    expect(lazy / N).toBeLessThan(45);
    expect(greedy / N).toBeLessThan(45);
  });

  it('the rival chain opens mid-game and can be bought out', () => {
    const s = playLemon(5, 'smart');
    expect(s.boughtRival || rivalOpen(s)).toBe(true);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 20; seed++) {
      for (const how of ['lazy', 'greedy'] as const) {
        const s = playLemon(seed, how);
        if (lemonScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/HK\$\d/);
      }
    }
  });
});

describe('Lemonade to Empire cash flow', () => {
  it('running out of cash ends the run with a named cause', () => {
    const rng = makeRng(9);
    const s = newLemonade(rng);
    s.price = 30;
    while (!finished(s)) {
      setCups(s, 200);
      openDay(s);
      if (s.sourPending) sellSour(s);
      while (!dayOver(s)) tick(s, 0.1);
      closeDay(s);
    }
    expect(s.broke).toBe(true);
    expect(lossCause(s)).toMatch(/ran out of cash/);
  });
});
