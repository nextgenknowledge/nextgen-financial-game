/**
 * Night Market Rush (Temple Street Night Market): run a fish-ball stall for five nights. Each
 * afternoon read the weather and crowd forecast and buy the night's fish balls (they don't keep).
 * At night, serve the queue as fast as you can and move the chalkboard price as the crowd changes.
 * A rival cuts prices, rain empties the street and a food critic drops by. Pure model
 * (tests/sims/nightRush.test.ts); the screen is src/activities/kinds/games/NightRush.tsx.
 */
import type { Rng } from '../rng';

export const NIGHTS = 5;
export const NIGHT_SECONDS = 24;
export const COST = 5;
export const BATCH = 10;
export const REF_PRICE = 18;
export const PATIENCE = 6;
export const COOK_SECONDS = 0.55;
export const START_CASH = 300;
export const STALL_FEE = 40;

export type Crowd = 'quiet' | 'normal' | 'festival';
export interface Night {
  crowd: Crowd;
  rainChance: number;
  rain: boolean;
  rival: boolean;
  critic: boolean;
}

export interface Customer {
  id: number;
  wait: number;
}

export interface RushState {
  night: number;
  nights: Night[];
  cash: number;
  stock: number;
  price: number;
  queue: Customer[];
  t: number;
  cook: number;
  nextId: number;
  served: number;
  walked: number;
  wasted: number;
  revenue: number;
  costs: number;
  buzz: number;
  criticWait: number[];
  tonight: { served: number; walked: number; revenue: number; bought: number };
  log: { night: number; profit: number; served: number; walked: number; wasted: number }[];
}

const CROWD_RATE: Record<Crowd, number> = { quiet: 0.55, normal: 0.9, festival: 1.45 };

export function newRush(rng: Rng): RushState {
  const crowds: Crowd[] = rng.shuffle(['quiet', 'normal', 'normal', 'festival', 'festival']);
  const rainNight = rng.int(0, NIGHTS - 1);
  const nights: Night[] = crowds.map((crowd, i) => {
    const rain = i === rainNight;
    // Forecasts aren't perfect: the rainy night shows a high chance, others usually low
    const rainChance = rain ? rng.pick([60, 70, 80]) : rng.pick([10, 10, 20, 30, 40]);
    return { crowd, rainChance, rain, rival: i >= 2, critic: i === 3 };
  });
  return { night: 0, nights, cash: START_CASH, stock: 0, price: REF_PRICE, queue: [], t: 0, cook: 0, nextId: 0, served: 0, walked: 0, wasted: 0, revenue: 0, costs: 0, buzz: 1, criticWait: [], tonight: { served: 0, walked: 0, revenue: 0, bought: 0 }, log: [] };
}

export const tonight = (s: RushState) => s.nights[s.night];
export const RIVAL_PRICE = 14;

/** Customers arriving per second at a price. */
export function arrivalRate(s: RushState, price = s.price): number {
  const n = tonight(s);
  const r = price / REF_PRICE;
  let rate = CROWD_RATE[n.crowd] * Math.max(0.05, 1.6 - 0.6 * r * r) * s.buzz;
  if (n.rain) rate *= 0.4;
  if (n.rival && price > RIVAL_PRICE + 2) rate *= 0.7;
  return rate;
}
/** What the forecast suggests (expected customers tonight at today's price, before rain). */
export function forecastCustomers(s: RushState, price = s.price): number {
  const n = tonight(s);
  const dry = arrivalRate({ ...s, nights: s.nights.map((x, i) => (i === s.night ? { ...x, rain: false } : x)) }, price) * NIGHT_SECONDS;
  return Math.round(dry * (1 - (n.rainChance / 100) * 0.6));
}

/** Buy fish balls for tonight in batches of 10. */
export function buyBatch(s: RushState, n = 1): boolean {
  const cost = n * BATCH * COST;
  if (s.cash < cost) return false;
  s.cash -= cost;
  s.costs += cost;
  s.stock += n * BATCH;
  s.tonight.bought += n * BATCH;
  return true;
}

