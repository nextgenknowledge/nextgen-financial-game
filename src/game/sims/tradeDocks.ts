/**
 * Trade Finance Docks (Hong Kong): you run a bank's trade finance desk on the harbour. Each ship
 * carries goods that a seller here has sold to a buyer abroad. The seller wants paying now; the buyer
 * pays when the ship arrives. You bridge the gap, and the whole job is choosing who pays you back:
 *
 * - **Letter of credit:** the buyer's bank does. Safest and cheapest, and only as good as that bank and the papers.
 * - **Buy the invoice (factoring):** the buyer does. You pay 85% up front, so you lose less if they fail.
 * - **Unsecured loan:** the seller does. The biggest fee, with nothing behind it.
 *
 * Buyers pay in their own currency, so the rate can move while the ship is at sea; a forward locks it.
 * Money is in millions of dollars. Pure model (tests/sims/tradeDocks.test.ts); the scene is
 * src/activities/world/DocksScene.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const CAPITAL = 30;
/** Head office closes the desk below this. */
export const FLOOR = 15;
export const BERTHS = 3;
export const CHECK_COST = 0.02;
export const CHECK_TIME = 1.6;
/** What a rival bank pays for a debt you no longer want, as a share of what you put in. */
export const RESALE = 0.88;

export type Method = 'lc' | 'invoice' | 'loan';
export type Grade = 'strong' | 'fair' | 'weak';
export type FeeId = 'low' | 'normal' | 'high';
export type Mood = 'plain' | 'rival' | 'rush';
export type Cur = 'usd' | 'eur' | 'yen' | 'real';

export const METHODS: Record<Method, { name: string; easy: string; payer: string; fee: number; advance: number; loss: number }> = {
  lc: { name: 'Letter of credit', easy: "Bank's promise", payer: "Buyer's bank", fee: 0.04, advance: 1, loss: 1 },
  invoice: { name: 'Buy the invoice', easy: 'Buy the bill', payer: 'Buyer', fee: 0.075, advance: 0.85, loss: 0.6 },
  loan: { name: 'Unsecured loan', easy: 'Simple loan', payer: 'Seller', fee: 0.12, advance: 1, loss: 1 },
};
export const METHOD_IDS: Method[] = ['lc', 'invoice', 'loan'];
export const RISK: Record<Grade, number> = { strong: 0.02, fair: 0.15, weak: 0.35 };
const BANK_RISK = { sound: 0.005, shaky: 0.3 };
/** A seller whose customer does not pay is likelier to miss their own loan. */
const KNOCK_ON = 0.25;

export const FEES: Record<FeeId, { name: string; by: number }> = {
  low: { name: 'Low', by: 0.75 },
  normal: { name: 'Normal', by: 1 },
  high: { name: 'High', by: 1.35 },
};
export const FEE_IDS: FeeId[] = ['low', 'normal', 'high'];
export const YES: Record<Mood, Record<FeeId, number>> = {
  plain: { low: 0.97, normal: 0.88, high: 0.4 },
  rival: { low: 0.9, normal: 0.4, high: 0.1 },
  rush: { low: 1, normal: 0.98, high: 0.88 },
};

export const CURRENCIES: Record<Cur, { name: string; short: string }> = {
  usd: { name: 'US dollars', short: 'Dollar' },
  eur: { name: 'euros', short: 'Euro' },
  yen: { name: 'Japanese yen', short: 'Yen' },
  real: { name: 'Brazilian reais', short: 'Real' },
};
/** Per average voyage: how a rate drifts and swings, what locking it costs, and what carrying the swing is worth to avoid. */
const FX = {
  steady: { drift: 0, swing: 0.018, price: 0.006, dread: 0.001 },
  shaky: { drift: -0.055, swing: 0.05, price: 0.02, dread: 0.015 },
  rumour: { drift: -0.03, swing: 0.03, price: 0.035, dread: 0.12 },
  crash: { drift: -0.6, swing: 0.05, price: 0.12, dread: 0.05 },
};
export type Mode = keyof typeof FX;
const VOYAGE = 14;
/** The most a choice made at sea can count for, as a share of the ship's value. */
const SWAY = 0.08;
const RUMOUR_TIME = 6;
const CRASH_TIME = 5;

