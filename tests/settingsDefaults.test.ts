import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@/store/settings';

it('new players start with hints on and Narwhal guiding from the corner, not walking beside them', () => {
  expect(DEFAULT_SETTINGS.hints).toBe(true);
  expect(DEFAULT_SETTINGS.narwhalFollow).toBe(false);
  // New players never need the one-time switch-off that existing players get
  expect(DEFAULT_SETTINGS.followOffApplied).toBe(true);
});
