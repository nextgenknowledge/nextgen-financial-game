/**
 * Storm Desk (Singapore): insure island ports against typhoons for four seasons. Each port's
 * expected loss comes from thousands of modelled storms. You choose who to insure and what to
 * charge, watch how much one storm could cost (neighbouring ports get hit together), buy
 * reinsurance, and then the season's storms really cross the map. While one is at sea you can still
 * buy last-minute cover, at a price that moves with the forecast.
 *
 * Money is in millions of dollars. Pure model (tests/sims/stormDesk.test.ts); the scene is
 * src/activities/world/StormScene.tsx.
 */
import { makeRng, type Rng } from '../rng';
import type { Difficulty } from '../types';

export const CAPITAL = 40;
export const SEASONS = 4;
/** The regulator closes you below this, and wants a 1-in-100 year to cost no more than this share. */
export const FLOOR = 15;
export const LIMIT = 0.65;
export const ATTACH = 10;
export const LAYERS = [0, 12, 24, 40] as const;
export const EXPENSES = 0.15; // of premium, to run the office

export interface StormRank {
  name: string;
  news: string;
  /** Profitable seasons, over every run, to reach it. */
  at: number;
  ports: number;
  /** Storms in an average year, and how far they may drift from that. */
  rate: number;
  heat: number;
  /** Yearly return that earns a strong score. */
  target: number;
}
export const STORM_RANKS: StormRank[] = [
  { name: 'Underwriter', news: 'Six ports, and a model that knows how often storms come.', at: 0, ports: 6, rate: 1.3, heat: 0, target: 0.08 },
  { name: 'Senior Underwriter', news: 'Seven ports, and more storms most years.', at: 3, ports: 7, rate: 1.5, heat: 0, target: 0.09 },
  { name: 'Head of Storm Risk', news: 'Sea temperature now changes every year. Warm seas bring stronger storms than past records show.', at: 8, ports: 8, rate: 1.6, heat: 0.35, target: 0.11 },
  { name: 'Chief Underwriter', news: 'Every port on the chart, and seas that can run very warm.', at: 16, ports: 9, rate: 1.8, heat: 0.5, target: 0.12 },
];

/** A rank as it plays at each difficulty: Entry has five ports and steady seas, Advanced has more storms and warm water from the start. */
export function stormLevel(rank: StormRank, level?: Difficulty): StormRank {
  if (level === 'entry') return { ...rank, ports: 5, rate: 1.2, heat: 0, target: 0.06 };
  if (level === 'advanced') return { ...rank, rate: rank.rate + 0.1, heat: Math.max(0.15, rank.heat) };
  return rank;
}

export interface Port {
  id: number;
  name: string;
  trade: string;
  x: number;
  z: number;
}
/** The chart runs from -8 to 8 (west to east) and -5 to 5 (north to south). */
export const PORTS: Port[] = [
  { id: 0, name: 'Batu Lanta', trade: 'Container docks', x: 3.1, z: -2.2 },
  { id: 1, name: 'Kelisa Bay', trade: 'Beach hotels', x: 4.6, z: -0.7 },
  { id: 2, name: 'Pulau Serai', trade: 'Spice warehouses', x: -0.6, z: 0.3 },
  { id: 3, name: 'Teluk Mina', trade: 'Shipyards', x: 1.9, z: 2.3 },
  { id: 4, name: 'Rimau Point', trade: 'Fish canneries', x: -4.3, z: -2.6 },
  { id: 5, name: 'Sungai Emas', trade: 'Electronics plants', x: -3.6, z: 1.5 },
  { id: 6, name: 'Cape Anggerik', trade: 'Orchid farms', x: 5.6, z: 2.7 },
  { id: 7, name: 'Tanjong Biru', trade: 'Oil storage', x: 0.5, z: -3.4 },
  { id: 8, name: 'Nila Harbor', trade: 'Cruise terminal', x: -1.4, z: 3.3 },
];

export const QUOTES = [
  { id: 'under', name: 'Undercut', by: 0.85, yes: 0.98 },
  { id: 'match', name: 'Match', by: 1, yes: 0.85 },
  { id: 'ask', name: 'Ask more', by: 1.25, yes: 0.5 },
  { id: 'dear', name: 'Ask a lot', by: 1.55, yes: 0.2 },
] as const;
export type QuoteId = (typeof QUOTES)[number]['id'];
export const quoteOf = (id: QuoteId) => QUOTES.find((q) => q.id === id)!;

