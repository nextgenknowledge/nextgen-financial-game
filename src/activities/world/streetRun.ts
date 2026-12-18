/** Seed Street, the run: starts a fund, passes choices to the rules and pays out at the end. Scene: StreetScene.tsx, papers: StreetHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { FUND, YEARS, answer, backed, closeYear, decide, fund, fundIrr, fundScore, fundTakeaway, multiple, nextYear, pitching, question, startFund, winners, type AskId, type Street } from '@/game/sims/ventureFund';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const STREET = 'seed-street';
export const STREET_SCENE = `shift:${STREET}`;

export const street: {
  run: Street | null;
  /** The startup on the card and under the camera. */
  pick: number | null;
  ready: boolean;
  leaving: number;
  /** Bumped when buildings should redraw. */
  beat: number;
} = { run: null, pick: null, ready: false, leaving: 0, beat: 0 };

export const usd = (v: number) => (Math.abs(v) >= 100 ? `$${v.toFixed(0)}M` : `$${v.toFixed(1)}M`);

export function startStreetRun() {
  const w = getWorld();
  if (!w) return;
  street.run = startFund(career(STREET, servedAt(w, STREET)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(STREET));
  Object.assign(street, { pick: null, ready: false, leaving: 0, beat: street.beat + 1 });
  enterShiftRoom(STREET, STREET_SCENE);
}

export function choose(id: number | null) {
  const s = street.run;
  if (!s || s.queue.length || street.pick === id) return;
  street.pick = id;
  playSfx('click');
}
export function askFounder(a: AskId) {
  const s = street.run;
  if (!s || street.pick === null || !question(s, street.pick, a)) return;
  const t = answer(s.firms[street.pick], a).tone;
  playSfx(t === 'good' ? 'coin' : t === 'bad' ? 'wrong' : 'pop');
}
export function cheque(v: number) {
  const s = street.run;
  if (!s || street.pick === null) return;
  playSfx(fund(s, street.pick, v) ? (v ? 'cash' : 'click') : 'error');
}
const follow = (s: Street) => {
  street.pick = s.queue[0]?.id ?? null;
  street.beat++;
};
export function endYear() {
  const s = street.run;
  if (!s || s.phase !== 'pitch') return;
  closeYear(s);
  follow(s);
  playSfx('star');
}
export function settleChoice(yes: boolean) {
  const s = street.run;
  if (!s) return;
  const d = s.queue[0];
  const n = decide(s, yes);
  if (n) playSfx(d.kind === 'offer' && yes ? 'cash' : yes ? 'coin' : 'click');
  follow(s);
}
export function onNextYear() {
  const s = street.run;
  if (!s || s.phase !== 'decide' || s.queue.length) return;
  nextYear(s);
  street.beat++;
  if ((s.phase as string) === 'over') {
    street.pick = null;
    street.leaving = performance.now();
    playSfx('levelup');
    return;
  }
  street.pick = pitching(s)[0]?.id ?? null;
  playSfx('click');
}
/** Leave early: the fund is paid on what it is worth today. */
export function leaveStreet() {
  if (!street.run || street.leaving) return;
  street.run.phase = 'over';
  street.pick = null;
  street.leaving = performance.now();
}

export function endStreet() {
  const s = street.run;
  if (!s) return;
  street.run = null;
  const x = multiple(s);
  const b = backed(s);
  // Leaving in the first year counts for nothing, or cash sitting still would score
  const played = s.year > 1;
  settleRun(STREET, {
    score: played ? fundScore(s) : 0,
    count: played ? winners(s) : 0,
    best: played ? Math.round(x * 10) / 10 : 0,
    icon: x >= 1 ? '🌁' : '📉',
    title: played ? `The fund returned ${x.toFixed(1)}x` : 'You left before the first year closed',
    cause: b.length ? `$${FUND}M became ${usd(x * FUND)} in ${s.year >= YEARS ? YEARS : s.year} years, ${(fundIrr(s) * 100).toFixed(0)}% a year. ${b.length} backed, ${winners(s)} made 3x or more, ${b.filter((f) => f.status === 'dead').length} ran out of cash.` : 'No startups backed.',
    takeaway: fundTakeaway(s),
    summary: `Ran a $${FUND}M venture fund to ${x.toFixed(1)}x, backing ${b.length} startups.`,
  });
}
