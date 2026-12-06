import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CARDS, GRANT, act, bestPossible, current, finished, impactScore, isMatched, lossCause, newImpact, takeaway, type ImpactState } from '@/game/sims/impactMission';

export function playImpact(seed: number, how: 'smart' | 'naive' | 'stingy' | 'trusting') {
  const s: ImpactState = newImpact(makeRng(seed));
  let guard = 0;
  while (!finished(s) && guard++ < 100) {
    const c = current(s)!;
    const left = CARDS - s.ix;
    if (how === 'naive') act(s, s.cash >= GRANT ? 'fund' : 'pass');
    else if (how === 'stingy') act(s, c.fake ? 'report' : 'pass');
    else if (c.fake) act(s, how === 'trusting' ? 'fund' : 'report');
    else {
      // Fund what helps many people; take the rest if cards are running out
      const good = c.people * (isMatched(s, c) ? 2 : 1) >= 30;
      const mustSpend = s.cash / GRANT >= left;
      act(s, s.cash >= GRANT && (good || mustSpend) ? 'fund' : 'pass');
    }
  }
  return s;
}

describe('Impact Mission', () => {
  const avg = (how: Parameters<typeof playImpact>[1]) => {
    let t = 0;
    for (let seed = 1; seed <= 30; seed++) t += impactScore(playImpact(seed, how));
    return t / 30;
  };
  it('spotting fakes and funding effective charities wins', () => {
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(80);
    expect(avg('naive')).toBeLessThan(45);
    expect(avg('stingy')).toBeLessThan(45);
    expect(avg('trusting')).toBeLessThan(smart - 25);
  });
  it('the best possible counts the top ten real charities', () => {
    const s = playImpact(2, 'smart');
    expect(bestPossible(s)).toBeGreaterThanOrEqual(s.helped);
  });
  it('losses name a cause; takeaway has numbers', () => {
    for (const how of ['naive', 'stingy'] as const) {
      const s = playImpact(4, how);
      if (impactScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\d/);
    }
  });
});
