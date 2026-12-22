/**
 * Market Sweep (Covered Market): three shopping trips against the clock. Walk between stalls
 * (walking takes time), compare the unit price on every tag and buy what's on the list. Watch for
 * shrinkflation (same price, smaller pack), multibuys that cost more than singles and prices that
 * crept up since last week; grab a coupon when one flies past. Anything you don't get in time,
 * you buy at the pricey express shop on the way home. Pure model (tests/sims/marketSweep.test.ts);
 * the screen is src/activities/kinds/games/MarketSweep.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const TRIPS = 3;
export const TRIP_SECONDS = 45;
export const WALK_SECONDS_PER_STEP = 1.1;
export const EXPRESS_MARKUP = 1.45;
export const MEALS_PER_TRIP = 6;
/** Entry: two shorter lists with more time and a quicker walk. */
export const EASY = { trips: 2, seconds: 75, items: 4, step: 0.7 } as const;

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  /** Unit for unit prices ('g', 'ml' or 'each'). */
  unit: 'g' | 'ml' | 'each';
  /** How much the list needs. */
  need: number;
  /** A fair price per unit (pence). */
  fair: number;
  sizes: number[];
}

export const ITEMS: ItemDef[] = [
  { id: 'rice', name: 'Rice', icon: '🍚', unit: 'g', need: 1000, fair: 0.18, sizes: [500, 1000, 2000] },
  { id: 'eggs', name: 'Eggs', icon: '🥚', unit: 'each', need: 12, fair: 22, sizes: [6, 12] },
  { id: 'milk', name: 'Milk', icon: '🥛', unit: 'ml', need: 2000, fair: 0.06, sizes: [1000, 2000] },
  { id: 'pasta', name: 'Pasta', icon: '🍝', unit: 'g', need: 1000, fair: 0.14, sizes: [500, 1000] },
  { id: 'apples', name: 'Apples', icon: '🍎', unit: 'each', need: 6, fair: 30, sizes: [1, 6] },
  { id: 'cheese', name: 'Cheese', icon: '🧀', unit: 'g', need: 400, fair: 0.9, sizes: [200, 400] },
  { id: 'bread', name: 'Bread', icon: '🍞', unit: 'each', need: 2, fair: 120, sizes: [1] },
  { id: 'beans', name: 'Beans', icon: '🥫', unit: 'each', need: 4, fair: 70, sizes: [1, 4] },
];

export type Trick = 'shrink' | 'multibuy' | 'rose' | null;
export interface Offer {
  id: number;
  item: string;
  stall: number;
  size: number;
  /** Price of one pack, pence. */
  price: number;
  trick: Trick;
  /** For 'multibuy': how many packs for `price`. */
  multi?: number;
  /** For 'shrink': the old size; for 'rose': last week's price. */
  was?: number;
  coupon?: number;
  /** Advanced: the tag leaves the unit price off, so you work it out. */
  noUnit?: boolean;
}

export interface Stall {
  id: number;
  name: string;
  x: number;
  y: number;
}

export const STALLS: Stall[] = [
  { id: 0, name: 'Fresh & Co', x: 0, y: 0 },
  { id: 1, name: 'Dairy Barn', x: 1, y: 0 },
  { id: 2, name: 'Grain Store', x: 2, y: 0 },
  { id: 3, name: 'Fruit Stand', x: 0, y: 1 },
  { id: 4, name: 'Bakers Row', x: 1, y: 1 },
  { id: 5, name: 'Bargain Bins', x: 2, y: 1 },
];

export interface SweepState {
  level?: Difficulty;
  trips: number;
  seconds: number;
  items: number;
  step: number;
  trip: number;
  list: string[];
  offers: Offer[];
  at: number;
  /** Seconds left walking to `walkTo`. */
  walking: number;
  walkTo: number;
  bought: Record<string, { offer: Offer; packs: number; cost: number }>;
  t: number;
  coupons: { item: string; stall: number; off: number }[];
  spent: number;
  /** What the same list would cost at the best price on show (per trip, summed). */
  best: number;
  express: number;
  trapped: { shrink: number; multibuy: number; rose: number };
  results: { spent: number; best: number; secondsLeft: number; express: string[] }[];
}

