/**
 * Trading Floor Frenzy (Fin City Stock Exchange): three trading days on the floor. Hold a stock's
 * button to own it and let go to sell; every trade pays a fee and the spread. A ghost investor
 * bought the index at the opening bell and never traded, and most days it wins. Day two is a
 * hype day: one stock gets pumped, then dumped. Once you are an Associate on the Earnings Desk,
 * Wednesday is earnings day: one stock reports at midday and gaps. Pure model (tests/sims/tradingFloor.test.ts); the
 * screen is src/activities/kinds/games/TradingFloor.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DAYS = 3;
export const DAY_SECONDS = 45;
export const TICK = 0.25;
export const TICKS_PER_DAY = DAY_SECONDS / TICK;
export const START_MONEY = 10_000;
export const FEE = 6;
/** Half the bid-ask spread, paid on each buy and each sell. */
export const HALF_SPREAD = 0.0008;
/** Entry trades two days, or three once earnings day is open. */
export const EASY_DAYS = 2;
/** Advanced: borrow as much again as you put in. Interest per trade, and the broker sells you out below this share of your own money. */
export const MARGIN = { interest: 9, floor: 0.4 } as const;

export interface Stock {
  ticker: string;
  name: string;
  icon: string;
  price: number;
  open: number;
  start: number;
  /** Recent prices for the chart. */
  hist: number[];
  vol: number;
  beta: number;
  /** Ongoing drift from news still being digested (per tick). */
  drift: number;
  driftTicks: number;
}

export type Holding = { kind: 'cash' } | { kind: 'stock'; i: number; shares: number; paid: number; loan?: number } | { kind: 'index'; units: number; paid: number };

export interface NewsFlash {
  i: number;
  text: string;
  good: boolean;
  t: number;
}

export interface FloorState {
  days: number;
  marginCalls: number;
  day: number;
  tick: number;
  stocks: Stock[];
  cash: number;
  hold: Holding;
  trades: number;
  fees: number;
  /** Ghost: index units bought at the first bell. */
  ghostUnits: number;
  news: NewsFlash[];
  hypeStock: number;
  /** Ticks you spent out of the market (in cash). */
  cashTicks: number;
  marketTicks: number;
  bestTrade: number;
  worstTrade: number;
  /** Earnings day (Wednesday): one stock reports at midday and gaps on the surprise. */
  earnings: null | Earnings;
}

export interface Earnings {
  i: number;
  /** Tick on the last day when the report lands. */
  at: number;
  gap: number;
  done: boolean;
  /** What you held when it landed. */
  held: boolean;
}
export const EARNINGS_DAY = 2;

const COMPANIES: [string, string, string, number][] = [
  ['HBRL', 'Harbor Rail', '🚆', 0.004],
  ['NMBS', 'Nimbus Cloud', '☁️', 0.007],
  ['PIPP', 'Pip Pets', '🐾', 0.006],
];

export function newFloor(rng: Rng, opts: { earnings?: boolean; level?: Difficulty } = {}): FloorState {
  const stocks = COMPANIES.map(([ticker, name, icon, vol]) => {
    const p = Math.round(rng.range(30, 160) * 100) / 100;
    return { ticker, name, icon, price: p, open: p, start: p, hist: [p], vol, beta: rng.range(0.7, 1.3), drift: 0, driftTicks: 0 };
  });
  const s: FloorState = { days: opts.level === 'entry' && !opts.earnings ? EASY_DAYS : DAYS, marginCalls: 0, day: 0, tick: 0, stocks, cash: START_MONEY, hold: { kind: 'cash' }, trades: 0, fees: 0, ghostUnits: 0, news: [], hypeStock: rng.int(0, 2), cashTicks: 0, marketTicks: 0, bestTrade: 0, worstTrade: 0, earnings: null };
  s.ghostUnits = START_MONEY / indexLevel(s);
  if (opts.earnings) {
    // Not the hype stock, so the two days stay different; the surprise is a coin flip you cannot see
    const i = (s.hypeStock + rng.int(1, 2)) % 3;
    s.earnings = { i, at: Math.round(TICKS_PER_DAY / 2), gap: rng.range(0.07, 0.13) * (rng.chance(0.5) ? 1 : -1), done: false, held: false };
  }
  return s;
}

/** Equal-weight index of the three stocks (100 at the start). */
export function indexLevel(s: FloorState): number {
  return (100 * s.stocks.reduce((t, k) => t + k.price / k.start, 0)) / s.stocks.length;
}

