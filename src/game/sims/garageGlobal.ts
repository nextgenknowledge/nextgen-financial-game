/**
 * Garage to Global (Business Registry Tower): grow a bike-repair business from a garage over twelve
 * quarters. Hire, open branches, spend on marketing, and choose a structure: a sole trader's
 * business debts are their own, while a limited company (LLC) keeps your savings safe when a
 * lawsuit lands. A co-founder splits the company with you at the start (all at once or vesting
 * over time) and quits halfway; an investor offers cash for a slice; a huge order arrives that
 * you may not be able to fill. Pure model (tests/sims/garageGlobal.test.ts); the screen is
 * src/activities/kinds/games/GarageGlobal.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const QUARTERS = 12;
export const QUARTER_SECONDS = 8;
export const PRICE = 70;
export const PARTS = 20;
export const PER_STAFF = 150;
export const SALARY = 4000;
export const BRANCH_COST = 20_000;
export const BRANCH_RENT = 2500;
export const LLC_COST = 2000;
export const LLC_ADMIN = 500;
export const MARKETING = [0, 1500, 4000];
export const LAWSUIT = 45_000;
export const BIG_ORDER = 600;
export const ORDER_PENALTY = 15_000;
export const INVESTOR = { cash: 80_000, pct: 25 };
export const START_COMPANY = 10_000;
export const START_PERSONAL = 40_000;
export const EASY_LAWSUIT = 20_000;
/** Advanced: a bank loan costs interest but no share of the company. */
export const LOAN = 30_000;
export const LOAN_MAX = 2;
export const LOAN_RATE = 0.02;
/** Advanced: Hong Kong's lower profits tax rates, for a sole trader and a company. */
export const TAX = { sole: 0.075, llc: 0.0825 };
/** Advanced: someone new does half the work in their first quarter. */
const NEW_HIRE = 0.5;
type EventId = 'cofounder' | 'lawsuit' | 'investor' | 'order';
const WHEN: Record<number, EventId> = { 5: 'cofounder', 6: 'lawsuit', 7: 'investor', 9: 'order' };
const EASY_WHEN: Record<number, EventId> = { 3: 'cofounder', 4: 'lawsuit', 6: 'order' };

export type Structure = 'sole' | 'llc';
export type Split = 'equal' | 'vest' | null;

export interface GarageState {
  level?: Difficulty;
  total: number;
  /** People still learning the job this quarter. */
  trainees: number;
  loans: number;
  taxPaid: number;
  /** The share the co-founder left with. */
  leftWith: number;
  q: number;
  cash: number;
  personal: number;
  staff: number;
  branches: number;
  marketing: number;
  structure: Structure;
  split: Split;
  cofounderPct: number;
  investorPct: number;
  rep: number;
  /** Extra jobs owed this quarter from an accepted big order. */
  order: number;
  orderTaken: boolean;
  lawsuitPaidPersonally: number;
  shielded: number;
  penalties: number;
  lastProfit: number;
  lastJobs: number;
  lastDemand: number;
  broke: boolean;
  history: { q: number; profit: number; cash: number }[];
  /** Slow payers (unlocked at Trade Finance Docks): the big order is paid PAY_LAG quarters after the work. */
  slowPay: boolean;
  /** Money the chain owes you, and the quarter it arrives. */
  owed: null | { amount: number; due: number };
}
export const PAY_LAG = 2;

export function newGarage(opts: { slowPay?: boolean; level?: Difficulty } = {}): GarageState {
  return { level: opts.level, total: opts.level === 'entry' ? 8 : QUARTERS, trainees: 0, loans: 0, taxPaid: 0, leftWith: 0, slowPay: !!opts.slowPay, owed: null, q: 1, cash: START_COMPANY, personal: START_PERSONAL, staff: 1, branches: 1, marketing: 0, structure: 'sole', split: null, cofounderPct: 0, investorPct: 0, rep: 1, order: 0, orderTaken: false, lawsuitPaidPersonally: 0, shielded: 0, penalties: 0, lastProfit: 0, lastJobs: 0, lastDemand: 0, broke: false, history: [] };
}

export const ownPct = (s: GarageState) => 100 - s.cofounderPct - s.investorPct;
export const capacity = (s: GarageState) => Math.round((s.staff - s.trainees * NEW_HIRE) * PER_STAFF);
export function demand(s: GarageState, rng?: Rng): number {
  const base = s.branches * 250 * (1 + 0.3 * s.marketing) * s.rep * Math.pow(1.06, s.q - 1);
  return Math.round(base * (rng ? rng.range(0.9, 1.1) : 1));
}
export const costs = (s: GarageState) => (s.staff - 1) * SALARY + s.branches * BRANCH_RENT + MARKETING[s.marketing] + (s.structure === 'llc' ? LLC_ADMIN : 0) + s.loans * LOAN * LOAN_RATE;

