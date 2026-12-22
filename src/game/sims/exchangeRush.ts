/**
 * Exchange Booth Rush (Currency Exchange): you run a currency booth at a busy London station. The
 * booth across the hall shouts "0% commission!" but hides an 8% margin in its rate. Travellers come
 * up one at a time; quote a margin. Savvy ones compare what they'd get at both booths, some are
 * drawn in by the rival's sign, and some are in a hurry. Keep enough euros in the drawer, and
 * watch the news: when the pound jumps, euros you hold are suddenly worth less. Pure model
 * (tests/sims/exchangeRush.test.ts); the screen is src/activities/kinds/games/ExchangeRush.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const TRAVELLERS = 20;
export const QUOTE_SECONDS = 5;
export const RIVAL_MARGIN = 0.08;
export const QUOTES = [0.01, 0.04, 0.07, 0.1];
export const START_MID = 1.16;
export const START_EUR = 2500;
export const START_GBP = 2000;
export const BANK_LOT = 1000;
export const BANK_FEE = 0.003;
/** The news lands before this traveller (index); a warning comes two travellers earlier. */
export const NEWS_AT = 10;
/** Entry: fewer travellers, a fuller drawer and no news. */
export const EASY_TRAVELLERS = 12;
export const EASY_EUR = 5000;
export const EASY_QUOTES = [0.01, 0.07, 0.1];
/** Advanced: what the bank charges to lock today's rate on your drawer until the news is out. */
export const HEDGE_FEE = 12;

export type Kind = 'savvy' | 'sign' | 'hurry';
export const KIND_TEXT: Record<Kind, string> = {
  savvy: 'Checks what both booths would give',
  sign: 'Eyeing the rival\'s "0% commission" sign',
  hurry: 'Train leaves in five minutes',
};
/** The highest margin each kind accepts. */
export const ACCEPTS: Record<Kind, number> = { savvy: RIVAL_MARGIN - 0.005, sign: 0.02, hurry: 0.11 };

export interface Traveller {
  id: number;
  name: string;
  kind: Kind;
  /** 'buy' wants euros for pounds; 'sell' brings euros back for pounds. */
  side: 'buy' | 'sell';
  /** Pounds for 'buy', euros for 'sell'. */
  amount: number;
}

export interface RushState {
  level?: Difficulty;
  /** What the drawer was worth at opening. */
  opened: number;
  hedged: boolean;
  hedgeFees: number;
  /** The drawer's change in value when the news landed (before any hedge). */
  newsResult: number;
  i: number;
  people: Traveller[];
  mid: number;
  gbp: number;
  eur: number;
  earned: number;
  served: number;
  lost: Record<Kind, number>;
  tooCheap: number;
  /** Pounds gained or lost on euros held when the rate moved. */
  fxResult: number;
  newsMove: number;
  newsDone: boolean;
  noStock: number;
  bankFees: number;
  /** Price war (unlocked in the Auction Room): from traveller WAR_AT the rival hides only WAR_MARGIN. */
  priceWar: boolean;
}
export const WAR_AT = 14;
export const WAR_MARGIN = 0.045;
/** What the rival's rate hides for this traveller. */
export const rivalMargin = (s: { priceWar: boolean }, t: Traveller) => (s.priceWar && t.id >= WAR_AT ? WAR_MARGIN : RIVAL_MARGIN);
/** The highest margin this traveller accepts: savvy ones compare with the rival. */
export const accepts = (s: { priceWar: boolean } | undefined, t: Traveller) => (t.kind === 'savvy' && s ? rivalMargin(s, t) - 0.005 : ACCEPTS[t.kind]);

const NAMES = ['Ama', 'Ben', 'Chloé', 'Dev', 'Ella', 'Finn', 'Grace', 'Hugo', 'Isla', 'Jonas', 'Kofi', 'Lena', 'Marco', 'Nia', 'Omar', 'Priya', 'Quinn', 'Rosa', 'Sami', 'Tess', 'Uma', 'Vic', 'Wren', 'Xavi', 'Yara', 'Zed', 'Ali', 'Bea', 'Cal', 'Dina', 'Eli', 'Femi', 'Gus', 'Hana', 'Ivo', 'Jade', 'Kai', 'Luz', 'Mo', 'Noor'];

