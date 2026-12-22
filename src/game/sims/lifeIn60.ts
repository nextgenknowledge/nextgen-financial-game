/**
 * Life in 60 Seconds (Welcome Center): you're 16 with one year ahead. Choice cards arrive every
 * few seconds and each one moves four meters: cash, savings, happiness and stress. A month ticks
 * by every few seconds with its income and bills, surprises land at the worst moment, and the
 * year ends on one of about twenty endings to collect. Pure model, no UI (tested in
 * tests/sims/lifeIn60.test.ts); the screen is src/activities/kinds/games/LifeIn60.tsx.
 */
import { makeRng, type Rng } from '../rng';
import type { Difficulty } from '../types';

export type Meter = 'cash' | 'savings' | 'happy' | 'stress';
export type Tag = 'save' | 'spend' | 'work' | 'invest' | 'travel' | 'business' | 'safety' | 'give' | 'borrow';

export interface Effect {
  cash?: number;
  savings?: number;
  happy?: number;
  stress?: number;
  /** Flags this choice turns on (e.g. 'job', 'phone') or off ('-job'). */
  set?: string[];
  tags?: Tag[];
  /** Spending on wants, counted for the debrief. */
  want?: number;
}

export interface Choice {
  label: string;
  fx: Effect;
  /** What happened, shown for a moment after the swipe. */
  after: string;
}

export interface Card {
  id: string;
  icon: string;
  text: string;
  left: Choice;
  right: Choice;
  /** Shown only when these flags are on / off. */
  needs?: string[];
  not?: string[];
  /** Earliest month (0 = January). */
  from?: number;
  /** A surprise: it jumps the queue and shows with a warning stripe. */
  surprise?: boolean;
  /** Can come up more than once a year. */
  repeat?: boolean;
  /** Chosen when the month ends before you swipe. */
  idle?: 'left' | 'right';
}

