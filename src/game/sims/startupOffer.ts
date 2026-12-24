/**
 * Your Startup Offer (San Francisco): three times you choose between startup job offers, then live
 * through the four years your shares take to vest. Pay is certain. The slice is only worth something
 * if the company makes it, so what an offer is worth is its pay plus the chance times the slice. A big
 * number of options can be a tiny slice, nothing is yours before the first year is up, and when a
 * company is sold cheaply its investors are paid back first.
 *
 * While the months run, news shows whether the company is doing well. Staying at one that is running
 * out of cash costs you pay; leaving early costs you the slice. Every choice is scored on what was
 * likely to happen when you made it, never on the luck of the ending.
 * Pure model (tests/sims/startupOffer.test.ts). Money in $k, company values in $M, time in months.
 */
import type { Rng } from '../rng';

export type Level = 'entry' | 'advanced';
export type Stage = 'seed' | 'growth' | 'late';
export const STAGE: Record<Stage, string> = { seed: 'Just started', growth: 'Growing fast', late: 'Nearly grown' };
/** What an ordinary job pays, $k a year. */
export const MARKET = 120;
export const MONTHS = 48;
export const CLIFF = 12;
/** Pay missed while you look for work after a company shuts. */
const GAP = 8;
/** Sold for little: how often, and at what part of today's value. */
const MEH = 0.25;
const MEH_AT = 0.7;

export interface OfferRank {
  name: string;
  news: string;
  /** Good calls, over every run, to reach it. */
  at: number;
  /** Seconds to choose an offer. */
  clock: number;
  asks: number;
  /** Months a second. */
  pace: number;
  /** How close together the offers can be, $k. */
  gap: number;
}
export const OFFER_RANKS: OfferRank[] = [
  { name: 'First Hire', news: 'Three startups. You have to ask for what the offer leaves out.', at: 0, clock: 45, asks: 3, pace: 2.6, gap: 60 },
  { name: 'Early Employee', news: 'Offers are closer together, and the years go faster.', at: 7, clock: 40, asks: 3, pace: 2.9, gap: 45 },
  { name: 'Team Lead', news: 'You get one question fewer.', at: 20, clock: 38, asks: 2, pace: 3.1, gap: 35 },
  { name: 'Startup Veteran', news: 'Close calls all the way, and little time to make them.', at: 42, clock: 32, asks: 2, pace: 3.4, gap: 28 },
];
export const offerLevel = (r: OfferRank, level: Level): OfferRank => (level === 'entry' ? { ...r, clock: Infinity, asks: 0, pace: 2.3, gap: 90 } : r);

/** Left out of an Advanced offer until you ask: how many shares there are, and how likely it is to work. */
export type Fact = 'shares' | 'odds';
export interface Offer {
  id: number;
  name: string;
  does: string;
  stage: Stage;
  /** $k a year. */
  pay: number;
  /** Company value today, $M. */
  value: number;
  /** Millions of shares in all. */
  shares: number;
  /** Thousands of options offered to you. */
  options: number;
  /** Your slice, 0 to 1. */
  slice: number;
  /** $M investors put in, and take back before anyone else. */
  first: number;
  /** Part of the company investors own. */
  held: number;
  /** Chance it makes it. */
  odds: number;
  /** Value if it does, $M, and how much of your slice is left after later rounds. */
  goal: number;
  keep: number;
  asked: Fact[];
}
export type AskKind = 'swap' | 'tender';
export interface Ask {
  kind: AskKind;
  at: number;
  /** swap: $k a year given up, and the extra part of a slice. tender: $k offered for half of what has vested. */
  cost: number;
  extra: number;
  /** What the other side is worth on average, $k. */
  ev: number;
  answer: null | boolean;
}
export type Ending = 'big' | 'meh' | 'shut';
export interface Chapter {
  /** Months without pay if the company shuts under you. */
  gap: number;
  offers: Offer[];
  pick: number | null;
  /** Doing well once the news is out. */
  strong: boolean;
  news: number;
  /** Month the cash runs out if it is weak. */
  end: number;
  ask: Ask;
  ending: Ending;
  out: null | Outcome;
}
export interface Outcome {
  pay: number;
  slice: number;
  spent: number;
  total: number;
  ending: Ending;
  /** 0 to 100 for each decision, and what the better choice was worth on average. */
  offer: number;
  leave: number;
  ask: number | null;
  best: number;
  bestLeave: 'stay' | 'leave' | 'cliff';
  score: number;
}
export interface Career {
  rank: OfferRank;
  entry: boolean;
  chapters: Chapter[];
  edges: string[];
  i: number;
  phase: 'choose' | 'years' | 'ask' | 'buy' | 'exit' | 'done' | 'over';
  t: number;
  month: number;
  /** Month you left, if you did. */
  left: number | null;
  /** Shares that you bought when you left. */
  bought: boolean;
  shut: boolean;
  pay: number;
  /** Changes made along the way. */
  payCut: number;
  more: number;
  sold: number;
  soldFor: number;
  asks: number;
  known: boolean;
  exit: number;
  money: number;
}
export type CareerEvent = { kind: 'late' } | { kind: 'cliff' } | { kind: 'news'; strong: boolean } | { kind: 'round' } | { kind: 'ask' } | { kind: 'shut' } | { kind: 'four' } | { kind: 'reveal' } | { kind: 'result'; c: Chapter };

