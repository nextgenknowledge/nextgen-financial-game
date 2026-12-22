/**
 * Freelance Puzzles (Coding Café): six weeks as a freelance coder. Each Monday set your hourly rate
 * and how much of each payment goes into a tax pot. During the week, client offers arrive: accept
 * or decline them, then solve each job's quick tile puzzle to deliver it and send the invoice. A
 * high rate brings fewer offers; a low one floods you with work, and booking far past a 40-hour
 * week burns you out (you lose the next week). Invoices are paid the next week, except one client
 * who pays three weeks late. A rush job pays more and wears you out faster. At the end the tax bill
 * for self-employed income arrives. Entry is four weeks with no rush job or slow payer and one tax
 * bill. Advanced adds deposits (paid half up front, but fewer clients agree) and a retainer: steady
 * hours at a lower rate. Pure model (tests/sims/freelance.test.ts); the screen is
 * src/activities/kinds/games/FreelancePuzzles.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const WEEKS = 6;
export const WEEK_SECONDS = 20;
/** A burned-out week passes quickly: there's nothing to do but rest. */
export const OFF_SECONDS = 4;
export const CAPACITY = 40;
export const BURNOUT = 52;
export const LIVING = 400;
export const START_CASH = 500;
export const OVERDRAFT_FEE = 35;
export const TAX_RATE = 0.25;
export const TAX_PENALTY = 0.1;
export const OFFER_LIFE = 4.5;
export const RUSH_WEEK = 3;
/** Estimated tax is due at the end of this week, and again at the end. */
export const TAX_WEEK = 3;
export const LATE_WEEK = 2;
export const LATE_BY = 3;
export const BUST_WEEK = 4;
export const TAX_POTS = [0, 0.15, 0.25, 0.3];
export const BASE_FAIR = 50;
export const EASY_POTS = [0, 0.25];
/** Advanced: asking for a deposit puts off this share of the work. */
export const DEPOSIT_COST = 0.04;
/** Advanced: a big job delivered this week is never paid for. */
export const GHOST_WEEK = 4;
/** Advanced: the retainer's hours a week, its discount, and the Monday it is offered. */
export const RETAINER_HOURS = 15;
export const RETAINER_CUT = 0.15;
export const RETAINER_WEEK = 3;

const CLIENTS = ['Pier Bakery', 'Fog City Florist', 'Muni Mural Club', 'Sunset Surf Shop', 'Bay Robotics Team', 'Castro Comics', 'Dolores Dog Spa', 'Haight Records'];
const TASKS = ['Fix a checkout bug', 'Build a sign-up form', 'Speed up a slow page', 'Add a photo gallery', 'Make the site work on phones', 'Set up an online menu', 'Write a booking calendar', 'Clean up messy code'];

export interface Offer {
  id: number;
  client: string;
  task: string;
  hours: number;
  rush: boolean;
  age: number;
}
export interface Job extends Offer {
  pay: number;
  tiles: number[];
  next: number;
}
export interface Invoice {
  client: string;
  amount: number;
  due: number;
  late: boolean;
  ghost?: boolean;
}

export interface FreelanceState {
  week: number;
  phase: 'monday' | 'week' | 'off';
  t: number;
  rate: number;
  pot: number;
  cash: number;
  taxPot: number;
  booked: number;
  offers: Offer[];
  todo: Job[];
  invoices: Invoice[];
  nextId: number;
  offerIn: number;
  done: number;
  delivered: number;
  earned: number;
  late: number;
  fees: number;
  burnouts: number;
  rushTaken: boolean | null;
  lateClient: string | null;
  taxBill: number;
  taxShort: number;
  penalty: number;
  /** Bad debt (unlocked on Seed Street): the slow client goes bust in BUST_WEEK and never pays. */
  bust: boolean;
  /** What the bust client owed you. */
  badDebt: number;
  log: { week: number; hours: number; earned: number; cash: number; off: boolean }[];
  finished: boolean;
  level: Difficulty | null;
  weeks: number;
  deposit: boolean;
  retainer: { client: string; pay: number } | null;
  retainerAsk: boolean;
  retainerSeen: boolean;
  /** The client who took the work and never paid. */
  ghost: string | null;
}

