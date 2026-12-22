/**
 * Shift Games (Job Center): one work week. Each morning pick a job for the day: barista (hourly pay
 * plus tips that follow how well you do), hospital aide (steady, higher pay) or trainee coder (the
 * lowest pay until you pass the promotion test, then the highest). Each shift is a fast reflex game:
 * match the drink order, see the most urgent patient first, or close the right bracket in the code.
 * Day 3 brings a promotion test in the job you've worked most; day 4 offers a double shift, paid at
 * 1.5x because it goes past 40 hours (but you're tired the next day). On Friday the paycheck pinata
 * shows gross pay, then the taxes come out one by one. Entry is four days with slower tasks and no
 * double shift. Advanced adds a 401(k) with an employer match, and bills due on Friday. Pure model (tests/sims/shiftGames.test.ts);
 * the screen is src/activities/kinds/games/ShiftGames.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const DAYS = 5;
export const SHIFT_HOURS = 8;
export const SHIFT_SECONDS = 18;
export const TASK_TIME = 2.4;
export const TIRED = 0.8;
export const TEST_SPEED = 0.85;
export const OVERTIME = 1.5;
export const PASS = 0.7;
export const SENT_HOME = 0.4;
export const PROMO_DAY = 3;
export const DOUBLE_DAY = 4;

export type JobId = 'barista' | 'aide' | 'coder';
export const JOBS: { id: JobId; name: string; icon: string; rate: number; raise: number; tips: number; what: string }[] = [
  { id: 'barista', name: 'Barista', icon: '☕', rate: 16.5, raise: 18.5, tips: 45, what: 'Tips follow how fast and right you are.' },
  { id: 'aide', name: 'Hospital aide', icon: '🩺', rate: 19, raise: 21, tips: 0, what: 'Steady pay, no tips.' },
  { id: 'coder', name: 'Trainee coder', icon: '💻', rate: 15, raise: 28, tips: 0, what: 'Low pay while training. Pass the promotion test for a big raise.' },
];
export const job = (id: JobId) => JOBS.find((j) => j.id === id)!;

/** Paycheck deductions (simplified, for a single filer in California). */
export interface Tax {
  name: string;
  rate: number;
  /** Income taxes skip money paid into a 401(k); payroll taxes do not. */
  income?: boolean;
}
export const TAXES: Tax[] = [
  { name: 'Federal income tax', rate: 0.1, income: true },
  { name: 'Social Security', rate: 0.062 },
  { name: 'Medicare', rate: 0.0145 },
  { name: 'California income tax', rate: 0.02, income: true },
  { name: 'State disability insurance', rate: 0.011 },
];
/** Entry folds the same taxes into three. */
export const EASY_TAXES: Tax[] = [
  { name: 'Income tax', rate: 0.1, income: true },
  { name: 'Social Security and Medicare', rate: 0.0765 },
  { name: 'State taxes', rate: 0.031 },
];
/** Advanced: how much of your pay to put in a 401(k). The employer matches it up to MATCH. */
export const PLANS = [0, 0.03, 0.05, 0.1];
export const MATCH = 0.05;
/** Advanced: rent and bills due on Friday, and the fee if take-home pay does not cover them. */
export const BILLS = 820;
export const SHORT_FEE = 35;
export const TAX_TOTAL = TAXES.reduce((a, t) => a + t.rate, 0);

export interface Task {
  prompt: string;
  sub?: string;
  options: { label: string; icon?: string }[];
  answer: number;
}

const DRINKS = [
  { label: 'Hot coffee', icon: '☕' },
  { label: 'Green tea', icon: '🍵' },
  { label: 'Iced smoothie', icon: '🥤' },
  { label: 'Glass of milk', icon: '🥛' },
  { label: 'Hot chocolate', icon: '🍫' },
];
const PATIENTS: string[][] = [
  ['Sore throat', 'Paper cut', 'Needs a prescription refill', 'Mild headache', 'Stubbed toe'],
  ['High fever', 'Broken wrist', 'Bad allergic rash', 'Twisted knee'],
  ['Chest pain and sweating', 'Struggling to breathe', 'Deep cut, bleeding a lot'],
];
const CODE = ['total = sum(prices', 'if (items', 'show(list[0', 'scores = {"ana": [9', 'print(names[i', 'save({ id: 7', 'if (cart.size() > (limit'];
const CLOSERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

