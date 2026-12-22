/**
 * Ship It (Tech Campus): twelve months running a startup. Cash burns on salaries every month, and
 * the runway counter shows how many months are left. Choose which feature your engineers build,
 * hire or let people go, launch, and squash bugs as they pop up. Investors offer cash for a slice
 * of the company, which shrinks your share. A critical bug turns up just before launch, a
 * competitor ships group chat first, and an investor offers a big cheque with tough terms (a 2x
 * liquidation preference: they get twice their money back before you see anything). Entry is nine
 * months with four features, one fair investor and slower bugs. Advanced adds paid adverts, where each
 * new user costs more than the last, and a buggy launch that keeps breeding bugs. Pure model
 * (tests/sims/shipIt.test.ts); the screen is src/activities/kinds/games/ShipIt.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const MONTHS = 12;
export const MONTH_SECONDS = 8;
export const START_CASH = 250_000;
export const SALARY = 10_000;
export const BASE_BURN = 5_000;
export const HIRE_COST = 5_000;
export const POINTS_PER_ENG = 4;
export const LAUNCH_USERS = 2000;
export const BUG_LIFE = 3;
export const BUG_HIT = 0.02;
export const ARR_MULTIPLE = 6;
export const COMPETITOR_MONTH = 6;

export type FeatureId = 'core' | 'chat' | 'pay' | 'dark' | 'video' | 'desktop';
export const FEATURES: { id: FeatureId; name: string; icon: string; size: number; what: string }[] = [
  { id: 'core', name: 'Core app', icon: '📱', size: 16, what: 'You need it to launch at all.' },
  { id: 'chat', name: 'Group chat', icon: '💬', size: 18, what: 'Users invite friends: +10% growth a month.' },
  { id: 'pay', name: 'Payments', icon: '💳', size: 24, what: 'Users can pay: $3 a month each instead of $0.50 from ads.' },
  { id: 'dark', name: 'Dark mode', icon: '🌙', size: 8, what: 'Users like it, a little: +2% growth.' },
  { id: 'video', name: 'Video calls', icon: '🎬', size: 30, what: 'A big project: +5% growth a month.' },
  { id: 'desktop', name: 'Desktop app', icon: '💻', size: 20, what: 'Reach people at work: +3% growth a month.' },
];

/** Entry builds four of them. */
export const EASY_FEATURES = FEATURES.filter((f) => ['core', 'chat', 'pay', 'dark'].includes(f.id));
export const featuresFor = (s: ShipState) => (s.level === 'entry' ? EASY_FEATURES : FEATURES);
/** Advanced: one advert campaign, and what the first new user costs. Each campaign makes the next user dearer. */
export const AD_SPEND = 20_000;
export const AD_COST = 80;
export const AD_RISE = 1.4;
/** Until group chat gives people a reason to stay, most users won by adverts leave straight away. */
export const AD_LEAK = 0.3;

export interface Offer {
  id: 'angel' | 'tough' | 'clean';
  cash: number;
  pct: number;
  pref: number;
  label: string;
}
export const ANGEL: Offer = { id: 'angel', cash: 300_000, pct: 15, pref: 1, label: '$300,000 for 15% of the company' };
export const TOUGH: Offer = { id: 'tough', cash: 1_500_000, pct: 30, pref: 2, label: '$1.5 million for 30%, with a 2x liquidation preference' };
export const CLEAN: Offer = { id: 'clean', cash: 900_000, pct: 25, pref: 1, label: '$900,000 for 25%, standard terms' };
/** Funding winter (unlocked on Seed Street): the clean offer values the company at less than half. */
export const WINTER: Offer = { id: 'clean', cash: 600_000, pct: 35, pref: 1, label: '$600,000 for 35%, standard terms' };
export const cleanOffer = (s: ShipState) => (s.winter ? WINTER : CLEAN);

