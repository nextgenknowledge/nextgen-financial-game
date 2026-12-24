/**
 * Gilt Desk (London): you deal in government bonds. Clients sell you theirs or buy yours, and you earn a
 * little on each trade; what you end up holding sits on a balance beam. Bonds you own go on the right,
 * bonds you owe on the left, and how far out they sit is their duration, so amount times distance is
 * exactly how much money a change in rates makes or loses. Level the beam before the Bank speaks and
 * the two sides cancel, whichever way rates go. Lean, and you are gambling.
 *
 * Tools: choose clients, let one client's trade cancel another's, or trade with other dealers for a cost.
 * Advanced adds a clock, badly priced trades, a headline that hints at the move, a risk limit and, higher
 * up, long and short rates moving apart. Scored on how level the beam was, not on where rates went.
 * Pure model (tests/sims/giltDesk.test.ts). Amounts in £M, money in £k, `moment` in £M x years.
 */
import type { Rng } from '../rng';

export type Level = 'entry' | 'advanced';
export type Term = 2 | 10 | 30;
export const TERMS_: Term[] = [2, 10, 30];
/** Years of duration: how far out on the beam each bond sits. */
export const DUR: Record<Term, number> = { 2: 2, 10: 8, 30: 16 };
/** What one hedge trade buys or sells, £M. */
export const LOT: Record<Term, number> = { 2: 10, 10: 5, 30: 5 };

export interface GiltRank {
  name: string;
  news: string;
  /** Level meetings, over every run, to reach it. */
  at: number;
  meetings: number;
  size: number;
  clients: number;
  clock: number;
  /** Long and short rates can part ways. */
  twist: boolean;
  /** Largest move, in points. */
  shock: number;
}
export const GILT_RANKS: GiltRank[] = [
  { name: 'Junior Dealer', news: 'Three Bank meetings. Keep the beam level when the clock runs out.', at: 0, meetings: 3, size: 1, clients: 6, clock: 38, twist: false, shock: 0.5 },
  { name: 'Gilt Dealer', news: 'Long and short rates can now move apart, so balance like with like.', at: 5, meetings: 3, size: 2, clients: 6, clock: 38, twist: true, shock: 0.5 },
  { name: 'Head Dealer', news: 'More clients, bigger trades and less time.', at: 14, meetings: 3, size: 4, clients: 7, clock: 38, twist: true, shock: 0.5 },
  { name: 'Head of Rates', news: 'Four meetings, and rates can jump three quarters of a point.', at: 30, meetings: 4, size: 8, clients: 7, clock: 36, twist: true, shock: 0.75 },
];
export const giltLevel = (rank: GiltRank, level: Level): GiltRank => (level === 'entry' ? { ...rank, meetings: 3, clients: 4, clock: Infinity, twist: false, shock: 0.5 } : rank);

/** Moment at which the beam touches the floor. */
export const LIMIT = 240;
export const GRACE = 3.5;
export const PATIENCE = 6.5;
/** £k earned from a client, or paid to another dealer, for each £M x year. */
const SPREAD = 0.34;
export const COST = 0.11;
const LEAN = 0.17;
const TWIST = 0.3;

export interface Client {
  id: number;
  who: string;
  /** +1: they sell to you, so you own it. -1: they buy from you, so you owe it. */
  side: 1 | -1;
  term: Term;
  /** Before the rank's size. */
  lots: number;
  /** £k you make on it. */
  earn: number;
  at: number;
  until: number;
  state: 'due' | 'here' | 'yes' | 'no' | 'left';
}
export interface Meeting {
  clients: Client[];
  hint: 1 | -1 | 0;
  headline: string;
  move: number;
  twist: number;
  /** Most that could be earned here with perfect dealing. */
  par: number;
  out: null | { moment: number; level: number; earned: number; hedges: number; owned: number; owed: number; swing: number; score: number; tripped: boolean };
}
export interface Gilt {
  rank: GiltRank;
  entry: boolean;
  edges: string[];
  meetings: Meeting[];
  i: number;
  t: number;
  phase: 'desk' | 'bank' | 'done' | 'over';
  /** Net holding by term, £M before size. */
  held: Record<Term, number>;
  rate: number;
  profit: number;
  earned: number;
  hedges: number;
  over: number;
  tripped: boolean;
  /** Seconds into the Bank's announcement. */
  bank: number;
}
export type GiltEvent = { kind: 'client'; client: Client } | { kind: 'left'; client: Client } | { kind: 'warn' } | { kind: 'trip'; cost: number } | { kind: 'time' } | { kind: 'move' } | { kind: 'result'; m: Meeting };

