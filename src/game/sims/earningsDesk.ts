/**
 * Earnings Desk (New York): you run a $10M long/short book through earnings season. Each morning one
 * company reports. Before the bell you read its accounts for signs of what is coming, work out the
 * growth its price already assumes (a reverse DCF), and take a position: long, short, calls or puts,
 * with an index hedge if you want only the company's own move. Then the report lands, the stock
 * gaps, and you trade the session. The firm's risk rules are the ones real multi-manager funds use:
 * down 5% and your limits are halved, down 10% and your book is closed.
 *
 * Underneath, each company has a true surprise `q` and a level of hype `h` (how far expectations have
 * run ahead). The accounts leak q, the reverse DCF reveals h, and the stock moves on the difference.
 * Pure model (tests/sims/earningsDesk.test.ts); the scene is src/activities/world/DeskScene.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const BOOK = 10_000_000;
export const TICKS = 180;
export const SESSION_SECONDS = 45;
export const STOCK_COST = 0.0006; // half spread, paid each way
export const OPTION_COST = 0.02;
export const MAX_PREMIUM = 0.04; // of the book, on options
export const DESK_AT = [0, 2, 6, 14] as const;

export interface DeskRank {
  name: string;
  news: string;
  /** Profitable days, over every run, to reach it. */
  at: number;
  days: number;
  options: boolean;
  hedge: boolean;
  /** Size of market shocks. */
  macro: number;
  squeeze: boolean;
  /** Risk-adjusted return, in percent, for a full score. */
  target: number;
}
export const DESK_RANKS: DeskRank[] = [
  { name: 'Analyst', news: 'Go long or short on three earnings reports.', at: DESK_AT[0], days: 3, options: false, hedge: false, macro: 0.004, squeeze: false, target: 4 },
  { name: 'Associate', news: 'Calls and puts: cap what you can lose, but pay for it.', at: DESK_AT[1], days: 3, options: true, hedge: false, macro: 0.006, squeeze: false, target: 5 },
  { name: 'Portfolio Manager', news: 'Macro news moves everything. Hedge with the index.', at: DESK_AT[2], days: 4, options: true, hedge: true, macro: 0.014, squeeze: false, target: 6 },
  { name: 'Partner', news: 'Crowded shorts can squeeze. Five reports in a row.', at: DESK_AT[3], days: 5, options: true, hedge: true, macro: 0.018, squeeze: true, target: 8 },
];
/** A rank as it plays at each difficulty: Entry is shares only, Advanced has rougher market news. */
export function deskLevel(rank: DeskRank, level?: Difficulty): DeskRank {
  if (level === 'entry') return { ...rank, days: 3, options: false, hedge: false, macro: 0.003, squeeze: false, target: 3 };
  if (level === 'advanced') return { ...rank, macro: rank.macro + 0.004 };
  return rank;
}
export function deskRank(wins: number) {
  let r = 0;
  DESK_AT.forEach((at, i) => wins >= at && (r = i));
  return r;
}

/* ───────── Companies ───────── */

