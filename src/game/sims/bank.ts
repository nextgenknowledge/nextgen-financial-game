/**
 * Run the Bank (Fin City Bank): set the savings rate you pay and the loan rate you charge, decide
 * on loan applications, and keep enough cash in the vault for withdrawals. Lend too much and a
 * rush of withdrawals becomes a bank run. Pure model (tests/sims/bank.test.ts); the screen is
 * src/activities/kinds/games/RunTheBank.tsx.
 */
import type { Rng } from '../rng';

/** Two years, a month every six seconds. */
export const MONTHS = 24;
export const MONTH_SECONDS = 6;
/** What the bank across the street pays on savings and charges on loans (yearly). */
export const RIVAL = { save: 0.02, loan: 0.1 } as const;
/** Loan applications a month. */
export const APPS_PER_MONTH = 3;

export interface Applicant {
  id: number;
  name: string;
  icon: string;
  purpose: string;
  amount: number;
  score: number;
  /** Debt-to-income: monthly debts over monthly income. */
  dti: number;
  /** Chance the loan defaults over the run (hidden from the player; the score and DTI hint at it). */
  risk: number;
}

export interface Loan {
  id: number;
  amount: number;
  rate: number;
  risk: number;
  defaulted: boolean;
}

export interface BankState {
  week: number;
  deposits: number;
  vault: number;
  loans: Loan[];
  saveRate: number;
  loanRate: number;
  profit: number;
  interestEarned: number;
  interestPaid: number;
  defaults: number;
  /** Withdrawal rush announced for next month (a rumour). */
  rumour: number;
  lost: null | { cause: string };
  lastWithdrawal: number;
  approved: number;
  declined: number;
  /** Borrowed from the central bank this run (once only). */
  emergency: boolean;
  owedCentral: number;
  /** What the bank across the street pays and charges now. */
  rival: { save: number; loan: number };
  /** Rate hikes (unlocked at the Loan Desk): the central bank raises rates at HIKE_MONTH. */
  hikes: boolean;
}
export const HIKE_MONTH = 10;
export const HIKE = 0.025;

export function newBank(opts: { hikes?: boolean } = {}): BankState {
  return { week: 0, deposits: 1_000_000, vault: 1_000_000, loans: [], saveRate: RIVAL.save, loanRate: RIVAL.loan, profit: 0, interestEarned: 0, interestPaid: 0, defaults: 0, rumour: 0, lost: null, lastWithdrawal: 0, approved: 0, declined: 0, emergency: false, owedCentral: 0, rival: { ...RIVAL }, hikes: !!opts.hikes };
}

export const loansOut = (s: BankState) => s.loans.reduce((t, l) => t + (l.defaulted ? 0 : l.amount), 0);
/** Share of deposits kept as cash in the vault. */
export const reserveRatio = (s: BankState) => (s.deposits > 0 ? Math.max(0, s.vault - s.owedCentral) / s.deposits : 0);

const NAMES: [string, string, string][] = [
  ['Priya', '👩', 'expand her bakery'],
  ['Marco', '🧑', 'buy a used delivery van'],
  ['Mrs Okafor', '👵', 'fix her roof'],
  ['Leo', '🧒', 'pay for college'],
  ['Hana', '👩', 'open a nail studio'],
  ['Sam', '🧑', 'consolidate credit card debt'],
  ['The Garcias', '👪', 'buy their first home'],
  ['Dev', '🧑', 'launch a phone app'],
  ['Ruth', '🧓', 'renovate a rental flat'],
  ['Kofi', '🧑', 'buy farm equipment'],
  ['Aisha', '👩', 'start a food truck'],
  ['Tom', '🧑', 'buy a sports car'],
];

/** A new loan application: better credit and lower debts mean lower risk. */
export function applicant(rng: Rng, id: number): Applicant {
  const [name, icon, purpose] = NAMES[Math.floor(rng.next() * NAMES.length)];
  const score = Math.round(540 + rng.next() * 280);
  const dti = Math.round((0.1 + rng.next() * 0.45) * 100) / 100;
  const amount = Math.round((10 + rng.next() * 60) / 5) * 5 * 1000;
  // Default risk: high for low scores and heavy debts
  // Chance of default over the two years: about 2% for great credit, 11% at 650, 35% for poor credit
  const risk = Math.max(0.015, Math.min(0.6, 0.35 * Math.exp(-(score - 540) / 95) + Math.max(0, dti - 0.36) * 0.8));
  return { id, name, icon, purpose, amount, score, dti, risk };
}

/** Approve a loan: cash leaves the vault and starts earning interest. */
export function approve(s: BankState, a: Applicant): boolean {
  if (a.amount > s.vault) return false;
  s.vault -= a.amount;
  s.loans.push({ id: a.id, amount: a.amount, rate: s.loanRate, risk: a.risk, defaulted: false });
  s.approved++;
  return true;
}

export function decline(s: BankState) {
  s.declined++;
}

/**
 * A month passes: interest in and out, deposits flowing with your savings rate, loans repaying
 * or defaulting, and the withdrawals that test your vault.
 */
