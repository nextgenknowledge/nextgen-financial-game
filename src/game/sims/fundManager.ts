/**
 * Fund Manager (Brokerage): run money for three clients for ten years, a quarter every few
 * seconds. Each has a goal, a time horizon and a nerve level. Set their stock/bond mix and the
 * kind of funds (cheap index or pricey active). When markets drop, nervous clients phone: calm them
 * or they sell at the bottom, and if they lose trust they leave. A crash, an inflation spike and a
 * surprise cash need are on the way. Pure model (tests/sims/fundManager.test.ts); the screen is
 * src/activities/kinds/games/FundManager.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const QUARTERS = 40;
export const QUARTER_SECONDS = 2.2;
export const CALL_SECONDS = 6;
export const FEES = { index: 0.001, active: 0.01 } as const;
export type FundKind = keyof typeof FEES;

/** Entry: clients wait on the line for longer. */
export const EASY_CALL_SECONDS = 15;
/** Advanced: the charity's yearly payout. */
export const PAYOUT = 0.04;

export type ClientId = 'ava' | 'okafor' | 'sam' | 'arts';
export interface ClientDef {
  id: ClientId;
  name: string;
  icon: string;
  who: string;
  goal: string;
  start: number;
  /** Drop from their peak that makes them phone you. */
  nerve: number;
  nerveText: string;
  /** Stock share above which they can't sleep (each call costs more trust). */
  comfort: number;
  /** A planned withdrawal: [quarter, amount]. */
  need?: [number, number];
  target?: number;
}

export const CLIENTS: ClientDef[] = [
  { id: 'ava', name: 'Ava', icon: '🧑', who: '25, just started work', goal: 'Grow her retirement money: she won\'t touch it for 40 years.', start: 20_000, nerve: 0.3, nerveText: 'Calm', comfort: 1 },
  { id: 'okafor', name: 'Mr Okafor', icon: '🧓', who: '55, retiring in 10 years', goal: 'Reach $260,000 by retirement without a big scare.', start: 200_000, nerve: 0.12, nerveText: 'Nervous', comfort: 0.6, target: 260_000 },
  { id: 'sam', name: 'Sam', icon: '🧑', who: '30, buying a home', goal: 'Have $43,000 ready for a down payment in year 4.', start: 40_000, nerve: 0.18, nerveText: 'A bit jumpy', comfort: 0.4, need: [16, 43_000] },
];

/** Advanced: an endowment has to pay out every year and still keep up with prices, for ever. */
export const ENDOWMENT: ClientDef = { id: 'arts', name: 'Arts Trust', icon: '🎭', who: 'a charity that plans to last for ever', goal: `Pay out ${PAYOUT * 100}% every year and still keep up with inflation.`, start: 150_000, nerve: 0.2, nerveText: 'Steady', comfort: 0.8 };

/** How well a stock share suits a client. */
const FIT: Record<ClientId, [number, number]> = { ava: [0.8, 1], okafor: [0.4, 0.6], sam: [0, 0.3], arts: [0.6, 0.8] };
export function fitLight(id: ClientId, stocks: number): 'good' | 'warn' | 'bad' {
  const [lo, hi] = FIT[id];
  const off = Math.max(lo - stocks, stocks - hi, 0);
  return off < 0.01 ? 'good' : off <= 0.21 ? 'warn' : 'bad';
}

export interface ClientState {
  def: ClientDef;
  value: number;
  peak: number;
  /** Share in stocks (the rest is in bonds) while invested. */
  stocks: number;
  /** Sold out to cash in a panic. */
  inCash: boolean;
  trust: number;
  left: boolean;
  lastCall: number;
  calls: number;
  panicSold: number;
  feesPaid: number;
  /** Planned/surprise withdrawals: met or short by. */
  shortBy: number;
  gotNeed: boolean;
  /** Value of $1 invested at the start (for return math). */
  units: number;
  /** Paid out so far (the endowment). */
  paidOut: number;
}

export interface Call {
  client: ClientId;
  drop: number;
  left: number;
}

export interface FundState {
  callSeconds: number;
  q: number;
  funds: FundKind;
  clients: ClientState[];
  crashAt: number;
  inflationAt: number;
  surprise: { q: number; client: ClientId; amount: number; done: boolean };
  call: Call | null;
  inflation: number;
  stockIndex: number;
  log: string[];
}

