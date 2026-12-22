/**
 * Drop Day (Style Studio): three limited drops of your own streetwear. Before each one choose the
 * fabric, how many to make and the price; during it, sales tick in live and you can reprice,
 * restock or mark down as hype rises and falls. Leftovers clear below cost. Pure model
 * (tests/sims/dropDay.test.ts); the screen is src/activities/kinds/games/DropDay.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DROPS = 3;
export const DROP_SECONDS = 35;
export const START_CASH = 1500;
/** Entry runs two drops, and fewer surprises. */
export const EASY_DROPS = 2;
/** Advanced: this share of buyers send theirs back, and returned shirts go to clearance. */
export const RETURNS = 0.12;
export const RESTOCK = { units: 40, delay: 5, premium: 1.35 } as const;
/** Leftovers sell at this share of what they cost to make. */
export const CLEARANCE = 0.3;

export type Fabric = 'basic' | 'premium';
export const FABRICS: Record<Fabric, { name: string; cost: number; appeal: number; blurb: string }> = {
  basic: { name: 'Basic cotton', cost: 9, appeal: 1, blurb: 'Cheap to make. Buyers like it, they don\'t love it.' },
  premium: { name: 'Heavyweight premium', cost: 16, appeal: 1.6, blurb: 'Costs more, but people will pay up for it.' },
};

/** The price buyers have in mind for each fabric; much above it and sales fall off fast. */
export const FAIR_PRICE: Record<Fabric, number> = { basic: 28, premium: 45 };
const ELASTICITY = 2.2;

export interface DropPlan {
  fabric: Fabric;
  units: number;
  price: number;
}

export interface DropState {
  level?: Difficulty;
  drops: number;
  drop: number;
  cash: number;
  /** Live drop. */
  plan: DropPlan | null;
  stock: number;
  t: number;
  hype: number;
  sold: number;
  revenue: number;
  cost: number;
  /** Buyers who wanted one when you were sold out. */
  missed: number;
  incoming: { units: number; at: number }[];
  results: { plan: DropPlan; sold: number; left: number; revenue: number; cost: number; missed: number; soldOutAt: number | null; clearance: number; returned: number }[];
  soldOutAt: number | null;
  lost: null | { cause: string };
}

export function newStudio(level?: Difficulty): DropState {
  return { level, drops: level === 'entry' ? EASY_DROPS : DROPS, drop: 0, cash: START_CASH, plan: null, stock: 0, t: 0, hype: 1, sold: 0, revenue: 0, cost: 0, missed: 0, incoming: [], results: [], soldOutAt: null, lost: null };
}

export const unitCost = (f: Fabric) => FABRICS[f].cost;

/** Units you need to sell at this price to cover making them. */
export const breakEven = (p: DropPlan) => Math.ceil((p.units * unitCost(p.fabric)) / Math.max(1, p.price));

/** Roughly how many would sell at this price if nothing unusual happens. */
export const likelySales = (p: DropPlan) => Math.round(demandRate(p, 1) * DROP_SECONDS);

/** Start a drop: pay to make the run. False when you can't afford it. */
export function launch(s: DropState, p: DropPlan): boolean {
  const cost = p.units * unitCost(p.fabric);
  if (cost > s.cash) return false;
  s.cash -= cost;
  s.plan = { ...p };
  s.stock = p.units;
  s.t = 0;
  s.hype = 1;
  s.sold = 0;
  s.revenue = 0;
  s.cost = cost;
  s.missed = 0;
  s.incoming = [];
  s.soldOutAt = null;
  return true;
}

/** Buyers a second at this price and hype. */
export function demandRate(p: DropPlan, hype: number): number {
  const base = 3 * FABRICS[p.fabric].appeal;
  const over = p.price / FAIR_PRICE[p.fabric];
  // Past about 1.3 times what buyers expect, most simply walk away (nobody pays double)
  const walkAway = Math.max(0, 1 - Math.max(0, over - 1.3) / 0.7);
  // Going below half the usual price finds no more buyers: only so many people want a shirt
  return base * hype * Math.pow(1 / Math.max(0.5, over), ELASTICITY) * walkAway;
}

export type DropEvent = { kind: 'influencer' | 'rival' | 'viral' | 'cold'; text: string } | null;