export function newFreelance(opts: { bust?: boolean; level?: Difficulty } = {}): FreelanceState {
  return { level: opts.level ?? null, weeks: opts.level === 'entry' ? 4 : WEEKS, deposit: false, retainer: null, retainerAsk: false, retainerSeen: false, ghost: null, bust: !!opts.bust, badDebt: 0, week: 1, phase: 'monday', t: 0, rate: 30, pot: 0, cash: START_CASH, taxPot: 0, booked: 0, offers: [], todo: [], invoices: [], nextId: 1, offerIn: 0.6, done: 0, delivered: 0, earned: 0, late: 0, fees: 0, burnouts: 0, rushTaken: null, lateClient: null, taxBill: 0, taxShort: 0, penalty: 0, log: [], finished: false };
}

/** What clients think a fair rate is: it grows as you deliver more work (your portfolio). */
export const fairRate = (s: FreelanceState) => Math.round(BASE_FAIR * Math.min(1.4, 1 + 0.025 * s.delivered));
/** Hours of work clients offer you in a week at a rate. */
export function offeredHours(s: FreelanceState, rate = s.rate) {
  return Math.max(0, 75 * (1.5 - rate / fairRate(s))) * (s.deposit ? 1 - DEPOSIT_COST : 1);
}
export function setRate(s: FreelanceState, rate: number) {
  if (s.phase === 'monday') s.rate = Math.max(15, Math.min(150, Math.round(rate / 5) * 5));
}
export function setPot(s: FreelanceState, pot: number) {
  if (s.phase === 'monday') s.pot = pot;
}

export const potsFor = (s: FreelanceState) => (s.level === 'entry' ? EASY_POTS : TAX_POTS);
export const offerLife = (s: FreelanceState) => (s.level === 'entry' ? 9 : OFFER_LIFE);
export function setDeposit(s: FreelanceState, on: boolean) {
  if (s.phase === 'monday' && s.level === 'advanced') s.deposit = on;
}
/** What the retainer would pay each week. */
export const retainerPay = (s: FreelanceState) => Math.round(s.rate * (1 - RETAINER_CUT) * RETAINER_HOURS);
export function decideRetainer(s: FreelanceState, take: boolean) {
  if (!s.retainerAsk) return;
  s.retainerAsk = false;
  if (take) s.retainer = { client: 'Bay Robotics Team', pay: retainerPay(s) };
}

export function startWeek(s: FreelanceState) {
  if (s.phase !== 'monday' || s.retainerAsk) return;
  s.phase = 'week';
  s.t = 0;
  s.booked = s.retainer ? RETAINER_HOURS : 0;
  s.offerIn = 0.6;
}

function makeOffer(s: FreelanceState, rng: Rng, rush = false): Offer {
  const hours = rush ? 6 : rng.int(2, 8);
  return { id: s.nextId++, client: rng.pick(CLIENTS), task: rng.pick(TASKS), hours, rush, age: 0 };
}
/** Pay for a job: rush jobs pay half as much again. */
export const payFor = (s: FreelanceState, o: Offer) => Math.round(s.rate * o.hours * (o.rush ? 1.5 : 1));
/** Hours a job counts toward wearing you out: a rush job counts double. */
export const strain = (o: Offer) => o.hours * (o.rush ? 2 : 1);

export function accept(s: FreelanceState, id: number, rng: Rng): boolean {
  const o = s.offers.find((x) => x.id === id);
  if (!o || s.phase !== 'week') return false;
  s.offers = s.offers.filter((x) => x !== o);
  s.booked += strain(o);
  if (o.rush) s.rushTaken = true;
  const n = s.level === 'entry' ? 4 : Math.min(6, 3 + Math.ceil(o.hours / 3));
  // Half up front, whatever happens later
  if (s.deposit) s.invoices.push({ client: o.client, amount: Math.round(payFor(s, o) / 2), due: s.week, late: false });
  s.todo.push({ ...o, pay: payFor(s, o) - (s.deposit ? Math.round(payFor(s, o) / 2) : 0), tiles: rng.shuffle(Array.from({ length: n }, (_, i) => i + 1)), next: 1 });
  return true;
}
export function decline(s: FreelanceState, id: number) {
  const o = s.offers.find((x) => x.id === id);
  if (o?.rush) s.rushTaken = false;
  s.offers = s.offers.filter((x) => x.id !== id);
}

