import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { LANES, LINE, START_MONEY, defenderScore, finished, lossCause, newDefender, place, takeaway, tick, totalScams, type DefenderState } from '@/game/sims/scamDefender';

export function playDefender(seed: number, how: 'smart' | 'lazy' | 'slow') {
  const rng = makeRng(seed);
  const s: DefenderState = newDefender();
  if (how === 'lazy') { place(s, 0, 'login'); place(s, 1, 'sender'); place(s, 2, 'impostor'); }
  let guard = 0, react = 0;
  while (!finished(s) && guard++ < 6000) {
    tick(s, 0.1, rng);
    react -= 0.1;
    if (how === 'lazy' || react > 0) continue;
    // Defend each lane against the next scam that hasn't reached the line
    for (let lane = 0; lane < LANES.length; lane++) {
      const next = s.scams.filter((c) => c.lane === lane && c.pos < LINE && c.pos > (how === 'slow' ? 0.5 : 0.08)).sort((a, b) => b.pos - a.pos)[0];
      if (next) place(s, lane, next.kind);
    }
    react = how === 'slow' ? 1 : 0.4;
  }
  return s;
}

describe('Scam Defender', () => {
  it('reading each scam and switching defences beats setting them once', () => {
    let smart = 0, lazy = 0, slow = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const s = playDefender(seed, 'smart');
      expect(s.blocked + s.stolenCount).toBe(totalScams());
      smart += defenderScore(s);
      lazy += defenderScore(playDefender(seed, 'lazy'));
      slow += defenderScore(playDefender(seed, 'slow'));
    }
    expect(smart / N).toBeGreaterThan(65);
    expect(lazy / N).toBeLessThan(45);
    expect(smart).toBeGreaterThan(slow);
  });

  it('a run lasts two to four minutes', () => {
    const s = playDefender(3, 'smart');
    expect(s.t).toBeGreaterThan(120);
    expect(s.t).toBeLessThan(240);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = playDefender(seed, 'lazy');
      if (defenderScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\$\d/);
      expect(s.money).toBeLessThanOrEqual(START_MONEY);
    }
  });
});