export function newRush(rng: Rng, opts: { priceWar?: boolean; level?: Difficulty } = {}): RushState {
  const easy = opts.level === 'entry';
  const eur = easy ? EASY_EUR : START_EUR;
  const people: Traveller[] = rng.shuffle([...NAMES]).slice(0, easy ? EASY_TRAVELLERS : TRAVELLERS).map((name, id) => {
    const side = rng.chance(0.68) ? 'buy' : 'sell';
    const kind = rng.pick(['savvy', 'savvy', 'sign', 'hurry'] as Kind[]);
    const amount = side === 'buy' ? rng.pick([150, 200, 300, 400, 500, 750]) : rng.pick([100, 200, 300, 400]);
    return { id, name, kind, side, amount };
  });
  const newsMove = rng.chance(0.5) ? 0.06 : -0.05;
  return { level: opts.level, opened: START_GBP + eur / START_MID, hedged: false, hedgeFees: 0, newsResult: 0, i: 0, people, mid: START_MID, gbp: START_GBP, eur, earned: 0, served: 0, lost: { savvy: 0, sign: 0, hurry: 0 }, tooCheap: 0, fxResult: 0, newsMove, newsDone: easy, noStock: 0, bankFees: 0, priceWar: !!opts.priceWar };
}

export const traveller = (s: RushState): Traveller | null => s.people[s.i] ?? null;
export const finished = (s: RushState) => s.i >= s.people.length;
export const newsSoon = (s: RushState) => !s.newsDone && s.i >= NEWS_AT - 2;

/** What the traveller gets at margin m: euros for a 'buy', pounds for a 'sell'. */
export function gets(s: RushState, t: Traveller, m: number): number {
  return t.side === 'buy' ? t.amount * s.mid * (1 - m) : (t.amount / s.mid) * (1 - m);
}
/** Your profit (in pounds, at today's mid rate) at margin m. */
export const profitAt = (s: RushState, t: Traveller, m: number) => (t.side === 'buy' ? t.amount : t.amount / s.mid) * m;

export type QuoteResult = { kind: 'deal'; profit: number } | { kind: 'rival' } | { kind: 'nostock' };

export function quote(s: RushState, m: number | null): QuoteResult {
  const t = traveller(s)!;
  let r: QuoteResult;
  if (m === null || m > accepts(s, t)) {
    s.lost[t.kind]++;
    r = { kind: 'rival' };
  } else if (t.side === 'buy' && s.eur < gets(s, t, m)) {
    s.noStock++;
    r = { kind: 'nostock' };
  } else {
    const g = gets(s, t, m);
    if (t.side === 'buy') (s.gbp += t.amount), (s.eur -= g);
    else (s.eur += t.amount), (s.gbp -= g);
    const p = profitAt(s, t, m);
    s.earned += p;
    s.served++;
    // Leaving money on the table: a lower margin than this traveller would have accepted
    if (m < bestQuote(t, s) - 1e-9) s.tooCheap += profitAt(s, t, bestQuote(t, s)) - p;
    r = { kind: 'deal', profit: p };
  }
  s.i++;
  applyNews(s);
  return r;
}

/** The best quote on the board for this kind of traveller. */
export function bestQuote(t: Traveller, s?: { priceWar: boolean }): number {
  return Math.max(...QUOTES.filter((q) => q <= accepts(s, t)));
}

export function applyNews(s: RushState) {
  if (s.newsDone || s.i < NEWS_AT) return;
  s.newsDone = true;
  const before = s.eur / s.mid;
  // A stronger pound means more euros per pound, so each euro you hold is worth fewer pounds
  s.mid *= 1 + s.newsMove;
  s.newsResult = s.eur / s.mid - before;
  // A hedge pays out exactly what the drawer lost, and takes back what it gained
  if (s.hedged) s.gbp -= s.newsResult;
  else s.fxResult += s.newsResult;
}

