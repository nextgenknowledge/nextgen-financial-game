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
import type { Difficulty } from '../types';

export const YEARS = 25;
export const SEEDS_PER_YEAR = 3;
export const SEED = 500;
export const SEED_SECONDS = 1.5;
export const YEAR_SECONDS = SEEDS_PER_YEAR * SEED_SECONDS;
export const SAVINGS_RATE = 0.03;
export const CD_RATE = 0.045;
export const CD_LOCK = 3;
export const CD_PENALTY = 0.1;
export const INDEX_AVG = 0.08;
export const STORM_DROP = 0.3;
export const DEBT_RATE = 0.25;
/** Advanced: a house deposit you know is coming, right after a storm. */
export const HOUSE_YEAR = 14;
export const HOUSE_COST = 9000;
const SETUP = {
  /** Entry: fifteen years, two seeds a year, more time for each. */
  entry: { years: 15, seeds: 2, seed: 750, seconds: 2.1, storms: [5, 6, 9, 10], stormCount: 2, bills: [4, 7, 8, 12, 13], billCount: 2, target: 31_000 },
  advanced: { years: 22, seeds: 3, seed: SEED, seconds: 1.4, storms: [5, 6, 7, 18], stormCount: 1, bills: [4, 9, 10, 11, 17, 19, 20], billCount: 2, target: 61_000 },
  base: { years: YEARS, seeds: SEEDS_PER_YEAR, seed: SEED, seconds: SEED_SECONDS, storms: [4, 5, 6, 9, 10, 13, 14, 17, 18, 21, 22], stormCount: 3, bills: [3, 7, 8, 11, 12, 15, 16, 19, 20, 23], billCount: 3, target: 72_000 },
};

export type Bed = 'savings' | 'cd' | 'index';
export const BEDS: { id: Bed; name: string; icon: string; what: string }[] = [
  { id: 'savings', name: 'Savings account', icon: '🐷', what: `${SAVINGS_RATE * 100}% a year. Safe, take it out any time.` },
  { id: 'cd', name: 'CD', icon: '🔒', what: `${CD_RATE * 100}% a year, locked ${CD_LOCK} years. Early: ${CD_PENALTY * 100}% penalty.` },
  { id: 'index', name: 'Index fund', icon: '🌳', what: `About ${INDEX_AVG * 100}% a year on average. Storms knock it down, then it regrows.` },
];