export function newFunds(rng: Rng, level?: Difficulty): FundState {
  const easy = level === 'entry';
  const s: FundState = {
    callSeconds: easy ? EASY_CALL_SECONDS : CALL_SECONDS,
    q: 0,
    funds: 'index',
    clients: (level === 'advanced' ? [...CLIENTS, ENDOWMENT] : CLIENTS).map((def) => ({ def, value: def.start, peak: def.start, stocks: 0.6, inCash: false, trust: 3, left: false, lastCall: -9, calls: 0, panicSold: 0, feesPaid: 0, shortBy: 0, gotNeed: false, units: 1, paidOut: 0 })),
    crashAt: rng.int(8, 14),
    inflationAt: rng.int(22, 28),
    surprise: { q: rng.int(18, 34), client: rng.pick(['ava', 'okafor'] as ClientId[]), amount: 0, done: false },
    call: null,
    inflation: 1,
    stockIndex: 1,
    log: [],
  };
  // Entry: one big lesson (the crash) without the inflation spike or the surprise bill
  if (easy) (s.inflationAt = 999), (s.surprise.done = true);
  return s;
}

/** Stock and bond returns for a quarter, with the crash and the inflation spike baked in. */
export function marketQuarter(s: FundState, rng: Rng): { stock: number; bond: number; cash: number; infl: number; news?: string } {
  const k = s.q - s.crashAt;
  let stock = 0.02 + 0.07 * rng.normal();
  let bond = 0.009 + 0.015 * rng.normal();
  let infl = 0.006;
  let news: string | undefined;
  if (k === 0) (stock = -0.16, (news = 'Crash! Stocks fall 16% in a quarter.'));
  else if (k === 1) (stock = -0.13, (news = 'Stocks keep sliding.'));
  else if (k === 2) (stock = -0.06, (news = 'Still falling, but slower.'));
  else if (k >= 3 && k < 9) stock = 0.065 + 0.03 * rng.normal();
  if (k === 3) news = 'The recovery starts while the news is still gloomy.';
  const j = s.q - s.inflationAt;
  if (j >= 0 && j < 6) {
    infl = 0.022;
    if (j === 0) (bond = -0.07, (news = 'Inflation spikes to 9% a year. Interest rates jump and bond prices fall.'));
  }
  return { stock, bond, cash: 0.006, infl, news };
}

/** Move a quarter forward. Returns news and any client who now wants to talk. */
export function quarter(s: FundState, rng: Rng): { news?: string; caller?: ClientId; withdrawals: string[] } {
  const m = marketQuarter(s, rng);
  s.stockIndex *= 1 + m.stock;
  s.inflation *= 1 + m.infl;
  const fee = FEES[s.funds] / 4;
  const withdrawals: string[] = [];
  let caller: ClientId | undefined;
  for (const c of s.clients) {
    if (c.left) continue;
    const r = c.inCash ? m.cash : c.stocks * (m.stock - fee) + (1 - c.stocks) * (m.bond - 0.0005);
    if (!c.inCash) c.feesPaid += c.value * (c.stocks * fee);
    c.value *= 1 + r;
    c.units *= 1 + r;
    c.peak = Math.max(c.peak, c.value);
    // Planned need (Sam's down payment)
    if (c.def.need && s.q + 1 === c.def.need[0]) {
      const want = c.def.need[1];
      c.gotNeed = c.value >= want;
      c.shortBy = Math.max(0, want - c.value);
      withdrawals.push(c.gotNeed ? `${c.def.name} takes out $${want.toLocaleString('en-US')} for the home. Goal met!` : `${c.def.name} needs $${want.toLocaleString('en-US')} for the home but has only $${Math.round(c.value).toLocaleString('en-US')}.`);
      c.value = Math.max(0, c.value - want);
      c.peak = c.value;
    }
    if (c.def.id === 'arts' && (s.q + 1) % 4 === 0) {
      const pay = c.value * PAYOUT;
      c.value -= pay;
      c.paidOut += pay;
      c.peak = Math.max(c.value, c.peak - pay);
    }
    // A surprise cash need, sold at whatever prices are today
    if (s.surprise.client === c.def.id && s.q + 1 === s.surprise.q && !s.surprise.done) {
      const amt = Math.round((c.value * 0.15) / 100) * 100;
      s.surprise.amount = amt;
      s.surprise.done = true;
      c.value -= amt;
      c.peak = Math.max(c.value, c.peak - amt);
      withdrawals.push(`Surprise: ${c.def.name} needs $${amt.toLocaleString('en-US')} for a family emergency. You sell to raise it at today's prices.`);
    }
    const drop = 1 - c.value / c.peak;
    if (!caller && !s.call && !c.inCash && drop >= c.def.nerve && s.q - c.lastCall >= 3 && !(c.def.need && c.gotNeed)) caller = c.def.id;
  }
  s.q++;
  if (caller) {
    const c = client(s, caller);
    c.lastCall = s.q;
    c.calls++;
    s.call = { client: caller, drop: 1 - c.value / c.peak, left: s.callSeconds };
  }
  return { news: m.news, caller, withdrawals };
}

export const client = (s: FundState, id: ClientId) => s.clients.find((c) => c.def.id === id)!;

