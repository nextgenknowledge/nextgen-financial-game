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
import type { Difficulty } from '../types';

export const SEASONS = 8;
export const ROLLS = 6;
export const ROLL_SECONDS = 2.2;
export const START_CASH = 2500;
export const INCOME = 3600;
export const LIVING = 2400;
export const CARD_RATE = 0.24;
const SETUP = {
  /** Entry: one year, four covers to think about, and no fine print. */
  entry: { seasons: 4, rolls: 5, seconds: 2, target: 2400, floor: -7000 },
  advanced: { seasons: 6, rolls: 6, seconds: 1.7, target: 1300, floor: -7500 },
  base: { seasons: SEASONS, rolls: ROLLS, seconds: ROLL_SECONDS, target: 4500, floor: -6000 },
};
/** Advanced: health plans can only be changed in these seasons (open enrollment). */
export const ENROLL = [1, 5];

export type Line = 'phone' | 'car' | 'health' | 'renters' | 'flood';
export interface Option {
  name: string;
  premium: number;
  deductible: number;
  covers: boolean;
  /** Advanced: after the deductible you still pay this share, up to a yearly most. */
  share?: number;
  most?: number;
}
export interface Cover {
  id: Line;
  name: string;
  icon: string;
  options: Option[];
}
export const LINES: Cover[] = [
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

const NONE: Option = { name: 'None', premium: 0, deductible: 0, covers: false };
const EASY: Cover[] = [
  { id: 'phone', name: 'Phone', icon: '📱', options: [NONE, { name: 'Covered', premium: 50, deductible: 150, covers: true }] },
  { id: 'car', name: 'Your car', icon: '🚗', options: [NONE, { name: 'Covered', premium: 110, deductible: 1000, covers: true }] },
  { id: 'health', name: 'Health', icon: '🩺', options: [NONE, { name: 'Covered', premium: 300, deductible: 1500, covers: true }] },
  { id: 'renters', name: 'Things at home', icon: '🏠', options: [NONE, { name: 'Covered', premium: 40, deductible: 500, covers: true }] },
];
const HARD: Cover[] = LINES.map((l) =>
  l.id === 'car'
    ? { ...l, options: [{ ...l.options[0], name: 'Other driver only (the law)' }, ...l.options.slice(1)] }
    : l.id !== 'health'
    ? l
    : {
        ...l,
        options: [
          NONE,
          { name: 'Bronze, $3,000 deductible, then 20%', premium: 250, deductible: 3000, covers: true, share: 0.2, most: 4500 },
          { name: 'Gold, $500 deductible, then 10%', premium: 800, deductible: 500, covers: true, share: 0.1, most: 1500 },
        ],
      },
);
export const linesFor = (level?: Difficulty) => (level === 'entry' ? EASY : level ? HARD : LINES);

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
  level?: Difficulty;
  lines: Cover[];
  seasons: number;
  rolls: number;
  /** Advanced: the season you bought flood cover. It starts the season after. */
  floodSince: number | null;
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

export function newDisaster(rng: Rng, opts: { rerate?: boolean; level?: Difficulty } = {}): DisasterState {
  const { seasons, rolls } = SETUP[opts.level ?? 'base'];
  const lines = linesFor(opts.level);
  // Spread the disasters and small costs over the squares, the rest calm
  const squares: Tile[] = [...DISASTERS.filter((x) => lines.some((l) => l.id === x.line)), ...SMALL, ...(opts.level ? [] : SMALL)];
  while (squares.length < seasons * rolls) squares.push(rng.pick(CALM));
  const order = rng.shuffle(squares);
  // Keep the first season gentle so you see how the board works before a disaster
  for (let k = 0; k < (opts.level ? DISASTERS.length : 1); k++) {
    const firstBig = order.findIndex((x) => DISASTERS.includes(x));
    if (firstBig >= rolls) break;
    const swap = order.findIndex((x, i) => i >= rolls && !DISASTERS.includes(x));
    [order[firstBig], order[swap]] = [order[swap], order[firstBig]];
  }
  const board: Tile[][] = [];
  for (let k = 0; k < seasons; k++) board.push(order.slice(k * rolls, k * rolls + rolls));
  return { level: opts.level, lines, seasons, rolls, floodSince: null, season: 1, phase: 'plan', t: 0, roll: 0, board, pick: { phone: 0, car: 0, health: 0, renters: 0, flood: 0 }, cash: START_CASH, debt: 0, premiums: 0, outOfPocket: 0, claimsPaid: 0, uncovered: [], last: null, done: false, rerate: !!opts.rerate, load: { phone: 1, car: 1, health: 1, renters: 1, flood: 1 } };
}

export const option = (s: DisasterState, line: Line) => s.lines.find((l) => l.id === line)!.options[s.pick[line]];
/** Advanced: the health plan is fixed outside open enrollment. */
export const locked = (s: DisasterState, line: Line) => s.level === 'advanced' && line === 'health' && !ENROLL.includes(s.season);
/** Advanced: flood cover you have just bought does nothing until next season. */
export const waiting = (s: DisasterState) => s.level === 'advanced' && s.pick.flood > 0 && (s.floodSince === null || s.floodSince >= s.season);
/** Advanced: heavy rain is forecast this season. */
export const rainAhead = (s: DisasterState) => s.level === 'advanced' && s.phase !== 'done' && !!s.board[s.season - 1]?.some((x) => x.line === 'flood');
/** The worst thing on the board for a line, and so what you would pay with no cover. */
export const worstCase = (s: DisasterState, line: Line) => DISASTERS.find((x) => x.line === line)!.cost;
/** An option's premium after any claims on that line have pushed it up. */
export const linePremium = (s: DisasterState, line: Line, o: Option) => Math.round(o.premium * s.load[line]);
export const premium = (s: DisasterState) => s.lines.reduce((a, l) => a + linePremium(s, l.id, l.options[s.pick[l.id]]), 0);
export const netWorth = (s: DisasterState) => Math.round(s.cash - s.debt);

export function setPick(s: DisasterState, line: Line, ix: number) {
  if (s.phase !== 'plan' || locked(s, line)) return;
  const n = s.lines.find((l) => l.id === line)!.options.length;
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
  if (!s.pick.flood) s.floodSince = null;
  else if (s.floodSince === null) s.floodSince = s.season;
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
  if (!o.covers || (tile.line === 'flood' && waiting(s))) return { paid: tile.cost, covered: 0 };
  const first = Math.min(tile.cost, o.deductible);
  const paid = Math.round(Math.min(o.most ?? Infinity, first + (tile.cost - first) * (o.share ?? 0)));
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
  if (s.roll >= s.rolls) {
    // Card interest for the season
    s.debt = Math.round(s.debt * (1 + CARD_RATE / 4));
    s.season++;
    if (s.season > s.seasons) {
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
  return s.t >= SETUP[s.level ?? 'base'].seconds ? roll(s) : [];
}

export const finished = (s: DisasterState) => s.done;

export function disasterScore(s: DisasterState): number {
  const { target, floor } = SETUP[s.level ?? 'base'];
  return Math.round(Math.max(0, Math.min(100, ((netWorth(s) - floor) / (target - floor)) * 100)));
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
  const small = s.rerate ? s.lines.filter((l) => s.load[l.id] > 1).length : 0;
  if (small) return `Every claim pushed that cover's price up ${RERATE * 100}% for good, so claiming a small loss can cost more in future premiums than it pays out. That is why people choose bigger deductibles and pay small bills themselves: insurance is for the losses you could not survive.`;
  if (s.level === 'advanced' && s.uncovered.some((u) => u.label.includes('flood')) && s.pick.flood) return `You bought flood cover when the rain was already forecast, and it had not started yet. Real flood policies usually wait 30 days, because insurance only works when people buy it before they know who will need it.`;
  return `You paid ${usd(s.premiums)} in premiums, and your insurers paid ${usd(s.claimsPaid)} of claims for you. Insurance pools everyone's premiums to pay for the few big disasters: cover the costs you couldn't survive, and pay small ones yourself.`;
}
