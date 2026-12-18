/**
 * Harbour Tower (Hong Kong): a property development, run from the crane cab. You hold a site on the
 * waterfront and some cash. For each floor you pick a use, fund it, and swing it into place; a clean
 * drop saves rework. Floors are worth their yearly income divided by a cap rate, so a tower can be
 * worth far more than it cost, or far less once interest rates rise. A construction loan builds
 * faster, but the bank tests two covenants every quarter: loan-to-value and debt service coverage.
 * You win by selling for more than investors could have earned elsewhere: net present value at a 12%
 * hurdle, with the IRR and equity multiple shown alongside.
 *
 * The calendar only moves when a quarter's three drops are used or you end it; it never runs while
 * you aim. Money is in thousands. Pure model (tests/sims/harbourTower.test.ts); the scene is
 * src/activities/world/CraneSite.tsx.
 */
import type { Rng } from '../rng';

export const W = 6; // floor width
export const LAND = 12_000;
export const START_CASH = 12_000;
export const EQUITY = LAND + START_CASH;
export const SWING = 4.6;
export const FALL = 0.36; // seconds from letting go to landing
export const SETTLE = 0.55;
export const PERFECT = 0.36;
export const GOOD = 1.05;
export const MISS = 2.7;
export const BRACE = 3; // perfect drops in a row that straighten the tower
export const DROPS = 3; // a quarter
export const MIN_SELL = 4;
export const DRAW = 5_000;
export const HURDLE = 0.12;
export const SELL_FEE = 0.015;
export const BASE = 0.03;
export const SPREAD = 0.032;
export const FIX_COST = 0.006;
export const DSCR_MIN = 1.25;
/** Coverage is only tested once the first floors have had time to lease. */
export const DSCR_FROM = 4;

export type Use = 'homes' | 'offices' | 'hotel';
export const USES: Record<Use, { name: string; cost: number; noi: number; cap: number; lease: number; note: string }> = {
  homes: { name: 'Apartments', cost: 2300, noi: 158, cap: 0.052, lease: 1, note: 'Cheap, quick to rent, steady' },
  offices: { name: 'Offices', cost: 2700, noi: 240, cap: 0.065, lease: 3, note: 'Pays more, slow to rent' },
  hotel: { name: 'Hotel', cost: 3100, noi: 336, cap: 0.08, lease: 1, note: 'Pays most, swings with travel' },
};
export const USE_IDS: Use[] = ['homes', 'offices', 'hotel'];

export type NewsKind = 'rates' | 'glut' | 'travel' | 'slump' | 'crunch' | 'storm';
export interface CraneRank {
  name: string;
  news: string;
  /** Floors landed, over every run, to reach it. */
  at: number;
  quarters: number;
  uses: Use[];
  events: number;
  kinds: NewsKind[];
  /** The loan's rate moves with the market, and can be fixed for a price. */
  floating: boolean;
  /** Net present value for a full score. */
  target: number;
}
export const CRANE_RANKS: CraneRank[] = [
  { name: 'Analyst', news: 'Apartments and offices, with a fixed-rate loan.', at: 0, quarters: 8, uses: ['homes', 'offices'], events: 0, kinds: [], floating: false, target: 11_000 },
  { name: 'Project Manager', news: 'Hotels open up, and the market can turn on you.', at: 12, quarters: 8, uses: ['homes', 'offices', 'hotel'], events: 2, kinds: ['glut', 'travel', 'slump'], floating: false, target: 11_000 },
  { name: 'Director', news: 'Your loan now floats with interest rates. Fix it, or take the risk.', at: 40, quarters: 10, uses: ['homes', 'offices', 'hotel'], events: 3, kinds: ['rates', 'storm', 'glut', 'travel', 'slump'], floating: true, target: 13_000 },
  { name: 'Principal', news: 'Credit can dry up in the middle of a build.', at: 90, quarters: 10, uses: ['homes', 'offices', 'hotel'], events: 4, kinds: ['rates', 'crunch', 'slump', 'storm', 'travel', 'glut'], floating: true, target: 12_000 },
];