export interface Emergency {
  /** Advanced: the deposit you were saving for. */
  house?: boolean;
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
  level?: Difficulty;
  years: number;
  seeds: number;
  seedValue: number;
  seedSeconds: number;
  /** What savings and a new CD pay each year. On Advanced the central bank moves them. */
  savingsRates: number[];
  cdRates: number[];
  cutYear: number;
  housePaid: number;
  houseShort: number;
  year: number;
  t: number;
  seedT: number;
  seed: boolean;
  savings: number;
  cds: { amount: number; until: number; rate: number }[];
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

export function newGarden(rng: Rng, level?: Difficulty): GardenState {
  const set = SETUP[level ?? 'base'];
  const YEARS = set.years;
  const hard = level === 'advanced';
  const stormYears = [...rng.shuffle([...set.storms]).slice(0, set.stormCount), ...(hard ? [HOUSE_YEAR - 1] : [])].sort((a, b) => a - b);
  const emergencyYears = [...rng.shuffle([...set.bills]).slice(0, set.billCount), ...(hard ? [HOUSE_YEAR] : [])].sort((a, b) => a - b);
  // Index returns: noisy years around the average, a crash in storm years and a strong rebound after
  const returns: number[] = [];
  for (let y = 1; y <= YEARS; y++) {
    if (stormYears.includes(y)) returns.push(-STORM_DROP);
    else if (stormYears.includes(y - 1)) returns.push(0.24);
    else returns.push(INDEX_AVG + 0.04 + rng.range(-0.06, 0.06));
  }
  // Advanced: savings and new CDs pay well at first, then the central bank cuts rates
  const cutYear = hard ? rng.int(8, 10) : 99;
  const over = (high: number, low: number, back: number) => Array.from({ length: YEARS }, (_, i) => (i + 1 < cutYear ? high : i + 1 < cutYear + 8 ? low : back));
  const savingsRates = hard ? over(0.045, 0.01, 0.03) : Array.from({ length: YEARS }, () => SAVINGS_RATE);
  const cdRates = hard ? over(0.055, 0.02, 0.04) : Array.from({ length: YEARS }, () => CD_RATE);
  return { level, years: YEARS, seeds: set.seeds, seedValue: set.seed, seedSeconds: set.seconds, savingsRates, cdRates, cutYear, housePaid: 0, houseShort: 0, year: 1, t: 0, seedT: 0, seed: true, savings: 0, cds: [], index: 0, jar: 0, debt: 0, contributed: 0, pending: null, storms: [], stormYears, emergencyYears, stormNow: false, dugUp: 0, penalties: 0, lostToStorms: 0, returns, log: [], done: false };
}

const at = (list: number[], s: GardenState) => list[Math.min(s.year, s.years) - 1];
export const savingsRate = (s: GardenState) => at(s.savingsRates, s);
export const cdRate = (s: GardenState) => at(s.cdRates, s);
/** Advanced CDs lock for longer, so a good rate lasts and a mistimed one hurts. */
export const cdLock = (s: GardenState) => (s.level === 'advanced' ? 5 : CD_LOCK);
export const cdTotal = (s: GardenState) => s.cds.reduce((a, c) => a + c.amount, 0);
export const cdUnlocked = (s: GardenState) => s.cds.filter((c) => c.until <= s.year).reduce((a, c) => a + c.amount, 0);
export const total = (s: GardenState) => s.savings + cdTotal(s) + s.index + s.jar - s.debt;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Plant the falling seed in a bed. */
export function plant(s: GardenState, bed: Bed): boolean {
  if (!s.seed || s.pending || s.done) return false;
  s.seed = false;
  s.contributed += s.seedValue;
  if (bed === 'savings') s.savings += s.seedValue;
  else if (bed === 'cd') s.cds.push({ amount: s.seedValue, until: s.year + cdLock(s), rate: cdRate(s) });
  else s.index += s.seedValue;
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
  const { e } = s.pending;
  // Selling trees right after a storm locks the loss in
  if (bed === 'index' && s.stormNow) s.dugUp += Math.min(s.index, e.cost);
  let owed = withdraw(s, bed, e.cost);
  // The deposit is planned: top it up from savings before touching a credit card
  if (e.house && owed > 0) {
    const more = Math.min(s.savings, owed);
    s.savings -= more;
    s.debt -= more;
    owed -= more;
  }
  if (e.house) Object.assign(s, { housePaid: e.cost - owed, houseShort: owed });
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

export type GardenEvent = { kind: 'seed' } | { kind: 'jar' } | { kind: 'year'; year: number } | { kind: 'storm'; lost: number } | { kind: 'emergency'; e: Emergency } | { kind: 'rates'; when: 'soon' | 'cut' | 'up' } | { kind: 'done' };

export function tick(s: GardenState, dt: number, rng: Rng): GardenEvent[] {
  const ev: GardenEvent[] = [];
  if (s.done || s.pending) return ev;
  s.t += dt;
  s.seedT += dt;
  const yearSeconds = s.seeds * s.seedSeconds;
  if (s.seedT >= s.seedSeconds) {
    s.seedT = 0;
    if (s.seed) {
      s.seed = false;
      s.jar += s.seedValue;
      s.contributed += s.seedValue;
      ev.push({ kind: 'jar' });
    }
    if (s.t < yearSeconds - 0.01) {
      s.seed = true;
      ev.push({ kind: 'seed' });
    }
  }
  if (s.t >= yearSeconds - 0.01) endYear(s, ev, rng);
  return ev;
}

function endYear(s: GardenState, ev: GardenEvent[], rng: Rng) {
  s.t = 0;
  s.seedT = 0;
  const y = s.year;
  s.savings = r2(s.savings * (1 + savingsRate(s)));
  for (const c of s.cds) c.amount = r2(c.amount * (1 + c.rate));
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
  if (s.year > s.years) {
    s.done = true;
    ev.push({ kind: 'done' });
    return;
  }
  ev.push({ kind: 'year', year: s.year });
  if (s.year === s.cutYear - 2) ev.push({ kind: 'rates', when: 'soon' });
  else if (s.year === s.cutYear) ev.push({ kind: 'rates', when: 'cut' });
  else if (s.year === s.cutYear + 8) ev.push({ kind: 'rates', when: 'up' });
  s.seed = true;
  ev.push({ kind: 'seed' });
  if (r < 0) {
    s.lostToStorms += before - s.index;
    s.storms.push(y);
    ev.push({ kind: 'storm', lost: before - s.index });
    if (s.index > 0) s.pending = { kind: 'storm' };
  }
  if (s.emergencyYears.includes(s.year)) {
    const e = s.level === 'advanced' && s.year === HOUSE_YEAR ? { name: 'Your house deposit is due', cost: HOUSE_COST, house: true } : rng.pick(EMERGENCIES);
    // The deposit cannot wait for the storm question
    if (e.house) s.pending = null;
    if (s.pending) s.emergencyYears = s.emergencyYears.map((x) => (x === s.year ? x + 1 : x));
    else {
      s.pending = { kind: 'emergency', e };
      ev.push({ kind: 'emergency', e });
    }
  }
}

export const finished = (s: GardenState) => s.done;
/** Planting every seed in savings: the safe baseline the debrief compares with. */
export function allSavings(s?: GardenState): number {
  let v = 0;
  if (s) for (let y = 0; y < s.years; y++) v = (v + s.seedValue * s.seeds) * (1 + s.savingsRates[y]);
  else for (let y = 0; y < YEARS; y++) v = (v + SEED * SEEDS_PER_YEAR) * (1 + SAVINGS_RATE);
  return Math.round(v);
}
/** What the money left at the end would buy at today's prices, at 2.5% inflation. */
export const realValue = (s: GardenState) => total(s) / 1.025 ** s.years;

/** Planting everything in savings (less a few emergencies) scores about 40; the target (a patient index-heavy mix) scores 100. */
export function gardenScore(s: GardenState): number {
  const base = (allSavings(s) - (s.level === 'advanced' ? HOUSE_COST * 1.2 : 0)) * 0.88;
  const target = SETUP[s.level ?? 'base'].target;
  // Not having the deposit on the day costs up to 20 points
  const missed = (s.houseShort / HOUSE_COST) * 20;
  return Math.round(Math.max(0, Math.min(100, 40 + ((total(s) - base) / (target - base)) * 60 - missed)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: GardenState): string | undefined {
  if (gardenScore(s) >= 45) return undefined;
  if (s.houseShort > 500) return `You knew the ${usd(HOUSE_COST)} house deposit was due in year ${HOUSE_YEAR}, but ${usd(s.houseShort)} of it had to go on a credit card. Money with a date on it belongs somewhere safe.`;
  if (s.jar > s.contributed * 0.3) return `${usd(s.jar)} sat in the jar earning nothing. Money that isn't planted can't grow.`;
  if (s.dugUp > 0) return `You dug up ${usd(s.dugUp)} of index trees in a storm, selling at the bottom, and missed the rebound the next year.`;
  if (s.debt > 0) return `An emergency went on a credit card at ${DEBT_RATE * 100}% a year, and you still owe ${usd(s.debt)}.`;
  if (s.index < total(s) * 0.3) return `Most of your money was in savings and CDs at 3 to 4.5%. Over ${s.years} years, the index grove's higher growth would have made far more.`;
  return `Your garden reached ${usd(total(s))}. Plant every seed, keep some cash for emergencies and let the index trees ride out storms.`;
}

export function takeaway(s: GardenState): string {
  const safe = allSavings(s);
  const t = total(s);
  if (s.level === 'advanced') return s.dugUp > 1000 ? `You sold ${usd(s.dugUp)} of index trees right after a storm, and missed the rebound the next year. The date of the deposit was known from the start, so that money could have sat in a CD that unlocked in time: match the investment to the day you need it.` : `Your garden is worth ${usd(t)}, which buys what ${usd(realValue(s))} buys today after 2.5% inflation. CDs you planted before the rate cut kept paying 5.5% while savings fell to 1%: locking in a rate is worth most just before rates drop.`;
  if (s.level === 'entry' && t < safe) return `You planted ${usd(s.contributed)} and it grew to ${usd(t)}. Next time, fill savings for emergencies first, then plant index trees: over many years they usually grow about twice as fast as savings.`;
  return `You planted ${usd(s.contributed)} over ${s.years} years and it grew to ${usd(t)}. Planting everything in the 3% savings bed would have reached ${usd(safe)}: compound growth rewards time, and a higher rate makes a big difference over decades.`;
}
