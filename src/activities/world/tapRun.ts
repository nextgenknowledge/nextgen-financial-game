/** Tap & Pay, the run: gate settings, what each shift made and why, and the pay. Scene: TapScene.tsx, controls: TapHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { GATES, isSharp, nextShift, openGates, openTap, plan, setMode, sharpShifts, tapScore, tapTakeaway, worked, type Mode, type ShiftPlan, type Tap, type TapEvent } from '@/game/sims/tapPay';
import { celebrate, clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const TAP = 'tap-pay';
export const TAP_SCENE = `shift:${TAP}`;

export const tap: {
  run: Tap | null;
  say: string;
  bad: boolean;
  sayAt: number;
  ready: boolean;
  leaving: number;
  calls: Call[];
  /** Amounts floating up over the gates. */
  pops: { gate: number; text: string; tone: 'good' | 'bad' | 'calm'; at: number }[];
} = { run: null, say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [], pops: [] };

export const hkd = (v: number, sign = false) => `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
export const RULE: Record<Mode, { name: string; does: string }> = {
  0: { name: 'Tap', does: 'fast, no check' },
  1: { name: 'PIN', does: 'stops 6 in 10 fakes' },
  2: { name: 'ID check', does: 'slow, stops all' },
};
const tell = (say: string, bad = false) => Object.assign(tap, { say, bad, sayAt: performance.now() });

export function startTapRun() {
  const w = getWorld();
  if (!w) return;
  tap.run = openTap(career(TAP, servedAt(w, TAP)).index, makeRng(Math.floor(Math.random() * 1e9)), w.difficulty, spendEdges(TAP));
  Object.assign(tap, { say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [], pops: [] });
  enterShiftRoom(TAP, TAP_SCENE);
}
/** Where a gate stands, across. */
export const gateX = (n: number, i: number) => (i - (n - 1) / 2) * (n > 3 ? 3 : 3.5);

export function rule(gate: number, mode: Mode) {
  const d = tap.run;
  if (!d || !tap.ready || d.gates[gate]?.mode === mode) return;
  const g = d.gates[gate];
  const info = GATES[g.id];
  const thief = g.queue.some((p) => p.flag);
  guard(mode === 0 && thief && info.loss > 1000 && { title: 'There is a red card in this queue', text: `If you stop checking now, the thief takes ${hkd(info.loss)}. Wait until they are caught.` }, () => {
    if (setMode(d, gate, mode)) playSfx(mode === 0 ? 'whoosh' : 'pop');
  });
}
export function cycle(gate: number) {
  const g = tap.run?.gates[gate];
  if (g) rule(gate, tap.run!.entry ? (g.mode === 0 ? 2 : 0) : (((g.mode + 1) % 3) as Mode));
}
export function openUp() {
  const d = tap.run;
  if (d && tap.ready && openGates(d)) playSfx('door');
}
export function onwards() {
  const d = tap.run;
  if (!d || d.phase !== 'done') return;
  playSfx('click');
  clearFeedback();
  tap.say = '';
  tap.pops = [];
  nextShift(d);
  if ((d.phase as Tap['phase']) === 'over') tap.leaving ||= performance.now();
}
export function carryOn() {
  const d = tap.run;
  if (d?.phase === 'ready') openUp();
  else if (d?.phase === 'done') onwards();
}

function result(d: Tap, s: ShiftPlan) {
  const o = s.out!;
  const rows = [{ label: 'Your profit', from: hkd(o.fees), to: hkd(o.profit), tone: o.profit < 0 ? ('bad' as const) : undefined }];
  tap.calls.push({ label: s.name, value: o.profit, text: hkd(o.profit, true) });
  if (isSharp(s)) {
    verdict({ tone: 'good', stamp: 'Smooth shift', why: `Fake cards took ${o.stolen ? `${o.stolen < o.fees * 0.15 ? 'only ' : ''}${hkd(o.stolen)}` : 'nothing'}, and ${o.walked ? `just ${o.walked} ${o.walked === 1 ? 'person' : 'people'}` : 'nobody'} gave up waiting.`, rows });
    celebrate();
  } else if (o.stolen >= o.missed) verdict({ tone: o.score < 30 ? 'bad' : 'warn', stamp: 'Thieves got in', why: `Fake cards took ${hkd(o.stolen)}. Check where one thief can take the most.`, rows });
  else verdict({ tone: o.score < 30 ? 'bad' : 'warn', stamp: 'Too slow', why: `${o.walked} customers gave up waiting, and their ${hkd(o.missed)} in fees went with them.`, rows });
  money(o.profit, hkd(o.profit, true), { note: 'this shift', big: isSharp(s), at: [0, 3, 3] });
}
const pop = (gate: number, text: string, tone: 'good' | 'bad' | 'calm') => {
  tap.pops.push({ gate, text, tone, at: performance.now() });
  if (tap.pops.length > 16) tap.pops.shift();
};
export function onTap(events: TapEvent[]) {
  const d = tap.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'paid') pop(e.gate, hkd(e.fee, true), 'good');
    else if (e.kind === 'left') pop(e.gate, 'Gave up', 'calm');
    else if (e.kind === 'caught') {
      playSfx('correct');
      pop(e.gate, 'Caught!', 'good');
    } else if (e.kind === 'robbed') {
      const big = e.loss > 1000;
      const name = GATES[d.gates[e.gate].id].name;
      if (big) money(-e.loss, hkd(-e.loss), { note: `fake card at ${name}`, at: [gateX(d.gates.length, e.gate), 2.4, 2.4] });
      else playSfx('wrong');
      pop(e.gate, hkd(-e.loss), 'bad');
      if (big && d.entry) tell(`A thief got through at ${name}. Use an ID check there when you see a red card.`, true);
    } else if (e.kind === 'gang') {
      playSfx('alarm');
      tell(d.entry ? 'Thieves are coming! They pick the gate where they can take the most.' : 'Card gang in the station. They go for your weakest gate.', true);
    } else if (e.kind === 'result') result(d, e.s);
  }
}

/** Leave early: shifts already worked still count. */
export function leaveTap() {
  const d = tap.run;
  if (!d || tap.leaving) return;
  d.phase = 'over';
  tap.leaving = performance.now();
}
export function endTap() {
  const d = tap.run;
  if (!d) return;
  tap.run = null;
  clearFeedback();
  const done = worked(d);
  const good = sharpShifts(d);
  const total = done.reduce((s, k) => s + k.out!.profit, 0);
  settleRun(TAP, {
    calls: tap.calls,
    score: tapScore(d),
    count: good,
    best: Math.max(0, Math.round(total)),
    icon: '💳',
    title: done.length ? `You ${total >= 0 ? 'made' : 'lost'} ${hkd(Math.abs(total))}` : 'The gates never opened',
    cause: `${good} of ${d.shifts.length} shifts ran smoothly.`,
    takeaway: tapTakeaway(d),
    summary: `Ran the payment gates for ${done.length} ${done.length === 1 ? 'shift' : 'shifts'}: ${hkd(total, true)}.`,
  });
}
export { plan };
