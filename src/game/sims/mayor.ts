/**
 * Mayor for a Year (Town Hall): set the tax rate and place public services on a 5×5 map of the
 * park's neighbourhoods. Taxes pay for services; services make people happy where they reach.
 * Storms force a choice: borrow (a city bond, repaid with interest), raise taxes, or close a
 * service. Pure model (tests/sims/mayor.test.ts); the screen is
 * src/activities/kinds/games/Mayor.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const SIZE = 5;
export const MONTHS = 12;
export const MONTH_SECONDS = 9;
export const DEBT_LIMIT = 400_000;
export const BOND_RATE = 0.06;
/** Entry governs for eight months, with three kinds of service. */
export const EASY_MONTHS = 8;
export const EASY_SERVICES: Service[] = ['park', 'bus', 'school'];
/** Advanced: past this much debt the city's credit rating drops and all its borrowing costs more. */
export const DOWNGRADE_AT = 120_000;
export const JUNK_RATE = 0.1;

export type Service = 'school' | 'clinic' | 'bus' | 'fire' | 'park';
export const SERVICES: Record<Service, { name: string; icon: string; build: number; upkeep: number; boost: number; reach: number }> = {
  school: { name: 'School', icon: '🏫', build: 90_000, upkeep: 9_000, boost: 14, reach: 1 },
  clinic: { name: 'Clinic', icon: '🩺', build: 70_000, upkeep: 8_000, boost: 12, reach: 1 },
  bus: { name: 'Bus line', icon: '🚌', build: 40_000, upkeep: 5_000, boost: 8, reach: 2 },
  fire: { name: 'Fire station', icon: '🚒', build: 60_000, upkeep: 6_000, boost: 6, reach: 2 },
  park: { name: 'Green park', icon: '🌳', build: 25_000, upkeep: 2_000, boost: 7, reach: 1 },
};

export interface Tile {
  name: string;
  pop: number;
  service: Service | null;
  /** Storm damage waiting to be fixed (lowers happiness here). */
  damaged: boolean;
}

export type EventCard =
  | { kind: 'storm'; tiles: number[]; cost: number }
  | { kind: 'petition'; tile: number; want: Service }
  | { kind: 'grant'; amount: number; condition: Service };

export interface MayorState {
  level?: Difficulty;
  months: number;
  /** What the city pays to borrow now. */
  bondRate: number;
  month: number;
  tiles: Tile[];
  treasury: number;
  debt: number;
  /** Property tax rate (% of a home's value a year, roughly). */
  tax: number;
  happy: number;
  interestPaid: number;
  servicesBuilt: number;
  revenue: number;
  spending: number;
  lost: null | { cause: string };
  log: string[];
}

const NAMES = ['Northgate', 'Elm Row', 'Mill Hill', 'Lakeside', 'Old Town', 'Harbor Rd', 'Fountain Sq', 'Oak Park', 'Rail Yards', 'Riverside', 'Market St', 'Hilltop', 'Civic Ctr', 'Bay View', 'Pine Hollow', 'Southside', 'Canal St', 'Midtown', 'Brookfield', 'West End', 'Garden Row', 'Union Sq', 'Kite Hill', 'Ferry Lane', 'Stone Gate'];

export function newCity(rng: Rng, level?: Difficulty): MayorState {
  const tiles: Tile[] = NAMES.map((name, i) => {
    const x = i % SIZE;
    const y = Math.floor(i / SIZE);
    const central = 2 - Math.max(Math.abs(x - 2), Math.abs(y - 2));
    return { name, pop: Math.round((800 + central * 900 + rng.next() * 700) / 50) * 50, service: null, damaged: false };
  });
  const s: MayorState = { level, months: level === 'entry' ? EASY_MONTHS : MONTHS, bondRate: BOND_RATE, month: 0, tiles, treasury: 250_000, debt: 0, tax: 1.0, happy: 55, interestPaid: 0, servicesBuilt: 0, revenue: 0, spending: 0, lost: null, log: [] };
  s.happy = cityHappiness(s);
  return s;
}

export const population = (s: MayorState) => s.tiles.reduce((t, x) => t + x.pop, 0);

/** Happiness of one neighbourhood: services in reach lift it, taxes and damage pull it down. */
export function tileHappiness(s: MayorState, i: number): number {
  const x = i % SIZE;
  const y = Math.floor(i / SIZE);
  let h = 40;
  s.tiles.forEach((t, j) => {
    if (!t.service) return;
    const sv = SERVICES[t.service];
    const d = Math.max(Math.abs((j % SIZE) - x), Math.abs(Math.floor(j / SIZE) - y));
    if (d <= sv.reach) h += sv.boost * (d === 0 ? 1 : 0.6);
  });
  h -= Math.max(0, s.tax - 1) * 22;
  h += Math.max(0, 1 - s.tax) * 6;
  if (s.tiles[i].damaged) h -= 20;
  return Math.max(0, Math.min(100, h));
}

export function cityHappiness(s: MayorState): number {
  const pop = population(s);
  return Math.round(s.tiles.reduce((t, _, i) => t + tileHappiness(s, i) * s.tiles[i].pop, 0) / pop);
}

/** Property tax collected in a month: about $1.50 a resident at the 1% base rate. */
export const monthlyRevenue = (s: MayorState) => Math.round(population(s) * 1.5 * s.tax);
export const monthlyUpkeep = (s: MayorState) => s.tiles.reduce((t, x) => t + (x.service ? SERVICES[x.service].upkeep : 0), 0);

export function build(s: MayorState, i: number, svc: Service): boolean {
  const t = s.tiles[i];
  if (t.service || s.treasury < SERVICES[svc].build) return false;
  s.treasury -= SERVICES[svc].build;
  s.spending += SERVICES[svc].build;
  t.service = svc;
  s.servicesBuilt++;
  s.happy = cityHappiness(s);
  return true;
}

