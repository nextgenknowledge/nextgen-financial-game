import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CARS, FUEL_PRICE, MONTHS, closeYear, drive, endMonth, ghostChoice, newTrip, refuel, repair, stepGhost, takeaway, tripScore, yearCost, type CarId, type PayId } from '@/game/sims/roadTrip';

/** Drive a year: `metres` a month, refuel at the cheap station when low, fix breakdowns. */
function year(car: CarId, pay: PayId, seed: number, metres = 128) {
  const rng = makeRng(seed);
  const s = newTrip(car, pay);
  const gc = ghostChoice(car, pay);
  const g = newTrip(gc.car, gc.pay);
  for (let m = 0; m < MONTHS; m++) {
    drive(s, metres);
    if (s.fuelKm < s.car.tankKm * 0.3) refuel(s, FUEL_PRICE.far);
    const r1 = rng.next();
    const r2 = rng.next();
    const ev = endMonth(s, r1, r2);
    if (ev?.kind === 'breakdown') repair(s, ev.cost);
    stepGhost(g, metres * 10, r1, r2);
  }
  closeYear(s);
  closeYear(g);
  return { s, g };
}

describe('Real Cost Road Trip', () => {
  it('leaving the car parked all year does not win', () => {
    const { s, g } = year('used', 'cash', 3, 0);
    expect(tripScore(s, g)).toBe(0);
    const drove = year('used', 'cash', 3);
    expect(tripScore(drove.s, drove.g)).toBeGreaterThan(50);
  });

  it('a cheap used car bought with cash costs less over a year than a new one on a loan', () => {
    let used = 0;
    let fresh = 0;
    for (let seed = 1; seed < 100; seed++) {
      used += yearCost(year('used', 'cash', seed).s);
      fresh += yearCost(year('new', 'loan', seed).s);
    }
    expect(used).toBeLessThan(fresh);
  });

  it('a loan costs interest, a lease costs mileage when you drive a lot', () => {
    const loan = year('new', 'loan', 3).s;
    expect(loan.ledger.interest).toBeGreaterThan(1000);
    const easy = year('new', 'lease', 3, 80).s;
    const far = year('new', 'lease', 3, 200).s;
    expect(far.ledger.fees).toBeGreaterThan(easy.ledger.fees);
  });

  it('every run gives a score, a named cause when money runs out, and a takeaway with real numbers', () => {
    for (const car of Object.keys(CARS) as CarId[])
      for (const pay of ['cash', 'loan', 'lease'] as PayId[])
        for (let seed = 1; seed < 30; seed++) {
          const { s, g } = year(car, pay, seed);
          const sc = tripScore(s, g);
          expect(sc).toBeGreaterThanOrEqual(0);
          expect(sc).toBeLessThanOrEqual(100);
          expect(takeaway(s)).toMatch(/\$\d/);
          if (s.broke) expect(s.broke.cause).toMatch(/month/);
        }
  });

  it('the cheaper choice usually beats its ghost', () => {
    let wins = 0;
    for (let seed = 1; seed < 60; seed++) {
      const { s, g } = year('new', 'cash', seed);
      if (yearCost(s) > yearCost(g)) wins++; // the ghost here drives the used car: it should usually win
    }
    expect(wins).toBeGreaterThan(40);
  });
});
