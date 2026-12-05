import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CAPACITY, WEEKS, accept, decline, fairRate, finished, freelanceScore, lossCause, newFreelance, setPot, setRate, startWeek, takeaway, tap, tick, type FreelanceState } from '@/game/sims/freelance';

export function playFreelance(seed: number, how: 'smart' | 'cheap' | 'pricey' | 'noTax') {
  const rng = makeRng(seed);
  const s: FreelanceState = newFreelance();
  let guard = 0, work = 0;
  while (!finished(s) && guard++ < 20000) {
    if (s.phase === 'monday') {
      setRate(s, how === 'cheap' ? 20 : how === 'pricey' ? 120 : fairRate(s) * 1.05);
      setPot(s, how === 'noTax' ? 0 : 0.25);
      startWeek(s);
    }
    tick(s, 0.1, rng);
    for (const o of [...s.offers]) {
      if (o.age < 0.8) continue;
      const room = how === 'cheap' ? 999 : CAPACITY + 4 - s.booked;
      if ((o.rush ? o.hours * 2 : o.hours) <= room && !(o.rush && how !== 'cheap')) accept(s, o.id, rng);
      else decline(s, o.id);
    }
    work -= 0.1;
    if (work <= 0 && s.todo.length) {
      tap(s, s.todo[0].next);
      work = 0.4;
    }
  }
  return s;
}

describe('Freelance Puzzles', () => {
  it('a fair rate, a full week and a tax pot beat working cheap, pricing too high or skipping tax', () => {
    const avg = (how: 'smart' | 'cheap' | 'pricey' | 'noTax') => {
      let t = 0;
      for (let seed = 1; seed <= 30; seed++) t += freelanceScore(playFreelance(seed, how));
      return t / 30;
    };
    const smart = avg('smart');
    expect(smart).toBeGreaterThan(65);
    expect(avg('cheap')).toBeLessThan(45);
    expect(avg('pricey')).toBeLessThan(45);
    expect(avg('noTax')).toBeLessThan(smart);
  });

  it('runs six weeks and settles the tax bill', () => {
    const s = playFreelance(2, 'smart');
    expect(s.log.length).toBe(WEEKS);
    expect(s.taxBill).toBeGreaterThan(0);
    expect(s.lateClient).not.toBeNull();
  });

  it('working cheap floods you with work until you burn out', () => {
    expect(playFreelance(3, 'cheap').burnouts).toBeGreaterThan(0);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 15; seed++) {
      for (const how of ['cheap', 'pricey', 'noTax'] as const) {
        const s = playFreelance(seed, how);
        if (freelanceScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/\$\d/);
      }
    }
  });
});
