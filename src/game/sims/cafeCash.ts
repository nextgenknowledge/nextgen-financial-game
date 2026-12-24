/**
 * Corner Café Cash Flow: twelve weeks behind the till. The café makes a profit, but the money comes in
 * and goes out at different times, and a business closes when it runs out of cash, not of profit.
 *
 * Sales trickle in all week. Bills and catering money are `Flow`s with a due week. Offers ask the real
 * question: is it worth doing, and can the tank carry it until the money arrives? Tools: borrow, pay a
 * supplier later, collect an invoice early, ask for half up front. All amounts are dollars.
 */
import type { Rng } from '../rng';

export type Level = 'entry' | 'advanced';
export interface CafeRank {
  name: string;
  news: string;
  at: number;
  offers: number;
  /** Bigger jobs and bills. */
  size: number;
  /** Interest a week on the credit line. */
  rate: number;
  shocks: number;
}
export const CAFE_RANKS: CafeRank[] = [
  { name: 'New Owner', news: 'Watch the bills coming down the pipe, and keep the tank from running dry.', at: 0, offers: 7, size: 1, rate: 0.01, shocks: 1 },
  { name: 'Café Manager', news: 'Two surprises a run now: things break, and streets get dug up.', at: 10, offers: 7, size: 1.05, rate: 0.01, shocks: 2 },
  { name: 'Café Boss', news: 'The bank charges 1.5% a week on your credit line, and there is more work on offer.', at: 32, offers: 8, size: 1.1, rate: 0.015, shocks: 2 },
  { name: 'Coffee Tycoon', news: 'Everything is bigger, so gaps in your cash are too.', at: 75, offers: 8, size: 1.35, rate: 0.015, shocks: 3 },
];
export const cafeLevel = (rank: CafeRank, level: Level): CafeRank => (level === 'entry' ? { ...rank, offers: 6, shocks: 1, size: Math.min(rank.size, 1.1), rate: 0.01 } : rank);

export const START = 6200;
export const STEP = 1000;
/** What a supplier adds for waiting, and what a client takes off for paying now. */
export const LATER = { fee: 0.05, weeks: 2 };
export const EARLY = 0.04;
/** The bank covers a bill you cannot pay, at a price. */
export const RESCUE = 0.15;
export const LEASE = 1.2;
const SALES = 5400;

export type Kind = 'catering' | 'supplier' | 'payroll' | 'rent' | 'tax' | 'repair' | 'costs' | 'machine' | 'lease' | 'stock';
export const BENDS: Kind[] = ['supplier', 'repair', 'costs'];
export type Grade = 'prompt' | 'slow' | 'shaky';
/** What people say about a client, and the odds behind it. */
export const GRADES: Record<Grade, { says: string; keeps: number; yes: number }> = {
  prompt: { says: 'Always pays on the day', keeps: 1, yes: 0.85 },
  slow: { says: 'Pays in full, often three weeks late', keeps: 1, yes: 0.7 },
  shaky: { says: 'Owes other cafés money', keeps: 0.8, yes: 0.4 },
};
const LATE = { chance: 0.6, weeks: 3 };
const SHORT = 0.4;

