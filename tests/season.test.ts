import { describe, expect, it } from 'vitest';
import { isHolidaySeason } from '@/ui/season';

describe('isHolidaySeason', () => {
  it('is on from 20 November to 6 January', () => {
    expect(isHolidaySeason(new Date(2026, 10, 19))).toBe(false);
    expect(isHolidaySeason(new Date(2026, 10, 20))).toBe(true);
    expect(isHolidaySeason(new Date(2026, 11, 25))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 6))).toBe(true);
    expect(isHolidaySeason(new Date(2027, 0, 7))).toBe(false);
    expect(isHolidaySeason(new Date(2027, 6, 4))).toBe(false);
  });
});
