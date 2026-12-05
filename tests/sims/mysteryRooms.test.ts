import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { ROOMS, issuesIn, mysteryScore, newMystery, nextRoom, roomSolved, takeaway, tap, timeUp } from '@/game/sims/mysteryRooms';

describe('Money Mystery Rooms', () => {
  it('every room has real problems and exactly one red herring, and documents change between runs', () => {
    const texts = new Set<string>();
    for (let seed = 1; seed < 30; seed++) {
      const s = newMystery(makeRng(seed));
      expect(s.rooms).toHaveLength(ROOMS);
      for (const r of s.rooms) {
        expect(issuesIn(r).length).toBeGreaterThanOrEqual(1);
        expect(r.lines.filter((l) => l.herring)).toHaveLength(1);
        texts.add(r.lines.map((l) => l.text).join('|'));
      }
    }
    expect(texts.size).toBeGreaterThan(60);
  });

  it('finding every problem opens each room; herrings cost time; running out names what was missed', () => {
    const s = newMystery(makeRng(4));
    const herring = s.rooms[0].lines.find((l) => l.herring)!;
    expect(tap(s, herring)).toBe('herring');
    expect(s.timeLeft).toBeLessThan(180);
    for (let i = 0; i < ROOMS; i++) {
      for (const l of issuesIn(s.rooms[s.room])) expect(tap(s, l)).toBe('found');
      expect(roomSolved(s)).toBe(true);
      nextRoom(s);
    }
    expect(mysteryScore(s)).toBeGreaterThan(80);
    expect(takeaway(s)).toMatch(/\$\d/);
    const t = newMystery(makeRng(5));
    timeUp(t);
    expect(t.lost?.cause).toMatch(/Time ran out/);
  });
});
