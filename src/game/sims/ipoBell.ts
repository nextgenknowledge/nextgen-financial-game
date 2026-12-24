/**
 * IPO Bell (New York): you are the bank taking companies public. Orders land on a wall of prices, and
 * you set the one price everybody pays. The wall always looks fuller than it is: fast traders sell on
 * day one, and some buyers ask for double because they expect to be cut back. The best price is the
 * highest one where buyers who will keep their shares take the whole deal, with a little left for them
 * to gain. Too low and the founder's money is left on the table; too high and the stock breaks its price.
 *
 * Advanced adds a clock, record checks, putting buyers first in line, market news that knocks a row off
 * every order, and the greenshoe: the bank sells 15% more than exist, then buys them in the market or
 * takes them from the company. Decisions are scored on what was likely, not on the day's luck.
 * Pure model (tests/sims/ipoBell.test.ts); shares in millions, prices in dollars.
 */
import type { Rng } from '../rng';

export type Level = 'entry' | 'advanced';
export interface IpoRank {
  name: string;
  news: string;
  /** Good openings, over every run, to reach it. */
  at: number;
  deals: number;
  /** Bigger companies. */
  size: number;
  /** Deals a run where the market turns while the book is open. */
  wobbles: number;
  checks: number;
  /** Seconds the book stays open. */
  clock: number;
}
export const IPO_RANKS: IpoRank[] = [
  { name: 'IPO Associate', news: 'Three companies. Find the price where real buyers fill the deal.', at: 0, deals: 3, size: 1, wobbles: 1, checks: 5, clock: 42 },
  { name: 'Lead Banker', news: 'Bigger companies, and the market can turn on two of them.', at: 5, deals: 3, size: 1.6, wobbles: 2, checks: 5, clock: 40 },
  { name: 'Managing Director', news: 'Founders want more, and you can only check four records a deal.', at: 14, deals: 3, size: 2.6, wobbles: 2, checks: 4, clock: 38 },
  { name: 'Head of Listings', news: 'Four companies in one morning, and less time on each.', at: 30, deals: 4, size: 4, wobbles: 2, checks: 4, clock: 34 },
];
export const ipoLevel = (rank: IpoRank, level: Level): IpoRank => (level === 'entry' ? { ...rank, deals: 3, wobbles: 0, checks: 99, clock: Infinity } : rank);

export const ROWS = 10;
/** The range first told to buyers. */
export const RANGE: [number, number] = [3, 6];
export const FIRSTS = 3;
export const SHOE = 0.15;
export const DAY = 9;
/** What a full-price deal pays the bank, and what it keeps when one side feels cheated. */
export const FEE = { good: 0.07, ok: 0.05, poor: 0.03, broken: 0.02 };
/** People who could not get shares buy them on day one, which lifts a well-priced deal. */
const LIFT = 1.12;
const DUMP = 0.1;

export type Kind = 'keep' | 'flip';
export interface Order {
  id: number;
  who: string;
  type: string;
  kind: Kind;
  /** Highest row they will pay. */
  row: number;
  /** What they ask for, and what they really want. */
  ask: number;
  real: number;
  at: number;
  /** Their record is known: always on Entry. */
  known: boolean;
  first: boolean;
  record: string;
}
export interface Company {
  name: string;
  does: string;
}
export type Grade = keyof typeof FEE;
export interface Deal {
  co: Company;
  shares: number;
  low: number;
  step: number;
  /** Row where buyers who keep their shares fill the deal. */
  fair: number;
  /** Row the founder is hoping for. */
  hope: number;
  orders: Order[];
  wobble: number | null;
  hit: boolean;
  luck: number;
  row: number;
  checks: number;
  /** Set when the bell rings. */
  out: null | { price: number; expected: number; close: number; raised: number; keepers: number; bestKeepers: number; proKeepers: number; grade: Grade; fee: number; score: number; shoe: 'market' | 'option' | null; mid: number; shoeGain: number; short: boolean; closed: boolean };
}
export interface Ipo {
  rank: IpoRank;
  entry: boolean;
  deals: Deal[];
  i: number;
  t: number;
  phase: 'book' | 'trade' | 'shoe' | 'done' | 'over';
  /** 0 to 1 through day one. */
  day: number;
  fees: number;
  edges: string[];
}
export type IpoEvent = { kind: 'order'; order: Order } | { kind: 'wobble' } | { kind: 'late' } | { kind: 'open' } | { kind: 'shoe' } | { kind: 'close'; deal: Deal } | { kind: 'over' };

