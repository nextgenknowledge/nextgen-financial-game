/**
 * Market engine for the Fin City trading competition. Server only. Makes a run of five
 * one-minute days: 15 assets, 120 half-second price steps a day, and timed events (headlines
 * about one asset, world news, and moves with no news). News is a clue, not an answer: the
 * server decides separately what each price does. Every random choice comes from `rand`, so
 * tests pass a fixed source and production passes secureRand() (crypto.getRandomValues).
 * Settings are the dev brief's "Making every market different".
 */
import { ASSETS, ASSET_INDEX, CITIES } from './assets';
import { ASSET_TEMPLATES, WORLD_TEMPLATES, fill, type Link } from './headlines';

export type Rand = () => number;

export const DAYS = 5;
export const STEPS = 120;
export const STEP_MS = 500;
export const DAY_MS = STEPS * STEP_MS;
/** The card before each day. */
export const CARD_MS = 3000;
export const RUN_MS = DAYS * (CARD_MS + DAY_MS);

export const SETTINGS = {
  stockVol: [0.008, 0.016],
  coinVol: [0.016, 0.032],
  marketVol: 0.005,
  overnight: 0.004,
  direct: [0.03, 0.05],
  indirect: [0.025, 0.045],
  silent: [0.02, 0.04],
  fastShare: 0.25,
  rampSeconds: [4, 8],
  /** Of a move that goes against the news. Rumors move the full size. */
  againstConfirmed: 0.8,
  rumorBoost: 1.2,
  fadeChance: 0.35,
  fadeShare: [0.4, 0.6],
  fadeSeconds: 5,
  gapSeconds: [6, 8],
  firstSeconds: [4, 7],
  quietEndSeconds: 8,
  kinds: { asset: 0.5, world: 0.35 },
  confirmedShare: 0.6,
  /** [expected, nothing] for each tag; the rest go the other way. */
  confirmed: [0.85, 0.1],
  rumor: [0.4, 0.33],
  linked: [0.8, 0.12],
  linkDelay: [2, 4],
  worldDelay: [1, 2],
  bigChance: 0.07,
  jump: [0.1, 0.22],
  crash: [0.14, 0.3],
} as const;

export type Tag = 'confirmed' | 'rumor' | 'world';

