/** Entry and Advanced versions of the city sims: reading the clues has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import * as L from '@/game/sims/loanDesk';
import * as E from '@/game/sims/earningsDesk';
import * as A from '@/game/sims/auctionRoom';
import * as V from '@/game/sims/ventureFund';
import * as S from '@/game/sims/stormDesk';

const N = 200;
const avg = (f: (seed: number) => number, n = N) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / n;
const show = (name: string, t: Record<string, number>) => {
  if (process.env.SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v * 100) / 100]))));
  return t;
};

describe('the loan desk on Entry', () => {
  const play = (seed: number, how: 'light' | 'blind' | 'all') => {
    const d = L.openDesk(0, makeRng(seed), [], 'entry');
    while (d.phase !== 'years') {
      if (how === 'light') {
        L.copy(d, 'pay');
        L.copy(d, 'debts');
        L.askThem(d, 'work');
        L.askThem(d, 'debt');
      }
      const k = L.rule(d, how === 'all' || L.light(d) !== 'red')!;
      expect(k.kind).not.toBe('walked');
      L.nextPerson(d);
    }
    return d;
  };
  it('checking papers and following the light beats lending to everyone', () => {
    const t = show('loan entry', { light: avg((i) => L.deskScore(play(i, 'light'))), blind: avg((i) => L.deskScore(play(i, 'blind'))), all: avg((i) => L.deskScore(play(i, 'all'))) });
    expect(t.light).toBeGreaterThan(75);
    expect(t.light).toBeGreaterThan(t.blind);
    expect(t.light).toBeGreaterThan(t.all + 8);
  });
  it('is shorter and calmer than Advanced', () => {
    const [e, a] = [L.openDesk(3, makeRng(1), [], 'entry'), L.openDesk(3, makeRng(1), [], 'advanced')];
    expect(e.people.length).toBeLessThan(a.people.length);
    expect(e.rank.slump).toBe(0);
    expect(a.rank.slump).toBeGreaterThan(0);
  });
});

describe('the earnings desk on Entry', () => {
  const play = (seed: number, pick: (c: E.Company) => number) => {
    const s = E.startDesk(0, makeRng(seed), [], 'entry');
    while (s.phase !== 'over') {
      E.setLeg(s, 'shares', pick(E.company(s)) * E.BOOK);
      E.releaseReport(s);
      E.ringBell(s);
      E.skipToClose(s);
      E.nextDay(s);
    }
    return s;
  };
  it('following the clues beats guessing, and the biggest bet cannot close the book in one day', () => {
    const t = show('desk entry', {
      clues: avg((i) => E.deskScore(play(i, (c) => E.leanDir(c) * 0.3))), small: avg((i) => E.deskScore(play(i, (c) => E.leanDir(c) * 0.12))),
      up: avg((i) => E.deskScore(play(i, () => 0.3))), against: avg((i) => E.deskScore(play(i, (c) => -E.leanDir(c) * 0.3))), closed: avg((i) => +play(i, (c) => -E.leanDir(c) * 0.3).closed),
    });
    expect(t.clues).toBeGreaterThan(55);
    expect(t.clues).toBeGreaterThan(t.up + 12);
    expect(t.up).toBeGreaterThan(t.against);
    expect(t.closed).toBeLessThan(0.15);
  });
  it('gives one clue for each line of the accounts, and one for the price', () => {
    const c = E.company(E.startDesk(0, makeRng(4), [], 'entry'));
    expect(E.clues(c)).toHaveLength(c.tells.length + 1);
  });
});

describe('the auction room on Entry', () => {
  const play = (seed: number, checks: boolean, over: number) => {
    const s = A.startRoom(0, makeRng(seed), [], 'entry');
    while (s.phase !== 'over') {
      if (checks) for (const id of A.CHECK_IDS) A.check(s, id);
      A.openLot(s);
      while (s.phase === 'auction') {
        if (A.canBid(s) && A.ask(s) <= A.myValue(s) * over) A.raise(s);
        else A.pass(s);
        A.stepRoom(s, 9);
      }
      A.nextLot(s);
    }
    return s;
  };
  it('checking and stopping at your number beats skipping checks or bidding past it', () => {
    const f = (c: boolean, o: number) => avg((i) => A.roomScore(play(i, c, o)));
    const t = show('auction entry', { careful: f(true, 1), blind: f(false, 1), keen: f(true, 1.5) });
    expect(t.careful).toBeGreaterThan(65);
    expect(t.careful).toBeGreaterThan(t.blind + 5);
    expect(t.careful).toBeGreaterThan(t.keen);
  });
  it('fills in the valuation from what the checks find', () => {
    for (let i = 1; i < 30; i++) {
      const s = A.startRoom(0, makeRng(i), [], 'entry');
      const before = A.myValue(s);
      const bad = A.CHECK_IDS.map((id) => A.check(s, id)!.bad).some(Boolean);
      if (bad) expect(A.myValue(s)).toBeLessThan(before);
      else expect(A.myValue(s)).toBe(before);
    }
  });
});

describe('seed street on Entry', () => {
  const play = (seed: number, how: 'light' | 'all') => {
    const s = V.startFund(0, makeRng(seed), [], 'entry');
    while (s.phase !== 'over') {
      for (const f of V.pitching(s)) {
        if (how === 'light') for (const a of ['unit', 'stay'] as const) V.question(s, f.id, a);
        if (how === 'all' || V.pitchLight(f) === 'green') V.fund(s, f.id, 1);
      }
      V.closeYear(s);
      while (s.queue.length) V.decide(s, s.queue[0].kind === 'raise' && s.firms[s.queue[0].id].grew > 0.65);
      V.nextYear(s);
    }
    return s;
  };
  it('backing the green lights beats backing everyone', () => {
    const t = show('street entry', { light: avg((i) => V.fundScore(play(i, 'light'))), all: avg((i) => V.fundScore(play(i, 'all'))) });
    expect(t.light).toBeGreaterThan(t.all + 3);
    expect(t.light).toBeGreaterThan(40);
  });
});

describe('the storm desk on Entry', () => {
  const play = (seed: number, how: 'picky' | 'all') => {
    const d = S.startStorm(0, makeRng(seed), [], 'entry');
    while (d.phase !== 'over') {
      for (const k of d.risks) if (how === 'all' || S.priceRatio(k, 'match') > 1.4) S.quote(d, k.port.id, 'match');
      // Too much risk for the regulator: drop ports until it fits
      while (!S.bookOf(d).allowed) S.quote(d, d.risks.find((k) => k.quote)!.port.id, 'match');
      S.bind(d);
      while (d.phase === 'sea') S.stepStorm(d, 1);
      S.nextSeason(d);
    }
    return d;
  };
  it('insuring only the well-paid ports beats insuring everyone', () => {
    const t = show('storm entry', { picky: avg((i) => S.stormScore(play(i, 'picky')), 60), all: avg((i) => S.stormScore(play(i, 'all')), 60) });
    expect(t.picky).toBeGreaterThan(t.all + 4);
    expect(t.picky).toBeGreaterThan(50);
  });
}, 60000);
