import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { allSavings, decideStorm, finished, gardenScore, lossCause, newGarden, payEmergency, plant, takeaway, tick, total, YEARS, type Bed, type GardenState } from '@/game/sims/moneyGarden';

export function playGarden(seed: number, how: 'smart' | 'safe' | 'panic' | 'idle' | 'allIndex') {
  const rng = makeRng(seed);
  const s: GardenState = newGarden(rng);
  let n = 0, guard = 0;
  while (!finished(s) && guard++ < 50000) {
    if (s.pending?.kind === 'storm') decideStorm(s, how === 'panic');
    if (s.pending?.kind === 'emergency') payEmergency(s, how === 'allIndex' ? 'index' : 'savings');
    if (s.seed && how !== 'idle') {
      const bed: Bed = how === 'safe' ? 'savings' : how === 'allIndex' || how === 'panic' ? 'index' : n++ % 4 === 0 ? 'savings' : 'index';
      plant(s, bed);
    }
    tick(s, 0.1, rng);
  }
  return s;
}

describe('Money Garden', () => {
  const avg = (how: Parameters<typeof playGarden>[1]) => {
    let t = 0;
    for (let seed = 1; seed <= 30; seed++) t += gardenScore(playGarden(seed, how));
    return t / 30;
  };
  it('a mix with an emergency cushion and patient index trees wins; panic and idling lose', () => {
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(75);
    expect(avg('safe')).toBeLessThan(45);
    expect(avg('panic')).toBeLessThan(smart);
    expect(avg('idle')).toBeLessThan(10);
  });
  it('the safe baseline is the 3% savings bed, and twenty years pass', () => {
    const s = playGarden(2, 'safe');
    expect(s.log.length).toBe(YEARS);
    expect(Math.abs(total(s) - allSavings())).toBeLessThan(9000);
  });
  it('losses name a cause and the takeaway has numbers', () => {
    for (const how of ['safe', 'panic', 'idle'] as const) {
      const s = playGarden(5, how);
      if (gardenScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\$\d/);
    }
  });
});
