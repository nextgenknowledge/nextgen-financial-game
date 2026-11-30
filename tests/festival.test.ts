import { describe, expect, it } from 'vitest';
import { createWorld } from '@/game/world';
import { PRESENTS_PER_PLACE, PRESENT_REWARD, PRESENT_SET_BONUS, festivalOn, festivalYear, inFestivalSeason, openPresent, presentsFound } from '@/game/festival';
import { weatherFor } from '@/world/Weather';
import type { Fx } from '@/game/effects';

const day = (m: number, d: number, y = 2026) => new Date(y, m, d, 12);

describe('Winter Festival', () => {
  it('runs from 20 November to 6 January, unless switched on or off', () => {
    expect(inFestivalSeason(day(10, 19))).toBe(false);
    expect(inFestivalSeason(day(10, 20))).toBe(true);
    expect(inFestivalSeason(day(11, 25))).toBe(true);
    expect(inFestivalSeason(day(0, 6, 2027))).toBe(true);
    expect(inFestivalSeason(day(0, 7, 2027))).toBe(false);
    expect(festivalOn('on', day(6, 1))).toBe(true);
    expect(festivalOn('off', day(11, 25))).toBe(false);
    expect(festivalYear(day(0, 3, 2027))).toBe(2026);
  });

  it('snows a lot in the snowy places and never in the tropics during the festival', () => {
    let ny = 0;
    for (let m = 0; m < 40; m++) {
      const w = weatherFor(5, m, 'new-york', true);
      expect(['snow', 'clear']).toContain(w);
      if (w === 'snow') ny++;
      expect(weatherFor(5, m, 'singapore', true)).not.toBe('snow');
    }
    expect(ny).toBeGreaterThan(15);
  });

  it('pays for each present once and a bonus for the whole set', () => {
    const w = createWorld({ name: 'Gifts', nickname: 'Fin', difficulty: 'entry', seed: 3 });
    const fx: Fx = [];
    const now = day(11, 10);
    const cash0 = w.finance.cash;
    expect(openPresent(w, fx, 'london', 0, 'London', now)).toBe(true);
    expect(openPresent(w, fx, 'london', 0, 'London', now)).toBe(false);
    expect(w.finance.cash).toBeGreaterThanOrEqual(cash0 + PRESENT_REWARD.cash);
    for (let i = 1; i < PRESENTS_PER_PLACE; i++) openPresent(w, fx, 'london', i, 'London', now);
    expect(presentsFound(w, 'london', now)).toBe(PRESENTS_PER_PLACE);
    expect(w.finance.cash).toBeGreaterThanOrEqual(cash0 + PRESENTS_PER_PLACE * PRESENT_REWARD.cash + PRESENT_SET_BONUS.cash);
    // Next year's presents are a fresh hunt
    expect(presentsFound(w, 'london', day(11, 10, 2027))).toBe(0);
  });
});