/** What the browser sees once a headline is out. */
export interface Headline {
  id: number;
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

export interface Day {
  index: number;
  /** prices[asset][step], 15 x 120. */
  prices: number[][];
  headlines: Headline[];
  events: MarketEvent[];
}

export interface RunMarket {
  days: Day[];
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
const sec = (s: number) => Math.round(s * (1000 / STEP_MS));

/** Prices to show: cents above $10, four decimals below. */
export function roundPrice(p: number) {
  return p >= 10 ? Math.round(p * 100) / 100 : Math.round(p * 10000) / 10000;
}

/** Starting prices for a new run. */
export function startPrices(rand: Rand): number[] {
  return ASSETS.map((a) => between(rand, a.price));
}

/** How a news-driven move turns out: +1 the expected way, 0 nothing, -1 the other way. */
function outcome(rand: Rand, [yes, none]: readonly number[]): 1 | 0 | -1 {
  const r = rand();
  return r < yes ? 1 : r < yes + none ? 0 : -1;
}

function blanks(rand: Rand, asset?: string) {
  const products = asset ? ASSETS[ASSET_INDEX[asset]].products : ['Fin City'];
  return { product: pick(rand, products), city: pick(rand, CITIES), n: pick(rand, [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40]) };
}

/** Event times for one day, in steps. */
function eventSteps(rand: Rand): number[] {
  const out: number[] = [];
  const last = STEPS - sec(SETTINGS.quietEndSeconds);
  for (let t = sec(between(rand, SETTINGS.firstSeconds)); t <= last; t += sec(between(rand, SETTINGS.gapSeconds))) out.push(t);
  return out;
}

function linkedMoves(rand: Rand, links: Link[], dir: number, step: number, delay: readonly number[], kind: 'link' | 'world'): Move[] {
  const k = 1 + Math.floor(rand() * Math.min(3, links.length - 1));
  return sample(rand, links, k).flatMap(([asset, linkDir, why]) => {
    const o = outcome(rand, SETTINGS.linked);
    if (o === 0) return [];
    const base = between(rand, SETTINGS.indirect);
    const sign = dir * linkDir * o;
    return [{ asset, step: step + sec(between(rand, delay)), size: sign * base * (o < 0 ? SETTINGS.againstConfirmed : 1), big: false, fade: o > 0 && rand() < SETTINGS.fadeChance ? between(rand, SETTINGS.fadeShare) : 0, why, kind, expected: o > 0 }];
  });
}

/**
 * One trading day. `used` holds template ids already used this run (never repeated) and is
 * updated. `open` is each asset's price at the opening bell.
 */
export function makeDay(rand: Rand, index: number, open: number[], used: Set<string>): Day {
  const headlines: Headline[] = [];
  const events: MarketEvent[] = [];
  for (const step of eventSteps(rand)) {
    const r = rand();
    if (r < SETTINGS.kinds.asset) {
      const t = pick(rand, ASSET_TEMPLATES.filter((x) => !used.has(x.id)));
      used.add(t.id);
      const tag: Tag = rand() < SETTINGS.confirmedShare ? 'confirmed' : 'rumor';
      const dir = t.good ? 1 : -1;
      const o = outcome(rand, tag === 'confirmed' ? SETTINGS.confirmed : SETTINGS.rumor);
      const h: Headline = { id: headlines.length, step, text: fill(t.text, blanks(rand, t.asset)), tag, asset: t.asset };
      headlines.push(h);
      const moves: Move[] = [];
      if (o !== 0) {
        const sign = dir * o;
        const big = rand() < SETTINGS.bigChance;
        let size: number;
        if (big) size = sign > 0 ? between(rand, SETTINGS.jump) : -between(rand, SETTINGS.crash);
        else {
          size = between(rand, SETTINGS.direct);
          if (tag === 'rumor' && o > 0) size *= SETTINGS.rumorBoost;
          if (tag === 'confirmed' && o < 0) size *= SETTINGS.againstConfirmed;
          size *= sign;
        }
        const fade = !big && o > 0 && rand() < SETTINGS.fadeChance ? between(rand, SETTINGS.fadeShare) : 0;
        moves.push({ asset: t.asset, step, size, big, fade, kind: 'direct', expected: o > 0 });
        if (o > 0) moves.push(...linkedMoves(rand, t.links, sign, step, SETTINGS.linkDelay, 'link'));
      }
      events.push({ step, kind: 'asset', template: t.id, headline: h.id, moves });
    } else if (r < SETTINGS.kinds.asset + SETTINGS.kinds.world) {
      const t = pick(rand, WORLD_TEMPLATES.filter((x) => !used.has(x.id)));
      used.add(t.id);
      const h: Headline = { id: headlines.length, step, text: fill(t.text, blanks(rand)), tag: 'world' };
      headlines.push(h);
      events.push({ step, kind: 'world', template: t.id, headline: h.id, moves: linkedMoves(rand, t.effects, 1, step, SETTINGS.worldDelay, 'world') });
    } else {
      const asset = pick(rand, ASSETS).id;
      const size = (rand() < 0.5 ? -1 : 1) * between(rand, SETTINGS.silent);
      events.push({ step, kind: 'silent', moves: [{ asset, step, size, big: false, fade: 0, kind: 'silent', expected: true }] });
    }
  }
  return { index, prices: pricePaths(rand, open, events), headlines, events };
}

/** Random walk for each asset plus a shared market factor plus every event's move. */
function pricePaths(rand: Rand, open: number[], events: MarketEvent[]): number[][] {
  const n = ASSETS.length;
  const logRet: number[][] = ASSETS.map(() => new Array(STEPS).fill(0));
  const mkt = SETTINGS.marketVol / Math.sqrt(STEPS);
  const vols = ASSETS.map((a) => between(rand, a.kind === 'coin' ? SETTINGS.coinVol : SETTINGS.stockVol) / Math.sqrt(STEPS));
  for (let s = 1; s < STEPS; s++) {
    const m = gauss(rand) * mkt;
    for (let a = 0; a < n; a++) logRet[a][s] = m * (ASSETS[a].kind === 'coin' ? 1.5 : 1) + gauss(rand) * vols[a];
  }
  const add = (a: number, s: number, x: number) => {
    if (s < STEPS) logRet[a][s] += x;
  };
  for (const e of events)
    for (const mv of e.moves) {
      const a = ASSET_INDEX[mv.asset];
      const total = Math.log(1 + mv.size);
      const ramp = sec(between(rand, SETTINGS.rampSeconds));
      add(a, mv.step, total * SETTINGS.fastShare);
      for (let i = 1; i <= ramp; i++) add(a, mv.step + i, (total * (1 - SETTINGS.fastShare)) / ramp);
      if (mv.fade > 0) {
        const fs = sec(SETTINGS.fadeSeconds);
        for (let i = 1; i <= fs; i++) add(a, mv.step + ramp + i, (-total * mv.fade) / fs);
      }
    }
  return logRet.map((rets, a) => {
    let lp = Math.log(open[a]);
    return rets.map((r) => roundPrice(Math.exp((lp += r))));
  });
}

/** A whole run: five days, prices carrying over (with a small overnight gap), no template twice. */
export function makeRun(rand: Rand): RunMarket {
  const used = new Set<string>();
  const days: Day[] = [];
  let open = startPrices(rand);
  for (let d = 0; d < DAYS; d++) {
    const day = makeDay(rand, d, open, used);
    days.push(day);
    open = day.prices.map((p) => p[STEPS - 1] * Math.exp(gauss(rand) * SETTINGS.overnight));
  }
  return { days };
}

/** Where a run is at `ms` after it started: which day, and the step within it (-1 on the card). */
export function clock(ms: number): { day: number; step: number; done: boolean } {
  if (ms >= RUN_MS) return { day: DAYS - 1, step: STEPS - 1, done: true };
  const day = Math.floor(ms / (CARD_MS + DAY_MS));
  const into = ms - day * (CARD_MS + DAY_MS) - CARD_MS;
  return { day, step: into < 0 ? -1 : Math.min(STEPS - 1, Math.floor(into / STEP_MS)), done: false };
}

/** Milliseconds after the run's start when a day's step is shown. */
export function stepAt(day: number, step: number) {
  return day * (CARD_MS + DAY_MS) + CARD_MS + step * STEP_MS;
}