export type TellKind = 'dso' | 'inventory' | 'cash' | 'deferred' | 'data';
interface Firm {
  name: string;
  ticker: string;
  line: string;
  tells: TellKind[];
  growth: [number, number];
  margin: number;
  /** Revenue per share relative to price sets the multiple. */
  beta: number;
  data: string;
}
export const FIRMS: Firm[] = [
  { name: 'Northlight Software', ticker: 'NLGT', line: 'Payroll software, paid by the year in advance', tells: ['deferred', 'dso', 'cash'], growth: [0.16, 0.3], margin: 0.21, beta: 1.3, data: 'App downloads' },
  { name: 'Harrow & Pike', ticker: 'HPKE', line: 'Outdoor clothing, 410 stores', tells: ['inventory', 'cash', 'data'], growth: [0.06, 0.14], margin: 0.12, beta: 1.1, data: 'Card spending' },
  { name: 'Corvane Devices', ticker: 'CRVN', line: 'Heart monitors sold to hospitals', tells: ['dso', 'inventory', 'cash'], growth: [0.1, 0.2], margin: 0.19, beta: 0.8, data: 'Hospital orders' },
  { name: 'Tallgrass Grill', ticker: 'TGRL', line: 'Fast-casual restaurants in 38 states', tells: ['data', 'cash', 'inventory'], growth: [0.08, 0.18], margin: 0.13, beta: 0.9, data: 'Foot traffic' },
  { name: 'Meridian Chips', ticker: 'MRDN', line: 'Chips for cars and factories', tells: ['inventory', 'dso', 'cash'], growth: [0.12, 0.28], margin: 0.26, beta: 1.6, data: 'Supplier orders' },
  { name: 'Lumen Street', ticker: 'LMST', line: 'Streaming video, 61 million subscribers', tells: ['data', 'deferred', 'cash'], growth: [0.1, 0.22], margin: 0.15, beta: 1.2, data: 'App sign-ins' },
  { name: 'Atlas Freight', ticker: 'ATLF', line: 'Trucks and warehouses for online sellers', tells: ['dso', 'data', 'cash'], growth: [0.05, 0.13], margin: 0.09, beta: 1.2, data: 'Truck miles' },
  { name: 'Quillon Security', ticker: 'QLLN', line: 'Cyber security sold by subscription', tells: ['deferred', 'cash', 'dso'], growth: [0.2, 0.34], margin: 0.18, beta: 1.4, data: 'Job postings' },
];

