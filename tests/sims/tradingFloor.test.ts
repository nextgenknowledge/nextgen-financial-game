import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { DAYS, TICKS_PER_DAY, buyIndex, buyStock, closeDay, flash, floorScore, ghostWorth, lossCause, newFloor, sellAll, takeaway, tick, worth } from '@/game/sims/tradingFloor';

type Style = 'index' | 'chase' | 'cash' | 'flip';
function play(seed: number, style: Style) {
  const rng = makeRng(seed);
  const s = newFloor(rng);
  if (style === 'index') buyIndex(s);
  for (let d = 0; d < DAYS; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) {
      if (t % 34 === 20) {
        const f = flash(s, rng);
        if (style === 'chase') f.good ? buyStock(s, f.i) : sellAll(s);
      }
      if (style === 'flip' && t % 12 === 0) (s.hold.kind === 'cash' ? buyStock(s, rng.int(0, 2)) : sellAll(s));
      tick(s, rng);
    }
    closeDay(s, rng);
  }
  return s;
}

describe('Trading Floor Frenzy', () => {
  it('buying the index and holding matches the ghost (minus one fee)', () => {
    const s = play(3, 'index');
    expect(Math.abs(worth(s) - ghostWorth(s))).toBeLessThan(20);
    expect(floorScore(s)).toBeGreaterThanOrEqual(58);
  });

  it('on average, frantic trading trails the ghost', () => {
    let flip = 0, chase = 0, ghost = 0;
    for (let seed = 1; seed < 120; seed++) {
      const a = play(seed, 'flip'); flip += worth(a); ghost += ghostWorth(a);
      chase += worth(play(seed, 'chase'));
    }
    expect(flip).toBeLessThan(ghost);
    expect(chase).toBeLessThan(ghost);
  });

  it('every run has a score, a cause when it goes badly and a takeaway with numbers', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = play(seed, 'flip');
      const sc = floorScore(s);
      expect(sc).toBeGreaterThanOrEqual(0);
      if (sc < 45) expect(lossCause(s)).toMatch(/\$\d/);
      expect(takeaway(s)).toMatch(/\$\d/);
    }
  });
});
