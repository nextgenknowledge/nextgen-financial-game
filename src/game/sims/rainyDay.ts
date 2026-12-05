/**
 * Rainy Day Run (Emergency Fund Center): a three-lane runner through a rainstorm. Paycheck coins
 * fill your umbrella fund; temptations (sneakers, concerts, takeout) cost money if you run into them;
 * and every so often an emergency bill fills every lane, so it can't be dodged. If the fund covers
 * the bill you keep running; if not, the rest becomes a high-interest loan that grows, eats part of
 * every coin and weighs you down (slower lane changes). A job-loss storm stops the paychecks for a
 * while. Owe too much and you're buried. Pure model (tests/sims/rainyDay.test.ts); the screen is
 * src/activities/kinds/games/RainyDayRun.tsx.
 */
import type { Rng } from '../rng';

export const DURATION = 180;
export const LANES = 3;
export const SPEED = 0.42;
export const PLAYER_X = 0.12;
export const SPAWN_EVERY = 0.85;
export const BILL_EVERY = 15;
export const COIN = 60;
export const LOAN_APR = 0.36;
/** One run's three minutes stand for about three years, so interest builds quickly. */
export const SECONDS_PER_YEAR = 60;
export const BURIED = 2500;
export const STORM_LENGTH = 22;
export const DEBT_SHARE = 0.5;

export type ItemKind = 'coin' | 'want' | 'bill';
export interface Item {
  id: number;
  kind: ItemKind;
  lane: number;
  x: number;
  label: string;
  icon: string;
  amount: number;
}
const WANTS = [
  { label: 'New sneakers', icon: '👟', amount: 120 },
  { label: 'Concert tickets', icon: '🎤', amount: 90 },
  { label: 'Takeout again', icon: '🍜', amount: 35 },
  { label: 'Game skins', icon: '🎮', amount: 60 },
];
const BILLS = [
  { label: 'Car repair', icon: '🚗', amount: 450 },
  { label: 'Dentist', icon: '🩺', amount: 320 },
  { label: 'Vet bill', icon: '🐶', amount: 280 },
  { label: 'Broken phone', icon: '📱', amount: 250 },
  { label: 'Rent went up', icon: '🏠', amount: 380 },
];

export interface RainyState {
  t: number;
  lane: number;
  moveLock: number;
  fund: number;
  debt: number;
  items: Item[];
  nextId: number;
  spawnIn: number;
  billIn: number;
  stormAt: number;
  coins: number;
  wantsHit: number;
  wantsSpent: number;
  bills: number;
  billTotal: number;
  paidFromFund: number;
  borrowed: number;
  interest: number;
  buried: boolean;
  done: boolean;
}

export function newRainy(rng: Rng): RainyState {
  return { t: 0, lane: 1, moveLock: 0, fund: 200, debt: 0, items: [], nextId: 1, spawnIn: 1, billIn: 7, stormAt: rng.range(95, 120), coins: 0, wantsHit: 0, wantsSpent: 0, bills: 0, billTotal: 0, paidFromFund: 0, borrowed: 0, interest: 0, buried: false, done: false };
}

export const inStorm = (s: RainyState) => s.t >= s.stormAt && s.t < s.stormAt + STORM_LENGTH;
/** Debt weighs you down: lane changes take longer the more you owe. */
export const moveDelay = (s: RainyState) => 0.1 + Math.min(0.45, (s.debt / BURIED) * 0.45);

export function move(s: RainyState, d: number): boolean {
  if (s.done || s.moveLock > 0) return false;
  const lane = Math.max(0, Math.min(LANES - 1, s.lane + d));
  if (lane === s.lane) return false;
  s.lane = lane;
  s.moveLock = moveDelay(s);
  return true;
}

function charge(s: RainyState, amount: number): number {
  const fromFund = Math.min(s.fund, amount);
  s.fund -= fromFund;
  const short = amount - fromFund;
  s.debt += short;
  s.borrowed += short;
  return short;
}

export type RainyEvent = { kind: 'coin'; toDebt: number } | { kind: 'want'; item: Item; borrowed: number } | { kind: 'bill'; item: Item; borrowed: number } | { kind: 'storm' } | { kind: 'stormEnd' } | { kind: 'buried' } | { kind: 'done' };