/* ───────── Storms ───────── */

export interface Storm {
  x: number;
  z: number;
  /** Direction of travel: 0 is due west, positive turns north. */
  h: number;
  /** Strength, 0 to about 1.3. */
  w: number;
}
export const STRIDE = 0.4;
export const spawnStorm = (r: Rng, heat: number): Storm => ({ x: 9, z: r.range(-1.5, 4.6), h: r.range(-0.12, 0.5), w: r.range(0.45, 0.95) * heat });
/** Move one stride. The same rules drive the real storm, the risk model and the forecast. */
export function drift(s: Storm, r: Rng): Storm {
  const h = s.h + r.normal() * 0.085 + 0.004;
  return { x: s.x - Math.cos(h) * STRIDE, z: s.z - Math.sin(h) * STRIDE, h, w: Math.max(0.15, Math.min(1.4, s.w + r.normal() * 0.035)) };
}
export const gone = (s: Storm) => s.x < -9.2 || Math.abs(s.z) > 6.6 || s.x > 10;
/** Share of a port's insured value destroyed with the eye here (a port keeps its worst moment). */
export function harm(s: Storm, p: Port): number {
  const d = Math.hypot(s.x - p.x, s.z - p.z);
  if (d > 1.9) return 0;
  const v = s.w ** 1.6 * Math.exp(-((d / 0.95) ** 2)) * 0.85;
  return v < 0.03 ? 0 : Math.min(0.9, v);
}
function wholeStorm(s: Storm, r: Rng, from: number[] = PORTS.map(() => 0)): number[] {
  const worst = [...from];
  let c = s;
  for (let i = 0; i < 70 && !gone(c); i++) {
    c = drift(c, r);
    PORTS.forEach((p) => (worst[p.id] = Math.max(worst[p.id], harm(c, p))));
  }
  return worst;
}
function count(r: Rng, rate: number): number {
  let k = 0;
  for (let p = Math.exp(-rate), u = r.next(), t = p; u > t && k < 4; ) {
    k++;
    p *= rate / k;
    t += p;
  }
  return k;
}
/** 1,000 made-up years: for each, the share of every port's value lost. */
function model(rate: number, heat: number, seed: number): number[][] {
  const r = makeRng(seed);
  return Array.from({ length: 1000 }, () => {
    const lost = PORTS.map(() => 0);
    for (let n = count(r, rate); n > 0; n--) wholeStorm(spawnStorm(r, heat), r).forEach((v, i) => (lost[i] = Math.min(1, lost[i] + v)));
    return lost;
  });
}

/* ───────── The company ───────── */

export interface Risk {
  port: Port;
  value: number;
  /** Yearly expected loss, and how many of the last 20 years brought damage. */
  expected: number;
  hits: number;
  /** What other insurers charge. */
  market: number;
  quote: QuoteId | null;
  bound: boolean;
  /** Worst damage from the storm at sea, and everything lost this season. */
  now: number;
  lost: number;
}
export interface Season {
  premium: number;
  claims: number;
  recovered: number;
  reinsurance: number;
  cover: number;
  expenses: number;
  profit: number;
}
export interface Desk {
  rankIndex: number;
  rank: StormRank;
  rng: Rng;
  season: number;
  /** How good each season's quotes were when sent, 0 to 1, whatever the weather then did. */
  judged: number[];
  phase: 'price' | 'sea' | 'report' | 'over';
  capital: number;
  heat: number;
  years: number[][];
  risks: Risk[];
  layer: number;
  storm: Storm | null;
  trail: Storm[];
  /** Storms still to come this season after the one at sea. */
  left: number;
  quiet: number;
  t: number;
  covered: boolean;
  live: Omit<Season, 'profit'>;
  seasons: Season[];
  closed: boolean;
  /** Entry: two prices to choose from, and the reinsurance is bought for you. */
  entry: boolean;
  /** Edges from Singapore's building games (src/game/careers.ts). */
  edges: string[];
}
/** Claims know-how (Disaster Year): a leaner office, so running costs take less of each premium. */
export const expensesOf = (d: { edges: string[] }) => (d.edges.includes('claims-knowhow') ? 0.1 : EXPENSES) - (d.edges.includes('steady-prices') ? 0.03 : 0);
/** Pension money (Future You): pension funds buy catastrophe bonds, so the reinsurer's markup is smaller. */
export const markupOf = (d: { edges: string[] }) => (d.edges.includes('pension-money') ? 1.06 : 1.18);

