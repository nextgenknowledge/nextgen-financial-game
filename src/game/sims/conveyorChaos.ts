/**
 * Conveyor Chaos (Needs vs. Wants Sorting Center): things a shopper might buy roll down a conveyor
 * belt. Sort each into Need (buy it), Want (buy it from the fun budget, if it still fits) or Save
 * (skip it and keep the money) before it drops off the end, where it becomes an impulse buy. The
 * shopper card changes every round, and so does the answer: a winter coat is a need for someone who
 * just moved somewhere cold and has none, and a want for someone who already owns one. The belt
 * speeds up, and in the last round the shopper's hours are cut. Pure model
 * (tests/sims/conveyorChaos.test.ts); the screen is src/activities/kinds/games/ConveyorChaos.tsx.
 */
import type { Rng } from '../rng';

export type Bin = 'need' | 'want' | 'save';
export const BELT_PAUSE = 4;

export interface ItemDef {
  name: string;
  icon: string;
  price: number;
  need: boolean;
  why?: string;
}
export interface Shopper {
  name: string;
  about: string;
  income: number;
  fun: number;
  items: ItemDef[];
  spawnEvery: number;
  travel: number;
}

const W = (name: string, icon: string, price: number, why?: string): ItemDef => ({ name, icon, price, need: false, why });
const N = (name: string, icon: string, price: number, why?: string): ItemDef => ({ name, icon, price, need: true, why });

export const SHOPPERS: Shopper[] = [
  {
    name: 'Maya, 16', about: 'Works weekends at a café and takes the bus there. Saving for a laptop.', income: 400, fun: 80, spawnEvery: 3, travel: 7.5,
    items: [N('Bus pass', '🚌', 40, 'She needs it to get to work.'), N('Non-slip work shoes', '👟', 45, 'The café requires them.'), N('Phone bill', '📱', 25, 'Her shifts are sent by text.'), N('Lunch on shift days', '🍞', 30), W('Bubble tea', '🥤', 6), W('Concert ticket', '🎟', 70), W('New game', '🎮', 60), W('Hoodie', '🧥', 45), W('Streaming plan', '📺', 12), W('Takeout', '🍔', 25), W('Phone case', '📱', 15)],
  },
  {
    name: 'Leo, 19', about: 'College student. His old laptop just died and his classes need one.', income: 900, fun: 100, spawnEvery: 2.7, travel: 7,
    items: [N('Laptop', '💻', 450, 'His classes need one and the old one died.'), N('Textbook', '📚', 80), N('Groceries', '🛒', 120), N('Bus pass', '🚌', 40), W('Gaming headset', '🎧', 90), W('Pizza night', '🍕', 20), W('Sneakers', '👟', 110), W('Music festival', '🎵', 150), W('Snacks', '🍫', 8), W('Streaming plan', '📺', 12), W('Coffee', '☕', 5)],
  },
  {
    name: 'Rosa, 24', about: "Just moved to Chicago for a new job. It's November and she owns no winter coat.", income: 2400, fun: 150, spawnEvery: 2.4, travel: 6.2,
    items: [N('Rent', '🏠', 1100), N('Winter coat', '🧥', 120, "She just moved somewhere cold and doesn't have one."), N('Groceries', '🛒', 250), N('Electric bill', '💡', 60), N('Transit pass', '🚌', 75), W('Designer bag', '🛍', 300), W('Concert', '🎤', 90), W('Takeout', '🍔', 40), W('Spa day', '🕯', 80), W('Phone upgrade', '📱', 600), W('Coffee', '☕', 5)],
  },
  {
    name: 'Maya again', about: 'Her hours were cut this month. She already has a warm coat.', income: 250, fun: 20, spawnEvery: 2.1, travel: 5.6,
    items: [N('Bus pass', '🚌', 40), N('Phone bill', '📱', 25), N('Lunch on shift days', '🍞', 30), W('Winter coat', '🧥', 120, 'She already has a warm one.'), W('Bubble tea', '🥤', 6), W('Concert ticket', '🎟', 70), W('Hoodie', '🧥', 45), W('Movie', '🎬', 14), W('Streaming plan', '📺', 12), W('Takeout', '🍔', 25)],
  },
];
export const ROUNDS = SHOPPERS.length;

export interface Item extends ItemDef {
  id: number;
  pos: number;
}
export interface RoundResult {
  name: string;
  income: number;
  needs: number;
  wants: number;
  saved: number;
  target: number;
  right: number;
  wrong: number;
  missedNeeds: string[];
}

export interface ConveyorState {
  round: number;
  queue: ItemDef[];
  belt: Item[];
  spawnIn: number;
  pause: number;
  nextId: number;
  funLeft: number;
  needs: number;
  wants: number;
  right: number;
  wrong: number;
  impulse: number;
  missedNeeds: string[];
  results: RoundResult[];
  done: boolean;
}

function startRound(s: ConveyorState, rng: Rng) {
  const sh = SHOPPERS[s.round];
  s.queue = rng.shuffle([...sh.items]);
  s.belt = [];
  s.spawnIn = 0.3;
  s.pause = BELT_PAUSE;
  s.funLeft = sh.fun;
  s.needs = 0;
  s.wants = 0;
  s.right = 0;
  s.wrong = 0;
  s.missedNeeds = [];
}

