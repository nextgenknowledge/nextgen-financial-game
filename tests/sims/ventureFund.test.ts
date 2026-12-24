/** Seed Street: good questions and following winners have to beat trusting the pitch deck. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { ASK_IDS, FUND, FUND_RANKS, GREAT_FUND, luckyFund, answer, backed, burnMultiple, closeYear, decide, fund, fundScore, ltvCac, multiple, nextYear, payout, pitching, question, retention, startFund, winners, type Startup, type Street } from '@/game/sims/ventureFund';

interface Plan {
  pick: 'ask' | 'deck' | 'all' | 'one' | 'none';
  cheque: number;
  follow: 'winners' | 'all' | 'never';
  sell: boolean;
}
const known = (f: Startup) => {
  let v = (f.shown - 1.2) * 0.15;
  if (f.asked.includes('unit')) v += Math.log(ltvCac(f) / 2.4) * 1.5;
  if (f.asked.includes('stay')) v += (retention(f) - 102) / 16;
  if (f.asked.includes('burn')) v += (1.6 - burnMultiple(f)) * 0.3;
  return v;
};
function play(rank: number, seed: number, p: Plan): Street {
  const s = startFund(rank, makeRng(seed));
  while (s.phase !== 'over') {
    const c = pitching(s);
    if (p.pick === 'ask') {
      for (const a of ['unit', 'stay', 'burn'] as const) for (const f of [...c].sort((x, y) => known(y) - known(x))) question(s, f.id, a);
      for (const f of c) if (known(f) > 0.25) fund(s, f.id, known(f) > 1.2 ? 2 : p.cheque);
    } else if (p.pick === 'deck') for (const f of c) (f.shown > 1.3 ? fund(s, f.id, p.cheque) : 0);
    else if (p.pick === 'all') for (const f of c) fund(s, f.id, p.cheque);
    else if (p.pick === 'one' && c.length && !backed(s).length) fund(s, c.reduce((a, f) => (f.shown > a.shown ? f : a)).id, 2);
    closeYear(s);
    while (s.queue.length) {
      const d = s.queue[0];
      const f = s.firms[d.id];
      decide(s, d.kind === 'offer' ? p.sell || (f.grew < 0.4 && d.price > f.value * 0.95) : p.follow === 'all' || (p.follow === 'winners' && f.grew > 0.65 && !d.down));
    }
    nextYear(s);
  }
  return s;
}

describe('seed street', () => {
  const N = 400;
  const table = FUND_RANKS.map((rank, r) => {
    const of = (p: Plan) => {
      const runs = Array.from({ length: N }, (_, i) => play(r, i + 1, p));
      const avg = (f: (s: Street) => number) => runs.reduce((a, s) => a + f(s), 0) / N;
      return { score: Math.round(avg(fundScore)), x: +avg(multiple).toFixed(2), n: +avg((s) => backed(s).length).toFixed(1), win: +avg(winners).toFixed(2), dead: +avg((s) => backed(s).filter((f) => f.status === 'dead').length).toFixed(1) };
    };
    const t = {
      student: of({ pick: 'ask', cheque: 1, follow: 'winners', sell: false }),
      noFollow: of({ pick: 'ask', cheque: 1, follow: 'never', sell: false }),
      seller: of({ pick: 'ask', cheque: 1, follow: 'winners', sell: true }),
      deck: of({ pick: 'deck', cheque: 2, follow: 'winners', sell: false }),
      spray: of({ pick: 'all', cheque: 1, follow: 'all', sell: false }),
      one: of({ pick: 'one', cheque: 2, follow: 'winners', sell: false }),
      none: of({ pick: 'none', cheque: 1, follow: 'never', sell: false }),
    };
    if (process.env.SHOW) console.log(rank.name, JSON.stringify(t).replace(/},/g, '},\n  '));
    return t;
  });

  it('asking about the numbers beats trusting the deck or backing everyone', () => {
    for (const t of table) {
      expect(t.student.score).toBeGreaterThan(55);
      expect(t.student.score).toBeGreaterThan(t.deck.score + 5);
      expect(t.student.score).toBeGreaterThan(t.spray.score + 5);
      expect(t.student.score).toBeGreaterThan(t.one.score + 10);
      expect(t.none.score).toBeLessThan(40);
    }
  });
  it('following winners pays, and selling every winner early costs', () => {
    for (const t of table) {
      expect(t.student.x).toBeGreaterThan(t.noFollow.x);
      expect(t.student.x).toBeGreaterThan(t.seller.x);
    }
  });
  it('keeps the cash straight', () => {
    for (let i = 1; i < 80; i++) {
      const s = play(i % 4, i, { pick: 'all', cheque: 2, follow: 'all', sell: i % 2 === 0 });
      expect(s.cash).toBeGreaterThanOrEqual(-1e-6);
      expect(s.cash).toBeCloseTo(FUND - s.firms.reduce((a, f) => a + f.paid - f.back, 0), 5);
    }
  });
  it('pays your money back first when a company sells low, and never more than the price', () => {
    const s = startFund(0, makeRng(4));
    fund(s, 0, 2);
    const f = s.firms[0];
    expect(payout(f, 5)).toBe(2);
    expect(payout(f, 1)).toBeLessThanOrEqual(1);
    expect(payout(f, 1000)).toBeCloseTo(f.own * 1000);
    for (const a of ASK_IDS) expect(answer(f, a).text.length).toBeGreaterThan(10);
  });

  it('a great return always earns a star, even a lucky one, but not all three', () => {
    let lucky = 0;
    for (let i = 1; i <= 300; i++) {
      const s = play(0, i, { pick: 'all', cheque: 1, follow: 'all', sell: false });
      if (multiple(s) < GREAT_FUND) continue;
      expect(fundScore(s)).toBeGreaterThanOrEqual(40);
      if (!luckyFund(s)) continue;
      lucky++;
      expect(fundScore(s)).toBeLessThan(85);
    }
    expect(lucky).toBeGreaterThan(0);
  });
});
