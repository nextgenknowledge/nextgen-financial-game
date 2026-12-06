/**
 * Dim Sum Dash (Golden Dragon Dim Sum): one six-hour shift as a scooter delivery rider. Order
 * offers pop up every few seconds; accept or skip each one. Accepted orders stack in your bag and
 * ride out together, but a customer's tip shrinks while their food waits, and late orders cost
 * you rating (and so offers). The app keeps a cut of every fee, fuel is yours to pay (and its price
 * jumps mid-shift), a rainy hour slows you down, and the odd wrong address adds a detour. At the
 * end the game shows what you really earned an hour, next to the "up to" figure the app advertised.
 * Pure model (tests/sims/dimSumDash.test.ts); the screen is src/activities/kinds/games/DimSumDash.tsx.
 */
import type { Rng } from '../rng';

export const SHIFT_HOURS = 6;
export const HOUR_SECONDS = 25;
export const SHIFT_SECONDS = SHIFT_HOURS * HOUR_SECONDS;
export const APP_CUT = 0.25;
export const RENT = 120;
export const FUEL = 1.2;
export const FUEL_JUMP = 2.2;
export const FUEL_HOUR = 3;
export const SEC_PER_KM = 1.6;
export const RAIN_SLOW = 1.4;
export const RAIN_SURGE = 8;
export const PICKUP = 3;
export const RETURN = 2;
export const OFFER_LIFE = 7;
export const MAX_OFFERS = 2;
export const MAX_BAG = 3;
export const GRACE = 4;
export const TIP_FADE = 16;
export const DETOUR_KM = 1.5;
export const ADVERTISED = 180;

const PLACES = ['Mong Kok', 'Wan Chai', 'Sheung Wan', 'Tsim Sha Tsui', 'Causeway Bay', 'Sai Ying Pun', 'Jordan', 'North Point', 'Kennedy Town', 'Happy Valley', 'Quarry Bay', 'Yau Ma Tei'];
const DISHES = ['har gow', 'siu mai', 'char siu bao', 'cheung fun', 'egg tarts', 'turnip cake', 'lo mai gai', 'congee'];

export interface Offer {
  id: number;
  to: string;
  dish: string;
  km: number;
  fee: number;
  tip: number;
  age: number;
  wrong: boolean;
}
export interface Job {
  offer: Offer;
  acceptedAt: number;
}
export interface Trip {
  jobs: Job[];
  phase: 'pickup' | 'drop' | 'return';
  idx: number;
  left: number;
  total: number;
  detour: boolean;
}
export type DashEvent =
  | { kind: 'rain' }
  | { kind: 'dry' }
  | { kind: 'fuel' }
  | { kind: 'wrong'; to: string }
  | { kind: 'paid'; to: string; pay: number; tip: number; tipLost: number; late: boolean }
  | { kind: 'missed'; id: number };

export interface DashState {
  t: number;
  nextOffer: number;
  nextId: number;
  offers: Offer[];
  bag: Job[];
  trip: Trip | null;
  rating: number;
  rainHour: number;
  fees: number;
  cut: number;
  tips: number;
  tipsLost: number;
  fuel: number;
  km: number;
  delivered: number;
  late: number;
  skipped: number;
  missed: number;
  idle: number;
  cancelled: number;
  stacked: number;
  longTrips: number;
  lateLost: number;
}

export function newDash(rng: Rng): DashState {
  return { t: 0, nextOffer: 0.8, nextId: 1, offers: [], bag: [], trip: null, rating: 4.8, rainHour: rng.int(1, 4), fees: 0, cut: 0, tips: 0, tipsLost: 0, fuel: 0, km: 0, delivered: 0, late: 0, skipped: 0, missed: 0, idle: 0, cancelled: 0, stacked: 0, longTrips: 0, lateLost: 0 };
}

