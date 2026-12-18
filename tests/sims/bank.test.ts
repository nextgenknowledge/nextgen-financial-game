import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { APPS_PER_MONTH, MONTHS, applicant, approve, bankScore, decline, endMonth, newBank, reserveRatio, resolveSituation, situationFor, takeaway, type BankState, type SituationId } from '@/game/sims/bank';

/** Run the bank for its year: `ok` decides each application, `pick` each big decision. */
const wise = (id: SituationId) => id !== 'big-deposit' && id !== 'sell-loans';
function run(seed: number, ok: (s: BankState, a: ReturnType<typeof applicant>) => boolean, rates = { save: 0.02, loan: 0.1 }, pick: (id: SituationId) => boolean = wise) {
  const rng = makeRng(seed);
  const s = newBank();
  s.saveRate = rates.save;
  s.loanRate = rates.loan;
  let id = 0;
  while (s.week < MONTHS && !s.lost) {
    for (let k = 0; k < APPS_PER_MONTH; k++) {
      const a = applicant(rng, id++);
      if (ok(s, a)) approve(s, a);
      else decline(s);
    }
    endMonth(s, rng);
    const sit = situationFor(s);
    if (sit) resolveSituation(s, sit.id, pick(sit.id));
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
    expect(profit / 59).toBeGreaterThan(8000);
  });

  it('never lending scores far below careful lending: the bank still pays its savers', () => {
    let none = 0;
    let careful = 0;
    for (let seed = 1; seed < 40; seed++) {
      none += bankScore(run(seed, () => false));
      careful += bankScore(run(seed, (b, a) => a.score >= 650 && a.dti <= 0.4 && reserveRatio(b) - a.amount / b.deposits > 0.2));
    }
    expect(careful).toBeGreaterThan(none * 1.6);
  });

  it('a short year: twelve months, four big decisions that each change the books', () => {
    expect(MONTHS).toBe(12);
    const seen = new Set<string>();
    for (let seed = 1; seed < 20; seed++) {
      const rng = makeRng(seed);
      const s = newBank();
      let id = 0;
      while (s.week < MONTHS && !s.lost) {
        for (let k = 0; k < APPS_PER_MONTH; k++) {
          const a = applicant(rng, id++);
          if (a.score > 680) approve(s, a);
        }
        endMonth(s, rng);
        const sit = situationFor(s);
        if (!sit) continue;
        seen.add(sit.id);
        expect(sit.text).not.toMatch(/\u2014/);
        const before = JSON.stringify([s.vault, s.profit, s.loans.map((l) => l.rate), s.deposits]);
        resolveSituation(s, sit.id, true);
        if (sit.no) expect(JSON.stringify([s.vault, s.profit, s.loans.map((l) => l.rate), s.deposits])).not.toBe(before);
      }
    }
    expect([...seen].sort()).toEqual(['big-deposit', 'examiner', 'late-borrower', 'sell-loans']);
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
