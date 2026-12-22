/**
 * Tax Day Rush (Tax Office): you volunteer at a free tax help desk on the last day of tax season.
 * Customers bring shoeboxes of papers; drop each paper in the right box on their return (wages,
 * side-hustle income, interest, side-hustle expense) or the shredder, before closing time. The
 * return works out their real refund with simplified US federal rules (standard deduction, 10%
 * and 12% brackets, self-employment tax). A customer is missing a form, and a refund-loan seller
 * turns up at the door. Entry has four customers, four boxes and no side-hustle costs. Advanced adds
 * student loan interest, mileage logs, and papers that look taxable but are not. Pure model (tests/sims/taxDayRush.test.ts); the screen is
 * src/activities/kinds/games/TaxDayRush.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DAY_SECONDS = 135;
export const CUSTOMERS = 8;
export const WALK_UP = 1.2;
export const STD_DEDUCTION = 14_600;
export const BRACKET_10 = 11_600;
export const SE_RATE = 0.153;
export const PENALTY_RATE = 0.2;
export const LOAN_FEE = 89;
export const MISSING_DAY = 3;
export const LOAN_DAY = 6;

export type Box = 'wages' | 'side' | 'interest' | 'expense' | 'student' | 'shred';
export const BOXES: { id: Box; name: string; icon: string }[] = [
  { id: 'wages', name: 'Wages (W-2)', icon: '💼' },
  { id: 'side', name: 'Side-hustle income', icon: '💻' },
  { id: 'interest', name: 'Bank interest', icon: '🏦' },
  { id: 'expense', name: 'Side-hustle expense', icon: '🧾' },
  { id: 'shred', name: 'Not needed', icon: '🗑' },
];

/** Entry: plain names, and no side-hustle costs to subtract. */
export const EASY_BOXES: typeof BOXES = [
  { id: 'wages', name: 'Pay from a job', icon: '💼' },
  { id: 'side', name: 'Side-job money', icon: '💻' },
  { id: 'interest', name: 'Bank interest', icon: '🏦' },
  { id: 'shred', name: 'Not needed', icon: '🗑' },
];
export const HARD_BOXES: typeof BOXES = [...BOXES.slice(0, 4), { id: 'student', name: 'Student loan interest', icon: '🎓' }, BOXES[4]];
export const boxesFor = (level: Difficulty | null) => (level === 'entry' ? EASY_BOXES : level ? HARD_BOXES : BOXES);
/** The most student loan interest that can come off your income in a year. */
export const STUDENT_CAP = 2500;
/** What each business mile takes off side-hustle income. */
export const MILE = 0.67;

export interface Paper {
  title: string;
  detail: string;
  amount: number;
  withheld: number;
  box: Box;
  why: string;
}
export interface Customer {
  name: string;
  papers: Paper[];
  event: 'missing' | 'loan' | null;
}
export interface Filed {
  name: string;
  right: number;
  wrong: number;
  trueRefund: number;
  filedRefund: number;
  bill: number;
  missed: string[];
}

const NAMES = ['Ava', 'Leo', 'Maya', 'Sam', 'Priya', 'Jonah', 'Rosa', 'Kai', 'Nina', 'Theo', 'Zara', 'Eli'];
const JOBS = ['Bay Burgers', 'Golden Gate Cinemas', 'Mission Smoothies', 'Fog City Grocers', 'Pier 39 Arcade', 'Sunset Swim School'];
const HUSTLES: [string, string, string][] = [
  ['TaskDash app', 'dog walking', 'Leashes and treats for dog walking'],
  ['TutorHub', 'online tutoring', 'Headset and webcam for tutoring'],
  ['MowPro', 'mowing lawns', 'Fuel and blades for the mower'],
  ['CraftCart', 'selling handmade earrings', 'Beads and wire for earrings'],
  ['RideSnap', 'bike deliveries', 'Bike tyres and a phone mount'],
];
const PERSONAL: [string, string][] = [
  ['Receipt', 'Concert tickets'],
  ['Receipt', 'New sneakers'],
  ['Receipt', 'Pizza night with friends'],
  ['Flyer', 'Coupon book from the mall'],
  ['Receipt', 'Phone case and earbuds'],
  ['Letter', 'Credit card offer: 0% for 3 months!'],
  ['Receipt', 'Donation to the animal shelter'],
];