export interface ShipState {
  month: number;
  t: number;
  cash: number;
  engineers: number;
  progress: Record<FeatureId, number>;
  shipped: FeatureId[];
  focus: FeatureId;
  launched: boolean;
  users: number;
  own: number;
  investors: Offer[];
  pending: 'bug' | 'angel' | 'series' | null;
  bugs: { id: number; age: number; x: number }[];
  nextBug: number;
  bugIn: number;
  squashed: number;
  missedBugs: number;
  delayedLaunch: boolean;
  buggyLaunch: boolean;
  competitorHit: boolean;
  revenue: number;
  bust: boolean;
  done: boolean;
  log: { month: number; cash: number; users: number; revenue: number }[];
  /** Funding winter: Series A investors pay much less for the same company. */
  winter: boolean;
  level: Difficulty | null;
  months: number;
  /** What the next user would cost to win with adverts. */
  adCost: number;
  adSpent: number;
  adUsers: number;
}

export function newShip(opts: { winter?: boolean; level?: Difficulty } = {}): ShipState {
  return { winter: !!opts.winter, level: opts.level ?? null, months: opts.level === 'entry' ? 9 : MONTHS, adCost: AD_COST, adSpent: 0, adUsers: 0, month: 1, t: 0, cash: START_CASH, engineers: 2, progress: { core: 0, chat: 0, pay: 0, dark: 0, video: 0, desktop: 0 }, shipped: [], focus: 'core', launched: false, users: 0, own: 100, investors: [], pending: null, bugs: [], nextBug: 1, bugIn: 2, squashed: 0, missedBugs: 0, delayedLaunch: false, buggyLaunch: false, competitorHit: false, revenue: 0, bust: false, done: false, log: [] };
}

export const burn = (s: ShipState) => s.engineers * SALARY + BASE_BURN;
export const monthlyRevenue = (s: ShipState) => Math.round(s.users * (s.shipped.includes('pay') ? 3 : 0.5));
/** Months of cash left at the current burn, after revenue. */
export function runway(s: ShipState): number {
  const net = burn(s) - monthlyRevenue(s);
  return net <= 0 ? 99 : s.cash / net;
}
export const growth = (s: ShipState) => 0.1 + (s.shipped.includes('chat') ? 0.1 : 0) + (s.shipped.includes('dark') ? 0.02 : 0) + (s.shipped.includes('video') ? 0.05 : 0) + (s.shipped.includes('desktop') ? 0.03 : 0);

export function hire(s: ShipState): boolean {
  if (s.pending || s.engineers >= 8 || s.cash < HIRE_COST) return false;
  s.engineers++;
  s.cash -= HIRE_COST;
  return true;
}
export function letGo(s: ShipState): boolean {
  if (s.pending || s.engineers <= 1) return false;
  s.engineers--;
  return true;
}
/** Advanced: buy users with adverts. */
export function advertise(s: ShipState): number {
  if (s.level !== 'advanced' || s.pending || !s.launched || s.cash < AD_SPEND) return 0;
  const won = Math.round((AD_SPEND / s.adCost) * (s.shipped.includes('chat') ? 1 : AD_LEAK));
  s.cash -= AD_SPEND;
  s.adSpent += AD_SPEND;
  s.users += won;
  s.adUsers += won;
  s.adCost = Math.round(s.adCost * AD_RISE);
  return won;
}
/** Months until a user bought at today's price has paid for themselves. */
export const payback = (s: ShipState) => s.adCost / (s.shipped.includes('pay') ? 3 : 0.5);
export const bugLife = (s: ShipState) => (s.level === 'entry' ? 5 : BUG_LIFE);
export function setFocus(s: ShipState, f: FeatureId) {
  if (!s.shipped.includes(f)) s.focus = f;
}

