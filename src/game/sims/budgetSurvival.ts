/**
 * Budget Survival (Budget Planner Hall): four weeks on your first pay. Each payday, split the money
 * into three jars (Needs, Wants, Savings). Every day a card turns up: a night out, a cracked
 * phone, a free trial that quietly becomes a subscription. Needs are paid automatically; spend
 * nothing on fun and your mood runs out and you splurge. After each week, pick a perk. Survive
 * the month with savings, a decent mood and no overdraft fees. Pure model
 * (tests/sims/budgetSurvival.test.ts); the screen is src/activities/kinds/games/BudgetSurvival.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const WEEKS = 4;
export const DAYS = WEEKS * 7;
export const PAY = 260;
export const RENT = 60;
export const FOOD = 6;
export const TRAVEL = 3;
export const DAY_SECONDS = 4.5;
export const OVERDRAFT_FEE = 25;
export const SPLURGE = 40;
export const COIN = 10;
/** Savings goal: 20% of what you earn (the 50/30/20 rule). */
export const SAVE_SHARE = 0.2;
/** Entry: two weeks. */
export const EASY_WEEKS = 2;
/** Advanced: shift work, so no two paydays match, and one yearly bill you know is coming. */
export const SHIFT_PAYS = [200, 230, 290, 320];
export const YEARLY_BILL = { day: 18, cost: 90, name: 'yearly contents insurance' } as const;

export type Jar = 'needs' | 'wants' | 'save';
export type PerkId = 'mealprep' | 'bike' | 'cashback' | 'library' | 'sidegig' | 'alerts';
export const PERKS: Record<PerkId, { name: string; icon: string; text: string }> = {
  mealprep: { name: 'Meal prep', icon: '🍳', text: 'Food costs £4 a day instead of £6' },
  bike: { name: 'Second-hand bike', icon: '🚲', text: 'No more travel costs' },
  cashback: { name: 'Cashback card', icon: '💳', text: '5% back on fun spending, into savings' },
  library: { name: 'Library card', icon: '📚', text: 'Your mood drops more slowly' },
  sidegig: { name: 'Weekend side gig', icon: '🔧', text: '+£30 every payday' },
  alerts: { name: 'Price alerts', icon: '🏷', text: 'Things you want cost 20% less' },
};

export type CardKind = 'want' | 'emergency' | 'trial' | 'free';
export interface DayCard {
  kind: CardKind;
  icon: string;
  text: string;
  cost: number;
  joy: number;
  /** Weekly cost a trial turns into if you keep it. */
  weekly?: number;
  name?: string;
}

const WANTS: [string, string, number, number][] = [
  ['🍕', "Pizza night with friends", 18, 14],
  ['🎟', 'Concert tickets', 40, 22],
  ['👟', 'Trainers in the sale', 45, 12],
  ['🎮', 'A new game', 30, 15],
  ['☕', 'Fancy coffees this week', 12, 6],
  ['🎁', "A friend's birthday present", 20, 12],
  ['🍔', 'Takeaway because you are tired', 14, 8],
  ['🎨', 'Art class taster', 15, 12],
];
const EMERGENCIES: [string, string, number][] = [
  ['📱', 'Your phone screen cracks. Repair:', 60],
  ['🩺', 'Prescription and a dentist check-up:', 35],
  ['🧥', 'Your coat rips in the rain. A cheap new one:', 30],
  ['🚌', 'You miss the last bus. Taxi home:', 22],
  ['🔋', 'Laptop charger dies:', 25],
];
const TRIALS: [string, string, number][] = [
  ['📺', 'StreamBox free trial', 3],
  ['🎧', 'TuneHub music free trial', 3],
  ['📦', 'QuickShip delivery free trial', 2],
];
const FREES: [string, string, number][] = [
  ['🧺', 'Picnic in the park with friends, free', 10],
  ['🏛', 'Free museum late night', 8],
  ['⚽', 'Kickabout in the park, free', 9],
];

export interface BudgetState {
  weeks: number;
  /** Each week's pay. */
  pays: number[];
  yearly: boolean;
  day: number;
  jars: Record<Jar, number>;
  /** Pay waiting to be split. */
  toSplit: number;
  mood: number;
  subs: { name: string; weekly: number; icon: string }[];
  subsPaid: number;
  fees: number;
  feesPaid: number;
  splurges: number;
  perks: PerkId[];
  perkOffer: PerkId[] | null;
  card: DayCard | null;
  wantsSpent: number;
  earned: number;
  trialsKept: number;
  moodSum: number;
}

