/**
 * Policy Band (Singapore): you run the central bank, and your dollar is a balloon that has to stay
 * between two lines. You have two tools. Reserves move it at once: spend foreign money to buy your own
 * dollar and it rises, sell your dollar for foreign money and it sinks. The path moves the whole band:
 * rising, gently rising or flat. A rising dollar makes imports cheaper, which cools prices.
 *
 * What pushes the dollar is news. Some of it passes in days, and reserves are for that. Some of it is
 * here to stay, and then the path has to change: hold a lasting push back with reserves and they run
 * out, change the path for a rumour and prices drift off for nothing. When reserves are low, or the
 * dollar sits at the edge, speculators bet against you. Scored on time in the band, prices near 2% and
 * reserves kept, against a careful player facing the same news.
 * Pure model (tests/sims/policyBand.test.ts). x is where the dollar is in the band: -1 bottom, 1 top.
 */
import type { Rng } from '../rng';
import { makeRng } from '../rng';

export type Level = 'entry' | 'advanced';
export type Path = 0 | 1 | 2;
export const PATHS: { name: string; does: string }[] = [
  { name: 'Flat', does: 'warms prices up' },
  { name: 'Gentle', does: 'keeps things steady' },
  { name: 'Steep', does: 'cools prices down' },
];
/** Reserves at the start, $ billions, and what a second of buying or selling moves. */
export const START = 60;
export const FLOW = 5;
/** How far a second of it moves the dollar. */
const PUSH = 0.42;
/** A path one step off what the economy needs, per second. */
const DRIFT = 0.17;
/** Seconds between changes of path. */
export const WAIT = 5;
export const GOAL = 2;
export const SAFE = [1, 3] as const;
/** Lost to speculators each time the band breaks, won when their attack fails. */
export const BREAK = 5;
export const BEAT = 4;

export interface BandRank {
  name: string;
  news: string;
  /** Steady years, over every run, to reach it. */
  at: number;
  time: number;
  events: number;
  /** Strength of the news. */
  gust: number;
  noise: number;
}
export const BAND_RANKS: BandRank[] = [
  { name: 'Policy Analyst', news: 'Three years. Nobody tells you which news will last.', at: 0, time: 32, events: 4, gust: 0.27, noise: 0.05 },
  { name: 'Markets Director', news: 'Stronger gusts, and news comes faster.', at: 5, time: 32, events: 5, gust: 0.29, noise: 0.06 },
  { name: 'Deputy Governor', news: 'Speculators attack more than once.', at: 14, time: 34, events: 5, gust: 0.31, noise: 0.07 },
  { name: 'Governor', news: 'A stormy few years. The whole country is watching.', at: 30, time: 36, events: 6, gust: 0.33, noise: 0.08 },
];
export const bandLevel = (r: BandRank, level: Level): BandRank => (level === 'entry' ? { ...r, time: 28, events: 3, gust: 0.23, noise: 0.02 } : r);

export type NewsKind = 'pass' | 'last' | 'attack';
export interface News {
  kind: NewsKind;
  /** 1 pushes the dollar up, -1 down. */
  way: 1 | -1;
  text: string;
  easy: string;
  from: number;
  to: number;
  /** attack: has the band broken since it began? */
  broke: boolean;
}
const NEWS: Record<'pass' | 'last', Record<'up' | 'down', [string, string][]>> = {
  pass: {
    up: [
      ['A pipeline leak lifts oil. Repairs are due this week.', 'Oil costs more this week because of a leak.'],
      ['One giant takeover: a buyer needs billions of your dollars by Friday.', 'One big buyer needs lots of your dollars today.'],
      ['Race weekend: visitors swap cash for your dollar.', 'Race weekend! Visitors all want your dollar.'],
      ['Funds square their books for the end of the quarter and buy your dollar.', 'Funds are tidying up and buying your dollar.'],
    ],
    down: [
      ['A false rumour about a bank spreads online.', 'A silly rumour about a bank is going around.'],
      ['A port strike stops ships. Unions expect a deal by Monday.', 'The port is shut for a few days.'],
      ['Holiday season: families change money for trips abroad.', 'Holidays! Everyone swaps your dollar to travel.'],
      ['A trading firm types an order wrong and dumps your dollar.', 'A trader sold too much by mistake.'],
    ],
  },
  last: {
    up: [
      ['Oil producers sign two years of supply cuts. Import bills climb.', 'Oil will cost more for years, so prices rise.'],
      ['Wages jump across every industry, and shops pass it on.', 'Pay is going up everywhere, and so are prices.'],
      ['Chip factories win five-year orders and cannot hire fast enough.', 'Factories are busy for years to come, and prices rise.'],
    ],
    down: [
      ['Your two biggest customers fall into recession.', 'The countries that buy from you have less money.'],
      ['A new trade tax cuts exports for the foreseeable future.', 'A new tax means you sell less abroad from now on.'],
      ['Chip makers move production abroad, and shops start cutting prices.', 'Factories are moving away, and prices are falling.'],
    ],
  },
};
const ATTACK: [string, string] = ['Hedge funds bet billions that your band will break.', 'Speculators are betting that your dollar will fall!'];

