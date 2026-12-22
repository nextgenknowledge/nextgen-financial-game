/**
 * Backpacker Dash (Map & Travel): reach five cities in seven days on a backpacker's budget. Each
 * leg is a choice between cheap-and-slow (bus), middle (train) and fast-but-pricey (flight, plus
 * a bag fee). In each city, get local money (card with a foreign fee, an ATM with a flat fee, or
 * the airport kiosk's poor rate), pay for things in the local currency rather than in dollars,
 * and decide which experiences are worth it. Pure model (tests/sims/backpacker.test.ts); the
 * screen is src/activities/kinds/games/Backpacker.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DAYS = 7;
export const HOURS = DAYS * 24;
export const GOAL = 5;
export const BUDGET = 820;
export const MIN_STAY = 8;
/** Entry: three cities in five days. */
export const EASY = { goal: 3, hours: 5 * 24, budget: 560 } as const;
/** Real seconds per game hour, in a city and on the move. */
export const CITY_SECS = 2;
export const TRAVEL_SECS = 0.5;
export const FOOD_PER_HOUR = 1.2;

export interface City {
  id: string;
  name: string;
  cur: string;
  sym: string;
  /** Local units per US dollar. */
  rate: number;
  x: number;
  y: number;
  /** A hostel bed for a night, in local money. */
  bed: number;
}

export const CITIES: City[] = [
  { id: 'lon', name: 'London', cur: 'GBP', sym: '£', rate: 0.79, x: 30, y: 26, bed: 38 },
  { id: 'lis', name: 'Lisbon', cur: 'EUR', sym: '€', rate: 0.92, x: 6, y: 84, bed: 26 },
  { id: 'zur', name: 'Zurich', cur: 'CHF', sym: 'CHF ', rate: 0.88, x: 47, y: 62, bed: 52 },
  { id: 'pra', name: 'Prague', cur: 'CZK', sym: 'Kč ', rate: 23, x: 66, y: 44, bed: 520 },
  { id: 'bud', name: 'Budapest', cur: 'HUF', sym: 'Ft ', rate: 360, x: 82, y: 64, bed: 8200 },
  { id: 'cph', name: 'Copenhagen', cur: 'DKK', sym: 'kr ', rate: 6.9, x: 58, y: 8, bed: 290 },
  { id: 'krk', name: 'Kraków', cur: 'PLN', sym: 'zł ', rate: 4.0, x: 86, y: 38, bed: 85 },
];
export const START = 'lon';
const KM_PER_UNIT = 26;

export type Mode = 'bus' | 'train' | 'flight';
export const MODES: Record<Mode, { icon: string; name: string; delay: number }> = {
  bus: { icon: '🚌', name: 'Bus', delay: 0.25 },
  train: { icon: '🚆', name: 'Train', delay: 0.06 },
  flight: { icon: '✈️', name: 'Flight', delay: 0.12 },
};
export const BAG_FEE = 30;

export type MoneyWay = 'card' | 'atm' | 'kiosk';
export const MONEY: Record<MoneyWay, { name: string; how: string }> = {
  card: { name: 'Use your card', how: '3% foreign transaction fee on everything' },
  atm: { name: 'Bank ATM', how: '$5 flat fee, then the real rate' },
  kiosk: { name: 'Exchange kiosk', how: 'No fee shown, but a rate about 9% worse' },
};
const MARKUP: Record<MoneyWay, number> = { card: 0.03, atm: 0, kiosk: 0.09 };
export const ATM_FEE = 5;
/** Paying in dollars on a foreign card machine ("dynamic currency conversion"). */
export const DCC = 0.07;

export interface Route {
  to: string;
  mode: Mode;
  hours: number;
  usd: number;
  /** A cheap flight's checked-bag fee, charged at the gate. */
  bag: number;
}

export interface Offer {
  id: number;
  icon: string;
  name: string;
  local: number;
  memories: number;
}

export interface DashState {
  level?: Difficulty;
  goal: number;
  hours: number;
  budget: number;
  /** Advanced: how much dearer (or cheaper) foreign money has become since you set off. */
  drift: number;
  hour: number;
  at: string;
  visited: string[];
  usd: number;
  way: MoneyWay | null;
  /** Hours spent in the current city. */
  stay: number;
  moving: null | { route: Route; left: number; delay: number };
  memories: number;
  road: number;
  spent: { travel: number; beds: number; food: number; fun: number; fees: number; dcc: number };
  log: string[];
  lost: null | { cause: string };
  done: boolean;
}