export function startStorm(rankIndex: number, rng: Rng, edges: string[] = [], level?: Difficulty): Desk {
  const rank = stormLevel(STORM_RANKS[rankIndex], level);
  const d: Desk = { rankIndex, rank, rng, season: 1, judged: [], phase: 'price', capital: CAPITAL, heat: 1, years: [], risks: [], layer: 0, storm: null, trail: [], left: 0, quiet: 0, t: 0, covered: false, live: blank(), seasons: [], closed: false, entry: level === 'entry', edges };
  openSeason(d);
  return d;
}
const blank = (): Omit<Season, 'profit'> => ({ premium: 0, claims: 0, recovered: 0, reinsurance: 0, cover: 0, expenses: 0 });

function openSeason(d: Desk) {
  const r = d.rng;
  d.phase = 'price';
  d.heat = 1 + r.next() * d.rank.heat;
  d.years = model(d.rank.rate, d.heat, r.int(1, 1e9));
  const chosen = new Set(r.shuffle(PORTS.map((p) => p.id)).slice(0, d.rank.ports));
  d.risks = PORTS.filter((p) => chosen.has(p.id)).map((port) => {
    const value = Math.round((r.range(9, 30) * 7) / (d.rank.ports + 1));
    const rate = d.years.reduce((a, y) => a + y[port.id], 0) / d.years.length;
    const expected = rate * value;
    // Rivals misprice: some ports pay well over the odds, others not enough
    const market = Math.max(0.2, expected * (r.chance(0.5) ? r.range(0.6, 1.15) : r.range(1.4, 2.6)) + value * 0.004);
    let hits = 0;
    const from = r.int(0, d.years.length - 21);
    for (let i = 0; i < 20; i++) if (d.years[from + i][port.id] > 0.05) hits++;
    return { port, value, expected, hits, market, quote: null, bound: false, now: 0, lost: 0 };
  });
  d.layer = 0;
  d.live = blank();
  d.storm = null;
  d.trail = [];
}

const picked = (d: Desk) => d.risks.filter((k) => (d.phase === 'price' ? k.quote !== null : k.bound));
export const premiumOf = (k: Risk) => (k.quote ? k.market * quoteOf(k.quote).by : 0);
const recover = (gross: number, layer: number) => Math.min(layer, Math.max(0, gross - ATTACH));

export interface Book {
  premium: number;
  expected: number;
  /** Net cost of a 1-in-100 year after reinsurance. */
  bad: number;
  badGross: number;
  /** What each reinsurance layer would cost. */
  prices: number[];
  allowed: boolean;
}
/** What the model says about the ports you have quoted (or, at sea, the ones that signed). */
export function bookOf(d: Desk): Book {
  const mine = picked(d);
  const gross = d.years.map((y) => mine.reduce((a, k) => a + y[k.port.id] * k.value, 0)).sort((a, b) => b - a);
  const at = Math.floor(gross.length / 100);
  const prices = LAYERS.map((l) => (l ? (gross.reduce((a, g) => a + recover(g, l), 0) / gross.length) * markupOf(d) + l * 0.006 : 0));
  const badGross = gross[at] ?? 0;
  const bad = badGross - recover(badGross, d.layer);
  return { premium: mine.reduce((a, k) => a + premiumOf(k), 0), expected: gross.reduce((a, g) => a + g, 0) / gross.length, bad, badGross, prices, allowed: bad <= d.capital * LIMIT };
}

export function quote(d: Desk, id: number, q: QuoteId | null) {
  const k = d.risks.find((x) => x.port.id === id);
  if (d.phase !== 'price' || !k) return;
  k.quote = k.quote === q ? null : q;
  if (d.entry) autoLayer(d);
}
/** Entry: the smallest reinsurance that keeps a 1-in-100 year to a third of the capital. */
function autoLayer(d: Desk) {
  for (const l of LAYERS) {
    d.layer = l;
    if (bookOf(d).bad <= d.capital / 3) return;
  }
}
/** Premium against expected loss. Under about 1.2 the price does not cover the risk and the office. */
export const priceRatio = (k: Risk, q: QuoteId | null = k.quote) => (q ? (k.market * quoteOf(q).by) / k.expected : 0);
export function setLayer(d: Desk, l: number) {
  if (d.phase === 'price') d.layer = l;
}

