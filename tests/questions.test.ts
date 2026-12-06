import { describe, expect, it } from 'vitest';
import { fillTemplate, adaptLevel } from '@/game/questions/engine';

describe('question engine', () => {
  it('fills templates with money formatting', () => {
    expect(fillTemplate('Pay ${p} now', { p: 4.5 })).toBe('Pay $4.50 now');
    expect(fillTemplate('{r:pct} and {n:int}', { r: 4.25, n: 1234.4 })).toBe('4.25% and 1,234');
    expect(fillTemplate('{missing}', {})).toBe('{missing}');
  });

  it('adaptive level moves up after 3 right and down after 2 wrong', () => {
    expect(adaptLevel(2, 3, 0)).toBe(3);
    expect(adaptLevel(2, 0, 2)).toBe(1);
    expect(adaptLevel(5, 3, 0)).toBe(5);
    expect(adaptLevel(1, 0, 2)).toBe(1);
  });
});
