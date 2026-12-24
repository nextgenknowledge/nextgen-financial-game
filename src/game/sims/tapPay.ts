/**
 * Tap & Pay (Hong Kong): you run payments at a busy station. Everyone pays with a card at one of the
 * gates, and you choose how strict each gate is, live. Tap and go is quick but lets fake cards through.
 * A PIN stops some of them. An ID check stops them all, but the queue grows and people walk off, and
 * then you lose the fee they would have paid. So a gate should be checked only when the money a thief
 * would take, times how likely one is, beats what the wait costs. That is why a train gate stays open
 * and a phone gate does not.
 *
 * A card gang turns up now and then and goes wherever you are weakest. On Entry thieves carry a red
 * card you can see. On Advanced the alarm only says "maybe": most alarms are honest people, because
 * honest people are nearly everybody. Scored against a careful player facing the same crowd.
 * Pure model (tests/sims/tapPay.test.ts). Money in HK$, and one figure stands for a small crowd.
 */
import type { Rng } from '../rng';
import { makeRng } from '../rng';

export type Level = 'entry' | 'advanced';
/** 0 tap and go, 1 PIN, 2 ID check. */
export type Mode = 0 | 1 | 2;
export type GateId = 'train' | 'food' | 'shop' | 'phone';
export const GATES: Record<GateId, { name: string; fee: number; loss: number; rate: number }> = {
  train: { name: 'Trains', fee: 150, loss: 250, rate: 1.25 },
  food: { name: 'Food hall', fee: 220, loss: 700, rate: 0.85 },
  shop: { name: 'Clothes', fee: 400, loss: 1800, rate: 0.5 },
  phone: { name: 'Phones', fee: 800, loss: 4000, rate: 0.3 },
};
export const SERVE: Record<Mode, number> = { 0: 0.5, 1: 1.1, 2: 2.6 };
export const CATCH: Record<Mode, number> = { 0: 0, 1: 0.6, 2: 1 };
/** How long a check takes at your gates. */
export const serveTime = (d: { edges: string[] }, mode: Mode) => SERVE[mode] * (mode === 2 && d.edges.includes('port-scanners') ? 0.75 : 1);
/** Seconds a gate is shut while its rule changes. */
export const SWITCH = 0.5;
/** People who will stand in one queue. */
export const ROOM = 6;

export interface TapRank {
  name: string;
  news: string;
  /** Sharp shifts, over every run, to reach it. */
  at: number;
  gates: GateId[];
  time: number;
  /** How busy it is. */
  crowd: number;
  /** Share of ordinary payments that are fake. */
  base: number;
  gangs: number;
  /** How often an honest card sets off the alarm. */
  noise: number;
}
export const TAP_RANKS: TapRank[] = [
  { name: 'Payments Analyst', news: 'Four gates and three shifts. Alarms are only a hint.', at: 0, gates: ['train', 'food', 'shop', 'phone'], time: 34, crowd: 1, base: 0.05, gangs: 2, noise: 0.12 },
  { name: 'Fraud Manager', news: 'Busier shifts, and the card gang comes more often.', at: 5, gates: ['train', 'food', 'shop', 'phone'], time: 34, crowd: 1.1, base: 0.05, gangs: 3, noise: 0.12 },
  { name: 'Head of Risk', news: 'The gang uses better fakes, so more alarms are false.', at: 14, gates: ['train', 'food', 'shop', 'phone'], time: 36, crowd: 1.15, base: 0.06, gangs: 3, noise: 0.17 },
  { name: 'Chief Payments Officer', news: 'The whole station at full speed.', at: 30, gates: ['train', 'food', 'shop', 'phone'], time: 38, crowd: 1.25, base: 0.06, gangs: 4, noise: 0.17 },
];
export const tapLevel = (rank: TapRank, level: Level): TapRank => (level === 'entry' ? { ...rank, gates: ['train', 'food', 'phone'], time: 32, crowd: 0.8, base: 0.05, gangs: 2, noise: 0 } : rank);

