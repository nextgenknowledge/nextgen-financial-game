/**
 * The Loan Desk (Fin City Bank, the park): borrowers sit down across from you with an application
 * and three documents. Check what they wrote against the papers, ask a question or two, work out
 * how likely they are to repay, then set a rate or turn them down. A rate has to cover what the
 * bank pays savers plus the chance of not being paid back, but a dear loan raises the payment, and
 * good borrowers walk away. After the last one, five years pass and the loans are paid or not.
 *
 * Money is in dollars. Pure model (tests/sims/loanDesk.test.ts); the scene is
 * src/activities/world/LoanScene.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const FUNDING = 0.03; // what the bank pays its savers
export const YEARS = 5;
export const RATE_MIN = 0.04;
export const RATE_MAX = 0.24;

export interface LoanRank {
  name: string;
  news: string;
  /** Sound decisions, over every run, to reach it. */
  at: number;
  people: number;
  questions: number;
  /** Chance that an application leaves something out. */
  fib: number;
  /** Chance of a recession during the loans. */
  slump: number;
}
export const LOAN_RANKS: LoanRank[] = [
  { name: 'Loan Officer', news: 'Six borrowers. Check each form against the papers behind it.', at: 0, people: 6, questions: 2, fib: 0.3, slump: 0 },
  { name: 'Senior Loan Officer', news: 'Seven borrowers, and more of them leave something out.', at: 5, people: 7, questions: 2, fib: 0.45, slump: 0 },
  { name: 'Credit Manager', news: 'There is now a one in three chance of a recession, and more people miss payments in one.', at: 14, people: 7, questions: 1, fib: 0.5, slump: 0.33 },
  { name: 'Chief Credit Officer', news: 'Eight borrowers, one question each and a shaky economy.', at: 28, people: 8, questions: 1, fib: 0.55, slump: 0.45 },
];

/** A rank as it plays at each difficulty: Entry has fewer people and no recessions, Advanced has both twists from the start. */
export function loanLevel(rank: LoanRank, level?: Difficulty): LoanRank {
  if (level === 'entry') return { ...rank, people: 4, questions: 2, fib: Math.min(0.4, rank.fib), slump: 0 };
  if (level === 'advanced') return { ...rank, fib: Math.min(0.6, rank.fib + 0.1), slump: Math.max(0.2, rank.slump) };
  return rank;
}

export type AskId = 'work' | 'debt' | 'plan';
export const ASKS: Record<AskId, string> = { work: 'How steady is your work?', debt: 'Is there any debt you did not list?', plan: 'What happens if this goes wrong?' };
export const ASK_IDS: AskId[] = ['work', 'debt', 'plan'];

export interface Borrower {
  name: string;
  job: string;
  purpose: string;
  hello: string;
  amount: number;
  /** Something the bank could sell if they stop paying. */
  backed: string | null;
  /** Per month: what the form says, and what the papers show. */
  saidPay: number;
  pay: number;
  saidDebts: number;
  debts: number;
  score: number;
  late: number;
  savings: number;
  /** Years in this job. */
  tenure: number;
  answers: Record<AskId, { text: string; tone: 'good' | 'mid' | 'bad'; shift: number }>;
  /** The most they will pay before they go elsewhere. */
  limit: number;
}