export function openNight(s: RushState) {
  s.cash -= STALL_FEE;
  s.costs += STALL_FEE;
  s.t = 0;
  s.queue = [];
  s.cook = 0;
}

/** Time passes at night: new customers join, impatient ones leave. */
export function tick(s: RushState, dt: number, rng: Rng): { arrived: number; left: number } {
  s.t += dt;
  s.cook = Math.max(0, s.cook - dt);
  let arrived = 0, left = 0;
  if (s.t < NIGHT_SECONDS && rng.next() < arrivalRate(s) * dt) {
    s.queue.push({ id: s.nextId++, wait: 0 });
    arrived++;
  }
  for (const c of s.queue) c.wait += dt;
  const keep = s.queue.filter((c) => c.wait < PATIENCE);
  left = s.queue.length - keep.length;
  s.walked += left;
  s.tonight.walked += left;
  s.queue = keep;
  return { arrived, left };
}

export type ServeResult = 'served' | 'busy' | 'empty' | 'sold-out';
export function serve(s: RushState): ServeResult {
  if (!s.queue.length) return 'empty';
  if (s.cook > 0) return 'busy';
  if (s.stock <= 0) return 'sold-out';
  const c = s.queue.shift()!;
  if (tonight(s).critic) s.criticWait.push(c.wait);
  s.stock--;
  s.cash += s.price;
  s.revenue += s.price;
  s.served++;
  s.tonight.served++;
  s.tonight.revenue += s.price;
  s.cook = COOK_SECONDS;
  return 'served';
}

export const nightOver = (s: RushState) => s.t >= NIGHT_SECONDS && (!s.queue.length || s.stock <= 0);

/** Close up: leftover fish balls are thrown away; the critic's review lands. */
export function closeNight(s: RushState): { profit: number; review: 'rave' | 'meh' | null } {
  const n = tonight(s);
  s.wasted += s.stock;
  s.walked += s.queue.length;
  s.tonight.walked += s.queue.length;
  const profit = s.tonight.revenue - s.tonight.bought * COST - STALL_FEE;
  s.log.push({ night: s.night + 1, profit, served: s.tonight.served, walked: s.tonight.walked, wasted: s.stock });
  let review: 'rave' | 'meh' | null = null;
  if (n.critic) {
    const avg = s.criticWait.length ? s.criticWait.reduce((a, b) => a + b, 0) / s.criticWait.length : PATIENCE;
    review = avg < 2.5 && s.tonight.walked < 4 ? 'rave' : 'meh';
    s.buzz = review === 'rave' ? 1.35 : 0.9;
  }
  s.stock = 0;
  s.queue = [];
  s.night++;
  s.tonight = { served: 0, walked: 0, revenue: 0, bought: 0 };
  return { profit, review };
}

export const finished = (s: RushState) => s.night >= NIGHTS;
export const profit = (s: RushState) => s.cash - START_CASH;
export const TARGET = 900;

export function rushScore(s: RushState): number {
  return Math.round(Math.max(0, Math.min(100, 20 + (80 * profit(s)) / TARGET)));
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: RushState): string | undefined {
  if (rushScore(s) >= 45) return undefined;
  if (s.wasted * COST > 250) return `${s.wasted} fish balls went in the bin (${hk(s.wasted * COST)}). Buying more than the forecast crowd will eat is money thrown away.`;
  if (s.walked > s.served * 0.4) return `${s.walked} customers gave up waiting or found you sold out. Too little stock, or too low a price for a long queue.`;
  return `Your stall made ${hk(profit(s))} over ${NIGHTS} nights. Prices below about ${hk(COST * 2)} barely cover the fish balls and the ${hk(STALL_FEE)} nightly pitch fee.`;
}

export function takeaway(s: RushState): string {
  const margin = s.revenue ? Math.round((profit(s) / s.revenue) * 100) : 0;
  return `You sold ${s.served} cups and kept ${margin}% of what you took as profit, after ${hk(s.costs)} on fish balls and pitch fees. ${s.wasted ? `${s.wasted} unsold fish balls cost ${hk(s.wasted * COST)}: ` : ''}Profit is what's left after every cost, and stock you can't sell is a cost too.`;
}