export const city = (id: string) => CITIES.find((c) => c.id === id)!;
export const km = (a: City, b: City) => Math.hypot(a.x - b.x, a.y - b.y) * KM_PER_UNIT;

export function newDash(level?: Difficulty): DashState {
  const [goal, hours, budget] = level === 'entry' ? [EASY.goal, EASY.hours, EASY.budget] : [GOAL, HOURS, BUDGET];
  return { level, goal, hours, budget, drift: 1, hour: 9, at: START, visited: [], usd: budget, way: null, stay: 0, moving: null, memories: 0, road: 0, spent: { travel: 0, beds: 0, food: 0, fun: 0, fees: 0, dcc: 0 }, log: [], lost: null, done: false };
}

/** Prices for the three ways to every city you haven't been to. */
export function routes(s: DashState, rng: Rng): Route[] {
  const from = city(s.at);
  const out: Route[] = [];
  for (const c of CITIES) {
    if (c.id === s.at || c.id === START || s.visited.includes(c.id)) continue;
    const d = km(from, c);
    const wobble = () => 0.85 + rng.next() * 0.3;
    out.push({ to: c.id, mode: 'bus', hours: Math.round(d / 62 + 1), usd: Math.round((0.045 * d + 12) * wobble()), bag: 0 });
    out.push({ to: c.id, mode: 'train', hours: Math.round(d / 115 + 1), usd: Math.round((0.11 * d + 18) * wobble()), bag: 0 });
    out.push({ to: c.id, mode: 'flight', hours: Math.round(4 + d / 700), usd: Math.round((40 + 0.05 * d) * wobble()), bag: BAG_FEE });
  }
  return out;
}

/** What a purchase of `local` money really costs in dollars, the way you're paying. */
export function costUsd(local: number, c: City, way: MoneyWay | null, inDollars = false, drift = 1): number {
  const base = (local / c.rate) * drift;
  if (inDollars) return base * (1 + DCC);
  return base * (1 + MARKUP[way ?? 'card']);
}

function pay(s: DashState, usd: number, kind: keyof DashState['spent'], fee = 0) {
  s.usd -= usd + fee;
  s.spent[kind] += usd;
  s.spent.fees += fee;
}

/** Choose how to get local money on arrival. */
export function chooseMoney(s: DashState, way: MoneyWay) {
  s.way = way;
  if (way === 'atm') pay(s, 0, 'fees', ATM_FEE);
}

/** Buy an experience (or skip it). `inDollars` means accepting the machine's offer to charge in USD. */
export function buy(s: DashState, o: Offer, inDollars: boolean) {
  const c = city(s.at);
  const plain = (o.local / c.rate) * s.drift;
  const real = costUsd(o.local, c, s.way, inDollars, s.drift);
  pay(s, plain, 'fun', real - plain);
  if (inDollars) s.spent.dcc += real - plain;
  s.memories += o.memories;
}

export function depart(s: DashState, r: Route, rng: Rng): boolean {
  if (s.moving || s.stay < MIN_STAY) return false;
  pay(s, r.usd, 'travel');
  if (r.bag) pay(s, r.bag, 'travel');
  const delay = rng.next() < MODES[r.mode].delay ? 2 + Math.floor(rng.next() * 5) : 0;
  s.moving = { route: r, left: r.hours + delay, delay };
  s.way = null;
  // Exchange rates move while you travel: a weaker dollar makes everything abroad dearer
  if (s.level === 'advanced') s.drift = Math.max(0.85, Math.min(1.25, s.drift * (0.94 + rng.next() * 0.16)));
  return true;
}