/** Start: who owns what. 'equal' splits 50/50 today; 'vest' earns the co-founder's half over 16 quarters. */
export function chooseSplit(s: GarageState, split: 'equal' | 'vest') {
  s.split = split;
  s.cofounderPct = 50;
}

export function hire(s: GarageState) {
  s.staff++;
  if (s.level === 'advanced') s.trainees++;
}
export function fire(s: GarageState) {
  if (s.staff > 1) s.staff--;
  s.trainees = Math.max(0, s.trainees - 1);
}
export function borrow(s: GarageState): boolean {
  if (s.loans >= LOAN_MAX) return false;
  s.loans++;
  s.cash += LOAN;
  return true;
}
export function repay(s: GarageState): boolean {
  if (!s.loans || s.cash < LOAN) return false;
  s.loans--;
  s.cash -= LOAN;
  return true;
}
export function openBranch(s: GarageState): boolean {
  if (s.cash < BRANCH_COST) return false;
  s.cash -= BRANCH_COST;
  s.branches++;
  return true;
}
export function becomeLlc(s: GarageState): boolean {
  if (s.structure === 'llc' || s.cash < LLC_COST) return false;
  s.cash -= LLC_COST;
  s.structure = 'llc';
  return true;
}

export type Event =
  | { id: 'cofounder'; keeps: number }
  | { id: 'lawsuit'; amount: number }
  | { id: 'investor' }
  | { id: 'order'; jobs: number };

/** The event that greets you at the start of a quarter, if any. */
export function eventFor(s: GarageState): Event | null {
  const id = (s.level === 'entry' ? EASY_WHEN : WHEN)[s.q];
  if (id === 'cofounder') return { id, keeps: s.split === 'vest' ? Math.round((50 * (s.q - 1)) / 16) : 50 };
  if (id === 'lawsuit') return { id, amount: s.level === 'entry' ? EASY_LAWSUIT : LAWSUIT };
  if (id === 'order') return { id, jobs: s.level === 'entry' ? 300 : BIG_ORDER };
  return id ? { id } : null;
}

/** Apply an event (yes matters for the investor and the order). */
export function resolve(s: GarageState, e: Event, yes: boolean) {
  if (e.id === 'cofounder') s.cofounderPct = s.leftWith = e.keeps;
  else if (e.id === 'lawsuit') {
    const fromCompany = Math.min(Math.max(0, s.cash), e.amount);
    s.cash -= fromCompany;
    const rest = e.amount - fromCompany;
    if (rest > 0) {
      if (s.structure === 'sole') {
        s.personal -= rest;
        s.lawsuitPaidPersonally += rest;
      } else {
        // Limited liability: the company settles for what it has; your own savings are safe
        s.shielded += rest;
        s.rep *= 0.92;
      }
    }
  } else if (e.id === 'investor' && yes) {
    s.cash += INVESTOR.cash;
    s.investorPct = Math.round(INVESTOR.pct * (ownPct(s) / 100) + 0) + 0;
    // The investor's slice comes out of everyone's share
    s.cofounderPct = Math.round(s.cofounderPct * (1 - INVESTOR.pct / 100));
    s.investorPct = INVESTOR.pct;
  } else if (e.id === 'order' && yes) {
    s.order = e.jobs;
    s.orderTaken = true;
  }
}