export interface DockRank {
  name: string;
  news: string;
  /** Sound deals, over every run, to reach it. */
  at: number;
  ships: number;
  /** Buyers who run into trouble while the ship is at sea. */
  trouble: number;
  /** Sellers with made-up cargo. */
  fakes: number;
  crash: boolean;
  size: number;
}
export const DOCK_RANKS: DockRank[] = [
  { name: 'Trade Clerk', news: 'Choose who pays you back, and lock the rate when a currency is swinging.', at: 0, ships: 10, trouble: 0, fakes: 0, crash: false, size: 1 },
  { name: 'Trade Officer', news: 'Buyers can run into trouble while the ship is at sea. Sell the debt on, or hold your nerve.', at: 10, ships: 11, trouble: 2, fakes: 0, crash: false, size: 1 },
  { name: 'Head of Desk', news: 'Some cargo does not exist, and a currency can crash overnight.', at: 32, ships: 12, trouble: 2, fakes: 2, crash: true, size: 1.1 },
  { name: 'Trade Director', news: 'Bigger ships, so every mistake costs more.', at: 75, ships: 12, trouble: 3, fakes: 2, crash: true, size: 1.35 },
];
export function dockLevel(rank: DockRank, level: Difficulty = 'advanced'): DockRank {
  if (level === 'entry') return { ...rank, ships: 8, trouble: 0, fakes: 0, crash: false, size: 1 };
  return { ...rank, trouble: Math.max(1, rank.trouble), fakes: Math.max(1, rank.fakes) };
}

export interface Ship {
  id: number;
  seller: string;
  buyer: string;
  place: string;
  goods: string;
  value: number;
  cur: Cur;
  sellerGrade: Grade;
  buyerGrade: Grade;
  bank: 'sound' | 'shaky';
  mood: Mood;
  /** The papers have a mistake the buyer's bank would refuse to pay on. */
  flawed: boolean;
  /** There is no cargo. */
  fake: boolean;
  /** Something looks off (not always a fake). */
  odd: string | null;
  checked: boolean;
  /** Seconds left on a check of the papers. */
  checking: number;
  state: 'due' | 'docked' | 'sea' | 'paid' | 'lost' | 'sold' | 'refused' | 'left';
  berth: number;
  /** Seconds spent at the berth, and how long the seller will wait. */
  waited: number;
  patience: number;
  method: Method | null;
  fee: number;
  hedged: boolean;
  /** Exchange rate when you paid the seller, or when you locked it. */
  rate: number;
  t: number;
  voyage: number;
  troubled: boolean;
  /** Expected profit of what you did, and of the best choice. */
  got: number;
  best: number;
  sound: boolean;
  result: number;
}
export interface Dock {
  entry: boolean;
  rank: DockRank;
  r: Rng;
  edges: readonly string[];
  ships: Ship[];
  t: number;
  nextIn: number;
  cash: number;
  checks: number;
  spent: number;
  fx: Record<Cur, { rate: number; mode: Mode; trail: number[] }>;
  /** When the yen starts swinging and the real crashes. */
  turnAt: number;
  crashAt: number;
  crashT: number;
  troubleAt: number[];
  sent: number;
  phase: 'open' | 'over';
  closed: boolean;
}