/** One tick of selling. `rng` drives the buyers and the hype swings. */
export function tick(s: DropState, dt: number, rng: Rng): DropEvent {
  const p = s.plan;
  if (!p) return null;
  s.t += dt;
  // Restocks arriving
  for (const r of s.incoming) if (r.at <= s.t) s.stock += r.units;
  s.incoming = s.incoming.filter((r) => r.at > s.t);
  // Hype drifts back toward normal; now and then something moves it
  s.hype += (1 - s.hype) * dt * 0.08;
  let ev: DropEvent = null;
  if (rng.next() < dt * (s.level === 'entry' ? 0.05 : 0.09)) {
    const r = rng.next();
    if (r < 0.35) ev = { kind: 'influencer', text: 'A big creator just wore your drop. Demand is spiking!' };
    else if (r < 0.6) ev = { kind: 'rival', text: 'A rival brand dropped the same day. Buyers are split.' };
    else if (r < 0.8) ev = { kind: 'viral', text: 'Your drop is trending. Everyone wants one!' };
    else ev = { kind: 'cold', text: 'A cold snap: nobody wants T-shirts this week.' };
    s.hype = Math.max(0.3, Math.min(3, s.hype * (ev.kind === 'influencer' ? 1.9 : ev.kind === 'viral' ? 2.4 : ev.kind === 'rival' ? 0.55 : 0.6)));
  }
  const want = demandRate(p, s.hype) * dt * (0.7 + rng.next() * 0.6);
  const sell = Math.min(s.stock, want);
  s.stock -= sell;
  s.sold += sell;
  s.revenue += sell * p.price;
  s.cash += sell * p.price;
  if (want > sell) s.missed += want - sell;
  if (s.stock < 0.5 && s.soldOutAt === null) s.soldOutAt = s.t;
  return ev;
}

/** Order more mid-drop: costs more per unit (rush job) and takes a few seconds to arrive. */
export function restock(s: DropState): boolean {
  const p = s.plan;
  if (!p) return false;
  const cost = Math.round(RESTOCK.units * unitCost(p.fabric) * RESTOCK.premium);
  if (cost > s.cash) return false;
  s.cash -= cost;
  s.cost += cost;
  s.incoming.push({ units: RESTOCK.units, at: s.t + RESTOCK.delay });
  if (s.soldOutAt !== null && s.stock < 0.5) s.soldOutAt = null;
  return true;
}

export function setPrice(s: DropState, price: number) {
  if (s.plan) s.plan.price = Math.max(5, Math.round(price));
}

/** End the drop: leftovers go to clearance, the books close. */
export function closeDrop(s: DropState) {
  const p = s.plan;
  if (!p) return;
  // Returns: refunded in full, and the shirts come back too late to sell at full price
  const returned = s.level === 'advanced' ? Math.round(s.sold * RETURNS) : 0;
  const refund = s.sold > 0 ? returned * (s.revenue / s.sold) : 0;
  s.cash -= refund;
  s.revenue -= refund;
  const left = Math.round(s.stock + s.incoming.reduce((t, r) => t + r.units, 0)) + returned;
  const clearance = left * unitCost(p.fabric) * CLEARANCE;
  s.cash += clearance;
  s.revenue += clearance;
  s.results.push({ plan: { ...p }, sold: Math.round(s.sold), left, revenue: s.revenue, cost: s.cost, missed: Math.round(s.missed), soldOutAt: s.soldOutAt, clearance, returned });
  s.plan = null;
  s.drop++;
  // Too little cash for even a small run: the studio closes
  if (s.drop < s.drops && s.cash < 20 * FABRICS.basic.cost) s.lost = { cause: `Out of money after drop ${s.drop}: you made ${s.results[s.results.length - 1].plan.units} and sold only ${Math.round(s.sold)}, so the rest went to clearance at a loss.` };
}

export const profit = (s: DropState) => s.cash - START_CASH;

/** Profit a drop that earns full marks. */
export const GREAT_DROP = 1900;

/** 0..100: profit against a great run. */
export function dropScore(s: DropState): number {
  if (s.lost) return 10;
  return Math.round(Math.max(0, Math.min(100, (profit(s) / (GREAT_DROP * s.drops)) * 100)));
}

export function takeaway(s: DropState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const left = s.results.reduce((t, r) => t + r.left, 0);
  const missed = s.results.reduce((t, r) => t + r.missed, 0);
  const sunk = s.results.reduce((t, r) => t + r.left * unitCost(r.plan.fabric) * (1 - CLEARANCE), 0);
  const fast = s.results.find((r) => r.soldOutAt !== null && r.soldOutAt < DROP_SECONDS * 0.4);
  if (sunk > 150) return `${left} shirts were left over and cleared below cost, losing ${usd(sunk)}. Making less and restocking if it sells costs a little more per shirt but risks far less.`;
  if (fast) return `A drop at ${usd(fast.plan.price)} sold out in ${Math.round(fast.soldOutAt!)} seconds, with about ${missed} buyers turned away. When something sells out that fast, the price was too low.`;
  return `You made ${usd(profit(s))} across ${s.results.length} drops. Profit is price minus cost on every unit you sell, minus whatever you can't sell.`;
}
