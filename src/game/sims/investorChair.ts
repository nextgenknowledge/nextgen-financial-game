/**
 * The Investor's Chair (Startup Pitch Theater): eight founders pitch with three quick stats. Offer
 * money for a slice of their company on the equity slider and haggle: lowball too hard and they
 * walk off; a rival investor may outbid you. Then five years fast-forward: most startups fail, a
 * few return a little, and one might become huge (venture's power law). From Portfolio Manager on
 * the Earnings Desk, the last four founders raise growth rounds instead: bigger, steadier companies
 * with smaller jackpots. Pure model
 * (tests/sims/investorChair.test.ts); the screen is src/activities/kinds/games/InvestorChair.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const PITCHES = 8;
export const PITCH_SECONDS = 12;
export const FUND = 100_000;
/** Entry: fewer founders, no rival investors. */
export const EASY_PITCHES = 6;
/** Advanced: a company that takes off sells new shares to grow, and every old slice shrinks to this share of itself. */
export const DILUTION = { seed: 0.75, growth: 0.9 } as const;

export type Market = 'small' | 'medium' | 'huge';
export interface Startup {
  id: number;
  name: string;
  icon: string;
  idea: string;
  growth: number;
  team: number;
  market: Market;
  /** What they ask: amount for a share. */
  ask: number;
  askPct: number;
  /** Hidden: true quality 0..1 and the valuation they'd really accept. */
  q: number;
  fair: number;
  walkAway: number;
  rival: null | { pct: number };
  /** A seed round (early, risky) or a growth round (bigger, steadier, smaller upside). */
  stage: 'seed' | 'growth';
}

export const GROWTH_ROUNDS = 4;

export interface Deal {
  startup: Startup;
  amount: number;
  pct: number;
  /** Filled in by the fast-forward. */
  multiple?: number;
  outcome?: string;
  value?: number;
  /** Your slice after the company sold new shares (Advanced). */
  dilutedTo?: number;
}

export interface ChairState {
  level?: Difficulty;
  i: number;
  startups: Startup[];
  cash: number;
  deals: Deal[];
  /** Lowball attempts on the current pitch. */
  tries: number;
  counter: number | null;
  walked: number;
  outbid: number;
  passed: number;
  revealed: number;
}

const IDEAS: [string, string, string][] = [
  ['Crumb', '🍔', 'Leftover food from cafés, sold cheap at closing time'],
  ['Stepwise', '👟', 'Running shoes that tell you when to replace them'],
  ['Tutorly', '🎓', 'Live homework help from university students'],
  ['Petpal', '🐾', 'Dog walkers on demand, booked in two taps'],
  ['Gridly', '⚡', 'Home batteries that sell power back at peak times'],
  ['Shelfie', '📚', 'Swap your old books with neighbours'],
  ['Fixit', '🔧', 'Video calls with a plumber before you pay for a visit'],
  ['Greenbox', '🌱', 'A kit that grows salad on a windowsill'],
  ['Ticketly', '🎟', 'Resell concert tickets at face value only'],
  ['Cartwise', '🛒', 'Groceries planned around what\'s on sale this week'],
  ['Skyfarm', '🏙', 'Vertical farms on top of supermarkets'],
  ['Lingo', '💬', 'Learn a language by texting a friendly bot'],
];

