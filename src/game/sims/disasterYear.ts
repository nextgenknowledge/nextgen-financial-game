/**
 * Disaster Year (Insurance Office): two years on a board game of everyday risks, eight seasons of
 * six rolls each. Before every season you pick your coverage cards (premium against deductible):
 * phone protection, car (liability only, or full cover with a high or low deductible), health (none,
 * a high-deductible bronze plan or a low-deductible gold plan), renters insurance, and a flood
 * add-on (renters insurance doesn't cover floods: read the fine print). Then roll across the board.
 * Each run holds the same handful of disasters at random spots, so staying covered for the big ones
 * pays and insuring small things mostly doesn't. Whatever cash can't cover goes on a card at 24%.
 * Pure model (tests/sims/disasterYear.test.ts); the screen is src/activities/kinds/games/DisasterYear.tsx.
 */
import type { Rng } from '../rng';

export const SEASONS = 8;
export const ROLLS = 6;
export const ROLL_SECONDS = 2.2;
export const START_CASH = 2500;
export const INCOME = 3600;
export const LIVING = 2400;
export const CARD_RATE = 0.24;

export type Line = 'phone' | 'car' | 'health' | 'renters' | 'flood';
export interface Option {
  name: string;
  premium: number;
  deductible: number;
  covers: boolean;
}
export const LINES: { id: Line; name: string; icon: string; options: Option[] }[] = [
  { id: 'phone', name: 'Phone protection', icon: '📱', options: [{ name: 'None', premium: 0, deductible: 0, covers: false }, { name: 'Covered', premium: 50, deductible: 150, covers: true }] },
  {
    id: 'car',
    name: 'Car',
    icon: '🚗',
    options: [
      { name: 'Liability only (the law)', premium: 110, deductible: 0, covers: false },
      { name: 'Full, $1,000 deductible', premium: 180, deductible: 1000, covers: true },
      { name: 'Full, $250 deductible', premium: 300, deductible: 250, covers: true },
    ],
  },
  {
    id: 'health',
    name: 'Health',
    icon: '🩺',
    options: [
      { name: 'None', premium: 0, deductible: 0, covers: false },
      { name: 'Bronze, $3,000 deductible', premium: 250, deductible: 3000, covers: true },
      { name: 'Gold, $500 deductible', premium: 650, deductible: 500, covers: true },
    ],
  },
  { id: 'renters', name: 'Renters', icon: '🏠', options: [{ name: 'None', premium: 0, deductible: 0, covers: false }, { name: 'Covered', premium: 40, deductible: 500, covers: true }] },
  { id: 'flood', name: 'Flood add-on', icon: '🌧', options: [{ name: 'None', premium: 0, deductible: 0, covers: false }, { name: 'Covered', premium: 30, deductible: 500, covers: true }] },
];

export interface Tile {
  kind: 'calm' | 'bonus' | 'risk';
  line?: Line;
  label: string;
  icon: string;
  cost: number;
}
/** The disasters every run holds (only where they land changes). */
const DISASTERS: Tile[] = [
  { kind: 'risk', line: 'phone', label: 'Phone dropped in the river', icon: '📱', cost: 400 },
  { kind: 'risk', line: 'car', label: 'Fender bender: your car needs $4,000 of repairs', icon: '🚗', cost: 4000 },
  { kind: 'risk', line: 'health', label: 'Broken leg: $15,000 hospital bill', icon: '🩺', cost: 15000 },
  { kind: 'risk', line: 'renters', label: 'Break-in: laptop, bike and TV stolen', icon: '🔓', cost: 5000 },
  { kind: 'risk', line: 'flood', label: 'Flash flood soaks your apartment', icon: '🌧', cost: 8000 },
];
const SMALL: Tile[] = [
  { kind: 'risk', label: 'Cracked phone screen', icon: '📱', cost: 120, line: 'phone' },
  { kind: 'risk', label: 'Dentist visit', icon: '🩺', cost: 250, line: 'health' },
  { kind: 'risk', label: 'Flat tire', icon: '🚗', cost: 150, line: 'car' },
];
const CALM: Tile[] = [
  { kind: 'calm', label: 'A quiet week', icon: '☀', cost: 0 },
  { kind: 'calm', label: 'Nothing goes wrong', icon: '☀', cost: 0 },
  { kind: 'bonus', label: 'Extra shift: +$150', icon: '💵', cost: -150 },
];