export interface Person {
  id: number;
  gate: number;
  fake: boolean;
  /** Sets off the alarm. */
  flag: boolean;
  /** What becomes of them. */
  state: 'queue' | 'paid' | 'robbed' | 'caught' | 'left';
  /** When the state last changed. */
  at: number;
  look: number;
}
interface Arrival {
  t: number;
  gate: number;
  /** Part of a gang: picks the weakest gate. */
  gang: boolean;
  fake: boolean;
  flag: boolean;
  pin: number;
  look: number;
}
export interface GateState {
  id: GateId;
  mode: Mode;
  /** Seconds until the gate can take the next person. */
  shut: number;
  /** Seconds the person in front has been dealt with. */
  busy: number;
  queue: Person[];
  paid: number;
  fakesIn: number;
  caught: number;
  walked: number;
  flags: number;
  /** Alarms that were ID checked, and how many of those were fake. */
  looked: number;
  real: number;
}
export interface ShiftOut {
  fees: number;
  stolen: number;
  missed: number;
  profit: number;
  score: number;
  caught: number;
  fakes: number;
  walked: number;
}
export interface ShiftPlan {
  id: 'rush' | 'ferry' | 'sale';
  name: string;
  note: string;
  arrivals: Arrival[];
  gangs: { from: number; to: number }[];
  par: number;
  lazy: number;
  out: null | ShiftOut;
}
export interface Tap {
  rank: TapRank;
  entry: boolean;
  edges: string[];
  shifts: ShiftPlan[];
  i: number;
  t: number;
  phase: 'ready' | 'open' | 'done' | 'over';
  next: number;
  gates: GateState[];
  /** People on their way out, for the scene. */
  gone: Person[];
  profit: number;
  fees: number;
  stolen: number;
  missed: number;
  ids: number;
}
export type TapEvent =
  | { kind: 'paid'; gate: number; fee: number }
  | { kind: 'robbed'; gate: number; loss: number }
  | { kind: 'caught'; gate: number; saved: number }
  | { kind: 'left'; gate: number; fee: number }
  | { kind: 'gang' }
  | { kind: 'result'; s: ShiftPlan };

const PLANS: { id: ShiftPlan['id']; name: string; note: string; entry: string; mix: Record<GateId, number>; noise: number }[] = [
  { id: 'rush', name: 'Morning rush', note: 'Trains are packed. Long queues cost you most here.', entry: 'Trains are packed this morning.', mix: { train: 1.25, food: 0.9, shop: 0.75, phone: 0.8 }, noise: 1 },
  { id: 'ferry', name: 'The ferry docks', note: 'Visitors pay with cards from abroad, so honest people set off far more alarms.', entry: 'Visitors arrive, and everyone is hungry.', mix: { train: 0.8, food: 1.35, shop: 1.1, phone: 0.9 }, noise: 2.4 },
  { id: 'sale', name: 'Evening sale', note: 'Everybody is shopping, and so is the gang.', entry: 'There is a big sale on phones tonight!', mix: { train: 0.85, food: 0.9, shop: 1.25, phone: 1.35 }, noise: 1 },
];

function makeShift(rank: TapRank, entry: boolean, r: Rng, n: number): ShiftPlan {
  const p = PLANS[n % 3];
  const arrivals: Arrival[] = [];
  const quiet = entry && n === 0;
  const seen = (fake: boolean) => (entry ? fake : fake ? r.chance(0.85) : r.chance(Math.min(0.4, rank.noise * p.noise)));
  rank.gates.forEach((id, gate) => {
    const gap = 1 / (GATES[id].rate * rank.crowd * p.mix[id]);
    for (let t = 0.4 + gap * r.range(0.1, 0.7); t < rank.time - 1; t += gap * r.range(0.6, 1.4)) {
      const fake = t > 4 && r.chance(rank.base * (quiet ? 0.6 : 1));
      arrivals.push({ t, gate, gang: false, fake, flag: seen(fake), pin: r.next(), look: r.int(0, 999) });
    }
  });
  const gangs = [];
  const k = quiet ? 1 : rank.gangs;
  for (let g = 0; g < k; g++) {
    const from = 6 + ((rank.time - 12) / k) * (g + r.range(0.1, 0.45));
    gangs.push({ from, to: from + 5 });
    for (let j = 0; j < (entry ? 3 : 4); j++) arrivals.push({ t: from + 0.4 + j * r.range(0.9, 1.3), gate: 0, gang: true, fake: true, flag: seen(true), pin: r.next(), look: r.int(0, 999) });
  }
  arrivals.sort((a, b) => a.t - b.t);
  return { id: p.id, name: p.name, note: entry ? p.entry : p.note, arrivals, gangs, par: 0, lazy: 0, out: null };
}
const freshGates = (rank: TapRank): GateState[] => rank.gates.map((id) => ({ id, mode: 0, shut: 0, busy: 0, queue: [], paid: 0, fakesIn: 0, caught: 0, walked: 0, flags: 0, looked: 0, real: 0 }));
const blank = (rank: TapRank, entry: boolean, shifts: ShiftPlan[]): Tap => ({ rank, entry, shifts, i: 0, t: 0, phase: 'ready', next: 0, edges: [], gates: freshGates(rank), gone: [], profit: 0, fees: 0, stolen: 0, missed: 0, ids: 0 });

