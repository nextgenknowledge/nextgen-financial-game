/**
 * The Auction Room (London): you run a buyout fund, and companies are sold live under the hammer.
 * The catalogue shows reported numbers and what similar companies sold for. You can pay advisers to
 * check for problems, then set the profit you believe, the multiple you would pay and how much to
 * borrow, which gives a walk-away price. Then the room opens and rivals bid from their own, imperfect
 * estimates. The trap is the winner's curse: whoever guessed highest usually wins, and overpays.
 * Each deal then plays forward five years and shows where the return came from.
 *
 * Money is in millions of pounds. Pure model (tests/sims/auctionRoom.test.ts); the scene is
 * src/activities/world/AuctionScene.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const FUND = 100;
export const YEARS = 5;
export const HURDLE = 0.1;
export const LOAN_RATE = 0.09;
export const FEE = 0.02;
export const CHECK_COST = 0.2;
export const BEAT = 1.05; // seconds between calls
export const CALLS = 3; // quiet beats before the hammer falls

export interface AuctionRank {
  name: string;
  news: string;
  /** Good calls, over every run, to reach it. */
  at: number;
  lots: number;
  rivals: number;
  /** Chance that each check would turn up a problem. */
  trouble: number;
  debt: boolean;
  trade: boolean;
  target: number;
}
export const AUCTION_RANKS: AuctionRank[] = [
  { name: 'Associate', news: 'Value three companies and know when to stop bidding.', at: 0, lots: 3, rivals: 3, trouble: 0.35, debt: false, trade: false, target: 9 },
  { name: 'Vice President', news: 'Borrow part of the price. It lifts good deals and sinks bad ones.', at: 3, lots: 3, rivals: 3, trouble: 0.42, debt: true, trade: false, target: 11 },
  { name: 'Director', news: 'Trade buyers join in. They can pay more because they will cut costs.', at: 8, lots: 4, rivals: 4, trouble: 0.48, debt: true, trade: true, target: 10 },
  { name: 'Partner', news: 'Five lots, a crowded room and messier accounts.', at: 16, lots: 5, rivals: 5, trouble: 0.55, debt: true, trade: true, target: 10 },
];

/** A rank as it plays at each difficulty: Entry has no loans, fewer rivals and a slower auctioneer; Advanced hides more problems. */
export function auctionLevel(rank: AuctionRank, level?: Difficulty): AuctionRank {
  if (level === 'entry') return { ...rank, lots: 3, rivals: 3, trouble: 0.38, debt: false, trade: false, target: 7 };
  if (level === 'advanced') return { ...rank, trouble: Math.min(0.6, rank.trouble + 0.08) };
  return rank;
}

export type CheckId = 'earnings' | 'customers' | 'liabilities';
export const CHECKS: Record<CheckId, { name: string; asks: string }> = {
  earnings: { name: 'Quality of earnings', asks: 'Is the profit real and repeatable?' },
  customers: { name: 'Customer calls', asks: 'Will the buyers of its products stay?' },
  liabilities: { name: 'Legal and pensions', asks: 'What else does it owe?' },
};
export const CHECK_IDS: CheckId[] = ['earnings', 'customers', 'liabilities'];

interface Trade {
  name: string;
  line: string;
  multiple: number;
  growth: number;
  comps: [string, string, string];
}
export const TRADES: Trade[] = [
  { name: 'Harcastle Biscuits', line: 'Biscuits and cakes, sold in every supermarket', multiple: 8.5, growth: 0.035, comps: ['Pemberton Foods', 'Marlow Bakeries', 'Dunmore Snacks'] },
  { name: 'Orrell Signals', line: 'Signalling equipment for railways', multiple: 9.5, growth: 0.05, comps: ['Castle Rail Systems', 'Tyne Controls', 'Brackley Electric'] },
  { name: 'Wren & Fallow', line: 'Veterinary clinics, 64 branches', multiple: 11, growth: 0.07, comps: ['Oakfield Vets', 'Pawley Group', 'Harbour Animal Care'] },
  { name: 'Kestrel Couriers', line: 'Next-day parcels across the north', multiple: 6.5, growth: 0.03, comps: ['Redline Parcels', 'Moorgate Freight', 'Swift & Sons'] },
  { name: 'Tarn Outdoor', line: 'Tents and rucksacks, shops and online', multiple: 7, growth: 0.04, comps: ['Crag Equipment', 'Fellside Stores', 'Beacon Leisure'] },
  { name: 'Ashdown Software', line: 'Booking software for dentists', multiple: 13, growth: 0.1, comps: ['Clerkwell Systems', 'Lumley Data', 'Denholm Cloud'] },
  { name: 'Brightwater Pools', line: 'Builds and services swimming pools', multiple: 6, growth: 0.02, comps: ['Aqualine', 'Seaford Leisure', 'Coral & Reid'] },
  { name: 'Finch Laboratories', line: 'Tests food and water for safety', multiple: 12, growth: 0.08, comps: ['Alder Testing', 'Rowan Analytics', 'Meridian Labs'] },
];

