import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { MAX_BAG, SHIFT_SECONDS, accept, dashScore, endShift, finished, hourly, lossCause, net, newDash, offerValue, skip, takeaway, tick, type DashState } from '@/game/sims/dimSumDash';

function play(seed: number, how: 'smart' | 'greedy' | 'picky') {
  const rng = makeRng(seed);
  const s: DashState = newDash(rng);
  let guard = 0;
  while (!finished(s) && guard++ < 5000) {
    tick(s, 0.1, rng);
    for (const o of [...s.offers]) {
      if (o.age < 1) continue;
      const left = SHIFT_SECONDS - s.t;
      if (how === 'greedy') accept(s, o.id);
      else if (how === 'picky') (offerValue(s, o) > 4.6 ? accept(s, o.id) : skip(s, o.id));
      else if (s.bag.length < 2 && offerValue(s, o) > 2.4 && left > 14) accept(s, o.id);
      else skip(s, o.id);
    }
  }
  endShift(s);
  return s;
}

describe('Dim Sum Dash', () => {
  it('choosing quick, well-tipped orders beats taking everything or being too picky', () => {
    let smart = 0, greedy = 0, picky = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const s = play(seed, 'smart');
      smart += dashScore(s);
      greedy += dashScore(play(seed, 'greedy'));
      picky += dashScore(play(seed, 'picky'));
      expect(net(s)).toBeGreaterThan(0);
    }
    expect(smart / N).toBeGreaterThan(65);
    expect(smart).toBeGreaterThan(greedy);
    expect(smart).toBeGreaterThan(picky);
  });

  it('real hourly pay is well under the advertised figure', () => {
    for (let seed = 1; seed < 20; seed++) expect(hourly(play(seed, 'smart'))).toBeLessThan(180);
  });

  it('the bag holds at most a few orders', () => {
    const s = play(3, 'greedy');
    expect(s.bag.length).toBeLessThanOrEqual(MAX_BAG);
  });

  it('losses name a cause and the takeaway has a number', () => {
    for (let seed = 1; seed < 20; seed++) {
      for (const how of ['greedy', 'picky'] as const) {
        const s = play(seed, how);
        if (dashScore(s) < 45) expect(lossCause(s)).toBeTruthy();
        expect(takeaway(s)).toMatch(/HK\$\d/);
      }
    }
  });
});