export interface YearOut {
  /** Seconds outside the band, and how often it broke. */
  outside: number;
  breaks: number;
  /** Average distance of prices from 2%, and where they ended. */
  gap: number;
  price: number;
  /** Reserves at the start and end of the year. */
  from: number;
  to: number;
  beaten: number;
  score: number;
  /** The weakest part of it. */
  worst: 'band' | 'price' | 'reserves' | null;
}
export interface Year {
  news: News[];
  need: Path;
  gusts: number[];
  par: number;
  out: null | YearOut;
}
export interface Band {
  rank: BandRank;
  entry: boolean;
  edges: string[];
  years: Year[];
  i: number;
  t: number;
  phase: 'ready' | 'fly' | 'done' | 'over';
  x: number;
  v: number;
  path: Path;
  /** Path the economy needs now. */
  need: Path;
  wait: number;
  reserves: number;
  startRes: number;
  price: number;
  /** Which way the player is pushing: 1 buys the dollar with reserves, -1 sells it. */
  push: -1 | 0 | 1;
  /** Extra money put about by selling the dollar, which warms prices. */
  loose: number;
  out: boolean;
  recentred: boolean;
  outside: number;
  breaks: number;
  gapSum: number;
  beaten: number;
  /** Height of the middle of the band every quarter second, for drawing. */
  trail: number[];
  rise: number;
}
export type BandEvent = { kind: 'news'; n: News } | { kind: 'passed'; n: News } | { kind: 'break'; way: 1 | -1; loss: number } | { kind: 'back' } | { kind: 'beaten'; gain: number } | { kind: 'empty' } | { kind: 'result'; y: Year };

export const RISE = [0, 0.55, 1.15];
export const LEAD = 2.4;

