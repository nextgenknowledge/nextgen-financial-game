/** Harbour Tower: the rules, and developers of different skill and nerve to prove the loan is a real choice. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CRANE_RANKS, DRAW, EQUITY, FALL, LAND, canDraw, canDrop, canFix, canRepay, choose, craneScore, draw, drop, dscr, failing, fix, floorCost, irr, loadX, loanRate, ltv, netWorth, noiNow, newsSoon, nextQuarter, npv, on, repay, sell, startCrane, stepCrane, topX, wobble, type Crane, type Use } from '@/game/sims/harbourTower';

const DT = 1 / 60;
interface Plan {
  err: number;
  /** Most loan-to-value it will take on. */
  cap: number;
  use: (s: Crane) => Use;
  hedge?: boolean;
  careful?: boolean;
}
function play(rank: number, seed: number, p: Plan): Crane {
  const s = startCrane(rank, makeRng(seed));
  const r = makeRng(seed + 99);
  let aim = (r.next() - 0.5) * 2 * p.err;
  for (let i = 0; i < 60 * 900 && s.phase !== 'end'; i++) {
    if (s.phase === 'swing') {
      if (p.hedge && canFix(s) && s.debt > 0) fix(s);
      if (p.careful !== false && s.debt && (s.breach || failing(s) || ltv(s) > p.cap + 0.08) && canRepay(s)) repay(s);
      choose(s, p.use(s));
      if (!canDrop(s)) {
        const after = (s.debt + DRAW) / (s.debt / Math.max(0.01, ltv(s)) || LAND);
        if (canDraw(s) && after <= p.cap && (p.careful === false || ((s.season < 2 || noiNow(s) / ((s.debt + DRAW) * loanRate(s)) > 1.4) && !failing(s)))) draw(s);
        else nextQuarter(s);
      } else if (p.careful !== false && wobble(s) > 0.85) sell(s);
      else if (Math.abs(loadX(s) - topX({ ...s, t: s.t + FALL }) - aim) < 0.08) {
        drop(s);
        aim = (r.next() - 0.5) * 2 * p.err;
      }
    }
    stepCrane(s, DT);
  }
  return s;
}
const homes = () => 'homes' as Use;
/** Reads the forecast: steady homes late, offices early, hotels when travel is strong. */
const mixed = (s: Crane): Use => {
  const soon = newsSoon(s)?.kind;
  const left = s.rank.quarters - s.season;
  if (s.rank.uses.includes('hotel') && (on(s, 'travel') || soon === 'travel' || !on(s, 'slump'))) return s.floors.length % 2 ? 'hotel' : left > 4 && soon !== 'glut' && !on(s, 'glut') ? 'offices' : 'homes';
  return left > 4 && soon !== 'glut' && !on(s, 'glut') ? 'offices' : 'homes';
};

describe('harbour tower', () => {
  for (const [r, rank] of CRANE_RANKS.entries())
    it(`${rank.name}: skill and judgment pay, and too much debt loses towers`, () => {
      const of = (p: Plan) => {
        const runs = Array.from({ length: 40 }, (_, i) => play(r, i + 1, p));
        const avg = (f: (s: Crane) => number) => Math.round(runs.reduce((a, s) => a + f(s), 0) / runs.length);
        return { score: avg(craneScore), npv: avg(npv), irr: avg((s) => irr(s.proceeds, s.season) * 100), floors: avg((s) => s.floors.length), lost: avg((s) => (s.ending === 'opened' ? 0 : 100)), secs: avg((s) => s.t) };
      };
      const t = {
        expert: of({ err: 0.35, cap: 0.5, use: mixed, hedge: true }), plain: of({ err: 0.35, cap: 0.5, use: homes, hedge: true }), noDebt: of({ err: 0.35, cap: 0, use: mixed }), maxDebt: of({ err: 0.35, cap: 0.62, use: mixed, careful: false }),
        ok: of({ err: 1, cap: 0.5, use: mixed, hedge: true }), sloppy: of({ err: 2.2, cap: 0.5, use: homes }),
      };
      if (process.env.SHOW) console.log(rank.name, JSON.stringify(t).replace(/},/g, '},\n  '));
      expect(t.expert.score).toBeGreaterThan(70);
      expect(t.expert.score).toBeGreaterThan(t.noDebt.score + 10);
      expect(t.expert.score).toBeGreaterThan(t.ok.score);
      expect(t.ok.score).toBeGreaterThan(t.sloppy.score);
      expect(t.maxDebt.lost).toBeGreaterThanOrEqual(t.expert.lost);
      if (r >= 2) expect(t.maxDebt.lost).toBeGreaterThan(t.expert.lost);
    });

  it('only lands a floor when you can pay for it', () => {
    const s = startCrane(0, makeRng(1));
    s.cash = 10;
    expect(drop(s)?.tone).toBe('no');
    expect(s.phase).toBe('swing');
  });
  it('borrowing changes nothing today and costs interest tomorrow', () => {
    const s = startCrane(0, makeRng(1));
    const before = netWorth(s);
    draw(s);
    expect(netWorth(s)).toBeCloseTo(before, 6);
    const cash = s.cash;
    nextQuarter(s);
    expect(s.cash).toBeLessThan(cash);
    repay(s);
    expect(s.debt).toBe(0);
    expect(dscr(s)).toBe(99);
  });
  it('a broken covenant stops new loans, and a second one takes the tower', () => {
    const s = startCrane(0, makeRng(1));
    s.debt = 9000;
    s.cash = 20;
    expect(nextQuarter(s)?.tone).toBe('bad');
    expect(canDraw(s)).toBe(false);
    nextQuarter(s);
    expect(s.ending).toBe('bank');
    expect(craneScore(s)).toBeLessThanOrEqual(20);
  });
  it('a fixed rate ignores the market', () => {
    const s = startCrane(2, makeRng(3));
    s.news = [{ kind: 'rates', from: 1, to: 99, odds: 1, happens: true }];
    draw(s);
    fix(s);
    const was = s.fixed!;
    nextQuarter(s);
    expect(on(s, 'rates')).toBe(true);
    expect(s.fixed).toBe(was);
  });
  it('the return maths holds: doubling in two years is about 41% a year', () => expect(irr(EQUITY * 2, 8)).toBeCloseTo(0.414, 3));
  it('time never runs out while you aim', () => {
    const s = startCrane(3, makeRng(2));
    for (let i = 0; i < 60 * 120; i++) stepCrane(s, DT);
    expect(s.season).toBe(0);
    expect(floorCost(s)).toBeGreaterThan(2000);
  });
});
