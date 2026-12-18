/** The Loan Desk, the run: opens the bank, passes choices to the rules and pays out at the end. Scene: LoanScene.tsx, papers: LoanHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { askThem, copy, deskScore, deskTakeaway, lent, nextPerson, now, openDesk, profit, rule, soundCalls, usd, type AskId, type Desk } from '@/game/sims/loanDesk';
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
} = { run: null, says: '', saidAt: 0, outAt: 0, mood: 'ok', seated: false, ready: false, leaving: 0 };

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
  loan.run = openDesk(career(LOAN, servedAt(w, LOAN)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(LOAN));
  Object.assign(loan, { ready: false, leaving: 0 });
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
  const k = d && rule(d, lend);
  if (!k) return;
  loan.outAt = performance.now();
  loan.mood = k.kind === 'lent' ? 'happy' : 'sad';
  say(k.kind === 'lent' ? 'Thank you. I will not let you down.' : k.kind === 'walked' ? `${(k.rate * 100).toFixed(1)}%? Another bank offered me less. Good day.` : 'I see. Thank you for looking at it.');
  playSfx(k.kind === 'lent' ? 'cash' : k.kind === 'walked' ? 'error' : 'click');
}
export function callNext() {
  const d = loan.run;
  if (!d || d.phase !== 'reply') return;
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
    score: done ? deskScore(d) : 0,
    count: done ? soundCalls(d) : 0,
    best: done ? Math.max(0, Math.round(p / 100) / 10) : 0,
    icon: p >= 0 ? '🏦' : '📉',
    title: !done ? 'You left before closing time' : `The bank ${p >= 0 ? 'made' : 'lost'} ${usd(Math.abs(p))}`,
    cause: done ? `${soundCalls(d)} sound decisions out of ${d.people.length}. ${l.length} loans made, ${l.filter((k) => k.failed).length} not repaid.` : '',
    takeaway: done ? deskTakeaway(d) : 'Loans take years to pay off. Stay to the end to see which ones do.',
    summary: `Priced ${d.rulings.length} loans at Fin City Bank: ${usd(p)}.`,
  });
}