const NAMES: [string, string][] = [
  ['Kelpwise', 'snacks made from seaweed'], ['Driftbox', 'boxes that track themselves'], ['Pebblepay', 'pocket money for families'], ['Hushbell', 'quiet doorbells'], ['Fernway', 'maps for hikers'], ['Quillnest', 'homework help'], ['Moonrake', 'night delivery'], ['Tinycart', 'robot trolleys'], ['Sunpatch', 'solar panels for flats'], ['Loomly Bay', 'clothes made to measure'], ['Barkbeat', 'health checks for dogs'], ['Foglight', 'weather for sailors'],
];
const KIND: Record<Stage, { value: [number, number]; mult: [number, number]; keep: number; odds: [number, number]; worth: [number, number]; pay: [number, number]; raised: [number, number] }> = {
  seed: { value: [8, 16], mult: [22, 34], keep: 0.5, odds: [0.1, 0.2], worth: [500, 1900], pay: [84, 104], raised: [0.2, 0.3] },
  growth: { value: [60, 140], mult: [5, 8], keep: 0.68, odds: [0.25, 0.4], worth: [240, 900], pay: [98, 122], raised: [0.35, 0.6] },
  late: { value: [500, 1100], mult: [1.8, 2.6], keep: 0.86, odds: [0.5, 0.65], worth: [70, 330], pay: [116, 144], raised: [0.4, 0.75] },
};
const round = (v: number, to: number) => Math.round(v / to) * to;
export const strike = (o: Offer) => (o.value / o.shares) * 0.3;
/** What it costs to buy a part of your options, $k. */
export const buyCost = (o: Offer, part: number, more = 0) => o.options * (1 + more) * part * strike(o);

/** $k your whole slice brings if the company is sold for `v` $M. Investors take their money back, or share, whichever is more. */
export function payout(o: Offer, v: number, keep: number) {
  const mine = o.slice * keep;
  const theirs = 1 - (1 - o.held) * keep;
  const raised = o.first / keep;
  if (theirs * v >= raised) return mine * v * 1000;
  return Math.max(0, v - raised) * (mine / (1 - theirs)) * 1000;
}
export const ifBig = (o: Offer) => payout(o, o.goal, o.keep);
export const ifMeh = (o: Offer) => payout(o, o.value * MEH_AT, 1);
const mehOdds = (odds: number) => (1 - odds) * MEH;
/** Average worth of the whole slice at given odds. */
export const sliceEv = (o: Offer, odds = o.odds) => odds * ifBig(o) + mehOdds(odds) * ifMeh(o);
/** Worth of an offer: four years of pay and the average slice, less what buying the shares costs. */
export const offerEv = (o: Offer) => o.pay * 4 + sliceEv(o);