export function openTap(rankIndex: number, r: Rng, level: Level, edges: string[] = []): Tap {
  const entry = level === 'entry';
  const rank = tapLevel(TAP_RANKS[Math.max(0, Math.min(TAP_RANKS.length - 1, rankIndex))], level);
  const shifts = [0, 1, 2].map((n) => makeShift(rank, entry, r, n));
  for (const s of shifts) {
    s.par = playOut(rank, entry, s, careful);
    s.lazy = Math.max(...([0, 1, 2] as Mode[]).map((m) => playOut(rank, entry, s, (d) => d.gates.forEach((_, g) => setMode(d, g, m)))));
  }
  return { ...blank(rank, entry, shifts), edges };
}
function playOut(rank: TapRank, entry: boolean, s: ShiftPlan, policy: (d: Tap) => void) {
  const d = blank(rank, entry, [{ ...s, out: null }]);
  openGates(d);
  for (let i = 0; d.phase === 'open' && i < 900; i++) {
    if (i % 3 === 0) policy(d);
    stepTap(d, 0.1);
  }
  return d.fees - d.stolen;
}
export const plan = (d: Tap) => d.shifts[d.i];
export function openGates(d: Tap) {
  if (d.phase !== 'ready') return false;
  d.phase = 'open';
  return true;
}
export function setMode(d: Tap, gate: number, mode: Mode) {
  const g = d.gates[gate];
  if (!g || g.mode === mode || (d.phase !== 'open' && d.phase !== 'ready')) return false;
  // Entry has two settings
  if (d.entry && mode === 1) return false;
  g.mode = mode;
  if (d.phase === 'open') g.shut = SWITCH;
  g.busy = 0;
  return true;
}
/** Chance that the person in front is a thief, as far as you can tell. */
export function suspicion(d: Tap, p: Person) {
  if (d.entry) return p.flag ? 1 : 0;
  const base = gangAbout(d) ? 0.22 : 0.07;
  const n = Math.min(0.4, d.rank.noise * (plan(d).id === 'ferry' ? 2.4 : 1));
  const hit = p.flag ? 0.85 : 0.15;
  const miss = p.flag ? n : 1 - n;
  return (base * hit) / (base * hit + (1 - base) * miss);
}
export const gangAbout = (d: Tap) => plan(d).gangs.some((g) => d.t >= g.from && d.t <= g.to + 3);
/** What a rule would cost for the person in front: likely theft, and the queue it holds up. */
export function costOf(d: Tap, gate: number, mode: Mode) {
  const g = d.gates[gate];
  const info = GATES[g.id];
  const p = g.queue[0];
  const full = Math.max(0, g.queue.length - 2) / (ROOM - 2);
  const wait = (serveTime(d, mode) - SERVE[0]) * info.rate * d.rank.crowd * info.fee * Math.min(1, full * 1.5);
  return (p ? suspicion(d, p) * (1 - CATCH[mode]) * info.loss : 0) + wait;
}
/** Weighs each gate afresh, the way the score's yardstick does. */
export function careful(d: Tap) {
  d.gates.forEach((g, i) => {
    if (!g.queue.length || g.busy > 0.15) return;
    const modes: Mode[] = d.entry ? [0, 2] : [0, 1, 2];
    const now = costOf(d, i, g.mode);
    const best = modes.reduce((a, m) => (costOf(d, i, m) < costOf(d, i, a) ? m : a), g.mode);
    if (costOf(d, i, best) + 25 < now) setMode(d, i, best);
  });
}

