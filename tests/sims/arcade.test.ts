import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CLAW, clawEV, clawScore, grab, newClaw, newRunner, runnerScore, smashScore, spawnMsg, stepRunner } from '@/game/sims/arcade';

describe('Coin Arcade cabinets', () => {
  it('Scam Smash mixes scams and real messages, and smashing real ones costs points', () => {
    const rng = makeRng(1);
    const msgs = Array.from({ length: 200 }, (_, i) => spawnMsg(rng, i, i % 9, 10));
    const scams = msgs.filter((m) => m.scam).length;
    expect(scams).toBeGreaterThan(80);
    expect(scams).toBeLessThan(150);
    expect(smashScore({ smashed: 15, mistakes: 0, missed: 0 })).toBeGreaterThan(smashScore({ smashed: 15, mistakes: 4, missed: 0 }));
  });

  it('Compound Runner: the pot grows on top of the coins you grab', () => {
    const rng = makeRng(3);
    const s = newRunner();
    let id = 0;
    for (let t = 0; t < 60; t += 0.05) {
      // Always step into the lane of the nearest coin, away from shops
      const next = s.things.filter((x) => x.y < 0.9).sort((a, b) => b.y - a.y)[0];
      if (next) s.lane = next.kind === 'coin' ? next.lane : (next.lane + 1) % 3;
      stepRunner(s, 0.05, rng, () => id++);
    }
    expect(s.growth).toBeGreaterThan(0);
    expect(s.pot).toBeGreaterThan(s.saved - s.spent);
    expect(runnerScore(s)).toBeGreaterThan(20);
  });

  it('Claw of Odds loses money on average: stopping early keeps the most', () => {
    expect(clawEV()).toBeLessThan(0);
    let all = 0;
    let none = 0;
    for (let seed = 1; seed < 200; seed++) {
      const rng = makeRng(seed);
      const s = newClaw();
      while (s.tokens > 0 && s.grabs < 40) grab(s, 1, rng);
      all += clawScore(s);
      none += clawScore(newClaw());
    }
    expect(none).toBeGreaterThan(all);
    expect(CLAW.winRate * CLAW.prizeTokens).toBeLessThan(1);
  });
});