/** Tap a tile of the first job's puzzle. Returns 'done' when the job is delivered. */
export function tap(s: FreelanceState, n: number): 'ok' | 'wrong' | 'done' | null {
  const j = s.todo[0];
  if (!j) return null;
  if (n !== j.next) return 'wrong';
  j.next++;
  if (j.next <= j.tiles.length) return 'ok';
  s.todo.shift();
  s.delivered++;
  const late = s.week === LATE_WEEK && !s.lateClient && (s.level !== 'entry' || s.bust);
  if (late) s.lateClient = j.client;
  const ghost = s.level === 'advanced' && s.week >= GHOST_WEEK && !s.ghost && j.hours >= 5;
  if (ghost) s.ghost = j.client;
  s.invoices.push({ client: j.client, amount: j.pay, due: s.week + 1 + (late ? LATE_BY : 0), late, ghost });
  return 'done';
}

export type FlEvent = { kind: 'rush'; offer: Offer } | { kind: 'paid'; amount: number; late: boolean } | { kind: 'bust'; client: string; amount: number; ghost?: boolean } | { kind: 'week'; burnout: boolean; fee: boolean } | { kind: 'tax'; bill: number; short: number } | { kind: 'off' };

export function tick(s: FreelanceState, dt: number, rng: Rng): FlEvent[] {
  const ev: FlEvent[] = [];
  if (s.finished || s.phase === 'monday') return ev;
  s.t += dt;
  if (s.phase === 'week') {
    for (const o of s.offers) o.age += dt;
    s.offers = s.offers.filter((o) => o.age < offerLife(s) || o.rush);
    s.offerIn -= dt;
    const perWeek = offeredHours(s) / 5;
    if (s.offerIn <= 0 && s.t < WEEK_SECONDS - 2 && s.offers.length < 3) {
      if (s.level !== 'entry' && s.week === RUSH_WEEK && s.rushTaken === null && s.t > 6) {
        const r = makeOffer(s, rng, true);
        s.offers.push(r);
        s.rushTaken = false;
        ev.push({ kind: 'rush', offer: r });
      } else if (perWeek > 0 && rng.chance(Math.min(1, perWeek / 9))) s.offers.push(makeOffer(s, rng));
      s.offerIn = (WEEK_SECONDS - 2) / 9;
    }
  }
  if (s.t >= (s.phase === 'off' ? OFF_SECONDS : WEEK_SECONDS)) endWeek(s, ev);
  return ev;
}

/** Estimated tax: what's due so far comes out of the tax pot; any shortfall comes from cash, with a penalty. */
function payTax(s: FreelanceState, ev: FlEvent[]) {
  const due = Math.round(s.earned * TAX_RATE) - s.taxBill;
  if (due <= 0) return;
  const fromPot = Math.min(s.taxPot, due);
  const short = due - fromPot;
  s.taxPot -= fromPot;
  const pen = s.level === 'entry' ? 0 : Math.round(short * TAX_PENALTY);
  s.cash -= short + pen;
  s.taxBill += due;
  s.taxShort += short;
  s.penalty += pen;
  ev.push({ kind: 'tax', bill: due, short });
}

function endWeek(s: FreelanceState, ev: FlEvent[]) {
  const off = s.phase === 'off';
  // The slow client goes out of business, and their invoice with them
  if (s.bust && s.week === BUST_WEEK) {
    const gone = s.invoices.find((i) => i.late);
    if (gone) {
      s.badDebt += gone.amount;
      s.invoices = s.invoices.filter((i) => i !== gone);
      ev.push({ kind: 'bust', client: gone.client, amount: gone.amount });
    }
  }
  const silent = s.invoices.find((i) => i.ghost && i.due <= s.week);
  if (silent) {
    s.badDebt += silent.amount;
    s.invoices = s.invoices.filter((i) => i !== silent);
    ev.push({ kind: 'bust', client: silent.client, amount: silent.amount, ghost: true });
  }
  if (s.retainer && !off) s.invoices.push({ client: s.retainer.client, amount: s.retainer.pay, due: s.week, late: false });
  // Get paid for invoices that are due
  for (const inv of s.invoices.filter((i) => i.due <= s.week)) {
    const toPot = Math.round(inv.amount * s.pot);
    s.cash += inv.amount - toPot;
    s.taxPot += toPot;
    s.earned += inv.amount;
    ev.push({ kind: 'paid', amount: inv.amount, late: inv.late });
  }
  s.invoices = s.invoices.filter((i) => i.due > s.week);
  s.cash -= LIVING;
  let fee = false;
  if (s.cash < 0) {
    s.cash -= OVERDRAFT_FEE;
    s.fees += OVERDRAFT_FEE;
    fee = true;
  }
  // Unfinished jobs carry over; booking far past a full week burns you out
  const burnout = !off && s.booked > BURNOUT;
  if (burnout) s.burnouts++;
  s.log.push({ week: s.week, hours: off ? 0 : s.booked, earned: s.earned, cash: s.cash, off });
  s.offers = [];
  s.week++;
  s.t = 0;
  if ((s.week - 1 === TAX_WEEK && s.level !== 'entry') || s.week > s.weeks) {
    if (s.week > s.weeks) {
      // Collect what's still owed before the final bill
      for (const inv of s.invoices) {
        if (inv.ghost) {
          s.badDebt += inv.amount;
          continue;
        }
        const toPot = Math.round(inv.amount * s.pot);
        s.cash += inv.amount - toPot;
        s.taxPot += toPot;
        s.earned += inv.amount;
      }
      s.invoices = [];
    }
    payTax(s, ev);
  }
  if (s.week > s.weeks) {
    s.cash += s.taxPot;
    s.taxPot = 0;
    s.finished = true;
    return;
  }
  if (burnout) {
    s.phase = 'off';
    s.booked = 0;
    ev.push({ kind: 'off' });
  } else {
    s.phase = 'monday';
    if (s.level === 'advanced' && s.week >= RETAINER_WEEK && s.week < s.weeks && !s.retainerSeen) s.retainerAsk = s.retainerSeen = true;
    ev.push({ kind: 'week', burnout, fee });
  }
}