/** The year's cards. Left is usually the careful choice, but not always. */
export const CARDS: Card[] = [
  { id: 'job', icon: '☕', text: 'The café down the street needs weekend help: $10 an hour, about 24 hours a month.', left: { label: 'Not now', fx: { happy: 2 }, after: 'More free weekends, no paycheck.' }, right: { label: 'Take the job', fx: { stress: 6, set: ['job'], tags: ['work'] }, after: 'About $240 a month coming in. Weekends are busier.' }, not: ['job'], idle: 'left' },
  { id: 'phone', icon: '📱', text: 'Your phone is slow. The new one is $900, or $45 a month for 24 months.', left: { label: 'Keep the old one', fx: { happy: -3, tags: ['save'] }, after: 'Still slow, still paid off.' }, right: { label: 'Monthly plan', fx: { happy: 8, set: ['phone', 'phonePlan'], tags: ['spend', 'borrow'] }, after: '$45 a month for two years: $1,080 for a $900 phone.' }, not: ['phone'], from: 1, idle: 'left' },
  { id: 'phone-cash', icon: '📱', text: 'The same phone is on sale for $700 if you pay up front.', left: { label: 'Skip it', fx: { tags: ['save'] }, after: 'Your money stays where it is.' }, right: { label: 'Buy it outright', fx: { cash: -700, happy: 8, set: ['phone'], want: 700, tags: ['spend'] }, after: 'Paid in full. No monthly bill.' }, not: ['phone'], from: 4, idle: 'left' },
  { id: 'hysa', icon: '🏦', text: 'The bank offers a savings account paying 4% a year. You could move your savings there.', left: { label: 'Leave it in a drawer', fx: {}, after: 'Cash in a drawer earns nothing.' }, right: { label: 'Open it', fx: { set: ['hysa'], tags: ['save'] }, after: 'Your savings now earn interest every month.' }, not: ['hysa'], idle: 'left' },
  { id: 'auto-save', icon: '🐷', text: 'Set $40 of every month to move into savings automatically?', left: { label: 'No thanks', fx: {}, after: 'You can always save by hand.' }, right: { label: 'Turn it on', fx: { set: ['autosave'], tags: ['save'] }, after: 'Pay yourself first: $40 a month, without thinking about it.' }, not: ['autosave'], idle: 'left' },
  { id: 'concert', icon: '🎤', text: 'Your favourite band is in town. Tickets are $85.', left: { label: 'Pass', fx: { happy: -4, tags: ['save'] }, after: 'Your friends post videos all night.' }, right: { label: 'Go', fx: { cash: -85, happy: 10, stress: -6, want: 85, tags: ['spend'] }, after: 'Best night of the year.' }, idle: 'left' },
  { id: 'sneakers', icon: '👟', text: 'Limited sneakers drop today: $160.', left: { label: 'Let them go', fx: { tags: ['save'] }, after: 'They sell out in an hour.' }, right: { label: 'Cop them', fx: { cash: -160, happy: 6, want: 160, tags: ['spend'] }, after: 'Fresh. Your wallet feels it.' }, idle: 'left' },
  { id: 'resell', icon: '🏷️', text: 'Someone offers $230 for your limited sneakers.', left: { label: 'Keep them', fx: { happy: 2 }, after: 'They stay on your shelf.' }, right: { label: 'Sell', fx: { cash: 230, happy: -2, tags: ['business'] }, after: 'Bought for $160, sold for $230: a $70 profit.' }, needs: ['sneakers'], idle: 'left' },
  { id: 'eat-out', icon: '🍔', text: 'Friends are grabbing burgers after school. About $15.', left: { label: 'Eat at home', fx: { happy: -2, tags: ['save'] }, after: 'Leftovers again.' }, right: { label: 'Join them', fx: { cash: -15, happy: 4, stress: -2, want: 15, tags: ['spend'] }, after: 'Good food, good company.' }, repeat: true, idle: 'left' },
  { id: 'stream', icon: '📺', text: 'A streaming service wants $12 a month. Your friends all have it.', left: { label: 'Skip it', fx: { happy: -2 }, after: 'You catch up on shows at a friend\'s place.' }, right: { label: 'Subscribe', fx: { happy: 4, set: ['stream'], tags: ['spend'] }, after: '$12 a month, every month, until you cancel.' }, not: ['stream'], idle: 'left' },
  { id: 'cancel-stream', icon: '✂️', text: 'You barely watched your streaming service this month.', left: { label: 'Keep paying', fx: {}, after: 'Another $12 next month.' }, right: { label: 'Cancel it', fx: { set: ['-stream'], tags: ['save'] }, after: 'That\'s $144 a year back in your pocket.' }, needs: ['stream'], from: 4, idle: 'left' },
  { id: 'extra-shift', icon: '⏱️', text: 'Your boss asks you to cover an extra shift this weekend: $60.', left: { label: 'Say no', fx: { happy: 2 }, after: 'You rest up.' }, right: { label: 'Cover it', fx: { cash: 60, stress: 8, tags: ['work'] }, after: '$60 earned. You are tired.' }, needs: ['job'], repeat: true, idle: 'left' },
  { id: 'quit', icon: '😬', text: 'Work is wearing you down. Quit the café?', left: { label: 'Stick with it', fx: { stress: 3 }, after: 'You keep the paycheck.' }, right: { label: 'Quit', fx: { stress: -12, set: ['-job'] }, after: 'Free weekends again, and no more paycheck.' }, needs: ['job'], from: 5, idle: 'left' },
  { id: 'tutor', icon: '📚', text: 'A neighbour will pay you $20 an hour to tutor their kid, 2 hours a week.', left: { label: 'No time', fx: {}, after: 'Maybe next year.' }, right: { label: 'Start tutoring', fx: { stress: 4, set: ['tutor'], tags: ['business', 'work'] }, after: 'About $160 a month for your own little business.' }, not: ['tutor'], from: 2, idle: 'left' },
  { id: 'invest', icon: '📈', text: 'Your aunt shows you an index fund: lots of companies in one, about 7% a year on average.', left: { label: 'Too risky', fx: {}, after: 'Your savings stay put.' }, right: { label: 'Put $200 in', fx: { savings: -200, set: ['invested'], tags: ['invest'] }, after: '$200 invested. It will go up and down along the way.' }, not: ['invested'], from: 3, idle: 'left' },
  { id: 'meme', icon: '🚀', text: 'A classmate swears a meme coin will 10x by Friday. Put $150 in?', left: { label: 'Sounds like hype', fx: { tags: ['safety'] }, after: 'You keep your money.' }, right: { label: 'YOLO', fx: { cash: -150, set: ['meme'], tags: ['spend'] }, after: '$150 in. Fingers crossed.' }, not: ['meme'], from: 2, idle: 'left' },
  { id: 'scam', icon: '💬', text: 'A message says you won a $500 gift card. Just pay $20 shipping.', left: { label: 'Delete it', fx: { tags: ['safety'] }, after: 'Smart: real prizes never ask you to pay.' }, right: { label: 'Pay $20', fx: { cash: -20, happy: -6, stress: 6 }, after: 'There is no gift card. The $20 is gone.' }, from: 1, idle: 'left' },
  { id: 'trip', icon: '✈️', text: 'Your class is planning a summer trip abroad: $600.', left: { label: 'Not this year', fx: { happy: -5 }, after: 'You hear the stories after.' }, right: { label: 'Sign up', fx: { cash: -600, happy: 14, stress: -8, want: 600, tags: ['travel'] }, after: 'Passport ready. Memories made.' }, from: 3, not: ['trip'], idle: 'left' },
  { id: 'gym', icon: '🏋️', text: 'A gym membership is $25 a month. You would actually go.', left: { label: 'Run outside', fx: { happy: 1 }, after: 'Free, and it works.' }, right: { label: 'Join', fx: { stress: -4, happy: 3, set: ['gym'], tags: ['spend'] }, after: '$25 a month for less stress.' }, not: ['gym'], idle: 'left' },
  { id: 'charity', icon: '💝', text: 'The food bank is raising money. Give $30?', left: { label: 'Not now', fx: {}, after: 'Maybe another time.' }, right: { label: 'Give $30', fx: { cash: -30, happy: 6, tags: ['give'] }, after: 'You feel good about it.' }, idle: 'left' },
  { id: 'game', icon: '🎮', text: 'The new game you want is $70, or $5 in-game packs whenever you feel like it.', left: { label: 'Wait for a sale', fx: { tags: ['save'] }, after: 'It will be $30 in six months.' }, right: { label: 'Buy it now', fx: { cash: -70, happy: 6, want: 70, tags: ['spend'] }, after: 'Day-one gaming.' }, not: ['game'], idle: 'left' },
  { id: 'car-dream', icon: '🚗', text: 'A used car is for sale: $3,500. You would need most of your savings.', left: { label: 'Keep saving', fx: { tags: ['save'] }, after: 'The bus will do for now.' }, right: { label: 'Buy it', fx: { savings: -3500, happy: 12, set: ['car'], tags: ['spend'] }, after: 'Freedom. Plus gas, insurance and repairs.' }, from: 6, not: ['car'], needs: ['rich'], idle: 'left' },
  { id: 'budget', icon: '📝', text: 'Narwhal suggests writing down where your money goes for a month.', left: { label: 'Nah', fx: {}, after: 'Money keeps leaking somewhere.' }, right: { label: 'Track it', fx: { stress: -4, set: ['budget'], tags: ['save'] }, after: 'You spot $30 a month you didn\'t mean to spend.' }, not: ['budget'], idle: 'left' },
  // Surprises: they jump the queue
  { id: 'cracked', icon: '💥', text: 'You dropped your phone. The screen is cracked: $120 to fix.', left: { label: 'Live with it', fx: { happy: -6 }, after: 'Every text has a crack through it.' }, right: { label: 'Fix it', fx: { cash: -120, tags: ['spend'] }, after: '$120 gone, good as new.' }, needs: ['phone'], surprise: true, idle: 'left' },
  { id: 'birthday', icon: '🎁', text: 'Happy birthday! Your grandparents sent $100.', left: { label: 'Save it', fx: { savings: 100, happy: 2, tags: ['save'] }, after: '$100 in savings.' }, right: { label: 'Treat yourself', fx: { cash: 100, happy: 6, tags: ['spend'] }, after: '$100 to spend.' }, surprise: true, idle: 'left' },
  { id: 'friend-loan', icon: '🤝', text: 'Your best friend asks to borrow $60 until "next week".', left: { label: 'Say no', fx: { happy: -4, stress: 2 }, after: 'Awkward, but your money is safe.' }, right: { label: 'Lend it', fx: { cash: -60, set: ['lent'], tags: ['give'] }, after: 'You hand over $60.' }, surprise: true, from: 2, idle: 'left' },
  { id: 'friend-pay', icon: '🤝', text: 'Your friend pays back $30 of the $60. "The rest soon, promise."', left: { label: 'Let it go', fx: { cash: 30, happy: 2, set: ['-lent'] }, after: 'You got half back. Lesson learned.' }, right: { label: 'Ask for the rest', fx: { cash: 30, stress: 4, set: ['-lent'] }, after: 'Half back, and a tense chat.' }, needs: ['lent'], surprise: true, idle: 'left' },
  { id: 'bike', icon: '🚲', text: 'Your bike was stolen. A new one is $250, or the bus is $2 a ride.', left: { label: 'Take the bus', fx: { stress: 4, set: ['bus'] }, after: 'About $40 a month in fares.' }, right: { label: 'Buy a bike', fx: { cash: -250, tags: ['spend'] }, after: '$250, and a better lock.' }, surprise: true, from: 3, idle: 'left' },
  { id: 'meme-crash', icon: '📉', text: 'The meme coin crashed 90%. Your $150 is worth $15.', left: { label: 'Hold on', fx: { stress: 6 }, after: 'It might come back. It probably won\'t.' }, right: { label: 'Sell what\'s left', fx: { cash: 15, stress: -2, set: ['-meme'] }, after: 'You keep $15 of $150.' }, needs: ['meme'], surprise: true, idle: 'left' },
  { id: 'hours-cut', icon: '😟', text: 'The café is cutting your hours in half this month.', left: { label: 'Cut back', fx: { happy: -3, tags: ['save'] }, after: 'You skip a few treats.' }, right: { label: 'Use savings', fx: { savings: -120, stress: 2 }, after: 'This is what savings are for.' }, needs: ['job'], surprise: true, idle: 'left' },
  { id: 'dentist', icon: '🩺', text: 'Surprise dentist bill: $180.', left: { label: 'Pay from savings', fx: { savings: -180 }, after: 'Good thing you had some.' }, right: { label: 'Pay from cash', fx: { cash: -180, stress: 4 }, after: 'Your spending money takes the hit.' }, surprise: true, from: 4, idle: 'left' },
];

