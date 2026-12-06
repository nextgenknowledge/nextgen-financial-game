import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { MONTHS, SERVICES, build, endMonth, mayorScore, monthlyRevenue, newCity, payStorm, population, rollEvent, setTax, takeaway, tileHappiness, type MayorState, type Service } from '@/game/sims/mayor';

/** A simple mayor: build the most-wanted service where people are least happy, pay storms as told. */
function year(seed: number, opts: { tax: number; build: boolean; storm: 'bond' | 'tax' | 'cut' | 'cash' }) {
  const rng = makeRng(seed);
  const s = newCity(rng);
  setTax(s, opts.tax);
  const order: Service[] = ['park', 'bus', 'clinic', 'school', 'fire'];
  while (s.month < MONTHS && !s.lost) {
    if (opts.build) {
      const worst = s.tiles.map((_, i) => i).filter((i) => !s.tiles[i].service).sort((a, b) => tileHappiness(s, a) * 1 - tileHappiness(s, b) - (s.tiles[b].pop - s.tiles[a].pop) / 200)[0];
      const svc = order[s.month % order.length];
      if (worst !== undefined && s.treasury > SERVICES[svc].build + 60_000) build(s, worst, svc);
    }
    const ev = rollEvent(s, rng);
    if (ev?.kind === 'storm') payStorm(s, ev, opts.storm);
    endMonth(s);
  }
  return s;
}

describe('Mayor for a Year', () => {
  it('a city of about 40,000 raises tens of thousands a month in tax', () => {
    const s = newCity(makeRng(1));
    expect(population(s)).toBeGreaterThan(30000);
    expect(monthlyRevenue(s)).toBeGreaterThan(40000);
    expect(monthlyRevenue(s)).toBeLessThan(90000);
  });

  it('building services at a fair tax beats doing nothing', () => {
    let builder = 0;
    let idle = 0;
    for (let seed = 1; seed < 40; seed++) {
      builder += mayorScore(year(seed, { tax: 1.1, build: true, storm: 'cash' }));
      idle += mayorScore(year(seed, { tax: 1.0, build: false, storm: 'cash' }));
    }
    expect(builder).toBeGreaterThan(idle);
  });

  it('sky-high taxes get the mayor voted out, with the cause named', () => {
    let out = 0;
    for (let seed = 1; seed < 20; seed++) {
      const s = year(seed, { tax: 2.2, build: false, storm: 'tax' });
      if (s.lost) {
        out++;
        expect(s.lost.cause).toMatch(/month/);
      }
    }
    expect(out).toBeGreaterThan(15);
  });

  it('borrowing for storms costs interest, and every run has a takeaway with numbers', () => {
    const s: MayorState = year(3, { tax: 1.0, build: true, storm: 'bond' });
    expect(s.interestPaid).toBeGreaterThan(0);
    expect(takeaway(s)).toMatch(/\$\d/);
  });
});
