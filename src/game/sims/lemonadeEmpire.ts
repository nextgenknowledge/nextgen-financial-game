/**
 * Lemonade to Empire (Lemonade Lane Business Hall): twelve days to grow one lemonade stand into a
 * chain. Each morning read the forecast, pick the recipe and make the day's cups (they don't
 * keep); during the day move the price as the queue reacts. Grow by opening more stands, selling
 * franchises (others run stands under your name and pay you a royalty) and buying out the chain
 * that opens next door. A heatwave, a sour batch and the rival chain test you. Pure model
 * (tests/sims/lemonadeEmpire.test.ts); the screen is src/activities/kinds/games/LemonadeEmpire.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DAYS = 12;
export const DAY_SECONDS = 9;
export const START_CASH = 300;
export const BATCH = 20;
export const STAND_COST = 800;
export const STAND_RENT = 40;
export const FRANCHISE_COST = 1200;
export const FRANCHISE_FROM = 4;
export const MAX_FRANCHISEES = 5;
export const ROYALTY = 0.15;
export const RIVAL_DAY = 6;
export const RIVAL_PRICE = 8;
export const BUYOUT = 5000;
export const BUYOUT_STANDS = 3;
/** Advanced: a frost in the lemon groves makes every cup dearer for three days. */
export const FROST_DAYS = 3;
export const FROST = 1.5;
/** Advanced: a lower royalty earns less from each franchisee, and more people sign up. */
export const ROYALTIES = [0.1, 0.15, 0.25];

export type Weather = 'rain' | 'cloudy' | 'sunny' | 'hot';
export const WEATHER: Weather[] = ['rain', 'cloudy', 'sunny', 'hot'];
const BASE: Record<Weather, number> = { rain: 12, cloudy: 35, sunny: 60, hot: 95 };
export const WEATHER_ICON: Record<Weather, string> = { rain: '🌧', cloudy: '☁', sunny: '☀', hot: '🔥' };

export type Recipe = 'watery' | 'classic' | 'fresh';
export const RECIPES: Record<Recipe, { name: string; cost: number; quality: number }> = {
  watery: { name: 'Watery', cost: 1.5, quality: 0.75 },
  classic: { name: 'Classic', cost: 3, quality: 1 },
  fresh: { name: 'Fresh-squeezed', cost: 4.5, quality: 1.3 },
};

export interface LemonState {
  level?: Difficulty;
  total: number;
  standCost: number;
  rivalDay: number;
  /** First day of the frost, or -1. */
  frost: number;
  royaltyRate: number;
  day: number;
  phase: 'morning' | 'open';
  t: number;
  cash: number;
  recipe: Recipe;
  price: number;
  cups: number;
  left: number;
  stands: number;
  franchise: boolean;
  franchisees: number;
  boughtRival: boolean;
  rep: number;
  forecast: Weather[];
  weather: Weather[];
  heatwave: [number, number];
  sourDay: number;
  /** The morning's batch turned out sour and you haven't decided what to do yet. */
  sourPending: boolean;
  soldSour: boolean;
  pouredSour: number;
  carry: number;
  today: { sold: number; missed: number; revenue: number; costs: number; royalty: number };
  revenue: number;
  costs: number;
  royalties: number;
  wasted: number;
  wastedCost: number;
  missed: number;
  sold: number;
  log: { day: number; profit: number; sold: number; missed: number; wasted: number }[];
  /** Not enough cash left to pay the rent and make a batch: the business is over. */
  broke: boolean;
}

