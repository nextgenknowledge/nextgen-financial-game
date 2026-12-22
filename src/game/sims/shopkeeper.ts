/**
 * Shopkeeper (Corner Shop): run the shop for six days. Each morning order stock and set your
 * prices; then customers come in and you make change fast and right. Milk and bread go out of
 * date, a supplier offers a too-good bulk deal, and a supermarket opens down the road halfway
 * through. Profit is what's left after stock, waste and rent. Pure model
 * (tests/sims/shopkeeper.test.ts); the screen is src/activities/kinds/games/Shopkeeper.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DAYS = 6;
export const START_CASH = 60;
export const RENT = 9;
export const SUPERMARKET_DAY = 4;
export const DEAL_DAY = 2;
export const CUSTOMER_SECONDS = 0.45;
export const CHANGE_SECONDS = 5;

/** Entry: four days and no supermarket. */
export const EASY_DAYS = 4;
/** Advanced: the weather moves demand, and the forecast is right three days in four. */
export type Weather = 'normal' | 'sun' | 'rain';
export const FORECAST_RIGHT = 0.75;
export const WEATHER: Record<Weather, { name: string; icon: string; pull: Record<ProductId, number> }> = {
  normal: { name: 'Cloudy', icon: '⛅', pull: { milk: 1, bread: 1, snacks: 1 } },
  sun: { name: 'Hot and sunny', icon: '☀️', pull: { milk: 1, bread: 0.8, snacks: 1.6 } },
  rain: { name: 'Heavy rain', icon: '🌧', pull: { milk: 0.7, bread: 0.6, snacks: 0.6 } },
};

export type ProductId = 'milk' | 'bread' | 'snacks';
export interface Product {
  id: ProductId;
  name: string;
  icon: string;
  cost: number;
  /** Days on the shelf before it goes out of date (0 = never). */
  life: number;
  /** What shoppers think is a normal price. */
  ref: number;
  /** After the supermarket opens. */
  refLater: number;
  demand: number;
}
export const PRODUCTS: Product[] = [
  { id: 'milk', name: 'Milk', icon: '🥛', cost: 0.6, life: 2, ref: 1.2, refLater: 0.95, demand: 12 },
  { id: 'bread', name: 'Bread', icon: '🥐', cost: 0.7, life: 1, ref: 1.5, refLater: 1.15, demand: 9 },
  { id: 'snacks', name: 'Snacks', icon: '🍫', cost: 0.4, life: 0, ref: 0.9, refLater: 0.8, demand: 14 },
];
export const product = (id: ProductId) => PRODUCTS.find((p) => p.id === id)!;

export interface Batch {
  qty: number;
  /** Day it arrived. */
  day: number;
}

export interface ShopState {
  /** Days to trade, and the day a supermarket opens. */
  total: number;
  rival: number;
  target: number;
  forecast: Weather;
  weather: Weather;
  day: number;
  cash: number;
  shelf: Record<ProductId, Batch[]>;
  price: Record<ProductId, number>;
  order: Record<ProductId, number>;
  rep: number;
  sold: number;
  revenue: number;
  stockCost: number;
  waste: number;
  wasteUnits: number;
  rentPaid: number;
  changeLost: number;
  changeRight: number;
  changeWrong: number;
  turnedAway: number;
  dealTaken: boolean;
  broke: boolean;
  days: { day: number; sales: number; profit: number; waste: number }[];
  /** Price rises (unlocked in the Auction Room): from INFLATION_DAY your supplier charges INFLATION more. */
  inflation: boolean;
}
export const INFLATION_DAY = 3;
export const INFLATION = 0.35;
/** Shoppers accept some of a price rise, not all of it. */
export const PASS_ON = 0.12;

export function newShop(opts: { inflation?: boolean; level?: Difficulty } = {}): ShopState {
  const easy = opts.level === 'entry';
  return {
    total: easy ? EASY_DAYS : DAYS,
    rival: easy ? Infinity : SUPERMARKET_DAY,
    target: easy ? EASY_TARGET : TARGET,
    forecast: 'normal',
    weather: 'normal',
    inflation: !!opts.inflation,
    day: 1,
    cash: START_CASH,
    shelf: { milk: [], bread: [], snacks: [] },
    price: { milk: 1.2, bread: 1.5, snacks: 0.9 },
    order: { milk: 12, bread: 9, snacks: 14 },
    rep: 1,
    sold: 0,
    revenue: 0,
    stockCost: 0,
    waste: 0,
    wasteUnits: 0,
    rentPaid: 0,
    changeLost: 0,
    changeRight: 0,
    changeWrong: 0,
    turnedAway: 0,
    dealTaken: false,
    broke: false,
    days: [],
  };
}