/** Packs needed to cover what the list needs, and what that costs. */
export function cover(o: Offer, need: number): { packs: number; cost: number } {
  if (o.trick === 'multibuy' && o.multi) {
    const bundles = Math.ceil(need / (o.size * o.multi));
    return { packs: bundles * o.multi, cost: bundles * o.price - (o.coupon ?? 0) };
  }
  const packs = Math.ceil(need / o.size);
  return { packs, cost: packs * o.price - (o.coupon ?? 0) };
}

export const itemDef = (id: string) => ITEMS.find((i) => i.id === id)!;

/** Unit price shown on the tag (pence per 100 g/ml, or per item). */
export function unitPrice(o: Offer): number {
  const d = itemDef(o.item);
  const per = o.trick === 'multibuy' && o.multi ? o.price / (o.size * o.multi) : o.price / o.size;
  return d.unit === 'each' ? per : per * 100;
}

export function newSweep(level?: Difficulty): SweepState {
  const size = level === 'entry' ? EASY : { trips: TRIPS, seconds: TRIP_SECONDS, items: 6, step: WALK_SECONDS_PER_STEP };
  return { level, ...size, trip: 0, list: [], offers: [], at: 4, walking: 0, walkTo: 4, bought: {}, t: 0, coupons: [], spent: 0, best: 0, express: 0, trapped: { shrink: 0, multibuy: 0, rose: 0 }, results: [] };
}

/** A new trip: a fresh list of six items, each on sale at two or three stalls, with tricks mixed in. */
export function startTrip(s: SweepState, rng: Rng) {
  s.list = rng.shuffle(ITEMS.map((i) => i.id)).slice(0, s.items);
  s.offers = [];
  s.bought = {};
  s.t = 0;
  s.walking = 0;
  s.coupons = [];
  let id = s.trip * 100;
  for (const item of s.list) {
    const d = itemDef(item);
    const stalls = rng.shuffle(STALLS.map((x) => x.id)).slice(0, rng.int(2, 3));
    const tricks: Trick[] = rng.shuffle((s.level === 'entry' ? ['shrink', 'multibuy', null, null, null] : ['shrink', 'multibuy', 'rose', null, null]) as Trick[]);
    stalls.forEach((stall, k) => {
      const size = rng.pick(d.sizes);
      const unitFair = d.fair * rng.range(0.85, 1.2);
      let price = Math.max(10, Math.round(size * unitFair));
      const trick = k === 0 ? null : tricks[k];
      const o: Offer = { id: id++, item, stall, size, price, trick };
      if (trick === 'shrink' && size > 1) {
        // Same price as the old pack, 10 to 20% less inside
        o.was = size;
        o.size = Math.min(size - 1, Math.round(size * rng.range(0.8, 0.9)));
      } else if (trick === 'multibuy') {
        o.multi = 3;
        // "3 for" costs a little more than three singles at the fair price
        o.price = Math.round(price * 3 * rng.range(1.04, 1.15));
      } else if (trick === 'rose') {
        o.was = price;
        price = Math.round(price * rng.range(1.15, 1.3));
        o.price = price;
      } else if (trick === 'shrink') o.trick = null;
      if (s.level === 'advanced') o.noUnit = o.trick === 'multibuy' || rng.chance(0.35);
      s.offers.push(o);
    });
  }
  s.best = s.list.reduce((t, item) => t + Math.min(...s.offers.filter((o) => o.item === item).map((o) => cover(o, itemDef(item).need).cost)), 0);
}

export function walk(s: SweepState, to: number) {
  if (to === s.at && !s.walking) return;
  const a = STALLS[s.walking ? s.walkTo : s.at], b = STALLS[to];
  s.walkTo = to;
  s.walking = (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) * s.step;
}

/** A coupon flies past: tap to keep it (money off one offer). */
export function spawnCoupon(s: SweepState, rng: Rng): { item: string; stall: number; off: number } | null {
  const open = s.offers.filter((o) => !s.bought[o.item] && !o.coupon);
  if (!open.length) return null;
  const o = rng.pick(open);
  const c = { item: o.item, stall: o.stall, off: rng.pick([10, 20, 30, 50]) };
  return c;
}

export function grabCoupon(s: SweepState, c: { item: string; stall: number; off: number }) {
  const o = s.offers.find((x) => x.item === c.item && x.stall === c.stall);
  if (o) o.coupon = c.off;
}

export function tick(s: SweepState, dt: number) {
  s.t += dt;
  if (s.walking > 0) {
    s.walking -= dt;
    if (s.walking <= 0) (s.walking = 0), (s.at = s.walkTo);
  }
}