/** Advanced: these look like income or costs, and are neither. */
const TRICKY: [string, string, string][] = [
  ['Letter', 'Birthday money from Grandma: $500', 'A gift is not income, so the person who gets it owes no tax on it.'],
  ['Letter', 'Scholarship that paid for tuition: $3,000', 'A scholarship spent on tuition is not taxed.'],
  ['Mileage log', '240 miles driving to and from the office', 'Travel between home and a regular job is commuting, and commuting never counts as a cost.'],
  ['Bank letter', 'Student loan payment: $1,800 off the balance', 'Only the interest on a student loan counts. Paying back what you borrowed does not.'],
];

export function makeCustomers(rng: Rng, level: Difficulty | null = null): Customer[] {
  const easy = level === 'entry';
  const count = easy ? 4 : level ? 7 : CUSTOMERS;
  const names = rng.shuffle([...NAMES]);
  const out: Customer[] = [];
  for (let k = 0; k < count; k++) {
    const papers: Paper[] = [];
    const jobs = k % 4 === 3 && !easy ? 2 : 1;
    for (let j = 0; j < jobs; j++) {
      const wages = Math.round(rng.range(2500, 16000) / 10) * 10;
      const withheld = Math.round(wages * rng.range(0.05, 0.11));
      papers.push({ title: 'W-2', detail: `${rng.pick(JOBS)}: wages $${wages.toLocaleString('en-US')}, federal tax withheld $${withheld.toLocaleString('en-US')}`, amount: wages, withheld, box: 'wages', why: 'A W-2 reports wages from a job, and the tax already taken out.' });
    }
    if (k >= 1 && rng.chance(0.65)) {
      const [app, what, exp] = rng.pick(HUSTLES);
      const side = Math.round(rng.range(700, 5200) / 10) * 10;
      papers.push({ title: '1099-NEC', detail: `${app}: $${side.toLocaleString('en-US')} for ${what}. No tax withheld.`, amount: side, withheld: 0, box: 'side', why: 'A 1099-NEC reports money from a side hustle. No tax comes out, so it all goes on the return.' });
      const cost = Math.round(side * rng.range(0.08, 0.2));
      const miles = rng.int(8, 40) * 10;
      if (level === 'advanced' && what === 'mowing lawns') papers.push({ title: 'Mileage log', detail: `${miles} miles driven between lawns, at ${Math.round(MILE * 100)} cents a mile: $${Math.round(miles * MILE)}`, amount: Math.round(miles * MILE), withheld: 0, box: 'expense', why: 'Miles you drive a car for a side hustle are a business cost. The IRS sets an amount per mile.' });
      else if (!easy) papers.push({ title: 'Receipt', detail: `${exp}: $${cost}`, amount: cost, withheld: 0, box: 'expense', why: 'Costs you need to run a side hustle are subtracted from what it earned.' });
    }
    if (rng.chance(0.5)) {
      const int = rng.int(8, 160);
      papers.push({ title: '1099-INT', detail: `Fin Bank savings: interest paid $${int}`, amount: int, withheld: 0, box: 'interest', why: 'Interest from a bank is income too, reported on a 1099-INT.' });
    }
    if (level === 'advanced' && rng.chance(0.45)) {
      const int = rng.int(12, 90) * 10;
      papers.push({ title: '1098-E', detail: `Student loan interest paid this year: $${int}`, amount: int, withheld: 0, box: 'student', why: `Student loan interest comes off your income, up to $${STUDENT_CAP.toLocaleString('en-US')} a year.` });
    }
    if (level === 'advanced' && k >= 1 && rng.chance(0.55)) {
      const [title, detail, why] = rng.pick(TRICKY);
      papers.push({ title, detail, amount: 0, withheld: 0, box: 'shred', why });
    }
    const junk = level ? 1 : rng.int(1, 2);
    for (const [title, what] of rng.shuffle([...PERSONAL]).slice(0, junk)) {
      const amt = title === 'Flyer' || title === 'Letter' ? 0 : rng.int(25, 180);
      papers.push({ title, detail: amt ? `${what}: $${amt}` : what, amount: amt, withheld: 0, box: 'shred', why: what.startsWith('Donation') ? 'Donations only lower your tax if you itemize, and most people take the standard deduction instead.' : "Personal spending isn't on a tax return." });
    }
    out.push({ name: names[k], papers: rng.shuffle(papers), event: k === (easy ? 1 : MISSING_DAY) ? 'missing' : k === (easy ? 2 : level ? 5 : LOAN_DAY) ? 'loan' : null });
  }
  return out;
}