/** Run the quarter: jobs done, costs paid. Losses beyond the company's cash fall on you if you're a sole trader. */
export function runQuarter(s: GarageState, rng: Rng): { jobs: number; demand: number; profit: number; missedOrder: boolean; tax: number } {
  if (s.owed && s.q >= s.owed.due) {
    s.cash += s.owed.amount;
    s.owed = null;
  }
  const want = demand(s, rng);
  const cap = capacity(s);
  const jobs = Math.min(want + s.order, cap);
  let missedOrder = false;
  let held = 0;
  if (s.order) {
    const regular = Math.min(want, cap);
    const orderDone = jobs - regular;
    // The chain pays on long terms: the work and the parts are paid for now, the money comes later
    if (s.slowPay && orderDone > 0) {
      held = orderDone * PRICE;
      s.owed = { amount: held, due: s.q + PAY_LAG };
    }
    if (orderDone < s.order * 0.9) {
      missedOrder = true;
      s.cash -= ORDER_PENALTY;
      s.penalties += ORDER_PENALTY;
      s.rep *= 0.85;
    }
    s.order = 0;
  }
  // Long queues cost reputation; a sensible service builds it
  s.rep = Math.max(0.5, Math.min(1.4, s.rep * (want > cap * 1.15 ? 0.96 : 1.02)));
  const gross = jobs * (PRICE - PARTS) - costs(s);
  const tax = s.level === 'advanced' ? Math.round(Math.max(0, gross) * TAX[s.structure]) : 0;
  s.taxPaid += tax;
  s.trainees = 0;
  const profit = gross - tax;
  s.cash += profit - held;
  if (s.cash < 0) {
    if (s.structure === 'sole') {
      s.personal += s.cash;
      s.lawsuitPaidPersonally += 0;
      s.cash = 0;
      if (s.personal < 0) s.broke = true;
    } else {
      s.broke = true;
    }
  }
  s.lastProfit = profit;
  s.lastJobs = jobs;
  s.lastDemand = want;
  s.history.push({ q: s.q, profit, cash: s.cash });
  s.q++;
  return { jobs, demand: want, profit, missedOrder, tax };
}

export const finished = (s: GarageState) => s.broke || s.q > s.total;
/** The company's value: its cash plus four quarters of profit. */
export const companyValue = (s: GarageState) => Math.max(0, s.cash - s.loans * LOAN + (s.owed?.amount ?? 0) + 4 * Math.max(0, s.lastProfit));
export const yourWealth = (s: GarageState) => Math.max(0, s.personal) + (companyValue(s) * ownPct(s)) / 100;
export const TARGET = 300_000;
const TARGETS = { entry: 145_000, advanced: 300_000 };

export function garageScore(s: GarageState): number {
  if (s.broke) return 10;
  const target = s.level ? TARGETS[s.level] : TARGET;
  return Math.round(Math.max(0, Math.min(100, ((yourWealth(s) - START_PERSONAL) / (target - START_PERSONAL)) * 100)));
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: GarageState): string | undefined {
  if (garageScore(s) >= 45) return undefined;
  if (s.broke) return s.structure === 'sole' ? `The business ran out of money and, as a sole trader, its debts were yours: your savings went too.` : `The company ran out of cash. As an LLC, your own savings were safe, but the business is gone.`;
  if (s.lawsuitPaidPersonally > 10_000) return `The lawsuit took ${hk(s.lawsuitPaidPersonally)} from your own savings. A limited company (LLC) would have kept your money separate from the business's.`;
  if (s.split === 'equal' && s.cofounderPct >= 37) return `Your co-founder left early and kept half the company. Vesting, where a share is earned over time, protects the people who stay.`;
  if (s.penalties) return `You took an order you couldn't fill and paid a ${hk(ORDER_PENALTY)} penalty. Growth needs capacity first.`;
  return `The business ended worth ${hk(companyValue(s))}, and you own ${ownPct(s)}% of it. Staff only pay off when there's demand for them, and branches only when there's cash and staff to run them.`;
}

export function takeaway(s: GarageState): string {
  if (s.slowPay && s.orderTaken) return `The big order was profitable, but the chain paid ${PAY_LAG} quarters later, so you paid wages and parts long before the money came in. Profit is not cash: plenty of growing businesses fail while making money, because their customers pay slowly.`;
  if (s.structure === 'llc' && s.shielded > 0) return `When the ${hk(s.level === 'entry' ? EASY_LAWSUIT : LAWSUIT)} lawsuit landed, the LLC kept ${hk(s.shielded)} of it away from your own savings. That's limited liability.`;
  if (s.structure === 'sole' && s.lawsuitPaidPersonally > 0) return `As a sole trader, ${hk(s.lawsuitPaidPersonally)} of the lawsuit came from your own savings. Setting up an LLC cost ${hk(LLC_COST)}.`;
  if (s.taxPaid && s.loans) return `You finished owing the bank ${hk(s.loans * LOAN)}, but you still own ${ownPct(s)}% of the business. A loan costs interest, and selling a share costs part of every future profit.`;
  return `You own ${ownPct(s)}% of a business worth ${hk(companyValue(s))}. ${s.split === 'vest' ? `Vesting meant your departing co-founder left with ${s.leftWith}% instead of 50%.` : 'Your co-founder kept 50% when they left, because the split had no vesting.'}`;
}