export interface News {
  kind: NewsKind;
  from: number;
  to: number;
  /** What forecasters say the chance is, and whether it comes true. */
  odds: number;
  happens: boolean;
}
export const NEWS: Record<NewsKind, { title: string; now: string }> = {
  rates: { title: 'Interest rates up 2.5 points', now: 'Floating loans cost more, and buyers want higher cap rates, so every floor is worth less.' },
  glut: { title: 'Too many new offices', now: 'Office rents are down 30%.' },
  travel: { title: 'Travel boom', now: 'Hotel income is up 30%.' },
  slump: { title: 'Recession', now: 'All rents are down 28%, and buyers pay less.' },
  crunch: { title: 'Credit crunch', now: 'The bank lends at most 50% of value, and its loan-to-value limit drops to 56%.' },
  storm: { title: 'Typhoon season', now: 'Wind shakes the load and the tower.' },
};

export type Quality = 'perfect' | 'good' | 'crooked';
export interface Floor {
  x: number;
  quality: Quality;
  use: Use;
  cost: number;
  /** Quarter it was finished. */
  built: number;
}
export type Ending = 'opened' | 'fell' | 'bank';

export interface Crane {
  rankIndex: number;
  rank: CraneRank;
  rng: Rng;
  t: number;
  /** Quarters finished. */
  season: number;
  drops: number;
  use: Use;
  cash: number;
  debt: number;
  /** Set once the rate is fixed. */
  fixed: number | null;
  floors: Floor[];
  phase: 'swing' | 'fall' | 'settle' | 'end';
  pt: number;
  arc: number;
  dropX: number;
  lost: { x: number; t: number } | null;
  row: number;
  news: News[];
  /** Covenant tests failed in a row. */
  breach: number;
  why: string;
  interestPaid: number;
  wasted: number;
  perfects: number;
  ending: Ending | null;
  /** What the sale left for investors. */
  proceeds: number;
  fellTo: 1 | -1;
  fellFrom: number;
  /** Edges from Hong Kong's building games (src/game/careers.ts). */
  edges: string[];
}

/** Audited books (Ledger Detective): lenders charge less over the base rate to a developer whose accounts they trust. */
export const spreadOf = (s: { edges: string[] }) => SPREAD - (s.edges.includes('audited-books') ? 0.008 : 0);
/** Tenant list (Garage to Global): growing companies are waiting for desks, so offices lease in a quarter. */
export const leaseOf = (s: { edges: string[] }, use: Use) => (use === 'offices' && s.edges.includes('tenant-list') ? 1 : USES[use].lease);

export interface Say {
  tone: 'good' | 'bad' | 'no' | 'pick';
  text: string;
  fx?: 'perfect' | 'land' | 'miss' | 'brace' | 'fell' | 'bank' | 'opened' | 'money';
}

export const usdK = (k: number): string => {
  if (k < 0) return `-${usdK(-k)}`;
  if (k >= 1000) return `$${(k / 1000).toFixed(1)}M`;
  return Math.round(k) ? `$${Math.round(k)}k` : '$0';
};

export function startCrane(rankIndex: number, rng: Rng, edges: string[] = []): Crane {
  const rank = CRANE_RANKS[rankIndex];
  const news: News[] = [];
  let m = 2 + rng.int(0, 1);
  const bag = rng.shuffle([...rank.kinds]);
  for (let i = 0; i < rank.events && bag.length; i++) {
    if (m + 1 >= rank.quarters) break;
    const kind = bag.pop()!;
    const len = kind === 'storm' ? 1 : kind === 'rates' ? 99 : 3;
    const odds = rng.pick([0.4, 0.6, 0.6, 0.8]);
    news.push({ kind, from: m, to: m + len, odds, happens: rng.chance(odds) });
    m += 2 + rng.int(0, 1);
  }
  return {
    rankIndex, rank, rng, t: 0, season: 0, drops: 0, use: 'homes', cash: START_CASH, debt: 0, fixed: rank.floating ? null : BASE + spreadOf({ edges }), floors: [], phase: 'swing', pt: 0, arc: -Math.PI / 2,
    dropX: 0, lost: null, row: 0, news, breach: 0, why: '', interestPaid: 0, wasted: 0, perfects: 0, ending: null, proceeds: 0, fellTo: 1, fellFrom: 0, edges,
  };
}