export interface Flow {
  id: number;
  dir: 'in' | 'out';
  kind: Kind;
  label: string;
  amount: number;
  /** Week it is due. */
  at: number;
  done: boolean;
  /** Already put off or brought forward. */
  moved: boolean;
  grade?: Grade;
  /** Hidden until it is due: this client will be late, or pay half. */
  hidden?: 'late' | 'short' | null;
  /** An everyday bill for a week still to come: nothing owed yet. */
  base: boolean;
}
export type Choice = 'take' | 'half' | 'lease' | 'pass';
export interface Offer {
  id: number;
  kind: 'job' | 'machine' | 'stock';
  title: string;
  who: string;
  /** Job: money in. Machine and stock: the price now. */
  amount: number;
  /** Job: food and staff, due a week later. Stock: what those supplies would cost bought weekly. */
  cost: number;
  payIn: number;
  grade: Grade;
  at: number;
  state: 'due' | 'open' | 'done';
  picked: Choice | null;
  sound: boolean;
}
export interface Shock {
  at: number;
  kind: 'repair' | 'roadworks' | 'festival';
  told: boolean;
}
export interface Cafe {
  entry: boolean;
  rank: CafeRank;
  weeks: number;
  /** Real seconds in a week. */
  pace: number;
  t: number;
  cash: number;
  loan: number;
  limit: number;
  edges: string[];
  flows: Flow[];
  offers: Offer[];
  shocks: Shock[];
  /** Weeks when sales run high or low, once announced. */
  swings: { from: number; to: number; by: number }[];
  /** Profit so far, counted when it is earned rather than when it is paid. */
  profit: number;
  /** Things the café now owns: a machine, a storeroom of beans. */
  asset: number;
  /** Everyday costs spread over the weeks. */
  weekly: number;
  /** Profit from decisions with the luck taken out, and the best that could be had. */
  ev: number;
  par: number;
  strikes: number;
  maxStrikes: number;
  phase: 'open' | 'over';
  closed: boolean;
  rng: Rng;
}
export type CafeEvent =
  | { kind: 'in' | 'out' | 'late' | 'short'; flow: Flow; amount: number }
  | { kind: 'missed'; flow: Flow; amount: number; gap: number }
  | { kind: 'offer' | 'expired'; offer: Offer }
  | { kind: 'news'; shock: Shock }
  | { kind: 'over' };

const JOBS: [string, string][] = [
  ['Office breakfasts', 'Harbor Law'],
  ['Wedding dessert table', 'Rosa and Theo'],
  ['Film crew lunches', 'Bluebird Pictures'],
  ['Charity gala coffee', 'Parkside Trust'],
  ['Conference pastries', 'Northgate Events'],
  ['School fair stall', 'Maple Street School'],
  ['Gallery opening', 'The Frame Room'],
  ['Marathon snack bags', 'City Runners'],
];
const SHAKY: [string, string][] = [
  ['Pop-up brunch', 'Glitter Nights'],
  ['Launch party', 'Hoverly'],
  ['Festival coffee bar', 'Big Tent Events'],
];
const round = (n: number, to = 100) => Math.round(n / to) * to;

