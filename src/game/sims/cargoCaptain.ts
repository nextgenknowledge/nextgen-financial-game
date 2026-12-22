/**
 * Cargo Captain (Harbor Trading Company): buy tea, electronics or silk where they're cheap, sail
 * to a port where they sell high, and sell. Every crate you sell pushes that port's price down
 * (and every crate you buy pushes it up), so dumping a whole hold in one place costs you. Storms
 * sink part of an uninsured cargo, tariffs land mid-voyage and a too-good buyer wants your goods
 * now and to pay later. Pure model (tests/sims/cargoCaptain.test.ts); the screen is
 * src/activities/kinds/games/CargoCaptain.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const VOYAGES = 10;
export const HOLD = 60;
export const START_CASH = 15_000;
export const IMPACT = 0.005;
export const EASY_IMPACT = 0.002;
export const SPREAD = 0.03;
export const INSURANCE = 0.03;
export const STORM_CHANCE = 0.18;
export const STORM_LOSS = 0.5;
export const TARIFF = 0.2;
export const SAIL_SECONDS = 4;

export type Good = 'tea' | 'electronics' | 'silk';
export const GOODS: { id: Good; name: string; icon: string; base: number }[] = [
  { id: 'tea', name: 'Tea', icon: '🍵', base: 100 },
  { id: 'electronics', name: 'Electronics', icon: '📱', base: 400 },
  { id: 'silk', name: 'Silk', icon: '🧣', base: 250 },
];
export const good = (g: Good) => GOODS.find((x) => x.id === g)!;

export interface Port {
  id: number;
  name: string;
  mult: Record<Good, number>;
}
export const PORTS: Port[] = [
  { id: 0, name: 'Victoria Harbour', mult: { tea: 1.3, electronics: 0.78, silk: 1.0 } },
  { id: 1, name: 'Lion Port', mult: { tea: 0.74, electronics: 1.22, silk: 1.15 } },
  { id: 2, name: 'Bay Market', mult: { tea: 1.15, electronics: 1.25, silk: 0.7 } },
  { id: 3, name: 'Spice Quay', mult: { tea: 0.8, electronics: 0.98, silk: 1.32 } },
];

/** Advanced: a buyer who fixes the price today for a delivery later (a forward contract). */
export interface Contract {
  good: Good;
  port: number;
  qty: number;
  price: number;
  /** The last voyage that still counts. */
  due: number;
}
export const CONTRACT_AT = [1, 4];
export const CONTRACT_QTY = 20;
export const CONTRACT_PENALTY = 2500;
/** Days at sea between ports; fuel is charged by the day. */
const DAYS = [
  [0, 3, 5, 2],
  [3, 0, 6, 3],
  [5, 6, 0, 6],
  [2, 3, 6, 0],
];
export const FUEL_DAY = 80;

export interface CargoState {
  level?: Difficulty;
  total: number;
  goods: Good[];
  ports: number[];
  /** Fuel price against normal (Advanced only; 0 means free). */
  fuel: number;
  fuelPaid: number;
  offer: Contract | null;
  contract: Contract | null;
  delivered: number;
  penalties: number;
  voyage: number;
  at: number;
  cash: number;
  hold: Record<Good, number>;
  /** What you paid for what's in the hold (for profit display). */
  paid: Record<Good, number>;
  /** Net crates you've pushed through each port and good (decays each voyage). */
  pressure: number[][];
  noise: number[][];
  insured: boolean;
  tariff: { port: number; good: Good } | null;
  fakeBuyer: { good: Good; offer: number } | null;
  stormLoss: number;
  tariffPaid: number;
  insurancePaid: number;
  scammed: number;
  impactCost: number;
  /** Money lost selling crates for less than they cost. */
  sellLoss: number;
  log: string[];
}

