/**
 * Debt Knockdown (Borrowing Booth): a tower of debts, two years to knock it down. Each debt is a
 * block with a balance, an APR and a minimum payment, and interest makes every block grow while you
 * wait. Every month your budget pays all the minimums and you aim the extra at one block; a block you
 * pay off falls and its minimum joins the extra (the snowball). Highest-rate-first (avalanche) costs
 * the least interest, smallest-first (snowball) knocks blocks down sooner, and paying only the minimum
 * keeps you in debt for years. Surprise bills arrive with a payday lender offering "easy money".
 * Pure model (tests/sims/debtKnockdown.test.ts); the screen is src/activities/kinds/games/DebtKnockdown.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const MONTHS = 24;
export const MONTH_SECONDS = 4;
export const BUDGET = 700;
export const PAYDAY_FEE = 75;
/** Advanced: the store card charges nothing until this month, then adds all the interest it was hiding. */
export const DEFER_MONTH = 9;
export const DEFER_APR = 0.299;
/** Advanced: move part of the credit card to a new card at 0% for a while, for a fee. */
export const MOVE_MONTH = 5;
export const MOVE_MAX = 2000;
export const MOVE_FEE = 0.04;
export const MOVE_FREE = 10;
export const MOVE_APR = 0.279;
const SETUP = {
  entry: { months: 12, seconds: 4.6, budget: 480, best: 260, worst: 800 },
  advanced: { months: 24, seconds: 3.7, budget: 700, best: 1000, worst: 2500 },
  base: { months: MONTHS, seconds: MONTH_SECONDS, budget: BUDGET, best: 1200, worst: 3200 },
};

export interface Debt {
  id: string;
  name: string;
  icon: string;
  balance: number;
  apr: number;
  /** Minimum payment: a share of the balance with a floor, or a fixed amount. */
  minPct: number;
  minFloor: number;
  start: number;
  paidOffMonth: number | null;
  payday?: boolean;
  /** 0% until this month, then `later`. With `back`, the interest saved so far is added on too. */
  freeUntil?: number;
  later?: number;
  back?: number;
}

export function startingDebts(level?: Difficulty): Debt[] {
  if (level === 'entry')
    return [
      { id: 'card', name: 'Credit card', icon: '💳', balance: 1500, apr: 0.249, minPct: 0.03, minFloor: 35, start: 1500, paidOffMonth: null },
      { id: 'store', name: 'Store card', icon: '🛍', balance: 500, apr: 0.199, minPct: 0.04, minFloor: 25, start: 500, paidOffMonth: null },
      { id: 'car', name: 'Car loan', icon: '🚗', balance: 2600, apr: 0.069, minPct: 0, minFloor: 110, start: 2600, paidOffMonth: null },
    ];
  if (level === 'advanced')
    return startingDebts().map((d) => (d.id === 'store' ? { ...d, name: 'Store card, 0% for now', balance: 1100, start: 1100, apr: 0, freeUntil: DEFER_MONTH, later: DEFER_APR, back: 0 } : d));
  return [
    { id: 'card', name: 'Credit card', icon: '💳', balance: 2400, apr: 0.249, minPct: 0.03, minFloor: 35, start: 2400, paidOffMonth: null },
    { id: 'store', name: 'Store card', icon: '🛍', balance: 650, apr: 0.199, minPct: 0.04, minFloor: 25, start: 650, paidOffMonth: null },
    { id: 'car', name: 'Car loan', icon: '🚗', balance: 4800, apr: 0.069, minPct: 0, minFloor: 165, start: 4800, paidOffMonth: null },
    { id: 'student', name: 'Student loan', icon: '🎓', balance: 7500, apr: 0.048, minPct: 0, minFloor: 85, start: 7500, paidOffMonth: null },
  ];
}

export const minimum = (d: Debt) => (d.balance <= 0 ? 0 : Math.min(d.balance * (1 + d.apr / 12), d.payday ? d.balance + PAYDAY_FEE : Math.max(d.minFloor, d.balance * d.minPct)));

