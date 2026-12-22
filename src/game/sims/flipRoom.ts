/**
 * Flip This Room (Furniture Store): furnish three clients' rooms on a budget. Offers slide past
 * on a conveyor (new or secondhand, in different styles); grab the ones that fit. Watch for fake
 * "sales" off made-up prices and a mid-room budget cut. Pure model (tests/sims/flipRoom.test.ts);
 * the screen is src/activities/kinds/games/FlipRoom.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const CLIENTS = 3;
export const CLIENT_SECONDS = 35;
export const OFFER_SECONDS = 2.6;

export type Slot = 'bed' | 'desk' | 'chair' | 'lamp' | 'storage';
export const SLOTS: Record<Slot, { icon: string; name: string; newPrice: [number, number] }> = {
  bed: { icon: '🛏️', name: 'Bed', newPrice: [280, 520] },
  desk: { icon: '🗄️', name: 'Desk', newPrice: [140, 300] },
  chair: { icon: '🪑', name: 'Chair', newPrice: [60, 160] },
  lamp: { icon: '🕯️', name: 'Lamp', newPrice: [30, 90] },
  storage: { icon: '📦', name: 'Shelves', newPrice: [80, 200] },
};

export type Style = 'cozy' | 'modern' | 'retro';
export const STYLES: Record<Style, string> = { cozy: 'Cozy', modern: 'Modern', retro: 'Retro' };

export interface Offer {
  id: number;
  slot: Slot;
  style: Style;
  used: boolean;
  price: number;
  /** 0..1: how good it is (secondhand is a little lower, sometimes as good as new). */
  quality: number;
  /** A "sale" tag: the "was" price shown. Fake when the item never sold for that. */
  sale?: { was: number; fake: boolean };
  /** Advanced: sold as this many payments, with the total (10% more) left for you to work out. */
  payments?: number;
}
export const EASY_CLIENTS = 2;
export const PAY_LATER = { payments: 4, extra: 0.1 } as const;

export interface Client {
  name: string;
  budget: number;
  style: Style;
  needs: Slot[];
}

export interface FlipState {
  client: number;
  clients: Client[];
  level?: Difficulty;
  room: Partial<Record<Slot, Offer>>;
  spent: number;
  budgetCut: boolean;
  results: { client: Client; filled: number; styleMatch: number; quality: number; spent: number; over: boolean; savedUsed: number; fakeSales: number }[];
  /** Money saved by buying secondhand, and fake sales fallen for, this run. */
  savedUsed: number;
  fakeSales: number;
  lost: null | { cause: string };
}

const NAMES = ['Maya', 'Jon', 'Priya', 'Leo', 'Aisha', 'Tom', 'Hana', 'Kofi', 'Ruth', 'Dev'];

export function newFlip(rng: Rng, level?: Difficulty): FlipState {
  const clients: Client[] = Array.from({ length: level === 'entry' ? EASY_CLIENTS : CLIENTS }, (_, i) => ({
    name: NAMES[Math.floor(rng.next() * NAMES.length)],
    budget: [900, 1100, 1300][i] + Math.round(rng.next() * 4) * 50,
    style: (['cozy', 'modern', 'retro'] as Style[])[Math.floor(rng.next() * 3)],
    needs: ['bed', 'desk', 'chair', 'lamp', 'storage'],
  }));
  return { level, client: 0, clients, room: {}, spent: 0, budgetCut: false, results: [], savedUsed: 0, fakeSales: 0, lost: null };
}

export const budget = (s: FlipState) => {
  const c = s.clients[s.client];
  return s.budgetCut ? Math.round(c.budget * 0.8) : c.budget;
};

