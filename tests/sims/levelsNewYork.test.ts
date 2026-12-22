/** Entry and Advanced versions of New York's building games: careful play has to pay on both, and Entry has to be the kinder one. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import type { Difficulty } from '@/game/types';
import { easeScore } from '@/activities/world/feedback';
import * as Chair from '@/game/sims/investorChair';
import * as Feed from '@/game/sims/feedCheck';
import * as Time from '@/game/sims/timeMachine';
import * as League from '@/game/sims/fantasyLeague';
import * as Fund from '@/game/sims/fundManager';
import * as Floor from '@/game/sims/tradingFloor';

const N = 300;
const avg = (f: (seed: number) => number, n = N) => Array.from({ length: n }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / n;
const both = (name: string, play: (seed: number, level: Difficulty, careful: boolean) => number) => {
  const t = Object.fromEntries((['entry', 'advanced'] as Difficulty[]).flatMap((l) => [true, false].map((c) => [`${l}${c ? 'Careful' : 'Careless'}`, avg((s) => easeScore(play(s, l, c), l === 'entry'))]))) as Record<'entryCareful' | 'entryCareless' | 'advancedCareful' | 'advancedCareless', number>;
  if (process.env.SHOW) console.log(name, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
  return t;
};

const chair = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Chair.newChair(rng, { level });
  while (!Chair.pitchesOver(s)) {
    const p = Chair.pitch(s)!;
    if (s.cash < p.ask || (careful ? Chair.strengthLight(p) === 'bad' : s.deals.length >= 2)) Chair.pass(s);
    else if (Chair.offer(s, careful ? Chair.easyOffers(p)[1] : p.askPct).kind === 'counter') Chair.acceptCounter(s);
  }
  Chair.fastForward(s, rng);
  return Chair.chairScore(s);
};
/** Careful: spots most traps (nine in ten on Entry, where clues are pointed out; three in four on Advanced). */
const feed = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Feed.newFeed(rng, level);
  while (!Feed.over(s)) {
    const trap = Feed.isTrap(Feed.current(s)!.kind);
    const right = rng.next() < (level === 'entry' ? 0.9 : 0.75);
    if (careful ? trap !== right : rng.next() < 0.5) Feed.follow(s);
    else Feed.skip(s);
    Feed.due(s);
  }
  Feed.due(s, true);
  return Feed.feedScore(s);
};
const time = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Time.newMachine(careful ? { stocks: 0.8, bonds: 0.2, cash: 0 } : { stocks: 0.6, bonds: 0.3, cash: 0.1 }, { easy: level === 'entry', taxed: level === 'advanced' });
  while (!Time.done(s)) {
    if (Time.panicFor(s.year)) Time.decide(s, careful || rng.next() < 0.3);
    if (s.inCash && s.year - s.sold[s.sold.length - 1].year >= 3) Time.getBackIn(s);
    Time.liveYear(s);
  }
  return Time.machineScore(s);
};
const league = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = League.newLeague(rng, level);
  while (s.order.length) {
    const who = s.order[0];
    let id = who === 'you' ? League.autoPick(s) : League.botPick(s, who, rng);
    if (who === 'you' && careful) {
      const have = League.sectorsHeld(s, 'you');
      id = [...League.freeAgents(s)].sort((a, b) => have[a.sector] - have[b.sector] || Math.abs(a.lastYear) - Math.abs(b.lastYear))[0].id;
    }
    League.draft(s, who, id);
  }
  if (level === 'advanced' && !careful) League.nameCaptain(s, League.roster(s, 'you').sort((a, b) => b.lastYear - a.lastYear)[0].id);
  while (s.week < s.weeks) {
    League.playWeek(s, rng);
    if (!careful && s.week % 2 === 0) League.swap(s, 'you', League.roster(s, 'you').sort((a, b) => a.week - b.week)[0].id, League.freeAgents(s).sort((a, b) => b.week - a.week)[0].id);
  }
  return League.leagueScore(s);
};
const fund = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Fund.newFunds(rng, level);
  const mix = careful ? { ava: 0.9, okafor: 0.5, sam: 0.2, arts: 0.7 } : { ava: 0.6, okafor: 0.6, sam: 0.6, arts: 0.6 };
  s.funds = careful ? 'index' : 'active';
  for (const c of s.clients) Fund.setMix(s, c.def.id, mix[c.def.id]);
  while (s.q < Fund.QUARTERS) {
    Fund.quarter(s, rng);
    if (s.call) careful ? Fund.calm(s) : Fund.sellForThem(s);
  }
  return Fund.fundScore(s);
};
const floor = (seed: number, level: Difficulty, careful: boolean) => {
  const rng = makeRng(seed);
  const s = Floor.newFloor(rng, { level });
  if (careful) Floor.buyIndex(s);
  while (s.day < s.days) {
    for (let t = 0; t < Floor.TICKS_PER_DAY; t++) {
      if (t % 34 === 20) {
        const f = Floor.flash(s, rng);
        if (!careful) f.good ? Floor.buyStock(s, f.i, level === 'advanced') : Floor.sellAll(s);
      }
      Floor.tick(s, rng);
    }
    Floor.closeDay(s, rng);
  }
  return Floor.floorScore(s);
};

describe('New York games on Entry and Advanced', () => {
  for (const [name, play] of Object.entries({ chair, feed, time, league, fund, floor }))
    it(`${name}: careful play pays on both levels, and Entry is kinder`, () => {
      const t = both(name, play);
      expect(t.entryCareful).toBeGreaterThan(60);
      expect(t.entryCareful).toBeGreaterThan(t.entryCareless + 8);
      expect(t.advancedCareful).toBeGreaterThan(t.advancedCareless + 8);
      expect(t.entryCareful).toBeGreaterThanOrEqual(t.advancedCareful);
      expect(t.advancedCareful).toBeGreaterThan(35);
    });

  it('borrowing doubles a loss, and the broker steps in before the loan is at risk', () => {
    const s = Floor.newFloor(makeRng(4), { level: 'advanced' });
    Floor.buyStock(s, 0, true);
    const own = Floor.worth(s);
    s.stocks[0].price *= 0.95;
    expect(1 - Floor.worth(s) / own).toBeGreaterThan(0.09);
    s.stocks[0].price *= 0.8;
    Floor.tick(s, makeRng(1));
    expect(s.marginCalls).toBe(1);
    expect(s.hold.kind).toBe('cash');
    expect(Floor.worth(s)).toBeGreaterThan(0);
  });
  it('tax is only paid on gains, and only when you sell', () => {
    const s = Time.newMachine({ stocks: 1, bonds: 0, cash: 0 }, { taxed: true });
    Time.liveYear(s);
    const before = s.value;
    Time.decide(s, false);
    expect(before - s.value).toBeCloseTo((before - 1000) * Time.GAINS_TAX, 5);
    const paid = s.taxPaid;
    Time.getBackIn(s);
    Time.liveYear(s);
    Time.decide(s, false);
    expect(s.taxPaid).toBe(paid);
  });
  it('a captain holds 40% of the money and nothing is created or lost', () => {
    const rng = makeRng(2);
    const s = League.newLeague(rng, 'advanced');
    while (s.order.length) League.draft(s, s.order[0], s.order[0] === 'you' ? League.autoPick(s) : League.botPick(s, s.order[0], rng));
    const [c] = League.roster(s, 'you');
    League.nameCaptain(s, c.id);
    expect(League.value(s, 'you')).toBeCloseTo(10_000, 5);
    expect(League.team(s, 'you').holdings[c.id] * c.price).toBeCloseTo(4000, 5);
  });
});