export interface Surprise {
  kind: 'surprise' | 'want' | 'move';
  name: string;
  cost: number;
}
const SURPRISES: Surprise[] = [
  { kind: 'surprise', name: 'Your laptop died', cost: 500 },
  { kind: 'surprise', name: 'The car needs new brakes', cost: 450 },
  { kind: 'surprise', name: 'A surprise medical bill', cost: 550 },
];
const WANTS: Surprise[] = [
  { kind: 'want', name: 'Friends are going to a concert', cost: 120 },
  { kind: 'want', name: 'New headphones are on sale', cost: 150 },
  { kind: 'want', name: 'A weekend trip with friends', cost: 220 },
  { kind: 'want', name: 'Store card offer: 20% off if you charge it', cost: 180 },
];

export interface KnockState {
  level?: Difficulty;
  months: number;
  seconds: number;
  budget: number;
  startTotal: number;
  /** Advanced: interest a 0% deal hid and then added in one go. */
  backdated: number;
  moved: number;
  aimed: Record<string, number>;
  month: number;
  t: number;
  debts: Debt[];
  target: string;
  minimumsOnly: boolean;
  interest: number;
  fees: number;
  pending: Surprise | null;
  surpriseMonths: number[];
  log: { month: number; owed: number }[];
  knocked: string[];
  wantsCharged: number;
  done: boolean;
}

export function newKnock(rng: Rng, level?: Difficulty): KnockState {
  const a = level === 'entry' ? 5 : level ? rng.int(7, 8) : rng.int(4, 8);
  const b = level === 'entry' ? 99 : rng.int(13, 18);
  const set = SETUP[level ?? 'base'];
  const debts = startingDebts(level);
  return { level, months: set.months, seconds: set.seconds, budget: set.budget, startTotal: debts.reduce((x, d) => x + d.balance, 0), backdated: 0, moved: 0, aimed: {}, month: 1, t: 0, debts, target: level === 'advanced' ? 'card' : 'store', minimumsOnly: false, interest: 0, fees: 0, pending: null, surpriseMonths: [a, b], log: [], knocked: [], wantsCharged: 0, done: false };
}

export const owed = (s: KnockState) => Math.round(s.debts.reduce((a, d) => a + Math.max(0, d.balance), 0));
export const live = (s: KnockState) => s.debts.filter((d) => d.balance > 0.005);
export const minimums = (s: KnockState) => live(s).reduce((a, d) => a + minimum(d), 0);
export const extra = (s: KnockState) => (s.minimumsOnly ? 0 : Math.max(0, s.budget - minimums(s)));

/** What a debt really costs, once any 0% deal has run out. */
export const trueApr = (d: Debt) => d.later ?? d.apr;
/** The block costing you the most, which is where the extra saves the most. */
export const costliest = (s: KnockState) => [...live(s)].sort((a, b) => Number(!!b.payday) - Number(!!a.payday) || b.apr - a.apr)[0];

export function aim(s: KnockState, id: string) {
  if (s.done) return;
  const d = s.debts.find((x) => x.id === id);
  if (d && d.balance > 0) s.target = id;
}
export function setMinimumsOnly(s: KnockState, on: boolean) {
  s.minimumsOnly = on;
}

