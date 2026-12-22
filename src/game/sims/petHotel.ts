/**
 * Pet Hotel Rush (Pet Shop): five busy nights running a pet hotel. Set the nightly price (more
 * bookings when it's fair and reviews are good), serve each guest's needs before their patience
 * runs out, and decide up front whether to pay for pet insurance: a vet emergency is coming.
 * Pure model (tests/sims/petHotel.test.ts); the screen is src/activities/kinds/games/PetHotel.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const NIGHTS = 5;
export const NIGHT_SECONDS = 22;
export const KENNELS = 4;
export const INSURANCE = { premiumNight: 12, deductible: 100 } as const;
/** Advanced: a cheaper plan that leaves more of the bill to you. */
export const LITE = { premiumNight: 6, deductible: 300 } as const;
/** Entry plays three nights and guests wait longer. */
export const EASY_NIGHTS = 3;
/** Advanced: pet food goes up from this night on. */
export const DEAR_FROM = 2;
export const DEAR_COST = 16;
export const VET_BILL: [number, number] = [450, 900];
/** What it costs you to look after one guest (food, bedding, cleaning). */
export const COST_PER_GUEST = 9;
export const FAIR_PRICE = 45;

export type Need = 'feed' | 'walk' | 'play';
export const NEEDS: Record<Need, { icon: string; label: string }> = {
  feed: { icon: '🦴', label: 'Feed' },
  walk: { icon: '🐾', label: 'Walk' },
  play: { icon: '⚽', label: 'Play' },
};
const PETS: [string, string][] = [
  ['🐶', 'Biscuit'],
  ['🐕', 'Rex'],
  ['🐱', 'Miso'],
  ['🐰', 'Clover'],
  ['🐹', 'Peanut'],
  ['🐶', 'Luna'],
  ['🐱', 'Tiger'],
  ['🦜', 'Kiwi'],
];

export interface Guest {
  id: number;
  icon: string;
  name: string;
  needs: Need[];
  patience: number;
  maxPatience: number;
}

export interface HotelState {
  night: number;
  price: number;
  insured: boolean;
  plan: { premiumNight: number; deductible: number };
  nights: number;
  level?: Difficulty;
  /** What one guest costs you now. */
  each: number;
  cash: number;
  reputation: number;
  kennels: (Guest | null)[];
  /** Guests still to arrive tonight. */
  waiting: number;
  served: number;
  walkedOut: number;
  revenue: number;
  costs: number;
  premiums: number;
  vet: null | { night: number; bill: number; paid: number };
  vetNight: number;
  t: number;
  lost: null | { cause: string };
}

export function newHotel(rng: Rng, insured: boolean, level?: Difficulty, plan: HotelState['plan'] = INSURANCE): HotelState {
  const nights = level === 'entry' ? EASY_NIGHTS : NIGHTS;
  return { plan, nights, level, each: COST_PER_GUEST, night: 0, price: FAIR_PRICE, insured, cash: 300, reputation: 3.5, kennels: Array(KENNELS).fill(null), waiting: 0, served: 0, walkedOut: 0, revenue: 0, costs: 0, premiums: 0, vet: null, vetNight: 1 + Math.floor(rng.next() * (nights - 1)), t: 0, lost: null };
}

/** Bookings for a night: fewer when the price is above fair, more with great reviews. */
export function bookings(price: number, reputation: number): number {
  const priceFactor = Math.pow(FAIR_PRICE / Math.max(10, price), 1.6);
  return Math.max(3, Math.min(14, Math.round(7 * priceFactor * (0.4 + 0.6 * (reputation / 3.5)))));
}

export function startNight(s: HotelState, price: number) {
  s.price = Math.max(15, Math.min(120, Math.round(price)));
  s.waiting = bookings(s.price, s.reputation);
  s.t = 0;
  if (s.level === 'advanced' && s.night >= DEAR_FROM) s.each = DEAR_COST;
  if (s.insured) {
    s.cash -= s.plan.premiumNight;
    s.premiums += s.plan.premiumNight;
  }
}