function makeYear(rank: BandRank, entry: boolean, r: Rng, n: number, need: Path): Year {
  const kinds: NewsKind[] = [];
  const attacks = entry ? (n === 2 ? 1 : 0) : n === 0 ? 0 : rank.at >= 14 && n === 2 ? 2 : 1;
  const lasts = entry ? 1 : Math.min(rank.events - attacks, rank.events > 4 || n > 0 ? Math.ceil(rank.events / 2) : 1);
  for (let i = 0; i < rank.events; i++) kinds.push(i < attacks ? 'attack' : i < attacks + lasts ? 'last' : 'pass');
  r.shuffle(kinds);
  // Learn the gusts first
  if (entry && n === 0) kinds.splice(0, 3, 'pass', 'last', 'pass');
  const gap = (rank.time - 3) / rank.events;
  let now = need;
  const used = new Set<string>();
  const news = kinds.map((kind, k): News => {
    const from = 2 + gap * (k + r.range(0, 0.22));
    let way: 1 | -1 = r.chance(0.5) ? 1 : -1;
    if (kind === 'attack') way = -1;
    if (kind === 'last') {
      if (now === 2) way = -1;
      if (now === 0) way = 1;
      now = (now + way) as Path;
    }
    const list = kind === 'attack' ? [ATTACK] : NEWS[kind][way > 0 ? 'up' : 'down'].filter((q) => !used.has(q[0]));
    const [text, easy] = r.pick(list);
    if (kind !== 'attack') used.add(text);
    return { kind, way, text, easy, from, to: kind === 'last' ? rank.time : from + Math.min(gap * 0.72, r.range(3.6, 5)), broke: false };
  });
  return { news, need, gusts: Array.from({ length: 12 }, () => r.range(-1, 1)), par: 0, out: null };
}
export function openBand(rankIndex: number, r: Rng, level: Level, edges: string[] = []): Band {
  const entry = level === 'entry';
  const rank = bandLevel(BAND_RANKS[Math.max(0, Math.min(BAND_RANKS.length - 1, rankIndex))], level);
  const years: Year[] = [];
  let need: Path = 1;
  for (let n = 0; n < 3; n++) {
    const y = makeYear(rank, entry, r, n, need);
    years.push(y);
    for (const q of y.news) if (q.kind === 'last') need = (need + q.way) as Path;
  }
  const start = START + (edges.includes('rainy-day-fund') ? 15 : 0);
  const d: Band = { rank, entry, edges, years, i: 0, t: 0, phase: 'ready', x: 0, v: 0, path: 1, need: 1, wait: 0, reserves: start, startRes: start, price: GOAL, push: 0, loose: 0, out: false, recentred: false, outside: 0, breaks: 0, gapSum: 0, beaten: 0, trail: [0], rise: 0 };
  // What a careful player keeps in reserve each year
  const p: Band = { ...d, years: years.map((y) => ({ ...y, news: y.news.map((q) => ({ ...q })) })), trail: [0] };
  for (let i = 0; p.phase !== 'over' && i < 5000; i++) {
    if (p.phase === 'ready') takeOff(p);
    if (p.phase === 'done') {
      years[p.i].par = year(p).out!.to - year(p).out!.from;
      nextYear(p);
    }
    careful(p);
    stepBand(p, 0.05);
  }
  return d;
}
export const year = (d: Band) => d.years[d.i];
/** News pushing on the dollar at this moment. */
export const blowing = (d: Band) => year(d).news.filter((n) => d.t >= n.from && d.t < n.to);
export const latest = (d: Band) => year(d).news.filter((n) => d.t >= n.from).at(-1) ?? null;
export const attacked = (d: Band) => blowing(d).some((n) => n.kind === 'attack');
export function takeOff(d: Band) {
  if (d.phase !== 'ready') return false;
  d.phase = 'fly';
  return true;
}
export function setPath(d: Band, p: Path) {
  if (d.phase !== 'fly' || d.wait > 0 || d.path === p) return false;
  d.path = p;
  d.wait = WAIT;
  return true;
}
/** Advanced, once a year: move the whole band toward the dollar. Traders trust the band less afterwards. */
export function recentre(d: Band) {
  if (d.phase !== 'fly' || d.entry || d.recentred || Math.abs(d.x) < 0.3) return false;
  const move = Math.sign(d.x) * Math.min(0.8, Math.abs(d.x));
  d.x -= move;
  d.rise += move * BAND_H;
  // A stronger band cools prices, a weaker one warms them
  d.price -= move * 0.6;
  d.recentred = true;
  return true;
}
/** Half the height of the band, in the units of `rise`. */
export const BAND_H = 1.9;
/** Everything pushing on the dollar except you, per second. */
export function pressure(d: Band) {
  let f = DRIFT * (d.need - d.path);
  for (const n of year(d).news) {
    const s = d.rank.gust * n.way;
    if (n.kind === 'last') continue;
    if (d.t >= n.from && d.t < n.to) f += n.kind === 'attack' ? s * 1.15 : s;
    // What went out comes back
    else if (n.kind === 'pass' && d.t >= n.to && d.t < n.to + (n.to - n.from) * 0.6) f -= s * 0.5;
  }
  // Near the edge traders expect you to act: they help if they believe you can, and pile on if not
  const edge = Math.abs(d.x) - 0.7;
  if (edge > 0) f -= Math.sign(d.x) * (d.reserves > 20 && !d.recentred ? 0.05 : -0.07);
  const g = year(d).gusts;
  return f + d.rank.noise * g[Math.floor(d.t / 2.5) % g.length];
}
export const priceGoal = (d: Band) => GOAL + 1.5 * (d.need - d.path) + d.loose * 0.35;

