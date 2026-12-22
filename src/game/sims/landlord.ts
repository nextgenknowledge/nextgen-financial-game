/**
 * Landlord Life (Real Estate Office): buy a rental with a mortgage, pick tenants, handle repairs,
 * and fast-forward three years. Rent comes in; the mortgage, taxes, insurance and upkeep go out.
 * The score is your return on the down payment. Pure model (tests/sims/landlord.test.ts); the
 * screen is src/activities/kinds/games/Landlord.tsx.
 */
import type { Rng } from '../rng';

export const MONTHS = 36;
export const MONTH_SECONDS = 3;
export const MORTGAGE_RATE = 0.065;
export const START_CASH = 70_000;
export const EVICTION = 2500;
export const PMI_RATE = 0.01;

/** Entry plays two years, and homes earn a little more rent. */
export const EASY_MONTHS = 24;
/** Advanced: an adjustable loan starts lower, then moves to the market rate after a year. */
export const ARM = { start: 0.055, resetAt: 12, low: 0.05, high: 0.09 } as const;

export interface Listing {
  id: number;
  name: string;
  icon: string;
  price: number;
  /** Rent the area supports for this place. */
  rent: number;
  /** 0..1: how worn it is (worn places need more repairs). */
  wear: number;
}

export interface Applicant {
  id: number;
  name: string;
  score: number;
  /** Monthly income ÷ rent: landlords like 3x or more. */
  incomeRatio: number;
  offer: number;
  missed?: number;
  /** Hidden: chance a month's rent is missed. */
  risk: number;
}

export interface LandlordState {
  month: number;
  cash: number;
  home: Listing | null;
  loan: number;
  payment: number;
  value: number;
  tenant: Applicant | null;
  vacantMonths: number;
  /** Repairs waiting (cost grows while ignored). */
  repair: null | { what: string; cost: number; months: number };
  rentIn: number;
  mortgagePaid: number;
  interestPaid: number;
  upkeep: number;
  repairsPaid: number;
  missedRent: number;
  downPayment: number;
  evictions: number;
  pmiPaid: number;
  /** Months in this run. */
  months: number;
  /** The loan's yearly rate now. */
  rate: number;
  arm: boolean;
  lost: null | { cause: string };
}

