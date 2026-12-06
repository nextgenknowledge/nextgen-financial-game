import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { ROUNDS, conveyorScore, finished, lossCause, newConveyor, rightBin, sort, takeaway, tick, totalItems, type Bin, type ConveyorState } from '@/game/sims/conveyorChaos';

export function playConveyor(seed: number, how: 'smart' | 'allNeed' | 'miser' | 'slow') {
  const rng = makeRng(seed);
  const s: ConveyorState = newConveyor(rng);
  let guard = 0, wait = 0;
  while (!finished(s) && guard++ < 6000) {
    tick(s, 0.1, rng);
    wait -= 0.1;
    if (wait > 0 || !s.belt.length) continue;
    const front = [...s.belt].sort((a, b) => b.pos - a.pos)[0];
    if (how === 'slow' && front.pos < 0.85) continue;
    const bin: Bin = how === 'allNeed' ? 'need' : how === 'miser' ? 'save' : rightBin(s, front);
    sort(s, bin);
    wait = how === 'slow' ? 0.1 : 1.2;
  }
  return s;
}

describe('Conveyor Chaos', () => {
  it('needs first and wants within the fun budget beats buying everything or saving everything', () => {
    let smart = 0, allNeed = 0, miser = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = playConveyor(seed, 'smart');
      expect(s.results.length).toBe(ROUNDS);
      expect(s.results.every((r) => r.saved >= r.target)).toBe(true);
      smart += conveyorScore(s);
      allNeed += conveyorScore(playConveyor(seed, 'allNeed'));
      miser += conveyorScore(playConveyor(seed, 'miser'));
    }
    expect(smart / 30).toBeGreaterThan(95);
    expect(allNeed / 30).toBeLessThan(45);
    expect(miser / 30).toBeLessThan(80);
  });

  it('every item counts once', () => {
    const s = playConveyor(4, 'smart');
    expect(s.results.reduce((a, r) => a + r.right + r.wrong, 0)).toBe(totalItems());
  });

  it('a run lasts two to four minutes', () => {
    const rng = makeRng(2);
    const s = newConveyor(rng);
    let t = 0;
    while (!finished(s)) {
      tick(s, 0.1, rng);
      t += 0.1;
      if (s.belt.length && s.belt[0].pos > 0.3) sort(s, rightBin(s, s.belt[0]), s.belt[0].id);
    }
    expect(t).toBeGreaterThan(110);
    expect(t).toBeLessThan(240);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 15; seed++) {
      for (const how of ['allNeed', 'miser', 'slow'] as const) {
        const s = playConveyor(seed, how);
        if (conveyorScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/\$\d/);
      }
    }
  });
});