export function newCargo(rng: Rng, level?: Difficulty): CargoState {
  const easy = level === 'entry';
  return {
    level,
    total: easy ? 5 : level ? 8 : VOYAGES,
    goods: easy ? ['electronics', 'silk'] : ['tea', 'electronics', 'silk'],
    ports: easy ? [0, 1, 2] : [0, 1, 2, 3],
    fuel: level === 'advanced' ? 1 : 0,
    fuelPaid: 0,
    offer: null,
    contract: null,
    delivered: 0,
    penalties: 0,
    voyage: 0,
    at: 0,
    cash: START_CASH,
    hold: { tea: 0, electronics: 0, silk: 0 },
    paid: { tea: 0, electronics: 0, silk: 0 },
    pressure: PORTS.map(() => GOODS.map(() => 0)),
    noise: PORTS.map(() => GOODS.map(() => rng.range(-0.06, 0.06))),
    insured: false,
    tariff: null,
    fakeBuyer: null,
    stormLoss: 0,
    tariffPaid: 0,
    insurancePaid: 0,
    scammed: 0,
    impactCost: 0,
    sellLoss: 0,
    log: [],
  };
}

const gi = (g: Good) => GOODS.findIndex((x) => x.id === g);
/** The middle price for one crate at a port right now. */
export function mid(s: CargoState, port: number, g: Good): number {
  const p = PORTS[port];
  return good(g).base * p.mult[g] * (1 + s.noise[port][gi(g)]) * Math.max(0.3, 1 + (s.level === 'entry' ? EASY_IMPACT : IMPACT) * s.pressure[port][gi(g)]);
}
export const buyPrice = (s: CargoState, g: Good, port = s.at) => Math.round(mid(s, port, g) * (1 + SPREAD));
export const sellPrice = (s: CargoState, g: Good, port = s.at) => Math.round(mid(s, port, g) * (1 - SPREAD));
export const held = (s: CargoState) => GOODS.reduce((t, x) => t + s.hold[x.id], 0);

export const fuelCost = (s: CargoState, to: number) => Math.round(DAYS[s.at][to] * FUEL_DAY * s.fuel);
/** What the hold cost you. */
export const paidFor = (s: CargoState) => GOODS.reduce((t, x) => t + s.paid[x.id], 0);
/** What `n` crates would make at another port once your own buying and selling has moved the prices, after fuel. */
export function tripProfit(s: CargoState, g: Good, port: number, n: number): number {
  const t = structuredClone(s);
  const have = t.cash;
  const k = buy(t, g, n);
  t.at = port;
  sell(t, g, k);
  return t.cash - have;
}
/** Where a good sells best, other than here, and what each crate would make. */
export function bestPort(s: CargoState, g: Good): { port: number; gain: number } {
  return s.ports.filter((p) => p !== s.at).map((port) => ({ port, gain: sellPrice(s, g, port) - buyPrice(s, g) })).sort((a, b) => b.gain - a.gain)[0];
}
export const signContract = (s: CargoState) => void ((s.contract = s.offer), (s.offer = null));
export const canDeliver = (s: CargoState) => !!s.contract && s.contract.port === s.at && s.hold[s.contract.good] >= s.contract.qty;
/** Hand over the contracted crates at the agreed price, whatever the market says. Returns the profit on them. */
export function deliver(s: CargoState): number {
  const c = s.contract;
  if (!c || !canDeliver(s)) return 0;
  const basis = (s.paid[c.good] / s.hold[c.good]) * c.qty;
  s.cash += c.qty * c.price;
  s.paid[c.good] -= basis;
  s.hold[c.good] -= c.qty;
  s.contract = null;
  s.delivered++;
  return c.qty * c.price - basis;
}
export function missContract(s: CargoState) {
  s.cash -= CONTRACT_PENALTY;
  s.penalties += CONTRACT_PENALTY;
  s.contract = null;
}