export function monthlyPayment(principal: number, rate = MORTGAGE_RATE, years = 30): number {
  const r = rate / 12;
  const n = years * 12;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

const PLACES: [string, string][] = [
  ['Two-bed flat on Elm Row', '🏢'],
  ['Little house in Lakeside', '🏠'],
  ['Duplex unit near the park', '🏘️'],
  ['Studio above the café', '🏪'],
  ['Townhouse on Mill Hill', '🏡'],
];

export function listings(rng: Rng, easy = false): Listing[] {
  return rng.shuffle([...PLACES]).slice(0, 3).map(([name, icon], i) => {
    const price = Math.round((170 + rng.next() * 140) / 5) * 5000;
    const wear = rng.next();
    // Worn places are cheaper for the rent they bring, but need more repairs
    const yieldPct = (easy ? 0.092 : 0.075) + wear * 0.025 + (rng.next() - 0.5) * 0.01;
    return { id: i, name, icon, price, rent: Math.round((price * yieldPct) / 12 / 25) * 25, wear };
  });
}

export function newLandlord(easy = false): LandlordState {
  return { months: easy ? EASY_MONTHS : MONTHS, rate: MORTGAGE_RATE, arm: false, month: 0, cash: START_CASH, home: null, loan: 0, payment: 0, value: 0, tenant: null, vacantMonths: 0, repair: null, rentIn: 0, mortgagePaid: 0, interestPaid: 0, upkeep: 0, repairsPaid: 0, missedRent: 0, downPayment: 0, evictions: 0, pmiPaid: 0, lost: null };
}

/** Buy with `downPct` down (plus 3% closing costs). False if you can't afford it. */
export function buyHome(s: LandlordState, l: Listing, downPct: number, arm = false): boolean {
  const down = l.price * downPct;
  const closing = l.price * 0.03;
  if (down + closing > s.cash) return false;
  s.cash -= down + closing;
  s.downPayment = down + closing;
  s.home = l;
  s.loan = l.price - down;
  s.arm = arm;
  s.rate = arm ? ARM.start : MORTGAGE_RATE;
  s.payment = monthlyPayment(s.loan, s.rate);
  s.value = l.price;
  return true;
}

const NAMES = ['Priya', 'Marco', 'The Okafors', 'Leo', 'Hana', 'Sam', 'Dev', 'Ruth', 'Kofi', 'Aisha'];

export function applicant(rng: Rng, rent: number, id: number): Applicant {
  const score = Math.round(560 + rng.next() * 260);
  const incomeRatio = Math.round((1.8 + rng.next() * 2.4) * 10) / 10;
  const offer = Math.round((rent * (0.9 + rng.next() * 0.25)) / 25) * 25;
  const risk = Math.max(0.01, Math.min(0.4, 0.25 - (score - 560) / 1300 + Math.max(0, 3 - incomeRatio) * 0.08));
  return { id, name: NAMES[Math.floor(rng.next() * NAMES.length)], score, incomeRatio, offer, risk };
}

export function accept(s: LandlordState, a: Applicant) {
  s.tenant = a;
}

/** How likely an applicant is to keep paying. */
export const tenantLight = (a: Applicant): 'good' | 'warn' | 'bad' => (a.risk < 0.12 ? 'good' : a.risk < 0.2 ? 'warn' : 'bad');

/** Fix the waiting repair now. */
export function fixRepair(s: LandlordState): boolean {
  if (!s.repair || s.cash < s.repair.cost) return false;
  s.cash -= s.repair.cost;
  s.repairsPaid += s.repair.cost;
  s.repair = null;
  return true;
}

const REPAIRS: [string, number][] = [
  ['Leaky tap', 150],
  ['Broken water heater', 1200],
  ['Roof leak', 2200],
  ['Furnace not working', 1800],
  ['Cracked window', 400],
  ['Fridge died', 900],
];

export type MonthEvent = { kind: 'repair'; what: string; cost: number } | { kind: 'missed'; amount: number } | { kind: 'moveOut'; why: string } | { kind: 'reset'; from: number; to: number; payment: number } | null;

/** A month passes: rent, mortgage, taxes and insurance, upkeep, surprises and the market. */
export function endMonth(s: LandlordState, rng: Rng): MonthEvent {
  const h = s.home!;
  let ev: MonthEvent = null;
  if (s.tenant) {
    if (rng.next() < s.tenant.risk / 2.5) {
      s.missedRent += s.tenant.offer;
      ev = { kind: 'missed', amount: s.tenant.offer };
      // Two missed months and you have to evict: legal fees and an empty unit
      s.tenant.missed = (s.tenant.missed ?? 0) + 1;
      if (s.tenant.missed >= 2) {
        s.cash -= EVICTION;
        s.repairsPaid += EVICTION;
        s.evictions++;
        ev = { kind: 'moveOut', why: `${s.tenant.name} missed rent twice, so you had to evict: $${EVICTION.toLocaleString('en-US')} in legal fees.` };
        s.tenant = null;
      }
    } else {
      s.cash += s.tenant.offer;
      s.rentIn += s.tenant.offer;
    }
  } else s.vacantMonths++;
  // Mortgage: interest first, the rest pays down the loan
  const interest = s.loan * (s.rate / 12);
  s.loan = Math.max(0, s.loan - (s.payment - interest));
  s.cash -= s.payment;
  s.mortgagePaid += s.payment;
  s.interestPaid += interest;
  // Property tax, insurance and routine upkeep: about 2% of the value a year, more if worn.
  // Under 20% down, lenders add mortgage insurance (PMI) until you reach 20% equity.
  const pmi = s.loan > h.price * 0.8 ? (s.loan * PMI_RATE) / 12 : 0;
  s.pmiPaid += pmi;
  const costs = (h.price * (0.017 + h.wear * 0.008)) / 12 + pmi;
  s.cash -= costs;
  s.upkeep += costs;
  // Ignored repairs get worse, and a tenant may leave over one
  if (s.repair) {
    s.repair.months++;
    s.repair.cost = Math.round(s.repair.cost * 1.25);
    // Deferred repairs knock the value down until they're fixed
    s.value -= s.repair.cost * 0.5;
    if (s.repair.months >= 3) {
      // The inspector makes you fix it, at the grown price
      s.cash -= s.repair.cost;
      s.repairsPaid += s.repair.cost;
      ev = { kind: 'repair', what: `Inspector ordered the ${s.repair.what.toLowerCase()} fixed`, cost: s.repair.cost };
      s.repair = null;
    } else if (s.tenant && rng.next() < 0.3 * s.repair.months) {
      ev = { kind: 'moveOut', why: `${s.tenant.name} moved out: the ${s.repair.what.toLowerCase()} never got fixed.` };
      s.tenant = null;
    }
  } else if (rng.next() < 0.09 + h.wear * 0.12) {
    const [what, cost] = REPAIRS[Math.floor(rng.next() * REPAIRS.length)];
    s.repair = { what, cost: Math.round(cost * (0.8 + rng.next() * 0.5)), months: 0 };
    ev = { kind: 'repair', what, cost: s.repair.cost };
  }
  // Leases end now and then
  if (!ev && s.tenant && rng.next() < 0.04) {
    ev = { kind: 'moveOut', why: `${s.tenant.name}'s lease is up and they're moving on.` };
    s.tenant = null;
  }
  // The market: about 4% a year on average, with wobbles
  s.value *= 1 + (0.04 + (rng.next() - 0.5) * 0.06) / 12;
  s.month++;
  // An adjustable loan moves to the market rate, whatever that is by then
  if (s.arm && s.month === ARM.resetAt) {
    const from = s.rate;
    s.rate = ARM.low + (ARM.high - ARM.low) * rng.next();
    s.payment = monthlyPayment(s.loan, s.rate, 29);
    ev = { kind: 'reset', from, to: s.rate, payment: s.payment };
  }
  if (!s.lost && s.cash < 0) s.lost = { cause: `Foreclosure in month ${s.month}: your cash ran out and the $${Math.round(s.payment).toLocaleString('en-US')} mortgage payment bounced.${s.vacantMonths > 4 ? ` The place sat empty for ${s.vacantMonths} months.` : ''}` };
  return ev;
}

export const equity = (s: LandlordState) => s.value - s.loan;

/** Tax, insurance, upkeep and any mortgage insurance for a month. */
export const running = (h: Listing, loan: number) => (h.price * (0.017 + h.wear * 0.008)) / 12 + (loan > h.price * 0.8 ? (loan * PMI_RATE) / 12 : 0);

/** Return on the money you put in: cash gained plus equity, over the down payment. */
export function roi(s: LandlordState): number {
  if (!s.downPayment) return 0;
  return (s.cash - (START_CASH - s.downPayment) + equity(s) - s.downPayment) / s.downPayment;
}

export function landlordScore(s: LandlordState): number {
  if (s.lost) return 10;
  return Math.round(Math.max(0, Math.min(100, 30 + ((roi(s) * MONTHS) / s.months) * 120)));
}

export function takeaway(s: LandlordState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const cashFlow = (s.rentIn - s.mortgagePaid - s.upkeep - s.repairsPaid) / Math.max(1, s.month);
  if (s.lost) return `Your monthly costs (a ${usd(s.payment)} mortgage payment plus about ${usd(s.upkeep / Math.max(1, s.month))} for tax, insurance and upkeep) kept going when the rent didn't. Landlords keep a cash reserve of several months' costs for empty months and surprise repairs.`;
  if (s.arm && s.month >= ARM.resetAt && Math.abs(s.rate - MORTGAGE_RATE) > 0.005) return `Your adjustable loan started at ${ARM.start * 100}% and reset to ${(s.rate * 100).toFixed(1)}%, against ${MORTGAGE_RATE * 100}% for a fixed one. ${s.rate > MORTGAGE_RATE ? 'It was cheap at first and then cost you more' : 'This time the gamble paid off'}: with an adjustable rate, you carry the risk of rates rising instead of the bank.`;
  if (s.pmiPaid > 500) return `A small down payment meant ${usd(s.pmiPaid)} in mortgage insurance (PMI) on top of ${usd(s.interestPaid)} in interest. Cash flow averaged ${usd(cashFlow)} a month and your equity reached ${usd(equity(s))}. Putting 20% down avoids PMI.`;
  return `Over ${s.month} months you collected ${usd(s.rentIn)} in rent and paid ${usd(s.interestPaid)} in mortgage interest; cash flow averaged ${usd(cashFlow)} a month and your equity grew to ${usd(equity(s))}. Rentals earn from two places: rent and a home's rising value.`;
}
