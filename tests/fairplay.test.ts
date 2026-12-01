import { describe, expect, it } from 'vitest';
import { createWorld } from '@/game/world';
import { finishActivity, repeatFactor } from '@/game/progress/activities';
import { ACTIVITY_BY_ID } from '@/game/activities';
import { JOBS, shiftGross, workShift } from '@/game/finance/jobs';
import { shuffleForDisplay, type RuntimeQuestion } from '@/game/questions/engine';
import type { Fx } from '@/game/effects';

const world = () => createWorld({ name: 'Fair', nickname: 'Fin', difficulty: 'entry', seed: 3 });

describe('replaying an activity can not be farmed', () => {
  it('pays full twice, then half, a quarter, then no FinBucks for the rest of the day', () => {
    const w = world();
    const def = [...ACTIVITY_BY_ID.values()].find((d) => !d.tickets && d.kind !== 'job')!;
    const paid: number[] = [];
    for (let i = 0; i < 6; i++) paid.push(finishActivity(w, [] as Fx, def, { score: 100 }).cash);
    expect(paid[0]).toBeGreaterThan(0);
    expect(paid[2]).toBeLessThan(paid[1]);
    expect(paid[4]).toBe(0);
    expect(paid[5]).toBe(0);
    expect(repeatFactor(w, def.id)).toBe(0);
  });

  it('never accepts a score above 100', () => {
    const w = world();
    const def = [...ACTIVITY_BY_ID.values()].find((d) => !d.tickets && d.kind !== 'job')!;
    finishActivity(w, [] as Fx, def, { score: 500 });
    expect(w.progress.activities[def.id].best).toBe(100);
  });
});

describe('job shifts', () => {
  const job = JOBS.find((j) => !j.level)!;
  it('pay nothing for a shift that was not really worked', () => {
    expect(shiftGross(world(), job, 10)).toBe(0);
    expect(shiftGross(world(), job, 80)).toBeGreaterThan(0);
  });
  it('run out of pay after a long day', () => {
    const w = world();
    const start = w.finance.cash + w.finance.checking;
    for (let i = 0; i < 8; i++) workShift(w, [] as Fx, job.id, 100, 3);
    const afterDay = w.finance.cash + w.finance.checking;
    for (let i = 0; i < 5; i++) workShift(w, [] as Fx, job.id, 100, 3);
    expect(afterDay).toBeGreaterThan(start);
    expect(w.finance.cash + w.finance.checking).toBe(afterDay);
  });
});

describe('multiple-choice options', () => {
  it('are shuffled so the right answer lands everywhere', () => {
    const q = { id: 'x', type: 'mc', choices: ['right', 'b', 'c', 'd'], correct: 0 } as unknown as RuntimeQuestion;
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const s = shuffleForDisplay(q);
      expect(s.choices[s.correct as number]).toBe('right');
      seen.add(s.correct as number);
    }
    expect(seen.size).toBe(4);
  });
});
