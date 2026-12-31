/**
 * Market engine for the Fin City trading competition. Server only. A run is 100 trading days of
 * 13 assets. A day is six half-second price steps, which the page draws as one candle, so a run
 * plays in about five minutes plus any pauses. A headline comes every 5 to 10 days. News is a
 * clue, not an answer: the server decides separately what each price does, some moves have no
 * news at all, and now and then something jumps or crashes. Every random choice comes from
 * `rand`, so tests pass a fixed source and production passes secureRand().
 */
import { ASSETS, ASSET_INDEX, START_SPREAD } from './assets';
import { ASSET_TEMPLATES, WORLD_TEMPLATES, fill, type Link } from './headlines';

export type Rand = () => number;

export const DAYS = 100;
export const DAY_STEPS = 6;
export const STEPS = DAYS * DAY_STEPS;
export const STEP_MS = 500;
export const RUN_MS = STEPS * STEP_MS;
/** Days of price history before day 1, so the charts have something to read. */
export const HISTORY = 60;

export const SETTINGS = {
  marketVol: 0.004,
  /** Days between headlines, and the day (from 0) of the first. None in the last few days. */
  gapDays: [5, 10],
  firstDay: [2, 5],
  lastDay: 95,
  /** Moves with no news: how many a run, and their size. */
  silentCount: [4, 8],
  silent: [0.03, 0.07],
  silentBig: 0.08,
  direct: [0.09, 0.16],
  indirect: [0.06, 0.11],
  /** Coins move further than stocks on the same news. */
  coinBoost: 1.3,
  fastShare: 0.15,
  rampDays: [2.5, 5],
  /** Of a move that goes against the news. Rumors move the full size. */
  againstConfirmed: 0.8,
  rumorBoost: 1.2,
  fadeChance: 0.3,
  fadeShare: [0.3, 0.5],
  fadeDays: 3,
  /**
   * After a move, part of it drifts away again over the next weeks, and everyday wandering is
   * pulled back toward where it began. Without both, putting everything in one asset on day 1 and
   * waiting is the best way to win (tools/compete/simulate.ts); with them, trading the news is.
   */
  settleShare: [0.4, 0.9],
  settleDays: [10, 22],
  pullHalfLifeDays: 10,
  assetShare: 0.6,
  confirmedShare: 0.6,
  /** [expected, nothing] for each tag; the rest go the other way. */
  confirmed: [0.85, 0.1],
  rumor: [0.4, 0.33],
  linked: [0.8, 0.12],
  linkDelayDays: [0.7, 2],
  worldDelayDays: [0.2, 0.7],
  bigChance: 0.08,
  jump: [0.2, 0.4],
  crash: [0.2, 0.42],
} as const;

export type Tag = 'confirmed' | 'rumor' | 'world';

/** What the browser sees once a headline is out. */
export interface Headline {
  id: number;
  /** Steps are counted from the start of the run; day = floor(step / DAY_STEPS). */
  step: number;
  text: string;
  tag: Tag;
  /** The asset the headline names (none for world news). */
  asset?: string;
}

/** One price move, secret until the results screen. */
export interface Move {
  asset: string;
  step: number;
  /** Signed size, e.g. 0.04 for +4%. */
  size: number;
  big: boolean;
  /** Share given back over the fade, 0 for none. */
  fade: number;
  /** For knock-on effects: why this asset moved. */
  why?: string;
  /** 'direct' for the named asset, 'link' for knock-on effects of asset news, 'world', 'silent'. */
  kind: 'direct' | 'link' | 'world' | 'silent';
  /** Did it go the way the news suggested? */
  expected: boolean;
}

export interface MarketEvent {
  step: number;
  kind: 'asset' | 'world' | 'silent';
  template?: string;
  headline?: number;
  moves: Move[];
}

/** Open, high, low, close. */
export type Candle = [number, number, number, number];

export interface RunMarket {
  /** history[asset][day]: the days before day 1, oldest first. */
  history: Candle[][];
  /** prices[asset][step], 13 x 600. */
  prices: number[][];
  headlines: Headline[];
  events: MarketEvent[];
}

/** Secure randomness for production: 53-bit floats from crypto.getRandomValues. */
export function secureRand(): Rand {
  const buf = new Uint32Array(512);
  let i = buf.length;
  return () => {
    if (i >= buf.length) {
      crypto.getRandomValues(buf);
      i = 0;
    }
    const hi = buf[i++] >>> 5;
    const lo = buf[i++] >>> 6;
    return (hi * 67108864 + lo) / 9007199254740992;
  };
}