export const MONTHS = 12;
/** Seconds of play per month: a year is a little over a minute. */
export const MONTH_SECONDS = 6;
/** Cards per month: a decision every few seconds. */
export const CARDS_PER_MONTH = 2;
/** Entry deals fewer cards: two one month, one the next. */
export const cardsIn = (s: LifeState) => (s.level === 'entry' && s.month % 2 ? 1 : CARDS_PER_MONTH);
/** Advanced: a big repair bill always lands this month, to test your safety net. */
export const EMERGENCY_MONTH = 7;
export const EMERGENCY_CARD: Card = {
  id: 'laptop',
  icon: '💻',
  text: 'Your laptop dies the week before finals. A replacement is $400, or $48 a month for 10 months.',
  left: { label: 'Pay monthly', fx: { stress: 5, set: ['laptopPlan'], tags: ['borrow'] }, after: 'Ten payments of $48 is $480 for a $400 laptop.' },
  right: { label: 'Pay $400 now', fx: { cash: -400, tags: ['safety'] }, after: '$400 gone at once. This is what savings are for.' },
  surprise: true,
  idle: 'left',
};
/** Entry: Narwhal speaks up before these. */
export const TRAPS: Record<string, { side: 'left' | 'right'; title: string; text: string }> = {
  scam: { side: 'right', title: 'Does this feel right?', text: 'A real prize never asks you to pay first. This looks like a scam.' },
  meme: { side: 'right', title: 'That is a big gamble', text: 'Nobody can promise that a coin will go up. You could lose all $150.' },
  phone: { side: 'right', title: 'Add up the payments', text: '$45 a month for 24 months is $1,080. That is $180 more than the phone costs.' },
};
export const ALLOWANCE = 40;