export interface Finding {
  id: CheckId;
  bad: boolean;
  text: string;
}
export interface Lot {
  trade: Trade;
  /** Yearly profit before interest, tax and depreciation: as reported, and as it really is. */
  reported: number;
  real: number;
  netDebt: number;
  hidden: number;
  growth: number;
  /** What three similar companies sold for, as multiples of EBITDA. */
  comps: number[];
  findings: Finding[];
  /** What the shares are really worth today. */
  worth: number;
  /** Five years on: set when the lot is made so a replay of the maths is fair. */
  shock: number;
  exitMultiple: number;
  rivals: Rival[];
}
export interface Rival {
  name: string;
  trade: boolean;
  limit: number;
  /** 0 to 1: how quick they are to jump in. */
  pace: number;
}
const FUNDS = ['Calder Partners', 'Northgate Capital', 'Ivory Lane', 'Bellweather', 'St. Crispin Fund'];
const TRADES_IN = ['a rival in the trade', 'an overseas competitor'];

const g = (r: Rng) => Math.max(-1.8, Math.min(1.8, r.normal()));
const r1 = (v: number) => Math.round(v * 10) / 10;

export function makeLot(t: Trade, rank: AuctionRank, r: Rng): Lot {
  const reported = r1(r.range(3.2, 7.2));
  const multiple = t.multiple + g(r) * 0.35;
  const bad = { earnings: r.chance(rank.trouble), customers: r.chance(rank.trouble), liabilities: r.chance(rank.trouble) };
  const oneOff = bad.earnings ? r1(reported * r.range(0.13, 0.26)) : 0;
  const real = r1(reported - oneOff);
  const lost = bad.customers ? r.range(0.05, 0.08) : 0;
  const growth = t.growth - lost;
  const hidden = bad.liabilities ? r1(reported * r.range(0.7, 1.5)) : 0;
  const netDebt = r1(reported * r.range(0.3, 1.8));
  // Slower growth is worth a lower multiple: about a third of a turn for each point
  const worth = Math.max(4, real * (multiple - lost * 34) - netDebt - hidden);
  const share = Math.round(r.range(24, 41));
  const findings: Finding[] = [
    { id: 'earnings', bad: bad.earnings, text: bad.earnings ? `£${oneOff.toFixed(1)}M of last year's profit was a one-time insurance payout. It will not come back.` : 'Profits are clean. Last year looks like a normal year.' },
    { id: 'customers', bad: bad.customers, text: bad.customers ? `One customer is ${share}% of sales and is looking for another supplier. Expect profit to ${growth < 0 ? 'shrink' : 'barely grow'}.` : 'The ten biggest customers all plan to stay.' },
    { id: 'liabilities', bad: bad.liabilities, text: bad.liabilities ? `The pension fund is £${hidden.toFixed(1)}M short, and the buyer has to fill it. Treat it like debt.` : 'No lawsuits, and the pension fund is fully paid up.' },
  ];
  const names = r.shuffle([...FUNDS]);
  const rivals: Rival[] = Array.from({ length: rank.rivals }, (_, i) => {
    const trade = rank.trade && i === 0 && r.chance(0.6);
    // Everyone guesses the same value with error; a trade buyer adds the savings only it can make
    // Some never checked the accounts and go by the catalogue
    const seen = r.chance(0.68) ? worth : Math.max(worth, reported * multiple - netDebt);
    const guess = seen * (1 + g(r) * 0.12) * (trade ? r.range(1.08, 1.2) : 1);
    return { name: trade ? r.pick(TRADES_IN) : names[i], trade, limit: guess * r.range(0.66, 0.88), pace: r.range(0.35, 0.8) };
  });
  return {
    trade: t, reported, real, netDebt, hidden, growth, comps: [0, 1, 2].map(() => r1(multiple + g(r) * 0.55)), findings, worth, shock: Math.exp(g(r) * 0.11), exitMultiple: Math.max(4, multiple - lost * 20 + g(r) * 0.5), rivals,
  };
}