export interface DisasterState {
  season: number;
  phase: 'plan' | 'roll' | 'done';
  t: number;
  roll: number;
  board: Tile[][];
  pick: Record<Line, number>;
  cash: number;
  debt: number;
  premiums: number;
  outOfPocket: number;
  claimsPaid: number;
  uncovered: { label: string; cost: number }[];
  last: { tile: Tile; paid: number; covered: number } | null;
  done: boolean;
  /** Claims history (unlocked at the Storm Desk): every claim raises that line's premium by RERATE. */
  rerate: boolean;
  load: Record<Line, number>;
}

export const RERATE = 0.3;

export function newDisaster(rng: Rng, opts: { rerate?: boolean } = {}): DisasterState {
  // Spread the five disasters and three small costs over the 48 squares, the rest calm
  const squares: Tile[] = [...DISASTERS, ...SMALL, ...SMALL];
  while (squares.length < SEASONS * ROLLS) squares.push(rng.pick(CALM));
  const order = rng.shuffle(squares);
  // Keep the first season gentle so you see how the board works before a disaster
  const firstBig = order.findIndex((x) => DISASTERS.includes(x));
  if (firstBig < ROLLS) {
    const swap = order.findIndex((x, i) => i >= ROLLS && !DISASTERS.includes(x));
    [order[firstBig], order[swap]] = [order[swap], order[firstBig]];
  }
  const board: Tile[][] = [];
  for (let k = 0; k < SEASONS; k++) board.push(order.slice(k * ROLLS, k * ROLLS + ROLLS));
  return { season: 1, phase: 'plan', t: 0, roll: 0, board, pick: { phone: 0, car: 0, health: 0, renters: 0, flood: 0 }, cash: START_CASH, debt: 0, premiums: 0, outOfPocket: 0, claimsPaid: 0, uncovered: [], last: null, done: false, rerate: !!opts.rerate, load: { phone: 1, car: 1, health: 1, renters: 1, flood: 1 } };
}

export const option = (s: DisasterState, line: Line) => LINES.find((l) => l.id === line)!.options[s.pick[line]];
/** An option's premium after any claims on that line have pushed it up. */
export const linePremium = (s: DisasterState, line: Line, o: Option) => Math.round(o.premium * s.load[line]);
export const premium = (s: DisasterState) => LINES.reduce((a, l) => a + linePremium(s, l.id, l.options[s.pick[l.id]]), 0);
export const netWorth = (s: DisasterState) => Math.round(s.cash - s.debt);

export function setPick(s: DisasterState, line: Line, ix: number) {
  if (s.phase !== 'plan') return;
  const n = LINES.find((l) => l.id === line)!.options.length;
  s.pick[line] = ((ix % n) + n) % n;
}

function spend(s: DisasterState, amount: number) {
  if (amount <= 0) {
    s.cash -= amount;
    return;
  }
  const fromCash = Math.min(Math.max(0, s.cash), amount);
  s.cash -= fromCash;
  s.debt += amount - fromCash;
}

/** Start the season: pay this season's premiums and earn this season's pay, minus living costs. */
export function startSeason(s: DisasterState) {
  if (s.phase !== 'plan') return;
  const p = premium(s);
  s.premiums += p;
  s.cash += INCOME - LIVING;
  spend(s, p);
  // Pay down card debt from cash first
  const pay = Math.min(s.debt, Math.max(0, s.cash - 300));
  s.debt -= pay;
  s.cash -= pay;
  s.phase = 'roll';
  s.t = 0;
  s.roll = 0;
  s.last = null;
}