/** Chances once the news is out. They average back to the odds in the offer. */
const up = (o: Offer) => Math.min(0.9, o.odds * 1.75);
const down = (o: Offer) => o.odds * 0.12;
const strongChance = (o: Offer) => (o.odds - down(o)) / (up(o) - down(o));
export const oddsNow = (o: Offer, news: null | boolean) => (news === null ? o.odds : news ? up(o) : down(o));
export const vestedAt = (m: number) => (m < CLIFF ? 0 : Math.min(1, m / MONTHS));

/** Average money from here on, $k, if you leave at month m, or never. Weak companies pay until their cash is gone. */
export function pathEv(o: Offer, c: Chapter, from: number, at: number | null, known: boolean, extra = { cut: 0, more: 0, sold: 0 }) {
  const pay = o.pay - extra.cut;
  const slice = (odds: number, m: number) => sliceEv(o, odds) * Math.max(0, vestedAt(m) * (1 + extra.more) - extra.sold);
  const month = (a: number, b: number, rate: number) => (Math.max(0, b - a) * rate) / 12;
  const odds = oddsNow(o, known ? c.strong : null);
  if (at !== null) return month(from, at, pay) + month(at, MONTHS, MARKET) + slice(odds, at);
  if (!known) return month(from, MONTHS, pay) + slice(odds, MONTHS);
  if (c.strong) return month(from, MONTHS, pay) + slice(odds, MONTHS);
  // Weak: most shut when the cash is gone
  const live = odds + mehOdds(odds);
  return slice(odds, MONTHS) + live * month(from, MONTHS, pay) + (1 - live) * (month(from, c.end, pay) + month(c.end + c.gap, MONTHS, MARKET));
}

function makeOffer(id: number, stage: Stage, pair: [string, string], r: Rng): Offer {
  const k = KIND[stage];
  const value = round(r.range(...k.value), stage === 'late' ? 50 : stage === 'growth' ? 10 : 1);
  const goal = round(value * r.range(...k.mult), stage === 'late' ? 100 : 10);
  const shares = r.pick(stage === 'late' ? [200, 400, 800] : stage === 'growth' ? [40, 80, 160] : [8, 20, 60]);
  const held = r.range(...k.raised);
  const o: Offer = { id, name: pair[0], does: pair[1], stage, pay: round(r.range(...k.pay), 2), value, shares, options: 0, slice: 0, first: Math.max(1, round(value * held * r.range(0.5, 1.1), value > 100 ? 10 : 1)), held, odds: round(r.range(...k.odds), 0.05), goal, keep: k.keep, asked: [] };
  o.slice = r.range(...k.worth) / (goal * k.keep * 1000);
  o.options = Math.max(1, round(o.slice * shares * 1000, o.slice * shares * 1000 > 40 ? 5 : 1));
  o.slice = o.options / (shares * 1000);
  return o;
}
function makeChapter(rank: OfferRank, entry: boolean, names: [string, string][], r: Rng, n: number): Chapter {
  let offers: Offer[] = [];
  for (let tries = 0; tries < 400; tries++) {
    offers = r.shuffle<Stage>(['seed', 'growth', 'late']).map((s, i) => makeOffer(i, s, names[i], r));
    const ev = offers.map(offerEv).sort((a, b) => b - a);
    const best = offers.find((o) => offerEv(o) === ev[0])!;
    const rich = offers.reduce((a, o) => (o.pay > a.pay ? o : a));
    const many = offers.reduce((a, o) => (o.options > a.options ? o : a));
    if (ev[0] - ev[1] < rank.gap || ev[0] - ev[1] > rank.gap * 3 || ev[0] - ev[2] < 90) continue;
    // The obvious pick is wrong twice in three
    if (n % 3 === 0 && (rich === best || many === best)) continue;
    if (n % 3 === 1 && rich !== best) continue;
    if (n % 3 === 2 && best.stage !== 'seed') continue;
    break;
  }
  const news = r.int(9, 25);
  return { gap: GAP, offers, pick: null, strong: false, news, end: news + r.int(8, 11), ask: { kind: 'swap', at: 0, cost: 0, extra: 0, ev: 0, answer: null }, ending: 'shut', out: null };
}
/** Settled once you have chosen, so that the numbers fit the company. */
function plan(c: Chapter, o: Offer, r: Rng) {
  c.strong = r.chance(strongChance(o));
  const odds = oddsNow(o, c.strong);
  const fair = r.chance(0.5);
  if (c.strong && c.news + 5 < 38) {
    const at = Math.max(CLIFF + 3, c.news + 5);
    const ev = (sliceEv(o, odds) * vestedAt(at)) / 2;
    c.ask = { kind: 'tender', at, cost: Math.max(1, round(ev * (fair ? r.range(1.5, 1.9) : r.range(0.35, 0.55)), 1)), extra: 0, ev, answer: null };
  } else {
    const extra = r.pick([0.25, 0.5]);
    const ev = sliceEv(o) * extra;
    c.ask = { kind: 'swap', at: 5, cost: Math.max(1, round((ev / 4) * (fair ? r.range(0.35, 0.55) : r.range(1.6, 2.1)), 1)), extra, ev, answer: null };
  }
  const x = r.next();
  c.ending = x < odds ? 'big' : x < odds + mehOdds(odds) ? 'meh' : 'shut';
}