/** A surprise bill: take the payday loan (yes) or put it on the credit card. A want: charge it (yes) or skip it. */
export function decideSurprise(s: KnockState, payday: boolean) {
  const p = s.pending;
  if (!p) return;
  s.pending = null;
  if (p.kind === 'move') {
    const card = s.debts.find((d) => d.id === 'card')!;
    if (payday && card.balance > 0) {
      const amount = Math.min(MOVE_MAX, card.balance);
      card.balance -= amount;
      if (card.balance <= 0.005) card.balance = 0;
      const fee = Math.round(amount * MOVE_FEE);
      s.interest += fee;
      s.moved = amount;
      s.debts.push({ id: 'moved', name: 'New card, 0% for now', icon: '💳', balance: amount + fee, apr: 0, minPct: 0.02, minFloor: 25, start: amount + fee, paidOffMonth: null, freeUntil: s.month + MOVE_FREE, later: MOVE_APR });
    }
    return;
  }
  if (p.kind === 'want') {
    if (payday) {
      const card = s.debts.find((d) => d.id === (p.name.startsWith('Store') ? 'store' : 'card'))!;
      card.balance += p.cost;
      card.paidOffMonth = null;
      s.wantsCharged += p.cost;
    }
    return;
  }
  if (payday) {
    s.debts.push({ id: `payday-${s.month}`, name: 'Payday loan', icon: '⚠', balance: p.cost, apr: (PAYDAY_FEE * 26) / p.cost, minPct: 0, minFloor: 0, start: p.cost, paidOffMonth: null, payday: true });
    s.target = `payday-${s.month}`;
  } else {
    const card = s.debts.find((d) => d.id === 'card')!;
    card.balance += p.cost;
    card.paidOffMonth = null;
  }
}

export type KnockEvent = { kind: 'month'; month: number } | { kind: 'knocked'; debt: Debt } | { kind: 'surprise'; s: Surprise } | { kind: 'rollover'; fee: number } | { kind: 'promoEnd'; debt: Debt; added: number } | { kind: 'done' };

export function tick(s: KnockState, dt: number, rng: Rng): KnockEvent[] {
  const ev: KnockEvent[] = [];
  if (s.done || s.pending) return ev;
  s.t += dt;
  if (s.t >= s.seconds) {
    s.t = 0;
    endMonth(s, ev, rng);
  }
  return ev;
}

function endMonth(s: KnockState, ev: KnockEvent[], rng: Rng) {
  // Interest first: every block grows
  for (const d of live(s)) {
    if (d.payday) {
      s.fees += PAYDAY_FEE * 2;
      d.balance += PAYDAY_FEE * 2;
      ev.push({ kind: 'rollover', fee: PAYDAY_FEE * 2 });
    } else {
      if (d.freeUntil && d.back !== undefined) d.back += d.balance * (d.later! / 12);
      if (d.freeUntil && s.month >= d.freeUntil) {
        // The 0% deal is over. A deferred-interest card adds everything it had been counting
        const added = Math.round(d.back ?? 0);
        d.balance += added;
        s.interest += added;
        s.backdated += added;
        d.apr = d.later!;
        d.freeUntil = undefined;
        d.name = d.name.replace(', 0% for now', '');
        ev.push({ kind: 'promoEnd', debt: d, added });
      }
      const i = d.balance * (d.apr / 12);
      d.balance += i;
      s.interest += i;
    }
  }
  // Pay every minimum, then the extra at the target; what's left rolls to the next highest-rate block
  let money = s.budget;
  for (const d of live(s)) {
    if (d.payday) continue;
    const pay = Math.min(d.balance, Math.max(d.minFloor, d.balance * d.minPct), money);
    d.balance -= pay;
    money -= pay;
  }
  if (s.minimumsOnly) money = 0;
  const order = [s.debts.find((d) => d.id === s.target), ...live(s).sort((a, b) => b.apr - a.apr)].filter((d): d is Debt => !!d && d.balance > 0);
  for (const d of order) {
    if (money <= 0) break;
    const pay = Math.min(d.balance, money);
    s.aimed[d.id] = (s.aimed[d.id] ?? 0) + pay;
    d.balance -= pay;
    money -= pay;
  }
  for (const d of s.debts) {
    if (d.balance <= 0.005 && d.paidOffMonth === null) {
      d.balance = 0;
      d.paidOffMonth = s.month;
      s.knocked.push(d.id);
      ev.push({ kind: 'knocked', debt: d });
    }
  }
  if (!live(s).some((d) => d.id === s.target)) {
    const next = live(s).sort((a, b) => b.apr - a.apr)[0];
    if (next) s.target = next.id;
  }
  s.log.push({ month: s.month, owed: owed(s) });
  s.month++;
  if (s.month > s.months || live(s).length === 0) {
    s.done = true;
    ev.push({ kind: 'done' });
    return;
  }
  ev.push({ kind: 'month', month: s.month });
  if (s.level === 'advanced' && s.month === MOVE_MONTH && s.debts[0].balance > 300) {
    s.pending = { kind: 'move', name: 'A new card offers a balance transfer', cost: Math.round(Math.min(MOVE_MAX, s.debts[0].balance)) };
    ev.push({ kind: 'surprise', s: s.pending });
  } else if (s.surpriseMonths.includes(s.month)) {
    s.pending = rng.pick(SURPRISES);
    ev.push({ kind: 'surprise', s: s.pending });
  } else if (s.month % (s.level === 'advanced' ? 5 : 3) === (s.level === 'advanced' ? 1 : 0)) {
    s.pending = rng.pick(WANTS);
    ev.push({ kind: 'surprise', s: s.pending });
  }
}