/** Advance the clock by `h` game hours. Returns 'arrived' when a leg ends. */
export function advance(s: DashState, h: number): 'arrived' | 'night' | null {
  if (s.done || s.lost) return null;
  let ev: 'arrived' | 'night' | null = null;
  const before = s.hour;
  s.hour += h;
  pay(s, FOOD_PER_HOUR * h, 'food');
  if (s.moving) {
    s.road += h;
    s.moving.left -= h;
    if (s.moving.left <= 0) {
      s.at = s.moving.route.to;
      s.visited.push(s.at);
      s.moving = null;
      s.stay = 0;
      ev = 'arrived';
      if (s.visited.length >= s.goal) s.done = true;
    }
  } else {
    s.stay += h;
    // A bed for every night you spend in a city (overnight buses and trains save one)
    if (Math.floor((before - 22) / 24) !== Math.floor((s.hour - 22) / 24)) {
      const c = city(s.at);
      const plain = (c.bed / c.rate) * s.drift;
      pay(s, plain, 'beds', costUsd(c.bed, c, s.way, false, s.drift) - plain);
      ev = 'night';
    }
  }
  if (!s.done && s.usd < 0) s.lost = { cause: `Out of money ${s.moving ? 'on the way to ' + city(s.moving.route.to).name : 'in ' + city(s.at).name} with ${s.visited.length} of ${s.goal} cities: $${Math.round(s.spent.travel)} went on tickets and $${Math.round(s.spent.fees + s.spent.dcc)} on fees.` };
  else if (!s.done && s.hour >= s.hours + 9) s.lost = { cause: `Out of days with ${s.visited.length} of ${s.goal} cities. Slow legs added up: ${Math.round(s.road)} hours were spent on the road.` };
  return ev;
}

export const hoursOnRoad = (s: DashState) => s.road;

const FUN: [string, string, number, number][] = [
  ['🎨', 'Art museum', 15, 2],
  ['🧭', 'Free walking tour (tip)', 5, 2],
  ['🍜', 'Famous street food', 9, 1],
  ['🎵', 'Live music night', 22, 3],
  ['🛶', 'River boat ride', 18, 2],
  ['🏛', 'Castle tour', 20, 3],
  ['🛍️', 'Souvenir hoodie', 35, 1],
  ['🧁', 'Fancy café cake', 8, 1],
  ['🚲', 'Bike hire for the day', 14, 2],
];

/** The next thing to do in this city (prices in local money). */
export function offer(s: DashState, rng: Rng, id: number): Offer {
  const c = city(s.at);
  const [icon, name, eur, memories] = FUN[Math.floor(rng.next() * FUN.length)];
  // Prices scale with how pricey the city is (its hostel bed against London's)
  const pricey = c.bed / c.rate / (38 / 0.79);
  const local = Math.max(1, Math.round(eur * (0.6 + pricey * 0.6) * c.rate * (0.85 + rng.next() * 0.3)));
  return { id, icon, name, local, memories };
}

export const fmt = (local: number, c: City) => `${c.sym}${Math.round(local).toLocaleString('en-US')}`;

/** 0..100: cities reached, memories made and money left. */
export function dashScore(s: DashState): number {
  const cities = (s.visited.length / s.goal) * 45;
  const mem = Math.min(1, s.memories / ((18 * s.goal) / GOAL)) * 30;
  const left = Math.min(1, Math.max(0, s.usd) / ((250 * s.budget) / BUDGET)) * 25;
  if (s.lost) return Math.round(Math.min(30, cities * 0.6));
  return Math.round(cities + mem + left);
}

export function takeaway(s: DashState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (Math.abs(s.drift - 1) > 0.09) return `The dollar ended the trip ${Math.round(Math.abs(1 - 1 / s.drift) * 100)}% ${s.drift > 1 ? 'weaker, so every bed and ticket abroad cost you more' : 'stronger, so everything abroad got cheaper'}. That is currency risk: prices in another country can change for you even when nobody there changes them.`;
  if (s.spent.dcc > 3) return `Paying in dollars when the card machine offered cost you ${usd(s.spent.dcc)} extra: its "convenient" rate was about 7% worse. Abroad, always choose to pay in the local currency.`;
  if (s.spent.fees > 25) return `Fees and poor exchange rates cost you ${usd(s.spent.fees)} this trip. A card with no foreign transaction fee, or one ATM withdrawal per city, keeps that close to zero.`;
  return `Tickets cost ${usd(s.spent.travel)} and you spent ${Math.round(hoursOnRoad(s))} hours on the road. Slow and cheap saves money but spends days; every trip trades time against money.`;
}
