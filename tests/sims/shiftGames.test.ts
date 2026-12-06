import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { DAYS, TAX_TOTAL, answer, decideDouble, finished, gross, isTestDay, knock, lossCause, makeTask, netPay, newShifts, shiftScore, startShift, takeaway, testJob, tick, type JobId, type ShiftState } from '@/game/sims/shiftGames';

export function playShifts(seed: number, how: 'smart' | 'safe' | 'sloppy' | 'noDouble') {
  const rng = makeRng(seed);
  const s: ShiftState = newShifts();
  let guard = 0, wait = 0;
  const acc = how === 'sloppy' ? 0.35 : 0.92;
  while (!finished(s) && guard++ < 20000) {
    if (s.phase === 'board') {
      const pick: JobId = how === 'safe' ? 'aide' : 'coder';
      startShift(s, isTestDay(s) ? testJob(s) : s.promoted ? s.promoted : pick, rng);
    }
    if (s.phase === 'double-offer') decideDouble(s, how !== 'noDouble' && how !== 'safe', rng);
    if (s.phase === 'payday') knock(s);
    tick(s, 0.1, rng);
    wait -= 0.1;
    if (s.phase === 'shift' && s.task && wait <= 0) {
      answer(s, rng.chance(acc) ? s.task.answer : (s.task.answer + 1) % 3, rng);
      wait = 1;
    }
  }
  return s;
}

describe('Shift Games', () => {
  it('the bracket task always has a right answer', () => {
    const rng = makeRng(1);
    for (let i = 0; i < 200; i++) for (const j of ['barista', 'aide', 'coder'] as const) {
      const t = makeTask(j, rng);
      expect(t.answer).toBeGreaterThanOrEqual(0);
      expect(t.answer).toBeLessThan(3);
    }
  });

  it('training for a raise and taking overtime beats playing it safe, and sloppy work gets you sent home', () => {
    const avg = (how: 'smart' | 'safe' | 'sloppy' | 'noDouble') => {
      let t = 0;
      for (let seed = 1; seed <= 30; seed++) t += shiftScore(playShifts(seed, how));
      return t / 30;
    };
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(80);
    expect(avg('safe')).toBeLessThan(smart);
    expect(avg('noDouble')).toBeLessThan(smart);
    expect(avg('sloppy')).toBeLessThan(45);
  });

  it('a week is five days and taxes come out of gross pay', () => {
    const s = playShifts(3, 'smart');
    expect(s.shifts.length).toBe(DAYS + 1);
    expect(netPay(s)).toBeCloseTo(gross(s) * (1 - TAX_TOTAL), 0);
    expect(s.promoted).toBe('coder');
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 15; seed++) {
      const s = playShifts(seed, 'sloppy');
      if (shiftScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\$\d/);
    }
  });
});