export function newLemonade(rng: Rng, level?: Difficulty): LemonState {
  const easy = level === 'entry';
  const total = easy ? 6 : level ? 10 : DAYS;
  const forecast: Weather[] = [];
  const weather: Weather[] = [];
  const hw = rng.int(3, 4);
  for (let d = 0; d < total; d++) {
    let f: Weather = rng.pick(['cloudy', 'sunny', 'sunny', 'hot', 'rain', 'cloudy', 'sunny']);
    if (d === hw || d === hw + 1) f = 'hot';
    forecast.push(f);
    // Forecasts are usually right; sometimes the day turns out a step different
    let i = WEATHER.indexOf(f);
    if (d !== hw && d !== hw + 1 && !easy && rng.chance(0.25)) i = Math.max(0, Math.min(3, i + rng.pick([-1, 1])));
    weather.push(WEATHER[i]);
  }
  let sour = easy ? rng.int(1, 2) : rng.int(2, total === DAYS ? 9 : 8);
  if (sour === hw || sour === hw + 1) sour = hw + 2;
  return { level, total, standCost: easy ? 400 : STAND_COST, rivalDay: easy ? 99 : RIVAL_DAY, frost: level === 'advanced' ? rng.int(4, 5) : -1, royaltyRate: ROYALTY, day: 0, phase: 'morning', t: 0, cash: START_CASH, recipe: 'classic', price: 10, cups: 40, left: 0, stands: 1, franchise: false, franchisees: 0, boughtRival: false, rep: 1, forecast, weather, heatwave: [hw, hw + 1], sourDay: sour, sourPending: false, soldSour: false, pouredSour: 0, carry: 0, today: { sold: 0, missed: 0, revenue: 0, costs: 0, royalty: 0 }, revenue: 0, costs: 0, royalties: 0, wasted: 0, wastedCost: 0, missed: 0, sold: 0, log: [], broke: false };
}

export const rivalOpen = (s: LemonState) => s.day >= s.rivalDay && !s.boughtRival;
export const quality = (s: LemonState) => RECIPES[s.recipe].quality * (s.soldSour && s.day === s.sourDay ? 0.5 : 1);
export const fairPrice = (s: LemonState) => 10 * RECIPES[s.recipe].quality;
export const frosty = (s: LemonState, day = s.day) => s.frost >= 0 && day >= s.frost && day < s.frost + FROST_DAYS;
export const costOf = (s: LemonState, r: Recipe) => RECIPES[r].cost * (frosty(s) ? FROST : 1);
export const cupCost = (s: LemonState) => costOf(s, s.recipe);
export const rent = (s: LemonState) => s.stands * STAND_RENT;

function priceFactor(price: number, fair: number) {
  const r = price / fair;
  return Math.max(0, Math.min(1.6, 1.7 - 0.7 * r * r));
}
function rivalFactor(s: LemonState, price: number) {
  if (!rivalOpen(s)) return 1;
  const loyal = s.recipe === 'fresh' ? 0.5 : 1;
  return price > RIVAL_PRICE ? 1 - 0.45 * loyal : 1 - 0.15 * loyal;
}

/** Customers a day would bring at a price (weather given, or today's forecast). */
export function demand(s: LemonState, price = s.price, w: Weather = s.weather[s.day]): number {
  return BASE[w] * s.stands * s.rep * priceFactor(price, 10 * quality(s)) * rivalFactor(s, price);
}
export const forecastCustomers = (s: LemonState, price = s.price) => Math.round(demand(s, price, s.forecast[s.day]));

export function setCups(s: LemonState, cups: number) {
  s.cups = Math.max(0, Math.min(s.stands * 200, Math.round(cups / BATCH) * BATCH));
}

/** Growth moves, available in the morning. */
/** Cash a new stand needs: its price, plus enough left to stock every stand for a day. */
export const standNeeds = (s: LemonState) => s.standCost + (s.stands + 1) * (STAND_RENT + 40 * cupCost(s));
export function openStand(s: LemonState): boolean {
  if (s.phase !== 'morning' || s.cash < standNeeds(s)) return false;
  s.cash -= s.standCost;
  s.costs += s.standCost;
  s.stands++;
  return true;
}
export const canFranchise = (s: LemonState) => !s.franchise && s.level !== 'entry' && s.day >= FRANCHISE_FROM;
export function buyFranchise(s: LemonState, rate = ROYALTY): boolean {
  if (s.phase !== 'morning' || !canFranchise(s) || s.cash < FRANCHISE_COST) return false;
  s.cash -= FRANCHISE_COST;
  s.costs += FRANCHISE_COST;
  s.franchise = true;
  s.royaltyRate = rate;
  return true;
}
export const canBuyout = (s: LemonState) => rivalOpen(s);
export function buyRival(s: LemonState): boolean {
  if (s.phase !== 'morning' || !canBuyout(s) || s.cash < BUYOUT) return false;
  s.cash -= BUYOUT;
  s.costs += BUYOUT;
  s.boughtRival = true;
  s.stands += BUYOUT_STANDS;
  return true;
}