/** Advanced, each morning: tomorrow's sky and what the forecast says about it. */
export function rollWeather(s: ShopState, rng: Rng) {
  const roll = (): Weather => rng.pick(['normal', 'normal', 'sun', 'rain'] as Weather[]);
  s.weather = roll();
  s.forecast = rng.chance(FORECAST_RIGHT) ? s.weather : roll();
}

export const supermarketOpen = (s: ShopState) => s.day >= s.rival;
export const inflated = (s: ShopState) => s.inflation && s.day >= INFLATION_DAY;
export const refPrice = (s: ShopState, p: Product) => (supermarketOpen(s) ? p.refLater : p.ref) * (inflated(s) ? 1 + PASS_ON : 1);
/** What the supplier charges you today. */
export const costOf = (s: ShopState, p: Product) => p.cost * (inflated(s) ? 1 + INFLATION : 1);
export const stock = (s: ShopState, id: ProductId) => s.shelf[id].reduce((t, b) => t + b.qty, 0);
export const orderCost = (s: ShopState) => PRODUCTS.reduce((t, p) => t + s.order[p.id] * costOf(s, p), 0);

/** The bulk deal: 60 milk at 30p each (half price). It only pays if you can sell 60 milk before it goes off. */
export const DEAL = { id: 'milk' as ProductId, qty: 60, each: 0.3 };

/** Morning: pay for the order and put it on the shelf. Returns false if you can't afford it. */
export function placeOrder(s: ShopState, takeDeal = false): boolean {
  const cost = orderCost(s) + (takeDeal ? DEAL.qty * DEAL.each : 0);
  if (cost > s.cash + 1e-9) return false;
  s.cash -= cost;
  s.stockCost += cost;
  for (const p of PRODUCTS) if (s.order[p.id] > 0) s.shelf[p.id].push({ qty: s.order[p.id], day: s.day });
  if (takeDeal) (s.shelf.milk.push({ qty: DEAL.qty, day: s.day }), (s.dealTaken = true));
  return true;
}

/** Expected shoppers wanting a product at your price today (before randomness). */
export function demandFor(s: ShopState, p: Product, price = s.price[p.id], sky: Weather = s.forecast): number {
  const r = price / refPrice(s, p);
  // Above the supermarket's price, many walk down the road instead
  const pull = Math.max(0, 1.8 - 0.8 * r * r) * (supermarketOpen(s) && r > 1.05 ? 0.55 : 1);
  return p.demand * pull * s.rep * WEATHER[sky].pull[p.id];
}

export interface Customer {
  items: { id: ProductId; qty: number }[];
  total: number;
  /** Pays with a note and needs change. */
  note: number | null;
}

/** The day's customers, built from demand. Each wants one or two things. */
export function customersFor(s: ShopState, rng: Rng): Customer[] {
  const wants: ProductId[] = [];
  for (const p of PRODUCTS) {
    const n = Math.max(0, Math.round(demandFor(s, p, s.price[p.id], s.weather) + rng.normal() * 1.5));
    for (let k = 0; k < n; k++) wants.push(p.id);
  }
  const shuffled = rng.shuffle(wants);
  const out: Customer[] = [];
  while (shuffled.length) {
    const take = Math.min(shuffled.length, rng.chance(0.4) ? 2 : 1);
    const items: Customer['items'] = [];
    for (const id of shuffled.splice(0, take)) {
      const e = items.find((x) => x.id === id);
      if (e) e.qty++;
      else items.push({ id, qty: 1 });
    }
    out.push({ items, total: 0, note: null });
  }
  for (const c of out) if (rng.chance(0.2)) c.note = rng.pick([5, 5, 10, 10, 20]);
  return out;
}

/** Serve a customer: sell what's in stock (oldest first). Returns what they actually paid for. */
export function serve(s: ShopState, c: Customer): number {
  let total = 0;
  for (const it of c.items) {
    let need = it.qty;
    const shelf = s.shelf[it.id];
    while (need > 0 && shelf.length) {
      const b = shelf[0];
      const n = Math.min(need, b.qty);
      b.qty -= n;
      need -= n;
      if (!b.qty) shelf.shift();
      total += n * s.price[it.id];
      s.sold += n;
    }
    if (need > 0) s.turnedAway += need;
  }
  total = Math.round(total * 100) / 100;
  c.total = total;
  s.cash += total;
  s.revenue += total;
  return total;
}

/** Change options for a customer paying `note` for `total`: the right one and three near misses. */
export function changeOptions(total: number, note: number, rng: Rng): number[] {
  const right = Math.round((note - total) * 100) / 100;
  const wrong = new Set<number>();
  const tweaks = [1, -1, 0.1, -0.1, 0.5, -0.5, 5, -5, 0.05];
  for (const t of rng.shuffle(tweaks)) {
    const v = Math.round((right + t) * 100) / 100;
    if (v > 0 && v !== right) wrong.add(v);
    if (wrong.size === 3) break;
  }
  return rng.shuffle([right, ...wrong]);
}