/** The launch decision when a critical bug turns up: delay a month to fix it, or ship anyway. */
export function decideBug(s: ShipState, ship: boolean) {
  if (s.pending !== 'bug') return;
  s.pending = null;
  if (ship) {
    s.buggyLaunch = true;
    launch(s, 0.6);
  } else {
    s.delayedLaunch = true;
  }
}
function launch(s: ShipState, keep = 1) {
  s.launched = true;
  s.shipped.push('core');
  s.users = Math.round(LAUNCH_USERS * keep);
  nextFocus(s);
}
function nextFocus(s: ShipState) {
  const left = featuresFor(s).find((f) => !s.shipped.includes(f.id));
  if (left && s.shipped.includes(s.focus)) s.focus = left.id;
}

/** Take (or turn down) the funding offer in front of you. */
export function decideFunding(s: ShipState, pick: Offer | null) {
  if (s.pending !== 'angel' && s.pending !== 'series') return;
  s.pending = null;
  if (!pick) return;
  s.cash += pick.cash;
  // Everyone's share shrinks by the new investor's slice
  s.own = Math.round(s.own * (1 - pick.pct / 100) * 10) / 10;
  s.investors.push(pick);
}

export function squash(s: ShipState, id: number): boolean {
  const b = s.bugs.find((x) => x.id === id);
  if (!b) return false;
  s.bugs = s.bugs.filter((x) => x !== b);
  s.squashed++;
  return true;
}

export type ShipEvent = { kind: 'shipped'; f: FeatureId } | { kind: 'bugfound' } | { kind: 'angel' } | { kind: 'series' } | { kind: 'competitor'; lost: number } | { kind: 'month'; month: number } | { kind: 'bust' } | { kind: 'bugmissed' };

export function tick(s: ShipState, dt: number, rng: Rng): ShipEvent[] {
  const ev: ShipEvent[] = [];
  if (s.done || s.pending) return ev;
  s.t += dt;
  // Engineers build the feature in focus
  if (!s.shipped.includes(s.focus)) {
    s.progress[s.focus] += (s.engineers * POINTS_PER_ENG * dt) / MONTH_SECONDS;
    const f = FEATURES.find((x) => x.id === s.focus)!;
    if (s.progress[s.focus] >= f.size) {
      s.progress[s.focus] = f.size;
      if (f.id === 'core') {
        if (!s.delayedLaunch && !s.buggyLaunch) {
          s.pending = 'bug';
          ev.push({ kind: 'bugfound' });
          return ev;
        }
        launch(s);
      } else {
        s.shipped.push(f.id);
        nextFocus(s);
      }
      ev.push({ kind: 'shipped', f: f.id });
    }
  }
  // Bugs pop up once the app is live; squash them before they bite
  if (s.launched) {
    s.bugIn -= dt;
    if (s.bugIn <= 0) {
      s.bugs.push({ id: s.nextBug++, age: 0, x: rng.range(5, 85) });
      s.bugIn = rng.range(2.2, 3.6) * (s.level === 'entry' ? 1.6 : s.level && s.buggyLaunch ? 0.6 : 1);
    }
    for (const b of s.bugs) b.age += dt;
    for (const b of s.bugs.filter((x) => x.age >= bugLife(s))) {
      s.missedBugs++;
      s.users = Math.round(s.users * (1 - BUG_HIT));
      ev.push({ kind: 'bugmissed' });
    }
    s.bugs = s.bugs.filter((x) => x.age < bugLife(s));
  }
  if (s.t >= MONTH_SECONDS) endMonth(s, ev, rng);
  return ev;
}