export function newChair(rng: Rng, opts: { growth?: boolean; level?: Difficulty } = {}): ChairState {
  const easy = opts.level === 'entry';
  const startups = rng.shuffle([...IDEAS]).slice(0, easy ? EASY_PITCHES : PITCHES).map(([name, icon, idea], id) => {
    const growth = Math.round(rng.range(2, 28));
    const team = rng.int(1, 5);
    const market = rng.pick(['small', 'medium', 'huge'] as Market[]);
    const q = Math.max(0, Math.min(1, 0.45 * (growth / 28) + 0.3 * ((team - 1) / 4) + (market === 'huge' ? 0.2 : market === 'medium' ? 0.1 : 0) + 0.25 * (rng.next() - 0.5)));
    const fair = Math.round((60_000 + q * 340_000) / 5_000) * 5_000;
    const ask = rng.pick([10_000, 15_000, 20_000, 25_000]);
    // Founders open about 40% above what they'd really take
    const askVal = fair * rng.range(1.25, 1.6);
    const askPct = Math.max(1, Math.round((ask / askVal) * 100));
    const rival = rng.chance(0.3) ? { pct: Math.max(1, Math.round((ask / (fair * rng.range(0.95, 1.2))) * 100)) } : null;
    return { id, name, icon, idea, growth, team, market, ask, askPct, q, fair, walkAway: fair * 0.75, rival, stage: 'seed' as Startup['stage'] };
  });
  if (opts.growth)
    for (const k of startups.slice(easy ? -2 : -GROWTH_ROUNDS)) {
      // Already selling and growing more slowly, run by people who have done it before
      k.stage = 'growth';
      k.growth = rng.int(3, 9);
      k.team = rng.int(3, 5);
      k.market = rng.pick(['medium', 'huge'] as Market[]);
      k.q = rng.range(0.45, 0.85);
      k.fair = Math.round((320_000 + k.q * 640_000) / 10_000) * 10_000;
      k.ask = rng.pick([40_000, 50_000]);
      k.askPct = Math.max(1, Math.round((k.ask / (k.fair * rng.range(1.15, 1.4))) * 100));
      k.walkAway = k.fair * 0.82;
      k.rival = rng.chance(0.45) ? { pct: Math.max(1, Math.round((k.ask / (k.fair * rng.range(1, 1.15))) * 100)) } : null;
    }
  if (easy) for (const k of startups) k.rival = null;
  return { level: opts.level, i: 0, startups, cash: FUND, deals: [], tries: 0, counter: null, walked: 0, outbid: 0, passed: 0, revealed: 0 };
}

/** How strong a company looks from what the founder shows you, 0 to about 1. */
export const strength = (p: Startup) => (p.stage === 'growth' ? 0.35 + (p.team - 3) * 0.1 + (p.market === 'huge' ? 0.15 : 0) : 0.45 * (p.growth / 28) + 0.3 * ((p.team - 1) / 4) + (p.market === 'huge' ? 0.2 : p.market === 'medium' ? 0.1 : 0));
export const strengthLight = (p: Startup): 'good' | 'warn' | 'bad' => (strength(p) >= 0.48 ? 'good' : strength(p) >= 0.3 ? 'warn' : 'bad');
/** Entry's three offers: take the founder's price, ask for more, or push hard. */
export const easyOffers = (p: Startup) => [p.askPct, Math.max(p.askPct + 1, Math.round(p.askPct * 1.45)), Math.max(p.askPct + 2, Math.round(p.askPct * 2.3))];

export const pitch = (s: ChairState): Startup | null => s.startups[s.i] ?? null;
export const valuation = (amount: number, pct: number) => amount / (pct / 100);

export type OfferResult = { kind: 'accepted'; pct: number } | { kind: 'counter'; pct: number } | { kind: 'walked' } | { kind: 'outbid'; pct: number } | { kind: 'broke' };

/** Offer the founder's asked amount for `pct` percent of the company. */
export function offer(s: ChairState, pct: number): OfferResult {
  const p = pitch(s)!;
  if (s.cash < p.ask) return { kind: 'broke' };
  const val = valuation(p.ask, pct);
  // A rival offering a better deal for the founder (less equity) wins it
  if (p.rival && p.rival.pct < pct) {
    s.outbid++;
    next(s);
    return { kind: 'outbid', pct: p.rival.pct };
  }
  if (val >= p.walkAway) return close(s, pct);
  s.tries++;
  if (s.tries >= 2 || val < p.walkAway * 0.5) {
    s.walked++;
    next(s);
    return { kind: 'walked' };
  }
  // Meet in the middle between their ask and your offer, but never below their walk-away
  const mid = Math.max(valuation(p.ask, p.askPct) * 0.5 + val * 0.5, p.walkAway);
  s.counter = Math.max(1, Math.floor((p.ask / mid) * 100));
  return { kind: 'counter', pct: s.counter };
}

export function acceptCounter(s: ChairState): OfferResult {
  if (s.counter === null) return { kind: 'walked' };
  return close(s, s.counter);
}

function close(s: ChairState, pct: number): OfferResult {
  const p = pitch(s)!;
  s.cash -= p.ask;
  s.deals.push({ startup: p, amount: p.ask, pct });
  next(s);
  return { kind: 'accepted', pct };
}

export function pass(s: ChairState) {
  s.passed++;
  next(s);
}

function next(s: ChairState) {
  s.i++;
  s.tries = 0;
  s.counter = null;
}

export const pitchesOver = (s: ChairState) => s.i >= s.startups.length;