/* ───────── The market ───────── */

export const newsNow = (s: Crane) => s.news.filter((n) => n.happens && s.season >= n.from && s.season < n.to);
/** Forecasts come one or two quarters ahead, with odds. */
export const newsSoon = (s: Crane) => s.news.find((n) => n.from > s.season && n.from - s.season <= 2) ?? null;
/** A forecast that was due this quarter and did not come true. */
export const falseAlarm = (s: Crane) => s.news.find((n) => !n.happens && n.from === s.season) ?? null;
export const on = (s: Crane, k: NewsKind) => newsNow(s).some((n) => n.kind === k);

export const baseRate = (s: Crane) => BASE + (on(s, 'rates') ? 0.025 : 0);
export const loanRate = (s: Crane) => s.fixed ?? baseRate(s) + spreadOf(s);
/** Buyers ask for a higher yield when rates are up or the economy is down. */
export const capRate = (s: Crane, use: Use) => USES[use].cap + (baseRate(s) - BASE) * 0.5 + (on(s, 'slump') ? 0.008 : 0);
const rentTone = (s: Crane, use: Use) => (on(s, 'slump') ? 0.72 : 1) * (use === 'offices' && on(s, 'glut') ? 0.7 : 1) * (use === 'hotel' && on(s, 'travel') ? 1.3 : 1);

/* ───────── The tower as an investment ───────── */

/** Higher floors cost more to build and rent for more. */
export const floorCost = (s: Crane, use: Use = s.use) => Math.round(USES[use].cost * (1 + 0.022 * s.floors.length));
/** A floor's yearly income once full: rent less running costs. */
export const fullNoi = (s: Crane, i: number, use: Use = s.floors[i]?.use ?? s.use) => USES[use].noi * (1 + 0.02 * i) * rentTone(s, use);
export const leased = (s: Crane, f: Floor) => Math.min(1, (s.season - f.built) / leaseOf(s, f.use));
/** Yearly net operating income at today's occupancy. */
export const noiNow = (s: Crane) => s.floors.reduce((a, f, i) => a + fullNoi(s, i) * leased(s, f), 0);
/** Income over cap rate; empty space is marked down until it leases. */
export const floorValue = (s: Crane, f: Floor, i: number) => ((fullNoi(s, i) / capRate(s, f.use)) * (0.78 + 0.22 * leased(s, f))) * (f.quality === 'crooked' ? 0.94 : 1);
export const towerValue = (s: Crane) => LAND + s.floors.reduce((a, f, i) => a + floorValue(s, f, i), 0);
export const interestYear = (s: Crane) => s.debt * loanRate(s);
/** What a sale today would leave for you. */
export const netWorth = (s: Crane) => towerValue(s) * (1 - SELL_FEE) - s.debt + s.cash;
export const profit = (s: Crane) => (s.phase === 'end' ? s.proceeds : netWorth(s)) - EQUITY;

export const ltv = (s: Crane) => s.debt / towerValue(s);
export const dscr = (s: Crane) => (s.debt > 0 ? noiNow(s) / interestYear(s) : 99);
/** Most the bank will lend against value, and the level that breaks the covenant. */
export const maxAdvance = (s: Crane) => (on(s, 'crunch') ? 0.5 : 0.62);
export const ltvMax = (s: Crane) => (on(s, 'crunch') ? 0.56 : 0.65);
export const loanRoom = (s: Crane) => Math.max(0, towerValue(s) * maxAdvance(s) - s.debt);
export const tested = (s: Crane) => s.season >= DSCR_FROM;
export const failing = (s: Crane): string => {
  if (s.debt <= 0) return '';
  if (ltv(s) > ltvMax(s)) return `Loan-to-value is ${(ltv(s) * 100).toFixed(0)}%, over the ${(ltvMax(s) * 100).toFixed(0)}% limit`;
  if (tested(s) && dscr(s) < DSCR_MIN) return `Income covers interest only ${dscr(s).toFixed(2)} times, under the ${DSCR_MIN.toFixed(2)} limit`;
  return '';
};