export interface LifeState {
  month: number;
  cash: number;
  savings: number;
  happy: number;
  stress: number;
  flags: Set<string>;
  tags: Partial<Record<Tag, number>>;
  /** Totals for the debrief. */
  wants: number;
  interest: number;
  phonePaid: number;
  subscriptions: number;
  earned: number;
  /** Overspending that savings had to cover. */
  coveredBySavings: number;
  seen: Set<string>;
  /** Set when the year ends early. */
  lost: null | { cause: string; meter: Meter };
  level?: Difficulty;
}

export function newLife(level?: Difficulty): LifeState {
  return { level, month: 0, cash: 120, savings: 300, happy: 60, stress: 25, flags: new Set(), tags: {}, wants: 0, interest: 0, phonePaid: 0, subscriptions: 0, earned: 0, coveredBySavings: 0, seen: new Set(), lost: null };
}

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Apply a choice. Overspending cash dips into savings, then into debt (shown as negative cash). */
export function applyEffect(s: LifeState, fx: Effect) {
  s.cash += fx.cash ?? 0;
  s.savings += fx.savings ?? 0;
  // You can't take out savings you don't have: the rest comes from cash
  if (s.savings < 0) {
    s.cash += s.savings;
    s.savings = 0;
  }
  s.happy = clamp(s.happy + (fx.happy ?? 0));
  s.stress = clamp(s.stress + (fx.stress ?? 0));
  s.wants += fx.want ?? 0;
  for (const f of fx.set ?? []) {
    if (f.startsWith('-')) s.flags.delete(f.slice(1));
    else s.flags.add(f);
  }
  for (const t of fx.tags ?? []) s.tags[t] = (s.tags[t] ?? 0) + 1;
  checkLoss(s);
}

