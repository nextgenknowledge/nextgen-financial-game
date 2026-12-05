import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { BOXES, STD_DEDUCTION, CUSTOMERS, decideLoan, decideMissing, drop, finished, lossCause, newTax, paper, refund, takeaway, taxScore, tick, type TaxState } from '@/game/sims/taxDayRush';

export function playTax(seed: number, how: 'smart' | 'sloppy' | 'slow') {
  const rng = makeRng(seed);
  const s: TaxState = newTax(rng);
  const per = how === 'slow' ? 6 : how === 'sloppy' ? 2.5 : 2.6;
  let wait = per, guard = 0;
  while (!finished(s) && guard++ < 10000) {
    tick(s, 0.1);
    if (s.pending === 'missing') decideMissing(s, how !== 'sloppy');
    if (s.pending === 'loan') decideLoan(s, how === 'sloppy');
    const p = paper(s);
    if (!p) continue;
    wait -= 0.1;
    if (wait > 0) continue;
    wait = per;
    const box = how === 'sloppy' && rng.chance(0.35) ? rng.pick(BOXES).id : p.box;
    drop(s, box);
  }
  return s;
}

describe('Tax Day Rush', () => {
  it('the refund follows the standard deduction and brackets', () => {
    expect(refund({ wages: 6000, withheld: 400, side: 0, interest: 0, expense: 0 })).toBe(400);
    expect(refund({ wages: STD_DEDUCTION + 1000, withheld: 0, side: 0, interest: 0, expense: 0 })).toBe(-100);
    // $1,000 of side-hustle income alone: self-employment tax only
    expect(refund({ wages: 0, withheld: 0, side: 1000, interest: 0, expense: 0 })).toBe(-141);
  });

  it('careful, quick sorting beats careless or slow sorting', () => {
    let smart = 0, sloppy = 0, slow = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const s = playTax(seed, 'smart');
      expect(s.filed.length).toBe(CUSTOMERS);
      expect(s.t).toBeGreaterThan(100);
      smart += taxScore(s);
      sloppy += taxScore(playTax(seed, 'sloppy'));
      slow += taxScore(playTax(seed, 'slow'));
    }
    expect(smart / N).toBeGreaterThan(85);
    expect(sloppy / N).toBeLessThan(smart / N - 15);
    expect(slow).toBeLessThan(smart);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 20; seed++) {
      for (const how of ['sloppy', 'slow'] as const) {
        const s = playTax(seed, how);
        if (taxScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/\$\d/);
      }
    }
  });
});
