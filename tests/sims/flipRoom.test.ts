import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { CLIENTS, budget, buy, flipScore, handOver, newFlip, nextOffer, takeaway, type FlipState, type Offer } from '@/game/sims/flipRoom';

/** Furnish every room: `take` decides on each offer as it slides past (15 offers a room). */
function play(seed: number, take: (s: FlipState, o: Offer) => boolean) {
  const rng = makeRng(seed);
  const s = newFlip(rng);
  let id = 0;
  while (s.client < CLIENTS && !s.lost) {
    for (let k = 0; k < 15; k++) {
      const o = nextOffer(s, rng, id++);
      if (take(s, o)) buy(s, o);
    }
    handOver(s);
  }
  return s;
}

describe('Flip This Room', () => {
  it('a careful shopper (fill each slot once, in style or secondhand, within budget) does well', () => {
    let total = 0;
    for (let seed = 1; seed < 60; seed++)
      total += flipScore(play(seed, (s, o) => !s.room[o.slot] && (o.style === s.clients[s.client].style || o.used) && !o.sale?.fake && s.spent + o.price <= budget(s) - 40));
    expect(total / 59).toBeGreaterThan(55);
  });

  it('buying everything goes over budget and names the client', () => {
    const s = play(2, () => true);
    expect(s.lost?.cause).toMatch(/over the/);
    expect(flipScore(s)).toBeLessThan(20);
  });

  it('fake sales inflate the was-price; real sales cut the price', () => {
    const rng = makeRng(9);
    const s = newFlip(rng);
    let fakes = 0;
    let reals = 0;
    for (let i = 0; i < 400; i++) {
      const o = nextOffer(s, rng, i);
      if (o.sale?.fake) {
        fakes++;
        expect(o.sale.was).toBeGreaterThan(o.price * 1.5);
      } else if (o.sale) {
        reals++;
        expect(o.price).toBeLessThan(o.sale.was);
      }
    }
    expect(fakes).toBeGreaterThan(10);
    expect(reals).toBeGreaterThan(10);
    expect(takeaway(s).length).toBeGreaterThan(20);
  });
});