const OUTCOMES: [number, string][] = [
  [0, 'Ran out of money and shut down'],
  [0.4, 'Sold for parts'],
  [1, 'Still going, about break-even'],
  [3, 'Bought by a bigger company'],
  [10, 'Became a big business'],
  [40, 'A breakout hit!'],
];

const GROWTH_OUTCOMES: [number, string][] = [
  [0, 'Ran out of money and shut down'],
  [0.5, 'Sold for less than it raised'],
  [1, 'Still going, about break-even'],
  [2, 'Bought by a bigger company'],
  [4, 'Became a big business'],
  [8, 'Listed on the stock market'],
];

/** Five years later: power-law outcomes, better odds for better startups. Growth rounds fail less and win smaller. */
export function fastForward(s: ChairState, rng: Rng) {
  for (const d of s.deals) {
    const q = d.startup.q;
    const growth = d.startup.stage === 'growth';
    const w = growth ? [0.2 - 0.12 * q, 0.12, 0.28, 0.18 + 0.1 * q, 0.1 + 0.06 * q, 0.03 + 0.05 * q] : [0.62 - 0.35 * q, 0.1, 0.12, 0.09 + 0.12 * q, 0.05 + 0.15 * q, 0.02 + 0.08 * q];
    let r = rng.next() * w.reduce((a, b) => a + b, 0);
    let k = 0;
    while (r > w[k]) (r -= w[k]), k++;
    const [m, outcome] = (growth ? GROWTH_OUTCOMES : OUTCOMES)[k];
    // Your stake's value: the company's value relative to what you paid
    const paidVal = valuation(d.amount, d.pct);
    d.multiple = (m * d.startup.fair) / paidVal;
    d.outcome = outcome;
    if (s.level === 'advanced' && m >= 3) {
      const keep = DILUTION[d.startup.stage];
      d.multiple *= keep;
      d.dilutedTo = Math.round(d.pct * keep * 10) / 10;
    }
    d.value = d.amount * d.multiple;
  }
}

export const invested = (s: ChairState) => s.deals.reduce((t, d) => t + d.amount, 0);
export const endValue = (s: ChairState) => s.cash + s.deals.reduce((t, d) => t + (d.value ?? 0), 0);
export const fundMultiple = (s: ChairState) => endValue(s) / FUND;

/** 0..100 by how the whole fund did; investing nothing scores low too (that's not venture investing). */
export function chairScore(s: ChairState): number {
  if (!s.deals.length) return 15;
  const m = fundMultiple(s);
  const spread = Math.min(1, s.deals.length / 5);
  return Math.round(Math.max(0, Math.min(100, (m < 1 ? 15 + m * 30 : 45 + Math.log2(m) * 30) * (0.8 + 0.2 * spread))));
}

export function lossCause(s: ChairState): string | undefined {
  if (chairScore(s) >= 45) return undefined;
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (!s.deals.length) return `You didn't back anyone. ${s.walked ? `${s.walked} founders walked off after lowball offers. ` : ''}Venture investing means placing several bets, knowing most will fail.`;
  const winners = s.deals.filter((d) => (d.multiple ?? 0) >= 3).length;
  if (s.deals.length < 4 && !winners) return `You backed only ${s.deals.length} startup${s.deals.length > 1 ? 's' : ''} and none took off. With so few bets, you needed luck; more, smaller bets give the rare big winner a chance to show up.`;
  const avgPaid = s.deals.reduce((t, d) => t + valuation(d.amount, d.pct) / d.startup.fair, 0) / s.deals.length;
  if (avgPaid > 1.15) return `You paid about ${Math.round((avgPaid - 1) * 100)}% more than these companies were worth, on average. Overpaying shrinks every win, and ${usd(invested(s))} in, the fund ended at ${usd(endValue(s))}.`;
  return `Most of your startups failed, which is normal, but no breakout hit came along to pay for them. The fund ended at ${usd(endValue(s))}.`;
}

export function takeaway(s: ChairState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  const failed = s.deals.filter((d) => (d.multiple ?? 0) < 0.5).length;
  const best = [...s.deals].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  if (best && (best.multiple ?? 0) >= 3) return `${failed} of your ${s.deals.length} startups failed, and ${best.startup.name} alone turned ${usd(best.amount)} into ${usd(best.value ?? 0)}. In venture capital, a few big winners pay for all the losers; that's why investors spread their bets.`;
  return `${failed} of your ${s.deals.length} startups failed. In real venture funds about 2 in 3 startups return less than was put in, and a handful of winners make all the money. Spreading bets is the only way to be there when one hits.`;
}
