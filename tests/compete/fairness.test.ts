import { describe, expect, it } from 'vitest';
import { printReport, simulate } from '../../tools/compete/simulate';

// The full test is `npx tsx tools/compete/simulate.ts`; this is a quick version of it.
// SHOW=1 prints the table.
describe('competition fairness', () => {
  it('lets news readers win with 10 tries each, link readers ahead of direct traders', () => {
    const r = simulate(3, 10, 10, 5);
    if (process.env.SHOW) printReport('10 tries each', r);
    expect(r.wins.link + r.wins.direct).toBeGreaterThanOrEqual(0.8);
    expect(r.median.link).toBeGreaterThan(r.median.direct);
    expect(r.median.direct).toBeGreaterThan(0);
    // The fee stops random clicking from paying off
    expect(r.median.random).toBeLessThan(-0.05);
  }, 120_000);
});