/** Return per year on the equity, if the tower were sold after `q` quarters for `out`. */
export const irr = (out: number, q: number) => (out <= 0 ? -1 : (out / EQUITY) ** (4 / Math.max(1, q)) - 1);
export const quartersHeld = (s: Crane) => Math.max(1, s.season + (s.phase === 'end' ? 0 : s.drops ? 1 : 0));
export const multiple = (s: Crane) => (s.phase === 'end' ? s.proceeds : netWorth(s)) / EQUITY;
/** Profit in today's money after the 12% a year investors could have earned elsewhere. */
export const npv = (s: Crane) => (s.phase === 'end' ? s.proceeds : netWorth(s)) / (1 + HURDLE) ** (quartersHeld(s) / 4) - EQUITY;

/* ───────── Steel and wind ───────── */

/** How far the weight above any floor hangs over it: 1 is past the edge. `at` is the weakest floor. */
export function lean(s: Crane): { ratio: number; at: number; way: 1 | -1 } {
  let best = { ratio: 0, at: 0, way: 1 as 1 | -1 };
  let sum = 0;
  for (let i = s.floors.length - 1; i >= 0; i--) {
    const n = s.floors.length - 1 - i;
    if (n > 0) {
      const off = sum / n - s.floors[i].x;
      // One crooked floor on top is only a warning; the more you pile on it, the more it counts
      const ratio = (Math.abs(off) / (W / 2)) * Math.min(1, (n + 1) / 4);
      if (ratio > best.ratio) best = { ratio, at: i, way: off < 0 ? -1 : 1 };
    }
    sum += s.floors[i].x;
  }
  return best;
}
/** 0 is rock steady, 1 falls. */
export const wobble = (s: Crane) => (s.floors.length < 2 ? 0 : 0.12 + lean(s).ratio + (on(s, 'storm') ? 0.15 : 0));
/** Sideways sway of the tower at floor `i` (the top one lands your drop). */
export function swayAt(s: Crane, i: number): number {
  return Math.min(1, wobble(s)) * 1.5 * Math.min(1, (i + 1) / 9) * Math.sin(s.t * 2.1);
}
export const topX = (s: Crane) => (s.floors.length ? s.floors[s.floors.length - 1].x + swayAt(s, s.floors.length - 1) : 0);
export const loadX = (s: Crane) => SWING * Math.sin(s.arc) + (on(s, 'storm') ? 0.5 * Math.sin(s.t * 5.3) : 0);

/* ───────── What you can do ───────── */

export const canDrop = (s: Crane) => s.phase === 'swing' && s.cash >= floorCost(s);
export const canDraw = (s: Crane) => s.phase === 'swing' && !s.breach && loanRoom(s) >= DRAW;
export const repayStep = (s: Crane) => Math.min(DRAW, s.debt);
export const canRepay = (s: Crane) => s.phase === 'swing' && s.debt > 0 && s.cash >= repayStep(s);
export const canFix = (s: Crane) => s.phase === 'swing' && s.rank.floating && s.fixed === null;
export const canSell = (s: Crane) => s.phase === 'swing' && s.floors.length >= MIN_SELL;

export function choose(s: Crane, use: Use): Say | null {
  if (s.phase !== 'fall' && s.phase !== 'end' && s.rank.uses.includes(use)) s.use = use;
  return null;
}

export function drop(s: Crane): Say | null {
  if (s.phase !== 'swing') return null;
  if (!canDrop(s)) return { tone: 'no', text: `This floor costs ${usdK(floorCost(s))}. ${canDraw(s) ? 'Draw on the loan, or end' : 'End'} the quarter to collect rent.` };
  s.dropX = loadX(s);
  s.phase = 'fall';
  s.pt = 0;
  return null;
}

export function draw(s: Crane): Say | null {
  if (s.phase !== 'swing') return null;
  if (s.breach) return { tone: 'no', text: 'No new money while a covenant is broken.' };
  if (!canDraw(s)) return { tone: 'no', text: `The bank lends up to ${(maxAdvance(s) * 100).toFixed(0)}% of the tower's value, and you are there.` };
  s.cash += DRAW;
  s.debt += DRAW;
  return { tone: 'pick', fx: 'money', text: `Drew ${usdK(DRAW)} at ${(loanRate(s) * 100).toFixed(1)}%. Interest is now ${usdK(interestYear(s) / 4)} a quarter.` };
}