export function openCafe(rankIndex: number, r: Rng, level: Level, edges: string[] = []): Cafe {
  const rank = cafeLevel(CAFE_RANKS[rankIndex], level);
  const entry = level === 'entry';
  const weeks = entry ? 10 : 12;
  const d: Cafe = {
    entry, rank, weeks, pace: entry ? 8 : 7, t: 0, cash: START, loan: 0, limit: edges.includes('bankers-word') ? 7000 : 5000, edges, flows: [], offers: [], shocks: [], swings: [],
    profit: 0, asset: 0, weekly: 0, ev: 0, par: 0, strikes: 0, maxStrikes: entry ? 3 : 2, phase: 'open', closed: false, rng: r,
  };
  const bill = (kind: Kind, label: string, amount: number, at: number) => add(d, { dir: 'out', kind, label, amount, at, base: true });
  // The café carries on past the last week, so late decisions still have a future to be judged on
  const end = weeks + 7;
  for (let w = 0; w < end; w++) bill('supplier', 'Beans and milk', 1500, w + 0.35);
  for (let w = 1.7; w < end; w += 2) bill('payroll', 'Staff wages', 4000, w);
  for (let w = 1.1; w < end; w += 4) bill('rent', 'Rent', 4600, w);
  bill('tax', 'Sales tax', 2600, 6.6);
  d.weekly = d.flows.filter((f) => f.at < weeks).reduce((s, f) => s + f.amount, 0) / weeks;

  // The first job is always a good one, for the guide. Then a mix, with one that is tempting and too big
  const kinds = entry ? ['big', 'shaky', 'machine', 'job', 'stock'] : ['big', 'shaky', 'machine', 'slow', 'stock', 'job', 'slow'];
  const order = ['job', ...r.shuffle(kinds.slice(0, rank.offers - 1))];
  // The machine breaks before the big job turns up: the other way round, a sound yes could still sink you
  const [m, g] = [order.indexOf('machine'), order.indexOf('big')];
  if (m > g && g > 0) [order[m], order[g]] = [order[g], order[m]];
  const jobs = r.shuffle([...JOBS]);
  const bad = r.shuffle([...SHAKY]);
  const gap = (weeks - 2.2) / (order.length - 1);
  order.forEach((k, i) => {
    const o: Offer = { id: i, kind: 'job', title: '', who: '', amount: 0, cost: 0, payIn: 0, grade: 'prompt', at: 0.5 + i * gap, state: 'due', picked: null, sound: false };
    if (k === 'machine') Object.assign(o, { kind: 'machine', title: 'The espresso machine died', who: 'Bella Machines', amount: round(r.range(4600, 5800) * rank.size) });
    else if (k === 'stock') {
      const cost = 6000;
      Object.assign(o, { kind: 'stock', title: 'Four weeks of beans, 20% off', who: 'Red Kettle Roasters', amount: cost * 0.8, cost });
    } else {
      const [title, who] = k === 'shaky' ? bad.pop()! : jobs.pop()!;
      const cost = i ? round((k === 'big' ? r.range(7600, 9000) : r.range(2400, 3600)) * rank.size) : round(r.range(2300, 2700));
      const margin = k === 'shaky' ? r.range(0.1, 0.18) : k === 'big' ? r.range(0.4, 0.5) : r.range(0.3, 0.42);
      Object.assign(o, { title, who, cost, amount: round(cost * (1 + margin)), payIn: k === 'big' ? 6 : r.int(3, 5), grade: k === 'shaky' ? 'shaky' : k === 'slow' ? 'slow' : 'prompt' });
    }
    d.offers.push(o);
  });
  const kindsOf = r.shuffle(['repair', 'roadworks', 'festival'] as Shock['kind'][]);
  // A repair or roadworks always turns up first: good news alone is not a test
  if (kindsOf[0] === 'festival') kindsOf.push(kindsOf.shift()!);
  for (let i = 0; i < rank.shocks; i++) d.shocks.push({ kind: kindsOf[i], at: 2.4 + i * 2.6 + r.next(), told: false });
  return d;
}
function add(d: Cafe, f: Partial<Flow> & Pick<Flow, 'dir' | 'kind' | 'label' | 'amount' | 'at'>): Flow {
  const flow: Flow = { id: d.flows.length ? d.flows[d.flows.length - 1].id + 1 : 0, done: false, moved: false, base: false, ...f };
  d.flows.push(flow);
  return flow;
}

/* ───────── Reading the books ───────── */

export const salesAt = (d: Cafe, t: number) => SALES * d.swings.reduce((k, s) => (t >= s.from && t < s.to ? k * s.by : k), 1);
export const pending = (d: Cafe) => d.flows.filter((f) => !f.done).sort((a, b) => a.at - b.at);
export const owed = (d: Cafe) => d.flows.filter((f) => !f.done && f.dir === 'in').reduce((s, f) => s + f.amount, 0);
export const room = (d: Cafe) => Math.max(0, d.limit - d.loan);
export const openOffer = (d: Cafe) => d.offers.find((o) => o.state === 'open') ?? null;
/** What the café has gained since the first week: cash, what is owed both ways, and things bought. */
export const gained = (d: Cafe) => d.cash - d.loan + d.asset - START + d.flows.filter((f) => !f.done && !f.base).reduce((s, f) => s + (f.dir === 'in' ? f.amount : -f.amount), 0);

interface Plan {
  /** Flows this choice adds. */
  flows: (Partial<Flow> & Pick<Flow, 'dir' | 'kind' | 'label' | 'amount' | 'at'>)[];
  /** Supplier bills it cancels. */
  drops: number[];
  /** Expected profit. */
  value: number;
}
export const choicesOf = (d: Cafe, o: Offer): Choice[] => (o.kind === 'machine' ? ['take', 'lease'] : o.kind === 'stock' ? ['take', 'pass'] : d.entry ? ['take', 'pass'] : ['take', 'half', 'pass']);