export function worth(s: FloorState): number {
  const h = s.hold;
  if (h.kind === 'cash') return s.cash;
  if (h.kind === 'stock') return s.cash + h.shares * s.stocks[h.i].price * (1 - HALF_SPREAD) - (h.loan ?? 0);
  return s.cash + h.units * indexLevel(s);
}

export const ghostWorth = (s: FloorState) => s.ghostUnits * indexLevel(s);

/** Sell whatever you hold, back to cash. Returns the trade's profit. */
export function sellAll(s: FloorState): number {
  const h = s.hold;
  if (h.kind === 'cash') return 0;
  let got: number;
  if (h.kind === 'stock') {
    got = h.shares * s.stocks[h.i].price * (1 - HALF_SPREAD) - (h.loan ?? 0);
    s.fees += h.shares * s.stocks[h.i].price * HALF_SPREAD;
  } else got = h.units * indexLevel(s);
  got -= FEE;
  s.fees += FEE;
  s.trades++;
  s.cash += got;
  const pnl = got - h.paid;
  s.bestTrade = Math.max(s.bestTrade, pnl);
  s.worstTrade = Math.min(s.worstTrade, pnl);
  s.hold = { kind: 'cash' };
  return pnl;
}

/** Put all your cash into stock `i` (selling what you held first). With `borrow`, as much again on loan. */
export function buyStock(s: FloorState, i: number, borrow = false) {
  if (s.hold.kind === 'stock' && s.hold.i === i) return;
  sellAll(s);
  const loan = borrow ? Math.round(s.cash) : 0;
  const spend = s.cash + loan - FEE - (borrow ? MARGIN.interest : 0);
  if (spend <= 0) return;
  const px = s.stocks[i].price * (1 + HALF_SPREAD);
  const shares = spend / px;
  s.fees += FEE + (borrow ? MARGIN.interest : 0) + shares * s.stocks[i].price * HALF_SPREAD;
  s.trades++;
  s.hold = { kind: 'stock', i, shares, paid: s.cash, loan };
  s.cash = 0;
}

/** Put everything into the index fund (one fee, no spread to speak of). */
export function buyIndex(s: FloorState) {
  if (s.hold.kind === 'index') return;
  sellAll(s);
  const spend = s.cash - FEE;
  s.fees += FEE;
  s.trades++;
  s.hold = { kind: 'index', units: spend / indexLevel(s), paid: s.cash };
  s.cash = 0;
}

const GOOD = ['beats profit forecasts', 'wins a huge contract', 'gets a big upgrade from analysts', 'launches a hit product'];
const BAD = ['misses profit forecasts', 'faces a lawsuit', 'loses its biggest customer', 'warns sales are slowing'];

/** News that moves one stock: most of the move happens before you can react. */
export function flash(s: FloorState, rng: Rng): NewsFlash {
  const i = rng.int(0, 2);
  const k = s.stocks[i];
  const good = rng.chance(0.5);
  const size = rng.range(0.025, 0.06) * (good ? 1 : -1);
  // 70% of the move is instant (priced in); the rest drifts in over ~3 seconds, and a third of
  // the time the crowd overreacts and it partly reverses
  k.price *= 1 + size * 0.7;
  const rest = rng.chance(0.33) ? -size * 0.35 : size * 0.3;
  k.drift = rest / 12;
  k.driftTicks = 12;
  const f = { i, text: `${k.name} ${rng.pick(good ? GOOD : BAD)}`, good, t: s.tick };
  s.news.unshift(f);
  s.news = s.news.slice(0, 4);
  return f;
}

/** One tick: the market moves every stock a bit, each stock wobbles on its own, and on hype day one gets pumped and dumped. */
export function tick(s: FloorState, rng: Rng) {
  const mkt = 0.00009 + 0.0012 * rng.normal();
  s.stocks.forEach((k, i) => {
    let r = k.beta * mkt + k.vol * rng.normal();
    if (k.driftTicks > 0) {
      r += k.drift;
      k.driftTicks--;
    }
    if (s.day === 1 && i === s.hypeStock) {
      const f = s.tick / TICKS_PER_DAY;
      r += f < 0.55 ? 0.0042 : f < 0.75 ? -0.0105 : -0.001;
    }
    k.price = Math.max(1, k.price * (1 + r));
    k.hist.push(k.price);
    if (k.hist.length > 120) k.hist.shift();
  });
  const e = s.earnings;
  if (e && !e.done && s.day === EARNINGS_DAY && s.tick === e.at) report(s);
  // The broker protects its loan: too little of your own money left and it sells you out at once
  const h = s.hold;
  if (h.kind === 'stock' && h.loan) {
    const pos = h.shares * s.stocks[h.i].price;
    if ((pos - h.loan) / pos < MARGIN.floor) {
      s.marginCalls++;
      sellAll(s);
    }
  }
  if (s.hold.kind === 'cash') s.cashTicks++;
  else s.marketTicks++;
  s.tick++;
}