export function makeTask(id: JobId, rng: Rng): Task {
  if (id === 'barista') {
    const opts = rng.shuffle([...DRINKS]).slice(0, 3);
    const answer = rng.int(0, 2);
    return { prompt: `Order up: ${opts[answer].label}!`, options: opts, answer };
  }
  if (id === 'aide') {
    const ps = [rng.pick(PATIENTS[0]), rng.pick(PATIENTS[1]), rng.pick(PATIENTS[2])];
    const order = rng.shuffle([0, 1, 2]);
    return { prompt: 'Who needs to be seen first?', options: order.map((k) => ({ label: ps[k] })), answer: order.indexOf(2) };
  }
  const line = rng.pick(CODE);
  const open = [...line].filter((c) => c in CLOSERS || Object.values(CLOSERS).includes(c));
  const stack: string[] = [];
  for (const c of open) {
    if (c in CLOSERS) stack.push(c);
    else stack.pop();
  }
  const need = CLOSERS[stack[stack.length - 1]];
  const opts = rng.shuffle([')', ']', '}']);
  return { prompt: 'Close the last open bracket', sub: line, options: opts.map((o) => ({ label: o })), answer: opts.indexOf(need) };
}

export interface Shift {
  job: JobId;
  kind: 'normal' | 'test' | 'double';
  hours: number;
  rate: number;
  right: number;
  wrong: number;
  perf: number;
  sentHome: boolean;
  pay: number;
  tips: number;
}

export interface ShiftState {
  day: number;
  phase: 'benefits' | 'board' | 'shift' | 'double-offer' | 'payday' | 'done';
  t: number;
  job: JobId;
  kind: Shift['kind'];
  task: Task | null;
  age: number;
  right: number;
  wrong: number;
  speed: number;
  tired: boolean;
  promoted: JobId | null;
  promoFailed: boolean;
  doubleTaken: boolean | null;
  worked: Record<JobId, number>;
  shifts: Shift[];
  hoursWeek: number;
  knocked: number;
  level: Difficulty | null;
  days: number;
  shiftSeconds: number;
  taskTime: number;
  /** Share of pay going into the 401(k). */
  plan: number;
}

export function newShifts(level: Difficulty | null = null): ShiftState {
  const easy = level === 'entry';
  return { level, days: easy ? 4 : DAYS, shiftSeconds: easy ? 14 : level ? 15 : SHIFT_SECONDS, taskTime: easy ? 4.5 : TASK_TIME, plan: 0, day: 1, phase: level === 'advanced' ? 'benefits' : 'board', t: 0, job: 'barista', kind: 'normal', task: null, age: 0, right: 0, wrong: 0, speed: 1, tired: false, promoted: null, promoFailed: false, doubleTaken: null, worked: { barista: 0, aide: 0, coder: 0 }, shifts: [], hoursWeek: 0, knocked: 0 };
}

export const rate = (s: ShiftState, id: JobId) => (s.promoted === id ? job(id).raise : job(id).rate);
/** The job the promotion test is for: the one you've worked most (coder if tied, for the stretch). */
export function testJob(s: ShiftState): JobId {
  const order: JobId[] = ['coder', 'aide', 'barista'];
  return order.reduce((best, id) => (s.worked[id] > s.worked[best] ? id : best), order[0]);
}
export const isTestDay = (s: ShiftState) => s.day === PROMO_DAY && s.promoted === null && !s.promoFailed;

/** Advanced: sign up for the 401(k) before the first shift. */
export function choosePlan(s: ShiftState, share: number) {
  if (s.phase !== 'benefits') return;
  s.plan = share;
  s.phase = 'board';
}

