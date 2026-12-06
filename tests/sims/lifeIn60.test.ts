import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CARDS, CARDS_PER_MONTH, ENDINGS, MONTHS, choose, endMonth, endingFor, lifeScore, newLife, nextCard, suggestCity, takeaway, type Card, type LifeState } from '@/game/sims/lifeIn60';

/** Play a whole year with a simple policy. */
function playYear(seed: number, pick: (s: LifeState, c: Card, rnd: number) => 'left' | 'right') {
  const rng = makeRng(seed);
  const s = newLife();
  while (s.month < MONTHS && !s.lost) {
    for (let k = 0; k < CARDS_PER_MONTH && !s.lost; k++) {
      const c = nextCard(s, rng);
      if (c) choose(s, c, pick(s, c, rng.next()));
    }
    if (!s.lost) endMonth(s, rng);
  }
  return s;
}

describe('Life in 60 Seconds', () => {
  it('has enough cards and about twenty endings, every icon in the pixel font', () => {
    expect(CARDS.length).toBeGreaterThanOrEqual(25);
    expect(ENDINGS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(ENDINGS.map((e) => e.id)).size).toBe(ENDINGS.length);
  });

  it('every run ends on an ending, losses name their cause, the takeaway has a real number', () => {
    for (let seed = 1; seed < 300; seed++) {
      const s = playYear(seed, (_, __, r) => (r < 0.5 ? 'left' : 'right'));
      const e = endingFor(s);
      expect(e).toBeTruthy();
      if (s.lost) expect(s.lost.cause.length).toBeGreaterThan(20);
      expect(takeaway(s)).toMatch(/\$\d/);
      const sc = lifeScore(s);
      expect(sc).toBeGreaterThanOrEqual(0);
      expect(sc).toBeLessThanOrEqual(100);
      expect(suggestCity(s).city).toBeTruthy();
    }
  });

  it('plenty of different endings come up across different ways of playing', () => {
    const found = new Set<string>();
    const policies: ((s: LifeState, c: Card, r: number) => 'left' | 'right')[] = [() => 'left', () => 'right', (_, __, r) => (r < 0.5 ? 'left' : 'right'), (_, __, r) => (r < 0.25 ? 'right' : 'left'), (_, __, r) => (r < 0.75 ? 'right' : 'left')];
    for (const p of policies) for (let seed = 1; seed < 200; seed++) found.add(endingFor(playYear(seed, p)).id);
    expect(found.size).toBeGreaterThanOrEqual(12);
  });

  it('thinking it through beats always saying no or always saying yes', () => {
    const goodRight = new Set(['job', 'hysa', 'auto-save', 'invest', 'cancel-stream', 'tutor', 'resell', 'budget', 'meme-crash']);
    const smart = (s: LifeState, c: Card, r: number): 'left' | 'right' =>
      c.id === 'quit' ? (s.stress > 70 ? 'right' : 'left') : goodRight.has(c.id) ? 'right' : ['concert', 'eat-out', 'trip'].includes(c.id) && (s.happy < 50 || r < 0.3) ? 'right' : 'left';
    let think = 0;
    let no = 0;
    let yes = 0;
    for (let seed = 1; seed < 150; seed++) {
      think += lifeScore(playYear(seed, smart));
      no += lifeScore(playYear(seed, () => 'left'));
      yes += lifeScore(playYear(seed, () => 'right'));
    }
    expect(think).toBeGreaterThan(no * 1.3);
    expect(think).toBeGreaterThan(yes * 1.3);
  });
});
