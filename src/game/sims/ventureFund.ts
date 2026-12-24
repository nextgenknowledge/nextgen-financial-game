/**
 * Seed Street (San Francisco): run a $20M venture fund for eight years. Startups pitch in the first
 * three. The deck shows sales and growth; your limited meeting hours buy the numbers underneath
 * (what a customer costs and is worth, whether customers stay, how much cash growth burns). Then
 * companies grow, raise money that dilutes you, take buyout offers or run out of cash. Most fail, so
 * one or two winners make the whole fund, if you backed them and kept your share.
 *
 * Money is in millions of dollars. Pure model (tests/sims/ventureFund.test.ts); the scene is
 * src/activities/world/StreetScene.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const FUND = 20;
export const YEARS = 8;
export const PITCH_YEARS = 3;
export const CHEQUES = [0.5, 1, 2] as const;

export interface FundRank {
  name: string;
  news: string;
  /** Winners backed (3x or better), over every run, to reach it. */
  at: number;
  pitches: number;
  hours: number;
  /** How rosy founders' decks are, and how much the money market swings. */
  spin: number;
  swing: number;
}
export const FUND_RANKS: FundRank[] = [
  { name: 'Scout', news: 'Three pitches a year, and enough time to ask good questions.', at: 0, pitches: 3, hours: 6, spin: 0.5, swing: 0.15 },
  { name: 'Principal', news: 'Money gets easy some years and scarce in others. Weak startups cannot raise in the scarce ones.', at: 2, pitches: 3, hours: 5, spin: 0.6, swing: 0.3 },
  { name: 'Partner', news: 'Four pitches a year, shinier decks and fewer hours for each.', at: 6, pitches: 4, hours: 7, spin: 0.72, swing: 0.38 },
  { name: 'General Partner', news: 'The whole street, and the widest swings in the money market.', at: 13, pitches: 4, hours: 6, spin: 0.8, swing: 0.5 },
];

/** A rank as it plays at each difficulty: Entry has more meeting time and calmer markets, Advanced shinier decks and wider swings. */
export function fundLevel(rank: FundRank, level?: Difficulty): FundRank {
  if (level === 'entry') return { ...rank, pitches: 3, hours: 7, spin: 0.4, swing: 0.1 };
  if (level === 'advanced') return { ...rank, spin: Math.min(0.85, rank.spin + 0.08), swing: Math.min(0.55, rank.swing + 0.08) };
  return rank;
}

export type AskId = 'unit' | 'stay' | 'burn';
export const ASKS: Record<AskId, { name: string; asks: string }> = {
  unit: { name: 'Unit economics', asks: 'What does a customer cost, and what is one worth?' },
  stay: { name: 'Customer records', asks: 'Do last year\'s customers spend more now, or leave?' },
  burn: { name: 'Bank statements', asks: 'How much cash does each new dollar of sales burn?' },
};
export const ASK_IDS: AskId[] = ['unit', 'stay', 'burn'];

const IDEAS: [string, string][] = [
  ['Oxbow Payroll', 'Pays hourly workers the day they work'],
  ['Kindling Robots', 'Robot arms for small bakeries'],
  ['Saltgrass Power', 'Batteries for apartment blocks'],
  ['Parcel Porch', 'Lockers that keep deliveries safe'],
  ['Juniper Clinic', 'Video visits with physical therapists'],
  ['Tally Harbor', 'Bookkeeping for food trucks'],
  ['Lantern Maps', 'Finds leaks in city water pipes'],
  ['Mossy Labs', 'Packaging grown from mushrooms'],
  ['Clover Tutor', 'Maths help that speaks nine languages'],
  ['Ridgeline Crew', 'Schedules for building sites'],
  ['Otter Insure', 'Insurance for musical instruments'],
  ['Plumb Studio', 'Lets plumbers quote a job from photos'],
  ['Fog City Freight', 'Fills empty space on lorries'],
  ['Basil Kitchen', 'Menus and stock for school canteens'],
];