export function tick(s: RainyState, dt: number, rng: Rng): RainyEvent[] {
  const ev: RainyEvent[] = [];
  if (s.done) return ev;
  const wasStorm = inStorm(s);
  s.t += dt;
  s.moveLock = Math.max(0, s.moveLock - dt);
  if (!wasStorm && inStorm(s)) ev.push({ kind: 'storm' });
  if (wasStorm && !inStorm(s)) ev.push({ kind: 'stormEnd' });
  // Loan interest builds every second
  if (s.debt > 0) {
    const i = s.debt * LOAN_APR * (dt / SECONDS_PER_YEAR);
    s.debt += i;
    s.interest += i;
  }
  // New items
  s.spawnIn -= dt;
  if (s.spawnIn <= 0) {
    s.spawnIn = SPAWN_EVERY * rng.range(0.8, 1.2);
    const storm = inStorm(s);
    const r = rng.next();
    if (r < (storm ? 0.15 : 0.62)) s.items.push({ id: s.nextId++, kind: 'coin', lane: rng.int(0, LANES - 1), x: 1.05, label: 'Paycheck', icon: '🪙', amount: COIN });
    else if (r < 0.9) {
      const w = rng.pick(WANTS);
      s.items.push({ id: s.nextId++, kind: 'want', lane: rng.int(0, LANES - 1), x: 1.05, ...w });
    }
  }
  s.billIn -= dt;
  if (s.billIn <= 0) {
    s.billIn = BILL_EVERY * rng.range(0.85, 1.15) * (inStorm(s) ? 0.7 : 1);
    const b = rng.pick(BILLS);
    for (let lane = 0; lane < LANES; lane++) s.items.push({ id: s.nextId++, kind: 'bill', lane, x: 1.05, ...b });
  }
  // Move everything left; check what reaches you
  const billsHit = new Set<string>();
  for (const it of s.items) {
    const before = it.x;
    it.x -= SPEED * dt;
    if (before > PLAYER_X && it.x <= PLAYER_X) {
      if (it.kind === 'bill') {
        const key = `${it.label}-${Math.round(before * 100)}`;
        if (billsHit.has(key)) continue;
        billsHit.add(key);
        s.bills++;
        s.billTotal += it.amount;
        const fromFund = Math.min(s.fund, it.amount);
        s.paidFromFund += fromFund;
        ev.push({ kind: 'bill', item: it, borrowed: charge(s, it.amount) });
        it.x = -1;
      } else if (it.lane === s.lane) {
        if (it.kind === 'coin') {
          s.coins++;
          // While you owe, part of every paycheck goes to the loan
          const toDebt = s.debt > 0 ? Math.min(s.debt, it.amount * DEBT_SHARE) : 0;
          s.debt -= toDebt;
          s.fund += it.amount - toDebt;
          ev.push({ kind: 'coin', toDebt });
        } else {
          s.wantsHit++;
          s.wantsSpent += it.amount;
          ev.push({ kind: 'want', item: it, borrowed: charge(s, it.amount) });
        }
        it.x = -1;
      }
    }
  }
  s.items = s.items.filter((x) => x.x > -0.1);
  if (s.debt >= BURIED) {
    s.buried = true;
    s.done = true;
    ev.push({ kind: 'buried' });
  } else if (s.t >= DURATION) {
    s.done = true;
    ev.push({ kind: 'done' });
  }
  return ev;
}

export const finished = (s: RainyState) => s.done;
export const progress = (s: RainyState) => Math.min(1, s.t / DURATION);

export function rainyScore(s: RainyState): number {
  if (s.buried) return Math.round(55 * progress(s));
  const health = Math.max(0, Math.min(1, (s.fund - s.debt) / 1200));
  return Math.round(Math.max(0, Math.min(100, 55 + 45 * health)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: RainyState): string | undefined {
  if (rainyScore(s) >= 45) return undefined;
  if (s.wantsSpent > s.billTotal * 0.5) return `You ran into ${usd(s.wantsSpent)} of wants, so the fund was empty when the emergencies came and they went on a ${LOAN_APR * 100}% loan.`;
  return `Emergencies added up to ${usd(s.billTotal)}, and ${usd(s.borrowed)} of it went on a ${LOAN_APR * 100}% loan that kept growing. A bigger fund keeps you running.`;
}

export function takeaway(s: RainyState): string {
  return `${s.bills} emergencies cost ${usd(s.billTotal)}. Your umbrella fund paid ${usd(s.paidFromFund)}${s.borrowed > 0 ? `, and ${usd(s.borrowed)} went on a loan that cost ${usd(s.interest)} in interest` : ', so you never had to borrow'}. A common goal is an emergency fund of three to six months of expenses.`;
}