export function stepBand(d: Band, dt: number): BandEvent[] {
  const ev: BandEvent[] = [];
  if (d.phase !== 'fly') return ev;
  const y = year(d);
  const was = d.t;
  d.t += dt;
  for (const n of y.news) {
    if (was < n.from && d.t >= n.from) {
      if (n.kind === 'last') d.need = (d.need + n.way) as Path;
      ev.push({ kind: 'news', n });
    }
    if (n.kind !== 'last' && was < n.to && d.t >= n.to) {
      if (n.kind === 'attack' && !n.broke) {
        d.reserves += BEAT;
        d.beaten++;
        ev.push({ kind: 'beaten', gain: BEAT });
      } else ev.push({ kind: 'passed', n });
    }
  }
  d.wait = Math.max(0, d.wait - dt);
  let push: number = d.push;
  if (push > 0 && d.reserves <= 0) push = 0;
  const left = d.reserves;
  d.reserves = Math.max(0, d.reserves - push * FLOW * dt);
  if (left > 0 && d.reserves === 0) ev.push({ kind: 'empty' });
  d.loose = Math.max(0, d.loose + (push < 0 ? dt : -dt * 0.35));
  const f = pressure(d) + push * PUSH;
  // A little weight, so it glides
  d.v += (f - d.v) * Math.min(1, dt * 5);
  d.x = Math.max(-1.4, Math.min(1.4, d.x + d.v * dt));
  d.price += (priceGoal(d) - d.price) * dt * 0.16;
  d.gapSum += Math.abs(d.price - GOAL) * dt;
  d.rise += RISE[d.path] * dt;
  while (d.trail.length <= d.t * 4) d.trail.push(d.rise);
  if (Math.abs(d.x) > 1) {
    d.outside += dt;
    if (!d.out) {
      d.out = true;
      d.breaks++;
      for (const n of blowing(d)) n.broke = true;
      const loss = Math.min(BREAK, d.reserves);
      d.reserves -= loss;
      ev.push({ kind: 'break', way: d.x > 0 ? 1 : -1, loss });
    }
  } else if (d.out && Math.abs(d.x) < 0.94) {
    d.out = false;
    ev.push({ kind: 'back' });
  }
  if (d.t >= d.rank.time) {
    y.out = grade(d);
    d.phase = 'done';
    d.push = 0;
    ev.push({ kind: 'result', y });
  }
  return ev;
}
function grade(d: Band): YearOut {
  const y = year(d);
  const gap = d.gapSum / d.rank.time;
  const band = Math.max(0, 100 - d.breaks * 14 - d.outside * 14);
  const price = Math.max(0, Math.min(100, 100 - Math.max(0, gap - 0.3) * (d.entry ? 115 : 165)));
  const kept = d.reserves - d.startRes;
  const reserves = Math.max(0, Math.min(100, 100 - Math.max(0, y.par - kept - 5) * 3.2));
  const score = Math.max(0, Math.min(100, band * 0.45 + price * 0.35 + reserves * 0.2));
  const parts = [['band', band], ['price', price], ['reserves', reserves]] as const;
  const low = parts.reduce((a, p) => (p[1] < a[1] ? p : a));
  return { outside: d.outside, breaks: d.breaks, gap, price: d.price, from: d.startRes, to: d.reserves, beaten: d.beaten, score, worst: low[1] < 75 ? low[0] : null };
}
export function nextYear(d: Band) {
  if (d.phase !== 'done') return false;
  if (d.i + 1 >= d.years.length) d.phase = 'over';
  else {
    // The bank tops its reserves back up over the year end, but not all the way
    const reserves = Math.max(d.reserves, 25);
    Object.assign(d, { i: d.i + 1, t: 0, phase: 'ready', x: d.x * 0.3, v: 0, wait: 0, reserves, startRes: reserves, push: 0, loose: 0, out: false, recentred: false, outside: 0, breaks: 0, gapSum: 0, beaten: 0, trail: [0], rise: 0 });
  }
  return true;
}
/** Reads the news right, a moment late, and pushes back only when it has to. */
export function careful(d: Band) {
  if (d.phase !== 'fly') return;
  const n = year(d).news.filter((q) => q.kind === 'last' && d.t >= q.from + 1.2).length;
  let want = year(d).need as number;
  year(d).news.filter((q) => q.kind === 'last').slice(0, n).forEach((q) => (want += q.way));
  if (d.path !== want) setPath(d, want as Path);
  steady(d, attacked(d) ? 0.35 : 0.6);
}
/** Push back once the dollar is this far out, and let go near the middle. */
export function steady(d: Band, at: number) {
  if (d.push === 0 ? Math.abs(d.x) > at : Math.abs(d.x) > at * 0.5 && Math.sign(d.x) === -d.push) d.push = d.x > 0 ? -1 : 1;
  else d.push = 0;
}
export const flown = (d: Band) => d.years.filter((y) => y.out);
export const isSteady = (y: Year) => !!y.out && y.out.score >= 72;
export const steadyYears = (d: Band) => flown(d).filter(isSteady).length;
export const bandScore = (d: Band) => Math.round(flown(d).reduce((a, y) => a + y.out!.score, 0) / d.years.length);
export function bandTakeaway(d: Band) {
  const count = (k: YearOut['worst']) => flown(d).filter((y) => y.out!.worst === k).length;
  if (count('price') >= Math.max(1, count('band'), count('reserves'))) return d.entry ? 'When news is here to stay, change the path. A rising dollar makes things from abroad cheaper.' : 'The path is the tool for prices. A steeper path makes imports cheaper and cools inflation; a flatter one helps exporters.';
  if (count('reserves') > count('band')) return d.entry ? 'Reserves run out. Save them for pushes that will soon pass.' : 'Reserves can hold off a passing gust. Against a lasting change they only buy time, and then they are gone.';
  if (count('band')) return d.entry ? 'Push back early. It is harder once the dollar reaches the edge.' : 'Speculators only win if they believe you will run out. Act before the edge, with reserves to spare.';
  return d.entry ? 'You used reserves for short pushes and the path for lasting ones. That is how Singapore does it!' : 'Reserves for the noise, the path for the trend. Singapore really does steer prices with its exchange rate instead of an interest rate.';
}
/** The same news every time, for tests. */
export const bandFrom = (rank: number, seed: number, level: Level) => openBand(rank, makeRng(seed), level);