const SELLERS = ['Thames Pension', 'Albion Insurance', 'Hadrian Fund', 'Royal Oak Savings', 'Bluebell Trust', 'Severn Assurance', 'Marlow Wealth'];
const HEAD: Record<'1' | '-1', string[]> = {
  '1': ['Shop prices rose faster than expected', 'Wages jump again', 'The Bank warns that inflation is stubborn', 'Fuel and food push prices up'],
  '-1': ['Inflation falls more than expected', 'Shops report a very quiet month', 'The Bank says prices are cooling', 'More people are out of work'],
};
const SIZES: Record<Term, number[]> = { 2: [20, 40], 10: [5, 10, 10, 15, 20], 30: [5, 5, 10] };
const EASY: Record<Term, number[]> = { 2: [20, 40], 10: [5, 10, 15], 30: [5, 10] };

export const momentOf = (c: { side: number; term: Term; lots: number }) => c.side * c.lots * DUR[c.term];
export const total = (h: Record<Term, number>) => TERMS_.reduce((s, t) => s + h[t] * DUR[t], 0);
/** Risk once the terms are allowed to part ways. */
export const riskOf = (h: Record<Term, number>, twist: boolean) => Math.abs(total(h)) + (twist ? TWIST * Math.abs(h[30] * DUR[30] - h[2] * DUR[2]) : 0);

function makeMeeting(rank: GiltRank, entry: boolean, r: Rng, n: number): Meeting {
  const names = r.shuffle([...SELLERS]);
  const clients: Client[] = [];
  let run = 0;
  const bad = entry ? (n > 0 ? r.int(1, 3) : -1) : r.int(1, rank.clients - 1);
  for (let i = 0; i < rank.clients; i++) {
    const term = r.pick<Term>(entry && n === 0 ? [10, 30] : [2, 10, 10, 30, 30]);
    const lots = r.pick((entry ? EASY : SIZES)[term]);
    // Mostly random, but nudged back toward level so there is always something to match
    const side: 1 | -1 = Math.abs(run) > 170 ? (run > 0 ? -1 : 1) : r.chance(0.5) ? 1 : -1;
    const m = lots * DUR[term];
    run += side * m;
    const poor = i === bad;
    const earn = Math.round(m * (poor ? (r.chance(0.5) ? -0.05 : -0.24) : SPREAD * r.range(0.75, 1.25)) * rank.size);
    clients.push({ id: i, who: names[i], side, term, lots, earn, at: entry ? 0 : 1.2 + i * ((rank.clock - 11) / rank.clients), until: Infinity, state: 'due' });
  }
  const dir = r.chance(0.5) ? 1 : -1;
  const right = r.chance(0.75);
  const size = r.pick([0.25, 0.25, 0.5, rank.shock]);
  const m: Meeting = { clients, hint: entry ? 0 : (dir as 1 | -1), headline: entry ? 'The Bank decides on interest rates today' : r.pick(HEAD[`${dir as 1 | -1}`]), move: size * (right ? dir : -dir), twist: rank.twist ? r.pick([-1, 1]) * r.range(0.08, 0.18) : 0, par: 0, out: null };
  // Best subset of trades, each leftover hedged away
  for (let mask = 0; mask < 1 << clients.length; mask++) {
    let e = 0;
    let net = 0;
    clients.forEach((c, i) => {
      if (!(mask & (1 << i))) return;
      e += c.earn;
      net += momentOf(c);
    });
    m.par = Math.max(m.par, e - Math.max(0, Math.abs(net) - LIMIT * 0.1) * COST * rank.size);
  }
  return m;
}
const flat = (): Record<Term, number> => ({ 2: 0, 10: 0, 30: 0 });
export function openGilt(rankIndex: number, r: Rng, level: Level, edges: string[] = []): Gilt {
  const entry = level === 'entry';
  const rank = giltLevel(GILT_RANKS[Math.max(0, Math.min(GILT_RANKS.length - 1, rankIndex))], level);
  return { rank, entry, edges, meetings: Array.from({ length: rank.meetings }, (_, i) => makeMeeting(rank, entry, r, i)), i: 0, t: 0, phase: 'desk', held: flat(), rate: 4.25, profit: 0, earned: 0, hedges: 0, over: 0, tripped: false, bank: 0 };
}
export const meeting = (d: Gilt) => d.meetings[d.i];
export const client = (d: Gilt): Client | null => (d.phase === 'desk' ? (meeting(d).clients.find((c) => c.state === 'here') ?? null) : null);
export const nextUp = (d: Gilt): Client | null => (d.phase === 'desk' ? (meeting(d).clients.find((c) => c.state === 'due') ?? null) : null);
export const allServed = (d: Gilt) => meeting(d).clients.every((c) => c.state !== 'due' && c.state !== 'here');
export const lean = (d: Gilt) => total(d.held);
export const after = (d: Gilt, c: Client) => lean(d) + momentOf(c);
/** What a trade is really worth to you now: what it earns, and what it saves or costs in hedging. */
export const worth = (d: Gilt, c: Client) => c.earn + costOf(d) * d.rank.size * (Math.abs(lean(d)) - Math.abs(after(d, c)));

