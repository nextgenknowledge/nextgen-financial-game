import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { END_AGE, decide, finished, futureScore, lifeDelta, lossCause, newFuture, rate, setRate, takeaway, tick, type FutureState } from '@/game/sims/futureYou';

export function playFuture(seed: number, how: 'smart' | 'squeeze' | 'low' | 'cashout' | 'late') {
  const rng = makeRng(seed);
  const s: FutureState = newFuture(rng);
  setRate(s, how === 'squeeze' ? 5 : how === 'low' ? 1 : how === 'late' ? 0 : 3);
  let guard = 0;
  while (!finished(s) && guard++ < 100000) {
    if (s.pending) {
      const k = s.pending.kind;
      if (how === 'cashout') decide(s, k === 'roth' || k === 'raise');
      else if (how === 'late') decide(s, k !== 'roth' && k !== 'raise');
      else decide(s, k !== 'want' && !(k === 'raise' && (how === 'low' || s.rateIx >= 4)));
    }
    if (how === 'late' && s.age >= 32 && s.rateIx === 0) setRate(s, 3);
    // A sensible player eases off when life gets tight and goes back up when it recovers
    if (how === 'smart') { if (s.life < 30 && s.rateIx > 2) setRate(s, s.rateIx - 1); else if (s.life > 60 && s.rateIx < 4) setRate(s, s.rateIx + 1); }
    tick(s, 0.1);
  }
  return s;
}

describe('Future You', () => {
  const avg = (how: Parameters<typeof playFuture>[1]) => {
    let t = 0;
    for (let seed = 1; seed <= 30; seed++) t += futureScore(playFuture(seed, how));
    return t / 30;
  };
  it('saving steadily from the start, with the match, beats starting late, cashing out or saving too little', () => {
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(75);
    expect(avg('low')).toBeLessThan(45);
    expect(avg('cashout')).toBeLessThan(smart);
    expect(avg('late')).toBeLessThan(smart - 15);
  });
  it('squeezing too hard burns you out', () => {
    expect(lifeDelta(0.2)).toBeLessThan(0);
    const s = playFuture(3, 'squeeze');
    expect(s.age).toBe(END_AGE);
    expect(rate(s)).toBeGreaterThanOrEqual(0);
  });
  it('the twin who starts at 32 ends with less than a steady early saver', () => {
    const s = playFuture(4, 'smart');
    expect(s.twin).toBeLessThan(s.balance);
  });
  it('losses name a cause; takeaway has numbers', () => {
    for (const how of ['low', 'cashout', 'late'] as const) {
      const s = playFuture(6, how);
      if (futureScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\$\d/);
    }
  });
});
