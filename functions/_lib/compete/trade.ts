/**
 * Order filling and scoring for the trading competition, as pure functions. The browser may
 * only ask "buy this asset with 25%, 50% or all of my cash" or "sell all of this asset"; the
 * server fills it at its own price for the moment the order arrives. Server only.
 */
import { ASSETS } from './assets';
import { STEPS, type Day, type RunMarket } from './market';

export const START_CASH = 10_000;
export const FEE = 0.004;
export const SHARES = [0.25, 0.5, 1] as const;
export type Share = (typeof SHARES)[number];

export interface Position {
  qty: number;
  /** Everything paid for this holding, fees included. */
  paid: number;
  openDay: number;
  openStep: number;
}

export interface Trade {
  asset: string;
  day: number;
  openStep: number;
  closeStep: number;
  paid: number;
  got: number;
  pnl: number;
}

export interface Book {
  cash: number;
  pos: Record<string, Position>;
  fees: number;
  trades: Trade[];
  orders: number;
}

export interface Fill {
  side: 'buy' | 'sell';
  asset: string;
  qty: number;
  price: number;
  fee: number;
  cash: number;
}

export const newBook = (): Book => ({ cash: START_CASH, pos: {}, fees: 0, trades: [], orders: 0 });

const cents = (x: number) => Math.round(x * 100) / 100;
const isAsset = (id: string) => ASSETS.some((a) => a.id === id);

export type OrderError = 'unknown asset' | 'bad share' | 'no cash' | 'nothing to sell';

/** Buy `share` of cash worth of an asset at `price`. Changes the book and returns the fill. */
export function buy(book: Book, asset: string, share: number, price: number, day: number, step: number): Fill | OrderError {
  if (!isAsset(asset)) return 'unknown asset';
  if (!SHARES.includes(share as Share)) return 'bad share';
  const spend = cents(book.cash * share);
  if (spend < 1) return 'no cash';
  const fee = cents(spend * FEE);
  const qty = (spend - fee) / price;
  book.cash = cents(book.cash - spend);
  book.fees = cents(book.fees + fee);
  book.orders++;
  const p = book.pos[asset];
  if (p) {
    p.qty += qty;
    p.paid = cents(p.paid + spend);
  } else book.pos[asset] = { qty, paid: spend, openDay: day, openStep: step };
  return { side: 'buy', asset, qty, price, fee, cash: book.cash };
}

/** Sell all of an asset at `price`. */
export function sell(book: Book, asset: string, price: number, day: number, step: number): Fill | OrderError {
  if (!isAsset(asset)) return 'unknown asset';
  const p = book.pos[asset];
  if (!p) return 'nothing to sell';
  const gross = cents(p.qty * price);
  const fee = cents(gross * FEE);
  const got = cents(gross - fee);
  book.cash = cents(book.cash + got);
  book.fees = cents(book.fees + fee);
  book.orders++;
  book.trades.push({ asset, day, openStep: p.openDay === day ? p.openStep : 0, closeStep: step, paid: p.paid, got, pnl: cents(got - p.paid) });
  delete book.pos[asset];
  return { side: 'sell', asset, qty: p.qty, price, fee, cash: book.cash };
}

/** End of day: everything is sold at the last price, with the normal fee. */
export function closeDay(book: Book, day: Day): Fill[] {
  const out: Fill[] = [];
  for (const asset of Object.keys(book.pos)) {
    const i = ASSETS.findIndex((a) => a.id === asset);
    const f = sell(book, asset, day.prices[i][STEPS - 1], day.index, STEPS - 1);
    if (typeof f !== 'string') out.push(f);
  }
  return out;
}

/** Cash plus holdings at these prices. */
export function value(book: Book, prices: Record<string, number>): number {
  return cents(book.cash + Object.entries(book.pos).reduce((s, [a, p]) => s + p.qty * (prices[a] ?? 0), 0));
}

/** Total return as a fraction: finishing with $11,500 is 0.15. */
export const totalReturn = (cash: number) => Math.round(((cash - START_CASH) / START_CASH) * 1e6) / 1e6;

export interface Results {
  final: number;
  ret: number;
  fees: number;
  trades: number;
  best?: Trade;
  worst?: Trade;
  /** One knock-on effect the player missed, explained. */
  missed?: string;
}

/** The results card after Friday, from the secret market and the player's trades. */
export function results(book: Book, market: RunMarket): Results {
  const sorted = [...book.trades].sort((a, b) => b.pnl - a.pnl);
  return {
    final: book.cash,
    ret: totalReturn(book.cash),
    fees: book.fees,
    trades: book.trades.length,
    best: sorted[0],
    worst: sorted.length > 1 ? sorted[sorted.length - 1] : undefined,
    missed: missedLink(book, market),
  };
}

const NAME: Record<string, string> = Object.fromEntries(ASSETS.map((a) => [a.id, a.name]));

/** Did the player hold `asset` at this step of this day? */
function held(book: Book, asset: string, day: number, step: number) {
  return book.trades.some((t) => t.asset === asset && t.day === day && t.openStep <= step && t.closeStep > step);
}

/**
 * The biggest knock-on move the player did not ride, written as a lesson: "Storm closes the
 * biggest port, Bluewave ships stuck. It also lifted ZoomRail Transit 4%: Cargo moves to trains
 * instead." Rises they did not own come first, then falls they held through.
 */
export function missedLink(book: Book, market: RunMarket): string | undefined {
  let best: { score: number; text: string } | undefined;
  for (const day of market.days)
    for (const e of day.events) {
      const h = e.headline === undefined ? undefined : day.headlines[e.headline];
      if (!h) continue;
      for (const m of e.moves) {
        if (m.kind === 'direct' || m.kind === 'silent' || !m.expected || !m.why) continue;
        const own = held(book, m.asset, day.index, m.step);
        const score = m.size > 0 && !own ? m.size : m.size < 0 && own ? -m.size * 0.9 : 0;
        if (score <= (best?.score ?? 0)) continue;
        const pct = `${Math.round(Math.abs(m.size) * 100)}%`;
        const what = m.size > 0 ? `lifted ${NAME[m.asset]} ${pct}` : `pulled ${NAME[m.asset]} down ${pct}`;
        best = { score, text: `"${h.text}" ${h.tag === 'world' ? '' : 'also '}${what}. ${m.why}` };
      }
    }
  return best?.text;
}