export interface Totals {
  wages: number;
  withheld: number;
  side: number;
  interest: number;
  expense: number;
  student?: number;
}
export function totals(papers: Paper[], boxes: Box[]): Totals {
  const t: Totals = { wages: 0, withheld: 0, side: 0, interest: 0, expense: 0 };
  papers.forEach((p, i) => {
    const b = boxes[i];
    if (b === 'wages') {
      t.wages += p.amount;
      t.withheld += p.withheld;
    } else if (b === 'side') t.side += p.amount;
    else if (b === 'interest') t.interest += p.amount;
    else if (b === 'expense') t.expense += p.amount;
    else if (b === 'student') t.student = (t.student ?? 0) + p.amount;
  });
  return t;
}
/** Simplified 2024 federal rules for a single filer. Positive = refund, negative = owed. */
export function refund(t: Totals): number {
  const net = Math.max(0, t.side - t.expense);
  const se = net >= 400 ? Math.round(net * 0.9235 * SE_RATE) : 0;
  const taxable = Math.max(0, t.wages + t.interest + net - se / 2 - Math.min(STUDENT_CAP, t.student ?? 0) - STD_DEDUCTION);
  const income = Math.round(Math.min(taxable, BRACKET_10) * 0.1 + Math.max(0, taxable - BRACKET_10) * 0.12);
  return t.withheld - income - se;
}

export interface TaxState {
  level: Difficulty | null;
  daySeconds: number;
  t: number;
  customers: Customer[];
  k: number;
  i: number;
  boxes: Box[];
  walk: number;
  pending: 'missing' | 'loan' | null;
  filed: Filed[];
  last: { paper: Paper; box: Box } | null;
  missingWaited: boolean | null;
  /** A form left off a return by filing without it. */
  leftOut: Paper | null;
  loanTaken: boolean | null;
  done: boolean;
}

export function newTax(rng: Rng, level: Difficulty | null = null): TaxState {
  return { level, daySeconds: level === 'entry' ? 120 : level ? 115 : DAY_SECONDS, t: 0, customers: makeCustomers(rng, level), k: 0, i: 0, boxes: [], walk: WALK_UP, pending: null, filed: [], last: null, missingWaited: null, leftOut: null, loanTaken: null, done: false };
}
export const customer = (s: TaxState): Customer | null => s.customers[s.k] ?? null;
export const paper = (s: TaxState): Paper | null => (s.walk > 0 || s.pending ? null : customer(s)?.papers[s.i] ?? null);

function arrive(s: TaxState) {
  const c = customer(s);
  if (!c) {
    s.done = true;
    return;
  }
  s.i = 0;
  s.boxes = [];
  s.walk = WALK_UP;
  if (c.event === 'missing') s.pending = 'missing';
}

/** Put the current paper in a box. Returns whether it was right. */
export function drop(s: TaxState, box: Box): boolean | null {
  const p = paper(s);
  const c = customer(s);
  if (!p || !c) return null;
  s.boxes.push(box);
  s.last = { paper: p, box };
  s.i++;
  if (s.i >= c.papers.length) fileReturn(s);
  return box === p.box;
}

function fileReturn(s: TaxState) {
  const c = customer(s)!;
  const right = c.papers.filter((p, i) => s.boxes[i] === p.box).length;
  const trueRefund = refund(totals(c.papers, c.papers.map((p) => p.box)));
  const filedRefund = refund(totals(c.papers, s.boxes));
  // Underpaying gets a bill later: the missing tax plus a penalty. Overpaying just loses money.
  const under = Math.max(0, filedRefund - trueRefund);
  const bill = Math.round(under * (1 + PENALTY_RATE));
  const missed = c.papers.filter((p, i) => s.boxes[i] !== p.box).map((p) => p.why);
  s.filed.push({ name: c.name, right, wrong: c.papers.length - right, trueRefund, filedRefund, bill, missed });
  if (c.event === 'loan') s.pending = 'loan';
  else {
    s.k++;
    arrive(s);
  }
}