const SELLERS = ['Lantau Bikes', 'Kowloon Lamp Works', 'Tai Po Toys', 'Jade Kettle Co', 'Pearl Audio', 'Lion Rock Shoes', 'Star Street Watches', 'Repulse Bay Swimwear', 'Mong Kok Mobiles', 'Peak Tea Traders', 'Sai Kung Seafoods', 'Victoria Fans', 'Lucky Cat Homeware', 'Causeway Cameras', 'Aberdeen Tools'];
const BUYERS: [string, string, Cur][] = [
  ['Havel & Roy', 'Rotterdam', 'eur'], ['Maison Corbeau', 'Marseille', 'eur'], ['Nordkai', 'Hamburg', 'eur'], ['Tres Olas', 'Valencia', 'eur'],
  ['Casa Tucano', 'Santos', 'real'], ['Lojas Ipê', 'Rio de Janeiro', 'real'], ['Mercado Azul', 'Salvador', 'real'], ['Rede Onça', 'Recife', 'real'],
  ['Bay & Pine', 'Oakland', 'usd'], ['Gulf Mart', 'Houston', 'usd'], ['Harlow Stores', 'Seattle', 'usd'],
  ['Kitsune Goods', 'Osaka', 'yen'], ['Marufuji', 'Yokohama', 'yen'], ['Tanuki Home', 'Kobe', 'yen'],
];
const GOODS = ['bicycles', 'desk lamps', 'board games', 'kettles', 'headphones', 'running shoes', 'watches', 'swimwear', 'phone cases', 'tea', 'frozen prawns', 'fans', 'plates and bowls', 'cameras', 'power tools'];
const ODD = ['Priced 60% above other sellers', 'The seller opened last month', 'The ship is too small for this much cargo'];

/** What the file says about each of them. */
export const SAYS = {
  buyer: { strong: 'Pays every bill on time', fair: 'Pays about a month late', weak: 'Missed two bills this year' },
  seller: { strong: 'Good profits, little debt', fair: 'Thin profits, some debt', weak: 'Behind on its rent' },
  bank: { sound: 'Large and well known', shaky: 'Small and short of cash' },
  mood: { plain: '', rival: 'Another bank has made an offer too', rush: 'Needs the money by Friday' },
} as const;

/** The mix of jobs in a run: who is good for the money, in every combination that has a different answer. */
type Kind = 'loan' | 'invoice' | 'lc' | 'none';
function kinds(n: number, r: Rng): Kind[] {
  const base: Kind[] = ['invoice', 'lc', 'loan', 'lc', 'none', 'invoice', 'loan', 'lc', 'invoice', 'none', 'lc', 'loan'];
  // The first ship always has a good answer, for the guide
  return [base[0], ...r.shuffle(base.slice(1, n))];
}

export function openDock(rankIndex: number, r: Rng, edges: readonly string[] = [], level: Difficulty = 'advanced'): Dock {
  const entry = level === 'entry';
  const rank = dockLevel(DOCK_RANKS[rankIndex], level);
  const sellers = r.shuffle(SELLERS.map((s, i) => [s, GOODS[i]] as const));
  const pool = BUYERS.filter((b) => !entry || b[2] !== 'yen');
  const buyers = r.shuffle(pool);
  const list = kinds(rank.ships, r);
  // Export contacts: up to three of the sellers are businesses you know are sound
  let known = edges.includes('tenant-list') ? 3 : 0;
  const ships = list.map((kind, id): Ship => {
    const [seller, goods] = sellers[id % sellers.length];
    const [buyer, place, cur] = buyers[id % buyers.length];
    let sellerGrade: Grade = kind === 'loan' ? 'strong' : r.chance(0.5) ? 'fair' : 'weak';
    if (known && kind !== 'loan' && id > 0) {
      sellerGrade = 'strong';
      known--;
    }
    return {
      id, seller, goods, buyer, place, cur,
      value: Math.round(r.range(4, 8) * rank.size * 2) / 2,
      sellerGrade,
      buyerGrade: kind === 'invoice' ? 'strong' : kind === 'loan' ? (r.chance(0.5) ? 'strong' : 'fair') : kind === 'none' || r.chance(0.5) ? 'weak' : 'fair',
      bank: kind === 'none' || (kind === 'loan' && r.chance(0.4)) ? 'shaky' : 'sound',
      mood: entry || !id ? 'plain' : r.pick(['plain', 'plain', 'rival', 'rush']),
      flawed: !entry && r.chance(0.35), fake: false, odd: null, checked: false, checking: 0,
      state: 'due', berth: 0, waited: 0, patience: entry ? Infinity : 30,
      method: null, fee: 0, hedged: false, rate: 1, t: 0, voyage: r.range(entry ? 9 : 11, entry ? 11 : 17),
      troubled: false, got: 0, best: 0, sound: false, result: 0,
    };
  });
  // Fakes look like good business; one honest seller looks odd too
  if (rank.fakes) {
    const good = r.shuffle(ships.filter((s) => s.id > 1 && (s.sellerGrade === 'strong' || s.buyerGrade === 'strong')));
    good.slice(0, rank.fakes + 1).forEach((s, i) => {
      s.odd = ODD[i % ODD.length];
      s.fake = i < rank.fakes;
    });
  }
  const span = rank.ships * 7;
  return {
    entry, rank, r, edges, ships, t: 0, nextIn: 0, cash: CAPITAL, checks: entry ? 0 : 6, spent: 0,
    fx: { usd: { rate: 1, mode: 'steady', trail: [1] }, eur: { rate: 1, mode: 'steady', trail: [1] }, yen: { rate: 1, mode: 'steady', trail: [1] }, real: { rate: 1, mode: 'shaky', trail: [1] } },
    turnAt: entry ? Infinity : span * 0.45, crashAt: rank.crash ? span * 0.65 : Infinity, crashT: 0,
    troubleAt: Array.from({ length: rank.trouble }, (_, i) => Math.round(((i + 1) * rank.ships) / (rank.trouble + 1))),
    sent: 0, phase: 'open', closed: false,
  };
}

