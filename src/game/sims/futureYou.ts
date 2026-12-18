/**
 * Future You (Retirement Tower): ride the elevator from 16 to 65 in a couple of minutes. At 16, 17
 * and 18 a summer job pays $2,000: put it in a Roth IRA or spend it. From 22 you work, and a dial
 * sets how much of each paycheck goes into your 401(k); your employer matches half of the first 6%.
 * Saving more leaves less to live on, so a Life meter drains if you squeeze too hard, and running it
 * to empty burns you out: you take unpaid time off and live on early withdrawals. Raises, a job change (roll the account over
 * or cash it out), a market crash (keep going or stop) and a big want all ask for a call. A twin who
 * only starts saving at 32 rides the other shaft. At the top you meet Future You. Pure model
 * (tests/sims/futureYou.test.ts); the screen is src/activities/kinds/games/FutureYou.tsx.
 */
import type { Rng } from '../rng';

export const START_AGE = 16;
export const WORK_AGE = 22;
export const END_AGE = 65;
export const YEAR_SECONDS = 2.6;
export const SUMMER_JOB = 2000;
export const START_SALARY = 34_000;
export const RAISE = 0.03;
export const MATCH = 0.5;
export const MATCH_CAP = 0.06;
export const RETURN = 0.07;
export const TWIN_START = 32;
export const TWIN_RATE = 0.1;
export const RATES = [0, 0.03, 0.06, 0.1, 0.15, 0.2];
export const CASH_OUT_KEEP = 0.68;

export type Choice = 'roth' | 'raise' | 'job' | 'crash' | 'want' | 'fund';
export interface Ask {
  kind: Choice;
  title: string;
  text: string;
  yes: string;
  no: string;
}

export interface FutureState {
  age: number;
  t: number;
  balance: number;
  twin: number;
  rateIx: number;
  life: number;
  burnout: number;
  burnouts: number;
  salary: number;
  contributed: number;
  matched: number;
  missedMatch: number;
  roth: number;
  spentSummers: number;
  cashedOut: number;
  stoppedInCrash: number;
  pending: Ask | null;
  crashAge: number;
  wantAge: number;
  returns: number[];
  log: { age: number; you: number; twin: number }[];
  done: boolean;
  /** Fund fees (unlocked at the Storm Desk): at WORK_AGE you pick the 401(k)'s fund, and its yearly fee. */
  fees: boolean;
  fee: number;
  feesPaid: number;
}
export const PLAN_FEE = 0.01;
export const INDEX_FEE = 0.0005;

export function newFuture(rng: Rng, opts: { fees?: boolean } = {}): FutureState {
  const crashAge = rng.int(36, 50);
  const returns: number[] = [];
  for (let a = START_AGE; a < END_AGE; a++) {
    if (a === crashAge) returns.push(-0.32);
    else if (a === crashAge + 1) returns.push(0.22);
    else returns.push(RETURN + 0.008 + rng.range(-0.07, 0.07));
  }
  return { age: START_AGE, t: 0, balance: 0, twin: 0, rateIx: 2, life: 70, burnout: 0, burnouts: 0, salary: START_SALARY, contributed: 0, matched: 0, missedMatch: 0, roth: 0, spentSummers: 0, cashedOut: 0, stoppedInCrash: 0, pending: summerAsk(START_AGE), crashAge, wantAge: rng.int(27, 34), returns, log: [], done: false, fees: !!opts.fees, fee: 0, feesPaid: 0 };
}

function summerAsk(age: number): Ask {
  return { kind: 'roth', title: `Age ${age}: summer job`, text: `You earned $${SUMMER_JOB.toLocaleString('en-US')} this summer. Put it in a Roth IRA, where it can grow tax-free until you retire, or spend it?`, yes: 'Put it in the Roth IRA', no: 'Spend it' };
}

export const rate = (s: FutureState) => (s.burnout > 0 ? 0 : RATES[s.rateIx]);
export const matchFor = (s: FutureState, r = rate(s)) => Math.min(r, MATCH_CAP) * MATCH;
/** How the Life meter moves in a year at this saving rate: squeeze too hard and it drains. */
export const lifeDelta = (r: number) => 10 - r * 100 * 1.15;

export function setRate(s: FutureState, ix: number) {
  if (s.done || s.burnout > 0) return;
  s.rateIx = Math.max(0, Math.min(RATES.length - 1, ix));
}