/** A month passes: income, bills, interest, and how you feel about it all. */
export function endMonth(s: LifeState, rng?: Rng) {
  const f = s.flags;
  let income = ALLOWANCE;
  if (f.has('job')) income += 240;
  if (f.has('tutor')) income += 160;
  s.earned += income - ALLOWANCE;
  s.cash += income;
  if (f.has('phonePlan')) {
    s.cash -= 45;
    s.phonePaid += 45;
  }
  if (f.has('stream')) {
    s.cash -= 12;
    s.subscriptions += 12;
  }
  if (f.has('gym')) {
    s.cash -= 25;
    s.subscriptions += 25;
  }
  if (f.has('bus')) s.cash -= 40;
  if (f.has('car')) s.cash -= 160;
  if (f.has('laptopPlan')) s.cash -= 48;
  if (f.has('autosave')) {
    const move = Math.min(40, Math.max(0, s.cash));
    s.cash -= move;
    s.savings += move;
  }
  // Index funds wobble month to month but average about 7% a year
  if (f.has('invested')) s.savings += 200 * (0.07 / 12) * (rng ? rng.range(-2, 4) : 1);
  if (f.has('hysa')) {
    const i = s.savings * (0.04 / 12);
    s.savings += i;
    s.interest += i;
  }
  // Overspent? Savings cover it first (that's what they're for), and only then is it debt
  if (s.cash < 0 && s.savings > 0) {
    const move = Math.min(s.savings, -s.cash);
    s.savings -= move;
    s.cash += move;
    s.coveredBySavings += move;
  }
  // Debt costs: carrying a negative balance is stressful and charges interest
  if (s.cash < 0) {
    s.cash *= 1 + 0.25 / 12;
    s.stress = clamp(s.stress + 8);
  }
  // Work wears on you; savings in the bank calm you
  s.stress = clamp(s.stress + (f.has('job') ? 3 : 0) + (f.has('tutor') ? 2 : 0) - (s.savings > 500 ? 3 : 0) - 2);
  s.happy = clamp(s.happy - 2 + (f.has('gym') ? 1 : 0));
  if (s.savings >= 3500) f.add('rich');
  s.month++;
  checkLoss(s);
}

function checkLoss(s: LifeState) {
  if (s.lost) return;
  if (s.stress >= 100) s.lost = { cause: 'Burnout: stress hit 100. Too many shifts and money worries with no break.', meter: 'stress' };
  else if (s.happy <= 0) s.lost = { cause: 'Miserable: happiness hit 0. Saving everything and saying no to everything wore you down.', meter: 'happy' };
  else if (s.cash + s.savings < -600) s.lost = { cause: 'In the red: you owed more than $600, and debt at 25% interest grows every month.', meter: 'cash' };
}