export const finished = (s: KnockState) => s.done;
/** What the two years cost: interest and fees, plus what's still owed counts against you. */
export const cost = (s: KnockState) => Math.round(s.interest + s.fees);
export const START_TOTAL = startingDebts().reduce((a, d) => a + d.balance, 0);

export function knockScore(s: KnockState): number {
  // Interest and fees paid, plus the interest the leftover balance would still cost over a year
  const tail = live(s).reduce((a, d) => a + d.balance * Math.min(trueApr(d), 1), 0);
  const total = cost(s) + tail;
  const { best, worst } = SETUP[s.level ?? 'base'];
  return Math.round(Math.max(0, Math.min(100, ((worst - total) / (worst - best)) * 100)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

export function lossCause(s: KnockState): string | undefined {
  if (knockScore(s) >= 45) return undefined;
  if (s.backdated > 0) return `The store card's 0% deal ran out in month ${DEFER_MONTH} with money still on it, so ${usd(s.backdated)} of interest was added in one go. Clear a deferred-interest balance before the deadline.`;
  if (s.wantsCharged > (s.level === 'entry' ? 200 : 400)) return `You charged ${usd(s.wantsCharged)} of wants to cards you were trying to pay off, so the tower kept growing back.`;
  if (s.fees > 0) return `The payday loan cost ${usd(s.fees)} in fees: about ${pct((PAYDAY_FEE * 26) / 500)} a year. The credit card at ${pct(0.249)} was far cheaper.`;
  if (s.minimumsOnly) return `Paying only the minimums kept ${usd(owed(s))} of debt growing. The minimum is what lenders need, not what you can pay.`;
  return `Your extra went to low-rate loans while the high-rate cards kept growing. Aim the extra at the highest APR first.`;
}

export function takeaway(s: KnockState): string {
  if (s.level === 'advanced' && s.backdated) return `"0% until month ${DEFER_MONTH}" was deferred interest: the store kept count at ${pct(DEFER_APR)} the whole time and charged you ${usd(s.backdated)} when the balance was not cleared. A true 0% card only charges interest from the end date on.`;
  if (s.level === 'advanced' && s.moved) return `Moving ${usd(s.moved)} from ${pct(0.249)} to 0% cost a ${usd(s.moved * MOVE_FEE)} fee and saved about ${usd((s.moved * 0.249 * MOVE_FREE) / 12 / 1.6)} of interest. It only works if you pay the balance down before the rate jumps to ${pct(MOVE_APR)}.`;
  return `You paid ${usd(s.interest)} in interest${s.fees ? ` and ${usd(s.fees)} in payday fees` : ''} over ${Math.min(s.months, s.log.length)} months and ${owed(s) ? `still owe ${usd(owed(s))}` : 'paid everything off'}. Every extra dollar aimed at the highest-rate debt saves the most interest.`;
}
