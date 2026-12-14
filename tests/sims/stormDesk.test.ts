/** Storm Desk: choosing well-paid, spread-out risks has to beat insuring everyone or nobody. */
import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CAPITAL, LAYERS, LIMIT, STORM_RANKS, bind, bookOf, buyCover, coverPrice, goodSeasons, nextSeason, outlook, quote, roe, setLayer, startStorm, stepStorm, stormScore, type Desk } from '@/game/sims/stormDesk';

type Plan = 'student' | 'everyone' | 'cheap' | 'nobody' | 'bare' | 'panic';
function play(rank: number, seed: number, p: Plan): Desk {
  const d = startStorm(rank, makeRng(seed));
  while (d.phase !== 'over') {
    const worth = (k: (typeof d.risks)[number]) => k.market / k.expected;
    const list = [...d.risks].sort((a, b) => worth(b) - worth(a));
    for (const k of list) {
      if (p === 'nobody') break;
      if (p === 'everyone' || p === 'cheap') quote(d, k.port.id, p === 'cheap' ? 'under' : 'match');
      else if (worth(k) > 1.45) quote(d, k.port.id, 'match');
      else if (worth(k) > 1.2) quote(d, k.port.id, 'ask');
      // Too much for the regulator: buy more cover, or drop the last one
      while (p !== 'bare' && !bookOf(d).allowed && d.layer < LAYERS[3]) setLayer(d, LAYERS[LAYERS.indexOf(d.layer as 0) + 1]);
      if (!bookOf(d).allowed) quote(d, k.port.id, k.quote);
    }
    if (p === 'student' || p === 'panic') {
      const b = bookOf(d);
      if (b.bad > CAPITAL * 0.5 && d.layer < 24) setLayer(d, 24);
    }
    expect(bind(d)).toBe(true);
    for (let i = 0; i < 4000 && d.phase === 'sea'; i++) {
      if (p === 'panic' && d.storm && !d.covered) buyCover(d);
      stepStorm(d, 0.13);
    }
    nextSeason(d);
  }
  return d;
}

describe('storm desk', () => {
  const N = Number(process.env.SHOW ?? 12);
  const table = STORM_RANKS.map((rank, r) => {
    const of = (p: Plan) => {
      const runs = Array.from({ length: N }, (_, i) => play(r, i + 1, p));
      const avg = (f: (d: Desk) => number) => runs.reduce((a, d) => a + f(d), 0) / N;
      return { score: Math.round(avg(stormScore)), roe: Math.round(avg(roe) * 1000) / 10, good: +avg(goodSeasons).toFixed(1), shut: Math.round(avg((d) => (d.closed ? 100 : 0))), prem: +avg((d) => d.seasons.reduce((a, s) => a + s.premium, 0) / d.seasons.length).toFixed(1) };
    };
    const t = { student: of('student'), bare: of('bare'), everyone: of('everyone'), cheap: of('cheap'), panic: of('panic'), nobody: of('nobody') };
    if (process.env.SHOW) console.log(rank.name, JSON.stringify(t).replace(/},/g, '},\n  '));
    return t;
  });

  it('picking well-paid risks beats insuring everyone', () => {
    for (const t of table) {
      expect(t.student.score).toBeGreaterThan(50);
      expect(t.student.score).toBeGreaterThan(t.everyone.score + 5);
      expect(t.student.score).toBeGreaterThan(t.cheap.score + 5);
      expect(t.nobody.score).toBe(0);
      expect(t.student.shut).toBeLessThan(12);
    }
  }, 60000);
  it('covers every storm in a panic costs money', () => {
    for (const t of table) expect(t.panic.roe).toBeLessThan(t.student.roe + 1.5);
  });
  it('the regulator blocks a book that could sink the company', () => {
    const d = startStorm(3, makeRng(3));
    for (const k of d.risks) {
      k.value = 60;
      quote(d, k.port.id, 'match');
    }
    expect(bookOf(d).bad).toBeGreaterThan(d.capital * LIMIT);
    expect(bind(d)).toBe(false);
  });
  it('emergency cover is priced from the forecast', () => {
    const d = startStorm(0, makeRng(8));
    for (const k of d.risks) k.bound = true;
    d.phase = 'sea';
    d.storm = { x: d.risks[0].port.x + 1.2, z: d.risks[0].port.z, h: 0, w: 1 };
    const near = coverPrice(d);
    d.storm = { x: -8.9, z: 6, h: 0.5, w: 0.4 };
    expect(outlook(d)).toBeLessThan(0.1);
    expect(near).toBeGreaterThan(coverPrice(d));
  });
});