export function decide(s: FutureState, yes: boolean) {
  const p = s.pending;
  if (!p) return;
  s.pending = null;
  if (p.kind === 'roth') {
    if (yes) {
      s.balance += SUMMER_JOB;
      s.roth += SUMMER_JOB;
      s.contributed += SUMMER_JOB;
    } else {
      s.spentSummers++;
      s.life = Math.min(100, s.life + 8);
    }
  } else if (p.kind === 'raise') {
    if (yes) s.rateIx = Math.min(RATES.length - 1, s.rateIx + 1);
    else s.life = Math.min(100, s.life + 6);
  } else if (p.kind === 'job') {
    if (!yes) {
      s.cashedOut = s.balance;
      s.balance = 0;
      s.life = Math.min(100, s.life + 15);
    }
  } else if (p.kind === 'fund') {
    s.fee = yes ? INDEX_FEE : PLAN_FEE;
  } else if (p.kind === 'crash') {
    if (!yes) s.stoppedInCrash = 3;
  } else if (p.kind === 'want') {
    if (yes) {
      s.balance = Math.max(0, s.balance - 15_000 / CASH_OUT_KEEP);
      s.cashedOut += 15_000 / CASH_OUT_KEEP;
      s.life = Math.min(100, s.life + 20);
    }
  }
}

export type FutureEvent = { kind: 'year'; age: number } | { kind: 'ask'; ask: Ask } | { kind: 'burnout' } | { kind: 'crash' } | { kind: 'done' };

export function tick(s: FutureState, dt: number): FutureEvent[] {
  const ev: FutureEvent[] = [];
  if (s.done || s.pending) return ev;
  s.t += dt;
  if (s.t >= YEAR_SECONDS) {
    s.t = 0;
    endYear(s, ev);
  }
  return ev;
}

function endYear(s: FutureState, ev: FutureEvent[]) {
  const a = s.age;
  const ret = s.returns[a - START_AGE];
  // This year's saving, the match, then the market
  if (a >= WORK_AGE) {
    const saving = s.stoppedInCrash > 0 ? 0 : rate(s);
    const put = s.salary * saving;
    const match = s.salary * matchFor(s, saving);
    s.balance += put + match;
    s.contributed += put;
    s.matched += match;
    s.missedMatch += s.salary * (MATCH_CAP * MATCH - matchFor(s, saving));
    if (s.burnout > 0) {
      // Burned out: you take unpaid time off and live on early withdrawals (penalty and tax)
      const draw = Math.min(s.balance, (s.salary * 0.25) / CASH_OUT_KEEP);
      s.balance -= draw;
      s.cashedOut += draw;
      s.burnout--;
      s.life = Math.min(100, s.life + 20);
    } else s.life = Math.max(0, Math.min(100, s.life + lifeDelta(saving)));
    if (s.stoppedInCrash > 0) s.stoppedInCrash--;
    s.salary = Math.round(s.salary * (1 + RAISE));
    if (a >= TWIN_START) s.twin = s.twin * (1 + ret) + s.salary * (TWIN_RATE + Math.min(TWIN_RATE, MATCH_CAP) * MATCH);
    else if (a >= WORK_AGE) s.twin = s.twin * (1 + ret);
  }
  // The fund's fee comes off the whole balance every year, in good years and bad
  const fee = Math.max(0, s.balance * (1 + ret)) * s.fee;
  s.feesPaid += fee;
  s.balance = Math.max(0, s.balance * (1 + ret) - fee);
  if (a >= TWIN_START) s.twin = Math.max(0, s.twin);
  s.log.push({ age: a + 1, you: Math.round(s.balance), twin: Math.round(s.twin) });
  s.age++;
  if (s.age >= END_AGE) {
    s.done = true;
    ev.push({ kind: 'done' });
    return;
  }
  ev.push({ kind: 'year', age: s.age });
  if (s.life <= 0 && s.burnout === 0) {
    s.burnout = 2;
    s.burnouts++;
    s.rateIx = Math.max(0, s.rateIx - 2);
    ev.push({ kind: 'burnout' });
  }
  if (ret < 0) ev.push({ kind: 'crash' });
  const ask = askFor(s, ret < 0);
  if (ask) {
    s.pending = ask;
    ev.push({ kind: 'ask', ask });
  }
}