/** 1 when level, 0 when badly tilted. A small lean the way the headline points is allowed. */
export function levelOf(d: Gilt, h: Record<Term, number> = d.held) {
  const k = meeting(d);
  const m = total(h);
  // Rates likely up: owing bonds pays, so a little to the left is fine
  const allowed = k.hint && Math.sign(m) === -k.hint ? LIMIT * LEAN : 0;
  const risk = Math.max(0, riskOf(h, d.rank.twist) - allowed) / LIMIT;
  return Math.max(0, Math.min(1, 1 - (risk - 0.09) / 0.36));
}

export function serve(d: Gilt, yes: boolean) {
  const c = client(d);
  if (!c) return false;
  c.state = yes ? 'yes' : 'no';
  if (yes) {
    d.held[c.term] += c.side * c.lots;
    d.profit += c.earn;
    d.earned += c.earn;
  }
  return true;
}
/** Trade with another dealer: +1 buys a lot, -1 sells one. */
/** What it costs to trade with other dealers, per unit of risk. */
export const costOf = (d: Gilt) => COST * (d.edges.includes('dealer-lines') ? 0.5 : 1);
export function hedge(d: Gilt, term: Term, side: 1 | -1) {
  if (d.phase !== 'desk') return false;
  if (d.entry && term !== 10) return false;
  const cost = Math.round(LOT[term] * DUR[term] * costOf(d) * d.rank.size * 10) / 10;
  d.held[term] += side * LOT[term];
  d.profit -= cost;
  d.hedges += cost;
  return cost;
}
/** Nobody left to serve: call for the announcement. */
export function ready(d: Gilt) {
  if (d.phase !== 'desk' || !allServed(d)) return false;
  toBank(d);
  return true;
}
function toBank(d: Gilt) {
  for (const c of meeting(d).clients) if (c.state === 'due' || c.state === 'here') c.state = 'left';
  d.phase = 'bank';
  d.bank = 0;
}
const wing: Record<Term, number> = { 2: -1, 10: 0, 30: 1 };
/** £k made on each term when the Bank moves. */
export const swingOf = (d: Gilt, term: Term) => (-d.held[term] * DUR[term] * (meeting(d).move + meeting(d).twist * wing[term]) * 10 * d.rank.size);

