/**
 * Order filling and scoring for the trading competition, as pure functions. The browser may only
 * ask "buy this many dollars of this" or "sell this many dollars (or all) of this"; the server
 * fills it at its own price for the moment the order arrives. Holdings carry over from day to
 * day, and the score is what the account is worth when day 100 ends. Server only.
 */
import { ASSETS, ASSET_INDEX } from './assets';
import { STEPS, type RunMarket } from './market';

export const START_CASH = 10_000;
export const FEE = 0.004;
/** The smallest order, in dollars. */
export const MIN_ORDER = 1;

export interface Position {
  qty: number;
  /** Everything paid for this holding, fees included. */
  paid: number;
  openStep: number;
}

export interface Trade {
  asset: string;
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
  /** Dollars spent, or dollars received after the fee. */
  total: number;
  cash: number;
}

export const newBook = (): Book => ({ cash: START_CASH, pos: {}, fees: 0, trades: [], orders: 0 });

const cents = (x: number) => Math.round(x * 100) / 100;

export type OrderError = 'unknown asset' | 'bad amount' | 'not enough cash' | 'nothing to sell';

const badAmount = (x: number) => !Number.isFinite(x) || cents(x) < MIN_ORDER;

/** Spend `dollars` of cash (fee included) on an asset at `price`. Changes the book and returns the fill. */
export function buy(book: Book, asset: string, dollars: number, price: number, step: number): Fill | OrderError {
  if (ASSET_INDEX[asset] === undefined) return 'unknown asset';
  if (badAmount(dollars)) return 'bad amount';
  const spend = cents(dollars);
  if (spend > book.cash) return 'not enough cash';
  const fee = cents(spend * FEE);
  const qty = (spend - fee) / price;
  book.cash = cents(book.cash - spend);
  book.fees = cents(book.fees + fee);
  book.orders++;
  const p = book.pos[asset];
  if (p) {
    p.qty += qty;
    p.paid = cents(p.paid + spend);
  } else book.pos[asset] = { qty, paid: spend, openStep: step };
  return { side: 'buy', asset, qty, price, fee, total: spend, cash: book.cash };
}

/** Sell `dollars` worth of an asset at `price`, or all of it: when told to, or when it's worth no more than that. */
export function sell(book: Book, asset: string, dollars: number | 'all', price: number, step: number, feeRate = FEE): Fill | OrderError {
  if (ASSET_INDEX[asset] === undefined) return 'unknown asset';
  if (dollars !== 'all' && badAmount(dollars)) return 'bad amount';
  const p = book.pos[asset];
  if (!p) return 'nothing to sell';
  const worth = p.qty * price;
  // A few cents left over would only be a nuisance, so they go too
  const all = dollars === 'all' || dollars >= worth - MIN_ORDER;
  const part = all ? 1 : dollars / worth;
  const qty = p.qty * part;
  const gross = cents(worth * part);
  const fee = cents(gross * feeRate);
  const got = cents(gross - fee);
  const paid = all ? p.paid : cents(p.paid * part);
  book.cash = cents(book.cash + got);
  book.fees = cents(book.fees + fee);
  book.orders++;
  book.trades.push({ asset, openStep: p.openStep, closeStep: step, paid, got, pnl: cents(got - paid) });
  if (all) delete book.pos[asset];
  else {
    p.qty -= qty;
    p.paid = cents(p.paid - paid);
  }
  return { side: 'sell', asset, qty, price, fee, total: got, cash: book.cash };
}

/** The end of day 100: everything still held counts at the last price, with no fee. */
export function closeOut(book: Book, market: RunMarket): Fill[] {
  return Object.keys(book.pos).flatMap((asset) => {
    const f = sell(book, asset, 'all', market.prices[ASSET_INDEX[asset]][STEPS - 1], STEPS, 0);
    return typeof f === 'string' ? [] : [f];
  });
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

/** The results after day 100, from the secret market and the player's trades. */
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

/** Did the player hold `asset` at this step? */
const held = (book: Book, asset: string, step: number) => book.trades.some((t) => t.asset === asset && t.openStep <= step && t.closeStep > step);

/**
 * The biggest knock-on move the player did not ride, written as a lesson: "Central bank cuts
 * interest rates" lifted Tesla 7%. Most people borrow to buy a car, so loan rates matter. Rises
 * they did not own come first, then falls they held through.
 */
export function missedLink(book: Book, market: RunMarket): string | undefined {
  let best: { score: number; text: string } | undefined;
  for (const e of market.events) {
    const h = e.headline === undefined ? undefined : market.headlines[e.headline];
    if (!h) continue;
    for (const m of e.moves) {
      if (m.kind === 'direct' || m.kind === 'silent' || !m.expected || !m.why) continue;
      const own = held(book, m.asset, m.step);
      const score = m.size > 0 && !own ? m.size : m.size < 0 && own ? -m.size * 0.9 : 0;
      if (score <= (best?.score ?? 0)) continue;
      const pct = `${Math.round(Math.abs(m.size) * 100)}%`;
      const what = m.size > 0 ? `lifted ${NAME[m.asset]} ${pct}` : `pulled ${NAME[m.asset]} down ${pct}`;
      best = { score, text: `"${h.text}" ${h.tag === 'world' ? '' : 'also '}${what}. ${m.why}` };
    }
  }
  return best?.text;
}
