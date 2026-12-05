import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { acceptCounter, chairScore, fastForward, fundMultiple, lossCause, newChair, offer, pass, pitch, pitchesOver, takeaway, valuation } from '@/game/sims/investorChair';

function play(seed: number, how: 'fair' | 'lowball' | 'none' | 'overpay' | 'one') {
  const rng = makeRng(seed);
  const s = newChair(rng);
  let n = 0;
  while (!pitchesOver(s)) {
    const p = pitch(s)!;
    if (how === 'none' || (how === 'one' && n > 0)) { pass(s); continue; }
    if (how === 'one' && p.growth < 15) { pass(s); continue; }
    if (s.cash < p.ask) { pass(s); continue; }
    const pct = how === 'overpay' ? Math.max(1, Math.round(p.askPct * 0.7)) : how === 'lowball' ? p.askPct * 4 : Math.round(p.askPct * 1.25);
    const r = offer(s, pct);
    if (r.kind === 'counter') acceptCounter(s);
    if (r.kind === 'accepted' || r.kind === 'counter') n++;
  }
  fastForward(s, rng);
  return s;
}

describe("The Investor's Chair", () => {
  it('a fair haggle closes most deals; a huge lowball makes founders walk', () => {
    const fair = play(2, 'fair'), low = play(2, 'lowball');
    expect(fair.deals.length).toBeGreaterThanOrEqual(4);
    expect(low.walked).toBeGreaterThan(fair.walked);
    expect(valuation(10000, 10)).toBe(100000);
  });

  it('spreading fair bets beats overpaying, one bet and sitting out, on average', () => {
    let fair = 0, over = 0, one = 0, none = 0;
    for (let seed = 1; seed < 200; seed++) {
      fair += chairScore(play(seed, 'fair'));
      over += chairScore(play(seed, 'overpay'));
      one += chairScore(play(seed, 'one'));
      none += chairScore(play(seed, 'none'));
    }
    expect(fair).toBeGreaterThan(over);
    expect(fair).toBeGreaterThan(one);
    expect(fair).toBeGreaterThan(none);
    expect(fair / 199).toBeGreaterThan(50);
  });

  it('every run has a fund multiple, a cause when bad and a takeaway', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = play(seed, seed % 2 ? 'one' : 'overpay');
      expect(Number.isFinite(fundMultiple(s))).toBe(true);
      if (chairScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\d/);
    }
  });
});