export function plan(d: Cafe, o: Offer, c: Choice): Plan {
  if (c === 'pass') return { flows: [], drops: [], value: 0 };
  const t = d.t;
  if (o.kind === 'machine') {
    if (c === 'take') return { flows: [{ dir: 'out', kind: 'machine', label: 'New machine', amount: o.amount, at: t + 1 }], drops: [], value: 0 };
    const part = (o.amount * LEASE) / 4;
    return { flows: [0, 1, 2, 3].map((i) => ({ dir: 'out' as const, kind: 'lease' as const, label: 'Machine payment', amount: part, at: t + 0.5 + i * 2 })), drops: [], value: -o.amount * (LEASE - 1) };
  }
  if (o.kind === 'stock') {
    const drops = pending(d).filter((f) => f.kind === 'supplier' && f.base).slice(0, 4).map((f) => f.id);
    return { flows: [{ dir: 'out', kind: 'stock', label: 'Bulk beans', amount: o.amount, at: t + 1 }], drops, value: o.cost - o.amount };
  }
  const costs = { dir: 'out' as const, kind: 'costs' as const, label: `${o.who}: food, staff`, amount: o.cost, at: t + 1 };
  const g = GRADES[o.grade];
  const pay = (amount: number, at: number) => ({ dir: 'in' as const, kind: 'catering' as const, label: o.who, amount, at, grade: o.grade });
  if (c === 'half') {
    // Money already in the tank cannot be lost
    const risk = 1 - (1 - g.keeps) / 2;
    return { flows: [costs, { ...pay(o.amount / 2, t + 0.4), grade: 'prompt' }, pay(o.amount / 2, t + o.payIn)], drops: [], value: g.yes * (o.amount * risk - o.cost) };
  }
  return { flows: [costs, pay(o.amount, t + o.payIn)], drops: [], value: o.amount * g.keeps - o.cost };
}

/**
 * Cash over the coming weeks if nothing else changes, a point every tenth of a week. `careful` allows
 * for clients who often pay late; the chart on screen does not.
 */
export function forecast(d: Cafe, with_: Plan | null = null, ahead = 6, careful = false): number[] {
  const flows = [...d.flows.filter((f) => !f.done && !with_?.drops.includes(f.id)), ...(with_?.flows ?? [])]
    .map((f) => ({ at: f.at + (careful && f.grade === 'slow' && f.dir === 'in' && !f.moved ? LATE.weeks : 0), v: f.dir === 'in' ? f.amount : -f.amount }))
    .sort((a, b) => a.at - b.at);
  const out = [d.cash];
  let cash = d.cash;
  let i = 0;
  for (let n = 1; n <= ahead * 10; n++) {
    const t = d.t + n / 10;
    const flow = salesAt(d, t - 0.05) - d.loan * d.rank.rate;
    const end = cash + flow / 10;
    // A bill can land hours before the money that would have covered it, so keep the lowest moment
    let paid = 0;
    let low = Infinity;
    for (; i < flows.length && flows[i].at <= t; i++) {
      paid += flows[i].v;
      low = Math.min(low, cash + flow * Math.max(0, flows[i].at - (t - 0.1)) + paid);
    }
    cash = end + paid;
    out.push(Math.min(cash, low));
  }
  return out;
}
/** Kept back for a broken fridge. */
export const reserve = (d: Cafe) => (d.entry ? 2200 : 1000);
/** Can the tank and the credit line carry it, with a little to spare? */
export const carries = (d: Cafe, o: Offer, c: Choice) => Math.min(...forecast(d, plan(d, o, c), 7, true)) >= reserve(d) - room(d);
/** The best answer to an offer, going by what the player can see. */
export function bestChoice(d: Cafe, o: Offer): Choice {
  const list = choicesOf(d, o).filter((c) => carries(d, o, c) || c === 'pass');
  if (!list.length) return 'lease';
  return list.reduce((a, b) => (plan(d, o, b).value > plan(d, o, a).value ? b : a));
}
/** Any choice close to the best one that the tank can carry. */
export function soundChoice(d: Cafe, o: Offer, c: Choice): boolean {
  const top = bestChoice(d, o);
  if (c === top) return true;
  if (c === 'pass' || !carries(d, o, c)) return false;
  return plan(d, o, c).value > 0 && plan(d, o, c).value >= plan(d, o, top).value * 0.6;
}

/* ───────── Moves ───────── */

