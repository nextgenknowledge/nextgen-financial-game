/**
 * Money Mystery Rooms (Library): an escape room of real-looking documents. Each room is one
 * document; tap the lines that are really wrong to unlock the door. One line in every room looks
 * suspicious but is perfectly normal (the red herring): tapping it costs time. Documents are
 * generated fresh every run. Pure model (tests/sims/mysteryRooms.test.ts); the screen is
 * src/activities/kinds/games/MysteryRooms.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const ROOMS = 5;
export const TOTAL_SECONDS = 180;
export const WRONG_PENALTY = 8;
/** Entry: three rooms and a small penalty. Advanced: a tighter clock, and you aren't told how many problems a page has. */
export const LEVELS: Record<Difficulty, { rooms: number; seconds: number; penalty: number }> = {
  entry: { rooms: 3, seconds: 170, penalty: 4 },
  advanced: { rooms: ROOMS, seconds: 160, penalty: 12 },
};

export interface DocLine {
  id: string;
  text: string;
  amount?: number;
  /** A real problem: finding it unlocks part of the door. */
  issue?: { why: string; cost: number };
  /** The red herring: looks odd, is fine. */
  herring?: string;
}

export interface Room {
  kind: 'statement' | 'paystub' | 'lease' | 'phone' | 'receipt';
  icon: string;
  title: string;
  brief: string;
  lines: DocLine[];
}

const pick = <T,>(rng: Rng, a: T[]) => a[Math.floor(rng.next() * a.length)];
const money = (v: number) => `$${v.toFixed(2)}`;

function statement(rng: Rng): Room {
  const merchants = ['GreenLeaf Grocers', 'Metro Transit', 'Corner Café', 'BookNook', 'FitZone Gym', 'Harbor Pharmacy', 'StreamBox'];
  const lines: DocLine[] = [];
  const dup = pick(rng, merchants.slice(0, 4));
  const dupAmt = Math.round((20 + rng.next() * 60) * 100) / 100;
  const day = 3 + Math.floor(rng.next() * 10);
  lines.push({ id: 's1', text: `Jun ${day}  ${dup}`, amount: -dupAmt });
  lines.push({ id: 's2', text: `Jun ${day}  ${dup}`, amount: -dupAmt, issue: { why: 'The same charge, same day, same amount, twice: a duplicate. Ask the bank to reverse it.', cost: dupAmt } });
  const rent = 600 + Math.round(rng.next() * 300);
  lines.push({ id: 's3', text: 'Jun 1  RENT: MAPLE COURT APTS', amount: -rent, herring: 'Big, but it\'s your rent, paid on the 1st like every month.' });
  lines.push({ id: 's4', text: 'Jun 15  PAYROLL DEPOSIT', amount: 900 + Math.round(rng.next() * 400) });
  const sub = pick(rng, ['StreamBox', 'CloudVault', 'FitZone Gym']);
  const subAmt = pick(rng, [12.99, 9.99, 24.99]);
  lines.push({ id: 's5', text: `Jun 18  ${sub.toUpperCase()} MONTHLY (cancelled in May)`, amount: -subAmt, issue: { why: 'You cancelled this in May, but it still charged you. Dispute it.', cost: subAmt } });
  lines.push({ id: 's6', text: `Jun 20  ${pick(rng, merchants)}`, amount: -Math.round((8 + rng.next() * 30) * 100) / 100 });
  lines.push({ id: 's7', text: 'Jun 22  OVERDRAFT FEE', amount: -35, issue: { why: 'A $35 fee for going below $0. Turn on low-balance alerts or link savings to avoid it.', cost: 35 } });
  lines.push({ id: 's8', text: 'Jun 30  INTEREST PAID', amount: 0.42 });
  return { kind: 'statement', icon: '🏦', title: 'Bank statement: June', brief: 'Something here is costing you money you shouldn\'t lose.', lines: shuffleBody(rng, lines) };
}