/** The next card: a due surprise first, otherwise a fresh choice that fits your situation. */
export function nextCard(s: LifeState, rng: Rng): Card | null {
  const ok = (c: Card) => (c.repeat || !s.seen.has(c.id)) && (c.from ?? 0) <= s.month && (c.needs ?? []).every((f) => s.flags.has(f)) && (c.not ?? []).every((f) => !s.flags.has(f));
  if (s.level === 'advanced' && s.month >= EMERGENCY_MONTH && !s.seen.has('laptop')) return EMERGENCY_CARD;
  const surprises = CARDS.filter((c) => c.surprise && ok(c));
  // Roughly one surprise every other month, more likely late in a month
  if (surprises.length && rng.next() < 0.28) return rng.pick(surprises);
  const pool = CARDS.filter((c) => !c.surprise && ok(c));
  if (!pool.length) return surprises.length ? rng.pick(surprises) : null;
  // Cards you haven't seen this year come up first
  const fresh = pool.filter((c) => !s.seen.has(c.id));
  return rng.pick(fresh.length ? fresh : pool);
}

export function choose(s: LifeState, card: Card, side: 'left' | 'right'): Choice {
  const c = card[side];
  s.seen.add(card.id);
  if (card.id === 'sneakers' && side === 'right') s.flags.add('sneakers');
  if (card.id === 'resell' && side === 'right') s.flags.delete('sneakers');
  if (card.id === 'game' && side === 'right') s.flags.add('game');
  if (card.id === 'trip' && side === 'right') s.flags.add('trip');
  applyEffect(s, c.fx);
  return c;
}

export interface Ending {
  id: string;
  icon: string;
  title: string;
  line: string;
  /** Checked in order: the first that fits is your ending. */
  test: (s: LifeState) => boolean;
}

const net = (s: LifeState) => s.cash + s.savings;

export const ENDINGS: Ending[] = [
  { id: 'burnout', icon: '🔥', title: 'Burnt Out', line: 'Stress hit the top. Money matters, but so does rest.', test: (s) => s.lost?.meter === 'stress' },
  { id: 'miserable', icon: '😢', title: 'Rich and Miserable', line: 'You said no to everything until happiness ran out.', test: (s) => s.lost?.meter === 'happy' },
  { id: 'red', icon: '💸', title: 'Deep in the Red', line: 'Debt at 25% grew faster than you could pay it back.', test: (s) => s.lost?.meter === 'cash' },
  { id: 'car17', icon: '🚗', title: 'Car at 17', line: 'You bought your own car. Now come the gas, insurance and repairs.', test: (s) => s.flags.has('car') },
  { id: 'saved5k', icon: '💰', title: 'Saved $5k', line: 'Five thousand dollars saved by 17. Future you says thanks.', test: (s) => s.savings >= 5000 },
  { id: 'investor', icon: '📈', title: 'Young Investor', line: 'You started investing at 16. Time is your biggest advantage.', test: (s) => s.flags.has('invested') && s.savings >= 2500 },
  { id: 'balanced', icon: '⚖️', title: 'Perfectly Balanced', line: 'Money saved, fun had, stress low. That is the goal.', test: (s) => net(s) >= 1800 && s.happy >= 60 && s.stress <= 40 },
  { id: 'hustler', icon: '💼', title: 'Side Hustler', line: 'Your own little business brought in real money.', test: (s) => s.flags.has('tutor') && (s.tags.business ?? 0) >= 2 },
  { id: 'globetrotter', icon: '✈️', title: 'Globetrotter', line: 'You saw the world and still came home with money left.', test: (s) => s.flags.has('trip') && net(s) >= 900 && s.happy >= 60 },
  { id: 'giver', icon: '💝', title: 'Generous Heart', line: 'You gave and lent freely. Kindness is a good use of money.', test: (s) => (s.tags.give ?? 0) >= 3 },
  { id: 'workaholic', icon: '⏱️', title: 'Workaholic', line: 'You earned a lot and enjoyed very little of it.', test: (s) => s.earned >= 3000 && s.happy < 45 },
  { id: 'subscribed', icon: '📺', title: 'Subscribed to Everything', line: 'Small monthly bills added up to big money.', test: (s) => s.subscriptions >= 250 },
  { id: 'phone-debt', icon: '📱', title: 'Still Paying for That Phone', line: 'A year of payments and a year to go.', test: (s) => s.flags.has('phonePlan') && net(s) < 700 },
  { id: 'broke-happy', icon: '😄', title: 'Broke but Happy', line: 'Great memories, empty wallet. Next year, maybe both?', test: (s) => net(s) < 250 && s.happy >= 65 },
  { id: 'spender', icon: '🛍️', title: 'Big Spender', line: 'You bought what you wanted. The wallet remembers.', test: (s) => s.wants >= 900 },
  { id: 'rainy-day', icon: '☂️', title: 'Saved by Savings', line: 'Your savings caught you when spending ran ahead of you.', test: (s) => s.coveredBySavings >= 200 },
  { id: 'stressed', icon: '😬', title: 'Running on Fumes', line: 'You made it through, just. Stress nearly won.', test: (s) => s.stress >= 70 },
  { id: 'saver', icon: '🐷', title: 'Steady Saver', line: 'Bit by bit, your savings kept growing.', test: (s) => s.savings >= 1500 },
  { id: 'scam-proof', icon: '🛡️', title: 'Scam-Proof', line: 'Hype and fake prizes never got a cent from you.', test: (s) => (s.tags.safety ?? 0) >= 2 && net(s) >= 600 },
  { id: 'cautious', icon: '🤔', title: 'Playing It Safe', line: 'Nothing risky, nothing wild. Solid, if a little quiet.', test: (s) => net(s) >= 500 && s.wants < 200 },
  { id: 'getting-by', icon: '🙂', title: 'Getting By', line: 'A normal year. Every year is a chance to do a bit better.', test: () => true },
];

