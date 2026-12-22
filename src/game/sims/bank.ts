/**
 * Run the Bank (Fin City Bank): set the savings rate you pay and the loan rate you charge, decide
 * on loan applications, and keep enough cash in the vault for withdrawals. Lend too much and a
 * rush of withdrawals becomes a bank run. Pure model (tests/sims/bank.test.ts); the screen is
 * src/activities/kinds/games/RunTheBank.tsx.
 */
import type { Rng } from '../rng';

/** One year, a month every six seconds (the clock stops while a big decision is on the desk). */
export const MONTHS = 12;
export const MONTH_SECONDS = 6;
/** What the bank across the street pays on savings and charges on loans (yearly). */
export const RIVAL = { save: 0.02, loan: 0.1 } as const;
/** Loan applications a month: fewer, bigger ones, so each is worth a look. */
export const APPS_PER_MONTH = 2;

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
  /** Who borrowed it (loans you made, not the ones that came with the bank). */
  name?: string;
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
  /** A second rise at HIKE_AGAIN. */
  hikeAgain: boolean;
  /** Entry: rates stay put and only two of the big decisions come up. */
  easy: boolean;
  /** A big depositor's money, paid its own higher rate (the big-deposit decision). */
  bigDeposit: number;
}
export const HIKE_MONTH = 6;
export const HIKE_AGAIN = 9;
export const HIKE = 0.025;

/** You take over a working bank: half the deposits are already lent out to steady borrowers. */
export const STARTING_BOOK = [80_000, 70_000, 60_000, 50_000, 45_000, 35_000];

export function newBank(opts: { hikes?: boolean; hikeAgain?: boolean; easy?: boolean } = {}): BankState {
  const loans: Loan[] = STARTING_BOOK.map((amount, i) => ({ id: -1 - i, amount, rate: 0.085, risk: 0.04, defaulted: false }));
  const lent = STARTING_BOOK.reduce((a, b) => a + b, 0);
  return { week: 0, deposits: 1_000_000, vault: 1_000_000 - lent, loans, saveRate: RIVAL.save, loanRate: RIVAL.loan, profit: 0, interestEarned: 0, interestPaid: 0, defaults: 0, rumour: 0, lost: null, lastWithdrawal: 0, approved: 0, declined: 0, emergency: false, owedCentral: 0, rival: { ...RIVAL }, hikes: !!opts.hikes, hikeAgain: !!opts.hikeAgain, easy: !!opts.easy, bigDeposit: 0 };
}

/** A strong year's profit (full marks for profit). */
export const PROFIT_GOAL = 30_000;

const k = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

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
  ['Elena', '👩', 'buy a first home'],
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
  const amount = Math.round((20 + rng.next() * 80) / 5) * 5 * 1000;
  // Default risk: high for low scores and heavy debts
  // Chance of default over the year: about 2% for great credit, 11% at 650, 35% for poor credit
  const risk = Math.max(0.015, Math.min(0.6, 0.35 * Math.exp(-(score - 540) / 95) + Math.max(0, dti - 0.36) * 0.8));
  return { id, name, icon, purpose, amount, score, dti, risk };
}

/** What a loan should bring in by year end at today's rate: the interest, and the likely loss to set against it. */
export function outlook(s: BankState, a: Applicant): { interest: number; loss: number } {
  const left = (MONTHS - s.week) / MONTHS;
  const steep = Math.max(0, s.loanRate - s.rival.loan) * 3;
  return { interest: a.amount * s.loanRate * left, loss: a.amount * 0.6 * (a.risk + steep) * left };
}
/** Good, could go either way, or likely to lose money. */
export function riskLight(s: BankState, a: Applicant): 'good' | 'warn' | 'bad' {
  const o = outlook(s, a);
  return o.loss < o.interest * 0.5 ? 'good' : o.loss < o.interest ? 'warn' : 'bad';
}