function endMonth(s: ShipState, ev: ShipEvent[], rng: Rng) {
  s.t = 0;
  // A delayed launch ships at the start of the next month, bug fixed
  if (s.delayedLaunch && !s.launched) launch(s);
  if (s.launched) s.users = Math.round(s.users * (1 + growth(s) * rng.range(0.85, 1.15)));
  const rev = monthlyRevenue(s);
  s.revenue += rev;
  s.cash += rev - burn(s);
  s.log.push({ month: s.month, cash: s.cash, users: s.users, revenue: rev });
  if (s.cash < 0) {
    s.bust = true;
    s.done = true;
    ev.push({ kind: 'bust' });
    return;
  }
  s.month++;
  if (s.month > s.months) {
    s.done = true;
    return;
  }
  ev.push({ kind: 'month', month: s.month });
  if (s.month === COMPETITOR_MONTH && s.level !== 'entry' && !s.shipped.includes('chat')) {
    const lost = Math.round(s.users * 0.3);
    s.users -= lost;
    s.competitorHit = true;
    ev.push({ kind: 'competitor', lost });
  }
  if (s.level === 'entry') {
    if (s.month === 5) {
      s.pending = 'series';
      ev.push({ kind: 'series' });
    }
  } else if (s.month === 4) {
    s.pending = 'angel';
    ev.push({ kind: 'angel' });
  } else if (s.month === 8) {
    s.pending = 'series';
    ev.push({ kind: 'series' });
  }
}

export const finished = (s: ShipState) => s.done;
/** What the company is worth: a year of revenue at the current rate, times a multiple. */
export const companyValue = (s: ShipState) => (s.bust ? 0 : monthlyRevenue(s) * 12 * ARR_MULTIPLE + Math.max(0, s.cash));
/** Your share if the company sold today: preferences are paid back first. */
export function yourStake(s: ShipState): number {
  let left = companyValue(s);
  for (const o of s.investors) left -= Math.min(left, o.cash * (o.pref - 1));
  return Math.round((left * s.own) / 100);
}
export const TARGET = 4_300_000;
export const TARGETS = { entry: 2_200_000, advanced: 5_000_000 };

export function shipScore(s: ShipState): number {
  if (s.bust) return 5;
  return Math.round(Math.max(0, Math.min(100, (yourStake(s) / (s.level ? TARGETS[s.level] : TARGET)) * 100)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: ShipState): string | undefined {
  if (shipScore(s) >= 45) return undefined;
  if (s.bust) return `The money ran out in month ${s.month}: ${s.engineers} engineers cost ${usd(burn(s))} a month. Watch the runway, raise money before it gets short, or keep the team smaller.`;
  if (!s.launched) return `You never launched. Without the core app there are no users and no revenue.`;
  if (!s.shipped.includes('pay')) return `Without payments, each user brought in $0.50 a month from ads instead of $3. Build what makes money.`;
  if (s.competitorHit) return `A competitor shipped group chat first and took ${30}% of your users. Speed matters.`;
  if (s.investors.some((o) => o.pref > 1)) return `The 2x liquidation preference meant investors took ${usd(TOUGH.cash * (TOUGH.pref - 1))} off the top before your share was counted.`;
  return `Your ${s.own}% of the company is worth ${usd(yourStake(s))}. Grow users, charge them, and keep enough of the company.`;
}

export function takeaway(s: ShipState): string {
  if (s.adSpent > 60_000 || (s.adSpent && !s.shipped.includes('pay'))) return `Adverts brought in ${s.adUsers.toLocaleString('en-US')} users for ${usd(s.adSpent)}, and the price per user climbed from ${usd(AD_COST)} to ${usd(s.adCost)}. The easy customers come first, so each campaign buys fewer. Compare what a user costs to win with what they pay you.`;
  if (s.winter && s.investors.some((o) => o === WINTER || o === TOUGH)) return `Money got scarce before your Series A, so investors paid less for the same company: the clean offer valued it at ${usd(WINTER.cash / (WINTER.pct / 100))}, not ${usd(CLEAN.cash / (CLEAN.pct / 100))}. Founders who raise while money is easy, or need less of it, keep more of their company.`;
  if (s.investors.length) return `You raised ${usd(s.investors.reduce((a, o) => a + o.cash, 0))} and kept ${s.own}% of the company, worth ${usd(yourStake(s))} at the end. Every round of funding buys runway with a slice of what you own.`;
  return `With no investors you kept 100% of a company worth ${usd(companyValue(s))}. Funding could have bought runway, at the price of a slice of the company.`;
}
