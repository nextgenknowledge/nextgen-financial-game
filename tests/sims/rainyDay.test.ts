import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { LANES, PLAYER_X, finished, lossCause, move, newRainy, rainyScore, takeaway, tick, type RainyState } from '@/game/sims/rainyDay';

/** A bot: look at what's coming in each lane soon and pick the best lane (coins good, wants bad). */
export function playRainy(seed: number, how: 'smart' | 'greedy' | 'still') {
  const rng = makeRng(seed);
  const s: RainyState = newRainy(rng);
  let guard = 0;
  while (!finished(s) && guard++ < 10000) {
    if (how !== 'still') {
      const soon = s.items.filter((x) => x.x > PLAYER_X && x.x < PLAYER_X + 0.35 && x.kind !== 'bill');
      const value = (lane: number) => soon.filter((x) => x.lane === lane).reduce((a, x) => a + (x.kind === 'coin' ? 1 : how === 'greedy' ? 0.5 : -3) / (x.x - PLAYER_X + 0.05), 0);
      let best = s.lane;
      for (let l = 0; l < LANES; l++) if (value(l) > value(best) + 0.01 && Math.abs(l - s.lane) <= 1) best = l;
      if (best !== s.lane) move(s, best > s.lane ? 1 : -1);
    }
    tick(s, 0.05, rng);
  }
  return s;
}

describe('Rainy Day Run', () => {
  const avg = (how: 'smart' | 'greedy' | 'still') => {
    let t = 0;
    for (let seed = 1; seed <= 25; seed++) t += rainyScore(playRainy(seed, how));
    return t / 25;
  };
  it('dodging wants and grabbing paychecks builds a fund that survives the storm', () => {
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(70);
    expect(avg('greedy')).toBeLessThan(smart - 10);
    expect(avg('still')).toBeLessThan(45);
  });
  it('losses name a cause; takeaway has numbers', () => {
    const s = playRainy(3, 'still');
    if (rainyScore(s) < 45) expect(lossCause(s)).toBeTruthy();
    expect(takeaway(s)).toMatch(/\$\d/);
  });
});