/* ───────── What a deal is worth ───────── */

export const feeOf = (d: Dock, m: Method, f: FeeId = 'normal') => METHODS[m].fee * FEES[f].by * (d.edges.includes('audited-books') ? 1.1 : 1) * (d.edges.includes('card-network') ? 1.05 : 1);
export const advanceOf = (s: Ship, m: Method) => s.value * METHODS[m].advance;
export const foreign = (s: Ship) => s.cur !== 'usd';
export const hedgePrice = (d: Dock, s: Ship) => (foreign(s) ? s.value * FX[d.fx[s.cur].mode].price : 0);
export const swinging = (d: Dock, c: Cur) => c !== 'usd' && d.fx[c].mode !== 'steady';

/** The chance whoever owes you does not pay. */
export function riskOf(d: Dock, s: Ship, m: Method, fixed = s.checked): number {
  if (s.fake) return 1;
  const b = s.troubled ? 0.6 : RISK[s.buyerGrade];
  if (m === 'invoice') return b;
  if (m === 'loan') return Math.min(1, RISK[s.sellerGrade] + (d.entry ? 0 : KNOCK_ON * b));
  // With a mistake in the papers the bank walks away, and only the buyer is left
  return s.flawed && !fixed ? Math.min(1, b + 0.05) : BANK_RISK[s.bank];
}
const lossOf = (s: Ship, m: Method) => (s.fake ? METHODS[m].advance : METHODS[m].loss);
const fxWorth = (d: Dock, s: Ship, hedged: boolean, share = 1) => {
  if (!foreign(s)) return 0;
  const f = FX[d.fx[s.cur].mode];
  return hedged ? -f.price : share * (Math.max(-0.2, f.drift) - f.dread);
};
/** Expected profit if the seller agrees. */
export function worth(d: Dock, s: Ship, m: Method, f: FeeId, hedged: boolean, fixed = s.checked): number {
  const p = riskOf(d, s, m, fixed);
  return s.value * ((1 - p) * (feeOf(d, m, f) + fxWorth(d, s, hedged)) - p * lossOf(s, m));
}
export const yesOf = (d: Dock, s: Ship, f: FeeId) => (d.entry ? 1 : YES[s.mood][f]);
/** The best choice for a ship, or null to turn it down. */
export function bestFor(d: Dock, s: Ship): { m: Method; f: FeeId; hedged: boolean; ev: number } | null {
  let top: { m: Method; f: FeeId; hedged: boolean; ev: number } | null = null;
  for (const m of METHOD_IDS)
    for (const f of d.entry ? (['normal'] as FeeId[]) : FEE_IDS)
      for (const hedged of foreign(s) ? [false, true] : [false]) {
        const ev = yesOf(d, s, f) * worth(d, s, m, f, hedged, true);
        if (ev > (top?.ev ?? 0.02)) top = { m, f, hedged, ev };
      }
  return top;
}

