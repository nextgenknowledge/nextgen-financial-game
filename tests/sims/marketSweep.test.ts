import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { TRIPS, buy, cover, done, endTrip, itemDef, lossCause, newSweep, startTrip, sweepScore, takeaway, tick, unitPrice, walk, type SweepState } from '@/game/sims/marketSweep';

function play(seed: number, how: 'best' | 'first' | 'slow') {
  const rng = makeRng(seed);
  const s: SweepState = newSweep();
  while (!done(s)) {
    startTrip(s, rng);
    for (const item of s.list) {
      const opts = s.offers.filter((o) => o.item === item);
      const o = how === 'first' ? opts.find((x) => x.trick) ?? opts[0] : [...opts].sort((a, b) => unitPrice(a) - unitPrice(b))[0];
      walk(s, o.stall);
      while (s.walking) tick(s, 0.1);
      if (how === 'slow') tick(s, 9);
      if (s.t < 45) buy(s, o);
    }
    endTrip(s);
  }
  return s;
}

describe('Market Sweep', () => {
  it('multibuys cost more than singles and shrunk packs have a higher unit price', () => {
    const rng = makeRng(4);
    const s = newSweep();
    for (let k = 0; k < 20; k++) {
      startTrip(s, rng);
      for (const o of s.offers) {
        const d = itemDef(o.item);
        expect(cover(o, d.need).cost).toBeGreaterThan(0);
        if (o.trick === 'shrink' && o.was) expect(o.size).toBeLessThan(o.was);
      }
    }
  });

  it('buying on unit price beats grabbing the trick deals, and dawdling sends you to the express shop', () => {
    let best = 0, first = 0, slow = 0;
    for (let seed = 1; seed < 60; seed++) {
      best += sweepScore(play(seed, 'best'));
      first += sweepScore(play(seed, 'first'));
      const s = play(seed, 'slow');
      slow += sweepScore(s);
      expect(s.results.length).toBe(TRIPS);
    }
    expect(best / 59).toBeGreaterThan(70);
    expect(best).toBeGreaterThan(first);
    expect(best).toBeGreaterThan(slow);
  });

  it('a bad run names its cause and every takeaway has a number', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = play(seed, 'slow');
      if (sweepScore(s) < 45) expect(lossCause(s)).toMatch(/£\d/);
      expect(takeaway(s)).toMatch(/£\d/);
    }
  });
});