const COMPANIES: Company[] = [
  { name: 'Pedal Post', does: 'Parcels by cargo bike' },
  { name: 'Moss & Brick', does: 'Gardens grown on rooftops' },
  { name: 'Tidewell', does: 'Clean water from the sea' },
  { name: 'Lumen Lane', does: 'Solar street lights' },
  { name: 'Hushbox', does: 'Quiet rooms for busy offices' },
  { name: 'Second Shelf', does: 'Used books, sent overnight' },
  { name: 'Orchard Robotics', does: 'Robots that pick fruit' },
  { name: 'Kindling', does: 'Home batteries' },
  { name: 'Fernway', does: 'Trains booked by phone' },
  { name: 'Paperbark', does: 'Boxes made without trees' },
  { name: 'Noodle Cloud', does: 'Kitchens for delivery food' },
  { name: 'Brightstep', does: 'Shoes you can repair' },
];
const KEEPERS: [string, string][] = [
  ["Teachers' Pension", 'Pension fund'],
  ['Granite Mutual', 'Mutual fund'],
  ['Old Harbor Life', 'Insurance company'],
  ['Elm State College', 'College fund'],
  ['Firefighters Fund', 'Pension fund'],
  ['Maple Growth', 'Mutual fund'],
  ['Lakeside Trust', 'Family savings'],
  ['Northern Wealth', 'National savings fund'],
  ['Slow River', 'Hedge fund'],
  ['Birchwood Index', 'Mutual fund'],
];
const FLIPPERS: [string, string][] = [
  ['Quickstrike', 'Hedge fund'],
  ['Redline Capital', 'Hedge fund'],
  ['Day One Club', 'Trading club'],
  ['Zip Partners', 'Trading firm'],
  ['Falcon Fast', 'Hedge fund'],
  ['Spark Trading', 'Trading firm'],
  ['Penn Hill Mutual', 'Mutual fund'],
  ['Copperline', 'Family savings'],
];

const round = (n: number, to = 0.1) => Math.round(n / to) * to;
export const priceOf = (d: Deal, row: number) => d.low + d.step * row;

function makeDeal(rank: IpoRank, entry: boolean, r: Rng, co: Company, fair: number, wobble: boolean, keepers: [string, string][], flippers: [string, string][]): Deal {
  const step = r.pick(entry ? [1] : [1, 1, 2, 0.5]);
  const low = step * r.int(15, 19);
  const shares = round(r.range(8, 14) * rank.size, 1);
  // Bad news will take a row off everyone, so the book is built a row higher
  const top = Math.min(ROWS - 1, fair + (wobble ? 1 : 0));
  const orders: Order[] = [];
  const add = (who: [string, string], kind: Kind, row: number, part: number, pad: number) => {
    const real = Math.max(0.1, round(part * shares));
    const says = kind === 'keep' ? (pad > 1 ? 'Keeps its shares, but always asks for double what it wants.' : r.pick(['Kept its shares in 9 of its last 10 deals.', 'Has never sold in the first year.', 'Still owns shares from ten years ago.'])) : pad > 1.2 ? `Sells on day one, and asks for ${pad >= 2.5 ? 'three times' : 'double'} what it wants.` : 'Sold on day one in 8 of its last 10 deals.';
    orders.push({ id: 0, who: who[0], type: who[1], kind, row: Math.max(0, Math.min(ROWS - 1, row)), ask: round(real * pad), real, at: 0, known: entry, first: false, record: says });
  };
  // Buyers who keep: just enough at the fair row, clearly not enough one row up
  const j = () => r.range(-0.015, 0.02);
  const sizes: [number, number][] = [[top, 0.31], [top + 1, 0.29], [top + r.int(1, 3), 0.26], [top + r.int(2, 3), 0.2]];
  const pads = entry ? [1, 1, 1, 1] : r.shuffle([1, 1, 2, r.chance(0.4) ? 2 : 1]);
  sizes.forEach(([row, part], i) => add(keepers[i], 'keep', row, part + j(), pads[i]));
  add(keepers[4], 'keep', top - 1, r.range(0.18, 0.26), 1);
  add(keepers[5], 'keep', top - r.int(2, 3), r.range(0.16, 0.24), 1);
  // Fast traders bid high to be sure of getting some
  const n = r.int(2, entry ? 3 : 4);
  for (let i = 0; i < n; i++) add(flippers[i], 'flip', top + r.int(1, 4), r.range(0.2, 0.42), entry ? 1.5 : r.pick([1.5, 2, 2.5, 2.5]));
  r.shuffle(orders);
  const clock = entry ? 9 : rank.clock * 0.42;
  orders.forEach((o, i) => Object.assign(o, { id: i, at: 0.4 + (i / orders.length) * clock }));
  const hope = Math.min(ROWS - 1, fair + r.int(1, rank.at >= 14 ? 3 : 2));
  return { co, shares, low, step, fair: top, hope, orders, wobble: wobble ? rank.clock * r.range(0.52, 0.64) : null, hit: false, luck: r.range(-0.02, 0.02), row: 4, checks: rank.checks, out: null };
}