/** How far a currency has moved over the past half minute. */
export const moved = (d: Dock, c: Cur) => d.fx[c].rate / d.fx[c].trail[0] - 1;
/** "Harlow Stores' bank". */
export const of = (name: string) => `${name}${name.endsWith('s') ? "'" : "'s"}`;

/* ───────── Moves ───────── */

export const docked = (d: Dock) => d.ships.filter((s) => s.state === 'docked');
export const atSea = (d: Dock) => d.ships.filter((s) => s.state === 'sea');
export const atSeaMoney = (d: Dock) => atSea(d).reduce((a, s) => a + advanceOf(s, s.method!), 0);
export const profit = (d: Dock) => d.ships.reduce((a, s) => a + s.result, 0) - d.spent;
const isOpen = (d: Dock, s: Ship | undefined): s is Ship => d.phase === 'open' && s?.state === 'docked';

/** Pay to have a ship's papers checked: mistakes are put right and made-up cargo comes to light. */
export function check(d: Dock, id: number): boolean {
  const s = d.ships[id];
  if (!isOpen(d, s) || s.checked || s.checking > 0 || !d.checks) return false;
  d.checks--;
  d.cash -= CHECK_COST;
  d.spent += CHECK_COST;
  s.checking = CHECK_TIME;
  return true;
}
export type Sent = 'sent' | 'refused' | 'short' | null;
export function finance(d: Dock, id: number, m: Method, f: FeeId, hedged: boolean): Sent {
  const s = d.ships[id];
  if (!isOpen(d, s) || s.checking > 0) return null;
  const lock = hedged && foreign(s);
  if (d.cash < advanceOf(s, m)) return 'short';
  const top = bestFor(d, s);
  const ev = worth(d, s, m, f, lock);
  s.best = top?.ev ?? 0;
  s.got = yesOf(d, s, f) * ev;
  s.sound = !!top && s.got >= top.ev * 0.55;
  if (!d.r.chance(yesOf(d, s, f))) {
    s.state = 'refused';
    return 'refused';
  }
  s.state = 'sea';
  s.method = m;
  s.fee = feeOf(d, m, f) * s.value - (lock ? hedgePrice(d, s) : 0);
  s.hedged = lock;
  s.rate = d.fx[s.cur].rate;
  d.cash -= advanceOf(s, m);
  d.sent++;
  return 'sent';
}
export function decline(d: Dock, id: number): boolean {
  const s = d.ships[id];
  if (!isOpen(d, s)) return false;
  leave(d, s, 'refused');
  return true;
}
function leave(d: Dock, s: Ship, how: 'refused' | 'left') {
  const top = bestFor(d, s);
  s.best = top?.ev ?? 0;
  s.got = 0;
  s.sound = !top;
  s.state = how;
}
/** Lock the rate of a ship already at sea, at today's rate and today's price. */
export function lockRate(d: Dock, id: number): boolean {
  const s = d.ships[id];
  if (s?.state !== 'sea' || s.hedged || !foreign(s)) return false;
  const left = 1 - s.t / s.voyage;
  s.got += s.value * Math.max(-SWAY, Math.min(SWAY, fxWorth(d, s, true) - fxWorth(d, s, false, left)));
  // Whatever the rate has done so far is yours; from here it stands still
  s.fee += s.value * (d.fx[s.cur].rate / s.rate - 1) - hedgePrice(d, s);
  s.hedged = true;
  return true;
}
/** Sell a debt at sea to a rival bank, for less than you put in. */
export function sellDebt(d: Dock, id: number): number | null {
  const s = d.ships[id];
  if (s?.state !== 'sea') return null;
  const put = advanceOf(s, s.method!);
  s.result = put * (RESALE - 1);
  const gain = saleGain(d, s);
  s.got += gain;
  s.sound = gain > 0;
  s.state = 'sold';
  d.cash += put * RESALE;
  return s.result;
}
/** How much better selling a debt is than holding it. Capped, so one ship cannot decide a whole run. */
function saleGain(d: Dock, s: Ship): number {
  const gain = advanceOf(s, s.method!) * (RESALE - 1) - worth(d, s, s.method!, 'normal', s.hedged);
  return Math.max(-1, Math.min(1, gain / (s.value * SWAY))) * s.value * SWAY;
}
/** Whether selling beats holding on, for a debt whose buyer is in trouble. */
export const shouldSell = (d: Dock, s: Ship) => saleGain(d, s) > 0;

