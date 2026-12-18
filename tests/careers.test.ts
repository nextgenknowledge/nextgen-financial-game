import { describe, expect, it } from 'vitest';
import { createWorld } from '@/game/world';
import { makeRng } from '@/game/rng';
import { servedKey, JOB_BY_ID } from '@/game/cityJobs';
import { ACTIVITY_BY_ID } from '@/game/activities';
import { DESK_RANKS, setLeg, startDesk } from '@/game/sims/earningsDesk';
import { EDGES, UNLOCKS, bankEdge, edgesFor, hasEdge, takeEdges, unlocksAt, unlocksFor } from '@/game/careers';
import { DAYS, EARNINGS_DAY, TICKS_PER_DAY, buyStock, closeDay, newFloor, takeaway, tick } from '@/game/sims/tradingFloor';
import { GROWTH_ROUNDS, PITCHES, fastForward, newChair, type ChairState } from '@/game/sims/investorChair';

const world = () => createWorld({ name: 'Career', nickname: 'Fin', difficulty: 'entry', seed: 5 });

describe('City careers: New York', () => {
  it('every edge and unlock points at a real building game and city sim in the same city', () => {
    for (const e of [...EDGES.map((e) => ({ activity: e.from, sim: e.sim })), ...UNLOCKS]) {
      const act = ACTIVITY_BY_ID.get(e.activity);
      const sim = JOB_BY_ID.get(e.sim);
      expect(act, e.activity).toBeTruthy();
      expect(sim, e.sim).toBeTruthy();
      expect(act!.city).toBe(sim!.city);
    }
  });

  it('player-facing text has no dashes or emojis', () => {
    for (const t of [...EDGES.flatMap((e) => [e.name, e.earn, e.does]), ...UNLOCKS.flatMap((u) => [u.name, u.does])]) {
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it('an edge is banked once and spent by the next season', () => {
    const w = world();
    expect(edgesFor(w, 'earnings-desk')).toEqual([]);
    expect(bankEdge(w, 'floor-contacts')).toBe(true);
    expect(bankEdge(w, 'floor-contacts')).toBe(false);
    bankEdge(w, 'analyst-network');
    expect(takeEdges(w, 'earnings-desk').sort()).toEqual(['analyst-network', 'floor-contacts']);
    expect(hasEdge(w, 'floor-contacts')).toBe(false);
    expect(takeEdges(w, 'earnings-desk')).toEqual([]);
  });

  it('ranks on the Earnings Desk open the harder building games', () => {
    const w = world();
    expect(unlocksFor(w, 'trading-floor')).toEqual([]);
    w.progress.stats[servedKey('earnings-desk')] = DESK_RANKS[1].at;
    expect(unlocksFor(w, 'trading-floor').map((u) => u.name)).toEqual(['Earnings day']);
    expect(unlocksFor(w, 'investor-chair')).toEqual([]);
    w.progress.stats[servedKey('earnings-desk')] = DESK_RANKS[2].at;
    expect(unlocksFor(w, 'investor-chair').map((u) => u.name)).toEqual(['Growth rounds']);
    expect(unlocksAt('earnings-desk', 1)).toHaveLength(1);
    expect(unlocksAt('earnings-desk', 3)).toHaveLength(0);
  });

  it('Floor contacts halves what the same trade costs on the desk', () => {
    const cost = (edges: string[]) => {
      const s = startDesk(1, makeRng(9), edges);
      setLeg(s, 'shares', 1_000_000);
      setLeg(s, 'calls', 50_000);
      return -s.by.costs;
    };
    expect(cost(['floor-contacts'])).toBeCloseTo(cost([]) / 2, 6);
  });
});

describe('Trading Floor earnings day', () => {
  const run = (seed: number, hold: boolean) => {
    const rng = makeRng(seed);
    const s = newFloor(rng, { earnings: true });
    for (let d = 0; d < DAYS; d++) {
      for (let t = 0; t < TICKS_PER_DAY; t++) {
        if (hold && d === EARNINGS_DAY && t === 1) buyStock(s, s.earnings!.i);
        tick(s, rng);
      }
      if (d < DAYS - 1) closeDay(s, rng);
    }
    return s;
  };

  it('is off unless unlocked', () => {
    expect(newFloor(makeRng(1)).earnings).toBeNull();
  });

  it('the report lands once, on Wednesday, on a stock that is not the hype stock', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = run(seed, false);
      expect(s.earnings!.done).toBe(true);
      expect(s.earnings!.i).not.toBe(s.hypeStock);
      expect(Math.abs(s.earnings!.gap)).toBeGreaterThanOrEqual(0.07);
      expect(s.news.some((n) => n.i === s.earnings!.i && /reports/.test(n.text))).toBe(true);
    }
  });

  it('remembers whether you held through it, and the takeaway says so', () => {
    const held = run(4, true);
    expect(held.earnings!.held).toBe(true);
    expect(takeaway(held)).toMatch(/held it through/);
    expect(run(4, false).earnings!.held).toBe(false);
  });
});

describe("Investor's Chair growth rounds", () => {
  it('turn the last founders into bigger, steadier companies', () => {
    const s = newChair(makeRng(2), { growth: true });
    const growth = s.startups.filter((k) => k.stage === 'growth');
    expect(growth).toHaveLength(GROWTH_ROUNDS);
    expect(s.startups.slice(-GROWTH_ROUNDS).every((k) => k.stage === 'growth')).toBe(true);
    for (const k of growth) expect(k.ask).toBeGreaterThanOrEqual(40_000);
    expect(newChair(makeRng(2)).startups.every((k) => k.stage === 'seed')).toBe(true);
    expect(s.startups).toHaveLength(PITCHES);
  });

  it('fail less often than seed rounds and never return a seed-sized jackpot', () => {
    let seedFails = 0;
    let growthFails = 0;
    let topGrowth = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = newChair(makeRng(seed), { growth: true });
      const deal = (k: ChairState['startups'][number]) => ({ startup: k, amount: k.ask, pct: Math.round((k.ask / k.fair) * 100) || 1 });
      s.deals = [deal(s.startups[0]), deal(s.startups[PITCHES - 1])];
      fastForward(s, makeRng(seed * 31));
      if ((s.deals[0].multiple ?? 0) === 0) seedFails++;
      if ((s.deals[1].multiple ?? 0) === 0) growthFails++;
      topGrowth = Math.max(topGrowth, s.deals[1].multiple ?? 0);
    }
    expect(growthFails).toBeLessThan(seedFails / 2);
    expect(topGrowth).toBeLessThan(12);
  });
});