export function openIpo(rankIndex: number, r: Rng, level: Level, edges: string[] = []): Ipo {
  const entry = level === 'entry';
  const rank = ipoLevel(IPO_RANKS[Math.max(0, Math.min(IPO_RANKS.length - 1, rankIndex))], level);
  // One the range is right for, one worth more, one worth less: never where the bar starts
  const kinds = [r.pick([3, 5, 6]), ...r.shuffle([r.pick([7, 7, 8]), r.pick([1, 2])])];
  if (rank.deals > 3) kinds.push(r.pick([2, 3, 6, 7]));
  const wob = r.shuffle(kinds.map((_, i) => i).slice(1)).slice(0, rank.wobbles);
  const cos = r.shuffle([...COMPANIES]);
  const deals = kinds.map((f, i) => makeDeal(rank, entry, r, cos[i], f, wob.includes(i), r.shuffle([...KEEPERS]), r.shuffle([...FLIPPERS])));
  return { rank, entry, deals, i: 0, t: 0, phase: 'book', day: 0, fees: 0, edges };
}

export const deal = (d: Ipo) => d.deals[d.i];
export const landed = (d: Ipo) => deal(d).orders.filter((o) => o.at <= d.t);
export const allIn = (d: Ipo) => deal(d).orders.every((o) => o.at <= d.t);
export const inAt = (o: Order, row: number) => o.row >= row;

/** What the wall adds up to at a price, as far as the player knows. */
export function demand(orders: Order[], row: number) {
  const s = { keep: 0, flip: 0, unknown: 0 };
  for (const o of orders) if (inAt(o, row)) s[o.known ? o.kind : 'unknown'] += o.known ? o.real : o.ask;
  return s;
}
/** Highest row where buyers who keep their shares take the whole deal. */
export function fairRow(orders: Order[], shares: number) {
  for (let row = ROWS - 1; row > 0; row--) if (orders.reduce((x, o) => x + (o.kind === 'keep' && inAt(o, row) ? o.real : 0), 0) >= shares * 0.995) return row;
  return 0;
}

/** Who gets shares: those first in line are filled, the rest are cut back in proportion to what they asked. */
export function allocate(orders: Order[], row: number, shares: number, first: (o: Order) => boolean) {
  const got = new Map<number, number>();
  let left = shares;
  for (const o of orders) if (inAt(o, row) && first(o)) {
    const n = Math.min(o.real, left);
    got.set(o.id, n);
    left -= n;
  }
  let rest = orders.filter((o) => inAt(o, row) && !first(o));
  // Nobody gets more than they really want: what they turn down goes round again
  while (left > 0.001 && rest.length) {
    const asked = rest.reduce((x, o) => x + o.ask, 0);
    const pot = left;
    const next: Order[] = [];
    for (const o of rest) {
      const have = got.get(o.id) ?? 0;
      const n = Math.min(o.real - have, (pot * o.ask) / asked);
      got.set(o.id, have + n);
      left -= n;
      if (o.real - have - n > 0.001) next.push(o);
    }
    if (next.length === rest.length) break;
    rest = next;
  }
  const keepers = orders.reduce((x, o) => x + (o.kind === 'keep' ? (got.get(o.id) ?? 0) : 0), 0) / shares;
  return { got, keepers, sold: shares - Math.max(0, left) };
}
const priceScore = (pop: number) => (pop >= 0.055 ? (pop <= 0.185 ? 1 : Math.max(0, 1 - (pop - 0.185) / 0.13)) : Math.max(0, (pop + 0.03) / 0.085));

