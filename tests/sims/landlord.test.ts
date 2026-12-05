import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { MONTHS, accept, applicant, buyHome, endMonth, fixRepair, landlordScore, listings, monthlyPayment, newLandlord, roi, takeaway } from '@/game/sims/landlord';

function play(seed: number, opts: { down: number; picky: boolean; fix: boolean }) {
  const rng = makeRng(seed);
  const s = newLandlord();
  const l = listings(rng).sort((a, b) => a.wear - b.wear)[0];
  if (!buyHome(s, l, opts.down)) return s;
  let id = 0;
  while (s.month < MONTHS && !s.lost) {
    if (!s.tenant) {
      for (let k = 0; k < 3 && !s.tenant; k++) {
        const a = applicant(rng, l.rent, id++);
        if (!opts.picky || k === 2 || (a.score >= 680 && a.incomeRatio >= 3)) accept(s, a);
      }
    }
    if (opts.fix && s.repair) fixRepair(s);
    endMonth(s, rng);
  }
  return s;
}

describe('Landlord Life', () => {
  it('a 30-year mortgage payment is about right', () => {
    expect(monthlyPayment(200000)).toBeGreaterThan(1200);
    expect(monthlyPayment(200000)).toBeLessThan(1300);
  });

  it('careful landlords (good tenants, quick repairs) out-earn careless ones', () => {
    let good = 0;
    let bad = 0;
    for (let seed = 1; seed < 60; seed++) {
      good += landlordScore(play(seed, { down: 0.2, picky: true, fix: true }));
      bad += landlordScore(play(seed, { down: 0.2, picky: false, fix: false }));
    }
    expect(good).toBeGreaterThan(bad);
  });

  it('runs end with a score, a named cause on foreclosure, and a takeaway with numbers', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = play(seed, { down: 0.1, picky: false, fix: false });
      expect(landlordScore(s)).toBeGreaterThanOrEqual(0);
      if (s.lost) expect(s.lost.cause).toMatch(/Foreclosure/);
      expect(takeaway(s)).toMatch(/\$\d/);
      expect(Number.isFinite(roi(s))).toBe(true);
    }
  });
});

