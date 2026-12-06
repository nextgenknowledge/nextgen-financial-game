/**
 * Question quality guards. The right answer must not give itself away by being the longest
 * choice, choices must be real words or values (never a lone letter), and a bank must not ask the
 * same prompt twice. Covers the Learn hub lesson checks.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import lessons from '@/data/lessons.json';

/** Share of questions whose right answer may be strictly the longest choice. */
const MAX_LONGEST_SHARE = 0.4;

interface Mc {
  id: string;
  lengths: number[];
  correct: number;
}

const strictLongest = (q: Mc) => {
  const max = Math.max(...q.lengths);
  return q.lengths[q.correct] === max && q.lengths.filter((l) => l === max).length === 1;
};

function longestShare(qs: Mc[]) {
  const hits = qs.filter(strictLongest);
  return { share: qs.length ? hits.length / qs.length : 0, ids: hits.map((q) => q.id) };
}

const isSingleLetter = (c: string) => /^[A-Za-z]$/.test(c.trim());

describe('Learn hub lesson checks', () => {
  const checks = (lessons.lessons as { id: string; check: { prompt: string; choices: string[]; answer: number } }[]).map((l) => ({ id: l.id, ...l.check }));
  it('right answer is rarely the longest', () => {
    const { share, ids } = longestShare(checks.map((c) => ({ id: c.id, lengths: c.choices.map((x) => x.length), correct: c.answer })));
    expect(share, ids.join(', ')).toBeLessThanOrEqual(MAX_LONGEST_SHARE);
  });
  it('has no single-letter choices or repeated prompts', () => {
    expect(checks.flatMap((c) => c.choices.filter(isSingleLetter))).toEqual([]);
    expect(new Set(checks.map((c) => c.prompt)).size).toBe(checks.length);
  });
});