/** How day one should go at this price, before luck. */
export function outlook(d: Ipo, k: Deal, row: number, first?: (o: Order) => boolean) {
  const orders = k.orders.filter((o) => o.at <= d.t);
  const a = allocate(orders, row, k.shares, first ?? (d.entry ? (o) => o.kind === 'keep' : (o) => o.first));
  const short = a.sold < k.shares * 0.99;
  const fair = priceOf(k, fairRow(orders, k.shares)) * LIFT;
  const flips = Math.max(0, a.sold / k.shares - a.keepers);
  const expected = fair * (1 - DUMP * flips) * (short ? 0.92 : 1);
  return { ...a, short, expected, pop: expected / priceOf(k, row) - 1 };
}

export function setRow(d: Ipo, row: number) {
  const k = deal(d);
  const to = Math.max(0, Math.min(ROWS - 1, Math.round(row)));
  if (d.phase !== 'book' || k.row === to) return false;
  k.row = to;
  return true;
}
/** Look up how a buyer behaved last time. */
export function check(d: Ipo, id: number) {
  const k = deal(d);
  const o = landed(d).find((q) => q.id === id);
  if (d.phase !== 'book' || !o || o.known || k.checks < 1) return false;
  k.checks--;
  o.known = true;
  return true;
}
export function putFirst(d: Ipo, id: number) {
  const o = landed(d).find((q) => q.id === id);
  if (d.phase !== 'book' || d.entry || !o) return false;
  if (!o.first && deal(d).orders.filter((q) => q.first).length >= FIRSTS) return false;
  o.first = !o.first;
  return true;
}
/** The best and the plainest way to share out this deal at this price. */
function shares(d: Ipo, k: Deal, row: number) {
  const ins = landed(d).filter((o) => inAt(o, row));
  const keep = ins.filter((o) => o.kind === 'keep').sort((a, b) => b.real - a.real).slice(0, FIRSTS);
  return { best: outlook(d, k, row, (o) => keep.includes(o)).keepers, plain: outlook(d, k, row, () => false).keepers };
}
export function gradeOf(pop: number): Grade {
  return pop < -0.005 ? 'broken' : priceScore(pop) >= 0.75 ? 'good' : priceScore(pop) >= 0.35 ? 'ok' : 'poor';
}

/** Close the book at this price and ring the bell. */
export function ring(d: Ipo) {
  const k = deal(d);
  if (d.phase !== 'book' || landed(d).length < 4) return false;
  const o = outlook(d, k, k.row);
  const s = shares(d, k, k.row);
  const price = priceOf(k, k.row);
  const close = Math.round(o.expected * (1 + k.luck) * 100) / 100;
  // The bank promised to sell them all, so it pays for any left over
  const raised = price * k.shares;
  const grade = gradeOf(o.pop);
  k.out = { price, expected: o.expected, close, raised, keepers: o.keepers, bestKeepers: s.best, proKeepers: s.plain, grade, fee: raised * FEE[grade] * (d.edges.includes('star-analyst') ? 1.2 : 1), score: 0, shoe: null, mid: Math.round((price + (close - price) * 0.8) * 100) / 100, shoeGain: 0, short: o.short, closed: false };
  d.phase = 'trade';
  d.day = 0;
  return true;
}
/** Return the extra 15%: buy it in the market, or have the company print it at the deal price. */
export function settleShoe(d: Ipo, how: 'market' | 'option') {
  const k = deal(d);
  if (d.phase !== 'shoe' || !k.out) return false;
  k.out.shoe = how;
  k.out.shoeGain = how === 'market' ? (k.out.price - k.out.mid) * SHOE * k.shares : 0;
  d.phase = 'trade';
  return true;
}
export const shoeRight = (k: Deal) => !k.out || Math.abs(k.out.mid / k.out.price - 1) < 0.005 || (k.out.shoe === 'market') === k.out.mid < k.out.price;