export function newBudget(rng?: Rng, level?: Difficulty): BudgetState {
  const weeks = level === 'entry' ? EASY_WEEKS : WEEKS;
  const pays = level === 'advanced' && rng ? rng.shuffle([...SHIFT_PAYS]) : Array(weeks).fill(PAY);
  return { weeks, pays, yearly: level === 'advanced', day: 1, jars: { needs: 0, wants: 0, save: 40 }, toSplit: pays[0], mood: 70, subs: [], subsPaid: 0, fees: 0, feesPaid: 0, splurges: 0, perks: [], perkOffer: null, card: null, wantsSpent: 0, earned: pays[0] + 40, trialsKept: 0, moodSum: 0 };
}

export const has = (s: BudgetState, p: PerkId) => s.perks.includes(p);
export const dailyNeeds = (s: BudgetState) => (has(s, 'mealprep') ? 4 : FOOD) + (has(s, 'bike') ? 0 : TRAVEL);
export const weeklyNeeds = (s: BudgetState) => RENT + 7 * dailyNeeds(s) + s.subs.reduce((t, x) => t + x.weekly, 0);
export const isPayday = (s: BudgetState) => s.toSplit > 0;

/** Move a £10 coin from unsplit pay into a jar (or back with a negative). */
export function drop(s: BudgetState, jar: Jar, coins = 1): boolean {
  const amt = coins * COIN;
  if (amt > 0 && s.toSplit < amt) return false;
  if (amt < 0 && s.jars[jar] < -amt) return false;
  s.toSplit -= amt;
  s.jars[jar] += amt;
  return true;
}

/** Split whatever is left using the 50/30/20 rule (rounded to coins). */
export function autoSplit(s: BudgetState) {
  const total = s.toSplit;
  const n = Math.round((total * 0.5) / COIN) * COIN;
  const w = Math.round((total * 0.3) / COIN) * COIN;
  s.jars.needs += n;
  s.jars.wants += w;
  s.jars.save += total - n - w;
  s.toSplit = 0;
}

/** Take money from a jar, falling back to savings, then the overdraft (with a fee). */
export function spend(s: BudgetState, jar: Jar, amt: number) {
  const from = Math.min(Math.max(0, s.jars[jar]), amt);
  s.jars[jar] -= from;
  let left = amt - from;
  if (left > 0 && jar !== 'save') {
    const fromSave = Math.min(Math.max(0, s.jars.save), left);
    s.jars.save -= fromSave;
    left -= fromSave;
  }
  if (left > 0) {
    // Dipping into the overdraft costs a fee each time you go below zero
    const already = s.jars.needs < 0;
    s.jars.needs -= left;
    if (!already) {
      s.fees++;
      s.feesPaid += OVERDRAFT_FEE;
      s.jars.needs -= OVERDRAFT_FEE;
    }
  }
}

/** Start of a week (after the split): rent and subscriptions come out of Needs. */
export function payBills(s: BudgetState) {
  spend(s, 'needs', RENT);
  for (const x of s.subs) {
    spend(s, 'needs', x.weekly);
    s.subsPaid += x.weekly;
  }
}

export function drawCard(s: BudgetState, rng: Rng): DayCard {
  const r = rng.next();
  let c: DayCard;
  if (r < 0.5) {
    const [icon, text, cost, joy] = rng.pick(WANTS);
    c = { kind: 'want', icon, text, cost: Math.round(cost * (has(s, 'alerts') ? 0.8 : 1)), joy };
  } else if (r < 0.7) {
    const [icon, text, cost] = rng.pick(EMERGENCIES);
    c = { kind: 'emergency', icon, text, cost, joy: 0 };
  } else if (r < 0.85 && s.subs.length < 3) {
    const pool = TRIALS.filter((t) => !s.subs.some((x) => x.name === t[1]));
    const [icon, name, weekly] = pool.length ? rng.pick(pool) : TRIALS[0];
    c = { kind: 'trial', icon, text: `${name}: free for now, then £${weekly} a week unless you cancel`, cost: 0, joy: 3, weekly, name };
  } else {
    const [icon, text, joy] = rng.pick(FREES);
    c = { kind: 'free', icon, text, cost: 0, joy };
  }
  s.card = c;
  return c;
}

