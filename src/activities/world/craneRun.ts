/** Harbor Tower, the run: starts one, passes button presses to its rules and pays out at the end. The scene is CraneSite.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import type { SfxName } from '@/game/effects';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { EQUITY, choose, craneScore, craneTakeaway, draw, drop, fix, irr, nextQuarter, npv, repay, sell, startCrane, usdK, type Crane, type Say, type Use } from '@/game/sims/harbourTower';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun, shift } from './jobRun';

export const CRANE = 'harbor-tower';
export const CRANE_SCENE = `shift:${CRANE}`;

export const crane: {
  run: Crane | null;
  best: number;
  said: (Say & { at: number }) | null;
  /** Counts up on every event so the scene can react to each one once. */
  beat: number;
} = { run: null, best: 0, said: null, beat: 0 };

export function startCraneRun() {
  const w = getWorld();
  if (!w) return;
  const { index } = career(CRANE, servedAt(w, CRANE));
  shift.lastEnd = null;
  crane.best = w.progress.stats[`bestShift:${CRANE}`] ?? 0;
  crane.run = startCrane(index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(CRANE));
  crane.said = null;
  crane.beat = 0;
  enterShiftRoom(CRANE, CRANE_SCENE);
}

const SOUND: Record<NonNullable<Say['fx']>, SfxName> = { perfect: 'star', land: 'pop', miss: 'wrong', brace: 'levelup', fell: 'wrong', bank: 'error', opened: 'levelup', money: 'cash' };

export function sayCrane(o: Say | null) {
  if (!o) return;
  crane.said = { ...o, at: performance.now() };
  crane.beat++;
  playSfx(o.fx ? SOUND[o.fx] : 'error');
}

export type CraneAction = 'drop' | 'draw' | 'repay' | 'fix' | 'next' | 'sell' | Use;
const DO = { drop, draw, repay, fix, next: nextQuarter, sell };
export function pressCrane(a: CraneAction) {
  const s = crane.run;
  if (!s) return;
  if (a === 'homes' || a === 'offices' || a === 'hotel') {
    if (s.use !== a) playSfx('click');
    choose(s, a);
    return;
  }
  if (s.phase !== 'swing') return;
  sayCrane(DO[a](s));
  if (a === 'drop' && (s.phase as Crane['phase']) === 'fall') playSfx('whoosh');
}

export function endCrane() {
  const s = crane.run;
  if (!s) return;
  crane.run = null;
  const n = s.floors.length;
  const ok = s.ending === 'opened';
  const year = irr(s.proceeds, s.season) * 100;
  const pv = npv(s);
  settleRun(CRANE, {
    score: craneScore(s),
    count: n,
    best: ok ? Math.max(0, Math.round(pv / 100) / 10) : 0,
    icon: ok ? (pv >= 0 ? '🏙️' : '📉') : s.ending === 'fell' ? '💥' : s.ending ? '🏦' : '🏗️',
    title: ok ? `Sold: ${year.toFixed(0)}% a year, ${(s.proceeds / EQUITY).toFixed(2)}x your money` : s.ending === 'fell' ? `It fell at ${n} floors` : !s.ending ? (n ? `You left at ${n} ${n === 1 ? 'floor' : 'floors'}` : 'You left before the first floor') : `The bank took it at ${n} floors`,
    cause: ok ? `${usdK(s.proceeds)} back to investors after ${s.season} quarters. Net present value at a 12% hurdle: ${pv >= 0 ? '+' : ''}${usdK(pv)}.` : s.ending === 'bank' ? `${s.why} for two quarters running.` : !s.ending ? 'An unsold tower pays investors nothing back.' : `Investors got back ${usdK(s.proceeds)} of ${usdK(EQUITY)}.`,
    takeaway: craneTakeaway(s),
    summary: ok ? `Built and sold a ${n}-floor tower at a ${year.toFixed(0)}% IRR.` : `Built ${n} floors ${s.ending ? 'before losing the tower' : 'and left the site'}.`,
  });
}