/** What a quote is worth on average, after the storms and the office. */
const quoteEv = (d: Desk, k: Risk, q: QuoteId) => quoteOf(q).yes * (k.market * quoteOf(q).by * (1 - expensesOf(d)) - k.expected);
/** How good these quotes are before anyone knows the weather: worth against the best on offer, and how safe a bad year is. */
export function judgeQuotes(d: Desk): number {
  const open = QUOTES.filter((q) => !d.entry || q.id === 'match' || q.id === 'ask');
  const best = d.risks.reduce((a, k) => a + Math.max(0, ...open.map((q) => quoteEv(d, k, q.id))), 0);
  const mine = d.risks.reduce((a, k) => a + (k.quote ? quoteEv(d, k, k.quote) : 0), 0);
  // The regulator and a spread-out map stop you taking every good one
  const value = best < 0.3 ? (mine >= -0.05 ? 1 : 0) : Math.max(0, Math.min(1, mine / (best * 0.75)));
  const strain = bookOf(d).bad / Math.max(1, d.capital);
  return value * (0.7 + 0.3 * Math.max(0, Math.min(1, (LIMIT - strain) / (LIMIT - 0.45))));
}

/** Send the quotes. Dear ones may be turned down. Then the season begins. */
export function bind(d: Desk): boolean {
  const b = bookOf(d);
  if (d.phase !== 'price' || !b.allowed) return false;
  d.judged.push(judgeQuotes(d));
  for (const k of d.risks) k.bound = k.quote !== null && d.rng.chance(quoteOf(k.quote).yes);
  d.phase = 'sea';
  const after = bookOf(d);
  d.live.premium = after.premium;
  d.live.expenses = after.premium * expensesOf(d);
  // Cover is priced for the book you asked it for
  d.live.reinsurance = b.prices[LAYERS.indexOf(d.layer as (typeof LAYERS)[number])];
  d.left = count(d.rng, d.rank.rate);
  d.quiet = 1.2;
  d.t = 0;
  return true;
}

/** Expected extra claims from the storm at sea, from 80 possible futures. */
export function outlook(d: Desk): number {
  const s = d.storm;
  if (!s) return 0;
  const r = makeRng(Math.round((s.x + 20) * 997 + (s.z + 20) * 331));
  const from = PORTS.map((p) => d.risks.find((k) => k.port.id === p.id)?.now ?? 0);
  let sum = 0;
  for (let i = 0; i < 80; i++) {
    const w = wholeStorm(s, r, from);
    for (const k of d.risks) if (k.bound) sum += (w[k.port.id] - k.now) * Math.min(k.value, k.value - k.lost);
  }
  return sum / 80;
}
/** Last-minute cover: pays 70% of what this storm still does to you. */
export const COVER_SHARE = 0.7;
export const coverPrice = (d: Desk) => Math.round((outlook(d) * COVER_SHARE * 1.25 + 0.15) * 10) / 10;
/** Whether anything you insure is at stake this season. */
export const insured = (d: Desk) => d.risks.some((r) => r.bound);
export function buyCover(d: Desk): boolean {
  if (d.phase !== 'sea' || !d.storm || d.covered || !insured(d)) return false;
  d.live.cover += coverPrice(d);
  d.covered = true;
  return true;
}

export type StormEvent = { kind: 'born' } | { kind: 'hit'; id: number; cost: number } | { kind: 'gone' } | { kind: 'calm' };
export const BEAT = 0.26; // seconds per stride