const PEOPLE: [string, string, number][] = [
  ['Rosa Delmar', 'School bus driver', 3600], ['Theo Brandt', 'Line cook', 3000], ['Imani Cole', 'Dental hygienist', 5900], ['Walt Pruitt', 'Retired postal worker', 3300],
  ['Nadia Farouk', 'Nurse', 6400], ['Gus Lindqvist', 'Carpenter', 4800], ['Priya Raman', 'Software tester', 6900], ['Marcus Webb', 'Warehouse lead', 4200],
  ['Lena Ortiz', 'Hair stylist', 3500], ['Sam Okafor', 'Electrician', 6100], ['Bea Holloway', 'Librarian', 4400], ['Joon Park', 'Courier', 3200],
];
const PLANS: [string, string | null, [number, number]][] = [
  ['Used pickup truck', 'the truck', [12, 26]], ['New roof', null, [9, 20]], ['Wedding', null, [8, 22]], ['Food cart', 'the cart', [14, 32]],
  ['Pay off credit cards', null, [8, 18]], ['Night school tuition', null, [9, 24]], ['Kitchen rebuild', null, [12, 30]], ['Delivery van', 'the van', [16, 34]],
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const round = (v: number, to: number) => Math.round(v / to) * to;

/** Monthly payment on a loan. */
export function payment(amount: number, rate: number): number {
  const m = rate / 12;
  return (amount * m) / (1 - (1 + m) ** (-YEARS * 12));
}
export const dti = (debts: number, pay: number, extra = 0) => (debts + extra) / Math.max(1, pay);
/** Share of the loan the bank never sees again if they stop paying. */
export const lossShare = (b: Borrower) => (b.backed ? 0.35 : 0.65);

/** Chance of default over the life of the loan. */
export function chance(b: Borrower, rate: number, o: { pay?: number; debts?: number; asked?: AskId[]; slump?: number } = {}): number {
  const ratio = dti(o.debts ?? b.debts, o.pay ?? b.pay, payment(b.amount, rate));
  const months = b.savings / (o.pay ?? b.pay);
  const asked = (o.asked ?? ASK_IDS).reduce((a, q) => a + b.answers[q].shift, 0);
  const z = -2.15 + 7 * (ratio - 0.34) + (690 - b.score) / 52 + (months < 0.7 ? 0.5 : months > 3 ? -0.45 : 0) + (b.tenure < 1 ? 0.45 : b.tenure > 6 ? -0.25 : 0) + asked + (o.slump ?? 0);
  return 1 / (1 + Math.exp(-z));
}
/** What the bank expects to make on a loan over its life, with a given chance of default. */
export function expected(b: Borrower, rate: number, p: number, funding = FUNDING): number {
  // Balances fall as they are paid, so interest is earned on about half the loan
  const earned = b.amount * (rate - funding) * YEARS * 0.54;
  return (1 - p) * earned + p * (earned * 0.35 - b.amount * lossShare(b) * 0.72);
}
/** The lowest rate at which a loan stops losing money on average; null when none does. */
export function breakEven(b: Borrower, o: Parameters<typeof chance>[2] = {}): number | null {
  for (let r = RATE_MIN; r <= RATE_MAX + 1e-9; r += 0.0025) if (expected(b, r, chance(b, r, o)) > 0) return r;
  return null;
}

function borrower(rank: LoanRank, who: [string, string, number], plan: (typeof PLANS)[number], r: Rng): Borrower {
  const sound = r.normal(); // how well things are going for them
  const pay = round(who[2] * r.range(0.88, 1.15), 50);
  const score = round(clamp(684 + sound * 48 + r.normal() * 30, 530, 820), 1);
  const debts = round(pay * clamp(0.22 - sound * 0.06 + r.normal() * 0.07, 0.03, 0.5), 10);
  const fib = r.chance(rank.fib);
  const which = r.int(0, 2);
  const saidPay = fib && which !== 1 ? round(pay * r.range(1.16, 1.42), 50) : pay;
  const saidDebts = fib && which !== 0 ? round(debts * r.range(0.3, 0.65), 10) : debts;
  const steady = r.next();
  const hidden = r.next();
  const net = r.next();
  const b: Borrower = {
    name: who[0], job: who[1], purpose: plan[0], backed: plan[1], amount: round(Math.min(r.range(plan[2][0], plan[2][1]) * 1000, pay * 6.5), 500),
    hello: '', saidPay, pay, saidDebts, debts, score, late: score < 620 ? r.int(2, 5) : score < 690 ? r.int(0, 2) : 0,
    savings: round(pay * clamp(1.7 + sound * 1.1 + r.normal() * 0.9, 0.05, 8), 50), tenure: Math.round(clamp(3.5 + r.normal() * 3, 0.2, 18) * 10) / 10,
    answers: {
      work: steady < 0.22 ? { text: 'They have been cutting hours. It should pick up.', tone: 'bad', shift: 0.8 } : steady < 0.68 ? { text: 'Same employer, same hours. Nothing has changed.', tone: 'mid', shift: 0 } : { text: 'They just made me a supervisor. It starts next month.', tone: 'good', shift: -0.5 },
      debt: hidden < 0.2 ? { text: 'I owe my brother a fair bit. He is getting impatient.', tone: 'bad', shift: 0.7 } : { text: 'No. What you see there is everything.', tone: 'mid', shift: 0 },
      plan: net < 0.25 ? { text: 'I had not thought about that, to be honest.', tone: 'bad', shift: 0.4 } : net < 0.6 ? { text: 'I would cut back and keep paying.', tone: 'mid', shift: 0 } : { text: 'My partner works too, and we could live on one wage.', tone: 'good', shift: -0.55 },
    },
    limit: 0,
  };
  b.hello = `I would like ${usd(b.amount)} for ${plan[0] === 'Pay off credit cards' ? 'paying off my credit cards' : `a ${plan[0].toLowerCase()}`}.`.replace('a night school', 'night school');
  // Other lenders look at the same papers, so better borrowers have cheaper choices
  const fair = breakEven(b) ?? 0.2;
  b.limit = clamp(fair + r.range(0.025, 0.07), 0.07, 0.2);
  return b;
}
export const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

/** The best that could have been done with a borrower, knowing everything. */
export function best(b: Borrower, slump = 0, funding = FUNDING): { rate: number | null; worth: number } {
  let out: { rate: number | null; worth: number } = { rate: null, worth: 0 };
  for (let r = RATE_MIN; r <= b.limit + 1e-9; r += 0.0025) {
    const w = expected(b, r, chance(b, r, { slump }), funding);
    if (w > out.worth) out = { rate: r, worth: w };
  }
  return out;
}

/* ───────── The day ───────── */

export interface Sheet {
  pay: number;
  debts: number;
  rate: number;
  paySeen: boolean;
  debtsSeen: boolean;
}
export interface Ruling {
  b: Borrower;
  kind: 'lent' | 'declined' | 'walked';
  rate: number;
  /** Chance of default the bank really faced, and the profit that implied. */
  risk: number;
  worth: number;
  ideal: { rate: number | null; worth: number };
  sound: boolean;
  /** What happened: the year they stopped paying (0 is never), and the bank's profit. */
  failed: number;
  profit: number;
}
export interface Desk {
  rankIndex: number;
  rank: LoanRank;
  rng: Rng;
  people: Borrower[];
  at: number;
  phase: 'meet' | 'reply' | 'years' | 'over';
  sheet: Sheet;
  asked: AskId[];
  rulings: Ruling[];
  recession: boolean;
  /** Entry: the rate is set for you and a risk light sums up the papers. */
  entry: boolean;
  /** Edges from the park's building games (src/game/careers.ts). */
  edges: string[];
}
/** Cheap deposits (Run the Bank): your savers are paid less, so every loan earns more. */
export const fundingOf = (d: Desk) => (d.edges.includes('cheap-deposits') ? 0.025 : FUNDING) - (d.edges.includes('cafe-regulars') ? 0.003 : 0);
/** Bureau access (Score Climber): one more question for each borrower. */
export const questionsOf = (d: Desk) => d.rank.questions + (d.edges.includes('bureau-access') ? 1 : 0);
export const now = (d: Desk) => d.people[d.at];
const fresh = (b: Borrower): Sheet => ({ pay: b.saidPay, debts: b.saidDebts, rate: 0.1, paySeen: false, debtsSeen: false });

export function openDesk(rankIndex: number, rng: Rng, edges: string[] = [], level?: Difficulty): Desk {
  const rank = loanLevel(LOAN_RANKS[rankIndex], level);
  const who = rng.shuffle([...PEOPLE]);
  const plans = rng.shuffle([...PLANS]);
  const people = Array.from({ length: rank.people }, (_, i) => borrower(rank, who[i], plans[i % plans.length], rng));
  const d: Desk = { rankIndex, rank, rng, people, at: 0, phase: 'meet', sheet: fresh(people[0]), asked: [], rulings: [], recession: false, entry: level === 'entry', edges };
  autoRate(d);
  return d;
}
/** Entry: the bank lends at one house rate, so the choice is who to lend to. */
export const HOUSE = 0.1;
function autoRate(d: Desk) {
  if (d.entry) d.sheet.rate = Math.min(HOUSE, now(d).limit);
}
/** The best the player could have done with a borrower: any rate they would accept, or on Entry the house rate. */
function idealOf(d: Desk, b: Borrower): { rate: number | null; worth: number } {
  const s = d.rank.slump * SLUMP;
  if (!d.entry) return best(b, s, fundingOf(d));
  const rate = Math.min(HOUSE, b.limit);
  const worth = expected(b, rate, chance(b, rate, { slump: s }), fundingOf(d));
  return worth > 0 ? { rate, worth } : { rate: null, worth: 0 };
}
export type Light = 'green' | 'yellow' | 'red';
/** The worksheet in one colour: green pays well for its risk, red loses money, yellow could go either way. */
export function light(d: Desk): Light {
  const b = now(d);
  const w = expected(b, d.sheet.rate, estimate(d), fundingOf(d)) / b.amount;
  return w >= SLIM ? 'green' : w >= THIN ? 'yellow' : 'red';
}
const THIN = 0.012; // expected profit, as a share of the loan, below which it is not worth making
const SLIM = 0.03;
/** Copy a figure from the papers onto your worksheet in place of what the form said. */
export function copy(d: Desk, what: 'pay' | 'debts'): boolean {
  if (d.phase !== 'meet') return false;
  const b = now(d);
  const seen = what === 'pay' ? 'paySeen' : 'debtsSeen';
  if (d.sheet[seen]) return false;
  d.sheet[what] = b[what];
  d.sheet[seen] = true;
  return true;
}
export function askThem(d: Desk, q: AskId): boolean {
  if (d.phase !== 'meet' || d.asked.includes(q) || d.asked.length >= questionsOf(d)) return false;
  d.asked.push(q);
  return true;
}
/** The worksheet's estimate, from your figures and the answers you have heard. */
export const estimate = (d: Desk, rate = d.sheet.rate) => chance(now(d), rate, { pay: d.sheet.pay, debts: d.sheet.debts, asked: d.asked, slump: d.rank.slump * SLUMP });
const SLUMP = 0.9;

/** Lend at the worksheet's rate, or turn them down. */
export function rule(d: Desk, lend: boolean): Ruling | null {
  if (d.phase !== 'meet') return null;
  const b = now(d);
  const s = d.rank.slump * SLUMP;
  const ideal = idealOf(d, b);
  const rate = d.sheet.rate;
  const kind: Ruling['kind'] = !lend ? 'declined' : rate > b.limit + 1e-9 ? 'walked' : 'lent';
  const risk = chance(b, rate, { slump: s });
  const worth = kind === 'lent' ? expected(b, rate, risk, fundingOf(d)) : 0;
  const sound = kind === 'lent' ? worth > 0 && worth > ideal.worth * 0.4 : ideal.worth < b.amount * (d.entry ? SLIM : THIN);
  const out: Ruling = { b, kind, rate, risk, worth, ideal, sound, failed: 0, profit: 0 };
  d.rulings.push(out);
  d.phase = 'reply';
  return out;
}
export function nextPerson(d: Desk) {
  if (d.phase !== 'reply') return;
  if (d.at + 1 >= d.people.length) {
    d.phase = 'years';
    playOut(d);
    return;
  }
  d.at++;
  d.sheet = fresh(now(d));
  d.asked = [];
  d.phase = 'meet';
  autoRate(d);
}
function playOut(d: Desk) {
  d.recession = d.rng.chance(d.rank.slump);
  for (const k of d.rulings) {
    if (k.kind !== 'lent') continue;
    const p = chance(k.b, k.rate, { slump: d.recession ? SLUMP : 0 });
    const full = k.b.amount * (k.rate - fundingOf(d)) * YEARS * 0.54;
    if (d.rng.chance(p)) {
      k.failed = d.rng.int(1, 4);
      const paid = (k.failed - 0.5) / YEARS;
      k.profit = full * paid * 1.25 - k.b.amount * (1 - paid) * lossShare(k.b);
    } else k.profit = full;
  }
}

/* ───────── How it went ───────── */

export const lent = (d: Desk) => d.rulings.filter((k) => k.kind === 'lent');
export const soundCalls = (d: Desk) => d.rulings.filter((k) => k.sound).length;
export const profit = (d: Desk) => d.rulings.reduce((a, k) => a + k.profit, 0);
/** Made as much as perfect pricing earns on average. Always worth a star, lucky or not. */
export function greatRun(d: Desk): boolean {
  const top = d.rulings.reduce((a, k) => a + k.ideal.worth, 0);
  return d.rulings.length === d.people.length && top > 0 && profit(d) >= top;
}
/** Marked on judgment, not luck: the profit your loans were worth against the best possible. */
export function deskScore(d: Desk): number {
  if (!d.rulings.length) return 0;
  const top = d.people.reduce((a, b) => a + idealOf(d, b).worth, 0);
  const got = d.rulings.reduce((a, k) => a + k.worth, 0);
  return Math.round(clamp(10 + (top > 0 ? got / top : 0.5) * 60 + (soundCalls(d) / d.people.length) * 35, 0, 100));
}
export function deskTakeaway(d: Desk): string {
  const loans = lent(d);
  if (!loans.length) return 'You lent to nobody, so the bank earned nothing. A bank makes its living from loans whose rate covers the risk, not from avoiding risk.';
  const fooled = loans.find((k) => !k.sound && (k.b.saidPay > k.b.pay || k.b.saidDebts < k.b.debts));
  if (fooled) return `${fooled.b.name}'s form did not match the papers. Pay stubs and credit reports exist because debt-to-income is only as good as the numbers you put in it.`;
  const cheap = loans.find((k) => k.worth < 0);
  if (cheap) return `You charged ${cheap.b.name} ${(cheap.rate * 100).toFixed(1)}% with about a ${Math.round(cheap.risk * 100)}% chance of not being repaid. The rate has to cover the bank's own cost and the loans that go bad.`;
  if (d.rulings.filter((k) => k.kind === 'walked').length > 1) return 'Several good borrowers walked out over the rate. People with strong credit have other offers, so overcharging leaves a bank with only the risky ones.';
  if (soundCalls(d) < d.people.length * 0.6) return 'Look at four things every time: pay against debts, credit history, savings, and whether the story matches the papers. Then let the rate reflect the risk.';
  if (!loans.some((k) => k.failed)) return 'You priced each loan for its risk and every one was repaid. That took some luck too: across many loans a few always go bad, and the rates you charge have to cover them.';
  return 'You priced each loan for its risk. Some still went bad, and that is normal: the good loans paid for them, which is how a bank is meant to work.';
}