/** Start today's shift in a job (on test day, the test job runs as the promotion test). */
export function startShift(s: ShiftState, id: JobId, rng: Rng) {
  if (s.phase !== 'board') return;
  s.job = id;
  s.kind = isTestDay(s) && id === testJob(s) ? 'test' : 'normal';
  begin(s, rng);
}
function begin(s: ShiftState, rng: Rng) {
  s.phase = 'shift';
  s.t = 0;
  s.right = 0;
  s.wrong = 0;
  s.speed = (s.kind === 'test' && s.level !== 'entry' ? TEST_SPEED : 1) * (s.tired || s.kind === 'double' ? TIRED : 1);
  s.task = makeTask(s.job, rng);
  s.age = 0;
}

export function answer(s: ShiftState, i: number, rng: Rng): boolean | null {
  if (s.phase !== 'shift' || !s.task) return null;
  const ok = i === s.task.answer;
  if (ok) s.right++;
  else s.wrong++;
  s.task = makeTask(s.job, rng);
  s.age = 0;
  return ok;
}

export type ShiftEvent = { kind: 'timeout' } | { kind: 'end'; shift: Shift } | { kind: 'promoted'; job: JobId } | { kind: 'failed'; job: JobId } | { kind: 'double' } | { kind: 'payday' };

export function tick(s: ShiftState, dt: number, rng: Rng): ShiftEvent[] {
  const ev: ShiftEvent[] = [];
  if (s.phase !== 'shift') return ev;
  s.t += dt;
  s.age += dt;
  if (s.age >= s.taskTime * s.speed) {
    s.wrong++;
    s.task = makeTask(s.job, rng);
    s.age = 0;
    ev.push({ kind: 'timeout' });
  }
  if (s.t >= s.shiftSeconds) endShift(s, ev);
  return ev;
}

function endShift(s: ShiftState, ev: ShiftEvent[]) {
  const j = job(s.job);
  const total = s.right + s.wrong;
  const perf = total ? s.right / total : 0;
  const sentHome = perf < (s.level === 'entry' ? 0.5 : SENT_HOME);
  const hours = sentHome ? 3 : SHIFT_HOURS;
  const overtime = s.kind === 'double';
  const r = rate(s, s.job) * (overtime ? OVERTIME : 1);
  const tips = Math.round(j.tips * perf * (sentHome ? 0.5 : 1));
  const pay = Math.round(r * hours * 100) / 100;
  const shift: Shift = { job: s.job, kind: s.kind, hours, rate: r, right: s.right, wrong: s.wrong, perf, sentHome, pay, tips };
  s.shifts.push(shift);
  s.hoursWeek += hours;
  s.worked[s.job]++;
  s.task = null;
  ev.push({ kind: 'end', shift });
  if (s.kind === 'test') {
    if (perf >= PASS) {
      s.promoted = s.job;
      ev.push({ kind: 'promoted', job: s.job });
    } else {
      s.promoFailed = true;
      ev.push({ kind: 'failed', job: s.job });
    }
  }
  if (s.kind === 'double') {
    s.tired = true;
    nextDay(s, ev);
  } else if (s.day === DOUBLE_DAY && s.doubleTaken === null && s.level !== 'entry') {
    s.phase = 'double-offer';
    ev.push({ kind: 'double' });
  } else {
    s.tired = false;
    nextDay(s, ev);
  }
}

function nextDay(s: ShiftState, ev: ShiftEvent[]) {
  s.day++;
  if (s.day > s.days) {
    s.phase = 'payday';
    ev.push({ kind: 'payday' });
  } else s.phase = 'board';
}

export function decideDouble(s: ShiftState, take: boolean, rng: Rng) {
  if (s.phase !== 'double-offer') return;
  s.doubleTaken = take;
  if (take) {
    s.kind = 'double';
    begin(s, rng);
  } else {
    const ev: ShiftEvent[] = [];
    nextDay(s, ev);
  }
}