export function stepStorm(d: Desk, dt: number): StormEvent[] {
  const ev: StormEvent[] = [];
  if (d.phase !== 'sea') return ev;
  d.t += dt;
  if (!d.storm) {
    if (d.t < d.quiet) return ev;
    if (d.left <= 0) {
      report(d);
      ev.push({ kind: 'calm' });
      return ev;
    }
    d.left--;
    d.storm = spawnStorm(d.rng, d.heat);
    d.trail = [d.storm];
    d.covered = false;
    d.t = 0;
    for (const k of d.risks) k.now = 0;
    ev.push({ kind: 'born' });
    return ev;
  }
  while (d.t >= BEAT && d.storm) {
    d.t -= BEAT;
    d.storm = drift(d.storm, d.rng);
    d.trail.push(d.storm);
    for (const k of d.risks) {
      const v = harm(d.storm, k.port);
      if (v <= k.now) continue;
      const cost = Math.min(k.value - k.lost, (v - k.now) * k.value);
      const first = k.now < 0.05 && v >= 0.05;
      k.now = v;
      k.lost += cost;
      if (k.bound) {
        const paid = d.covered ? cost * COVER_SHARE : 0;
        d.live.claims += cost;
        d.live.cover -= paid;
      }
      if (first) ev.push({ kind: 'hit', id: k.port.id, cost });
    }
    if (gone(d.storm)) {
      d.storm = null;
      d.t = 0;
      d.quiet = 1.1;
      ev.push({ kind: 'gone' });
    }
  }
  return ev;
}
export const netNow = (d: Desk) => d.live.premium - d.live.expenses - d.live.reinsurance - d.live.cover - d.live.claims + recover(d.live.claims, d.layer);

function report(d: Desk) {
  d.live.recovered = recover(d.live.claims, d.layer);
  const profit = netNow(d);
  d.seasons.push({ ...d.live, profit });
  d.capital += profit;
  d.phase = 'report';
  if (d.capital < FLOOR) d.closed = true;
}
export function nextSeason(d: Desk) {
  if (d.phase !== 'report') return;
  if (d.closed || d.season >= SEASONS) {
    d.phase = 'over';
    return;
  }
  d.season++;
  openSeason(d);
}

/* ───────── How it went ───────── */

export const combined = (s: Season) => (s.premium > 0 ? (s.claims - s.recovered + s.reinsurance + s.cover + s.expenses) / s.premium : 0);
export const goodSeasons = (d: Desk) => d.seasons.filter((s) => s.profit > 0.5).length;
/** Return per season on the money investors put in. */
export const roe = (d: Desk) => (d.seasons.length ? (Math.max(0.01, d.capital) / CAPITAL) ** (1 / d.seasons.length) - 1 : 0);

/** Hit the investors' target over every season. Always worth a star, lucky or not. */
export const greatRun = (d: Desk) => !d.closed && d.seasons.length >= SEASONS && roe(d) >= d.rank.target;
/** Average quality of the quotes over the seasons finished. */
export const wellJudged = (d: Desk) => (d.seasons.length ? d.judged.slice(0, d.seasons.length).reduce((a, b) => a + b, 0) / d.seasons.length : 0);
/** Mostly how well you quoted, and a third on how the seasons turned out. */
export function stormScore(d: Desk): number {
  if (!d.seasons.length || d.seasons.every((s) => s.premium < 0.1)) return 0;
  const full = d.seasons.length / SEASONS;
  const s = 32 + (roe(d) / d.rank.target) * 36 + goodSeasons(d) * 4;
  const result = Math.max(0, Math.min(100, d.closed ? Math.min(s, 20) : s));
  return Math.round((wellJudged(d) * 66 + result * 0.34) * full);
}
export function stormTakeaway(d: Desk): string {
  const p = d.seasons.reduce((a, s) => a + s.premium, 0);
  if (p < 0.1) return 'You insured nobody. An insurer earns by taking risks it is paid enough for, so look for ports where the premium is well above the expected loss.';
  if (d.closed) return 'The regulator closed you because claims ate your capital. Ports close together get hit by the same storm, so spread your risks and pay a reinsurer to take the worst of it.';
  if (wellJudged(d) >= 0.7 && d.capital < CAPITAL) return 'You priced your ports well and the weather was unkind. Over many years, quotes like these make money, which is why insurers keep enough capital to live through a bad run.';
  const thin = d.seasons.reduce((a, s) => a + s.claims, 0) > p;
  if (thin) return 'Claims were bigger than premiums. That can happen to a careful insurer in a bad year, which is why the price needs room above the expected loss and the worst case needs a limit.';
  if (d.seasons.every((s) => s.reinsurance < 0.01)) return 'You kept every risk yourself. Without reinsurance you keep more profit in calm years, and one bad storm can take several years of it back.';
  return 'Premiums above expected losses, risks spread across the map, and the worst case passed to a reinsurer: that is how insurers stay open through storms nobody can predict.';
}
