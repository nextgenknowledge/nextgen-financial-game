import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { GOODS, PORTS, VOYAGES, acceptFakeBuyer, buy, buyPrice, cargoScore, declineFakeBuyer, finished, insure, lossCause, newCargo, profit, sail, sell, sellPrice, takeaway, type CargoState, type Good } from '@/game/sims/cargoCaptain';

function play(seed: number, how: 'smart' | 'reckless' | 'dump') {
  const rng = makeRng(seed);
  const s: CargoState = newCargo(rng);
  while (!finished(s)) {
    if (s.fakeBuyer) how === 'reckless' ? acceptFakeBuyer(s) : declineFakeBuyer(s);
    for (const g of GOODS) sell(s, g.id, 999);
    // Best good and destination by margin
    let best: { g: Good; to: number; m: number } | null = null;
    for (const g of GOODS) for (const p of PORTS) if (p.id !== s.at) {
      const m = sellPrice(s, g.id, p.id) / buyPrice(s, g.id);
      if (!best || m > best.m) best = { g: g.id, to: p.id, m };
    }
    if (how === 'smart' && best) {
      // Split the hold between the two best goods to limit price impact
      buy(s, best.g, 35);
      const second = GOODS.filter((x) => x.id !== best!.g).sort((a, b) => sellPrice(s, b.id, best!.to) / buyPrice(s, b.id) - sellPrice(s, a.id, best!.to) / buyPrice(s, a.id))[0];
      if (sellPrice(s, second.id, best.to) > buyPrice(s, second.id) * 1.05) buy(s, second.id, 25);
      insure(s);
    } else if (best) buy(s, best.g, 60);
    sail(s, best ? best.to : (s.at + 1) % PORTS.length, rng);
  }
  for (const g of GOODS) sell(s, g.id, 999);
  return s;
}

describe('Cargo Captain', () => {
  it('there is money in trade, and careful captains beat reckless ones', () => {
    let smart = 0, reckless = 0, dump = 0;
    for (let seed = 1; seed < 50; seed++) {
      const s = play(seed, 'smart');
      expect(s.voyage).toBe(VOYAGES);
      smart += cargoScore(s);
      reckless += cargoScore(play(seed, 'reckless'));
      dump += cargoScore(play(seed, 'dump'));
      expect(profit(s)).toBeGreaterThan(0);
    }
    console.log('scores', smart / 49, reckless / 49, dump / 49);
    expect(smart / 49).toBeGreaterThan(65);
    expect(smart).toBeGreaterThan(reckless);
  });

  it('losses name a cause and every takeaway has a number', () => {
    for (let seed = 1; seed < 25; seed++) {
      const s = play(seed, 'reckless');
      if (cargoScore(s) < 45) expect(lossCause(s)).toBeTruthy();
      expect(takeaway(s)).toMatch(/HK\$\d/);
    }
  });
});