export function endMonth(s: BankState, rng: Rng): { withdrawn: number; defaulted: number; repaid: number; rush: boolean; hike: boolean } {
  const w = 1 / 12;
  // Interest earned on loans and paid to savers
  let earned = 0;
  for (const l of s.loans) if (!l.defaulted) earned += l.amount * l.rate * w;
  const paid = s.deposits * s.saveRate * w;
  s.interestEarned += earned;
  s.interestPaid += paid;
  s.vault += earned - paid;
  s.profit += earned - paid;
  s.deposits += paid; // savers' interest stays in their accounts
  // Deposits drift toward you when you pay more than the rival bank, away when you pay less
  const pull = (s.saveRate - s.rival.save) * 4;
  // Paychecks and savings come in every month (about what normal withdrawals take out)
  const flow = s.deposits * (0.035 + Math.max(-0.04, Math.min(0.05, pull * 0.6 + (rng.next() - 0.5) * 0.01)));
  s.deposits += flow;
  s.vault += flow;
  // Loans: some pay back, some default (more often when the rate is steep)
  let defaulted = 0;
  let repaid = 0;
  for (const l of s.loans) {
    if (l.defaulted) continue;
    const steep = Math.max(0, l.rate - s.rival.loan) * 3;
    if (rng.next() < (l.risk + steep) / MONTHS) {
      l.defaulted = true;
      defaulted += l.amount;
      s.defaults += l.amount;
      s.profit -= l.amount * 0.6; // about 40% is recovered
      s.vault += l.amount * 0.4;
    } else if (rng.next() < 0.03) {
      l.defaulted = true; // paid off early: out of the book
      s.vault += l.amount;
      repaid += l.amount;
    }
  }
  s.loans = s.loans.filter((l) => !l.defaulted);
  // Withdrawals: a normal month takes 2 to 5% of deposits; a rumour sends a rush
  const rush = s.rumour > 0;
  const share = rush ? s.rumour : 0.02 + rng.next() * 0.03;
  const withdrawn = s.deposits * share;
  s.rumour = 0;
  s.lastWithdrawal = withdrawn;
  s.deposits -= withdrawn;
  s.vault -= withdrawn;
  if (s.vault < 0 && !s.lost) {
    s.lost = { cause: `Bank run in month ${s.week + 1}: customers asked for $${Math.round(withdrawn / 1000)}k but your vault had only $${Math.round((s.vault + withdrawn) / 1000)}k, because $${Math.round(loansOut(s) / 1000)}k was lent out.` };
  }
  // Next month's rumour: more likely, and a bigger rush, when the vault looks thin
  const thin = Math.max(0, 0.2 - reserveRatio(s));
  if (rng.next() < 0.08 + thin * 1.5) s.rumour = 0.07 + rng.next() * 0.08 + thin * 0.8;
  s.week++;
  // The central bank raises rates: savers expect more at once, but loans already made keep their old rate
  const hike = s.hikes && s.week === HIKE_MONTH;
  if (hike) s.rival = { save: s.rival.save + HIKE, loan: s.rival.loan + HIKE };
  return { withdrawn, defaulted, repaid, rush, hike };
}

/** Emergency cash from the central bank: keeps the doors open, at a price. */
export const EMERGENCY = { cash: 150000, fee: 6000 } as const;

export function borrowEmergency(s: BankState): boolean {
  if (s.emergency) return false;
  s.emergency = true;
  s.vault += EMERGENCY.cash;
  s.deposits += 0; // it's a loan to the bank, not a deposit
  s.profit -= EMERGENCY.fee;
  s.owedCentral = EMERGENCY.cash;
  return true;
}

/** 0..100: profit made without running out of cash. */
export function bankScore(s: BankState): number {
  if (s.lost) return 10;
  const p = Math.max(0, Math.min(1, s.profit / 60000));
  const safe = Math.max(0, Math.min(1, reserveRatio(s) / 0.15));
  return Math.round(p * 75 + safe * 25);
}

const k = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function takeaway(s: BankState): string {
  if (s.lost) return 'Banks lend out most of your deposit and keep only a slice as cash. That works until everyone wants their money at once, which is why deposit insurance (up to $250,000 per person in the US) exists.';
  const old = s.hikes ? s.loans.filter((l) => l.rate < s.rival.loan - 0.005).length : 0;
  if (s.hikes && old) return `When rates rose ${HIKE * 100} points, savers wanted more straight away, but ${old} loan${old === 1 ? '' : 's'} you had already made kept the old rate. Borrowing short and lending long squeezes a bank when rates climb: it is what sank several US banks in 2023.`;
  const spread = ((s.interestEarned - s.interestPaid) / Math.max(1, s.interestEarned)) * 100;
  return `Your bank earned ${k(s.interestEarned)} in loan interest and paid savers ${k(s.interestPaid)}: that gap (the spread) is how banks make money. Bad loans cost you ${k(s.defaults * 0.6)}${spread > 0 ? '' : ', more than the spread earned'}.`;
}