export function repay(s: Crane): Say | null {
  if (s.phase !== 'swing' || s.debt <= 0) return null;
  const v = repayStep(s);
  if (s.cash < v) return { tone: 'no', text: `You need ${usdK(v)} in cash to pay that back.` };
  s.cash -= v;
  s.debt -= v;
  return { tone: 'good', fx: 'money', text: s.debt ? `Paid back ${usdK(v)}. Loan-to-value is down to ${(ltv(s) * 100).toFixed(0)}%.` : 'The loan is fully repaid.' };
}

/** Swap the floating rate for a fixed one, a little above today's. */
export function fix(s: Crane): Say | null {
  if (!canFix(s)) return null;
  s.fixed = loanRate(s) + FIX_COST;
  return { tone: 'good', fx: 'money', text: `Rate fixed at ${(s.fixed * 100).toFixed(1)}% for the rest of the build, whatever the market does.` };
}

export function nextQuarter(s: Crane): Say | null {
  if (s.phase !== 'swing') return null;
  const net = (noiNow(s) - interestYear(s)) / 4;
  return endQuarter(s) ?? { tone: net >= 0 ? 'good' : 'pick', fx: 'money', text: net >= 0 ? `Rent beat interest by ${usdK(net)} this quarter.` : `Interest ran ${usdK(-net)} ahead of rent this quarter.` };
}

export function sell(s: Crane): Say | null {
  if (!canSell(s)) return s.phase === 'swing' ? { tone: 'no', text: `Buyers want at least ${MIN_SELL} floors.` } : null;
  if (s.drops) s.season++;
  return finish(s, 'opened');
}

function finish(s: Crane, how: Ending): Say {
  s.proceeds = how === 'opened' ? netWorth(s) : Math.max(0, how === 'fell' ? LAND + s.cash - s.debt : s.cash);
  s.phase = 'end';
  s.pt = 0;
  s.ending = how;
  if (how === 'opened') return { tone: 'good', fx: 'opened', text: `Sold for ${usdK(towerValue(s))}!` };
  if (how === 'bank') return { tone: 'bad', fx: 'bank', text: 'Two failed tests in a row. The bank takes the tower.' };
  const l = lean(s);
  s.fellTo = l.ratio > 0.02 ? l.way : 1;
  // Once it goes it takes most of the tower along
  s.fellFrom = Math.min(l.at, Math.floor(s.floors.length / 4));
  return { tone: 'bad', fx: 'fell', text: 'It is going over!' };
}

/** Rent in, interest out, the calendar moves on, and the bank runs its tests. */
function endQuarter(s: Crane): Say | null {
  s.season++;
  s.drops = 0;
  const rent = noiNow(s) / 4;
  const due = interestYear(s) / 4;
  s.interestPaid += due;
  s.cash += rent - due;
  let said: Say | null = null;
  let broke = false;
  if (s.cash < 0) {
    // The shortfall is added to the loan, with a penalty, and counts as a failed test
    s.debt += -s.cash * 1.05;
    s.cash = 0;
    broke = true;
  }
  const why = broke ? 'You could not pay the interest' : failing(s);
  if (why) {
    s.breach++;
    s.why = why;
    if (s.breach >= 2) return finish(s, 'bank');
    said = { tone: 'bad', text: `Covenant broken. ${why}. Fix it this quarter or the bank takes the tower.` };
  } else if (s.breach) {
    s.breach = 0;
    said = { tone: 'good', text: 'Both bank tests passed. You can draw on the loan again.' };
  }
  if (wobble(s) >= 1) return finish(s, 'fell');
  if (s.season >= s.rank.quarters) return finish(s, 'opened');
  return said;
}

/** Once a floor is down: it may be one too many, and the third drop ends the quarter. */
function after(s: Crane): Say | null {
  if (wobble(s) >= 1) return finish(s, 'fell');
  return s.drops >= DROPS ? endQuarter(s) : null;
}