/** What a tile costs you with today's coverage, and what the insurer pays. */
export function settle(s: DisasterState, tile: Tile): { paid: number; covered: number } {
  if (tile.kind !== 'risk' || !tile.line) return { paid: tile.cost, covered: 0 };
  const o = option(s, tile.line);
  // Liability-only car cover still pays the other driver, but not your own repairs
  if (!o.covers) return { paid: tile.cost, covered: 0 };
  const paid = Math.min(tile.cost, o.deductible);
  return { paid, covered: tile.cost - paid };
}

export type DisasterEvent = { kind: 'land'; tile: Tile; paid: number; covered: number; rerated: boolean } | { kind: 'season'; season: number } | { kind: 'done' };

/** Roll to the next square (the screen calls it on a timer or when you press Space). */
export function roll(s: DisasterState): DisasterEvent[] {
  const ev: DisasterEvent[] = [];
  if (s.phase !== 'roll') return ev;
  const tile = s.board[s.season - 1][s.roll];
  const { paid, covered } = settle(s, tile);
  spend(s, paid);
  if (tile.kind === 'risk') {
    s.outOfPocket += paid;
    s.claimsPaid += covered;
    if (!covered && tile.cost >= 1000) s.uncovered.push({ label: tile.label, cost: tile.cost });
  }
  const rerated = s.rerate && covered > 0 && !!tile.line;
  if (rerated) s.load[tile.line!] = Math.round(s.load[tile.line!] * (1 + RERATE) * 100) / 100;
  s.last = { tile, paid, covered };
  ev.push({ kind: 'land', tile, paid, covered, rerated });
  s.roll++;
  s.t = 0;
  if (s.roll >= ROLLS) {
    // Card interest for the season
    s.debt = Math.round(s.debt * (1 + CARD_RATE / 4));
    s.season++;
    if (s.season > SEASONS) {
      s.phase = 'done';
      s.done = true;
      ev.push({ kind: 'done' });
    } else {
      s.phase = 'plan';
      ev.push({ kind: 'season', season: s.season });
    }
  }
  return ev;
}

export function tick(s: DisasterState, dt: number): DisasterEvent[] {
  if (s.phase !== 'roll') return [];
  s.t += dt;
  return s.t >= ROLL_SECONDS ? roll(s) : [];
}

export const finished = (s: DisasterState) => s.done;
export const TARGET = 4500;
export const FLOOR = -6000;

export function disasterScore(s: DisasterState): number {
  return Math.round(Math.max(0, Math.min(100, ((netWorth(s) - FLOOR) / (TARGET - FLOOR)) * 100)));
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

export function lossCause(s: DisasterState): string | undefined {
  if (disasterScore(s) >= 45) return undefined;
  const big = [...s.uncovered].sort((a, b) => b.cost - a.cost)[0];
  if (big) return `${big.label} cost you ${usd(big.cost)} with no cover. One uninsured disaster can wipe out years of saving.`;
  if (s.debt > 0) return `Deductibles and bills went on a credit card at ${CARD_RATE * 100}%. Keep enough cash to pay your deductibles.`;
  return `You paid ${usd(s.premiums)} in premiums. Low deductibles and cover for small things cost more than they save.`;
}

export function takeaway(s: DisasterState): string {
  const small = s.rerate ? LINES.filter((l) => s.load[l.id] > 1).length : 0;
  if (small) return `Every claim pushed that cover's price up ${RERATE * 100}% for good, so claiming a small loss can cost more in future premiums than it pays out. That is why people choose bigger deductibles and pay small bills themselves: insurance is for the losses you could not survive.`;
  return `You paid ${usd(s.premiums)} in premiums, and your insurers paid ${usd(s.claimsPaid)} of claims for you. Insurance pools everyone's premiums to pay for the few big disasters: cover the costs you couldn't survive, and pay small ones yourself.`;
}