/** The sour batch: pour it away and make it again, or sell it and hope nobody notices. */
export function pourSour(s: LemonState) {
  if (!s.sourPending) return;
  s.sourPending = false;
  // Only the lemons are wasted: remaking costs half a cup each, for as many as you can afford
  const each = cupCost(s) / 2;
  const remake = Math.max(0, Math.min(s.left, Math.floor((s.cash - rent(s)) / each)));
  const lost = Math.round(remake * each);
  s.left = remake;
  s.pouredSour = lost;
  s.cash -= lost;
  s.costs += lost;
  s.today.costs += lost;
}
export const remakeCost = (s: LemonState) => Math.round((s.left * cupCost(s)) / 2);
export function sellSour(s: LemonState) {
  if (!s.sourPending) return;
  s.sourPending = false;
  s.soldSour = true;
}

/** Open for the day: pay for the cups and the rent. Returns false if you can't afford it. */
export function openDay(s: LemonState): boolean {
  if (s.phase !== 'morning') return false;
  const cost = s.cups * cupCost(s) + rent(s);
  if (cost > s.cash - rent(s)) {
    // Make as many cups as you can afford, keeping tomorrow's rent aside
    s.cups = Math.max(0, Math.floor((s.cash - 2 * rent(s)) / cupCost(s) / BATCH) * BATCH);
  }
  const c = s.cups * cupCost(s) + rent(s);
  s.cash -= c;
  s.costs += c;
  s.today = { sold: 0, missed: 0, revenue: 0, costs: c, royalty: 0 };
  s.left = s.cups;
  s.t = 0;
  s.carry = 0;
  s.phase = 'open';
  if (s.day === s.sourDay && s.cups > 0) s.sourPending = true;
  return true;
}

/** Run the day: customers arrive with the price as it stands right now. Returns cups sold this tick. */
export function tick(s: LemonState, dt: number): number {
  if (s.phase !== 'open' || s.sourPending) return 0;
  s.t += dt;
  s.carry += (demand(s) / DAY_SECONDS) * dt;
  let sold = 0;
  while (s.carry >= 1) {
    s.carry -= 1;
    if (s.left > 0) {
      s.left--;
      sold++;
      s.today.sold++;
      s.today.revenue += s.price;
      s.cash += s.price;
      s.revenue += s.price;
    } else s.today.missed++;
  }
  return sold;
}
export const dayOver = (s: LemonState) => s.phase === 'open' && s.t >= DAY_SECONDS;

export function closeDay(s: LemonState) {
  const w = s.weather[s.day];
  // Franchisees sell under your name and pay a royalty on their takings
  let royalty = 0;
  if (s.franchise) {
    royalty = Math.round(s.franchisees * BASE[w] * s.rep * priceFactor(s.price, fairPrice(s)) * s.price * s.royaltyRate);
    if (s.rep >= 0.95 && s.franchisees < MAX_FRANCHISEES) s.franchisees = Math.min(MAX_FRANCHISEES, s.franchisees + (s.royaltyRate <= 0.1 ? 2 : s.royaltyRate <= 0.15 ? 1 : s.day % 2));
  }
  s.cash += royalty;
  s.royalties += royalty;
  s.today.royalty = royalty;
  s.wasted += s.left;
  s.wastedCost += s.left * cupCost(s);
  s.sold += s.today.sold;
  s.missed += s.today.missed;
  // Reputation follows the recipe (more so with franchisees using it), and long sold-out queues hurt
  const q = quality(s);
  let rep = s.rep * (1 + 0.1 * (q - 1) * (1 + 0.15 * s.franchisees));
  if (s.today.missed > s.today.sold * 0.4) rep *= 0.97;
  if (s.soldSour && s.day === s.sourDay) rep *= 0.75;
  s.rep = Math.max(0.5, Math.min(1.5, rep));
  s.log.push({ day: s.day + 1, profit: Math.round(s.today.revenue + royalty - s.today.costs), sold: s.today.sold, missed: s.today.missed, wasted: s.left });
  s.left = 0;
  s.day++;
  s.phase = 'morning';
  if (s.day < s.total && s.cash < rent(s)) s.broke = true;
}