/** The share price through day one: a jump at the open, then a wander home. */
export function dayPrice(k: Deal, x: number) {
  const o = k.out!;
  const u = Math.max(0, Math.min(1, x));
  if (u < 0.08) return o.price;
  const w = (u - 0.08) / 0.92;
  const gap = o.close - o.price;
  // Passes through `mid` halfway, where the bank settles the extra shares
  const base = w < 0.457 ? 0.55 + (0.8 - 0.55) * (w / 0.457) : 0.8 + 0.2 * ((w - 0.457) / 0.543);
  const calm = Math.sin(Math.min(1, w / 0.457) * Math.PI) * (w < 0.457 ? 1 : 0) + (w >= 0.457 ? Math.sin(((w - 0.457) / 0.543) * Math.PI) : 0);
  return o.price + gap * base + o.price * 0.011 * calm * (Math.sin(w * 31) + 0.6 * Math.sin(w * 53 + 1));
}

function finish(d: Ipo) {
  const k = deal(d);
  const o = k.out!;
  const price = priceScore(o.expected / o.price - 1);
  const spread = o.bestKeepers - o.proKeepers;
  const line = spread < 0.03 ? 1 : Math.max(0, Math.min(1, (o.keepers - o.proKeepers) / spread));
  o.score = d.entry ? 100 * price : 72 * price + (price > 0 ? 18 * line : 0) + (shoeRight(k) ? 10 : 0);
  o.closed = true;
  d.fees += o.fee + o.shoeGain;
}
export function stepIpo(d: Ipo, dt: number): IpoEvent[] {
  const out: IpoEvent[] = [];
  const k = deal(d);
  if (d.phase === 'book') {
    const was = d.t;
    d.t += dt;
    for (const o of k.orders) if (o.at > was && o.at <= d.t) out.push({ kind: 'order', order: o });
    if (k.wobble !== null && !k.hit && d.t >= k.wobble) {
      k.hit = true;
      // Bad news: everyone will pay one row less
      for (const o of k.orders) o.row = Math.max(0, o.row - 1);
      k.fair = fairRow(k.orders, k.shares);
      out.push({ kind: 'wobble' });
    }
    if (d.t >= d.rank.clock && ring(d)) out.push({ kind: 'late' });
  } else if (d.phase === 'trade') {
    const was = d.day;
    d.day += dt / DAY;
    if (was < 0.08 && d.day >= 0.08) out.push({ kind: 'open' });
    if (!d.entry && was < 0.5 && d.day >= 0.5 && !k.out!.shoe) {
      d.day = 0.5;
      d.phase = 'shoe';
      out.push({ kind: 'shoe' });
    } else if (d.day >= 1) {
      d.day = 1;
      finish(d);
      d.phase = 'done';
      out.push({ kind: 'close', deal: k });
    }
  }
  return out;
}
/** On to the next company, or home. */
export function nextDeal(d: Ipo): boolean {
  if (d.phase !== 'done') return false;
  if (d.i + 1 >= d.deals.length) d.phase = 'over';
  else {
    d.i++;
    d.t = 0;
    d.day = 0;
    d.phase = 'book';
  }
  return true;
}

export const finished = (d: Ipo) => d.deals.filter((k) => k.out?.closed);
export const goodOpenings = (d: Ipo) => finished(d).filter((k) => k.out!.grade === 'good').length;
export const raisedAll = (d: Ipo) => finished(d).reduce((x, k) => x + k.out!.raised, 0);
export const ipoScore = (d: Ipo) => Math.round(finished(d).reduce((x, k) => x + k.out!.score, 0) / d.deals.length);
/** What the founder missed out on, or what buyers lost. */
export const missed = (k: Deal) => (k.out ? (k.out.close - k.out.price) * k.shares : 0);

export function ipoTakeaway(d: Ipo) {
  const done = finished(d);
  const n = (g: Grade) => done.filter((k) => k.out!.grade === g).length;
  const cheap = done.filter((k) => k.out!.grade !== 'good' && k.out!.close > k.out!.price * 1.15).length;
  if (n('broken') || done.some((k) => k.out!.grade !== 'good' && k.out!.close < k.out!.price * 1.05))
    return d.entry ? 'Lots of people asking does not mean lots of people staying. Count the buyers who will keep their shares.' : 'A crowded book can be full of padded orders and fast money. Price on the demand that will still be there tomorrow.';
  if (cheap) return d.entry ? 'If a share jumps a long way on day one, the company sold it too cheaply.' : 'A big first day jump is money left on the table: the company sold shares for less than buyers would have paid.';
  return d.entry ? 'A fair price leaves everyone happy: the company raises money, and buyers gain a little.' : 'Bankers price an IPO a little below what it is worth. A gain of 5 to 18% rewards buyers for the risk without robbing the founder.';
}