/** Someone arrives if a kennel is free. */
export function arrive(s: HotelState, rng: Rng, id: number): Guest | null {
  const free = s.kennels.findIndex((k) => !k);
  if (free < 0 || s.waiting <= 0) return null;
  const [icon, name] = PETS[Math.floor(rng.next() * PETS.length)];
  const n = s.level === 'entry' ? 2 : 2 + Math.floor(rng.next() * 2);
  const needs = Array.from({ length: n }, () => (['feed', 'walk', 'play'] as Need[])[Math.floor(rng.next() * 3)]);
  const maxPatience = (9 + rng.next() * 3) * (s.level === 'entry' ? 1.5 : 1);
  const g: Guest = { id, icon, name, needs, patience: maxPatience, maxPatience };
  s.kennels[free] = g;
  s.waiting--;
  return g;
}

/** Serve a kennel's current need. Returns 'done' when the guest checks out happy. */
export function serve(s: HotelState, i: number): 'served' | 'done' | 'empty' {
  const g = s.kennels[i];
  if (!g) return 'empty';
  g.needs.shift();
  g.patience = Math.min(g.maxPatience, g.patience + 3);
  if (g.needs.length) return 'served';
  s.kennels[i] = null;
  s.served++;
  s.cash += s.price;
  s.revenue += s.price;
  s.cash -= s.each;
  s.costs += s.each;
  s.reputation = Math.min(5, s.reputation + 0.1);
  return 'done';
}

/** Patience drains; a guest whose patience runs out leaves, with a refund and a bad review. */
export function tickGuests(s: HotelState, dt: number): Guest[] {
  s.t += dt;
  const gone: Guest[] = [];
  s.kennels.forEach((g, i) => {
    if (!g) return;
    g.patience -= dt;
    if (g.patience <= 0) {
      gone.push(g);
      s.kennels[i] = null;
      s.walkedOut++;
      s.cash -= s.each;
      s.costs += s.each;
      s.reputation = Math.max(1, s.reputation - 0.25);
    }
  });
  return gone;
}

/** The vet emergency: insurance pays all but the deductible. */
export function vetEmergency(s: HotelState, rng: Rng) {
  const bill = Math.round(VET_BILL[0] + (VET_BILL[1] - VET_BILL[0]) * rng.next());
  const paid = s.insured ? Math.min(bill, s.plan.deductible) : bill;
  s.cash -= paid;
  s.costs += paid;
  s.vet = { night: s.night, bill, paid };
}

export function endNight(s: HotelState) {
  // Anyone still in a kennel at closing is looked after and checks out in the morning
  for (const g of s.kennels)
    if (g) {
      s.served++;
      s.cash += s.price - s.each;
      s.revenue += s.price;
      s.costs += s.each;
    }
  s.kennels = Array(KENNELS).fill(null);
  s.walkedOut += s.waiting;
  s.waiting = 0;
  s.night++;
  if (!s.lost && s.cash < -200) s.lost = { cause: `The hotel ran out of money on night ${s.night}${s.vet && !s.insured ? `: the uninsured vet bill of $${s.vet.bill} came on top of thin profits` : ''}.` };
}

export const profit = (s: HotelState) => s.cash - 300;

/** 0..100: profit (about $1,000 is a great week, $1,450 on Advanced) and happy reviews. */
export function hotelScore(s: HotelState): number {
  if (s.lost) return 10;
  const p = Math.max(0, Math.min(1, profit(s) / (((s.level === 'advanced' ? 1450 : 1000) * s.nights) / NIGHTS)));
  const rep = Math.max(0, Math.min(1, (s.reputation - 2) / 3));
  return Math.round(p * 70 + rep * 30);
}

export function takeaway(s: HotelState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (s.vet) {
    return s.insured
      ? `Insurance cost ${usd(s.premiums)} in premiums, and when the ${usd(s.vet.bill)} vet emergency hit you paid just the ${usd(s.vet.paid)} deductible. Insurance trades a small, certain cost for protection from a big, uncertain one.`
      : `No insurance: the vet emergency cost the full ${usd(s.vet.bill)}. Insuring would have cost ${usd(INSURANCE.premiumNight * s.nights)} in premiums plus a ${usd(INSURANCE.deductible)} deductible.`;
  }
  return `You served ${s.served} guests at ${usd(s.price)} a night. Price too high and bookings drop; too low and a busy night barely covers the costs.`;
}
