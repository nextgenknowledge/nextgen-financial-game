import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { MONTHS, applicant, approve, bankScore, decline, endMonth, newBank, reserveRatio, takeaway, type BankState } from '@/game/sims/bank';

/** Run the bank: `ok` decides each application; two applications a week. */
function run(seed: number, ok: (s: BankState, a: ReturnType<typeof applicant>) => boolean, rates = { save: 0.02, loan: 0.1 }) {
  const rng = makeRng(seed);
  const s = newBank();
  s.saveRate = rates.save;
  s.loanRate = rates.loan;
  let id = 0;
  while (s.week < MONTHS && !s.lost) {
    for (let k = 0; k < 3; k++) {
      const a = applicant(rng, id++);
      if (ok(s, a)) approve(s, a);
      else decline(s);
    }
    endMonth(s, rng);
  }
  return s;
}

describe('Run the Bank', () => {
  it('lending everything to everyone ends in a bank run', () => {
    let runs = 0;
    for (let seed = 1; seed < 60; seed++) if (run(seed, () => true).lost) runs++;
    expect(runs).toBeGreaterThan(40);
  });

  it('careful lending with a cash reserve survives and makes money', () => {
    let ok = 0;
    let profit = 0;
    for (let seed = 1; seed < 60; seed++) {
      const s = run(seed, (b, a) => a.score >= 650 && a.dti <= 0.4 && reserveRatio(b) - a.amount / b.deposits > 0.2);
      if (!s.lost) ok++;
      profit += s.profit;
    }
    expect(ok).toBeGreaterThan(50);
    expect(profit / 59).toBeGreaterThan(20000);
  });

  it('never lending makes a loss: the bank still pays its savers', () => {
    const s = run(4, () => false);
    expect(s.profit).toBeLessThan(0);
  });

  it('scores and takeaways', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = run(seed, (b, a) => a.score > 600);
      const sc = bankScore(s);
      expect(sc).toBeGreaterThanOrEqual(0);
      expect(sc).toBeLessThanOrEqual(100);
      expect(takeaway(s)).toMatch(/\$\d/);
      if (s.lost) expect(s.lost.cause).toMatch(/month/);
    }
  });
});
