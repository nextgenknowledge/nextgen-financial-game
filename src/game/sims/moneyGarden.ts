/**
 * Money Garden (Savings Garden): twenty-five years of saving, a few seconds a year. Seed money falls
 * three times a year and you plant it: the savings bed (safe, 3% a year, take it out any time),
 * the CD bed (4.5%, but each planting is locked for 3 years and pulling it early costs a penalty)
 * or the index-fund grove (about 8% a year on average, but storms knock it down before it
 * regrows). A seed you don't plant goes in the jar, which earns nothing. Storms ask whether to
 * hold or dig the trees up (selling low), and emergencies need cash from somewhere. Pure model
 * (tests/sims/moneyGarden.test.ts); the screen is src/activities/kinds/games/MoneyGarden.tsx.
 */
import type { Rng } from '../rng';

export const YEARS = 25;
export const SEEDS_PER_YEAR = 3;
export const SEED = 500;
export const SEED_SECONDS = 2.4;
export const YEAR_SECONDS = SEEDS_PER_YEAR * SEED_SECONDS;
export const SAVINGS_RATE = 0.03;
export const CD_RATE = 0.045;
export const CD_LOCK = 3;
export const CD_PENALTY = 0.1;
export const INDEX_AVG = 0.08;
export const STORM_DROP = 0.3;
export const DEBT_RATE = 0.25;

export type Bed = 'savings' | 'cd' | 'index';
export const BEDS: { id: Bed; name: string; icon: string; what: string }[] = [
  { id: 'savings', name: 'Savings account', icon: '🐷', what: `${SAVINGS_RATE * 100}% a year. Safe, take it out any time.` },
  { id: 'cd', name: 'CD', icon: '🔒', what: `${CD_RATE * 100}% a year, locked ${CD_LOCK} years. Early: ${CD_PENALTY * 100}% penalty.` },
  { id: 'index', name: 'Index fund', icon: '🌳', what: `About ${INDEX_AVG * 100}% a year on average. Storms knock it down, then it regrows.` },
];

export interface Emergency {
  name: string;
  cost: number;
}
const EMERGENCIES: Emergency[] = [
  { name: 'The car needs a new transmission', cost: 2500 },
  { name: 'A trip to the emergency room', cost: 1800 },
  { name: 'Your laptop dies right before exams', cost: 1200 },
  { name: 'The landlord keeps your deposit', cost: 1500 },
];

export interface GardenState {
  year: number;
  t: number;
  seedT: number;
  seed: boolean;
  savings: number;
  cds: { amount: number; until: number }[];
  index: number;
  jar: number;
  debt: number;
  contributed: number;
  pending: { kind: 'storm' } | { kind: 'emergency'; e: Emergency } | null;
  storms: number[];
  stormYears: number[];
  emergencyYears: number[];
  stormNow: boolean;
  dugUp: number;
  penalties: number;
  lostToStorms: number;
  returns: number[];
  log: { year: number; total: number }[];
  done: boolean;
}

export function newGarden(rng: Rng): GardenState {
  const stormYears = rng.shuffle([4, 5, 6, 9, 10, 13, 14, 17, 18, 21, 22]).slice(0, 3).sort((a, b) => a - b);
  const emergencyYears = rng.shuffle([3, 7, 8, 11, 12, 15, 16, 19, 20, 23]).slice(0, 3).sort((a, b) => a - b);
  // Index returns: noisy years around the average, a crash in storm years and a strong rebound after
  const returns: number[] = [];
  for (let y = 1; y <= YEARS; y++) {
    if (stormYears.includes(y)) returns.push(-STORM_DROP);
    else if (stormYears.includes(y - 1)) returns.push(0.24);
    else returns.push(INDEX_AVG + 0.04 + rng.range(-0.06, 0.06));
  }
  return { year: 1, t: 0, seedT: 0, seed: true, savings: 0, cds: [], index: 0, jar: 0, debt: 0, contributed: 0, pending: null, storms: [], stormYears, emergencyYears, stormNow: false, dugUp: 0, penalties: 0, lostToStorms: 0, returns, log: [], done: false };
}

export const cdTotal = (s: GardenState) => s.cds.reduce((a, c) => a + c.amount, 0);
export const cdUnlocked = (s: GardenState) => s.cds.filter((c) => c.until <= s.year).reduce((a, c) => a + c.amount, 0);
export const total = (s: GardenState) => s.savings + cdTotal(s) + s.index + s.jar - s.debt;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Plant the falling seed in a bed. */
export function plant(s: GardenState, bed: Bed): boolean {
  if (!s.seed || s.pending || s.done) return false;
  s.seed = false;
  s.contributed += SEED;
  if (bed === 'savings') s.savings += SEED;
  else if (bed === 'cd') s.cds.push({ amount: SEED, until: s.year + CD_LOCK });
  else s.index += SEED;
  return true;
}

/** Take cash out of a bed (for an emergency). Returns how much it really cost the garden. */
function withdraw(s: GardenState, bed: Bed, need: number): number {
  // Cash in the jar is used first
  const fromJar = Math.min(s.jar, need);
  s.jar -= fromJar;
  let left = need - fromJar;
  if (bed === 'savings') {
    const take = Math.min(s.savings, left);
    s.savings -= take;
    left -= take;
  } else if (bed === 'index') {
    const take = Math.min(s.index, left);
    s.index -= take;
    left -= take;
  } else {
    // Unlocked CDs first, then break locked ones and pay the penalty
    s.cds.sort((a, b) => a.until - b.until);
    for (const c of s.cds) {
      if (left <= 0) break;
      const early = c.until > s.year;
      const fee = early ? CD_PENALTY : 0;
      const gives = c.amount * (1 - fee);
      const use = Math.min(gives, left);
      const spent = use / (1 - fee);
      c.amount -= spent;
      s.penalties += spent - use;
      left -= use;
    }
    s.cds = s.cds.filter((c) => c.amount > 0.01);
  }
  // Whatever the bed couldn't cover goes on a credit card
  if (left > 0) s.debt += left;
  return left;
}

