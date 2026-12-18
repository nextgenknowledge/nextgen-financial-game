import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { POSTS, current, due, feedScore, follow, isTrap, lossCause, newFeed, over, skip, takeaway } from '@/game/sims/feedCheck';

function play(seed: number, how: 'smart' | 'all' | 'none') {
  const s = newFeed(makeRng(seed));
  while (!over(s)) {
    const p = current(s)!;
    if (how === 'all' || (how === 'smart' && !isTrap(p.kind))) follow(s);
    else skip(s);
    due(s);
  }
  due(s, true);
  return s;
}

describe('Feed Check', () => {
  it('has a short feed with both pump posts and several traps', () => {
    const s = newFeed(makeRng(3));
    expect(s.queue.length).toBe(POSTS);
    expect(s.queue.filter((p) => p.kind === 'pump').length).toBe(2);
    expect(s.queue.filter((p) => isTrap(p.kind)).length).toBeGreaterThan(4);
  });

  it('spotting the traps beats following everything and skipping everything', () => {
    for (let seed = 1; seed < 20; seed++) {
      const smart = play(seed, 'smart'), all = play(seed, 'all'), none = play(seed, 'none');
      expect(feedScore(smart)).toBeGreaterThan(90);
      expect(smart.value).toBeGreaterThan(all.value);
      expect(feedScore(all)).toBeLessThan(45);
      expect(feedScore(none)).toBeLessThan(45);
      expect(lossCause(all)).toMatch(/\$\d/);
      expect(lossCause(none)).toMatch(/skipped/);
      expect(takeaway(all)).toMatch(/\$\d/);
    }
  });
});