/** Buy `n` crates one at a time (each pushes the price up). Returns crates bought. */
export function buy(s: CargoState, g: Good, n: number): number {
  let k = 0;
  const first = buyPrice(s, g);
  while (k < n && held(s) < HOLD) {
    const p = buyPrice(s, g);
    if (s.cash < p) break;
    s.cash -= p;
    s.paid[g] += p;
    s.hold[g]++;
    s.impactCost += p - first;
    s.pressure[s.at][gi(g)]++;
    k++;
  }
  return k;
}

/** Sell `n` crates one at a time (each pushes the price down). Tariffs come off the top. Returns cash taken. */
export function sell(s: CargoState, g: Good, n: number): number {
  let got = 0;
  const taxed = s.tariff && s.tariff.port === s.at && s.tariff.good === g;
  const first = sellPrice(s, g);
  for (let k = 0; k < n && s.hold[g] > 0; k++) {
    const p = sellPrice(s, g);
    s.impactCost += first - p;
    const tax = taxed ? Math.round(p * TARIFF) : 0;
    s.cash += p - tax;
    s.tariffPaid += tax;
    got += p - tax;
    const basis = s.paid[g] / s.hold[g];
    if (p - tax < basis) s.sellLoss += basis - (p - tax);
    s.paid[g] -= basis;
    s.hold[g]--;
    s.pressure[s.at][gi(g)]--;
  }
  return got;
}

export const cargoValue = (s: CargoState) => GOODS.reduce((t, x) => t + s.hold[x.id] * mid(s, s.at, x.id), 0);
export const insuranceCost = (s: CargoState) => Math.round(cargoValue(s) * INSURANCE);

export function insure(s: CargoState) {
  if (s.insured || !held(s)) return false;
  const c = insuranceCost(s);
  if (s.cash < c) return false;
  s.cash -= c;
  s.insurancePaid += c;
  s.insured = true;
  return true;
}

export type SeaEvent = { kind: 'storm'; lost: number; insured: boolean } | { kind: 'tariff'; good: Good } | null;

/** Set sail: what happens at sea is decided now and revealed during the voyage. */
export function sail(s: CargoState, to: number, rng: Rng): SeaEvent {
  let ev: SeaEvent = null;
  s.tariff = null;
  s.offer = null;
  const fuel = Math.min(Math.max(0, s.cash), fuelCost(s, to));
  s.cash -= fuel;
  s.fuelPaid += fuel;
  if (held(s) && rng.chance(STORM_CHANCE)) {
    let lost = 0;
    for (const x of GOODS) {
      const n = Math.round(s.hold[x.id] * STORM_LOSS);
      if (!s.insured) {
        lost += n * mid(s, s.at, x.id);
        s.paid[x.id] -= (s.paid[x.id] / Math.max(1, s.hold[x.id])) * n;
        s.hold[x.id] -= n;
      }
    }
    if (!s.insured) s.stormLoss += lost;
    ev = { kind: 'storm', lost: Math.round(lost), insured: s.insured };
  } else if (s.level !== 'entry' && rng.chance(0.25)) {
    const carried = GOODS.filter((x) => s.hold[x.id] > 0);
    const g = carried.length ? rng.pick(carried).id : rng.pick(GOODS).id;
    s.tariff = { port: to, good: g };
    ev = { kind: 'tariff', good: g };
  }
  s.at = to;
  s.insured = false;
  s.voyage++;
  // Other traders move prices back toward normal while you're away
  for (const row of s.pressure) for (let k = 0; k < row.length; k++) row[k] *= 0.5;
  for (const row of s.noise) for (let k = 0; k < row.length; k++) row[k] = row[k] * 0.5 + rng.range(-0.05, 0.05);
  if (s.level === 'advanced') {
    s.fuel = Math.max(0.7, Math.min(2, s.fuel * rng.range(0.8, 1.3)));
    if (CONTRACT_AT.includes(s.voyage) && !s.contract) {
      const g = rng.pick(GOODS).id;
      const port = rng.pick(PORTS.filter((p) => p.id !== to && p.mult[g] > 1)).id;
      s.offer = { good: g, port, qty: CONTRACT_QTY, price: Math.round(good(g).base * PORTS[port].mult[g] * rng.range(0.98, 1.12)), due: Math.min(s.total, s.voyage + 3) };
    }
  }
  // A too-good buyer sometimes waits on the quay
  const carried = GOODS.filter((x) => s.hold[x.id] > 0);
  s.fakeBuyer = carried.length && rng.chance(0.3) ? { good: rng.pick(carried).id, offer: 1.4 } : null;
  return ev;
}