function land(s: Crane): Say {
  const plan = floorCost(s);
  const ground = !s.floors.length;
  const e = s.dropX - topX(s);
  s.drops++;
  if (!ground && Math.abs(e) > MISS) {
    s.cash -= plan * 0.4;
    s.wasted += plan * 0.4;
    s.row = 0;
    s.lost = { x: s.dropX, t: 0 };
    return after(s) ?? { tone: 'bad', fx: 'miss', text: `Missed! ${usdK(plan * 0.4)} of materials lost.` };
  }
  const quality: Quality = Math.abs(e) <= PERFECT ? 'perfect' : Math.abs(e) <= GOOD ? 'good' : 'crooked';
  const base = ground ? 0 : s.floors[s.floors.length - 1].x;
  const cost = Math.round(plan * (quality === 'perfect' ? 0.92 : quality === 'good' ? 1 : 1.15));
  if (cost > plan) s.wasted += cost - plan;
  s.cash -= cost;
  s.floors.push({ x: base + (quality === 'perfect' ? 0 : ground ? s.dropX * 0.15 : e), quality, use: s.use, cost, built: s.season });
  let said: Say;
  if (quality === 'perfect') {
    s.row++;
    s.perfects++;
    said = { tone: 'good', fx: 'perfect', text: `Perfect. ${usdK(plan - cost)} under budget.` };
    if (s.row % BRACE === 0) {
      for (const f of s.floors) f.x *= 0.5;
      said = { tone: 'good', fx: 'brace', text: `${s.row} perfect in a row. The crew straightens the tower.` };
    }
  } else {
    s.row = 0;
    said = quality === 'good' ? { tone: 'pick', fx: 'land', text: 'Landed, on budget.' } : { tone: 'bad', fx: 'land', text: `Crooked. Rework cost ${usdK(cost - plan)} extra.` };
  }
  return after(s) ?? said;
}

/** Moves the crane on. Returns what happened, if anything did. */
export function stepCrane(s: Crane, dt: number): Say | null {
  s.t += dt;
  s.pt += dt;
  if (s.lost) s.lost.t += dt;
  if (s.phase === 'end') return null;
  // The load keeps its rhythm while one floor falls and the next is hooked on
  if (s.phase !== 'fall') s.arc += dt * (1.35 + 0.03 * s.floors.length + 0.06 * s.rankIndex);
  if (s.phase === 'fall' && s.pt >= FALL) {
    s.phase = 'settle';
    s.pt = 0;
    return land(s);
  }
  if (s.phase === 'settle' && s.pt >= SETTLE) {
    s.phase = 'swing';
    s.pt = 0;
    s.arc = s.floors.length % 2 ? Math.PI / 2 : -Math.PI / 2;
    if (s.lost && s.lost.t > 2) s.lost = null;
  }
  return null;
}

/* ───────── How it went ───────── */

export function craneScore(s: Crane): number {
  if (s.ending !== 'opened') return Math.min(20, s.floors.length);
  return Math.round(Math.max(0, Math.min(100, 30 + (npv(s) / s.rank.target) * 70)));
}

export function craneTakeaway(s: Crane): string {
  if (!s.ending) return 'A developer only gets paid at the end: rent while the tower stands, then a sale once there are enough floors to interest a buyer. Stay until you can sell.';
  if (s.ending === 'fell') return 'Construction risk comes before everything else: an unfinished tower has no rent and no buyer. Wait for a clean drop, and land three perfect ones in a row to straighten up.';
  if (s.ending === 'bank') return `A covenant is a promise to the bank, tested every quarter. Leave room between your loan and the limit, because values and rents can fall while you are still building.`;
  if (npv(s) < 0) return `Investors put in ${usdK(EQUITY)} and could have earned ${HURDLE * 100}% a year elsewhere. Making a profit is not enough: the deal has to beat that hurdle, which is what net present value measures.`;
  const peak = s.interestPaid;
  if (peak < 1) return 'You built without borrowing, so no bank could touch you. Your floors earned about 8% on cost and the loan would have cost about 6%: that gap is why developers borrow.';
  if (s.rank.floating && s.fixed !== null) return 'Fixing the rate cost a little every quarter and took the biggest risk off the table. Rising rates hit a developer twice: interest goes up, and buyers pay less for the same rent.';
  return `A floor is worth its yearly income divided by the cap rate. You built floors for less than that, with the bank's money at ${(loanRate(s) * 100).toFixed(1)}%, and sold before the risks caught up.`;
}
