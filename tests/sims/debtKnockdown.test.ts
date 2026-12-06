import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { aim, cost, decideSurprise, finished, knockScore, live, lossCause, newKnock, owed, setMinimumsOnly, takeaway, tick, type KnockState } from '@/game/sims/debtKnockdown';

export function playKnock(seed: number, how: 'avalanche' | 'snowball' | 'lowRate' | 'minimum' | 'payday') {
  const rng = makeRng(seed);
  const s: KnockState = newKnock(rng);
  if (how === 'minimum') setMinimumsOnly(s, true);
  let guard = 0;
  while (!finished(s) && guard++ < 100000) {
    if (s.pending) decideSurprise(s, s.pending.kind === 'want' ? how === 'minimum' : how === 'payday');
    const ds = live(s);
    if (ds.length && !(how === 'payday' && ds.some((d) => d.payday))) {
      const pick = how === 'snowball' ? [...ds].sort((a, b) => a.balance - b.balance)[0] : how === 'lowRate' ? [...ds].sort((a, b) => a.apr - b.apr)[0] : [...ds].sort((a, b) => b.apr - a.apr)[0];
      aim(s, pick.id);
    }
    tick(s, 0.1, rng);
  }
  return s;
}

describe('Debt Knockdown', () => {
  const avg = (how: Parameters<typeof playKnock>[1]) => {
    let t = 0;
    for (let seed = 1; seed <= 20; seed++) t += knockScore(playKnock(seed, how));
    return t / 20;
  };
  it('highest rate first wins, smallest first is close, minimums and payday loans lose', () => {
    const av = avg('avalanche');
    expect(av).toBeGreaterThan(85);
    expect(avg('snowball')).toBeGreaterThan(60);
    expect(avg('snowball')).toBeLessThanOrEqual(av);
    expect(avg('lowRate')).toBeLessThan(av - 15);
    expect(avg('minimum')).toBeLessThan(45);
    expect(avg('payday')).toBeLessThan(av - 15);
  });
  it('interest makes the tower grow when you pay only minimums', () => {
    const s = playKnock(2, 'minimum');
    expect(cost(s)).toBeGreaterThan(1500);
    expect(owed(s)).toBeGreaterThan(8000);
  });
  it('losses name a cause; takeaway has numbers', () => {
    for (const how of ['minimum', 'payday', 'lowRate'] as const) {
      const s = playKnock(3, how);
      if (knockScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\$\d/);
    }
  });
});
