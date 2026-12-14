/** Earnings Desk: the research has to pay, size has to matter, and nothing may be a free lunch. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { BOOK, DESK_RANKS, FIRMS, bookNow, company, dayPnl, dcf, deskScore, exposure, impliedGrowth, makeCompany, nextDay, optionPrice, releaseReport, returnPct, ringBell, setLeg, skipToClose, startDesk, stepDesk, type Company, type Desk } from '@/game/sims/earningsDesk';

/** What a student could work out from the screen alone: accounts against expectations. */
const view = (c: Company) => (c.tells.reduce((a, t) => a + t.x, 0) / c.tells.length) * 0.75 - ((impliedGrowth(c) - c.growth) / 0.055) * 0.5;
type Plan = { before: (s: Desk, v: number) => void; live?: (s: Desk) => void };
function play(rank: number, seed: number, p: Plan): Desk {
  const s = startDesk(rank, makeRng(seed));
  while (s.phase !== 'over') {
    p.before(s, view(company(s)));
    releaseReport(s);
    if (s.phase === 'report') {
      ringBell(s);
      p.live?.(s);
      skipToClose(s);
    }
    nextDay(s);
  }
  return s;
}
const size = (s: Desk, risk: number) => Math.min(BOOK, (BOOK * risk) / company(s).implied);
const hedge = (s: Desk) => s.rank.hedge && setLeg(s, 'hedge', bookNow(s).shares * company(s).firm.beta);
const drift = (s: Desk) => {
  const r = company(s).report;
  const d = (r.guide === 'raised' ? 1 : r.guide === 'cut' ? -1 : 0) - (r.oneOff ? 1 : 0);
  setLeg(s, 'shares', Math.sign(d) * size(s, 0.02));
  hedge(s);
};
const PLANS: Record<string, Plan> = {
  student: { before: (s, v) => (setLeg(s, 'shares', Math.max(-1, Math.min(1, v)) * size(s, 0.02)), hedge(s)), live: drift },
  researchOnly: { before: (s, v) => (setLeg(s, 'shares', Math.max(-1, Math.min(1, v)) * size(s, 0.02)), hedge(s)) },
  allIn: { before: (s, v) => setLeg(s, 'shares', Math.sign(v) * BOOK) },
  coin: { before: (s) => setLeg(s, 'shares', (s.rng.chance(0.5) ? 1 : -1) * size(s, 0.02)) },
  alwaysLong: { before: (s) => setLeg(s, 'shares', BOOK * 0.5) },
  straddle: { before: (s) => (setLeg(s, 'calls', BOOK * 0.02), setLeg(s, 'puts', BOOK * 0.02)) },
  options: { before: (s, v) => (Math.abs(v) > 0.5 ? setLeg(s, v > 0 ? 'calls' : 'puts', BOOK * 0.02) : 0) },
};
const N = 300;

describe('earnings desk', () => {
  const table = DESK_RANKS.map((_, r) =>
    Object.fromEntries(Object.entries(PLANS).map(([k, p]) => {
      const runs = Array.from({ length: N }, (_, i) => play(r, i + 1, p));
      const avg = (f: (s: Desk) => number) => runs.reduce((a, s) => a + f(s), 0) / N;
      return [k, { score: Math.round(avg(deskScore)), ret: +avg(returnPct).toFixed(2), closed: Math.round(avg((s) => (s.closed ? 100 : 0))), winDays: Math.round(avg((s) => (s.results.filter((d) => d.pnl > 0).length / s.results.length) * 100)) }];
    })),
  );
  if (process.env.SHOW) table.forEach((t, r) => console.log(DESK_RANKS[r].name, JSON.stringify(t).replace(/},/g, '},\n  ')));

  it('research beats guessing at every rank', () => {
    for (const t of table) {
      expect(t.student.score).toBeGreaterThan(60);
      expect(t.student.score).toBeGreaterThan(t.coin.score + 20);
      expect(t.student.ret).toBeGreaterThan(t.researchOnly.ret);
      expect(Math.abs(t.coin.ret)).toBeLessThan(0.8);
      expect(Math.abs(t.alwaysLong.ret)).toBeLessThan(1.5);
    }
  });
  it('betting everything gets the book closed far more often than sizing', () => {
    for (const t of table) {
      expect(t.student.closed).toBeLessThan(5);
      expect(t.allIn.closed).toBeGreaterThan(t.student.closed + 4);
      expect(t.student.score).toBeGreaterThan(t.allIn.score);
    }
  });
  it('options are fair: buying both sides every time does not pay', () => {
    for (const t of table.slice(1)) {
      expect(t.straddle.ret).toBeLessThan(0.5);
      expect(t.options.ret).toBeGreaterThan(0);
    }
  });
  it('the reverse DCF recovers the growth behind a price', () => {
    for (let i = 0; i < 40; i++) {
      const c = makeCompany(FIRMS[i % FIRMS.length], DESK_RANKS[2], makeRng(i + 1));
      expect(dcf(c, impliedGrowth(c))).toBeCloseTo(c.price, 1);
      expect(c.price).toBeGreaterThan(4);
      expect(c.price).toBeLessThan(900);
      for (const r of c.rows) expect(r.values.every(Number.isFinite)).toBe(true);
    }
  });
  it('options obey put-call parity and never go negative', () => {
    for (const s of [60, 90, 100, 112, 160]) {
      const o = optionPrice(s, 100, 0.08);
      expect(o.call - o.put).toBeCloseTo(s - 100, 4);
      expect(Math.min(o.call, o.put)).toBeGreaterThanOrEqual(-1e-4);
    }
  });
  it('a beta hedge takes the market out', () => {
    const s = startDesk(3, makeRng(4));
    setLeg(s, 'shares', 4_000_000);
    setLeg(s, 'hedge', 4_000_000 * company(s).firm.beta);
    expect(Math.abs(exposure(s).beta)).toBeLessThan(1);
  });
  it('where the money came from adds up to the day', () => {
    const s = startDesk(3, makeRng(8));
    setLeg(s, 'shares', 2_000_000);
    setLeg(s, 'puts', 150_000);
    setLeg(s, 'hedge', 1_000_000);
    releaseReport(s);
    ringBell(s);
    for (let i = 0; i < 400 && s.phase === 'live'; i++) stepDesk(s, 0.2);
    const r = s.results[0];
    expect(Object.values(r.by).reduce((a, b) => a + b, 0)).toBeCloseTo(r.pnl, 0);
    expect(dayPnl(s)).toBeCloseTo(r.pnl, 0);
  });
});