export const ORDER: Bed[] = ['savings', 'cd', 'index'];
/** Pay for an emergency from a bed. Returns the part that went on the card. */
export function payEmergency(s: GardenState, bed: Bed): number {
  if (s.pending?.kind !== 'emergency') return 0;
  const owed = withdraw(s, bed, s.pending.e.cost);
  s.pending = null;
  return owed;
}

/** In a storm: hold on (the trees regrow) or dig them up (sell at the bottom into savings). */
export function decideStorm(s: GardenState, dig: boolean) {
  if (s.pending?.kind !== 'storm') return;
  s.pending = null;
  if (dig) {
    s.dugUp += s.index;
    s.savings += s.index;
    s.index = 0;
  }
}

export type GardenEvent = { kind: 'seed' } | { kind: 'jar' } | { kind: 'year'; year: number } | { kind: 'storm'; lost: number } | { kind: 'emergency'; e: Emergency } | { kind: 'done' };

export function tick(s: GardenState, dt: number, rng: Rng): GardenEvent[] {
  const ev: GardenEvent[] = [];
  if (s.done || s.pending) return ev;
  s.t += dt;
  s.seedT += dt;
  if (s.seedT >= SEED_SECONDS) {
    s.seedT = 0;
    if (s.seed) {
      s.seed = false;
      s.jar += SEED;
      s.contributed += SEED;
      ev.push({ kind: 'jar' });
    }
    if (s.t < YEAR_SECONDS - 0.01) {
      s.seed = true;
      ev.push({ kind: 'seed' });
    }
  }
  if (s.t >= YEAR_SECONDS - 0.01) endYear(s, ev, rng);
  return ev;
}

function endYear(s: GardenState, ev: GardenEvent[], rng: Rng) {
  s.t = 0;
  s.seedT = 0;
  const y = s.year;
  s.savings = r2(s.savings * (1 + SAVINGS_RATE));
  for (const c of s.cds) c.amount = r2(c.amount * (1 + CD_RATE));
  s.debt = r2(s.debt * (1 + DEBT_RATE));
  // Pay down card debt from savings first: it costs far more than savings earn
  for (const k of ['jar', 'savings'] as const) {
    const pay = Math.min(s.debt, s[k]);
    s.debt -= pay;
    s[k] -= pay;
  }
  const r = s.returns[y - 1];
  const before = s.index;
  s.index = r2(s.index * (1 + r));
  s.stormNow = r < 0;
  s.log.push({ year: y, total: total(s) });
  s.year++;
  if (s.year > YEARS) {
    s.done = true;
    ev.push({ kind: 'done' });
    return;
  }
  ev.push({ kind: 'year', year: s.year });
  s.seed = true;
  ev.push({ kind: 'seed' });
  if (r < 0) {
    s.lostToStorms += before - s.index;
    s.storms.push(y);
    ev.push({ kind: 'storm', lost: before - s.index });
    if (s.index > 0) s.pending = { kind: 'storm' };
  }
  if (s.emergencyYears.includes(s.year)) {
    const e = rng.pick(EMERGENCIES);
    if (s.pending) s.emergencyYears = s.emergencyYears.map((x) => (x === s.year ? x + 1 : x));
    else {
      s.pending = { kind: 'emergency', e };
      ev.push({ kind: 'emergency', e });
    }
  }
}

export const finished = (s: GardenState) => s.done;
/** Planting every seed in savings: the safe baseline the debrief compares with. */
export function allSavings(): number {
  let v = 0;
  for (let y = 0; y < YEARS; y++) v = (v + SEED * SEEDS_PER_YEAR) * (1 + SAVINGS_RATE);
  return Math.round(v);
}
export const TARGET = 72_000;

/** Planting everything in savings (less a few emergencies) scores about 40; the target (a patient index-heavy mix) scores 100. */
export function gardenScore(s: GardenState): number {
  const base = allSavings() * 0.88;
  return Math.round(Math.max(0, Math.min(100, 40 + ((total(s) - base) / (TARGET - base)) * 60)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: GardenState): string | undefined {
  if (gardenScore(s) >= 45) return undefined;
  if (s.jar > s.contributed * 0.3) return `${usd(s.jar)} sat in the jar earning nothing. Money that isn't planted can't grow.`;
  if (s.dugUp > 0) return `You dug up ${usd(s.dugUp)} of index trees in a storm, selling at the bottom, and missed the rebound the next year.`;
  if (s.debt > 0) return `An emergency went on a credit card at ${DEBT_RATE * 100}% a year, and you still owe ${usd(s.debt)}.`;
  if (s.index < total(s) * 0.3) return `Most of your money was in savings and CDs at 3 to 4.5%. Over 25 years, the index grove's higher growth would have made far more.`;
  return `Your garden reached ${usd(total(s))}. Plant every seed, keep some cash for emergencies and let the index trees ride out storms.`;
}

export function takeaway(s: GardenState): string {
  const safe = allSavings();
  const t = total(s);
  return `You planted ${usd(s.contributed)} over 25 years and it grew to ${usd(t)}. Planting everything in the 3% savings bed would have reached ${usd(safe)}: compound growth rewards time, and a higher rate makes a big difference over decades.`;
}