function paystub(rng: Rng): Room {
  const rate = pick(rng, [12, 13.5, 15, 16]);
  const hours = pick(rng, [32, 36, 40]);
  const shown = hours - pick(rng, [4, 6, 8]);
  const gross = rate * shown;
  const lines: DocLine[] = [
    { id: 'p1', text: `Hours worked (your timesheet: ${hours})`, amount: shown, issue: { why: `The stub pays ${shown} hours, but you worked ${hours}. That's ${money(rate * (hours - shown))} short.`, cost: rate * (hours - shown) } },
    { id: 'p2', text: `Hourly rate`, amount: rate },
    { id: 'p3', text: 'Gross pay', amount: gross },
    { id: 'p4', text: 'Social Security (6.2%)', amount: -Math.round(gross * 0.062 * 100) / 100, herring: 'Social Security is taken from every paycheck: 6.2% is correct.' },
    { id: 'p5', text: 'Medicare (1.45%)', amount: -Math.round(gross * 0.0145 * 100) / 100 },
    { id: 'p6', text: 'Uniform rental (you own your uniform)', amount: -25, issue: { why: 'You own your uniform, so this $25 deduction shouldn\'t be there.', cost: 25 } },
    { id: 'p7', text: 'Federal income tax withheld', amount: -Math.round(gross * 0.06 * 100) / 100 },
  ];
  return { kind: 'paystub', icon: '🧾', title: 'Pay stub: week 23', brief: 'Your take-home pay looks low. Find out why.', lines: shuffleBody(rng, lines) };
}

function lease(rng: Rng): Room {
  const rent = 800 + Math.round(rng.next() * 400);
  const lines: DocLine[] = [
    { id: 'l1', text: `Monthly rent: $${rent}, due on the 1st` },
    { id: 'l2', text: `Security deposit: $${rent}, returned within 30 days of moving out`, herring: 'A deposit of one month\'s rent is normal, and you get it back if the place is left in good shape.' },
    { id: 'l3', text: 'This lease renews automatically for 12 months unless cancelled 90 days before it ends', issue: { why: 'Automatic renewal with a 90-day notice window can lock you in for another year. Put the date in your calendar.', cost: rent * 2 } },
    { id: 'l4', text: 'Late fee: $25 if rent is more than 5 days late' },
    { id: 'l5', text: 'Tenant pays for all repairs, including the heating and plumbing', issue: { why: 'Major repairs like heating and plumbing are normally the landlord\'s job. This could cost you thousands.', cost: 1200 } },
    { id: 'l6', text: 'No pets without written permission' },
    { id: 'l7', text: `Breaking the lease early costs ${pick(rng, [3, 4])} months' rent`, issue: { why: 'An early-exit fee of several months\' rent is steep. One or two months is more usual, and worth negotiating.', cost: rent * 3 } },
  ];
  return { kind: 'lease', icon: '📜', title: 'Apartment lease', brief: 'Three clauses here could cost you a lot. Find them before you sign.', lines: shuffleBody(rng, lines) };
}

function phone(rng: Rng): Room {
  const plan = pick(rng, [35, 40, 45]);
  const lines: DocLine[] = [
    { id: 'f1', text: 'Unlimited plan', amount: plan },
    { id: 'f2', text: 'Promo discount (ended last month)', amount: 0, issue: { why: `Your promo ended, so the bill jumped by $15. Call and ask for a new deal, or switch.`, cost: 15 * 12 } },
    { id: 'f3', text: 'International roaming: 2.1 GB (you never left the country)', amount: 63, issue: { why: '$63 of roaming you didn\'t use. Dispute it with the carrier.', cost: 63 } },
    { id: 'f4', text: 'Taxes and regulatory fees', amount: Math.round(plan * 0.12 * 100) / 100, herring: 'Taxes and government fees appear on every phone bill. Annoying, but normal.' },
    { id: 'f5', text: 'Phone payment 14 of 24', amount: 30 },
    { id: 'f6', text: 'Premium ringtone club (3 months)', amount: 9.99, issue: { why: 'A paid add-on you never asked for (a "cramming" charge). Have it removed and refunded.', cost: 29.97 } },
  ];
  return { kind: 'phone', icon: '📱', title: 'Phone bill: July', brief: 'This month\'s bill is $100 higher than usual.', lines: shuffleBody(rng, lines) };
}