/** The missing-form event: wait (she brings it back before closing) or file without it. */
export function decideMissing(s: TaxState, wait: boolean) {
  if (s.pending !== 'missing') return;
  s.pending = null;
  s.missingWaited = wait;
  const c = customer(s)!;
  const amount = 1200;
  const p: Paper = { title: '1099-NEC', detail: `SnapShoot app: $${amount.toLocaleString('en-US')} for event photography. No tax withheld.`, amount, withheld: 0, box: 'side', why: 'The IRS gets a copy of every 1099, so leaving one off means a bill later.' };
  if (wait) {
    c.papers.push(p);
    s.walk = s.level === 'entry' ? 3 : 6;
  } else s.leftOut = p;
}

/** The refund-loan event: tell the customer to wait for the free refund, or take the loan. */
export function decideLoan(s: TaxState, take: boolean) {
  if (s.pending !== 'loan') return;
  s.pending = null;
  s.loanTaken = take;
  s.k++;
  arrive(s);
}

export function tick(s: TaxState, dt: number) {
  if (s.done) return;
  s.t += dt;
  if (s.walk > 0 && !s.pending) s.walk = Math.max(0, s.walk - dt);
  if (s.t >= s.daySeconds) s.done = true;
}
export const finished = (s: TaxState) => s.done;

export function leftOutBill(s: TaxState): number {
  const p = s.leftOut;
  if (!p) return 0;
  const net = p.amount;
  return Math.round((net * 0.9235 * SE_RATE + net * 0.12) * (1 + PENALTY_RATE));
}

export function taxScore(s: TaxState): number {
  const right = s.filed.reduce((a, f) => a + f.right, 0);
  // Every paper of every customer counts: anyone still waiting at closing time is a return not done
  const total = s.customers.reduce((a, c) => a + c.papers.length, 0);
  let score = (100 * right) / Math.max(1, total);
  if (s.missingWaited === false) score -= 8;
  if (s.loanTaken) score -= 8;
  return Math.round(Math.max(0, Math.min(100, score)));
}

const usd = (v: number) => `$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

export function lossCause(s: TaxState): string | undefined {
  if (taxScore(s) >= 45) return undefined;
  const wrong = s.filed.reduce((a, f) => a + f.wrong, 0);
  const bills = s.filed.reduce((a, f) => a + f.bill, 0) + leftOutBill(s);
  if (s.filed.length < s.customers.length / 2) return `Closing time came with ${s.customers.length - s.filed.length} customers still waiting. Sort each paper as soon as you know where it goes.`;
  if (bills > 0) return `Papers in the wrong box left income off returns: your customers will get IRS bills of ${usd(bills)}, penalties included.`;
  if (wrong) return `${wrong} papers went in the wrong box. W-2 is wages, 1099-NEC is side-hustle income, 1099-INT is interest, and personal spending goes in Not needed.`;
  return `The returns had mistakes. Check each paper's form name before you sort it.`;
}

export function takeaway(s: TaxState): string {
  // Find a customer whose whole refund came from withholding: earned under the standard deduction
  const f = s.filed.find((x) => x.trueRefund > 0 && s.customers.find((c) => c.name === x.name)?.papers.every((p) => p.box !== 'side'));
  if (f) {
    const c = s.customers.find((x) => x.name === f.name)!;
    const w = c.papers.filter((p) => p.box === 'wages');
    const wages = w.reduce((a, p) => a + p.amount, 0);
    if (wages < STD_DEDUCTION) return `${f.name} earned ${usd(wages)}, under the ${usd(STD_DEDUCTION)} standard deduction, so all ${usd(f.trueRefund)} of tax withheld came back as a refund. It only comes back if you file.`;
    return `${f.name}'s return got back a ${usd(f.trueRefund)} refund: tax withheld from paychecks minus the tax actually owed.`;
  }
  return `Side-hustle income has no tax taken out, and adds about 15% self-employment tax: every ${usd(1000)} of it can cost around ${usd(1000 * 0.9235 * SE_RATE)} plus income tax.`;
}
