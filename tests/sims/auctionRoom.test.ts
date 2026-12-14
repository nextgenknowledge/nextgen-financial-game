/** The Auction Room: homework has to beat guessing, and winning at any price has to hurt. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { AUCTION_RANKS, CHECK_IDS, FUND, HURDLE, avgComp, ask, bought, canBid, check, created, good, lotNow, myValue, nextLot, openLot, pass, raise, roomScore, startRoom, stepRoom, type Room } from '@/game/sims/auctionRoom';

interface Plan {
  study: boolean;
  /** Share of your own estimate you will pay. */
  upTo: number;
  turns: number;
}
function play(rank: number, seed: number, p: Plan): Room {
  const s = startRoom(rank, makeRng(seed));
  while (s.phase !== 'over') {
    const l = lotNow(s);
    s.view.turns = p.turns;
    if (p.study) {
      for (const id of CHECK_IDS) check(s, id);
      const [e, c, d] = l.findings;
      if (e.bad) s.view.ebitda = l.real;
      if (c.bad) s.view.multiple = avgComp(l) - 2.2;
      if (d.bad) s.view.extra = l.hidden;
    }
    const top = myValue(s) * p.upTo;
    openLot(s);
    for (let i = 0; i < 4000 && s.phase === 'auction'; i++) {
      if (s.holder !== -1 && ask(s) <= top && canBid(s)) raise(s);
      else if (s.holder !== -1 && ask(s) > top) pass(s);
      stepRoom(s, 0.25);
    }
    nextLot(s);
  }
  return s;
}

describe('the auction room', () => {
  const N = 250;
  const table = AUCTION_RANKS.map((rank, r) => {
    const of = (p: Plan) => {
      const runs = Array.from({ length: N }, (_, i) => play(r, i + 1, p));
      const avg = (f: (s: Room) => number) => runs.reduce((a, s) => a + f(s), 0) / N;
      return { score: Math.round(avg(roomScore)), made: +avg(created).toFixed(1), bought: +avg((s) => bought(s).length).toFixed(1), good: Math.round(avg((s) => (good(s) / s.deals.length) * 100)) };
    };
    const lev = rank.debt ? 3 : 0;
    const t = { student: of({ study: true, upTo: 1, turns: lev }), noDebt: of({ study: true, upTo: 1, turns: 0 }), lazy: of({ study: false, upTo: 0.95, turns: lev }), anyPrice: of({ study: false, upTo: 1.6, turns: lev }), timid: of({ study: true, upTo: 0.5, turns: 0 }) };
    if (process.env.SHOW) console.log(rank.name, JSON.stringify(t).replace(/},/g, '},\n  '));
    return t;
  });

  it('doing the homework beats skipping it, and both beat winning at any price', () => {
    for (const t of table) {
      expect(t.student.score).toBeGreaterThan(50);
      expect(t.student.score).toBeGreaterThan(t.lazy.score + 5);
      expect(t.lazy.score).toBeGreaterThan(t.anyPrice.score);
      expect(t.student.made).toBeGreaterThan(t.lazy.made + 2);
      expect(t.student.score).toBeGreaterThan(t.timid.score + 15);
    }
  });
  it('winning at any price loses money once the room gets crowded', () => {
    for (const t of table.slice(2)) expect(t.anyPrice.made).toBeLessThan(0);
  });
  it('careful buyers earn more with some debt', () => {
    for (const t of table.slice(1)) expect(t.student.made).toBeGreaterThan(t.noDebt.made);
  });
  it('never spends money the fund does not have', () => {
    for (let i = 1; i < 60; i++) {
      const s = play(3, i, { study: false, upTo: 3, turns: 0 });
      expect(s.cash).toBeGreaterThanOrEqual(-0.001);
      expect(s.cash).toBeLessThanOrEqual(FUND);
    }
  });
  it('sitting out a bad price counts as a good call', () => {
    const s = play(0, 5, { study: true, upTo: 0.01, turns: 0 });
    for (const d of s.deals) expect(d.good).toBe(d.irr <= HURDLE);
  });
});
