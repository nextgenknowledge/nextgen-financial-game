import { describe, expect, it } from 'vitest';
import { makeRng } from '@/game/rng';
import { DAYS, DEAL_DAY, PRODUCTS, changeOptions, closeDay, customersFor, demandFor, giveChange, lossCause, newShop, over, placeOrder, profit, refPrice, shopScore, serve, stock, takeaway, type ShopState } from '@/game/sims/shopkeeper';

function play(seed: number, how: 'smart' | 'greedy' | 'deal' | 'sloppy') {
  const rng = makeRng(seed);
  const s: ShopState = newShop();
  while (!over(s)) {
    for (const p of PRODUCTS) {
      s.price[p.id] = Math.round(refPrice(s, p) * (how === 'greedy' ? 1.35 : 1) * 10) / 10;
      const want = Math.round(demandFor(s, p) * 1.05);
      s.order[p.id] = how === 'greedy' ? want * 2 : Math.max(0, want - stock(s, p.id));
    }
    if (!placeOrder(s, how === 'deal' && s.day === DEAL_DAY)) for (const p of PRODUCTS) s.order[p.id] = 0;
    for (const c of customersFor(s, rng)) {
      const t = serve(s, c);
      if (c.note && t > 0 && c.note > t) {
        const opts = changeOptions(t, c.note, rng);
        const right = Math.round((c.note - t) * 100) / 100;
        giveChange(s, t, c.note, how === 'sloppy' && rng.chance(0.5) ? Math.max(...opts) : right);
      }
    }
    closeDay(s);
  }
  return s;
}

describe('Shopkeeper', () => {
  it('change options always include the right answer, four distinct positives', () => {
    const rng = makeRng(3);
    for (let k = 0; k < 200; k++) {
      const total = Math.round(rng.range(0.5, 4.5) * 100) / 100;
      const note = rng.pick([5, 10, 20]);
      const o = changeOptions(total, note, rng);
      expect(o).toContain(Math.round((note - total) * 100) / 100);
      expect(new Set(o).size).toBe(4);
      for (const v of o) expect(v).toBeGreaterThan(0);
    }
  });

  it('sensible ordering beats overstocking, the bulk deal and sloppy change', () => {
    let smart = 0;
    const other = { greedy: 0, deal: 0, sloppy: 0 };
    for (let seed = 1; seed < 40; seed++) {
      const s = play(seed, 'smart');
      expect(s.day).toBe(DAYS + 1);
      smart += profit(s);
      for (const k of Object.keys(other) as (keyof typeof other)[]) {
        const o = play(seed, k);
        other[k] += profit(o);
        if (shopScore(o) < 45) expect(lossCause(o)).toBeTruthy();
        expect(takeaway(o)).toMatch(/£\d/);
      }
    }
    expect(smart / 39).toBeGreaterThan(30);
    for (const v of Object.values(other)) expect(smart).toBeGreaterThan(v);
    console.log('avg profit', smart / 39, other);
  });
});