/** Lock today's rate on the euros in the drawer until the news is out. */
export function hedge(s: RushState): boolean {
  if (s.hedged || s.newsDone || s.gbp < HEDGE_FEE) return false;
  s.hedged = true;
  s.hedgeFees += HEDGE_FEE;
  s.gbp -= HEDGE_FEE;
  return true;
}

/** Small daily drift between travellers. */
export function drift(s: RushState, rng: Rng) {
  const before = s.eur / s.mid;
  s.mid *= 1 + rng.normal() * 0.0015;
  s.fxResult += s.eur / s.mid - before;
}

export function bankBuy(s: RushState): boolean {
  const cost = (BANK_LOT / s.mid) * (1 + BANK_FEE);
  if (s.gbp < cost) return false;
  s.gbp -= cost;
  s.eur += BANK_LOT;
  s.bankFees += cost - BANK_LOT / s.mid;
  return true;
}
export function bankSell(s: RushState): boolean {
  if (s.eur < BANK_LOT) return false;
  s.eur -= BANK_LOT;
  const got = (BANK_LOT / s.mid) * (1 - BANK_FEE);
  s.gbp += got;
  s.bankFees += BANK_LOT / s.mid - got;
  return true;
}

export const value = (s: RushState) => s.gbp + s.eur / s.mid;
export const dayProfit = (s: RushState) => value(s) - s.opened;
/** The most a booth could have earned from these travellers with perfect quotes. */
export const bestPossible = (s: RushState) => s.people.reduce((t, p) => t + (p.side === 'buy' ? p.amount : p.amount / START_MID) * bestQuote(p, s), 0);

export function rushScore(s: RushState): number {
  // Quoting everyone the same earns about four fifths of the best possible: worth two stars, not three
  if (s.level) return Math.round(Math.max(0, Math.min(100, ((dayProfit(s) / bestPossible(s) - 0.35) / 0.6) * 100)));
  return Math.round(Math.max(0, Math.min(100, 15 + (85 * dayProfit(s)) / (bestPossible(s) * 0.85))));
}

const gbpf = (v: number) => `£${Math.round(v).toLocaleString('en-GB')}`;

export function lossCause(s: RushState): string | undefined {
  if (rushScore(s) >= 45) return undefined;
  const lost = s.lost.savvy + s.lost.sign + s.lost.hurry;
  if (s.fxResult < -40) return `The pound jumped after the news and the euros in your drawer lost ${gbpf(-s.fxResult)} of value. Holding a lot of a foreign currency is a bet on the exchange rate.`;
  if (lost >= 10) return `${lost} travellers went to the rival booth. ${s.lost.savvy ? `${s.lost.savvy} savvy ones compared what they'd get and your rate was worse than the rival's hidden 8%.` : 'Your quotes were higher than they would pay.'}`;
  if (s.noStock >= 3) return `You ran out of euros ${s.noStock} times and had to turn travellers away. Keep enough stock in the drawer.`;
  return `You left ${gbpf(s.tooCheap)} on the table by quoting less than travellers would have paid, and earned ${gbpf(s.earned)} in margin.`;
}

export function takeaway(s: RushState): string {
  if (s.priceWar) return `Halfway through, the rival cut its hidden margin from ${RIVAL_MARGIN * 100}% to ${WAR_MARGIN * 100}%, and savvy travellers expected you to match it. When a competitor cuts prices, every booth earns less on each customer: competition is what keeps hidden fees in check.`;
  const t = s.people.find((p) => p.side === 'buy') ?? s.people[0];
  const fair = t.amount * START_MID;
  const rival = fair * (1 - RIVAL_MARGIN);
  return `For £${t.amount}, the "0% commission" booth gave €${Math.round(rival)} when the real rate was worth €${Math.round(fair)}: an 8% fee hidden in the rate. Whatever the sign says, compare how much currency you'll actually get.`;
}
