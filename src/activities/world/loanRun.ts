/** The Loan Desk, the run: opens the bank, passes choices to the rules and pays out at the end. Scene: LoanScene.tsx, papers: LoanHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { greatRun, askThem, copy, deskScore, deskTakeaway, lent, light, nextPerson, now, openDesk, profit, rule, soundCalls, usd, type AskId, type Desk } from '@/game/sims/loanDesk';
import { clearFeedback, guard, money, verdict } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const LOAN = 'loan-desk';
export const LOAN_SCENE = `shift:${LOAN}`;

export const loan: {
  run: Desk | null;
  /** What the person across the desk is saying. */
  says: string;
  saidAt: number;
  /** When this person got up again (0 while they are here). */
  outAt: number;
  mood: 'ok' | 'happy' | 'sad';
  seated: boolean;
  ready: boolean;
  leaving: number;
  /** Years played through on the ledger. */
  year: number;
} = { run: null, says: '', saidAt: 0, outAt: 0, mood: 'ok', seated: false, ready: false, leaving: 0, year: 0 };

const say = (t: string) => {
  loan.says = t;
  loan.saidAt = performance.now();
};
const enter = () => {
  loan.outAt = 0;
  loan.mood = 'ok';
  loan.seated = false;
  say('');
};

export function startLoanRun() {
  const w = getWorld();
  if (!w) return;
  loan.run = openDesk(career(LOAN, servedAt(w, LOAN)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(LOAN), w.difficulty);
  Object.assign(loan, { ready: false, leaving: 0, year: 0 });
  enter();
  enterShiftRoom(LOAN, LOAN_SCENE);
}
/** They reach the chair and say what they came for. */
export function sitDown() {
  if (loan.seated || !loan.run || loan.run.phase !== 'meet') return;
  loan.seated = true;
  say(now(loan.run).hello);
}
export function copyFigure(what: 'pay' | 'debts') {
  if (loan.run && copy(loan.run, what)) playSfx('coin');
}
export function ask(q: AskId) {
  const d = loan.run;
  if (!d || !askThem(d, q)) return;
  const a = now(d).answers[q];
  say(a.text);
  playSfx(a.tone === 'bad' ? 'wrong' : 'pop');
}
export function setRate(r: number) {
  if (loan.run?.phase === 'meet') loan.run.sheet.rate = r;
}
export function decideLoan(lend: boolean) {
  const d = loan.run;
  if (!d || d.phase !== 'meet') return;
  const s = d.sheet;
  const l = light(d);
  guard(
    !s.paySeen || !s.debtsSeen
      ? { title: 'You have not checked the papers', text: `Press the ${!s.paySeen ? 'figure on the pay record' : 'debts on the credit report'} first. People sometimes write down better numbers than the real ones.` }
      : lend && l === 'red'
        ? { title: 'The light is red', text: 'With this much risk, the bank loses money on average. Are you sure you want to lend?' }
        : !lend && l === 'green' && { title: 'The light is green', text: 'This looks like a safe borrower who would earn the bank money. Turning them away earns nothing.' },
    () => settleLoan(lend),
  );
}
function settleLoan(lend: boolean) {
  const d = loan.run;
  const before = d ? forecast(d) : 0;
  const k = d && rule(d, lend);
  if (!d || !k) return;
  loan.outAt = performance.now();
  loan.mood = k.kind === 'lent' ? 'happy' : 'sad';
  say(k.kind === 'lent' ? 'Thank you. I will not let you down.' : k.kind === 'walked' ? `${(k.rate * 100).toFixed(1)}%? Another bank offered me less. Good day.` : 'I see. Thank you for looking at it.');
  const odds = `${Math.round(k.risk * 100)}%`;
  const rows = [{ label: 'Expected profit', from: usd(before), to: usd(forecast(d)), tone: k.worth >= 0 ? ('good' as const) : ('bad' as const) }];
  if (k.kind === 'lent') {
    verdict({
      tone: k.sound ? 'good' : k.worth > 0 ? 'warn' : 'bad', stamp: k.sound ? 'Smart call' : k.worth > 0 ? 'Too cheap' : 'Risky loan', rows,
      why: k.sound ? `About ${odds} of borrowers like this stop paying, and your rate more than covers it.` : k.worth > 0 ? `It makes a little, but a rate near ${((k.ideal.rate ?? k.rate) * 100).toFixed(1)}% would have earned ${usd(k.ideal.worth)}.` : `About ${odds} of borrowers like this stop paying. The interest does not cover that.`,
    });
    money(k.worth, `${k.worth >= 0 ? '+' : ''}${usd(k.worth)}`, { note: 'expected over five years', big: k.sound });
  } else if (k.sound) {
    verdict({ tone: 'good', stamp: 'Good pass', why: 'Lending here would have lost money on average. Saying no is part of the job.' });
    playSfx('correct');
  } else {
    verdict({ tone: 'warn', stamp: k.kind === 'walked' ? 'They walked' : 'Missed profit', why: k.kind === 'walked' ? `You asked ${(k.rate * 100).toFixed(1)}%. Another bank charged less and got the business.` : `This borrower was likely to repay. The loan was worth about ${usd(k.ideal.worth)} to the bank.` });
    playSfx('error');
  }
}
/** What the loans made so far should earn, on average. */
export const forecast = (d: Desk) => d.rulings.reduce((a, k) => a + k.worth, 0);
/** What they really earned, up to a year on the ledger. */
export const earned = (d: Desk, year: number) => lent(d).reduce((a, k) => a + ((k.failed ? year >= k.failed : year >= 5) ? k.profit : 0), 0);
/** The next year on the ledger: loans that go bad cost you now, the rest pay off in year five. */
export function passYear() {
  const d = loan.run;
  if (!d || loan.year >= 5) return;
  const before = earned(d, loan.year);
  loan.year++;
  const lost = lent(d).filter((k) => k.failed === loan.year);
  const diff = earned(d, loan.year) - before;
  if (lost.length) money(diff, usd(diff), { note: `${lost.map((k) => k.b.name).join(' and ')} stopped paying` });
  else if (loan.year === 5 && lent(d).length) money(diff, `${diff >= 0 ? '+' : ''}${usd(diff)}`, { note: 'loans paid back in full', big: true });
}
export function callNext() {
  const d = loan.run;
  if (!d || d.phase !== 'reply') return;
  clearFeedback();
  nextPerson(d);
  if ((d.phase as string) === 'meet') enter();
  else playSfx('star');
}
export function closeBank() {
  if (!loan.run || loan.leaving) return;
  loan.run.phase = 'over';
  loan.leaving = performance.now();
  playSfx('click');
}

export function endLoans() {
  const d = loan.run;
  if (!d) return;
  loan.run = null;
  // Leaving before the five years pass earns nothing: no loan has been paid back yet
  const done = d.rulings.length === d.people.length;
  const p = profit(d);
  const l = lent(d);
  settleRun(LOAN, {
    calls: done ? l.map((k) => ({ label: k.failed ? `${k.b.name} stopped paying` : `Lent to ${k.b.name}`, value: k.profit, text: `${k.profit >= 0 ? '+' : ''}${usd(k.profit)}` })) : [],
    score: done ? deskScore(d) : 0,
    great: greatRun(d),
    count: done ? soundCalls(d) : 0,
    best: done ? Math.max(0, Math.round(p / 100) / 10) : 0,
    icon: p >= 0 ? '🏦' : '📉',
    title: !done ? 'You left before closing time' : `The bank ${p >= 0 ? 'made' : 'lost'} ${usd(Math.abs(p))}`,
    cause: done ? `${soundCalls(d)} sound decisions out of ${d.people.length}. ${l.length} loans made, ${l.filter((k) => k.failed).length} not repaid.` : '',
    takeaway: done ? deskTakeaway(d) : 'Loans take years to pay off. Stay to the end to see which ones do.',
    summary: `Priced ${d.rulings.length} loans at Fin City Bank: ${usd(p)}.`,
  });
}