const between = (rand: Rand, [a, b]: readonly [number, number] | readonly number[]) => a + (b - a) * rand();
const whole = (rand: Rand, [a, b]: readonly number[]) => a + Math.floor(rand() * (b - a + 1));
const pick = <T>(rand: Rand, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
function gauss(rand: Rand) {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}
function sample<T>(rand: Rand, xs: readonly T[], k: number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}
const inSteps = (days: number) => Math.max(1, Math.round(days * DAY_STEPS));

/** Prices to show: cents above $10, four decimals below. */
export function roundPrice(p: number) {
  return p >= 10 ? Math.round(p * 100) / 100 : Math.round(p * 10000) / 10000;
}

/** Starting prices for a new run: each asset's real price, up to 10% higher or lower. */
export function startPrices(rand: Rand): number[] {
  return ASSETS.map((a) => a.base * between(rand, [1 - START_SPREAD, 1 + START_SPREAD]));
}

/** How a news-driven move turns out: +1 the expected way, 0 nothing, -1 the other way. */
function outcome(rand: Rand, [yes, none]: readonly number[]): 1 | 0 | -1 {
  const r = rand();
  return r < yes ? 1 : r < yes + none ? 0 : -1;
}

const boost = (asset: string) => (ASSETS[ASSET_INDEX[asset]].kind === 'coin' ? SETTINGS.coinBoost : 1);
const bigMove = (rand: Rand, sign: number) => (sign > 0 ? between(rand, SETTINGS.jump) : -between(rand, SETTINGS.crash));

/** When each headline comes out: 5 to 10 days apart, at any moment of the day. */
function headlineSteps(rand: Rand): number[] {
  const out: number[] = [];
  for (let d = whole(rand, SETTINGS.firstDay); d <= SETTINGS.lastDay; d += whole(rand, SETTINGS.gapDays)) out.push(d * DAY_STEPS + Math.floor(rand() * DAY_STEPS));
  return out;
}

function linkedMoves(rand: Rand, links: Link[], dir: number, step: number, delay: readonly number[], kind: 'link' | 'world'): Move[] {
  const k = 1 + Math.floor(rand() * Math.min(3, links.length - 1));
  return sample(rand, links, k).flatMap(([asset, linkDir, why]) => {
    const o = outcome(rand, SETTINGS.linked);
    if (o === 0) return [];
    const base = between(rand, SETTINGS.indirect) * boost(asset);
    const sign = dir * linkDir * o;
    return [{ asset, step: step + inSteps(between(rand, delay)), size: sign * base * (o < 0 ? SETTINGS.againstConfirmed : 1), big: false, fade: o > 0 && rand() < SETTINGS.fadeChance ? between(rand, SETTINGS.fadeShare) : 0, why, kind, expected: o > 0 }];
  });
}

/** The run's news and hidden moves. No headline template is used twice. */
function makeEvents(rand: Rand): { headlines: Headline[]; events: MarketEvent[] } {
  const headlines: Headline[] = [];
  const events: MarketEvent[] = [];
  const used = new Set<string>();
  for (const step of headlineSteps(rand)) {
    const n = pick(rand, [3, 4, 5, 6, 8, 10, 12, 15, 20]);
    const id = headlines.length;
    if (rand() < SETTINGS.assetShare) {
      const t = pick(rand, ASSET_TEMPLATES.filter((x) => !used.has(x.id)));
      used.add(t.id);
      const tag: Tag = rand() < SETTINGS.confirmedShare ? 'confirmed' : 'rumor';
      const o = outcome(rand, tag === 'confirmed' ? SETTINGS.confirmed : SETTINGS.rumor);
      headlines.push({ id, step, text: fill(t.text, { n }), tag, asset: t.asset });
      const moves: Move[] = [];
      if (o !== 0) {
        const sign = (t.good ? 1 : -1) * o;
        const big = rand() < SETTINGS.bigChance;
        let size = bigMove(rand, sign);
        if (!big) {
          size = sign * between(rand, SETTINGS.direct) * boost(t.asset);
          if (tag === 'rumor' && o > 0) size *= SETTINGS.rumorBoost;
          if (tag === 'confirmed' && o < 0) size *= SETTINGS.againstConfirmed;
        }
        const fade = !big && o > 0 && rand() < SETTINGS.fadeChance ? between(rand, SETTINGS.fadeShare) : 0;
        moves.push({ asset: t.asset, step, size, big, fade, kind: 'direct', expected: o > 0 });
        if (o > 0) moves.push(...linkedMoves(rand, t.links, sign, step, SETTINGS.linkDelayDays, 'link'));
      }
      events.push({ step, kind: 'asset', template: t.id, headline: id, moves });
    } else {
      const t = pick(rand, WORLD_TEMPLATES.filter((x) => !used.has(x.id)));
      used.add(t.id);
      headlines.push({ id, step, text: fill(t.text, { n }), tag: 'world' });
      events.push({ step, kind: 'world', template: t.id, headline: id, moves: linkedMoves(rand, t.effects, 1, step, SETTINGS.worldDelayDays, 'world') });
    }
  }
  // Moves nobody reported
  for (let i = whole(rand, SETTINGS.silentCount); i > 0; i--) {
    const asset = pick(rand, ASSETS).id;
    const sign = rand() < 0.5 ? -1 : 1;
    const big = rand() < SETTINGS.silentBig;
    const step = Math.floor(rand() * (STEPS - 5 * DAY_STEPS));
    events.push({ step, kind: 'silent', moves: [{ asset, step, size: big ? bigMove(rand, sign) : sign * between(rand, SETTINGS.silent) * boost(asset), big, fade: 0, kind: 'silent', expected: true }] });
  }
  events.sort((a, b) => a.step - b.step);
  return { headlines, events };
}

/** Each asset's random walk plus a shared market move, as log returns. On average they go nowhere. */
function walk(rand: Rand, steps: number): number[][] {
  const out = ASSETS.map(() => new Array<number>(steps));
  const level = ASSETS.map(() => 0);
  const pull = Math.LN2 / (SETTINGS.pullHalfLifeDays * DAY_STEPS);
  const mkt = SETTINGS.marketVol / Math.sqrt(DAY_STEPS);
  for (let s = 0; s < steps; s++) {
    const m = gauss(rand) * mkt;
    ASSETS.forEach((a, i) => {
      const r = m * a.beta + (gauss(rand) * a.vol) / Math.sqrt(DAY_STEPS) - pull * level[i];
      level[i] += r;
      out[i][s] = r;
    });
  }
  return out;
}

/** A whole run: history, 100 days of prices, and the news. */
export function makeRun(rand: Rand): RunMarket {
  const start = startPrices(rand);
  const { headlines, events } = makeEvents(rand);

  const rets = walk(rand, STEPS);
  const add = (a: number, s: number, x: number) => {
    if (s < STEPS) rets[a][s] += x;
  };
  for (const e of events)
    for (const mv of e.moves) {
      const a = ASSET_INDEX[mv.asset];
      const total = Math.log(1 + mv.size);
      const ramp = inSteps(between(rand, SETTINGS.rampDays));
      add(a, mv.step, total * SETTINGS.fastShare);
      for (let i = 1; i <= ramp; i++) add(a, mv.step + i, (total * (1 - SETTINGS.fastShare)) / ramp);
      const back = mv.fade > 0 ? inSteps(SETTINGS.fadeDays) : 0;
      for (let i = 1; i <= back; i++) add(a, mv.step + ramp + i, (-total * mv.fade) / back);
      const settle = inSteps(between(rand, SETTINGS.settleDays));
      const lost = total * (1 - mv.fade) * between(rand, SETTINGS.settleShare);
      for (let i = 1; i <= settle; i++) add(a, mv.step + ramp + back + i, -lost / settle);
    }
  const prices = rets.map((r, a) => {
    let lp = Math.log(start[a]);
    return r.map((x, s) => roundPrice(Math.exp(s === 0 ? lp : (lp += x))));
  });

  // The 60 days before, scaled so they lead up to the starting price
  const history = walk(rand, HISTORY * DAY_STEPS).map((r, a) => {
    const path: number[] = [];
    let lp = 0;
    for (const x of r) path.push((lp += x));
    const shift = Math.log(start[a]) - lp;
    return Array.from({ length: HISTORY }, (_, d) => {
      const day = path.slice(d * DAY_STEPS, (d + 1) * DAY_STEPS).map((x) => Math.exp(x + shift));
      return [day[0], Math.max(...day), Math.min(...day), day[DAY_STEPS - 1]].map(roundPrice) as Candle;
    });
  });
  return { history, prices, headlines, events };
}

/** Where a run is after `ms` of trading (pauses not counted). */
export function clock(ms: number): { day: number; step: number; done: boolean } {
  const done = ms >= RUN_MS;
  const step = done ? STEPS - 1 : Math.max(0, Math.floor(ms / STEP_MS));
  return { day: dayOf(step), step, done };
}

export const dayOf = (step: number) => Math.floor(step / DAY_STEPS);

/** Milliseconds of trading before a step (of a day, counted from 0) is shown. */
export const stepAt = (day: number, step = 0) => (day * DAY_STEPS + step) * STEP_MS;