/** Answer the day's card: yes (buy / go / keep) or no. Emergencies must be paid either way. */
export function answerCard(s: BudgetState, yes: boolean) {
  const c = s.card;
  if (!c) return;
  if (c.kind === 'emergency') spend(s, 'needs', c.cost);
  else if (yes && c.kind === 'want') {
    spend(s, 'wants', c.cost);
    s.wantsSpent += c.cost;
    s.mood = Math.min(100, s.mood + c.joy);
    if (has(s, 'cashback')) s.jars.save += Math.round(c.cost * 0.05 * 100) / 100;
  } else if (yes && c.kind === 'trial') {
    s.subs.push({ name: c.name!, weekly: c.weekly!, icon: c.icon });
    s.trialsKept++;
    s.mood = Math.min(100, s.mood + c.joy);
  } else if (yes && c.kind === 'free') s.mood = Math.min(100, s.mood + c.joy);
  s.card = null;
}

/** End of a day: daily needs, mood drifts down; at zero mood you splurge. Returns true at the end of a week. */
export function endDay(s: BudgetState): { splurged: boolean; weekEnd: boolean; yearly: boolean } {
  spend(s, 'needs', dailyNeeds(s));
  const yearly = s.yearly && s.day === YEARLY_BILL.day;
  if (yearly) spend(s, 'needs', YEARLY_BILL.cost);
  // Staying overdrawn costs a little every day
  if (s.jars.needs < 0) (s.jars.needs -= 2), (s.feesPaid += 2);
  s.mood -= has(s, 'library') ? 3 : 4.5;
  let splurged = false;
  if (s.mood <= 0) {
    spend(s, 'wants', SPLURGE);
    s.wantsSpent += SPLURGE;
    s.splurges++;
    s.mood = 45;
    splurged = true;
  }
  s.moodSum += s.mood;
  s.day++;
  const weekEnd = (s.day - 1) % 7 === 0;
  return { splurged, weekEnd, yearly };
}

export function offerPerks(s: BudgetState, rng: Rng) {
  const left = (Object.keys(PERKS) as PerkId[]).filter((p) => !has(s, p));
  s.perkOffer = rng.shuffle(left).slice(0, 2);
}

/** Pick a perk, then the next payday arrives. */
export function pickPerk(s: BudgetState, p: PerkId) {
  s.perks.push(p);
  s.perkOffer = null;
  startWeek(s);
}

export function startWeek(s: BudgetState) {
  const pay = s.pays[Math.floor((s.day - 1) / 7)] + (has(s, 'sidegig') ? 30 : 0);
  s.toSplit += pay;
  s.earned += pay;
}

export const finished = (s: BudgetState) => s.day > s.weeks * 7;
export const balance = (s: BudgetState) => s.jars.needs + s.jars.wants + s.jars.save;

/** Savings at the end: the Savings jar plus anything left over in the others. */
export const saved = (s: BudgetState) => Math.max(0, s.jars.save) + Math.max(0, s.jars.needs) + Math.max(0, s.jars.wants) - Math.max(0, -s.jars.needs);

export function budgetScore(s: BudgetState): number {
  const save = Math.max(0, Math.min(1, saved(s) / (s.earned * SAVE_SHARE))) * 50;
  const avgMood = s.moodSum / Math.max(1, s.day - 1);
  const mood = Math.max(0, Math.min(1, (avgMood - 20) / 45)) * 30 - s.splurges * 10;
  const fees = Math.max(0, 20 - s.feesPaid * 0.4);
  return Math.round(Math.max(0, Math.min(100, save + mood + fees)));
}

export function lossCause(s: BudgetState): string | undefined {
  if (budgetScore(s) >= 45) return undefined;
  if (s.fees >= 2) return `You went overdrawn ${s.fees} times and paid £${s.feesPaid} in fees. With nothing in the Needs and Savings jars, every surprise cost extra.`;
  if (s.splurges >= 2) return `Your mood ran out ${s.splurges} times and you splurged £${s.splurges * SPLURGE} each time. A budget with no fun in it doesn't last.`;
  if (s.subsPaid > 20) return `Free trials turned into £${s.subsPaid} of subscriptions this month.`;
  return `You finished the month with £${Math.round(saved(s))} saved out of £${s.earned} earned. Fun spending of £${s.wantsSpent} left little for savings.`;
}

export function takeaway(s: BudgetState): string {
  const pct = Math.round((saved(s) / s.earned) * 100);
  if (s.subsPaid > 0) return `The free trials you kept cost £${s.subsPaid} this month, about £${Math.round((s.subs.reduce((t, x) => t + x.weekly, 0) * 52))} a year if you never cancel. You saved ${pct}% of your pay; the 50/30/20 rule aims for 20%.`;
  return `You saved £${Math.round(saved(s))}, ${pct}% of the £${s.earned} you earned. The 50/30/20 rule (needs, wants, savings) aims for 20% saved while still leaving 30% for fun, so the plan lasts.`;
}