export interface Row {
  label: string;
  /** Last five quarters, oldest first. */
  values: number[];
  unit: 'm' | 'pct' | 'days' | 'x';
  tell?: TellKind;
}
export interface Tell {
  kind: TellKind;
  /** Signed strength in the accounts: above 0 points to a good report. */
  x: number;
  good: string;
  bad: string;
}
export interface Report {
  revenue: number; // percent against consensus
  eps: number;
  guide: 'raised' | 'held' | 'cut';
  /** A one-time gain flatters earnings. */
  oneOff: boolean;
  gap: number;
}
export interface Company {
  firm: Firm;
  price: number;
  /** Closing prices over three months, ending today. */
  past: number[];
  rows: Row[];
  tells: Tell[];
  /** Last year's revenue growth, the best guide to what it can keep up. */
  growth: number;
  /** Revenue in millions over the last year, shares in millions, net cash in millions. */
  sales: number;
  shares: number;
  netCash: number;
  fcfMargin: number;
  eps: number;
  epsExpected: number;
  /** One standard-deviation move options are pricing. */
  implied: number;
  shortInterest: number;
  q: number;
  h: number;
  report: Report;
  /** Whole session, as multiples of the opening price, and the index alongside. */
  path: number[];
  index: number[];
  headline: { at: number; text: string; good: boolean };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const g = (r: Rng, lim = 1.8) => clamp(r.normal(), -lim, lim);
const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/* ───────── Valuation: a two-stage discounted cash flow ───────── */

export const DISCOUNT = 0.09;
export const TERMINAL = 0.03;
/** Value per share if sales grow at `growth`, fading over ten years to 3%. */
export function dcf(c: Pick<Company, 'sales' | 'shares' | 'netCash' | 'fcfMargin'>, growth: number, rate = DISCOUNT): number {
  let sales = c.sales;
  let pv = 0;
  let cash = 0;
  for (let y = 1; y <= 10; y++) {
    // Holds for four years, then fades in a straight line
    const gr = y <= 4 ? growth : growth + ((TERMINAL - growth) * (y - 4)) / 6;
    sales *= 1 + gr;
    cash = sales * c.fcfMargin;
    pv += cash / (1 + rate) ** y;
  }
  pv += (cash * (1 + TERMINAL)) / (rate - TERMINAL) / (1 + rate) ** 10;
  return (pv + c.netCash) / c.shares;
}
/** The growth today's price needs to be fair: the reverse DCF. */
export function impliedGrowth(c: Company, price = c.price): number {
  let lo = -0.2;
  let hi = 0.8;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (dcf(c, m) < price) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

const TELL_TEXT: Record<TellKind, { good: string; bad: string }> = {
  dso: { good: 'Customers paid faster. Receivable days fell, so sales were real and collected.', bad: 'Customers paid slower. Receivable days rose, a sign sales were pushed out early on easy terms.' },
  inventory: { good: 'Inventory days fell. Goods were selling faster than they were being made.', bad: 'Inventory days rose. Unsold goods usually mean markdowns and weaker margins next.' },
  cash: { good: 'Operating cash ran ahead of net income. Those are high-quality earnings.', bad: 'Net income ran ahead of operating cash. Profits that never turn into cash tend to reverse.' },
  deferred: { good: 'Deferred revenue grew faster than sales. Customers had already paid for future quarters.', bad: 'Deferred revenue grew slower than sales. The backlog of prepaid business was shrinking.' },
  data: { good: 'Outside data was tracking above what Wall Street expected.', bad: 'Outside data was tracking below what Wall Street expected.' },
};

export function makeCompany(firm: Firm, rank: DeskRank, r: Rng): Company {
  const q = g(r);
  const h = g(r, 1.6);
  const growth = round(r.range(...firm.growth), 3);
  const sales = round(r.range(900, 5200), 0);
  const fcfMargin = round(firm.margin * r.range(0.85, 1.15), 3);
  const shares = round(sales / r.range(9, 26), 0);
  const netCash = round(sales * r.range(-0.2, 0.35), 0);
  const base = { sales, shares, netCash, fcfMargin };
  // Hype sets how much growth the price assumes beyond what the company has shown
  const price = round(dcf(base, clamp(growth + h * 0.055, 0, 0.6)), 2);
  const shortInterest = rank.squeeze && r.chance(0.5) ? r.range(0.18, 0.31) : r.range(0.01, 0.06);
  // Options cost more when a squeeze is possible
  const implied = round(r.range(0.06, 0.11) * (0.8 + firm.beta * 0.2) * (shortInterest > 0.15 ? 1.12 : 1), 3);

  const read = () => clamp(q * 0.7 + g(r) * 0.75, -2, 2);
  const tells: Tell[] = firm.tells.map((kind) => ({ kind, x: read(), ...TELL_TEXT[kind] }));
  const x = (k: TellKind) => tells.find((t) => t.kind === k)?.x;

  // Five quarters of accounts, built backwards from the newest
  const quarter = (i: number) => (sales / 4.3) * (1 + growth) ** ((i - 4) / 4) * (1 + [0.015, -0.01, 0.02, -0.005, 0][i]);
  const revenue = [0, 1, 2, 3, 4].map((i) => round(quarter(i), 0));
  const series = (from: number, to: number, d = 0) => [0, 1, 2, 3, 4].map((i) => round(from + (to - from) * [0, 0.1, 0.25, 0.6, 1][i] + r.range(-0.01, 0.01) * from, d));
  const ni = revenue.map((v, i) => round(v * fcfMargin * (0.96 + i * 0.015), 0));
  const rows: Row[] = [
    { label: 'Revenue', values: revenue, unit: 'm' },
    { label: 'Gross margin', values: series(firm.margin + 0.3, firm.margin + 0.3 + (x('inventory') ?? 0) * 0.006, 3), unit: 'pct' },
    { label: 'Net income', values: ni, unit: 'm' },
  ];
  const cx = x('cash');
  rows.push({ label: 'Operating cash flow', values: ni.map((v, i) => round(v * (1.08 + (cx ?? 0) * 0.24 * [0, 0.1, 0.3, 0.65, 1][i] + r.range(-0.03, 0.03)), 0)), unit: 'm', tell: cx === undefined ? undefined : 'cash' });
  const dso = x('dso');
  if (dso !== undefined) {
    const b = r.range(38, 62);
    rows.push({ label: 'Receivable days', values: series(b, b * (1 - dso * 0.13)), unit: 'days', tell: 'dso' });
  }
  const inv = x('inventory');
  if (inv !== undefined) {
    const b = r.range(45, 95);
    rows.push({ label: 'Inventory days', values: series(b, b * (1 - inv * 0.14)), unit: 'days', tell: 'inventory' });
  }
  const def = x('deferred');
  if (def !== undefined) {
    const b = revenue[0] * r.range(0.7, 1.2);
    const g2 = growth + def * 0.07;
    rows.push({ label: 'Deferred revenue', values: [0, 1, 2, 3, 4].map((i) => round(b * (1 + growth) ** (Math.min(i, 2) / 4) * (1 + g2) ** (Math.max(0, i - 2) / 2), 0)), unit: 'm', tell: 'deferred' });
  }
  const dx = x('data');
  if (dx !== undefined) rows.push({ label: `${firm.data} vs. forecasts`, values: series(0, dx * 0.035, 3), unit: 'pct', tell: 'data' });

  // The report
  const gx = clamp(q * 0.6 + g(r) * 0.75, -2, 2);
  const oneOff = r.chance(0.28);
  let gap = implied * clamp(0.62 * q - 0.45 * h + 0.2 * gx + 0.6 * g(r) + (oneOff ? 0.3 : -0.1), -2.3, 2.3);
  if (gap > 0 && shortInterest > 0.15) gap *= 1.22;
  const guide = gx > 0.45 ? 'raised' : gx < -0.45 ? 'cut' : 'held';
  const report: Report = {
    revenue: round(q * 1.6 + g(r) * 0.4, 1),
    eps: round(q * 4.5 + g(r) * 1.2 + (oneOff ? r.range(6, 10) : 0), 1),
    guide,
    oneOff,
    gap,
  };
  // After the open the stock keeps going the way guidance points, and gives back a one-time gain
  const drift = implied * (0.34 * gx - (oneOff ? 0.4 : -0.1) + 0.35 * g(r));
  const shock = g(r) * rank.macro;
  const at = r.int(45, 120);
  const index = [1];
  const path = [1];
  const vol = implied * 0.028;
  for (let i = 1; i <= TICKS; i++) {
    const m = g(r, 3) * 0.0004 + (i >= at && i < at + 6 ? shock / 6 : 0);
    index.push(index[i - 1] * (1 + m));
    // Most of the drift comes early, as it does in practice
    const pull = (drift * 2 * (TICKS - i)) / (TICKS * TICKS);
    path.push(path[i - 1] * (1 + pull + m * firm.beta + g(r, 3) * vol));
  }
  const headline = {
    at,
    good: shock > 0,
    text: Math.abs(shock) < 0.0025 ? 'Fed speaker repeats that rates will stay where they are' : shock > 0 ? r.pick(['Inflation comes in cooler than forecast', 'Fed hints at an early rate cut', 'Jobs growth steady, wage pressure eases']) : r.pick(['Inflation comes in hotter than forecast', 'Fed signals rates will stay higher for longer', 'Factory orders drop for a third month']),
  };

  // Three months of trading that end at today's price; hype shows up as a run
  const run = h * 0.14;
  const past = [1 / (1 + run)];
  for (let i = 1; i < 62; i++) past.push(past[i - 1] * (1 + run / 62 + g(r, 2.5) * implied * 0.16));
  const k = price / past[61];
  const eps = round((sales * fcfMargin * 0.95) / shares, 2);
  return {
    firm, price, past: past.map((v) => v * k), rows, tells, growth, ...base, eps, epsExpected: round((eps / 4) * (1 + growth / 2), 2), implied, shortInterest, q, h, report, path, index, headline,
  };
}

/* ───────── Options: Black-Scholes, at the money, expiring this week ───────── */

function cdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
}
/** Call and put on `s` struck at `k`; `v` is volatility over the time left. */
export function optionPrice(s: number, k: number, v: number): { call: number; put: number; delta: number } {
  const d1 = Math.log(s / k) / v + v / 2;
  const call = s * cdf(d1) - k * cdf(d1 - v);
  return { call, put: call - s + k, delta: cdf(d1) };
}

/* ───────── The run ───────── */

export interface Book {
  /** Dollars of each, signed for stock and hedge (hedge is how much index you are short). */
  shares: number;
  calls: number;
  puts: number;
  hedge: number;
}
export interface Attribution {
  stock: number;
  market: number;
  options: number;
  hedge: number;
  costs: number;
}
export interface DayResult {
  ticker: string;
  pnl: number;
  by: Attribution;
  move: number;
  /** Long or short going into the report, or flat. */
  side: -1 | 0 | 1;
}
export interface Desk {
  rankIndex: number;
  rank: DeskRank;
  rng: Rng;
  day: number;
  companies: Company[];
  phase: 'research' | 'report' | 'live' | 'review' | 'over';
  tick: number;
  acc: number;
  /** Realised and marked: the book's value. */
  equity: number;
  peak: number;
  drawdown: number;
  /** Units held: shares of stock, option contracts (one share each), index units. */
  pos: { shares: number; calls: number; puts: number; hedge: number };
  by: Attribution;
  dayStart: number;
  side: -1 | 0 | 1;
  /** How well each bet fitted the accounts and the price when the report came out, 0 to 1. */
  judged: number[];
  results: DayResult[];
  curve: number[];
  limit: 1 | 0.5;
  closed: boolean;
  guess: number;
  /** Entry: the accounts are read out as clues, and the position is one of five buttons. */
  entry: boolean;
  /** Edges earned in New York's building games for this season (src/game/careers.ts). */
  edges: string[];
}

/** Floor contacts: every trade costs half. First call takes a fifth off what is left. */
export const costScale = (s: Desk) => (s.edges.includes('floor-contacts') ? 0.5 : 1) * (s.edges.includes('first-call') ? 0.8 : 1);

const flat = () => ({ shares: 0, calls: 0, puts: 0, hedge: 0 });
const noBy = (): Attribution => ({ stock: 0, market: 0, options: 0, hedge: 0, costs: 0 });

export function startDesk(rankIndex: number, rng: Rng, edges: string[] = [], level?: Difficulty): Desk {
  const rank = deskLevel(DESK_RANKS[rankIndex], level);
  const firms = rng.shuffle([...FIRMS]).slice(0, rank.days);
  const companies = firms.map((f) => makeCompany(f, rank, rng));
  return {
    rankIndex, rank, rng, day: 0, companies, phase: 'research', tick: 0, acc: 0, equity: BOOK, peak: BOOK, drawdown: 0, pos: flat(), by: noBy(), dayStart: BOOK, side: 0, judged: [], results: [], curve: [BOOK], limit: 1, closed: false, guess: companies[0].growth, entry: level === 'entry', edges,
  };
}

/* ───────── Entry: clues and five buttons ───────── */

export interface Clue {
  dir: -1 | 0 | 1;
  text: string;
}
const PLAIN: Record<TellKind, [string, string, string]> = {
  dso: ['Customers are paying faster.', 'Customers pay about as fast as usual.', 'Customers are taking longer to pay.'],
  inventory: ['Goods are selling quickly.', 'Goods are selling at the usual speed.', 'Unsold goods are piling up.'],
  cash: ['The profits are turning into real cash.', 'Cash coming in looks normal.', 'It reports profits, but less cash is coming in.'],
  deferred: ['More customers are paying ahead.', 'About as many customers pay ahead as before.', 'Fewer customers are paying ahead.'],
  data: ['Outside data shows more customers than expected.', 'Outside data looks as expected.', 'Outside data shows fewer customers than expected.'],
};
const side = (v: number, lim: number): Clue['dir'] => (v > lim ? 1 : v < -lim ? -1 : 0);
export function clues(c: Company): Clue[] {
  const hype = impliedGrowth(c) - c.growth;
  const h = side(-hype, 0.02);
  return [
    ...c.tells.map((t) => {
      const dir = side(t.x, 0.3);
      return { dir, text: PLAIN[t.kind][1 - dir] };
    }),
    { dir: h, text: h > 0 ? 'The price is low: investors do not expect much, so it is easy to impress them.' : h < 0 ? 'The price is high: investors already expect great news.' : 'The price looks fair for how fast it grows.' },
  ];
}
/** Which way the clues point: above 0 the stock should rise. */
export function lean(c: Company): number {
  const q = c.tells.reduce((a, t) => a + t.x, 0) / Math.max(1, c.tells.length);
  return q * 0.8 - ((impliedGrowth(c) - c.growth) / 0.055) * 0.45;
}
export const leanDir = (c: Company) => side(lean(c), 0.22);
export const PICKS = [
  { at: -0.3, name: 'Big bet it falls' },
  { at: -0.12, name: 'Small bet it falls' },
  { at: 0, name: 'Sit out' },
  { at: 0.12, name: 'Small bet it rises' },
  { at: 0.3, name: 'Big bet it rises' },
] as const;

export const company = (s: Desk) => s.companies[s.day];
export const openPrice = (c: Company) => c.price * (1 + c.report.gap);
export function priceNow(s: Desk): number {
  const c = company(s);
  return s.phase === 'research' ? c.price : openPrice(c) * c.path[s.tick];
}
export const indexNow = (s: Desk) => (s.phase === 'research' ? 1 : company(s).index[s.tick]);
/** Volatility left in this week's options. It collapses once the report is out. */
export const volNow = (s: Desk) => company(s).implied * (s.phase === 'research' ? 1.32 : 0.42 - 0.1 * (s.tick / TICKS));
export function optionsNow(s: Desk) {
  return optionPrice(priceNow(s), company(s).price, volNow(s));
}
export function bookNow(s: Desk): Book {
  const o = optionsNow(s);
  return { shares: s.pos.shares * priceNow(s), calls: s.pos.calls * o.call, puts: s.pos.puts * o.put, hedge: s.pos.hedge * indexNow(s) };
}
export const dayPnl = (s: Desk) => s.equity - s.dayStart;
export const totalPnl = (s: Desk) => s.equity - BOOK;
/** The most stock you may hold either way. */
export const stockLimit = (s: Desk) => BOOK * s.limit;
export const premiumLimit = (s: Desk) => BOOK * MAX_PREMIUM * s.limit;
/** Market exposure in dollars: what the whole book gains if the market rises 100%, hedge included. */
export function exposure(s: Desk) {
  const b = bookNow(s);
  const o = optionsNow(s);
  const delta = b.shares + (s.pos.calls * o.delta + s.pos.puts * (o.delta - 1)) * priceNow(s);
  return { delta, beta: delta * company(s).firm.beta - b.hedge };
}
/** What the book makes if the stock opens `move` away, for the payoff chart. */
export function payoff(s: Desk, move: number): number {
  const c = company(s);
  const p0 = priceNow(s);
  const p = p0 * (1 + move);
  const a = optionsNow(s);
  const b = optionPrice(p, c.price, s.phase === 'research' ? c.implied * 0.42 : volNow(s));
  return s.pos.shares * (p - p0) + s.pos.calls * (b.call - a.call) + s.pos.puts * (b.put - a.put);
}

export type Leg = keyof Book;
const canTrade = (s: Desk) => s.phase === 'research' || s.phase === 'live';
/** Move one leg to a dollar target, paying the spread on what changes. Returns what was traded. */
export function setLeg(s: Desk, leg: Leg, dollars: number): number {
  if (!canTrade(s)) return 0;
  if ((leg === 'calls' || leg === 'puts') && !s.rank.options) return 0;
  if (leg === 'hedge' && !s.rank.hedge) return 0;
  const now = bookNow(s);
  const other = leg === 'calls' ? now.puts : now.calls;
  const to =
    leg === 'shares' ? clamp(dollars, -stockLimit(s), stockLimit(s))
    : leg === 'hedge' ? clamp(dollars, -stockLimit(s) * 1.6, stockLimit(s) * 1.6)
    : clamp(dollars, 0, Math.max(now[leg], premiumLimit(s) - other));
  const change = to - now[leg];
  if (Math.abs(change) < 1) return 0;
  const o = optionsNow(s);
  const unit = leg === 'shares' ? priceNow(s) : leg === 'hedge' ? indexNow(s) : leg === 'calls' ? o.call : o.put;
  s.pos[leg] = to === 0 ? 0 : s.pos[leg] + change / unit;
  const fee = Math.abs(change) * (leg === 'shares' ? STOCK_COST : leg === 'hedge' ? 0.0002 : OPTION_COST) * costScale(s);
  s.equity -= fee;
  s.by.costs -= fee;
  return change;
}
export const flatten = (s: Desk) => (['shares', 'calls', 'puts', 'hedge'] as const).reduce((n, l) => n + Math.abs(setLeg(s, l, 0)), 0);

export type DeskEvent = 'gap' | 'headline' | 'halved' | 'closed' | 'bell' | 'done';

/** Reprice everything after the world moves, splitting the change into where it came from. */
function remark(s: Desk, before: { p: number; i: number; o: ReturnType<typeof optionsNow> }) {
  const p = priceNow(s);
  const i = indexNow(s);
  const o = optionsNow(s);
  const beta = company(s).firm.beta;
  const move = s.pos.shares * (p - before.p);
  const market = s.pos.shares * before.p * beta * (i / before.i - 1);
  const options = s.pos.calls * (o.call - before.o.call) + s.pos.puts * (o.put - before.o.put);
  const hedge = -s.pos.hedge * (i - before.i);
  s.by.market += market;
  s.by.stock += move - market;
  s.by.options += options;
  s.by.hedge += hedge;
  s.equity += move + options + hedge;
}
const snap = (s: Desk) => ({ p: priceNow(s), i: indexNow(s), o: optionsNow(s) });

function riskRules(s: Desk, out: DeskEvent[]) {
  s.peak = Math.max(s.peak, s.equity);
  s.drawdown = Math.max(s.drawdown, 1 - s.equity / s.peak);
  if (!s.closed && s.equity <= BOOK * 0.9) {
    flatten(s);
    s.closed = true;
    endDay(s);
    out.push('closed');
  } else if (s.limit === 1 && s.equity <= BOOK * 0.95) {
    s.limit = 0.5;
    const b = bookNow(s);
    if (s.phase === 'live' && Math.abs(b.shares) > stockLimit(s)) setLeg(s, 'shares', Math.sign(b.shares) * stockLimit(s));
    out.push('halved');
  }
}

/** The report comes out: the stock opens somewhere else, and nobody can trade in between. */
export function releaseReport(s: Desk): DeskEvent[] {
  if (s.phase !== 'research') return [];
  const out: DeskEvent[] = ['gap'];
  const d = exposure(s).delta;
  s.side = Math.abs(d) < BOOK * 0.005 ? 0 : d > 0 ? 1 : -1;
  s.judged.push(judgeBet(company(s), s.side));
  const before = snap(s);
  s.phase = 'report';
  s.tick = 0;
  remark(s, before);
  riskRules(s, out);
  return out;
}
export function ringBell(s: Desk): DeskEvent[] {
  if (s.phase !== 'report') return [];
  s.phase = 'live';
  s.acc = 0;
  const out: DeskEvent[] = ['bell'];
  riskRules(s, out);
  return out;
}

function endDay(s: Desk) {
  const c = company(s);
  s.results.push({ ticker: c.firm.ticker, pnl: dayPnl(s), by: { ...s.by }, move: priceNow(s) / c.price - 1, side: s.side });
  s.curve.push(s.equity);
  s.phase = 'review';
}

export function stepDesk(s: Desk, dt: number): DeskEvent[] {
  const out: DeskEvent[] = [];
  if (s.phase !== 'live') return out;
  s.acc += dt;
  const each = SESSION_SECONDS / TICKS;
  while (s.acc >= each && s.phase === 'live') {
    s.acc -= each;
    const before = snap(s);
    s.tick++;
    remark(s, before);
    if (s.tick === company(s).headline.at) out.push('headline');
    riskRules(s, out);
    if (s.phase === 'live' && s.tick >= TICKS) {
      flatten(s);
      endDay(s);
      out.push('done');
    }
  }
  return out;
}
/** Skip to the closing bell with whatever you hold. */
export const skipToClose = (s: Desk) => stepDesk(s, SESSION_SECONDS + 1);

export function nextDay(s: Desk) {
  if (s.phase !== 'review') return;
  if (s.closed || s.day + 1 >= s.rank.days) {
    s.phase = 'over';
    return;
  }
  s.day++;
  s.phase = 'research';
  s.tick = 0;
  s.pos = flat();
  s.by = noBy();
  s.dayStart = s.equity;
  s.side = 0;
  s.guess = company(s).growth;
}

/** Whether a side fits what the accounts and the price said, before anyone saw the report. */
export function judgeBet(c: Company, bet: -1 | 0 | 1): number {
  const dir = leanDir(c);
  if (!dir) return bet ? 0.6 : 1;
  return bet === dir ? 1 : bet ? 0 : 0.35;
}

/* ───────── How it went ───────── */

export const wins = (s: Desk) => s.results.filter((r) => r.pnl > 0).length;
export const returnPct = (s: Desk) => (s.equity / BOOK - 1) * 100;
/** Return less the worst drop: how the firm ranks its desks. */
export const riskAdjusted = (s: Desk) => returnPct(s) - s.drawdown * 100;
/** Hit the firm's target over every report. Always worth a star, lucky or not. */
export const greatRun = (s: Desk) => !s.closed && s.results.length >= s.rank.days && returnPct(s) >= s.rank.target;
const resultScore = (s: Desk) => (s.closed ? 0 : clamp(30 + (riskAdjusted(s) / s.rank.target) * 70, 0, 100));
/** Average fit of the bets over the reports finished. */
export const wellJudged = (s: Desk) => (s.results.length ? s.judged.slice(0, s.results.length).reduce((a, b) => a + b, 0) / s.results.length : 0);
/** Mostly how well the bets fitted the evidence, and a third on the money. A closed book cannot pass. */
export const deskScore = (s: Desk) => Math.round(Math.min(s.closed ? 30 : 100, (wellJudged(s) * 66 * s.results.length) / s.rank.days + resultScore(s) * 0.34));
/** Profit over the average day's swing, scaled to a year. Rough on so few days, and the game says so. */
export function sharpe(s: Desk): number {
  const r = s.results.map((d) => d.pnl / BOOK);
  const m = r.reduce((a, b) => a + b, 0) / Math.max(1, r.length);
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, r.length - 1));
  return sd > 0 ? (m / sd) * Math.sqrt(r.length) : 0;
}
export function deskTakeaway(s: Desk): string {
  const t = s.results.reduce((a, d) => ({ stock: a.stock + d.by.stock, market: a.market + d.by.market, options: a.options + d.by.options, hedge: a.hedge + d.by.hedge, costs: a.costs + d.by.costs }), noBy());
  if (s.closed) return 'A book that is down 10% is closed, however good the next idea is. Size each trade so that the move options expect costs you 1% to 2%, and no single report can end your season.';
  if (!s.results.some((d) => d.side)) return 'You never took a position before a report. Sitting out is a real choice, but the accounts and the growth built into the price gave you an edge to use in small size.';
  if (t.costs < -60_000) return 'Trading in and out cost more than it looks. Every trade pays the spread, and on options that is far wider than on shares.';
  if (t.options < -80_000) return 'Option prices fall the moment a report is out, because the uncertainty you paid for is gone. The stock has to move more than the options expected for a buyer to profit.';
  if (Math.abs(t.market + t.hedge) > Math.abs(t.stock)) return 'More of your result came from the market than from your stocks. Shorting the index in proportion to beta leaves only the part you did the research on.';
  return 'Stocks move on the gap between results and expectations, not on whether results were good. Checking what growth the price already assumed is how you tell the two apart.';
}
