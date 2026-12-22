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
import type { Difficulty } from '../types';

export const DURATION = 120;
export const LANES = 3;
export const SPEED = 0.42;
export const PLAYER_X = 0.12;
export const SPAWN_EVERY = 0.85;
export const BILL_EVERY = 15;
export const COIN = 60;
export const LOAN_APR = 0.36;
/** One run's two minutes stand for about three years, so interest builds quickly. */
export const SECONDS_PER_YEAR = 40;
export const BURIED = 2500;
export const STORM_LENGTH = 22;
export const DEBT_SHARE = 0.5;
/** Advanced: spare cash can go into an index fund. It grows, but it falls just when the layoffs come. */
export const LOT = 300;
export const FUND_GROWTH = 0.14;
export const FUND_DROP = 0.3;
export const FUND_REBOUND = 0.28;
const SETUP = {
  /** Entry: slower, fewer bills, smaller ones, and a shorter storm. */
  entry: { duration: 80, speed: 0.31, spawn: 1.05, billEvery: 17, firstBill: 13, billCut: 0.75, storm: [44, 50], stormLength: 13, coin: 70, fund: 250, target: 900 },
  advanced: { duration: 110, speed: 0.46, spawn: 0.8, billEvery: 15, firstBill: 8, billCut: 1, storm: [56, 68], stormLength: 22, coin: COIN, fund: 200, target: 1250 },
  base: { duration: DURATION, speed: SPEED, spawn: SPAWN_EVERY, billEvery: BILL_EVERY, firstBill: 7, billCut: 1, storm: [60, 76], stormLength: STORM_LENGTH, coin: COIN, fund: 200, target: 1200 },
};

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
  level?: Difficulty;
  duration: number;
  /** Advanced: the index fund, what went in and what came back out. */
  invested: number;
  putIn: number;
  takenOut: number;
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

export function newRainy(rng: Rng, level?: Difficulty): RainyState {
  const set = SETUP[level ?? 'base'];
  return { level, duration: set.duration, invested: 0, putIn: 0, takenOut: 0, t: 0, lane: 1, moveLock: 0, fund: set.fund, debt: 0, items: [], nextId: 1, spawnIn: 1, billIn: set.firstBill, stormAt: rng.range(set.storm[0], set.storm[1]), coins: 0, wantsHit: 0, wantsSpent: 0, bills: 0, billTotal: 0, paidFromFund: 0, borrowed: 0, interest: 0, buried: false, done: false };
}

const rules = (s: RainyState) => SETUP[s.level ?? 'base'];
export const inStorm = (s: RainyState) => s.t >= s.stormAt && s.t < s.stormAt + rules(s).stormLength;
/** The biggest bill that could turn up: a fund this size covers whatever comes next. */
export const biggestBill = (s: RainyState) => Math.round(450 * rules(s).billCut);

/** Advanced: move spare cash into the index fund, or bring all of it back. */
export function invest(s: RainyState): boolean {
  if (s.done || s.level !== 'advanced' || s.fund < LOT) return false;
  s.fund -= LOT;
  s.invested += LOT;
  s.putIn += LOT;
  return true;
}
export function cashIn(s: RainyState): number {
  const out = s.invested;
  if (s.done || out <= 0) return 0;
  s.invested = 0;
  s.takenOut += out;
  // Any loan is paid first: it costs far more than the fund earns
  const loan = Math.min(s.debt, out);
  s.debt -= loan;
  s.fund += out - loan;
  return out;
}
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

export type RainyEvent = { kind: 'coin'; toDebt: number } | { kind: 'want'; item: Item; borrowed: number } | { kind: 'bill'; item: Item; borrowed: number } | { kind: 'storm'; fell: number } | { kind: 'stormEnd'; rose: number } | { kind: 'buried' } | { kind: 'done' };

