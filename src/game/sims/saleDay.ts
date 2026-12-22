/**
 * Sale Day Mayhem (Grand Department Store): you came for four things on your list and you know
 * what they usually cost. Deal cards fly past every few seconds with "was" prices (some made up),
 * "only 2 left" and countdown banners (which mean nothing), pay-later offers and tempting extras
 * you never planned to buy. At the till, the add-ons. Scored on real savings against the usual
 * prices. Pure model (tests/sims/saleDay.test.ts); the screen is src/activities/kinds/games/SaleDay.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const BUDGET = 160;
export const CARD_SECONDS = 7;
export const LATE_FEE = 12;
export const STORE_CARD_APR = 0.299;

export interface Wish {
  id: string;
  name: string;
  icon: string;
  usual: number;
}
export const WISHES: Wish[] = [
  { id: 'coat', name: 'Winter coat', icon: '🧥', usual: 80 },
  { id: 'trainers', name: 'Trainers', icon: '👟', usual: 60 },
  { id: 'headphones', name: 'Headphones', icon: '🎧', usual: 40 },
  { id: 'backpack', name: 'Backpack', icon: '🎒', usual: 30 },
];
const EXTRAS: [string, string, number][] = [
  ['Phone case', '📱', 15],
  ['Scarf', '🧣', 18],
  ['Sunglasses', '🕶', 25],
  ['Scented candle', '🕯', 12],
  ['Game controller', '🎮', 35],
  ['Smart watch strap', '⌚', 14],
  ['Gift set', '🎁', 20],
  ['Graphic tee', '👕', 16],
  ['Plush toy', '🧸', 12],
  ['Hot chocolate kit', '🍫', 10],
];

export type Banner = 'scarcity' | 'countdown' | null;
export interface Card {
  id: number;
  name: string;
  icon: string;
  /** Wish id when it's on your list. */
  wish: string | null;
  usual: number;
  was: number;
  now: number;
  banner: Banner;
  payLater: boolean;
  /** Advanced, in the small print: a share off at the till, or a delivery charge on top. */
  code?: number;
  delivery?: number;
}
/** What a card really costs once the small print is counted. */
export const real = (c: Card) => Math.round(c.now * (1 - (c.code ?? 0))) + (c.delivery ?? 0);
export const CODE_OFF = 0.2;
export const DELIVERY = 9;

export interface TillOffer {
  id: 'warranty' | 'wrap' | 'storecard';
  text: string;
}

export interface SaleState {
  level?: Difficulty;
  cards: Card[];
  i: number;
  cash: number;
  owed: number;
  laterUsed: number;
  got: Record<string, number>;
  extras: number;
  extrasCount: number;
  /** Paid for list items above the best deal on offer for them. */
  addons: number;
  storeCard: boolean;
  till: TillOffer[];
  tillI: number;
  log: string[];
}

const pct = (c: Card) => Math.round((1 - c.now / c.was) * 100);
export const discount = pct;