export function buy(s: SweepState, o: Offer): { packs: number; cost: number } | null {
  if (s.walking || o.stall !== s.at || s.bought[o.item]) return null;
  const c = cover(o, itemDef(o.item).need);
  s.bought[o.item] = { offer: o, ...c };
  // A trick only counts against you when it cost more than the best way to buy that item
  const best = Math.min(...s.offers.filter((x) => x.item === o.item).map((x) => cover({ ...x, coupon: 0 }, itemDef(o.item).need).cost));
  if (o.trick && c.cost + (o.coupon ?? 0) > best) s.trapped[o.trick]++;
  return c;
}

/** End of a trip: anything missing comes from the express shop at a markup. */
export function endTrip(s: SweepState) {
  const missing = s.list.filter((i) => !s.bought[i]);
  let spent = Object.values(s.bought).reduce((t, b) => t + b.cost, 0);
  for (const m of missing) {
    const d = itemDef(m);
    const cost = Math.round(d.need * d.fair * EXPRESS_MARKUP);
    spent += cost;
    s.express += cost;
  }
  s.spent += spent;
  s.results.push({ spent, best: s.best, secondsLeft: Math.max(0, s.seconds - s.t), express: missing.map((m) => itemDef(m).name) });
  s.trip++;
}

export const done = (s: SweepState) => s.trip >= s.trips;
/** The cheapest way on show to cover what the list needs of an item. */
export const bestOffer = (s: SweepState, item: string) => {
  const need = itemDef(item).need;
  return s.offers.filter((o) => o.item === item).sort((a, b) => cover(a, need).cost - cover(b, need).cost)[0];
};
export const listDone = (s: SweepState) => s.list.every((i) => s.bought[i]);
export const bestTotal = (s: SweepState) => s.results.reduce((t, r) => t + r.best, 0);
export const perMeal = (s: SweepState, pence: number) => pence / (s.trips * MEALS_PER_TRIP);

/** 0..100: how close to the best possible basket (80) plus time left over (20). */
export function sweepScore(s: SweepState): number {
  const best = bestTotal(s);
  if (!best) return 0;
  const over = s.spent / best - 1;
  const price = Math.max(0, 1 - over / 0.35);
  const time = s.results.reduce((t, r) => t + r.secondsLeft, 0) / (s.trips * s.seconds);
  return Math.round(Math.max(0, Math.min(100, price * 80 + Math.min(1, time * 2.5) * 20)));
}

export const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

export function lossCause(s: SweepState): string | undefined {
  if (sweepScore(s) >= 45) return undefined;
  const over = s.spent - bestTotal(s);
  if (s.express > over * 0.5) return `The clock beat you: ${gbp(s.express)} went on missing items from the express shop at about 45% over market prices.`;
  const t = s.trapped;
  const worst = (Object.keys(t) as (keyof typeof t)[]).sort((a, b) => t[b] - t[a])[0];
  const name = worst === 'shrink' ? 'shrunken packs' : worst === 'multibuy' ? '"3 for" multibuys that cost more than singles' : 'prices that had crept up since last week';
  return `You paid ${gbp(over)} more than the best basket on show, mostly through ${name}. The unit price on the tag gives them away.`;
}

export function takeaway(s: SweepState): string {
  const over = s.spent - bestTotal(s);
  if (s.trapped.shrink) return `Shrinkflation caught you ${s.trapped.shrink} time${s.trapped.shrink > 1 ? 's' : ''}: same price, less inside. Your meals cost ${gbp(perMeal(s, s.spent))} each against ${gbp(perMeal(s, bestTotal(s)))} for the best basket. Compare the unit price (per 100 g or per item), not the pack price.`;
  if (s.trapped.multibuy) return `A "3 for" deal isn't always a deal: you paid more than three singles would have cost. Your meals cost ${gbp(perMeal(s, s.spent))} each; the best basket was ${gbp(perMeal(s, bestTotal(s)))}.`;
  if (over <= 0) return `Coupons took you ${gbp(-over)} under the best basket on show: ${gbp(perMeal(s, s.spent))} a meal. Comparing unit prices finds the best stall; a coupon on top is a real saving only on things you were buying anyway.`;
  return `Your meals cost ${gbp(perMeal(s, s.spent))} each, ${gbp(over)} over the best basket in total. The small unit price on every tag is the fastest way to compare different pack sizes.`;
}