export interface CareerWithRng extends Career { r: Rng }
export function openCareer(rankIndex: number, r: Rng, level: Level, edges: string[] = []): CareerWithRng {
  const entry = level === 'entry';
  const rank = offerLevel(OFFER_RANKS[Math.max(0, Math.min(OFFER_RANKS.length - 1, rankIndex))], level);
  const names = r.shuffle([...NAMES]);
  const chapters = [0, 1, 2].map((n) => makeChapter(rank, entry, names.slice(n * 3, n * 3 + 3), r, n));
  if (edges.includes('founder-friends')) for (const c of chapters) c.gap = 3;
  return { r, rank, entry, chapters, edges, i: 0, phase: 'choose', ...fresh(rank), money: 0 };
}
const fresh = (rank: OfferRank) => ({ t: 0, month: 0, left: null, bought: false, shut: false, pay: 0, payCut: 0, more: 0, sold: 0, soldFor: 0, asks: rank.asks, known: false, exit: 0 });
export const chapter = (d: Career) => d.chapters[d.i];
export const mine = (d: Career): Offer | null => {
  const c = chapter(d);
  return c.pick === null ? null : c.offers[c.pick];
};
export function askFact(d: Career, offer: number, fact: Fact) {
  const o = chapter(d).offers[offer];
  if (d.phase !== 'choose' || d.entry || d.asks <= 0 || !o || o.asked.includes(fact)) return false;
  o.asked.push(fact);
  d.asks--;
  return true;
}
export const knows = (d: Career, o: Offer, fact: Fact) => d.entry || d.phase !== 'choose' || o.asked.includes(fact);
export function accept(d: CareerWithRng, offer: number) {
  const c = chapter(d);
  if (d.phase !== 'choose' || !c.offers[offer]) return false;
  c.pick = offer;
  plan(c, c.offers[offer], d.r);
  d.phase = 'years';
  return true;
}
export const vested = (d: Career) => Math.max(0, vestedAt(d.left ?? (d.shut ? 0 : d.month)) * (1 + d.more) - d.sold);
export const odds = (d: Career) => {
  const o = mine(d);
  return o ? (d.shut ? 0 : oddsNow(o, d.known ? chapter(d).strong : null)) : 0;
};
/** Months of cash the company has left. */
export const runway = (d: Career) => {
  const c = chapter(d);
  if (c.strong && d.month >= c.news + 2) return 18;
  const end = c.strong ? c.news + 9 : c.end;
  return Math.max(0, Math.min(18, Math.ceil(end - d.month)));
};
/** Part of the company you were promised, as it stands now. */
export const sliceNow = (d: Career) => {
  const o = mine(d)!;
  return o.slice * (1 + d.more) * (d.known && chapter(d).strong && d.month >= chapter(d).news + 2 ? 0.8 : 1);
};
export function leave(d: Career) {
  if (d.phase !== 'years' || d.left !== null || d.shut) return false;
  d.left = d.month;
  const v = vested(d);
  if (!d.entry && v > 0) d.phase = 'buy';
  else {
    d.bought = v > 0;
    finish(d);
  }
  return true;
}
/** Leaving on Advanced: pay the strike price within 90 days, or lose the options. */
export function buyShares(d: Career, yes: boolean) {
  if (d.phase !== 'buy') return false;
  d.bought = yes;
  finish(d);
  return true;
}
export function answer(d: Career, yes: boolean) {
  const a = chapter(d).ask;
  if (d.phase !== 'ask') return false;
  a.answer = yes;
  if (yes && a.kind === 'swap') {
    d.payCut = a.cost;
    d.more = a.extra;
  } else if (yes) {
    d.soldFor = a.cost;
    d.sold = vested(d) / 2;
  }
  d.phase = 'years';
  return true;
}
function finish(d: Career) {
  if (d.left !== null) d.pay += ((MONTHS - d.left) * MARKET) / 12;
  d.phase = 'exit';
  d.exit = 0;
}
const part = (gap: number, scale: number) => Math.max(0, Math.min(100, 100 * (1 - gap / scale)));