/** The next offer on the conveyor, leaning toward what the room still needs. */
export function nextOffer(s: FlipState, rng: Rng, id: number): Offer {
  const c = s.clients[s.client];
  const missing = c.needs.filter((n) => !s.room[n]);
  const slot = missing.length && rng.next() < 0.75 ? missing[Math.floor(rng.next() * missing.length)] : c.needs[Math.floor(rng.next() * c.needs.length)];
  const [lo, hi] = SLOTS[slot].newPrice;
  const newPrice = Math.round((lo + (hi - lo) * rng.next()) / 5) * 5;
  const used = rng.next() < 0.45;
  const style = rng.next() < 0.45 ? c.style : (['cozy', 'modern', 'retro'] as Style[])[Math.floor(rng.next() * 3)];
  let price = used ? Math.round((newPrice * (0.35 + rng.next() * 0.25)) / 5) * 5 : newPrice;
  const quality = used ? 0.6 + rng.next() * 0.35 : 0.8 + rng.next() * 0.2;
  let sale: Offer['sale'];
  if (!used && rng.next() < 0.3) {
    const fake = rng.next() < 0.5;
    // A real sale knocks a real price down; a fake one inflates the "was" price and charges about the usual
    if (fake) sale = { was: Math.round((price * 2) / 5) * 5, fake: true };
    else {
      sale = { was: price, fake: false };
      price = Math.round((price * 0.7) / 5) * 5;
    }
  }
  const later = s.level === 'advanced' && !used && !sale && rng.next() < 0.4;
  if (later) price = Math.round((price * (1 + PAY_LATER.extra)) / 4) * 4;
  return { id, slot, style, used, price, quality, sale, payments: later ? PAY_LATER.payments : undefined };
}

/** Buy an offer into its slot (swapping out what was there: it's returned for half). */
export function buy(s: FlipState, o: Offer): { ok: boolean; refund: number } {
  const had = s.room[o.slot];
  const refund = had ? Math.round(had.price * 0.5) : 0;
  s.spent += o.price - refund;
  s.room[o.slot] = o;
  if (o.used) {
    const [lo, hi] = SLOTS[o.slot].newPrice;
    s.savedUsed += Math.max(0, (lo + hi) / 2 - o.price);
  }
  if (o.sale?.fake) s.fakeSales++;
  return { ok: true, refund };
}

/** Hand the room over: score it, then move to the next client. */
export function handOver(s: FlipState) {
  const c = s.clients[s.client];
  const items = c.needs.map((n) => s.room[n]).filter(Boolean) as Offer[];
  const over = s.spent > budget(s);
  s.results.push({
    client: c,
    filled: items.length,
    styleMatch: items.filter((o) => o.style === c.style).length,
    quality: items.length ? items.reduce((t, o) => t + o.quality, 0) / items.length : 0,
    spent: s.spent,
    over,
    savedUsed: s.savedUsed,
    fakeSales: s.fakeSales,
  });
  if (over && !s.lost) s.lost = { cause: `${c.name}'s room went $${Math.round(s.spent - budget(s))} over the ${s.budgetCut ? 'cut ' : ''}budget of $${budget(s)}. Clients don't pay for rooms they can't afford.` };
  s.client++;
  s.room = {};
  s.spent = 0;
  s.budgetCut = false;
}

/** What the client pays you: more for a better room. Over budget, you cover the difference. */
export const fee = (r: FlipState['results'][number], limit: number) => (r.over ? -Math.round(r.spent - limit) : Math.round((roomScore(r) * 1.5) / 5) * 5);

/** Is this a good price for what it is? */
export function priceLight(o: Offer): 'good' | 'warn' | 'bad' {
  const [lo, hi] = SLOTS[o.slot].newPrice;
  return o.price < lo ? 'good' : o.price > (lo + hi) / 2 ? 'bad' : 'warn';
}

/** A client's score: a room that all goes together counts most (a mixed one much less), then every need filled, money left for them and quality. */
export function roomScore(r: FlipState['results'][number]): number {
  if (r.over) return 0;
  const n = r.client.needs.length;
  const left = Math.max(0, r.client.budget - r.spent) / r.client.budget;
  return (r.filled / n) * 30 + (r.styleMatch / n) ** 2 * 45 + r.quality * 10 + Math.min(1, left * 3) * 15;
}

export function flipScore(s: FlipState): number {
  if (s.lost) return 10;
  if (!s.results.length) return 0;
  return Math.round(s.results.reduce((t, r) => t + roomScore(r), 0) / s.clients.length);
}

export function takeaway(s: FlipState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (s.fakeSales > 0) return `${s.fakeSales === 1 ? 'One' : s.fakeSales} of your "sale" buys ${s.fakeSales === 1 ? 'was' : 'were'} fake: the "was" price was made up and you paid about the usual price. Check what something normally sells for before trusting a sale tag.`;
  if (s.savedUsed > 100) return `Secondhand pieces saved your clients about ${usd(s.savedUsed)} against buying new, for nearly the same quality. Furniture loses value fast, so used is often the smart buy.`;
  return 'Every room has to fit its budget first and its style second. Planning the big pieces (the bed, the desk) before the small ones keeps you from running out of money.';
}