export interface Startup {
  id: number;
  name: string;
  line: string;
  /** Hidden: how well customers pay back, stay, and how lean the team is (bell curves around 0). */
  q: [number, number, number];
  /** Growth it can really manage, fading each year. */
  pace: number;
  /** Last year's growth according to the deck. */
  shown: number;
  grew: number;
  arr: number;
  cash: number;
  burn: number;
  age: number;
  asked: AskId[];
  /** This seed round. */
  raise: number;
  post: number;
  /** Your share, what you paid, and what has come back. */
  own: number;
  paid: number;
  back: number;
  value: number;
  status: 'pitch' | 'passed' | 'live' | 'sold' | 'dead' | 'listed';
  history: number[];
}
export type Decision =
  | { kind: 'raise'; id: number; raise: number; pre: number; yours: number; down: boolean }
  | { kind: 'offer'; id: number; price: number; yours: number };
export interface News {
  id: number;
  tone: 'up' | 'down' | 'flat';
  text: string;
}
export interface Street {
  rankIndex: number;
  rank: FundRank;
  rng: Rng;
  /** How sound each answer to a raise or an offer was when you gave it, 0 to 1. */
  answers: number[];
  ideas: [string, string][];
  year: number;
  phase: 'pitch' | 'decide' | 'over';
  cash: number;
  hours: number;
  /** Money market: 1 is normal, above is easy, below is scarce. */
  mood: number;
  firms: Startup[];
  queue: Decision[];
  news: News[];
  entry: boolean;
  /** Edges from San Francisco's building games (src/game/careers.ts). */
  edges: string[];
}

const bell = (r: Rng) => Math.max(-2, Math.min(2.1, r.normal()));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const ltvCac = (f: Startup) => Math.round(Math.exp(0.85 + 0.6 * f.q[0]) * 10) / 10;
export const payback = (f: Startup) => Math.round(clamp(38 / ltvCac(f), 3, 48));
export const retention = (f: Startup) => Math.round(102 + 15 * f.q[1]);
export const burnMultiple = (f: Startup) => Math.round(Math.exp(0.5 - 0.42 * f.q[2]) * 10) / 10;

export function answer(f: Startup, id: AskId): { text: string; tone: 'good' | 'mid' | 'bad' } {
  if (id === 'unit') {
    const v = ltvCac(f);
    return { text: `A customer is worth ${v.toFixed(1)}x what it costs to win one, and pays that back in ${payback(f)} months.`, tone: v >= 3 ? 'good' : v >= 1.8 ? 'mid' : 'bad' };
  }
  if (id === 'stay') {
    const v = retention(f);
    return { text: `Last year's customers now spend ${v}% of what they did then. ${v >= 110 ? 'It grows even without new ones.' : v >= 95 ? 'About as many leave as spend more.' : 'Customers are leaking away.'}`, tone: v >= 110 ? 'good' : v >= 95 ? 'mid' : 'bad' };
  }
  const v = burnMultiple(f);
  return { text: `It burns $${v.toFixed(1)} for each new $1 of yearly sales.`, tone: v <= 1.3 ? 'good' : v <= 2.2 ? 'mid' : 'bad' };
}

function pitch(s: Street): Startup {
  const r = s.rng;
  const q: Startup['q'] = [bell(r), bell(r), bell(r)];
  const [name, line] = s.ideas[s.firms.length % s.ideas.length];
  const pace = clamp(0.06 + 0.52 * q[0] + 0.52 * q[1], -0.4, 1.7);
  // Spending on adverts can make any year look good, so the deck is a weak clue
  const shown = clamp(pace * (1 - s.rank.spin) + s.rank.spin * r.range(0.6, 2.2) + r.normal() * 0.3 + 0.35, 0.2, 3);
  const arr = r.range(0.25, 0.75);
  const raise = Math.round(r.range(2, 3.5) * 2) / 2;
  const post = Math.round(clamp(5 + shown * 4.2 + r.normal() * 1.2, 6, 18) * s.mood);
  return { id: s.firms.length, name, line, q, pace, shown, grew: shown, arr, cash: raise, burn: 1, age: 0, asked: freeAsks(s), raise, post, own: 0, paid: 0, back: 0, value: post, status: 'pitch', history: [arr] };
}