/* ───────── The fund ───────── */

export interface View {
  /** The EBITDA and multiple you believe, other debts you will take on, yearly growth, and loan size in turns of EBITDA. */
  ebitda: number;
  multiple: number;
  extra: number;
  turns: number;
}
export interface Deal {
  lot: Lot;
  won: boolean;
  price: number;
  /** Your own money in it, and what came back. */
  equity: number;
  loan: number;
  proceeds: number;
  /** Lenders took the company. */
  failed: boolean;
  irr: number;
  bridge: { growth: number; multiple: number; cash: number };
  /** Beat the hurdle, or sat out a price that would not have. */
  good: boolean;
  rival: string;
}
export interface Room {
  rankIndex: number;
  rank: AuctionRank;
  rng: Rng;
  lots: Lot[];
  at: number;
  phase: 'book' | 'auction' | 'result' | 'over';
  cash: number;
  checked: CheckId[];
  view: View;
  /** The auction: last bid, who holds it (-1 you, null nobody), what is asked next. */
  bid: number;
  holder: number | null;
  out: boolean[];
  passed: boolean;
  quiet: number;
  t: number;
  deals: Deal[];
  spent: number;
  /** Adviser checks asked for, free ones included. */
  looked: number;
  /** Entry: the valuation fills itself in from what the checks find. */
  entry: boolean;
  /** Edges from London's building games (src/game/careers.ts). */
  edges: string[];
}

/** FX desk (Exchange Booth Rush): the deal's loan comes a point cheaper. */
export const loanRateOf = (s: { edges: string[] }) => LOAN_RATE - (s.edges.includes('fx-desk') ? 0.01 : 0) - (s.edges.includes('bond-friends') ? 0.005 : 0);
/** Shop floor (Shopkeeper): the first check on each company is free, because you know what to ask. */
export const checkCost = (s: Room) => (s.edges.includes('shop-floor') && !s.checked.length ? 0 : CHECK_COST);

export const lotNow = (s: Room) => s.lots[s.at];
export const avgComp = (l: Lot) => l.comps.reduce((a, b) => a + b, 0) / l.comps.length;
const firstView = (l: Lot): View => ({ ebitda: l.reported, multiple: r1(avgComp(l)), extra: 0, turns: 0 });

export function startRoom(rankIndex: number, rng: Rng, edges: string[] = [], level?: Difficulty): Room {
  const rank = auctionLevel(AUCTION_RANKS[rankIndex], level);
  const lots = rng.shuffle([...TRADES]).slice(0, rank.lots).map((t) => makeLot(t, rank, rng));
  return { rankIndex, rank, rng, lots, at: 0, phase: 'book', cash: FUND, checked: [], view: firstView(lots[0]), bid: 0, holder: null, out: [], passed: false, quiet: 0, t: 0, deals: [], spent: 0, looked: 0, entry: level === 'entry', edges };
}

export function check(s: Room, id: CheckId): Finding | null {
  const cost = checkCost(s);
  if (s.phase !== 'book' || s.checked.includes(id) || s.cash < cost) return null;
  s.cash -= cost;
  s.spent += cost;
  s.looked++;
  s.checked.push(id);
  const f = lotNow(s).findings.find((k) => k.id === id)!;
  if (s.entry && f.bad) {
    // The valuation takes each problem into account by itself
    if (id === 'earnings') s.view.ebitda = lotNow(s).real;
    if (id === 'liabilities') s.view.extra = lotNow(s).hidden;
    if (id === 'customers') s.view.multiple = r1(s.view.multiple - SHAKY);
  }
  return f;
}
/** Entry: how far the multiple drops when customers are about to leave. */
const SHAKY = 2.2;
/** What you think the shares are worth: the whole business less everything it owes. */
export const myValue = (s: Room, v: View = s.view) => Math.max(0, v.ebitda * v.multiple - lotNow(s).netDebt - v.extra);
export const loanOf = (s: Room, v: View = s.view) => (s.rank.debt ? v.turns * v.ebitda : 0);
/** Cash you must find to pay `price`: fees on top, loan off, and the company's own debts refinanced. */
export const equityFor = (s: Room, price: number, loan = loanOf(s)) => price * (1 + FEE) + lotNow(s).netDebt - Math.min(loan, (price + lotNow(s).netDebt) * 0.7);