function weakest(d: Tap) {
  let best = 0;
  let take = -1;
  d.gates.forEach((g, i) => {
    const v = GATES[g.id].loss * (1 - CATCH[g.mode]) + GATES[g.id].loss * 0.02;
    if (g.queue.length < ROOM && v > take) {
      take = v;
      best = i;
    }
  });
  return best;
}
export function stepTap(d: Tap, dt: number): TapEvent[] {
  const out: TapEvent[] = [];
  if (d.phase !== 'open') return out;
  const s = plan(d);
  const was = d.t;
  d.t += dt;
  for (const g of s.gangs) if (was < g.from && d.t >= g.from) out.push({ kind: 'gang' });
  while (d.next < s.arrivals.length && s.arrivals[d.next].t <= d.t) {
    const a = s.arrivals[d.next++];
    const gate = a.gang ? weakest(d) : a.gate;
    const g = d.gates[gate];
    const p: Person & { pin?: number } = { id: d.ids++, gate, fake: a.fake, flag: a.flag, state: 'queue', at: d.t, look: a.look, pin: a.pin };
    if (g.queue.length >= ROOM) {
      // No room: they never pay
      p.state = 'left';
      d.gone.push(p);
      if (!a.fake) {
        g.walked++;
        d.missed += GATES[g.id].fee;
        out.push({ kind: 'left', gate, fee: GATES[g.id].fee });
      }
      continue;
    }
    if (a.flag) g.flags++;
    g.queue.push(p);
  }
  d.gates.forEach((g, gate) => {
    const info = GATES[g.id];
    if (g.shut > 0) {
      g.shut = Math.max(0, g.shut - dt);
      return;
    }
    const p = g.queue[0] as (Person & { pin: number }) | undefined;
    // They have to walk up first
    if (!p || d.t - p.at < 1.1) return;
    g.busy += dt;
    if (g.busy < serveTime(d, g.mode)) return;
    g.busy = 0;
    g.queue.shift();
    p.at = d.t;
    if (p.flag && g.mode === 2) {
      g.looked++;
      if (p.fake) g.real++;
    }
    if (!p.fake) {
      p.state = 'paid';
      g.paid++;
      d.fees += info.fee;
      d.profit += info.fee;
      out.push({ kind: 'paid', gate, fee: info.fee });
    } else if (p.pin < CATCH[g.mode]) {
      p.state = 'caught';
      g.caught++;
      out.push({ kind: 'caught', gate, saved: info.loss });
    } else {
      p.state = 'robbed';
      g.fakesIn++;
      d.stolen += info.loss;
      d.profit -= info.loss;
      out.push({ kind: 'robbed', gate, loss: info.loss });
    }
    d.gone.push(p);
  });
  if (d.gone.length && d.t - d.gone[0].at > 4) d.gone.shift();
  if ((d.t > d.rank.time && d.gates.every((g) => !g.queue.length)) || d.t > d.rank.time + 5) {
    const profit = d.fees - d.stolen;
    const sum = (f: (g: GateState) => number) => d.gates.reduce((x, g) => x + f(g), 0);
    s.out = { fees: d.fees, stolen: d.stolen, missed: d.missed, profit, score: shiftScore(s, profit), caught: sum((g) => g.caught), fakes: sum((g) => g.caught + g.fakesIn), walked: sum((g) => g.walked) };
    d.phase = 'done';
    out.push({ kind: 'result', s });
  }
  return out;
}
/** 0 for no better than one rule everywhere, 100 for close to a careful player. */
export function shiftScore(s: ShiftPlan, profit: number) {
  const floor = s.lazy - (s.par - s.lazy) * 0.6;
  return Math.max(0, Math.min(100, (100 * (profit - floor)) / Math.max(1, (s.par - floor) * 0.92)));
}
export function nextShift(d: Tap) {
  if (d.phase !== 'done') return false;
  if (d.i + 1 >= d.shifts.length) d.phase = 'over';
  else Object.assign(d, { i: d.i + 1, t: 0, phase: 'ready', next: 0, gates: d.gates.map((g) => ({ ...freshGates(d.rank)[0], id: g.id, mode: g.mode })), gone: [], fees: 0, stolen: 0, missed: 0 });
  return true;
}
export const worked = (d: Tap) => d.shifts.filter((s) => s.out);
export const isSharp = (s: ShiftPlan) => !!s.out && s.out.score >= 70;
export const sharpShifts = (d: Tap) => worked(d).filter(isSharp).length;
export const tapScore = (d: Tap) => Math.round(worked(d).reduce((a, s) => a + s.out!.score, 0) / d.shifts.length);
export function tapTakeaway(d: Tap) {
  const o = worked(d).map((s) => s.out!);
  const stolen = o.reduce((a, s) => a + s.stolen, 0);
  const missed = o.reduce((a, s) => a + s.missed, 0);
  if (d.entry) return missed > stolen ? 'Checking everyone is safe but slow. When people give up waiting, you lose their business.' : 'Check where a thief could take a lot. Where they can only take a little, let the queue move.';
  if (missed > stolen) return 'Turning away good customers costs real money too. Most alarms are honest people, because nearly everyone is honest.';
  if (stolen > 20000) return 'A check is worth it when the chance of a fake times the loss is bigger than what the queue costs you.';
  return 'You put the friction where the loss was largest. That is how card companies decide who gets asked for a PIN.';
}
/** The same crowd every time, for tests. */
export const tapFrom = (rank: number, seed: number, level: Level) => openTap(rank, makeRng(seed), level);