/** Hand over change. Too much comes out of your till; too little (or too slow) costs goodwill. */
export function giveChange(s: ShopState, total: number, note: number, given: number | null) {
  const right = Math.round((note - total) * 100) / 100;
  if (given === null) {
    s.rep = Math.max(0.5, s.rep - 0.04);
    s.changeWrong++;
    return 'slow' as const;
  }
  if (Math.abs(given - right) < 0.001) {
    s.changeRight++;
    s.rep = Math.min(1.15, s.rep + 0.01);
    return 'right' as const;
  }
  s.changeWrong++;
  if (given > right) {
    s.cash -= given - right;
    s.changeLost += given - right;
    return 'over' as const;
  }
  s.rep = Math.max(0.5, s.rep - 0.06);
  return 'under' as const;
}

/** Close up: out-of-date stock is binned, rent is paid. */
export function closeDay(s: ShopState) {
  const before = s.revenue - s.stockCost - s.rentPaid - s.changeLost;
  let waste = 0;
  for (const p of PRODUCTS) {
    if (!p.life) continue;
    s.shelf[p.id] = s.shelf[p.id].filter((b) => {
      if (s.day - b.day + 1 >= p.life) {
        waste += b.qty * costOf(s, p);
        s.wasteUnits += b.qty;
        return false;
      }
      return true;
    });
  }
  s.waste += waste;
  s.cash -= RENT;
  s.rentPaid += RENT;
  if (s.cash < 0) s.broke = true;
  const after = s.revenue - s.stockCost - s.rentPaid - s.changeLost;
  s.days.push({ day: s.day, sales: 0, profit: after - before, waste });
  s.day++;
}

export const over = (s: ShopState) => s.broke || s.day > s.total;
/** Profit counts unsold stock still good at cost. */
export const stockValue = (s: ShopState) => PRODUCTS.reduce((t, p) => t + stock(s, p.id) * costOf(s, p), 0);
export const profit = (s: ShopState) => s.cash + stockValue(s) - START_CASH;

export const TARGET = 45;
export const EASY_TARGET = 40;
export function shopScore(s: ShopState): number {
  if (s.broke) return 10;
  return Math.round(Math.max(0, Math.min(100, 25 + (75 * profit(s)) / s.target)));
}

export const gbp = (v: number) => `${v < -0.004 ? '-' : ''}£${Math.abs(v).toFixed(2)}`;

export function lossCause(s: ShopState): string | undefined {
  if (shopScore(s) >= 45) return undefined;
  if (s.broke) return `The till ran dry on day ${s.day - 1}: you couldn't pay the ${gbp(RENT)} rent. Spending most of your cash on stock leaves nothing for bills.`;
  if (s.dealTaken && s.waste > 10) return `The bulk milk deal looked like half price, but ${s.wasteUnits} items went out of date and ${gbp(s.waste)} of stock went in the bin.`;
  if (s.waste > 12) return `${gbp(s.waste)} of milk and bread went out of date. Ordering more than you can sell before it expires is money thrown away.`;
  if (s.changeLost > 8) return `You handed out ${gbp(s.changeLost)} too much in change.`;
  if (s.turnedAway > 40) return `${s.turnedAway} items were wanted but not on the shelf. Running out loses sales.`;
  return `After stock, waste and ${gbp(s.rentPaid)} of rent, the shop made ${gbp(profit(s))}. ${supermarketOpen(s) ? 'Once the supermarket opened, high prices sent shoppers down the road.' : ''}`.trim();
}

export function takeaway(s: ShopState): string {
  const margin = s.revenue ? Math.round(((s.revenue - s.stockCost + stockValue(s)) / s.revenue) * 100) : 0;
  if (s.inflation) return `From day ${INFLATION_DAY} your supplier charged ${INFLATION * 100}% more, but shoppers would only accept about ${PASS_ON * 100}% higher prices before going elsewhere. When costs rise faster than you can raise prices, the margin shrinks from both sides: that squeeze is how inflation hits small shops.`;
  if (s.dealTaken) return `The bulk milk was ${Math.round((1 - DEAL.each / product('milk').cost) * 100)}% cheaper, but it lasts 2 days and you sell about ${PRODUCTS[0].demand} a day. A discount only saves money on what you can actually use: ${gbp(s.waste)} ended up in the bin.`;
  return `You kept about ${margin}p of every £1 you took after paying for stock, and rent took ${gbp(s.rentPaid)}. Shops live on small margins: ${gbp(s.waste)} of waste and ${gbp(s.changeLost)} of wrong change came straight out of profit.`;
}