/** Answer the open offer. 'refused' when a client will not pay half up front and walks away. */
export function answer(d: Cafe, c: Choice): 'done' | 'refused' | null {
  const o = openOffer(d);
  if (!o || !choicesOf(d, o).includes(c)) return null;
  const p = plan(d, o, c);
  o.sound = soundChoice(d, o, c);
  d.par += Math.max(o.kind === 'machine' ? -Infinity : 0, plan(d, o, bestChoice(d, o)).value);
  d.ev += p.value;
  o.state = 'done';
  o.picked = c;
  if (c === 'pass') return 'done';
  if (c === 'half' && !d.rng.chance(GRADES[o.grade].yes)) return 'refused';
  const gone = d.flows.filter((f) => p.drops.includes(f.id));
  d.flows = d.flows.filter((f) => !p.drops.includes(f.id));
  // Weekly costs were already spread over the weeks, so beans for after the last week are still on the shelf
  d.asset += gone.filter((f) => f.at >= d.weeks).reduce((s, f) => s + f.amount, 0);
  if (o.kind === 'machine') d.asset += o.amount;
  for (const f of p.flows) {
    const hidden = f.dir === 'in' && f.grade === 'slow' && d.rng.chance(LATE.chance) ? 'late' : f.dir === 'in' && f.grade === 'shaky' && d.rng.chance(SHORT) ? 'short' : null;
    add(d, { ...f, hidden });
  }
  d.profit += o.kind === 'job' ? o.amount - o.cost : p.value;
  return 'done';
}
export function borrow(d: Cafe, amount = STEP): boolean {
  if (d.phase !== 'open' || room(d) < amount - 0.5) return false;
  d.loan += amount;
  d.cash += amount;
  return true;
}
export function repay(d: Cafe, amount = STEP): number {
  const v = Math.min(amount, d.loan, Math.max(0, d.cash));
  if (d.phase !== 'open' || v <= 0) return 0;
  d.loan -= v;
  d.cash -= v;
  return v;
}
export const canDelay = (f: Flow) => f.dir === 'out' && !f.done && !f.moved && BENDS.includes(f.kind);
export function payLater(d: Cafe, id: number): boolean {
  const f = d.flows.find((k) => k.id === id);
  if (!f || d.phase !== 'open' || !canDelay(f)) return false;
  const fee = f.amount * LATER.fee;
  // Once put off, it is a debt like any other
  if (f.base && f.at >= d.weeks) return false;
  Object.assign(f, { amount: f.amount + fee, at: f.at + LATER.weeks, moved: true, base: false });
  d.profit -= fee;
  d.ev -= fee;
  return true;
}
export const canCollect = (d: Cafe, f: Flow) => !d.entry && f.dir === 'in' && !f.done && !f.moved && f.at > d.t + 0.4;
/** Take a little less to be paid now. A client with no money cannot. */
export function collectNow(d: Cafe, id: number): 'done' | 'cannot' | null {
  const f = d.flows.find((k) => k.id === id);
  if (!f || d.phase !== 'open' || !canCollect(d, f)) return null;
  f.moved = true;
  if (f.grade === 'shaky') return 'cannot';
  const cut = f.amount * EARLY;
  Object.assign(f, { amount: f.amount - cut, at: d.t + 0.25, hidden: null });
  d.profit -= cut;
  d.ev -= cut;
  return 'done';
}

