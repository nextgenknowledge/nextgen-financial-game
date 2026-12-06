import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { ANGEL, CLEAN, MONTHS, TOUGH, decideBug, decideFunding, finished, hire, lossCause, newShip, runway, setFocus, shipScore, squash, takeaway, tick, yourStake, type ShipState } from '@/game/sims/shipIt';

export function playShip(seed: number, how: 'smart' | 'bloated' | 'tough' | 'vanity' | 'noBugs') {
  const rng = makeRng(seed);
  const s: ShipState = newShip();
  let guard = 0;
  while (!finished(s) && guard++ < 20000) {
    if (s.pending === 'bug') decideBug(s, how === 'bloated');
    if (s.pending === 'angel') decideFunding(s, ANGEL);
    if (s.pending === 'series') decideFunding(s, how === 'tough' ? TOUGH : CLEAN);
    if (how === 'bloated') while (hire(s));
    else if (s.month >= 2 && s.engineers < 4 && runway(s) > 4) hire(s);
    if (how === 'vanity' && s.launched) setFocus(s, !s.shipped.includes('video') ? 'video' : !s.shipped.includes('desktop') ? 'desktop' : 'dark');
    else if (s.launched && !s.shipped.includes('chat')) setFocus(s, 'chat');
    tick(s, 0.1, rng);
    if (how !== 'noBugs') for (const b of [...s.bugs]) if (b.age > 1) squash(s, b.id);
  }
  return s;
}

describe('Ship It', () => {
  it('a lean team that ships what matters and raises on fair terms does best', () => {
    const avg = (how: 'smart' | 'bloated' | 'tough' | 'vanity' | 'noBugs') => {
      let t = 0;
      for (let seed = 1; seed <= 30; seed++) t += shipScore(playShip(seed, how));
      return t / 30;
    };
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(65);
    expect(avg('bloated')).toBeLessThan(45);
    expect(avg('tough')).toBeLessThan(smart);
    expect(avg('vanity')).toBeLessThan(smart);
    expect(avg('noBugs')).toBeLessThan(smart);
  });

  it('runs twelve months and dilutes ownership with each round', () => {
    const s = playShip(4, 'smart');
    expect(s.log.length).toBe(MONTHS);
    expect(s.own).toBeCloseTo(100 * 0.85 * 0.75, 0);
    expect(yourStake(s)).toBeGreaterThan(0);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 15; seed++) {
      for (const how of ['bloated', 'tough', 'vanity', 'noBugs'] as const) {
        const s = playShip(seed, how);
        if (shipScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/\$\d/);
      }
    }
  });
});
