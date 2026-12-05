import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { INSURANCE, NIGHTS, NIGHT_SECONDS, VET_BILL, arrive, bookings, endNight, hotelScore, newHotel, serve, startNight, takeaway, tickGuests, vetEmergency } from '@/game/sims/petHotel';

/** Run the week: serve a kennel every `every` seconds. */
function week(seed: number, insured: boolean, price: number, every: number) {
  const rng = makeRng(seed);
  const s = newHotel(rng, insured);
  let id = 0;
  while (s.night < NIGHTS && !s.lost) {
    startNight(s, price);
    let tServe = 0;
    let tArrive = 0;
    let vetDone = false;
    for (let t = 0; t < NIGHT_SECONDS; t += 0.25) {
      tickGuests(s, 0.25);
      tArrive += 0.25;
      if (tArrive > 2) {
        tArrive = 0;
        arrive(s, rng, id++);
      }
      tServe += 0.25;
      if (tServe >= every) {
        tServe = 0;
        const i = s.kennels.findIndex((g) => g);
        if (i >= 0) serve(s, i);
      }
      if (!vetDone && s.night === s.vetNight && t > 10) {
        vetDone = true;
        vetEmergency(s, rng);
      }
    }
    endNight(s);
  }
  return s;
}

describe('Pet Hotel Rush', () => {
  it('higher prices mean fewer bookings', () => {
    expect(bookings(30, 3.5)).toBeGreaterThan(bookings(45, 3.5));
    expect(bookings(45, 3.5)).toBeGreaterThan(bookings(90, 3.5));
  });

  it('insurance caps the vet bill at the deductible', () => {
    const ins = week(4, true, 45, 0.6);
    const raw = week(4, false, 45, 0.6);
    expect(ins.vet?.paid).toBe(INSURANCE.deductible);
    expect(raw.vet?.paid).toBeGreaterThanOrEqual(VET_BILL[0]);
  });

  it('quick service earns more than slow service', () => {
    let fast = 0;
    let slow = 0;
    for (let seed = 1; seed < 30; seed++) {
      fast += hotelScore(week(seed, true, 45, 0.5));
      slow += hotelScore(week(seed, true, 45, 3));
    }
    expect(fast).toBeGreaterThan(slow);
  });

  it('takeaways carry real numbers', () => {
    for (let seed = 1; seed < 10; seed++) expect(takeaway(week(seed, seed % 2 === 0, 50, 0.8))).toMatch(/\$\d/);
  });
});