export const finished = (s: LemonState) => s.broke || s.day >= s.total;
export const profit = (s: LemonState) => Math.round(s.cash - START_CASH);
/** What you own at the end: cash plus the stands at half what they cost (and the bought chain). */
export const empire = (s: LemonState) => Math.round(s.cash + (s.stands - 1) * s.standCost * 0.5 + (s.franchise ? s.franchisees * 300 : 0));
export const TARGET = 12_000;
const TARGETS = { entry: 4000, advanced: 9000 };

export function lemonScore(s: LemonState): number {
  return Math.round(Math.max(0, Math.min(100, ((empire(s) - START_CASH) / (s.level ? TARGETS[s.level] : TARGET)) * 100)));
}

const hk = (v: number) => `${v < 0 ? '-' : ''}HK$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: v % 1 && Math.abs(v) < 20 ? 2 : 0, minimumFractionDigits: v % 1 && Math.abs(v) < 20 ? 2 : 0 })}`;

export function lossCause(s: LemonState): string | undefined {
  if (lemonScore(s) >= 45) return undefined;
  if (s.broke) return `You ran out of cash on day ${s.day + 1}: not enough left to pay ${hk(rent(s))} rent and buy lemons. Profit on paper doesn't help if the cash runs dry, so keep enough to stock tomorrow.`;
  if (s.soldSour) return `Selling the sour batch cost you a quarter of your reputation, and every stand sold less after it. Pouring it away and remaking it would have cost about ${hk((s.cups * cupCost(s)) / 2)} once.`;
  if (s.wastedCost > 900) return `${s.wasted} unsold cups went down the drain: ${hk(s.wastedCost)} wasted. Make cups to match the forecast.`;
  if (s.missed > s.sold * 0.35) return `${s.missed} customers found you sold out. Make more cups on sunny and hot days.`;
  if (s.stands === 1 && !s.franchise) return `You stayed a single stand. A second stand paid back its ${hk(s.standCost)} in a few sunny days.`;
  if (s.recipe === 'watery') return `The watery recipe saved a little per cup, but customers noticed and your reputation slid every day.`;
  return `Your empire ended worth ${hk(empire(s))}. Price near what the recipe is worth, match cups to the forecast, and grow while the sun shines.`;
}

export function takeaway(s: LemonState): string {
  const c = cupCost(s);
  const margin = s.price > 0 ? Math.round(((s.price - c) / s.price) * 100) : 0;
  if (s.royalties > 0) return `Franchisees paid you ${hk(s.royalties)} in royalties for stands you never had to run or pay rent on. That's how chains grow without spending their own cash.`;
  if (s.frost >= 0 && !s.boughtRival) return `When frost hit the lemon groves, every cup cost you ${Math.round((FROST - 1) * 100)}% more for ${FROST_DAYS} days. A supply shock like that squeezes your margin unless customers will accept a higher price.`;
  if (s.boughtRival) return `Buying the rival chain for ${hk(BUYOUT)} gave you ${BUYOUT_STANDS} more stands and took away the HK$${RIVAL_PRICE} competition next door.`;
  return `At ${hk(s.price)} a cup with the ${RECIPES[s.recipe].name.toLowerCase()} recipe costing ${hk(c)} a cup, you kept ${hk(s.price - c)} on each one: a ${margin}% profit margin, before rent.`;
}