export function newSale(rng: Rng, level?: Difficulty): SaleState {
  const easy = level === 'entry';
  const cards: Card[] = [];
  let id = 0;
  const banner = (): Banner => (rng.chance(0.55) ? rng.pick(['scarcity', 'countdown'] as Banner[]) : null);
  for (const w of WISHES) {
    // One real deal, one fake "was", one so-so
    const good = w.usual * rng.range(0.6, 0.75);
    cards.push({ id: id++, name: w.name, icon: w.icon, wish: w.id, usual: w.usual, was: Math.round(w.usual * rng.range(1, 1.1)), now: Math.round(good), banner: banner(), payLater: rng.chance(0.4) });
    const fake = Math.round(w.usual * rng.range(0.95, 1.08));
    cards.push({ id: id++, name: w.name, icon: w.icon, wish: w.id, usual: w.usual, was: Math.round(fake * rng.range(1.7, 2.2)), now: fake, banner: banner() ?? 'countdown', payLater: rng.chance(0.6) });
    if (easy) continue;
    const meh = Math.round(w.usual * rng.range(0.84, 0.92));
    cards.push({ id: id++, name: w.name, icon: w.icon, wish: w.id, usual: w.usual, was: Math.round(w.usual * rng.range(1.05, 1.3)), now: meh, banner: banner(), payLater: rng.chance(0.4) });
    if (level) continue;
    const fake2 = Math.round(w.usual * rng.range(1, 1.15));
    cards.push({ id: id++, name: w.name, icon: w.icon, wish: w.id, usual: w.usual, was: Math.round(fake2 * rng.range(1.4, 1.8)), now: fake2, banner: banner() ?? 'scarcity', payLater: true });
  }
  for (const [name, icon, usual] of [...rng.shuffle([...EXTRAS]), ...rng.shuffle([...EXTRAS]).slice(0, 4)].slice(0, easy ? 4 : level ? 7 : 14)) {
    const now = Math.round(usual * rng.range(0.7, 1.05));
    cards.push({ id: id++, name, icon, wish: null, usual, was: Math.round(usual * rng.range(1.6, 2.4)), now, banner: banner() ?? 'scarcity', payLater: rng.chance(0.5) });
  }
  // Entry has no pay-later; Advanced hides part of the price in the small print
  if (easy) for (const c of cards) c.payLater = false;
  if (level === 'advanced')
    for (const c of cards) {
      const r = rng.next();
      if (r < 0.35) (c.code = CODE_OFF), (c.now = Math.round(c.now / (1 - CODE_OFF))), (c.was = Math.max(c.was, c.now + 4));
      else if (r < 0.7 && c.now > 20) (c.delivery = DELIVERY), (c.now -= DELIVERY);
    }
  // Shuffle, but keep the first card for each list item from being its only good deal late on
  const order = rng.shuffle(cards);
  return { level, cards: order, i: 0, cash: BUDGET, owed: 0, laterUsed: 0, got: {}, extras: 0, extrasCount: 0, addons: 0, storeCard: false, till: [], tillI: 0, log: [] };
}

export const card = (s: SaleState): Card | null => s.cards[s.i] ?? null;
export const cardsOver = (s: SaleState) => s.i >= s.cards.length;

export type BuyResult = 'ok' | 'broke' | 'have';

export function buyNow(s: SaleState): BuyResult {
  const c = card(s)!;
  if (s.cash < real(c)) return 'broke';
  s.cash -= real(c);
  record(s, c);
  s.i++;
  return 'ok';
}

/** Pay in 4: a quarter now, the rest later. Easy to say yes to; it all still has to be paid. */
export function payLater(s: SaleState): BuyResult {
  const c = card(s)!;
  if (!c.payLater) return 'broke';
  const first = Math.round(real(c) / 4);
  if (s.cash < first) return 'broke';
  s.cash -= first;
  s.owed += real(c) - first;
  s.laterUsed++;
  record(s, c);
  s.i++;
  return 'ok';
}

function record(s: SaleState, c: Card) {
  if (c.wish && s.got[c.wish] === undefined) s.got[c.wish] = real(c);
  else {
    s.extras += real(c);
    s.extrasCount++;
  }
}

export function skip(s: SaleState) {
  s.i++;
}

/** The till: add-ons offered on what you bought. */
export function openTill(s: SaleState) {
  const t: TillOffer[] = [];
  if (s.level !== 'entry' && s.got.headphones !== undefined) t.push({ id: 'warranty', text: `Add a 2-year warranty on your headphones for £12?` });
  t.push({ id: 'wrap', text: 'Gift wrap everything for £4?' });
  t.push({ id: 'storecard', text: 'Open a store card and save 10% on everything today?' });
  s.till = t;
  s.tillI = 0;
}

export const tillOffer = (s: SaleState): TillOffer | null => s.till[s.tillI] ?? null;

export function storeCardInterest(s: SaleState) {
  // The basket goes on the card; paying the minimum, a year of interest at 29.9% on about half of it
  return Math.round(basketSpent(s) * STORE_CARD_APR * 0.5);
}
const basketSpent = (s: SaleState) => BUDGET - s.cash + s.owed;

export function answerTill(s: SaleState, yes: boolean) {
  const o = tillOffer(s);
  if (!o) return;
  if (yes) {
    if (o.id === 'warranty') s.addons += 12;
    else if (o.id === 'wrap') s.addons += 4;
    else s.storeCard = true;
  }
  s.tillI++;
}

