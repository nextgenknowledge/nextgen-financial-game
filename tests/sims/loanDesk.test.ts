/** The Loan Desk: reading the papers and pricing for risk has to beat trusting the form or one price for all. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { FUNDING, LOAN_RANKS, RATE_MAX, RATE_MIN, askThem, best, chance, copy, deskScore, estimate, expected, lent, nextPerson, now, openDesk, payment, profit, rule, soundCalls, type Desk } from '@/game/sims/loanDesk';

type Plan = 'student' | 'trusting' | 'flat' | 'dear' | 'nobody' | 'cheap';
function play(rank: number, seed: number, p: Plan): Desk {
  const d = openDesk(rank, makeRng(seed));
  while (d.phase !== 'years') {
    if (p === 'student') {
      copy(d, 'pay');
      copy(d, 'debts');
      askThem(d, 'work');
      askThem(d, 'plan');
    }
    if (p === 'student' || p === 'trusting') {
      // The lowest rate that is worth it on the worksheet, plus a margin
      let pick: number | null = null;
      for (let r = RATE_MIN; r <= 0.21; r += 0.005) {
        d.sheet.rate = r;
        if (expected(now(d), r, estimate(d)) > 0) {
          pick = r;
          break;
        }
      }
      d.sheet.rate = (pick ?? 0.2) + 0.03;
      rule(d, pick !== null);
    } else {
      d.sheet.rate = { flat: 0.11, dear: 0.2, nobody: 0.1, cheap: 0.05 }[p];
      rule(d, p !== 'nobody');
    }
    nextPerson(d);
  }
  return d;
}

describe('the loan desk', () => {
  const N = 300;
  const table = LOAN_RANKS.map((rank, r) => {
    const of = (p: Plan) => {
      const runs = Array.from({ length: N }, (_, i) => play(r, i + 1, p));
      const avg = (f: (d: Desk) => number) => runs.reduce((a, d) => a + f(d), 0) / N;
      return { score: Math.round(avg(deskScore)), profit: Math.round(avg(profit)), lent: +avg((d) => lent(d).length).toFixed(1), sound: +avg(soundCalls).toFixed(1), bad: +avg((d) => lent(d).filter((k) => k.failed).length).toFixed(1) };
    };
    const t = { student: of('student'), trusting: of('trusting'), flat: of('flat'), dear: of('dear'), cheap: of('cheap'), nobody: of('nobody') };
    if (process.env.SHOW) console.log(rank.name, JSON.stringify(t).replace(/},/g, '},\n  '));
    return t;
  });

  it('checking the papers beats trusting the form, and both beat one price for all', () => {
    for (const t of table) {
      expect(t.student.score).toBeGreaterThan(65);
      expect(t.student.score).toBeGreaterThan(t.trusting.score + 4);
      for (const other of [t.flat, t.dear, t.cheap, t.nobody]) expect(t.student.score).toBeGreaterThan(other.score + 12);
      expect(t.student.profit).toBeGreaterThan(t.flat.profit);
    }
  });
  it('some loans go bad even when every choice was sound', () => {
    for (const t of table) expect(t.student.bad).toBeGreaterThan(0.15);
  });
  it('works out payments and risk the right way round', () => {
    expect(payment(10000, 0.12)).toBeCloseTo(222.44, 1);
    const d = openDesk(0, makeRng(5));
    for (const b of d.people) {
      expect(chance(b, 0.2)).toBeGreaterThan(chance(b, 0.05));
      expect(chance(b, 0.1, { debts: b.debts + 500 })).toBeGreaterThan(chance(b, 0.1));
      expect(expected(b, FUNDING, 0.1)).toBeLessThan(0);
      expect(best(b).worth).toBeGreaterThanOrEqual(0);
      expect(b.limit).toBeLessThanOrEqual(RATE_MAX);
    }
  });
});
