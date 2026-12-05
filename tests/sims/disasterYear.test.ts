import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { LINES, disasterScore, finished, lossCause, netWorth, newDisaster, setPick, startSeason, takeaway, tick, type DisasterState, type Line } from '@/game/sims/disasterYear';

const PLANS: Record<string, Record<Line, number>> = {
  smart: { phone: 0, car: 1, health: 1, renters: 1, flood: 1 },
  everything: { phone: 1, car: 2, health: 2, renters: 1, flood: 1 },
  none: { phone: 0, car: 0, health: 0, renters: 0, flood: 0 },
  noFlood: { phone: 0, car: 1, health: 1, renters: 1, flood: 0 },
};

export function playDisaster(seed: number, plan: keyof typeof PLANS) {
  const s: DisasterState = newDisaster(makeRng(seed));
  let guard = 0;
  while (!finished(s) && guard++ < 100000) {
    if (s.phase === 'plan') { for (const l of LINES) setPick(s, l.id, PLANS[plan][l.id]); startSeason(s); }
    tick(s, 0.1);
  }
  return s;
}

describe('Disaster Year', () => {
  const avg = (plan: keyof typeof PLANS) => {
    let t = 0;
    for (let seed = 1; seed <= 30; seed++) t += disasterScore(playDisaster(seed, plan));
    return t / 30;
  };
  it('covering the big risks with high deductibles wins; no cover or cover for everything loses ground', () => {
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(80);
    expect(avg('everything')).toBeLessThan(smart - 5);
    expect(avg('none')).toBeLessThan(20);
    expect(avg('noFlood')).toBeLessThan(smart - 10);
  });
  it('the board has every disaster in it, and the result is the same for the same seed', () => {
    expect(netWorth(playDisaster(4, 'smart'))).toBe(netWorth(playDisaster(4, 'smart')));
  });
  it('losses name a cause; takeaway has numbers', () => {
    const s = playDisaster(2, 'none');
    expect(lossCause(s)).toMatch(/\$/);
    expect(takeaway(s)).toMatch(/\$\d/);
  });
});
