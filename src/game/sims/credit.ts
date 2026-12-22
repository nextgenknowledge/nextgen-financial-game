/**
 * Score Climber (Credit Bureau): two years with a credit card. Purchases arrive and you put each
 * on the card or pay by debit; every statement is a platform: pay in full and it holds, pay the
 * minimum and it cracks (and interest piles on), skip it and it's a gap. Your credit score is how
 * high you climb. Pure model (tests/sims/credit.test.ts); the screen is
 * src/activities/kinds/games/ScoreClimber.tsx.
 */
import type { Rng } from '../rng';

export const MONTHS = 24;
export const MONTH_SECONDS = 4;
export const INCOME = 500;
/** Your share of the rent, paid from cash every month. */
export const RENT = 260;
export const APR = 0.24;
export const LATE_FEE = 35;
export const START_LIMIT = 1000;

export type Pay = 'full' | 'min' | 'late';

export interface Purchase {
  id: number;
  icon: string;
  label: string;
  amount: number;
  need: boolean;
}

export interface Offer {
  id: number;
  text: string;
  saving: number;
}

export interface CreditState {
  month: number;
  cash: number;
  limit: number;
  /** What's on the card right now (new spending plus anything carried over). */
  balance: number;
  /** Payment history, one entry per statement. */
  history: Pay[];
  inquiries: number;
  /** Months since the newest card was opened (lowers your average account age). */
  newCardAge: number;
  cards: number;
  interestPaid: number;
  fees: number;
  /** Utilization at the last statement (balance over limit). */
  util: number;
  score: number;
  lost: null | { cause: string };
  /** The card's yearly rate now. */
  apr: number;
  /** Penalty rate (unlocked at the Loan Desk): one late payment moves the card to PENALTY_APR for good. */
  penalty: boolean;
  /** Limit cut (a later unlock): heavy use or a missed payment shrinks the credit limit to CUT_LIMIT. */
  cuts: boolean;
  wasCut: boolean;
  /** Statements in this run (Entry plays one year). */
  months: number;
}
export const CUT_LIMIT = 700;
export const EASY_MONTHS = 12;
export const PENALTY_APR = 0.2999;

export function newCredit(opts: { penalty?: boolean; cuts?: boolean; easy?: boolean } = {}): CreditState {
  const s: CreditState = { apr: APR, penalty: !!opts.penalty, cuts: !!opts.cuts, wasCut: false, months: opts.easy ? EASY_MONTHS : MONTHS, month: 0, cash: 300, limit: START_LIMIT, balance: 0, history: [], inquiries: 0, newCardAge: 99, cards: 1, interestPaid: 0, fees: 0, util: 0, score: 0, lost: null };
  s.score = creditScore(s);
  return s;
}

/**
 * A simple FICO-style score from 300 to 850: payment history 35%, how much of your limit you use
 * 30%, length of history 15%, new credit 10%, credit mix 10%.
 */
export function creditScore(s: CreditState): number {
  const n = s.history.length;
  const late = s.history.filter((h) => h === 'late').length;
  const recentLate = s.history.slice(-6).filter((h) => h === 'late').length;
  // The first missed payment does the most damage: about 100 points on a clean record
  const payment = n === 0 ? 0.6 : Math.max(0, 1 - (late ? 0.25 : 0) - late * 0.22 - recentLate * 0.12);
  const util = s.util <= 0.1 ? 1 : Math.max(0, 1 - (s.util - 0.1) / 0.8);
  const length = Math.min(1, (n + 6) / 48) * (s.newCardAge < 6 ? 0.85 : 1);
  const fresh = Math.max(0, 1 - s.inquiries * 0.25);
  const mix = 0.5 + Math.min(0.3, (s.cards - 1) * 0.15);
  return Math.round(300 + 550 * (0.35 * payment + 0.3 * util + 0.15 * length + 0.1 * fresh + 0.1 * mix));
}

const BUYS: [string, string, number, number, boolean][] = [
  ['🛒', 'Groceries', 50, 110, true],
  ['📱', 'Phone bill', 45, 45, true],
  ['🚌', 'Bus pass', 40, 40, true],
  ['🩺', 'Pharmacy', 15, 40, true],
  ['🍕', 'Pizza night', 20, 35, false],
  ['🎮', 'New game', 60, 70, false],
  ['👟', 'Sneakers', 90, 160, false],
  ['🎤', 'Concert tickets', 70, 120, false],
  ['☕', 'Coffee runs', 15, 30, false],
  ['🎁', "Friend's birthday gift", 25, 50, false],
  ['🧥', 'Winter jacket', 70, 120, true],
];

export function purchase(rng: Rng, id: number): Purchase {
  const [icon, label, lo, hi, need] = BUYS[Math.floor(rng.next() * BUYS.length)];
  return { id, icon, label, amount: Math.round(lo + (hi - lo) * rng.next()), need };
}