/** Seconds of play. Entry stops the clock while an offer is on the counter. */
export function stepCafe(d: Cafe, sec: number): CafeEvent[] {
  if (d.phase !== 'open' || (d.entry && openOffer(d))) return [];
  const ev: CafeEvent[] = [];
  const dt = sec / d.pace;
  const interest = d.loan * d.rank.rate * dt;
  const sales = salesAt(d, d.t) * dt;
  d.t += dt;
  d.cash += sales - interest;
  d.profit += sales - interest - d.weekly * dt;
  d.ev -= interest;
  for (const s of d.shocks) {
    if (s.told || d.t < s.at) continue;
    s.told = true;
    if (s.kind === 'repair') {
      const amount = round(1800 * d.rank.size);
      add(d, { dir: 'out', kind: 'repair', label: 'Fridge repair', amount, at: d.t + 1.2 });
      d.profit -= amount;
    } else d.swings.push(s.kind === 'roadworks' ? { from: d.t + 1, to: d.t + 3, by: 0.75 } : { from: d.t + 1, to: d.t + 2, by: 1.35 });
    ev.push({ kind: 'news', shock: s });
  }
  for (const o of d.offers) {
    if (o.state === 'due' && d.t >= o.at && !openOffer(d)) {
      o.state = 'open';
      o.at = d.t;
      ev.push({ kind: 'offer', offer: o });
    } else if (o.state === 'open' && d.t > o.at + 1.9 && !d.entry) {
      // Nobody waits for ever. A dead machine has to be replaced, so the shop leases you one
      const c = o.kind === 'machine' ? 'lease' : 'pass';
      answer(d, c);
      if (c === 'pass') o.sound = false;
      ev.push({ kind: 'expired', offer: o });
    }
  }
  for (const f of pending(d).filter((k) => k.at <= d.t).sort((a, b) => (a.dir === b.dir ? 0 : a.dir === 'in' ? -1 : 1))) {
    if (f.dir === 'in') {
      if (f.hidden === 'late') {
        Object.assign(f, { at: d.t + LATE.weeks, hidden: null, moved: true });
        ev.push({ kind: 'late', flow: f, amount: f.amount });
        continue;
      }
      const amount = f.hidden === 'short' ? f.amount / 2 : f.amount;
      f.done = true;
      d.cash += amount;
      d.profit -= f.amount - amount;
      ev.push({ kind: f.hidden === 'short' ? 'short' : 'in', flow: f, amount });
      continue;
    }
    f.done = true;
    const gap = f.amount - Math.max(0, d.cash);
    d.cash -= f.amount;
    if (gap > 0.5) {
      // The bank steps in once or twice, and charges for it
      d.cash += gap;
      d.loan += gap * (1 + RESCUE);
      d.profit -= gap * RESCUE;
      d.ev -= gap * RESCUE;
      d.strikes++;
      ev.push({ kind: 'missed', flow: f, amount: f.amount, gap });
      if (d.strikes >= d.maxStrikes) {
        d.closed = true;
        break;
      }
    } else ev.push({ kind: 'out', flow: f, amount: f.amount });
  }
  if (d.closed || d.t >= d.weeks) {
    d.phase = 'over';
    ev.push({ kind: 'over' });
  }
  return ev;
}

/* ───────── The result ───────── */

export const soundCalls = (d: Cafe) => d.offers.filter((o) => o.state === 'done' && o.sound).length;
export const answered = (d: Cafe) => d.offers.filter((o) => o.state === 'done').length;
/** Kept the doors open and made half as much again as the best choices expect. Always worth a star, lucky or not. */
export const greatRun = (d: Cafe) => d.t >= d.weeks && !d.closed && d.par > 0 && d.profit >= d.par * 1.5;
/** 0 to 100: half for judging offers, half for what your choices earned with the luck taken out. */
export function cafeScore(d: Cafe): number {
  const n = answered(d);
  if (n < 2) return 0;
  // Judging most of them wrong earns nothing
  const judged = Math.max(0, (soundCalls(d) / n - 0.35) / 0.65);
  const earned = d.par > 0 ? Math.max(0, Math.min(1, d.ev / d.par)) : d.ev >= d.par ? 1 : 0;
  const score = (50 * judged + 50 * earned) * (n / d.offers.length) - d.strikes * 15;
  return Math.round(Math.max(0, d.closed ? Math.min(20, score * 0.4) : score));
}
export function cafeTakeaway(d: Cafe): string {
  const wrong = d.offers.filter((o) => o.state === 'done' && !o.sound);
  if (d.strikes) return d.entry ? 'A café can make a profit and still run out of money. Check that you can pay the bills before the money comes in.' : 'Profit is not cash. A good job can close a business if its costs land weeks before the client pays.';
  if (wrong.some((o) => o.picked === 'pass')) return d.entry ? 'If a job makes money and your tank can cover it until you are paid, say yes.' : 'Turning down work you could afford costs money too. Check how low the tank would go, then use what room you have.';
  if (wrong.some((o) => o.grade === 'shaky')) return 'A sale only counts when the client pays. Someone who owes everyone else will probably owe you too.';
  return d.entry ? 'Before you spend, look at which bills are coming and when you will be paid.' : 'Working capital is the money that covers the wait between paying your costs and being paid. The longer the wait, the more you need.';
}