export const hour = (s: DashState) => Math.min(SHIFT_HOURS - 1, Math.floor(s.t / HOUR_SECONDS));
export const raining = (s: DashState) => hour(s) === s.rainHour;
export const fuelPrice = (s: DashState) => (hour(s) >= FUEL_HOUR ? FUEL_JUMP : FUEL);
export const secPerKm = (s: DashState) => SEC_PER_KM * (raining(s) ? RAIN_SLOW : 1);
/** What the rider keeps from a fee after the app's cut. */
export const keep = (fee: number) => Math.round(fee * (1 - APP_CUT) * 100) / 100;
/** Fuel for the ride out and back. */
export const fuelFor = (s: DashState, km: number) => km * 2 * fuelPrice(s);
/** Rough money per minute of shift an offer is worth (what a smart rider compares). */
export function offerValue(s: DashState, o: Offer): number {
  const secs = PICKUP + o.km * secPerKm(s) + RETURN;
  return (keep(o.fee) + o.tip - fuelFor(s, o.km)) / secs;
}

function makeOffer(s: DashState, rng: Rng): Offer {
  const km = Math.round(rng.range(0.6, 6.5) * 10) / 10;
  // Long trips pay a bigger fee, but not enough to cover the extra time and fuel
  const fee = Math.round(20 + 6 * km + (raining(s) ? RAIN_SURGE : 0));
  const tip = rng.pick([0, 0, 5, 10, 10, 15, 20, 25, 30]) * (s.rating < 4.5 ? 0.6 : 1);
  return { id: s.nextId++, to: rng.pick(PLACES), dish: rng.pick(DISHES), km, fee, tip: Math.round(tip), age: 0, wrong: rng.chance(0.12) };
}

export function accept(s: DashState, id: number): boolean {
  const o = s.offers.find((x) => x.id === id);
  if (!o || s.bag.length >= MAX_BAG) return false;
  s.offers = s.offers.filter((x) => x.id !== id);
  s.bag.push({ offer: o, acceptedAt: s.t });
  return true;
}
export function skip(s: DashState, id: number) {
  const before = s.offers.length;
  s.offers = s.offers.filter((x) => x.id !== id);
  if (s.offers.length < before) s.skipped++;
}

/** Advance the shift by dt seconds. */
export function tick(s: DashState, dt: number, rng: Rng): DashEvent[] {
  const ev: DashEvent[] = [];
  const h0 = hour(s), rain0 = raining(s);
  s.t += dt;
  if (hour(s) !== h0) {
    if (raining(s) && !rain0) ev.push({ kind: 'rain' });
    if (!raining(s) && rain0) ev.push({ kind: 'dry' });
    if (hour(s) === FUEL_HOUR) ev.push({ kind: 'fuel' });
  }
  // Offers age and expire
  for (const o of s.offers) o.age += dt;
  for (const o of s.offers.filter((x) => x.age >= OFFER_LIFE)) {
    s.missed++;
    ev.push({ kind: 'missed', id: o.id });
  }
  s.offers = s.offers.filter((x) => x.age < OFFER_LIFE);
  s.nextOffer -= dt;
  if (s.nextOffer <= 0 && s.t < SHIFT_SECONDS - 4) {
    if (s.offers.length < MAX_OFFERS) s.offers.push(makeOffer(s, rng));
    s.nextOffer = rng.range(2.6, 4.2) / (raining(s) ? 1.3 : 1) * (s.rating < 4.5 ? 1.5 : 1);
  }
  // The scooter
  if (!s.trip) {
    if (s.bag.length) {
      s.trip = { jobs: s.bag, phase: 'pickup', idx: 0, left: PICKUP, total: PICKUP, detour: false };
      if (s.bag.length > 1) s.stacked += s.bag.length - 1;
      s.bag = [];
    } else s.idle += dt;
    return ev;
  }
  const tr = s.trip;
  tr.left -= dt;
  if (tr.left > 0) return ev;
  if (tr.phase === 'pickup' || tr.phase === 'drop') {
    if (tr.phase === 'drop') {
      const j = tr.jobs[tr.idx];
      const o = j.offer;
      const ride = o.km + (tr.detour ? DETOUR_KM : 0);
      s.km += ride * 2;
      s.fuel += ride * 2 * fuelPrice(s);
      if (o.km > 4.5) s.longTrips++;
      const waited = s.t - j.acceptedAt;
      const expected = PICKUP + o.km * SEC_PER_KM * RAIN_SLOW + GRACE;
      const factor = Math.max(0, Math.min(1, 1 - (waited - expected) / TIP_FADE));
      const tip = Math.round(o.tip * factor);
      const late = factor === 0;
      // A late order earns only half its fee (the app refunds the customer the rest)
      const fee = late ? o.fee / 2 : o.fee;
      const pay = keep(fee);
      s.fees += fee;
      s.cut += fee - pay;
      if (late) s.lateLost += o.fee - fee;
      s.tips += tip;
      s.tipsLost += o.tip - tip;
      s.delivered++;
      if (late) {
        s.late++;
        s.rating = Math.max(3.5, s.rating - 0.25);
      } else s.rating = Math.min(5, s.rating + 0.03);
      ev.push({ kind: 'paid', to: o.to, pay, tip, tipLost: o.tip - tip, late });
      tr.idx++;
    }
    if (tr.idx < tr.jobs.length) {
      const o = tr.jobs[tr.idx].offer;
      tr.phase = 'drop';
      tr.detour = o.wrong;
      if (o.wrong) ev.push({ kind: 'wrong', to: o.to });
      tr.left = tr.total = (o.km + (o.wrong ? DETOUR_KM : 0)) * secPerKm(s);
    } else {
      tr.phase = 'return';
      tr.left = tr.total = RETURN;
    }
  } else s.trip = null;
  return ev;
}