function receipt(rng: Rng): Room {
  const items: [string, number][] = [
    ['Milk 1 gal', 3.49],
    ['Bread', 2.99],
    ['Apples 3 lb', 4.29],
    ['Pasta', 1.79],
    ['Eggs (dozen)', 3.89],
    ['Rice 5 lb', 6.49],
  ];
  const chosen = rng.shuffle([...items]).slice(0, 5);
  const lines: DocLine[] = chosen.map(([n, p], i) => ({ id: `r${i}`, text: n, amount: p }));
  const twice = chosen[Math.floor(rng.next() * chosen.length)];
  lines.push({ id: 'rx', text: `${twice[0]} (you bought one)`, amount: twice[1], issue: { why: 'Scanned twice. Check receipts at the till: it happens more than you\'d think.', cost: twice[1] } });
  const shelf = pick(rng, [4.99, 5.49]);
  lines.push({ id: 'ry', text: `Cereal (shelf tag said $${(shelf - 1.5).toFixed(2)})`, amount: shelf, issue: { why: 'Rang up above the shelf price. Most stores must honour the tag.', cost: 1.5 } });
  lines.push({ id: 'rz', text: 'Bag fee', amount: 0.1, herring: 'Many places charge a small fee for bags. That one is fine.' });
  return { kind: 'receipt', icon: '🛒', title: 'Grocery receipt', brief: 'The total looks a little high.', lines: shuffleBody(rng, lines) };
}

function shuffleBody(rng: Rng, lines: DocLine[]): DocLine[] {
  return rng.shuffle([...lines]);
}

const MAKERS = [statement, paystub, lease, phone, receipt];

/** Five rooms in a fresh order with fresh numbers. */
export function makeRooms(rng: Rng): Room[] {
  return rng.shuffle([...MAKERS]).slice(0, ROOMS).map((m) => m(rng));
}

export interface MysteryState {
  level: { rooms: number; seconds: number; penalty: number };
  room: number;
  rooms: Room[];
  found: Set<string>;
  wrong: Set<string>;
  timeLeft: number;
  saved: number;
  herringsTapped: number;
  lost: null | { cause: string };
}

export function newMystery(rng: Rng, difficulty?: Difficulty): MysteryState {
  const level = difficulty ? LEVELS[difficulty] : { rooms: ROOMS, seconds: TOTAL_SECONDS, penalty: WRONG_PENALTY };
  return { level, room: 0, rooms: makeRooms(rng).slice(0, level.rooms), found: new Set(), wrong: new Set(), timeLeft: level.seconds, saved: 0, herringsTapped: 0, lost: null };
}

export const issuesIn = (r: Room) => r.lines.filter((l) => l.issue);

/** Tap a line. Returns what happened. */
export function tap(s: MysteryState, line: DocLine): 'found' | 'herring' | 'normal' | 'already' {
  if (s.found.has(line.id) || s.wrong.has(line.id)) return 'already';
  if (line.issue) {
    s.found.add(line.id);
    s.saved += line.issue.cost;
    return 'found';
  }
  s.wrong.add(line.id);
  s.timeLeft = Math.max(0, s.timeLeft - s.level.penalty);
  if (line.herring) s.herringsTapped++;
  return line.herring ? 'herring' : 'normal';
}

/** True once every problem in the current room is found. */
export function roomSolved(s: MysteryState): boolean {
  return issuesIn(s.rooms[s.room]).every((l) => s.found.has(l.id));
}

export function nextRoom(s: MysteryState) {
  s.room++;
}

export function timeUp(s: MysteryState) {
  if (s.lost) return;
  const r = s.rooms[s.room];
  const missed = r ? issuesIn(r).find((l) => !s.found.has(l.id)) : undefined;
  s.lost = { cause: `Time ran out in room ${s.room + 1} (${r?.title ?? ''}).${missed ? ` You hadn't spotted "${missed.text}": ${missed.issue!.why}` : ''}` };
}

/** 0..100: rooms escaped, with a bonus for time to spare. */
export function mysteryScore(s: MysteryState): number {
  const rooms = s.room / s.level.rooms;
  const spare = s.room >= s.level.rooms ? s.timeLeft / s.level.seconds : 0;
  return Math.round(Math.max(0, Math.min(100, rooms * 80 + spare * 40 - s.herringsTapped * 3)));
}

export function takeaway(s: MysteryState): string {
  const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
  return `The problems you caught could have cost you ${usd(s.saved)}. Reading every statement, pay stub and contract line by line is one of the easiest ways to keep your own money.`;
}