function askFor(s: FutureState, crashed: boolean): Ask | null {
  const a = s.age;
  if (a <= 18) return summerAsk(a);
  if (s.fees && a === WORK_AGE) return { kind: 'fund', title: `Age ${a}: pick your 401(k) fund`, text: `Your plan puts you in a managed fund that charges ${PLAN_FEE * 100}% of your balance a year. There is also an index fund that tracks the whole market for ${INDEX_FEE * 100}%. Which one?`, yes: `Index fund, ${INDEX_FEE * 100}%`, no: `Managed fund, ${PLAN_FEE * 100}%` };
  if (crashed && s.balance > 0) return { kind: 'crash', title: `Age ${a}: market crash`, text: `The market fell 32% this year. Keep saving into your 401(k) at the lower prices, or stop for three years until things calm down?`, yes: 'Keep saving', no: 'Stop for 3 years' };
  if (a === 26 || a === 38 || a === 50) return { kind: 'raise', title: `Age ${a}: promotion`, text: `You got a raise. Turn your saving dial up a notch, or enjoy the extra money now?`, yes: 'Save more', no: 'Enjoy it' };
  if (a === 31 && s.balance > 0) return { kind: 'job', title: `Age ${a}: new job`, text: `You're changing jobs. Roll your $${Math.round(s.balance).toLocaleString('en-US')} 401(k) into an IRA, or cash it out? Cashing out costs a 10% penalty plus income tax.`, yes: 'Roll it over', no: 'Cash it out' };
  if (a === s.wantAge && s.balance > 20_000) return { kind: 'want', title: `Age ${a}: dream trip`, text: `Friends are going on a $15,000 trip. You could take it out of your 401(k), but after the penalty and tax you'd need to withdraw about $22,000.`, yes: 'Withdraw and go', no: 'Skip it' };
  return null;
}

export const finished = (s: FutureState) => s.done;

export const ENDINGS: { min: number; title: string; icon: string; text: string }[] = [
  { min: 2_000_000, title: 'Free at 55', icon: '⛵', text: 'Future You stopped working at 55 and sails around the world.' },
  { min: 1_300_000, title: 'Free to travel', icon: '✈', text: 'Future You retires at 65 with a house, hobbies and trips every year.' },
  { min: 700_000, title: 'Comfortable', icon: '🏠', text: 'Future You retires at 65 in a paid-off home, on a careful budget.' },
  { min: 300_000, title: 'Still working', icon: '💼', text: 'Future You is still working part time at 70 to pay the bills.' },
  { min: 0, title: 'Worried', icon: '⚠', text: 'Future You lives on Social Security alone and worries about every bill.' },
];
export const ending = (s: FutureState) => ENDINGS.find((e) => s.balance >= e.min)!;
export const TARGET = 1_900_000;

export function futureScore(s: FutureState): number {
  return Math.round(Math.max(0, Math.min(100, (s.balance / TARGET) * 100)));
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export function lossCause(s: FutureState): string | undefined {
  if (futureScore(s) >= 45) return undefined;
  if (s.burnouts) return `You squeezed so hard that you burned out ${s.burnouts} time${s.burnouts > 1 ? 's' : ''}, then lived on early withdrawals. A saving rate you can keep up beats one you can't.`;
  if (s.cashedOut > s.balance * 0.2 && s.cashedOut > 10_000) return `You took ${usd(s.cashedOut)} out of your retirement account early. Besides the penalty and tax, that money lost decades of growth.`;
  if (s.missedMatch > 20_000) return `Saving under 6% left ${usd(s.missedMatch)} of free employer match on the table.`;
  if (s.stoppedInCrash) return `You stopped saving in the crash and missed buying at low prices.`;
  return `Your account reached ${usd(s.balance)}. A higher saving rate, started early and kept up through crashes, grows far more.`;
}

export function takeaway(s: FutureState): string {
  if (s.fees && s.fee >= PLAN_FEE) return `The managed fund's ${PLAN_FEE * 100}% fee took ${usd(s.feesPaid)} over your career, and every dollar of it also lost the growth it would have earned. A fee that sounds tiny takes a large share of a lifetime's savings, which is why low-cost index funds are the usual advice.`;
  if (s.fees) return `Picking the ${INDEX_FEE * 100}% index fund kept your fees to ${usd(s.feesPaid)} over a whole career. At ${PLAN_FEE * 100}% a year the same savings would have paid many times that, and lost the growth on it too.`;
  return `You reached 65 with ${usd(s.balance)}; your twin, who started at 32, had ${usd(s.twin)}. Your employer added ${usd(s.matched)} in free match money${s.roth ? `, and your ${usd(s.roth)} of summer-job Roth money grew for almost 50 years` : ''}. Starting early lets compounding do most of the work.`;
}