export function newConveyor(rng: Rng): ConveyorState {
  const s: ConveyorState = { round: 0, queue: [], belt: [], spawnIn: 0, pause: 0, nextId: 1, funLeft: 0, needs: 0, wants: 0, right: 0, wrong: 0, impulse: 0, missedNeeds: [], results: [], done: false };
  startRound(s, rng);
  return s;
}
export const shopper = (s: ConveyorState) => SHOPPERS[Math.min(s.round, ROUNDS - 1)];

/** The right bin for an item right now: needs are bought; wants only while the fun budget covers them. */
export function rightBin(s: ConveyorState, it: ItemDef): Bin {
  if (it.need) return 'need';
  return it.price <= s.funLeft ? 'want' : 'save';
}

export type SortResult = { ok: boolean; item: Item; bin: Bin; right: Bin };
/** Sort the item with this id (or the front one). */
export function sort(s: ConveyorState, bin: Bin, id?: number): SortResult | null {
  if (s.pause > 0) return null;
  const front = [...s.belt].sort((a, b) => b.pos - a.pos)[0];
  const it = id === undefined ? front : s.belt.find((x) => x.id === id);
  if (!it) return null;
  const right = rightBin(s, it);
  // Saving a want that would still fit is never a mistake
  const ok = bin === right || (!it.need && bin === 'save');
  s.belt = s.belt.filter((x) => x !== it);
  if (bin === 'need' || bin === 'want') {
    if (it.need) s.needs += it.price;
    else {
      s.wants += it.price;
      s.funLeft -= it.price;
    }
  } else if (it.need) s.missedNeeds.push(it.name);
  if (ok) s.right++;
  else s.wrong++;
  return { ok, item: it, bin, right };
}

export type ConveyorEvent = { kind: 'impulse'; item: Item } | { kind: 'round'; round: number } | { kind: 'done' };

export function tick(s: ConveyorState, dt: number, rng: Rng): ConveyorEvent[] {
  const ev: ConveyorEvent[] = [];
  if (s.done) return ev;
  if (s.pause > 0) {
    s.pause -= dt;
    return ev;
  }
  const sh = shopper(s);
  s.spawnIn -= dt;
  if (s.spawnIn <= 0 && s.queue.length) {
    const d = s.queue.shift()!;
    s.belt.push({ ...d, id: s.nextId++, pos: 0 });
    s.spawnIn = sh.spawnEvery * rng.range(0.8, 1.2);
  }
  for (const it of s.belt) it.pos += dt / sh.travel;
  // Off the end: it's bought on impulse, whatever it was
  for (const it of s.belt.filter((x) => x.pos >= 1)) {
    if (it.need) s.needs += it.price;
    else {
      s.wants += it.price;
      s.funLeft -= it.price;
    }
    s.impulse += it.need ? 0 : it.price;
    s.wrong++;
    ev.push({ kind: 'impulse', item: it });
  }
  s.belt = s.belt.filter((x) => x.pos < 1);
  if (!s.queue.length && !s.belt.length) {
    const needsTotal = sh.items.filter((x) => x.need).reduce((a, x) => a + x.price, 0);
    s.results.push({ name: sh.name, income: sh.income, needs: s.needs, wants: s.wants, saved: sh.income - s.needs - s.wants, target: sh.income - needsTotal - sh.fun, right: s.right, wrong: s.wrong, missedNeeds: s.missedNeeds });
    s.round++;
    if (s.round >= ROUNDS) {
      s.done = true;
      ev.push({ kind: 'done' });
    } else {
      startRound(s, rng);
      ev.push({ kind: 'round', round: s.round });
    }
  }
  return ev;
}

export const finished = (s: ConveyorState) => s.done;
export const totalItems = () => SHOPPERS.reduce((a, x) => a + x.items.length, 0);

export function conveyorScore(s: ConveyorState): number {
  const right = s.results.reduce((a, r) => a + r.right, 0) + (s.done ? 0 : s.right);
  return Math.round(Math.max(0, Math.min(100, (100 * right) / totalItems())));
}

const usd = (v: number) => `$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

export function lossCause(s: ConveyorState): string | undefined {
  if (conveyorScore(s) >= 45) return undefined;
  const missed = s.results.flatMap((r) => r.missedNeeds);
  const over = s.results.filter((r) => r.wants > SHOPPERS.find((x) => x.name === r.name)!.fun);
  if (missed.length >= 3) return `Needs went to Save: ${missed.slice(0, 3).join(', ')}. Saving is good, but needs come first: skipping a bus pass to work costs more than it saves.`;
  if (s.impulse > 150) return `${usd(s.impulse)} of wants fell off the end of the belt and were bought on impulse. Decide before it reaches the end.`;
  if (over.length) return `Wants went over the fun budget for ${over.map((r) => r.name).join(' and ')}. Once the fun money is gone, the rest of the wants go to Save.`;
  return `Too many items in the wrong bin. Read each shopper's card: the same thing can be a need for one person and a want for another.`;
}

export function takeaway(s: ConveyorState): string {
  const income = s.results.reduce((a, r) => a + r.income, 0);
  const saved = s.results.reduce((a, r) => a + Math.max(0, r.saved), 0);
  const pct = income ? Math.round((saved / income) * 100) : 0;
  return `Needs first, wants within a fun budget, and the rest saved: your shoppers kept ${usd(saved)} of the ${usd(income)} they earned (${pct}%). Even ${usd(50)} a month saved is ${usd(600)} a year.`;
}