/** The pay-later buyer never pays: the goods are gone. */
export function acceptFakeBuyer(s: CargoState) {
  const f = s.fakeBuyer;
  if (!f) return;
  s.scammed += s.hold[f.good] * mid(s, s.at, f.good);
  s.paid[f.good] = 0;
  s.hold[f.good] = 0;
  s.fakeBuyer = null;
}
export const declineFakeBuyer = (s: CargoState) => void (s.fakeBuyer = null);

export const finished = (s: CargoState) => s.voyage >= s.total;
/** At the end, cargo still aboard is sold off cheaply (70% of the local price). */
export const worth = (s: CargoState) => s.cash + GOODS.reduce((t, x) => t + s.hold[x.id] * sellPrice(s, x.id) * 0.7, 0);
export const profit = (s: CargoState) => worth(s) - START_CASH;
export const TARGET = 22_000;
const TARGETS = { entry: 13_000, advanced: 15_500 };

export function cargoScore(s: CargoState): number {
  return Math.round(Math.max(0, Math.min(100, 20 + (80 * profit(s)) / (s.level ? TARGETS[s.level] : TARGET))));
}

const hk = (v: number) => `${Math.round(v) < 0 ? '-' : ''}HK$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export function lossCause(s: CargoState): string | undefined {
  if (cargoScore(s) >= 45) return undefined;
  const leaks: [number, string][] = [
    [s.sellLoss, `You sold crates for ${hk(s.sellLoss)} less than you paid for them. Check what a good sells for at the next port before you buy it.`],
    [s.stormLoss, `Storms sank ${hk(s.stormLoss)} of uninsured cargo. Insurance at 3% of the cargo's value would have covered it.`],
    [s.scammed, `A "pay later" buyer took ${hk(s.scammed)} of goods and never paid. An offer far above the market is a red flag.`],
    [s.tariffPaid, `Tariffs took ${hk(s.tariffPaid)} at the dock. When a port taxes a good, selling it somewhere else can pay.`],
    [s.penalties, `You missed a delivery contract and paid ${hk(s.penalties)} in penalties. Only sign for crates you can buy and carry there in time.`],
    [s.impactCost * 1.5, `Selling a whole hold in one port pushed the price down with every crate. Splitting cargo between ports keeps prices higher.`],
  ];
  leaks.sort((a, b) => b[0] - a[0]);
  if (leaks[0][0] > 1500) return leaks[0][1];
  return `The fleet made ${hk(profit(s))} over ${s.total} voyages. The biggest gains come from buying where a good is cheap and selling where it's scarce.`;
}

export function takeaway(s: CargoState): string {
  if (s.stormLoss > 0) return `Storms sank ${hk(s.stormLoss)} of cargo you hadn't insured. Insurance costs a little every trip so one bad trip can't wipe you out: that's the trade-off.`;
  if (s.delivered) return `Your contract fixed the price before you sailed, so the market could not move against you. That is a forward contract: you give up a possible higher price to be sure of this one. Fuel took ${hk(s.fuelPaid)}.`;
  return `Every crate you sold lowered the price a little: that's supply and demand. Your ${s.total} voyages made ${hk(profit(s))}${s.level === 'entry' ? `, after ${hk(s.insurancePaid)} on insurance` : `, and ${hk(s.tariffPaid)} went on tariffs and ${hk(s.insurancePaid)} on insurance`}.`;
}