export const finished = (s: DashState) => s.t >= SHIFT_SECONDS;

/** Close the shift: anything not yet delivered is cancelled. */
export function endShift(s: DashState) {
  const open = s.bag.length + (s.trip ? s.trip.jobs.length - s.trip.idx : 0);
  s.cancelled += open;
  s.bag = [];
  s.trip = null;
  s.offers = [];
}

export const earned = (s: DashState) => s.fees - s.cut + s.tips;
export const net = (s: DashState) => Math.round(earned(s) - s.fuel - RENT);
export const hourly = (s: DashState) => Math.round(net(s) / SHIFT_HOURS);
export const TARGET = 440;

export function dashScore(s: DashState): number {
  return Math.round(Math.max(0, Math.min(100, (net(s) / TARGET) * 100)));
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: DashState): string | undefined {
  if (dashScore(s) >= 45) return undefined;
  if (s.tipsLost > 120 || s.late >= 4) return `Customers waited too long: ${hk(s.tipsLost)} in tips faded away and ${s.late} late order${s.late === 1 ? '' : 's'} paid only half the fee. Stacking too many orders makes the last ones cold.`;
  if (s.idle > SHIFT_SECONDS * 0.35) return `Your scooter sat idle for ${Math.round(s.idle / HOUR_SECONDS * 60)} minutes of the shift. Skipping too many offers means no pay at all; idle time still costs the ${hk(RENT)} rent.`;
  if (s.longTrips >= 5) return `${s.longTrips} long rides ate your shift: they pay a bigger fee, but you also pay fuel both ways and miss the short, quick jobs.`;
  if (s.cancelled) return `The shift ended with ${s.cancelled} order${s.cancelled === 1 ? '' : 's'} still in your bag, unpaid. Late in the shift, only take what you can finish.`;
  return `After the app's cut, fuel and rent, you kept ${hk(net(s))}. Look for short rides with good tips: they earn the most per minute.`;
}

export function takeaway(s: DashState): string {
  return `The app said "up to ${hk(ADVERTISED)} an hour". After its ${Math.round(APP_CUT * 100)}% cut (${hk(s.cut)}), fuel (${hk(s.fuel)}) and scooter rent (${hk(RENT)}), you really earned ${hk(hourly(s))} an hour.`;
}