export function offer(rng: Rng, id: number): Offer {
  const saving = 10 + Math.round(rng.next() * 15);
  return { id, text: `Open a store card today and save ${saving}% on this purchase!`, saving };
}

/** Pay for a purchase. Returns false when it can't be paid that way (no cash, or over the limit). */
export function buy(s: CreditState, p: Purchase, how: 'card' | 'debit' | 'skip'): boolean {
  if (how === 'skip') return !p.need;
  if (how === 'debit') {
    if (s.cash < p.amount) return false;
    s.cash -= p.amount;
    return true;
  }
  if (s.balance + p.amount > s.limit) return false;
  s.balance += p.amount;
  return true;
}

/** Take the store-card offer: more credit and a discount, but a hard inquiry and a young account. */
export function takeOffer(s: CreditState) {
  s.cards++;
  s.limit += 500;
  s.inquiries++;
  s.newCardAge = 0;
  s.score = creditScore(s);
}

export function minimumDue(s: CreditState): number {
  return s.balance <= 0 ? 0 : Math.min(s.balance, Math.max(25, Math.round(s.balance * 0.03)));
}

/**
 * The statement: pay in full, pay the minimum or skip it. Whatever stays on the card is charged
 * interest; a skipped payment adds a late fee. Income arrives after.
 */
export function payStatement(s: CreditState, how: Pay): { paid: number; interest: number; cut: boolean } {
  const hadCut = s.wasCut;
  s.util = s.limit > 0 ? s.balance / s.limit : 0;
  let paid = 0;
  if (how === 'full') {
    paid = Math.min(s.balance, s.cash);
    if (paid < s.balance) how = paid >= minimumDue(s) ? 'min' : 'late';
  } else if (how === 'min') {
    paid = Math.min(minimumDue(s), s.cash);
    if (paid < minimumDue(s)) how = 'late';
  }
  // Nothing owed this month: an on-time month all the same
  if (s.balance <= 0) how = 'full';
  s.cash -= paid;
  s.balance -= paid;
  let interest = 0;
  if (s.balance > 0) {
    interest = s.balance * (s.apr / 12);
    s.balance += interest;
    s.interestPaid += interest;
  }
  if (how === 'late') {
    s.balance += LATE_FEE;
    s.fees += LATE_FEE;
    if (s.penalty) s.apr = PENALTY_APR;
  }
  s.history.push(how);
  if (s.cuts && !s.wasCut && (how === 'late' || s.util > 0.6)) {
    s.wasCut = true;
    s.limit = CUT_LIMIT + (s.cards - 1) * 500;
  }
  s.month++;
  s.newCardAge++;
  if (s.month % 12 === 0) s.inquiries = Math.max(0, s.inquiries - 1);
  s.cash += INCOME - RENT;
  s.score = creditScore(s);
  const last2 = s.history.slice(-2);
  if (!s.lost && last2.length === 2 && last2.every((h) => h === 'late')) s.lost = { cause: `Sent to collections in month ${s.month}: two payments missed in a row. Your score fell to ${s.score}.` };
  return { paid, interest, cut: s.wasCut && !hadCut };
}

/** 0..100 from the final credit score (580 = nothing, 800+ = everything, or 775 in a one-year run) and the interest paid. */
export function climbScore(s: CreditState): number {
  if (s.lost) return 10;
  const sc = Math.max(0, Math.min(1, (s.score - 580) / (s.months < MONTHS ? 195 : 220)));
  const cost = Math.max(0, Math.min(1, s.interestPaid / 300));
  return Math.round(Math.max(0, Math.min(100, sc * 85 + (1 - cost) * 15)));
}

export function takeaway(s: CreditState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (s.penalty && s.apr > APR && s.interestPaid > 20) return `One missed payment moved your card to a ${(PENALTY_APR * 100).toFixed(2)}% penalty rate for good, and carrying a balance cost you ${usd(s.interestPaid)} in interest. Most card agreements allow this after a single late payment, so the first one is the one that matters.`;
  if (s.interestPaid > 20) return `Carrying a balance cost you ${usd(s.interestPaid)} in interest at ${Math.round(s.apr * 1000) / 10}% a year${s.fees ? `, plus ${usd(s.fees)} in late fees` : ''}. Paying the statement in full every month costs $0.`;
  if (s.util > 0.3) return `You used ${Math.round(s.util * 100)}% of your limit. Keeping it under 30% (under $${Math.round(s.limit * 0.3)} here) is one of the quickest ways to a better score.`;
  return `${s.history.filter((h) => h === 'full').length} on-time, paid-in-full statements took your score to ${s.score} for $0 in interest: payment history is 35% of a credit score.`;
}