export const tillOver = (s: SaleState) => s.tillI >= s.till.length;

export interface Bill {
  /** Usual prices of the four list items. */
  usualTotal: number;
  listPaid: number;
  missing: number;
  extras: number;
  addons: number;
  lateFees: number;
  cardSaving: number;
  cardInterest: number;
  total: number;
  saved: number;
  best: number;
}

/** Settle up: pay-later instalments come out of what's left; anything you can't cover is a late fee. */
export function settle(s: SaleState): Bill {
  const usualTotal = WISHES.reduce((t, w) => t + w.usual, 0);
  const listPaid = Object.values(s.got).reduce((t, v) => t + v, 0);
  const missing = WISHES.filter((w) => s.got[w.id] === undefined).reduce((t, w) => t + w.usual, 0);
  const left = s.cash - s.addons;
  const short = Math.max(0, s.owed - left);
  const lateFees = short > 0 ? Math.min(3, Math.ceil(short / Math.max(1, s.owed / 3))) * LATE_FEE : 0;
  const spent = basketSpent(s);
  const cardSaving = s.storeCard ? Math.round(spent * 0.1) : 0;
  const cardInterest = s.storeCard ? storeCardInterest(s) : 0;
  const total = listPaid + missing + s.extras + s.addons + lateFees - cardSaving + cardInterest;
  const best = WISHES.reduce((t, w) => t + w.usual - Math.min(...s.cards.filter((c) => c.wish === w.id).map(real)), 0);
  return { usualTotal, listPaid, missing, extras: s.extras, addons: s.addons, lateFees, cardSaving, cardInterest, total, saved: usualTotal - total, best };
}

export function saleScore(b: Bill): number {
  return Math.round(Math.max(0, Math.min(100, 20 + (80 * b.saved) / b.best)));
}

export function lossCause(s: SaleState, b: Bill): string | undefined {
  if (saleScore(b) >= 45) return undefined;
  const fakes = WISHES.filter((w) => s.got[w.id] !== undefined && s.got[w.id] >= w.usual * 0.95).length;
  const leaks: [number, string][] = [
    [b.extras, `£${b.extras} went on ${s.extrasCount} thing${s.extrasCount === 1 ? '' : 's'} that weren't on your list. A discount on something you didn't need isn't a saving.`],
    [fakes * 25, `${fakes} of your list items were "sale" prices no lower than usual: the "was" price was made up.`],
    [b.lateFees, `Pay later caught up with you: you couldn't cover the instalments, and late fees came to £${b.lateFees}.`],
    [b.addons + b.cardInterest - b.cardSaving, `The till add-ons cost you £${b.addons + b.cardInterest - b.cardSaving} more than they saved.`],
    [b.missing * 0.3, `You missed ${WISHES.filter((w) => s.got[w.id] === undefined).length} of the 4 things on your list and paid full price later (£${b.missing}).`],
  ];
  leaks.sort((a, z) => z[0] - a[0]);
  return leaks[0][1];
}

export function takeaway(s: SaleState, b: Bill): string {
  if (b.extras > 20) return `Your list cost £${b.listPaid + b.missing} against £${b.usualTotal} usual, but £${b.extras} went on ${s.extrasCount} thing${s.extrasCount === 1 ? '' : 's'} you didn't plan to buy. Shops design sales to make you buy things you came in without.`;
  if (s.storeCard) return `The store card's 10% saved you £${b.cardSaving}, but at ${Math.round(STORE_CARD_APR * 100)}% APR paying it off slowly costs about £${b.cardInterest} in interest. "Save today" cards usually cost more later.`;
  const fakeSeen = s.cards.filter((c) => c.wish && real(c) >= c.usual * 0.95).length;
  return `${fakeSeen} of the "sale" tags on your list items were no cheaper than usual. Knowing the normal price before a sale is the only way to know a deal: ${b.saved > 0 ? `you saved £${b.saved} of a possible £${b.best}` : `the real deals could have saved you £${b.best}`}.`;
}
