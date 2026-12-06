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

export const MONTHS = 24;
export const MONTH_SECONDS = 6;
export const BUDGET = 700;
export const PAYDAY_FEE = 75;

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
}

export function startingDebts(): Debt[] {
  return [
    { id: 'card', name: 'Credit card', icon: '💳', balance: 2400, apr: 0.249, minPct: 0.03, minFloor: 35, start: 2400, paidOffMonth: null },
    { id: 'store', name: 'Store card', icon: '🛍', balance: 650, apr: 0.199, minPct: 0.04, minFloor: 25, start: 650, paidOffMonth: null },
    { id: 'car', name: 'Car loan', icon: '🚗', balance: 4800, apr: 0.069, minPct: 0, minFloor: 165, start: 4800, paidOffMonth: null },
    { id: 'student', name: 'Student loan', icon: '🎓', balance: 7500, apr: 0.048, minPct: 0, minFloor: 85, start: 7500, paidOffMonth: null },
  ];
}

export const minimum = (d: Debt) => (d.balance <= 0 ? 0 : Math.min(d.balance * (1 + d.apr / 12), d.payday ? d.balance + PAYDAY_FEE : Math.max(d.minFloor, d.balance * d.minPct)));

export interface Surprise {
  kind: 'surprise' | 'want';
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

export function newKnock(rng: Rng): KnockState {
  const a = rng.int(4, 8);
  const b = rng.int(13, 18);
  return { month: 1, t: 0, debts: startingDebts(), target: 'store', minimumsOnly: false, interest: 0, fees: 0, pending: null, surpriseMonths: [a, b], log: [], knocked: [], wantsCharged: 0, done: false };
}

export const owed = (s: KnockState) => Math.round(s.debts.reduce((a, d) => a + Math.max(0, d.balance), 0));
export const live = (s: KnockState) => s.debts.filter((d) => d.balance > 0.005);
export const minimums = (s: KnockState) => live(s).reduce((a, d) => a + minimum(d), 0);
export const extra = (s: KnockState) => (s.minimumsOnly ? 0 : Math.max(0, BUDGET - minimums(s)));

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

export type KnockEvent = { kind: 'month'; month: number } | { kind: 'knocked'; debt: Debt } | { kind: 'surprise'; s: Surprise } | { kind: 'rollover'; fee: number } | { kind: 'done' };

export function tick(s: KnockState, dt: number, rng: Rng): KnockEvent[] {
  const ev: KnockEvent[] = [];
  if (s.done || s.pending) return ev;
  s.t += dt;
  if (s.t >= MONTH_SECONDS) {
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
      const i = d.balance * (d.apr / 12);
      d.balance += i;
      s.interest += i;
    }
  }
  // Pay every minimum, then the extra at the target; what's left rolls to the next highest-rate block
  let money = BUDGET;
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
  if (s.month > MONTHS || live(s).length === 0) {
    s.done = true;
    ev.push({ kind: 'done' });
    return;
  }
  ev.push({ kind: 'month', month: s.month });
  if (s.surpriseMonths.includes(s.month)) {
    s.pending = rng.pick(SURPRISES);
    ev.push({ kind: 'surprise', s: s.pending });
  } else if (s.month % 3 === 0) {
    s.pending = rng.pick(WANTS);
    ev.push({ kind: 'surprise', s: s.pending });
  }
}

export const finished = (s: KnockState) => s.done;
/** What the two years cost: interest and fees, plus what's still owed counts against you. */
export const cost = (s: KnockState) => Math.round(s.interest + s.fees);
export const START_TOTAL = startingDebts().reduce((a, d) => a + d.balance, 0);
export const BEST = 1200;
export const WORST = 3200;

export function knockScore(s: KnockState): number {
  // Interest and fees paid, plus the interest the leftover balance would still cost over a year
  const tail = live(s).reduce((a, d) => a + d.balance * Math.min(d.apr, 1), 0);
  const total = cost(s) + tail;
  return Math.round(Math.max(0, Math.min(100, ((WORST - total) / (WORST - BEST)) * 100)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

export function lossCause(s: KnockState): string | undefined {
  if (knockScore(s) >= 45) return undefined;
  if (s.wantsCharged > 400) return `You charged ${usd(s.wantsCharged)} of wants to cards you were trying to pay off, so the tower kept growing back.`;
  if (s.fees > 0) return `The payday loan cost ${usd(s.fees)} in fees: about ${pct((PAYDAY_FEE * 26) / 500)} a year. The credit card at ${pct(0.249)} was far cheaper.`;
  if (s.minimumsOnly) return `Paying only the minimums kept ${usd(owed(s))} of debt growing. The minimum is what lenders need, not what you can pay.`;
  return `Your extra went to low-rate loans while the high-rate cards kept growing. Aim the extra at the highest APR first.`;
}

export function takeaway(s: KnockState): string {
  return `You paid ${usd(s.interest)} in interest${s.fees ? ` and ${usd(s.fees)} in payday fees` : ''} over ${Math.min(MONTHS, s.month)} months and ${owed(s) ? `still owe ${usd(owed(s))}` : 'paid everything off'}. Every extra dollar aimed at the highest-rate debt saves the most interest.`;
}
