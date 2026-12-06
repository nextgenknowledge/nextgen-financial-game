import { describe, expect, it } from 'vitest';
import { END_YEAR, PANICS, START_YEAR, decide, done, frontPages, getBackIn, liveYear, lossCause, machineScore, newMachine, panicFor, realCagr, takeaway, yearReturns } from '@/game/sims/timeMachine';

function play(mix: { stocks: number; bonds: number; cash: number }, panic: 'hold' | 'sell-and-wait' | 'sell-forever') {
  const s = newMachine(mix);
  let soldAt = 0;
  while (!done(s)) {
    if (panicFor(s.year)) { if (panic === 'hold') decide(s, true); else if (!s.inCash) { decide(s, false); soldAt = s.year; } }
    if (panic === 'sell-and-wait' && s.inCash && s.year - soldAt >= 4) getBackIn(s);
    liveYear(s);
  }
  return s;
}

describe('Market Time Machine', () => {
  it('has a stock return for every year and panics inside the range', () => {
    for (let y = START_YEAR; y <= END_YEAR; y++) expect(Number.isFinite(yearReturns(y).stocks)).toBe(true);
    for (const p of PANICS) expect(p.year).toBeGreaterThanOrEqual(START_YEAR);
  });

  it('all stocks held through everything grows about 6 to 7% a year after inflation', () => {
    const s = play({ stocks: 1, bonds: 0, cash: 0 }, 'hold');
    expect(realCagr(s)).toBeGreaterThan(0.055);
    expect(realCagr(s)).toBeLessThan(0.08);
    expect(machineScore(s)).toBeGreaterThan(90);
    expect(frontPages(s).length).toBe(11);
  });

  it('panic selling and cash-heavy mixes score lower, with a named cause', () => {
    const hold = machineScore(play({ stocks: 0.6, bonds: 0.4, cash: 0 }, 'hold'));
    const wait = play({ stocks: 0.6, bonds: 0.4, cash: 0 }, 'sell-and-wait');
    const never = play({ stocks: 1, bonds: 0, cash: 0 }, 'sell-forever');
    const cash = play({ stocks: 0, bonds: 0, cash: 1 }, 'hold');
    expect(machineScore(wait)).toBeLessThan(hold);
    expect(machineScore(never)).toBeLessThan(45);
    expect(lossCause(never)).toMatch(/sold in the 1929/);
    expect(machineScore(cash)).toBeLessThan(45);
    expect(lossCause(cash)).toMatch(/inflation/);
    expect(takeaway(never)).toMatch(/\$\d/);
  });
});