export function endingFor(s: LifeState): Ending {
  return ENDINGS.find((e) => e.test(s))!;
}

/** 0..100: money kept and a life worth living. */
export function lifeScore(s: LifeState): number {
  if (s.lost) return 15;
  const money = Math.max(0, Math.min(1, net(s) / 1500));
  const feel = (s.happy / 100) * 0.5 + (1 - s.stress / 100) * 0.5;
  return Math.round(Math.max(0, Math.min(100, money * 55 + feel * 45)));
}

/** Future value of a monthly amount at 7% a year for `years` years. */
export function futureValue(monthly: number, years: number, rate = 0.07): number {
  const r = rate / 12;
  const n = years * 12;
  return monthly * ((Math.pow(1 + r, n) - 1) / r);
}

/** The one thing to take away from this year, with a real number in it. */
export function takeaway(s: LifeState): string {
  const fmt = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  if (s.lost?.meter === 'cash') return 'Debt at 25% a year means $600 owed becomes about $770 a year later if you let it sit. Spending less than you earn is the only way out.';
  if (s.phonePaid > 0) return `The phone plan cost ${fmt(45 * 24)} over two years for a ${fmt(900)} phone: ${fmt(45 * 24 - 900)} extra just for paying monthly.`;
  if (s.subscriptions >= 150) return `Subscriptions took ${fmt(s.subscriptions)} this year. Invested at 7% instead, that money every year from 16 would be about ${fmt(futureValue(s.subscriptions / 12, 49))} by 65.`;
  if (s.wants >= 300) return `You spent ${fmt(s.wants)} on wants this year. Saving half of that every year from 16 at 7% grows to about ${fmt(futureValue(s.wants / 24, 49))} by 65.`;
  if (s.interest > 0) return `Your savings earned ${fmt(s.interest)} in interest just for sitting in a 4% account. In a drawer they would have earned $0.`;
  return `Saving just $40 a month from 16 to 65 at 7% grows to about ${fmt(futureValue(40, 49))}. Starting early is the biggest advantage you have.`;
}

const CITY_FOR: Record<Tag, string> = { save: 'singapore', invest: 'new-york', travel: 'london', business: 'hong-kong', safety: 'san-francisco', spend: 'london', work: 'new-york', give: 'singapore', borrow: 'singapore' };
const CITY_WHY: Record<string, string> = {
  singapore: 'Singapore is all about saving and planning ahead',
  'new-york': 'New York is where the investors and traders work',
  london: 'London is great for budgets, prices and travel money',
  'hong-kong': 'Hong Kong is full of business and trade',
  'san-francisco': 'San Francisco is the place for tech and staying safe online',
};

/** Narwhal's suggestion: which city fits the way you played. */
export function suggestCity(s: LifeState): { city: string; why: string } {
  const top = (Object.entries(s.tags) as [Tag, number][]).sort((a, b) => b[1] - a[1])[0];
  const city = top ? CITY_FOR[top[0]] : 'singapore';
  return { city, why: CITY_WHY[city] };
}

export const newRng = (seed: number) => makeRng(seed);