/** The report lands: the whole surprise is in the price at once, before anyone can trade. */
export function report(s: FloorState): NewsFlash {
  const e = s.earnings!;
  const k = s.stocks[e.i];
  e.done = true;
  e.held = s.hold.kind === 'stock' && s.hold.i === e.i;
  k.price = Math.max(1, k.price * (1 + e.gap));
  k.drift = 0;
  k.driftTicks = 0;
  const f = { i: e.i, text: `${k.name} reports: ${e.gap > 0 ? 'beats forecasts, shares jump' : 'misses forecasts, shares drop'} ${Math.round(Math.abs(e.gap) * 100)}%`, good: e.gap > 0, t: s.tick };
  s.news.unshift(f);
  s.news = s.news.slice(0, 4);
  return f;
}

/** Seconds until the report lands on earnings day, or null when there is none to come. */
export function reportIn(s: FloorState): number | null {
  const e = s.earnings;
  if (!e || e.done || s.day !== EARNINGS_DAY) return null;
  return Math.max(0, (e.at - s.tick) * TICK);
}

/** Close the day: overnight the market gaps a little; stock positions are already sold at the bell. */
export function closeDay(s: FloorState, rng: Rng) {
  if (s.hold.kind === 'stock') sellAll(s);
  const gap = 0.002 + 0.006 * rng.normal();
  s.stocks.forEach((k) => {
    k.price *= 1 + k.beta * gap + 0.004 * rng.normal();
    k.open = k.price;
    k.hist = [k.price];
    k.drift = 0;
    k.driftTicks = 0;
  });
  s.day++;
  s.tick = 0;
  s.news = [];
}

/** 0..100: matching the ghost is 60; beating it scores more, trailing it less. */
export function floorScore(s: FloorState): number {
  const you = worth(s) / START_MONEY - 1;
  const ghost = ghostWorth(s) / START_MONEY - 1;
  return Math.round(Math.max(0, Math.min(100, 60 + (you - ghost) * 1200)));
}

export function lossCause(s: FloorState): string | undefined {
  const gap = ghostWorth(s) - worth(s);
  if (gap <= 0 || floorScore(s) >= 45) return undefined;
  if (s.marginCalls) return `Borrowing doubled your losses until the broker sold you out with a margin call. The ghost never borrowed and finished $${Math.round(gap).toLocaleString('en-US')} ahead.`;
  if (s.fees > gap * 0.5) return `Trading costs sank you: ${s.trades} trades paid $${Math.round(s.fees).toLocaleString('en-US')} in fees and spreads, and the ghost who never traded finished $${Math.round(gap).toLocaleString('en-US')} ahead.`;
  if (s.cashTicks > s.marketTicks) return `You sat in cash for most of the session while the market moved without you. The ghost stayed invested and finished $${Math.round(gap).toLocaleString('en-US')} ahead.`;
  return `Chasing the news cost you: by the time a headline hit, most of the move had already happened. The ghost finished $${Math.round(gap).toLocaleString('en-US')} ahead.`;
}

export function takeaway(s: FloorState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const g = ghostWorth(s), y = worth(s);
  const e = s.earnings;
  if (e?.done) {
    const k = s.stocks[e.i];
    return `${k.name} moved ${Math.round(Math.abs(e.gap) * 100)}% in one jump on its report, too fast for anyone to trade. ${e.held ? 'You held it through, which was a coin flip without research.' : 'You stayed out of it, so the jump could not hurt you.'} Holding through a report is only a bet worth making when you have read the accounts, which is the job on the Earnings Desk.`;
  }
  return `${s.trades} trades cost you ${usd(s.fees)} in fees and spreads. The ghost who bought the index and did nothing finished with ${usd(g)}; you finished with ${usd(y)}. Over 15 years, about 9 in 10 professional fund managers trail the index they're measured against.`;
}