function settle(d: Career): Outcome {
  const c = chapter(d);
  const o = mine(d)!;
  const v = d.left !== null && !d.bought ? 0 : vested(d);
  const ending: Ending = d.shut ? 'shut' : c.ending;
  const whole = ending === 'big' ? ifBig(o) : ending === 'meh' ? ifMeh(o) : 0;
  // Exercise is only charged up front if you left; at a sale it comes out of the price
  const cost = d.entry ? 0 : buyCost(o, v);
  const spent = d.left !== null && d.bought ? cost : 0;
  const slice = Math.max(0, whole * v - (d.left === null ? cost : 0));
  const evs = c.offers.map(offerEv);
  const best = Math.max(...evs);
  const x = { cut: d.payCut, more: d.more, sold: d.sold };
  // Leaving is judged from the news on, or from the moment you left if that came first
  const from = d.left !== null && d.left < c.news ? d.left : c.news;
  const known = from >= c.news;
  const did = pathEv(o, c, from, d.left, known, x);
  let top = pathEv(o, c, from, null, known, x);
  let bestLeave: Outcome['bestLeave'] = 'stay';
  for (const m of [from + 1, CLIFF, CLIFF + 1]) {
    if (m < from) continue;
    const ev = pathEv(o, c, from, m, known, x);
    if (ev > top + 4) {
      top = ev;
      bestLeave = m >= CLIFF && from < CLIFF ? 'cliff' : 'leave';
    }
  }
  const offer = part(best - evs[c.pick!], 120);
  // A few months late costs a little, going down with the ship a lot
  let go = part(Math.max(0, top - did - 6), 50);
  // Letting good shares lapse, or paying for bad ones
  if (d.left !== null && !d.entry && vested(d) > 0) {
    const gain = sliceEv(o, oddsNow(o, known ? c.strong : null)) * vested(d) - buyCost(o, vested(d));
    if (gain > 5 !== d.bought && Math.abs(gain) > 5) go *= 0.6;
  }
  const a = c.ask;
  const good = a.kind === 'swap' ? a.ev > a.cost * 4 : a.cost > a.ev;
  const ask = a.answer === null ? null : a.answer === good ? 100 : 15;
  const score = ask === null ? offer * 0.55 + go * 0.45 : offer * 0.45 + go * 0.35 + ask * 0.2;
  return { pay: d.pay, slice: slice + d.soldFor, spent, total: d.pay + slice + d.soldFor - spent, ending, offer, leave: go, ask, best: evs.indexOf(best), bestLeave, score };
}