export function startFund(rankIndex: number, rng: Rng, edges: string[] = [], level?: Difficulty): Street {
  const s: Street = { answers: [], rankIndex, rank: fundLevel(FUND_RANKS[rankIndex], level), rng, ideas: rng.shuffle([...IDEAS]), year: 1, phase: 'pitch', cash: FUND, hours: 0, mood: 1, firms: [], queue: [], news: [], entry: level === 'entry', edges };
  openYear(s);
  return s;
}
function openYear(s: Street) {
  s.phase = 'pitch';
  s.hours = s.rank.hours + (s.edges.includes('old-colleagues') ? 1 : 0);
  if (s.year <= PITCH_YEARS) for (let i = 0; i < s.rank.pitches; i++) s.firms.push(pitch(s));
}
/** Product eye (Ship It) and Cash sense (Freelance Puzzles): papers you get without spending a meeting hour. */
export function freeAsks(s: Street): AskId[] {
  const out: AskId[] = [];
  if (s.edges.includes('product-eye')) out.push('stay');
  if (s.edges.includes('cash-sense')) out.push('burn');
  return out;
}
/** What the answers so far say: more good ones than bad, or the other way round. Null before any question. */
export function pitchLight(f: Startup): 'green' | 'yellow' | 'red' | null {
  if (!f.asked.length) return null;
  const n = f.asked.reduce((a, q) => a + { good: 1, mid: 0, bad: -1 }[answer(f, q).tone], 0);
  return n > 0 ? 'green' : n < 0 ? 'red' : 'yellow';
}
export const pitching = (s: Street) => s.firms.filter((f) => f.status === 'pitch');
export const held = (s: Street) => s.firms.filter((f) => f.own > 0 && f.status === 'live');

export function question(s: Street, id: number, a: AskId): boolean {
  const f = s.firms[id];
  if (s.phase !== 'pitch' || f?.status !== 'pitch' || f.asked.includes(a) || s.hours < 1) return false;
  s.hours--;
  f.asked.push(a);
  return true;
}
/** Set how much to put in a pitching startup this year; 0 takes it back. */
export function fund(s: Street, id: number, cheque: number): boolean {
  const f = s.firms[id];
  if (s.phase !== 'pitch' || f?.status !== 'pitch' || cheque > s.cash + f.paid + 1e-9) return false;
  s.cash += f.paid - cheque;
  f.paid = cheque;
  f.own = cheque / f.post;
  return true;
}

/** What you get when a company sells: your money back first, or your share, whichever is more. */
export const payout = (f: Startup, price: number) => Math.min(price, Math.max(f.own * price, Math.min(f.paid, price * 0.8)));
const worthOf = (f: Startup, mood: number) => f.arr * clamp(3 + 10 * f.grew, 1.5, 18) * mood;