/** Approve a loan: cash leaves the vault and starts earning interest. */
export function approve(s: BankState, a: Applicant): boolean {
  if (a.amount > s.vault) return false;
  s.vault -= a.amount;
  s.loans.push({ id: a.id, amount: a.amount, rate: s.loanRate, risk: a.risk, defaulted: false, name: a.name });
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
export function endMonth(s: BankState, rng: Rng): { withdrawn: number; defaulted: number; repaid: number; rush: boolean; hike: boolean; net: number; paidIn: { name: string; amount: number }[]; failed: { name?: string; loss: number }[] } {
  const w = 1 / 12;
  // Interest earned on loans and paid to savers
  let earned = 0;
  const paidIn: { name: string; amount: number }[] = [];
  const failed: { name?: string; loss: number }[] = [];
  for (const l of s.loans)
    if (!l.defaulted) {
      earned += l.amount * l.rate * w;
      if (l.name) paidIn.push({ name: l.name, amount: l.amount * l.rate * w });
    }
  const paid = (s.deposits - s.bigDeposit) * s.saveRate * w + s.bigDeposit * BIG_DEPOSIT.rate * w;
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
      failed.push({ name: l.name, loss: l.amount * 0.6 });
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
  const hike = (s.hikes && s.week === HIKE_MONTH) || (s.hikeAgain && s.week === HIKE_AGAIN);
  if (hike) s.rival = { save: s.rival.save + HIKE, loan: s.rival.loan + HIKE };
  return { withdrawn, defaulted, repaid, rush, hike, net: earned - paid, paidIn, failed };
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

/**
 * Four times a year a bigger decision lands on the desk and the clock waits for it. Each teaches
 * something the loan queue can't: what money costs a bank, saving a loan versus writing it off,
 * reserve rules, and trading future interest for cash today.
 */
export type SituationId = 'big-deposit' | 'late-borrower' | 'examiner' | 'sell-loans';
/** The month (s.week, once it has ended) each one arrives. */
export const SITUATIONS: [number, SituationId][] = [
  [2, 'big-deposit'],
  [5, 'late-borrower'],
  [8, 'examiner'],
  [10, 'sell-loans'],
];
export const BIG_DEPOSIT = { amount: 250_000, rate: 0.04 } as const;
export const RESERVE_RULE = 0.1;
export const EXAM_FINE = 12_000;
export const LOAN_SALE = 0.97;
export const RESTRUCTURE_RATE = 0.04;

export interface Situation {
  id: SituationId;
  title: string;
  text: string;
  yes: string;
  /** Left out when there is only one thing to do. */
  no?: string;
}

const worstLoan = (s: BankState) => [...s.loans].filter((l) => !l.defaulted).sort((a, b) => b.risk - a.risk)[0];

/** The decision for this month, if there is one (null when it doesn't apply, say no loans to sell). */
export function situationFor(s: BankState): Situation | null {
  const id = SITUATIONS.find(([m]) => m === s.week)?.[1];
  if (!id || (s.easy && id !== 'late-borrower' && id !== 'examiner')) return null;
  if (id === 'big-deposit')
    return {
      id,
      title: 'A big depositor walks in',
      text: `Northwind Freight wants to keep ${k(BIG_DEPOSIT.amount)} with you for the rest of the year, but only at ${BIG_DEPOSIT.rate * 100}% (you pay other savers ${(s.saveRate * 100).toFixed(1)}%). It is costly money unless you lend it out for more than that.`,
      yes: 'Take the deposit',
      no: 'Turn it down',
    };
  if (id === 'late-borrower') {
    const l = worstLoan(s);
    if (!l) return null;
    return {
      id,
      title: 'A borrower is falling behind',
      text: `Your riskiest borrower (${k(l.amount)} at ${(l.rate * 100).toFixed(1)}%) has missed a payment. Cut their rate to ${RESTRUCTURE_RATE * 100}% so they can keep paying, or write the loan off now and get 40% back.`,
      yes: `Cut the rate to ${RESTRUCTURE_RATE * 100}%`,
      no: 'Write it off',
    };
  }
  if (id === 'examiner') {
    const rr = reserveRatio(s);
    if (rr >= RESERVE_RULE)
      return {
        id,
        title: 'The bank examiner visits',
        text: `The rule is cash of at least ${RESERVE_RULE * 100}% of deposits. You hold ${(rr * 100).toFixed(0)}%, so you pass. Reserve rules exist so a bank can pay out on a normal bad day.`,
        yes: 'Good',
      };
    return {
      id,
      title: 'The bank examiner visits',
      text: s.emergency
        ? `The rule is cash of at least ${RESERVE_RULE * 100}% of deposits, and you hold only ${(rr * 100).toFixed(0)}%. Your central bank loan is used up, so you pay a ${k(EXAM_FINE)} fine.`
        : `The rule is cash of at least ${RESERVE_RULE * 100}% of deposits, and you hold only ${(rr * 100).toFixed(0)}%. Borrow ${k(EMERGENCY.cash)} from the central bank (a ${k(EMERGENCY.fee)} fee) to top up, or pay a ${k(EXAM_FINE)} fine.`,
      yes: s.emergency ? `Pay the ${k(EXAM_FINE)} fine` : 'Borrow from the central bank',
      no: s.emergency ? undefined : `Pay the ${k(EXAM_FINE)} fine`,
    };
  }
  const out = loansOut(s);
  if (out < 100_000) return null;
  return {
    id,
    title: 'Another bank wants your loans',
    text: `Harbour Bank offers ${LOAN_SALE * 100} cents on the dollar for all ${s.loans.length} of your loans: ${k(out * LOAN_SALE)} in cash today. You give up the interest still to come, but no defaults can hurt you either.`,
    yes: `Sell them for ${k(out * LOAN_SALE)}`,
    no: 'Keep them',
  };
}

/** Carry out the choice; returns what happened, for the news line. */
export function resolveSituation(s: BankState, id: SituationId, yes: boolean): string {
  if (id === 'big-deposit') {
    if (!yes) return 'You turned the deposit down. Your cheaper money stays cheap.';
    s.bigDeposit = BIG_DEPOSIT.amount;
    s.deposits += BIG_DEPOSIT.amount;
    s.vault += BIG_DEPOSIT.amount;
    return `${k(BIG_DEPOSIT.amount)} more in the vault, costing ${BIG_DEPOSIT.rate * 100}% a year. Lend it out to make it pay.`;
  }
  if (id === 'late-borrower') {
    const l = worstLoan(s);
    if (!l) return '';
    if (yes) {
      l.rate = RESTRUCTURE_RATE;
      l.risk *= 0.35;
      return 'You cut the rate. You earn less on that loan, but it is far more likely to be paid back.';
    }
    l.defaulted = true;
    s.defaults += l.amount;
    s.profit -= l.amount * 0.6;
    s.vault += l.amount * 0.4;
    s.loans = s.loans.filter((x) => !x.defaulted);
    return `Written off: ${k(l.amount * 0.4)} came back and ${k(l.amount * 0.6)} is lost.`;
  }
  if (id === 'examiner') {
    if (reserveRatio(s) >= RESERVE_RULE) return '';
    if (yes && !s.emergency) {
      borrowEmergency(s);
      return `The central bank lent you ${k(EMERGENCY.cash)} for a ${k(EMERGENCY.fee)} fee. You pass the exam.`;
    }
    s.profit -= EXAM_FINE;
    s.vault -= EXAM_FINE;
    return `You paid a ${k(EXAM_FINE)} fine for holding too little cash.`;
  }
  if (!yes) return 'You kept your loans and the interest still to come.';
  const out = loansOut(s);
  s.vault += out * LOAN_SALE;
  s.profit -= out * (1 - LOAN_SALE);
  s.loans = [];
  return `Sold for ${k(out * LOAN_SALE)} in cash. Your vault is safe, but no more loan interest is coming in.`;
}

/** 0..100: profit made without running out of cash. */
export function bankScore(s: BankState): number {
  if (s.lost) return 10;
  const p = Math.max(0, Math.min(1, s.profit / PROFIT_GOAL));
  const safe = Math.max(0, Math.min(1, reserveRatio(s) / 0.15));
  return Math.round(p * 75 + safe * 25);
}


export function takeaway(s: BankState): string {
  if (s.lost) return 'Banks lend out most of your deposit and keep only a slice as cash. That works until everyone wants their money at once, which is why deposit insurance (up to $250,000 per person in the US) exists.';
  const old = s.hikes ? s.loans.filter((l) => l.rate < s.rival.loan - 0.005).length : 0;
  if (s.hikes && old) return `When rates rose ${HIKE * 100 * (s.hikeAgain ? 2 : 1)} points, savers wanted more straight away, but ${old} loan${old === 1 ? '' : 's'} you had already made kept the old rate. Borrowing short and lending long squeezes a bank when rates climb: it is what sank several US banks in 2023.`;
  const spread = ((s.interestEarned - s.interestPaid) / Math.max(1, s.interestEarned)) * 100;
  return `Your bank earned ${k(s.interestEarned)} in loan interest and paid savers ${k(s.interestPaid)}: that gap (the spread) is how banks make money. Bad loans cost you ${k(s.defaults * 0.6)}${spread > 0 ? '' : ', more than the spread earned'}.`;
}