/** Seconds of the ending: the investors are paid, then you. */
export const EXIT = 4.2;
export function stepCareer(d: Career, dt: number): CareerEvent[] {
  const out: CareerEvent[] = [];
  const c = chapter(d);
  if (d.phase === 'choose') {
    d.t += dt;
    if (d.t >= d.rank.clock) out.push({ kind: 'late' });
  } else if (d.phase === 'years') {
    const was = d.month;
    d.month = Math.min(MONTHS, d.month + dt * d.rank.pace);
    const o = mine(d)!;
    d.pay += ((d.month - was) * (o.pay - d.payCut)) / 12;
    const passed = (m: number) => was < m && d.month >= m;
    if (passed(CLIFF)) out.push({ kind: 'cliff' });
    if (passed(c.news)) {
      d.known = true;
      out.push({ kind: 'news', strong: c.strong });
    }
    if (c.strong && passed(c.news + 2)) out.push({ kind: 'round' });
    if (passed(c.ask.at) && c.ask.answer === null) {
      d.phase = 'ask';
      out.push({ kind: 'ask' });
    } else if (!c.strong && passed(c.end) && c.ending === 'shut') {
      d.shut = true;
      d.pay += (Math.max(0, MONTHS - d.month - chapter(d).gap) * MARKET) / 12;
      out.push({ kind: 'shut' });
      d.phase = 'exit';
      d.exit = 0;
    } else if (d.month >= MONTHS) {
      out.push({ kind: 'four' });
      d.bought = true;
      finish(d);
    }
  } else if (d.phase === 'exit') {
    const was = d.exit;
    d.exit += dt;
    if (was < 1.4 && d.exit >= 1.4) out.push({ kind: 'reveal' });
    if (d.exit >= EXIT) {
      c.out = settle(d);
      d.money += c.out.total;
      d.phase = 'done';
      out.push({ kind: 'result', c });
    }
  }
  return out;
}
export function nextChapter(d: Career) {
  if (d.phase !== 'done') return false;
  if (d.i + 1 >= d.chapters.length) d.phase = 'over';
  else Object.assign(d, { i: d.i + 1, phase: 'choose', ...fresh(d.rank) });
  return true;
}
export const played = (d: Career) => d.chapters.filter((c) => c.out);
/** Decisions that were right when they were made. */
export const goodCalls = (d: Career) => played(d).reduce((s, c) => s + (c.out!.offer >= 80 ? 1 : 0) + (c.out!.leave >= 75 ? 1 : 0) + (c.out!.ask === 100 ? 1 : 0), 0);
export const calls = (d: Career) => played(d).reduce((s, c) => s + 2 + (c.out!.ask === null ? 0 : 1), 0);
/** Earned a quarter more than the best offers expect. Always worth a star, lucky or not. */
export const greatRun = (d: Career) => played(d).length === d.chapters.length && d.money >= 1.25 * d.chapters.reduce((s, c) => s + Math.max(...c.offers.map(offerEv)), 0);
export const offerScore = (d: Career) => Math.round(played(d).reduce((s, c) => s + c.out!.score, 0) / d.chapters.length);
export function offerTakeaway(d: Career) {
  const o = played(d).map((c) => c.out!);
  if (d.entry) return o.some((x) => x.offer < 60) ? 'Most startups do not make it. Compare what you are paid for sure with the chance of a big win.' : 'A slice is only worth the chance that the company makes it, times what it would be worth then.';
  if (o.some((x) => x.offer < 60)) return 'The number of options means nothing until you divide by all the shares, then weigh it by the odds.';
  if (o.some((x) => x.leave < 60)) return 'Watch the cash, not the promises. When a company runs low, what has vested is all you will get.';
  if (o.some((x) => x.ending === 'meh')) return 'Investors get their money back first. In a small sale there can be nothing left for everyone else.';
  return 'New rounds shrink your slice but grow the pie. What counts is the slice times the value times the odds.';
}