export function close(s: MayorState, i: number) {
  if (!s.tiles[i].service) return;
  s.tiles[i].service = null;
  s.happy = cityHappiness(s);
}

export function setTax(s: MayorState, rate: number) {
  s.tax = Math.max(0.4, Math.min(2.2, Math.round(rate * 20) / 20));
  s.happy = cityHappiness(s);
}

/** Pay for storm repairs by borrowing (a bond), raising taxes, or closing the priciest service. */
export function payStorm(s: MayorState, ev: Extract<EventCard, { kind: 'storm' }>, how: 'bond' | 'tax' | 'cut' | 'cash') {
  if (how === 'cash' && s.treasury >= ev.cost) {
    s.treasury -= ev.cost;
    s.spending += ev.cost;
  } else if (how === 'bond' || (how === 'cash' && s.treasury < ev.cost)) {
    s.debt += ev.cost;
  } else if (how === 'tax') {
    setTax(s, s.tax + 0.3);
    s.debt += ev.cost; // repaid over the coming months by the higher tax
  } else {
    const priciest = s.tiles.map((t, i) => [t.service ? SERVICES[t.service].upkeep : 0, i] as const).sort((a, b) => b[0] - a[0])[0];
    if (priciest[0] > 0) close(s, priciest[1]);
    s.debt += ev.cost;
  }
  for (const t of ev.tiles) s.tiles[t].damaged = false;
  s.happy = cityHappiness(s);
}

/** A month passes: taxes in, upkeep and bond interest out, debt paid down from any surplus. */
export function endMonth(s: MayorState) {
  const rev = monthlyRevenue(s);
  const up = monthlyUpkeep(s);
  if (s.level === 'advanced') s.bondRate = s.debt > DOWNGRADE_AT ? JUNK_RATE : BOND_RATE;
  const interest = s.debt * (s.bondRate / 12);
  s.treasury += rev - up - interest;
  s.revenue += rev;
  s.spending += up;
  s.interestPaid += interest;
  // Pay down debt from a healthy treasury
  if (s.debt > 0 && s.treasury > 100_000) {
    const pay = Math.min(s.debt, s.treasury - 100_000);
    s.debt -= pay;
    s.treasury -= pay;
  }
  // An empty treasury borrows automatically
  if (s.treasury < 0) {
    s.debt -= s.treasury;
    s.treasury = 0;
  }
  // Happy places grow, unhappy ones shrink
  s.tiles.forEach((t, i) => {
    const h = tileHappiness(s, i);
    t.pop = Math.max(200, Math.round(t.pop * (1 + (h - 50) / 1500)));
  });
  s.month++;
  s.happy = cityHappiness(s);
  if (!s.lost && s.happy < 25) s.lost = { cause: `Voted out in month ${s.month}: happiness fell to ${s.happy}. ${s.tax > 1.4 ? `A ${s.tax.toFixed(2)}% tax rate` : 'Too few services'} left people unhappy.` };
  else if (!s.lost && s.debt > DEBT_LIMIT) s.lost = { cause: `The city hit its debt limit in month ${s.month}: $${Math.round(s.debt / 1000)}k borrowed, costing $${Math.round((s.debt * s.bondRate) / 12 / 1000)}k a month in interest.` };
}

/** This month's event: a storm, a petition from a neighbourhood, or a grant offer. */
export function rollEvent(s: MayorState, rng: Rng): EventCard | null {
  const r = rng.next();
  if (r < 0.22) {
    const n = 1 + Math.floor(rng.next() * 2);
    const tiles = rng.shuffle(s.tiles.map((_, i) => i)).slice(0, n);
    for (const t of tiles) s.tiles[t].damaged = true;
    return { kind: 'storm', tiles, cost: (30 + Math.floor(rng.next() * 40)) * 1000 * n };
  }
  if (r < 0.66) {
    const lonely = s.tiles.map((_, i) => i).filter((i) => tileHappiness(s, i) < 55);
    const tile = lonely.length ? lonely[Math.floor(rng.next() * lonely.length)] : Math.floor(rng.next() * s.tiles.length);
    const list = s.level === 'entry' ? EASY_SERVICES : (Object.keys(SERVICES) as Service[]);
    const want = list[Math.floor(rng.next() * list.length)];
    return { kind: 'petition', tile, want };
  }
  if (r < 0.88) return { kind: 'grant', amount: 30_000 + Math.floor(rng.next() * 4) * 10_000, condition: (s.level === 'entry' ? EASY_SERVICES : (Object.keys(SERVICES) as Service[]))[Math.floor(rng.next() * (s.level === 'entry' ? EASY_SERVICES.length : 5))] };
  return null;
}

/** 0..100: a happy city with its books in order. */
export function mayorScore(s: MayorState): number {
  if (s.lost) return 10;
  const h = Math.max(0, Math.min(1, (s.happy - 40) / 40));
  const books = Math.max(0, Math.min(1, 1 - s.debt / DEBT_LIMIT));
  return Math.round(h * 65 + books * 35);
}

export function takeaway(s: MayorState): string {
  const k = (v: number) => `$${Math.round(v / 1000).toLocaleString('en-US')}k`;
  if (s.interestPaid > 2000) return `Borrowing for storms cost the city ${k(s.interestPaid)} in bond interest this year. A bond spreads a big cost over time, but every borrowed dollar costs more than a dollar.`;
  return `Your city collected ${k(s.revenue)} in property tax and spent ${k(s.spending)} on services and repairs. Every service residents enjoy is paid for by their taxes.`;
}