export function tick(s: RainyState, dt: number, rng: Rng): RainyEvent[] {
  const ev: RainyEvent[] = [];
  if (s.done) return ev;
  const wasStorm = inStorm(s);
  s.t += dt;
  s.moveLock = Math.max(0, s.moveLock - dt);
  if (s.invested > 0) s.invested *= 1 + FUND_GROWTH * (dt / SECONDS_PER_YEAR);
  if (!wasStorm && inStorm(s)) {
    const fell = s.invested * FUND_DROP;
    s.invested -= fell;
    ev.push({ kind: 'storm', fell });
  }
  if (wasStorm && !inStorm(s)) {
    const rose = s.invested * FUND_REBOUND;
    s.invested += rose;
    ev.push({ kind: 'stormEnd', rose });
  }
  // Loan interest builds every second
  if (s.debt > 0) {
    const i = s.debt * LOAN_APR * (dt / SECONDS_PER_YEAR);
    s.debt += i;
    s.interest += i;
  }
  // New items
  s.spawnIn -= dt;
  if (s.spawnIn <= 0) {
    s.spawnIn = rules(s).spawn * rng.range(0.8, 1.2);
    const storm = inStorm(s);
    const r = rng.next();
    if (r < (storm ? 0.15 : 0.62)) s.items.push({ id: s.nextId++, kind: 'coin', lane: rng.int(0, LANES - 1), x: 1.05, label: 'Paycheck', icon: '🪙', amount: rules(s).coin });
    else if (r < 0.9) {
      const w = rng.pick(WANTS);
      s.items.push({ id: s.nextId++, kind: 'want', lane: rng.int(0, LANES - 1), x: 1.05, ...w });
    }
  }
  s.billIn -= dt;
  if (s.billIn <= 0) {
    s.billIn = rules(s).billEvery * rng.range(0.85, 1.15) * (inStorm(s) ? 0.7 : 1);
    const pick = rng.pick(BILLS);
    const b = { ...pick, amount: Math.round((pick.amount * rules(s).billCut) / 10) * 10 };
    for (let lane = 0; lane < LANES; lane++) s.items.push({ id: s.nextId++, kind: 'bill', lane, x: 1.05, ...b });
  }
  // Move everything left; check what reaches you
  const billsHit = new Set<string>();
  for (const it of s.items) {
    const before = it.x;
    it.x -= rules(s).speed * dt;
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
  } else if (s.t >= s.duration) {
    s.done = true;
    ev.push({ kind: 'done' });
  }
  return ev;
}

export const finished = (s: RainyState) => s.done;
export const progress = (s: RainyState) => Math.min(1, s.t / s.duration);

export function rainyScore(s: RainyState): number {
  if (s.buried) return Math.round(55 * progress(s));
  const health = Math.max(0, Math.min(1, (s.fund + s.invested - s.debt) / rules(s).target));
  return Math.round(Math.max(0, Math.min(100, 55 + 45 * health)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: RainyState): string | undefined {
  if (rainyScore(s) >= 45) return undefined;
  if (s.putIn > 600 && s.borrowed > s.billTotal * 0.4) return `You put ${usd(s.putIn)} in the index fund, so there was no cash when the bills came and ${usd(s.borrowed)} went on a ${LOAN_APR * 100}% loan. The emergency fund comes first.`;
  if (s.wantsSpent > s.billTotal * 0.5) return `You ran into ${usd(s.wantsSpent)} of wants, so the fund was empty when the emergencies came and they went on a ${LOAN_APR * 100}% loan.`;
  return `Emergencies added up to ${usd(s.billTotal)}, and ${usd(s.borrowed)} of it went on a ${LOAN_APR * 100}% loan that kept growing. A bigger fund keeps you running.`;
}

export function takeaway(s: RainyState): string {
  if (s.level === 'advanced' && s.putIn) {
    const gain = s.invested + s.takenOut - s.putIn;
    return `You invested ${usd(s.putIn)} and it ended ${gain < 0 ? 'down' : 'up'} ${usd(Math.abs(gain))}. Markets often fall in the same months people lose their jobs, which is why the cash for emergencies stays in savings and only the spare money gets invested. A common goal is three to six months of expenses.`;
  }
  return `${s.bills} emergencies cost ${usd(s.billTotal)}. Your umbrella fund paid ${usd(s.paidFromFund)}${s.borrowed > 0 ? `, and ${usd(s.borrowed)} went on a loan that cost ${usd(s.interest)} in interest` : ', so you never had to borrow'}. A common goal is an emergency fund of three to six months of expenses.`;
}