/** Close the year: every live company grows, and whatever needs you joins the queue. */
export function closeYear(s: Street) {
  if (s.phase !== 'pitch') return;
  const r = s.rng;
  s.news = [];
  for (const f of s.firms) if (f.status === 'pitch') f.status = f.own > 0 ? 'live' : 'passed';
  s.mood = clamp(1 + (s.mood - 1) * 0.3 + r.normal() * s.rank.swing, 0.45, 1.6);
  for (const f of s.firms) {
    if (f.status !== 'live' && f.status !== 'passed') continue;
    const before = f.arr;
    f.age++;
    f.grew = clamp(f.pace * 0.86 ** (f.age - 1) + r.normal() * 0.24 + (s.mood - 1) * 0.2, -0.5, 3);
    f.arr = Math.max(0.05, f.arr * (1 + f.grew));
    f.history.push(f.arr);
    f.burn = Math.max(0.5, burnMultiple(f) * Math.max(0, f.arr - before) * 0.75 + 0.35);
    // Big, efficient companies start paying their own way
    if (f.arr > 14) f.burn *= 0.35;
    f.cash -= f.burn;
    f.value = Math.max(0.5, worthOf(f, s.mood));
    if (f.status === 'passed') {
      // Not yours, but still on the street: it lives or dies by the same rules
      if (f.cash < 0) {
        if (f.grew > 0.35 / s.mood) f.cash = f.burn * 2;
        else f.status = 'dead';
      }
      continue;
    }
    const last = s.year >= YEARS;
    if (f.cash < f.burn * 0.6 && !last) {
      const down = f.value < f.post;
      if (f.grew > 0.32 / s.mood && f.value > 3) {
        const raise = Math.round(Math.max(2, Math.min(f.value * 0.3, f.burn * 2.4)) * 10) / 10;
        s.queue.push({ kind: 'raise', id: f.id, raise, pre: f.value, yours: Math.min(f.own * raise, raise), down });
        continue;
      }
      if (f.cash < 0) {
        const scrap = f.arr * 0.9;
        f.back = payout(f, scrap);
        s.cash += f.back;
        f.status = 'dead';
        f.value = 0;
        s.news.push({ id: f.id, tone: 'down', text: `${f.name} ran out of cash and nobody would lend it more. You got $${f.back.toFixed(1)}M back.` });
        continue;
      }
    }
    if (!last && f.age >= 2 && r.chance(0.2)) {
      const price = f.value * r.range(0.85, 1.45);
      s.queue.push({ kind: 'offer', id: f.id, price, yours: payout(f, price) });
      continue;
    }
    s.news.push({ id: f.id, tone: f.grew > 0.5 ? 'up' : f.grew < 0.15 ? 'down' : 'flat', text: `${f.name} ${f.grew >= 0 ? 'grew' : 'shrank'} ${Math.abs(f.grew * 100).toFixed(0)}%, to $${f.arr.toFixed(1)}M of yearly sales.` });
  }
  s.phase = 'decide';
  if (!s.queue.length) return;
}

/** Answer the decision at the front of the queue. */
export function decide(s: Street, yes: boolean): News | null {
  const d = s.queue[0];
  if (s.phase !== 'decide' || !d) return null;
  const f = s.firms[d.id];
  let n: News;
  // Growth fades, so what a company is growing at now says most about it. In between, either answer is fine
  const strong = f.grew > 0.6;
  const weak = f.grew < 0.35;
  if (d.kind === 'offer') s.answers.push(yes ? (strong ? 0.3 : 1) : weak ? 0.2 : 1);
  else if (s.cash >= d.yours) s.answers.push(yes ? (weak ? 0.2 : 1) : strong && !d.down ? 0.2 : 1);
  if (d.kind === 'raise') {
    const join = yes && s.cash >= d.yours;
    const post = d.pre + d.raise;
    const before = f.own;
    f.own = (f.own * d.pre + (join ? d.yours : 0)) / post;
    if (join) {
      f.paid += d.yours;
      s.cash -= d.yours;
    }
    f.cash += d.raise;
    f.post = post;
    f.value = post;
    n = { id: f.id, tone: d.down ? 'down' : 'up', text: join ? `You put in $${d.yours.toFixed(1)}M and kept ${(f.own * 100).toFixed(1)}% of ${f.name}.` : `New investors came in. Your share of ${f.name} went from ${(before * 100).toFixed(1)}% to ${(f.own * 100).toFixed(1)}%.` };
  } else if (yes) {
    f.back = d.yours;
    s.cash += d.yours;
    f.status = 'sold';
    n = { id: f.id, tone: d.yours > f.paid ? 'up' : 'down', text: `${f.name} sold for $${d.price.toFixed(0)}M. Your part is $${d.yours.toFixed(1)}M.` };
  } else n = { id: f.id, tone: 'flat', text: `You held on to ${f.name}.` };
  s.news.push(n);
  s.queue.shift();
  return n;
}

