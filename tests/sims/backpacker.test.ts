import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { GOAL, HOURS, MIN_STAY, advance, buy, chooseMoney, city, costUsd, dashScore, depart, newDash, offer, routes, takeaway, type Mode, type MoneyWay } from '@/game/sims/backpacker';

function play(seed: number, o: { mode: Mode | 'smart'; way: MoneyWay; dollars: boolean; stay: number; fun: number }) {
  const rng = makeRng(seed);
  const s = newDash();
  chooseMoney(s, o.way);
  let id = 0;
  let t = 0;
  while (!s.done && !s.lost && t++ < 5000) {
    if (s.moving) { advance(s, 1); continue; }
    if (!s.way) chooseMoney(s, o.way);
    if (s.stay >= Math.max(o.stay, MIN_STAY)) {
      const rs = routes(s, rng);
      const nearest = rs.filter((r) => r.mode === 'bus').sort((a, b) => a.hours - b.hours)[0];
      let pick = rs.find((r) => r.to === nearest.to && r.mode === (o.mode === 'smart' ? (nearest.hours > 14 ? 'train' : 'bus') : o.mode))!;
      depart(s, pick, rng);
      continue;
    }
    if (rng.next() < o.fun) buy(s, offer(s, rng, id++), o.dollars);
    advance(s, 1);
  }
  return s;
}

describe('Backpacker Dash', () => {
  it('paying in dollars costs more than the local currency', () => {
    const c = city('pra');
    expect(costUsd(1000, c, 'card', true)).toBeGreaterThan(costUsd(1000, c, 'card'));
    expect(costUsd(1000, c, 'kiosk')).toBeGreaterThan(costUsd(1000, c, 'atm'));
  });

  it('a sensible trip makes it, and the extremes are worse', () => {
    const avg = (o: Parameters<typeof play>[1]) => {
      let t = 0, made = 0;
      for (let seed = 1; seed < 80; seed++) { const s = play(seed, o); t += dashScore(s); if (s.done) made++; }
      return { score: t / 79, made };
    };
    const smart = avg({ mode: 'smart', way: 'atm', dollars: false, stay: 8, fun: 0.25 });
    const fly = avg({ mode: 'flight', way: 'kiosk', dollars: true, stay: 8, fun: 0.25 });
    const bus = avg({ mode: 'bus', way: 'atm', dollars: false, stay: 20, fun: 0.25 });
    expect(smart.made).toBeGreaterThan(55);
    expect(smart.score).toBeGreaterThan(fly.score);
    expect(smart.score).toBeGreaterThan(bus.score);
  });

  it('every run ends with a score, a named cause on a loss and a takeaway with a number', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = play(seed, { mode: 'flight', way: 'kiosk', dollars: true, stay: 8, fun: 0.6 });
      expect(s.done || s.lost).toBeTruthy();
      if (s.lost) expect(s.lost.cause).toMatch(/Out of/);
      expect(takeaway(s)).toMatch(/\$\d|\d+ hours/);
      expect(s.visited.length).toBeLessThanOrEqual(GOAL);
      expect(s.hour).toBeLessThanOrEqual(HOURS + 12);
    }
  });
});