export const BANK = 5;
export function stepGilt(d: Gilt, dt: number): GiltEvent[] {
  const out: GiltEvent[] = [];
  const k = meeting(d);
  if (d.phase === 'desk') {
    d.t += dt;
    const c = client(d);
    if (c && d.t > c.until) {
      c.state = 'left';
      out.push({ kind: 'left', client: c });
    }
    if (!client(d)) {
      const n = nextUp(d);
      if (n && d.t >= n.at) {
        n.state = 'here';
        n.until = d.entry ? Infinity : d.t + PATIENCE;
        out.push({ kind: 'client', client: n });
      }
    }
    if (!d.entry) {
      const heavy = Math.abs(lean(d)) > LIMIT;
      if (heavy && !d.over) out.push({ kind: 'warn' });
      d.over = heavy ? d.over + dt : 0;
      if (d.over > GRACE) {
        // The risk desk sells everything at a poor price
        const cost = Math.round(Math.abs(lean(d)) * 0.4 * d.rank.size);
        d.profit -= cost;
        d.hedges += cost;
        d.held = flat();
        d.over = 0;
        d.tripped = true;
        out.push({ kind: 'trip', cost });
      }
      if (d.t >= d.rank.clock) {
        toBank(d);
        out.push({ kind: 'time' });
      }
    }
  } else if (d.phase === 'bank') {
    const was = d.bank;
    d.bank += dt;
    if (was < 1.6 && d.bank >= 1.6) {
      d.rate = Math.round((d.rate + k.move) * 100) / 100;
      out.push({ kind: 'move' });
    }
    if (d.bank >= BANK) {
      const parts = TERMS_.map((t) => ({ v: swingOf(d, t), own: d.held[t] > 0 }));
      const swing = parts.reduce((s, p) => s + p.v, 0);
      const level = levelOf(d) * (d.tripped ? 0.5 : 1);
      const net = d.earned - d.hedges;
      const take = k.par > 0 ? Math.max(0, Math.min(1, net / (k.par * 0.92))) : 1;
      k.out = { moment: lean(d), level, earned: d.earned, hedges: d.hedges, owned: parts.reduce((s, p) => s + (p.own ? p.v : 0), 0), owed: parts.reduce((s, p) => s + (p.own ? 0 : p.v), 0), swing, score: 100 * level * (0.35 + 0.65 * take), tripped: d.tripped };
      d.profit += swing;
      d.phase = 'done';
      out.push({ kind: 'result', m: k });
    }
  }
  return out;
}
export function nextMeeting(d: Gilt) {
  if (d.phase !== 'done') return false;
  if (d.i + 1 >= d.meetings.length) d.phase = 'over';
  else Object.assign(d, { i: d.i + 1, t: 0, phase: 'desk', held: flat(), earned: 0, hedges: 0, over: 0, tripped: false, bank: 0 });
  return true;
}
export const met = (d: Gilt) => d.meetings.filter((k) => k.out);
/** How level counts as level: one trade off is not. */
export const STEADY = 0.85;
/** Level, and with real business done: sending everyone away does not count. */
export const isLevel = (k: Meeting) => !!k.out && k.out.level >= STEADY && !k.out.tripped && k.out.earned - k.out.hedges >= k.par * 0.35;
export const levelMeetings = (d: Gilt) => met(d).filter(isLevel).length;
/** Made three times what a careful dealer does: rates went the right way. Always worth a star, lucky or not. */
export const greatRun = (d: Gilt) => met(d).length === d.meetings.length && met(d).reduce((s, k) => s + k.out!.earned - k.out!.hedges + k.out!.swing, 0) >= 3 * d.meetings.reduce((s, k) => s + k.par, 0);
export const giltScore = (d: Gilt) => Math.round(met(d).reduce((s, k) => s + k.out!.score, 0) / d.meetings.length);

/** The next trade on the cheapest way to the least risk, or null when it is fine as it is. */
export function bestHedge(d: Gilt): { term: Term; side: 1 | -1 } | null {
  const span = (term: Term) => (d.entry && term !== 10 ? 0 : 9);
  let best: Record<Term, number> = flat();
  let least = riskOf(d.held, d.rank.twist) - 4;
  for (let a = -span(2); a <= span(2); a++)
    for (let b = -span(10); b <= span(10); b++)
      for (let c = -span(30); c <= span(30); c++) {
        const cost = (Math.abs(a) * 20 + Math.abs(b) * 40 + Math.abs(c) * 80) * 0.02;
        const v = riskOf({ 2: d.held[2] + a * LOT[2], 10: d.held[10] + b * LOT[10], 30: d.held[30] + c * LOT[30] }, d.rank.twist) + cost;
        if (v < least - 1e-9) {
          least = v;
          best = { 2: a, 10: b, 30: c };
        }
      }
  // Longest first: it moves the beam most
  const term = ([30, 10, 2] as Term[]).find((k) => best[k]);
  return term ? { term, side: best[term] > 0 ? 1 : -1 } : null;
}
export function giltTakeaway(d: Gilt) {
  const done = met(d);
  const tilted = done.some((k) => k.out!.level < STEADY);
  const lucky = done.some((k) => k.out!.level < 0.5 && k.out!.swing > 0);
  if (d.entry) return tilted ? 'When interest rates go up, bonds lose value. Bonds that last longer lose the most.' : 'A level beam is safe: when rates move, what you lose on one side you make on the other.';
  if (lucky) return 'You made money on a tilted beam, but that was luck. The same lean would have lost just as much the other way.';
  if (tilted) return 'Risk is amount times duration. A small 30-year holding moves as much as one eight times bigger in 2-year bonds.';
  return d.rank.twist ? 'Balancing long bonds with short ones is only safe if all rates move together. Like with like protects you from both.' : 'Dealers earn the spread and hedge the rest. Matching duration means rates can go either way.';
}