/** Five years of ownership: cash flow pays down the loan, then the company is sold. */
export function hold(ebitda: number, growth: number, multiple: number, loan: number, extra: number, rate = LOAN_RATE): { left: number; debt: number; failed: boolean } {
  let e = ebitda;
  let debt = loan + extra;
  let failed = false;
  for (let y = 0; y < YEARS; y++) {
    e *= 1 + growth;
    // Cheaper debt only changes what you pay on borrowing; cash piling up still earns the usual rate
    const interest = debt * (debt > 0 ? rate : LOAN_RATE);
    if (loan > 0 && e < interest * 1.6) failed = true;
    debt -= e * 0.52 - interest;
  }
  return { left: failed ? 0 : Math.max(0, e * multiple - debt), debt, failed };
}
export const irrOf = (equity: number, back: number) => (equity <= 0 ? 0 : back <= 0 ? -1 : (back / equity) ** (1 / YEARS) - 1);
/** The yearly return you would expect at a price, if your own view is right. */
export function myIrr(s: Room, price: number): number {
  const v = s.view;
  const loan = loanOf(s);
  const eq = equityFor(s, price);
  const g0 = lotNow(s).trade.growth * (s.checked.includes('customers') && lotNow(s).findings[1].bad ? 0 : 1);
  return irrOf(eq, hold(v.ebitda, g0, v.multiple, Math.min(loan, (price + lotNow(s).netDebt) * 0.7), v.extra, loanRateOf(s)).left);
}

/* ───────── The auction ───────── */

export const step = (bid: number) => (bid < 20 ? 0.5 : bid < 50 ? 1 : 2);
export const ask = (s: Room) => (s.holder === null ? s.bid : s.bid + step(s.bid));
export type AuctionEvent = { kind: 'bid'; who: number } | { kind: 'out'; who: number } | { kind: 'once' } | { kind: 'twice' } | { kind: 'sold'; who: number | null };

export function openLot(s: Room) {
  if (s.phase !== 'book') return;
  const l = lotNow(s);
  s.phase = 'auction';
  // Opens well under any sensible value
  s.bid = Math.max(2, Math.round((l.reported * avgComp(l) - l.netDebt) * 0.42));
  s.holder = null;
  s.out = l.rivals.map(() => false);
  s.passed = false;
  s.quiet = 0;
  s.t = 0;
}
export const canBid = (s: Room) => s.phase === 'auction' && s.holder !== -1 && !s.passed && equityFor(s, ask(s)) <= s.cash;
export function raise(s: Room): boolean {
  if (!canBid(s)) return false;
  s.bid = ask(s);
  s.holder = -1;
  s.quiet = 0;
  s.t = 0;
  return true;
}
export function pass(s: Room) {
  if (s.phase === 'auction' && s.holder !== -1) s.passed = true;
}

export function stepRoom(s: Room, dt: number): AuctionEvent[] {
  const ev: AuctionEvent[] = [];
  if (s.phase !== 'auction') return ev;
  // Once you are out the rest is called quickly
  s.t += dt * (s.passed ? 2.6 : 1);
  if (s.t < BEAT * (s.entry ? 1.25 : 1)) return ev;
  s.t = 0;
  const l = lotNow(s);
  const next = ask(s);
  l.rivals.forEach((r, i) => {
    if (!s.out[i] && i !== s.holder && r.limit < next) {
      s.out[i] = true;
      ev.push({ kind: 'out', who: i });
    }
  });
  const keen = l.rivals.map((r, i) => ({ r, i })).filter(({ i }) => !s.out[i] && i !== s.holder);
  // Bidders near their limit hesitate, which is worth watching for
  const jump = s.rng.shuffle(keen).find(({ r }) => s.rng.chance(Math.min(0.95, r.pace + 0.25 * s.quiet) * (next > r.limit * 0.93 ? 0.6 : 1)));
  if (jump) {
    s.bid = next;
    s.holder = jump.i;
    s.quiet = 0;
    ev.push({ kind: 'bid', who: jump.i });
    return ev;
  }
  s.quiet++;
  if (s.quiet === 1) ev.push({ kind: 'once' });
  else if (s.quiet === 2) ev.push({ kind: 'twice' });
  else if (s.quiet >= CALLS) {
    ev.push({ kind: 'sold', who: s.holder });
    settle(s);
  }
  return ev;
}