export const finished = (s: FreelanceState) => s.finished;
export const net = (s: FreelanceState) => Math.round(s.cash - START_CASH);
export const TARGET = 8500;
export const TARGETS = { entry: 4300, advanced: 9000 };

export function freelanceScore(s: FreelanceState): number {
  return Math.round(Math.max(0, Math.min(100, (net(s) / (s.level ? TARGETS[s.level] : TARGET)) * 100)));
}

const usd = (v: number) => `$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

export function lossCause(s: FreelanceState): string | undefined {
  if (freelanceScore(s) >= 45) return undefined;
  if (s.burnouts) return `You booked more than ${BURNOUT} hours in a week and burned out, losing ${s.burnouts} week${s.burnouts > 1 ? 's' : ''} of work. A low rate means taking on too much to earn enough.`;
  if (s.penalty || s.taxShort > 500) return `The tax bill of ${usd(s.taxBill)} arrived and your tax pot was ${usd(s.taxShort)} short${s.penalty ? `, plus a ${usd(s.penalty)} penalty` : ''}. Freelancers have no tax taken out, so set some aside from every payment.`;
  if (s.delivered < (s.level === 'entry' ? 6 : 10)) return `Only ${s.delivered} jobs delivered. ${s.rate > fairRate(s) * 1.2 ? `At ${usd(s.rate)} an hour, clients went elsewhere: the going rate was about ${usd(fairRate(s))}.` : 'Accept more of the offers that come in.'}`;
  if (s.rate < fairRate(s) * 0.7) return `At ${usd(s.rate)} an hour you worked hard for little: clients would have paid about ${usd(fairRate(s))}.`;
  return `After living costs and tax you kept ${usd(net(s))}. Price near the going rate, fill about ${CAPACITY} hours a week, and set aside tax.`;
}

export function takeaway(s: FreelanceState): string {
  if (s.ghost && s.badDebt) return `You did ${usd(s.badDebt)} of work that was never paid for. ${s.deposit ? 'Your deposits kept that from being twice as much.' : 'Asking for half up front would have halved that loss.'} Freelancers lend their clients money every time they send an invoice, so it pays to limit how much one client can owe.`;
  if (s.badDebt) return `${s.lateClient} went bust owing you ${usd(s.badDebt)}, and that money is gone: a freelancer is just one more unpaid supplier in a bankruptcy. Asking for part of the fee up front, and not letting one client owe you much, is how freelancers limit bad debt.`;
  if (s.taxShort > 0) return `Your ${usd(s.earned)} of freelance income came with ${usd(s.taxBill)} of tax (about ${Math.round(TAX_RATE * 100)}%), ${s.level === 'entry' ? 'and none of it comes out for you' : 'due as you go'}. Your tax pot was ${usd(s.taxShort)} short${s.penalty ? `, which cost a ${usd(s.penalty)} penalty` : ', so it came out of your cash'}. No employer takes tax out for a freelancer, so set aside ${Math.round(TAX_RATE * 100)}% of every payment.`;
  return `You earned ${usd(s.earned)} at up to ${usd(s.rate)} an hour, and your tax pot covered the ${usd(s.taxBill)} bill. Freelancers set their own rate: too low and you burn out, too high and the work goes elsewhere.`;
}
