import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { PICKS, WEEKS, autoPick, botPick, draft, freeAgents, leagueScore, lossCause, newLeague, playWeek, roster, takeaway, type LeagueState, type Sector } from '@/game/sims/fantasyLeague';

function play(seed: number, how: 'spread' | 'hype' | 'one-sector') {
  const rng = makeRng(seed);
  const s = newLeague(rng);
  while (s.order.length) {
    const who = s.order[0];
    if (who !== 'you') { draft(s, who, botPick(s, who, rng)); continue; }
    let pick = autoPick(s);
    if (how === 'spread') {
      const have = new Set(roster(s, 'you').map((c) => c.sector));
      pick = (freeAgents(s).find((c) => !have.has(c.sector)) ?? freeAgents(s)[0]).id;
    } else if (how === 'one-sector') {
      const sec: Sector = 'energy';
      pick = (freeAgents(s).find((c) => c.sector === sec) ?? freeAgents(s)[0]).id;
    }
    draft(s, 'you', pick);
  }
  while (s.week < WEEKS) playWeek(s, rng);
  return s;
}

describe('Fantasy Stock League', () => {
  it('drafts five each and leaves free agents', () => {
    const s = play(1, 'spread');
    expect(roster(s, 'you').length).toBe(PICKS);
    expect(freeAgents(s).length).toBe(5);
  });

  it('a spread-out team is steadier than a one-sector team', () => {
    const spread: number[] = [], one: number[] = [];
    for (let seed = 1; seed < 150; seed++) { spread.push(leagueScore(play(seed, 'spread'))); one.push(leagueScore(play(seed, 'one-sector'))); }
    const sd = (a: number[]) => { const m = a.reduce((x, y) => x + y) / a.length; return Math.sqrt(a.reduce((t, x) => t + (x - m) ** 2, 0) / a.length); };
    expect(sd(spread)).toBeLessThan(sd(one));
    const bad = one.filter((x) => x < 45).length;
    expect(bad).toBeGreaterThan(spread.filter((x) => x < 45).length);
  });

  it('every run has a score, a cause when bad and a takeaway with numbers', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s: LeagueState = play(seed, 'hype');
      const sc = leagueScore(s);
      if (sc < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/\d/);
    }
  });
});