export type DockEvent =
  | { kind: 'dock' | 'left' | 'paid' | 'lost' | 'trouble' | 'checked'; id: number }
  | { kind: 'swing' | 'rumour' | 'crash' | 'calm'; cur: Cur }
  | { kind: 'over' };

export function stepDock(d: Dock, dt: number): DockEvent[] {
  const out: DockEvent[] = [];
  if (d.phase === 'over') return out;
  d.t += dt;
  // Exchange rates
  for (const c of ['eur', 'yen', 'real'] as const) {
    const f = d.fx[c];
    const k = FX[f.mode];
    f.rate = Math.max(0.4, f.rate * (1 + (k.drift * dt) / VOYAGE + k.swing * Math.sqrt(dt / VOYAGE) * d.r.normal()));
    if (Math.floor(d.t * 2) !== Math.floor((d.t - dt) * 2)) {
      f.trail.push(f.rate);
      if (f.trail.length > 60) f.trail.shift();
    }
  }
  if (d.t >= d.turnAt && d.fx.yen.mode === 'steady') {
    d.fx.yen.mode = 'shaky';
    out.push({ kind: 'swing', cur: 'yen' });
  }
  if (d.t >= d.crashAt) {
    if (!d.crashT) {
      d.fx.real.mode = 'rumour';
      out.push({ kind: 'rumour', cur: 'real' });
    }
    const was = d.crashT;
    d.crashT += dt;
    if (was < RUMOUR_TIME && d.crashT >= RUMOUR_TIME) {
      d.fx.real.mode = 'crash';
      out.push({ kind: 'crash', cur: 'real' });
    }
    if (d.crashT >= RUMOUR_TIME + CRASH_TIME) {
      d.fx.real.mode = 'shaky';
      d.crashAt = Infinity;
      out.push({ kind: 'calm', cur: 'real' });
    }
  }
  // The dock
  for (const s of docked(d)) {
    if (s.checking > 0) {
      s.checking -= dt;
      if (s.checking <= 0) {
        s.checking = 0;
        s.checked = true;
        out.push({ kind: 'checked', id: s.id });
      }
      continue;
    }
    s.waited += dt;
    if (s.waited > s.patience) {
      leave(d, s, 'left');
      out.push({ kind: 'left', id: s.id });
    }
  }
  d.nextIn -= dt;
  const next = d.ships.find((s) => s.state === 'due');
  const used = docked(d).map((s) => s.berth);
  if (next && d.nextIn <= 0 && used.length < (d.entry ? 1 : BERTHS)) {
    next.state = 'docked';
    next.berth = [0, 1, 2].find((b) => !used.includes(b))!;
    d.nextIn = d.entry ? 0 : 6.5;
    out.push({ kind: 'dock', id: next.id });
  }
  // Entry leaves a gap after each decision to watch the ship go
  if (d.entry && used.length) d.nextIn = 5;
  // Trouble finds a buyer whose ship is on its way
  if (d.troubleAt.length && d.sent >= d.troubleAt[0]) {
    const s = atSea(d).find((k) => !k.troubled && !k.fake && k.t / k.voyage > 0.12 && k.t / k.voyage < 0.45);
    if (s) {
      d.troubleAt.shift();
      s.troubled = true;
      // Doing nothing is a choice too; sellDebt settles it if you act
      const gain = saleGain(d, s);
      if (gain > 0) {
        s.best += gain;
        s.sound = false;
      }
      out.push({ kind: 'trouble', id: s.id });
    }
  }
  // At sea
  for (const s of atSea(d)) {
    s.t += dt;
    if (s.t < s.voyage) continue;
    const put = advanceOf(s, s.method!);
    if (d.r.chance(riskOf(d, s, s.method!))) {
      s.result = -s.value * lossOf(s, s.method!);
      s.state = 'lost';
      d.cash += put + s.result;
    } else {
      s.result = s.fee + (s.hedged ? 0 : s.value * (d.fx[s.cur].rate / s.rate - 1));
      s.state = 'paid';
      d.cash += put + s.result;
    }
    out.push({ kind: s.state as 'paid' | 'lost', id: s.id });
  }
  if (CAPITAL + profit(d) < FLOOR) {
    d.closed = true;
    finish(d, out);
  } else if (!d.ships.some((s) => s.state === 'due' || s.state === 'docked' || s.state === 'sea')) finish(d, out);
  return out;
}
function finish(d: Dock, out: DockEvent[]) {
  d.phase = 'over';
  out.push({ kind: 'over' });
}