/** How a deal at this price really turns out. */
export function outcome(s: Room, price: number, loan: number): Omit<Deal, 'lot' | 'won' | 'good' | 'rival' | 'price'> {
  const l = lotNow(s);
  const equity = equityFor(s, price, loan);
  const debt = Math.min(loan, (price + l.netDebt) * 0.7);
  const end = hold(l.real * l.shock ** 0.5, l.growth, l.exitMultiple, debt, l.hidden, loanRateOf(s));
  const e5 = l.real * l.shock ** 0.5 * (1 + l.growth) ** YEARS;
  const paid = (price + l.netDebt) / l.reported;
  return {
    equity, loan: debt, proceeds: end.left, failed: end.failed, irr: irrOf(equity, end.left),
    bridge: { growth: (e5 - l.reported) * paid, multiple: e5 * (l.exitMultiple - paid), cash: debt - end.debt },
  };
}

function settle(s: Room) {
  const l = lotNow(s);
  const won = s.holder === -1;
  const price = s.bid;
  const o = outcome(s, price, won ? loanOf(s) : 0);
  if (won) s.cash -= o.equity;
  const beat = o.irr > HURDLE;
  s.deals.push({ lot: l, won, price, ...o, good: won ? beat : !beat, rival: won ? 'You' : s.holder === null ? 'Nobody' : l.rivals[s.holder].name });
  s.phase = 'result';
}

export function nextLot(s: Room) {
  if (s.phase !== 'result') return;
  if (s.at + 1 >= s.lots.length) {
    s.phase = 'over';
    return;
  }
  s.at++;
  s.phase = 'book';
  s.checked = [];
  s.view = firstView(lotNow(s));
}

/* ───────── How it went ───────── */

export const good = (s: Room) => s.deals.filter((d) => d.good).length;
export const bought = (s: Room) => s.deals.filter((d) => d.won);
/** Profit in today's money over a 10% hurdle, less what the checks cost. */
export const created = (s: Room) => bought(s).reduce((a, d) => a + d.proceeds / (1 + HURDLE) ** YEARS - d.equity, 0) - s.spent;
export const fundIrr = (s: Room) => {
  const put = bought(s).reduce((a, d) => a + d.equity, 0);
  return irrOf(put, bought(s).reduce((a, d) => a + d.proceeds, 0));
};
export function roomScore(s: Room): number {
  if (!s.deals.length) return 0;
  const calls = good(s) / s.deals.length;
  return Math.round(Math.max(0, Math.min(100, 20 + calls * 25 + (created(s) / s.rank.target) * 55)));
}
export function roomTakeaway(s: Room): string {
  const mine = bought(s);
  if (!mine.length) return 'You kept your money, which beats overpaying. A fund still has to buy something: do the checks, trust your number, and bid right up to it.';
  if (mine.some((d) => d.failed)) return 'Lenders took a company because profit stopped covering the interest. Debt multiplies a return only while the profit you counted on actually arrives.';
  const worst = mine.reduce((a, d) => (d.irr < a.irr ? d : a));
  if (worst.irr < HURDLE && worst.price > worst.lot.worth) return `You paid £${worst.price.toFixed(1)}M for ${worst.lot.trade.name}, and it was worth about £${worst.lot.worth.toFixed(1)}M. Winning an auction means everyone else thought it was worth less. Bid a little under your own estimate to allow for that.`;
  if (!s.looked) return 'You bought without checking. Reported profit is the seller\'s version: one-time gains, unhappy customers and pension gaps only show up if you pay someone to look.';
  return 'Value the business on profit that will repeat, take off everything it owes, and stop at your number. That discipline is most of what a good buyer does.';
}