/** Talk them down. It costs trust if their mix is riskier than they can stomach. */
export function calm(s: FundState): boolean {
  if (!s.call) return false;
  const c = client(s, s.call.client);
  s.call = null;
  if (c.stocks > c.def.comfort + 0.001) c.trust--;
  if (c.trust <= 0) return leave(c), false;
  return true;
}

/** Do what they ask: sell everything to cash (locking in the drop). */
export function sellForThem(s: FundState) {
  if (!s.call) return;
  const c = client(s, s.call.client);
  s.call = null;
  c.inCash = true;
  c.panicSold++;
}

/** Nobody picked up: they sell on their own and trust you less. */
export function missedCall(s: FundState) {
  if (!s.call) return;
  const c = client(s, s.call.client);
  s.call = null;
  c.inCash = true;
  c.panicSold++;
  c.trust--;
  if (c.trust <= 0) leave(c);
}

function leave(c: ClientState) {
  c.left = true;
  c.inCash = true;
}

/** Change a client's mix (and put cash back to work). */
export function setMix(s: FundState, id: ClientId, stocks: number) {
  const c = client(s, id);
  if (c.left) return;
  c.stocks = Math.max(0, Math.min(1, Math.round(stocks * 10) / 10));
  c.inCash = false;
}

/** 0..100 for one client: did they get what they came for? */
export function clientScore(s: FundState, c: ClientState): number {
  if (c.left) return 0;
  const years = s.q / 4;
  if (c.def.id === 'ava') {
    const cagr = Math.pow(Math.max(0.01, c.units), 1 / Math.max(1, years)) - 1;
    return Math.round(Math.max(0, Math.min(100, ((cagr - 0.01) / 0.065) * 100)));
  }
  if (c.def.id === 'sam') {
    if (s.q < (c.def.need?.[0] ?? 0)) return 50;
    return c.gotNeed ? 100 : Math.round(Math.max(0, 100 - c.shortBy / 150));
  }
  if (c.def.id === 'arts') return Math.round(Math.max(0, Math.min(100, ((c.value / (c.def.start * s.inflation) - 0.4) / 0.6) * 100)));
  const t = c.def.target!;
  const surprise = s.surprise.client === c.def.id ? s.surprise.amount : 0;
  return Math.round(Math.max(0, Math.min(100, ((c.value + surprise) / t) * 100 - c.panicSold * 15)));
}

export function fundScore(s: FundState): number {
  return Math.round(s.clients.reduce((t, c) => t + clientScore(s, c), 0) / s.clients.length);
}

export function worstClient(s: FundState): { c: ClientState; why: string } | null {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const ranked = [...s.clients].sort((a, b) => clientScore(s, a) - clientScore(s, b));
  const c = ranked[0];
  if (clientScore(s, c) >= 60) return null;
  if (c.left) return { c, why: `${c.def.name} fired you after too many scary calls: their mix had more stock than a ${c.def.nerveText.toLowerCase()} investor could live with.` };
  if (c.def.id === 'sam' && !c.gotNeed) return { c, why: `Sam's home money was ${Math.round(c.stocks * 100)}% in stocks with only four years to go, and came up ${usd(c.shortBy)} short. Money you need soon shouldn't ride the stock market.` };
  if (c.panicSold) return { c, why: `${c.def.name} sold at the bottom${c.panicSold > 1 ? ` ${c.panicSold} times` : ''} and missed the recovery.` };
  if (c.def.id === 'ava') return { c, why: `Ava's money grew too slowly: with 40 years to go, a mostly-bond mix left a lot of growth on the table.` };
  if (c.def.id === 'arts') return { c, why: `The Arts Trust paid out ${usd(c.paidOut)} but ended with ${usd(c.value)}. Prices rose ${Math.round((s.inflation - 1) * 100)}%, so it needed ${usd(c.def.start * s.inflation)} just to stand still.` };
  return { c, why: `${c.def.name} finished at ${usd(c.value)}, short of the ${usd(c.def.target ?? 0)} goal.` };
}

export function takeaway(s: FundState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const fees = s.clients.reduce((t, c) => t + c.feesPaid, 0);
  if (s.funds === 'active') return `Active funds cost your clients ${usd(fees)} in fees over the decade, about ten times what index funds charge, for the same market returns. A 1% fee takes roughly a quarter of what you'd have after 30 years.`;
  const sold = s.clients.reduce((t, c) => t + c.panicSold, 0);
  if (sold) return `Clients who sold during the crash locked in the drop: stocks fell about 31% and then climbed back within two years. Staying invested through a crash is the hardest part of investing, and the most valuable.`;
  return `Each client needed a different mix: decades to go can ride out a crash, money needed in four years can't. Low-cost index funds kept fees to ${usd(fees)} over ten years.`;
}