/* ───────── The result ───────── */

const decided = (d: Dock) => d.ships.filter((s) => !['due', 'docked'].includes(s.state));
export const soundDeals = (d: Dock) => decided(d).filter((s) => s.sound).length;
/** Made as much as the best choices expect. Always worth a star, lucky or not. */
export function greatRun(d: Dock): boolean {
  const best = d.ships.reduce((a, s) => a + s.best, 0);
  const done = !d.ships.some((s) => ['due', 'docked', 'sea'].includes(s.state));
  return done && !d.closed && best > 0 && profit(d) >= best;
}
/** Half on how many decisions were sound, half on their expected profit against the best choices. Luck does not count. */
export function dockScore(d: Dock): number {
  if (!d.sent) return 0;
  const best = d.ships.reduce((a, s) => a + (s.state === 'due' || s.state === 'docked' ? bestFor(d, s)?.ev ?? 0 : s.best), 0);
  // Capped like choices made at sea: one bad ship costs you, but cannot wipe out a run of good ones
  const got = d.ships.reduce((a, s) => a + Math.max(s.got, -s.value * SWAY), 0) - d.spent;
  const value = Math.max(-0.5, Math.min(1, got / Math.max(0.1, best * 0.9)));
  return Math.max(0, Math.min(100, Math.round(((soundDeals(d) / d.ships.length) * 0.5 + value * 0.5) * 102)));
}
export function dockTakeaway(d: Dock): string {
  const bad = d.ships.filter((s) => s.state === 'lost').sort((a, b) => a.result - b.result)[0];
  const e = d.entry;
  if (bad?.fake) return `${bad.seller} had no cargo at all: the papers were made up. Trade fraud often shows in small things, like a price far above everyone else's, so check the papers before you pay.`;
  if (bad?.method === 'lc' && bad.flawed && !bad.checked) return "A letter of credit only pays if the papers match it exactly. One mistake lets the buyer's bank refuse, and you are left relying on the buyer.";
  if (bad && !bad.sound) return { loan: `A loan to the seller has nothing behind it. ${bad.seller} could not pay, so all of it was gone. Save loans for sellers with ${e ? 'a green light' : 'strong finances'}.`, invoice: `When you buy ${e ? 'a bill' : 'an invoice'}, the buyer pays you back. ${bad.buyer} did not. Only do it when the buyer pays on time.`, lc: `The promise is only as good as the bank that makes it. ${of(bad.buyer)} bank could not pay.` }[bad.method!];
  const fx = d.ships.filter((s) => s.state === 'paid' && !s.hedged && s.result < 0).sort((a, b) => a.result - b.result)[0];
  if (fx) return `${fx.buyer} paid in full, and you still lost money, because the ${CURRENCIES[fx.cur].short.toLowerCase()} fell while the ship was at sea. Locking the rate costs a little and takes that risk away.`;
  if (bad) return `${bad.method === 'loan' ? bad.seller : bad.buyer} was a good risk that went wrong. That happens now and then, which is why banks spread their money over many ships.`;
  return e ? "Before you lend, ask who pays you back: the seller, the buyer or the buyer's bank. Then pick the one you trust." : "Trade finance is choosing whose promise you hold. The safer the promise, the smaller the fee: a bank's, then a good buyer's, then the seller's own.";
}