export const gross = (s: ShiftState) => Math.round(s.shifts.reduce((a, x) => a + x.pay + x.tips, 0) * 100) / 100;
export const taxesFor = (s: ShiftState) => (s.level === 'entry' ? EASY_TAXES : TAXES);
const cents = (v: number) => Math.round(v * 100) / 100;
/** What you put in the 401(k), and what the employer adds. */
export const saved401k = (s: ShiftState) => cents(gross(s) * s.plan);
export const matched = (s: ShiftState) => cents(gross(s) * Math.min(s.plan, MATCH));
export const taxLines = (s: ShiftState) => taxesFor(s).map((t) => ({ name: t.name, amount: cents((gross(s) - (t.income ? saved401k(s) : 0)) * t.rate) }));
export const netPay = (s: ShiftState) => cents(gross(s) - saved401k(s) - taxLines(s).reduce((a, t) => a + t.amount, 0));
export const shortFee = (s: ShiftState) => (s.level === 'advanced' && netPay(s) < BILLS ? SHORT_FEE : 0);
/** Everything the week was worth: take-home pay plus what went into retirement. */
export const packageValue = (s: ShiftState) => cents(netPay(s) + saved401k(s) + matched(s) - shortFee(s));
/** Knock one tax chunk off the pinata. */
export function knock(s: ShiftState): boolean {
  if (s.phase !== 'payday') return false;
  const n = taxesFor(s).length;
  if (s.knocked < n) s.knocked++;
  if (s.knocked >= n) s.phase = 'done';
  return true;
}
export const finished = (s: ShiftState) => s.phase === 'done';
export const TARGET = 860;
export const TARGETS = { entry: 540, advanced: 1130 };

export function shiftScore(s: ShiftState): number {
  return Math.round(Math.max(0, Math.min(100, (packageValue(s) / (s.level ? TARGETS[s.level] : TARGET)) * 100)));
}

const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function lossCause(s: ShiftState): string | undefined {
  if (shiftScore(s) >= 45) return undefined;
  const home = s.shifts.filter((x) => x.sentHome).length;
  if (home) return `You were sent home early from ${home} shift${home > 1 ? 's' : ''} for getting too many tasks wrong, and only paid for the 3 hours you worked. Steady and right beats fast and wrong.`;
  if (s.promoFailed) return `You didn't pass the promotion test, so you stayed on ${usd(job(testJob(s)).rate)} an hour instead of ${usd(job(testJob(s)).raise)}.`;
  return `Your take-home pay was ${usd(netPay(s))} for the week. Higher-paying work, a raise and overtime all add up.`;
}

export function takeaway(s: ShiftState): string {
  const g = gross(s);
  const n = netPay(s);
  if (s.level === 'advanced' && s.plan < MATCH) return `Your employer would have matched up to ${usd(g * MATCH)} of 401(k) savings this week and you collected ${usd(matched(s))}. A match is part of your pay, and turning it down is a pay cut. Your take-home was ${usd(n)} of ${usd(g)} gross.`;
  if (s.level === 'advanced') return `You put ${usd(saved401k(s))} in your 401(k) and your employer added ${usd(matched(s))}. Because that money skips income tax for now, saving ${usd(saved401k(s))} cut your take-home pay by only ${usd(saved401k(s) * (1 - TAXES.filter((t) => t.income).reduce((a, t) => a + t.rate, 0)))}.${shortFee(s) ? ` But ${usd(n)} did not cover ${usd(BILLS)} of bills, which cost a ${usd(SHORT_FEE)} fee.` : ''}`;
  return `You earned ${usd(g)} for ${s.hoursWeek} hours, but ${usd(g - n)} (${Math.round(TAX_TOTAL * 100)}%) came out in taxes before it reached you: your take-home pay was ${usd(n)}.${s.doubleTaken ? ' The double shift paid time and a half because it went past 40 hours.' : ''}`;
}