export function nextYear(s: Street) {
  if (s.phase !== 'decide' || s.queue.length) return;
  if (s.year >= YEARS) {
    for (const f of s.firms) {
      if (f.status !== 'live') continue;
      // The fund's life is over: list the big ones, sell the rest at a discount
      const big = f.arr >= 25;
      f.back = payout(f, f.value * (big ? 1 : 0.75));
      f.status = big ? 'listed' : 'sold';
      s.cash += f.back;
    }
    s.phase = 'over';
    return;
  }
  s.year++;
  openYear(s);
}

/* ───────── How it went ───────── */

export const marks = (s: Street) => held(s).reduce((a, f) => a + payout(f, f.value), 0);
/** Everything the fund has, over what investors gave it. */
export const multiple = (s: Street) => (s.cash + marks(s)) / FUND;
export const fundIrr = (s: Street) => multiple(s) ** (1 / YEARS) - 1;
export const backed = (s: Street) => s.firms.filter((f) => f.paid > 0);
export const result = (f: Startup) => (f.status === 'live' ? payout(f, f.value) : f.back) / (f.paid || 1);
export const winners = (s: Street) => backed(s).filter((f) => result(f) >= 3).length;

/** What backing a startup is worth, from what its answers would tell you: customers who pay back and stay. */
const promise = (f: Startup) => f.pace - 0.12;
/** How well you chose, 0 to 1: mostly which startups you backed, then who you followed and who you sold. */
export function wellJudged(s: Street): number {
  const mine = backed(s);
  const top = s.firms.reduce((a, f) => a + Math.max(0, promise(f)), 0);
  if (!mine.length) return 0;
  const picks = clamp(mine.reduce((a, f) => a + Math.max(-0.6, promise(f) < 0 ? promise(f) * 1.6 : promise(f)), 0) / Math.max(0.25, top * 0.7), 0, 1);
  const after = s.answers.length ? s.answers.reduce((a, b) => a + b, 0) / s.answers.length : 1;
  return picks * (0.7 + 0.3 * after);
}
/** A fund that returns this much is a great fund, however it got there: always worth a star. */
export const GREAT_FUND = 3;
export const luckyFund = (s: Street) => s.year >= YEARS && multiple(s) >= GREAT_FUND && wellJudged(s) < 0.45;
/** Mostly how well you chose, and a third on what came back. Leaving early counts the years you ran. */
export function fundScore(s: Street): number {
  const m = multiple(s);
  const result = clamp(m <= 1 ? m * 22 : 22 + Math.log(m) * 62, 0, 100);
  const score = Math.round(wellJudged(s) * 66 * (Math.min(s.year, YEARS) / YEARS) + result * 0.34);
  return s.year >= YEARS && multiple(s) >= GREAT_FUND ? Math.max(40, score) : score;
}
export function fundTakeaway(s: Street): string {
  const b = backed(s);
  if (!b.length) return 'You never wrote a cheque. Venture investors expect most startups to fail, and take the risk anyway because one big winner can pay for all of them.';
  const best = b.reduce((a, f) => (f.back > a.back ? f : a));
  const total = b.reduce((a, f) => a + f.back, 0);
  const share = total > 0 ? Math.round((best.back / total) * 100) : 0;
  if (b.length > 3 && multiple(s) < 1.7 && wellJudged(s) >= 0.7) return 'You backed good companies and luck was not with you. Even the best funds miss often, so they judge themselves on their choices and keep choosing the same way.';
  const missed = s.firms.filter((f) => f.paid === 0 && f.arr > 15).sort((x, y) => y.arr - x.arr)[0];
  if (b.length <= 3) return `You backed only ${b.length}. Returns in venture follow a power law: nearly all the money comes from a few companies, so a fund needs enough tries to own one of them.`;
  if (multiple(s) >= 2) return `${best.name} made ${share}% of everything you got back. That is the power law: losers cost you one cheque each, while a winner you keep funding can return many times over.`;
  if (missed) return `You passed on ${missed.name}, which reached $${missed.arr.toFixed(0)}M of yearly sales. Strong unit economics and customers who stay say more than last year's growth in a pitch deck.`;
  return 'Growth that is bought with adverts fades when the money does. Look for customers worth three times what they cost, who spend more each year, then keep cash to follow your winners.';
}
