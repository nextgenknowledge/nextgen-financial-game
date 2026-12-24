/** Gilt Desk, the run: passes trades to the rules, says how each Bank meeting went and pays out. Scene: GiltScene.tsx, controls: GiltHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { greatRun, DUR, LIMIT, LOT, STEADY, after, allServed, client, giltScore, giltTakeaway, hedge, isLevel, lean, levelMeetings, levelOf, met, meeting, nextMeeting, openGilt, ready, serve, stepGilt, worth, type Gilt, type GiltEvent, type Meeting, type Term } from '@/game/sims/giltDesk';
import { celebrate, clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const GILT = 'gilt-desk';
export const GILT_SCENE = `shift:${GILT}`;

export const gilt: {
  run: Gilt | null;
  /** The bond the balancing buttons trade. */
  term: Term;
  say: string;
  bad: boolean;
  sayAt: number;
  ready: boolean;
  leaving: number;
  calls: Call[];
} = { run: null, term: 10, say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [] };

/** £k in, as people say it. */
export const gbp = (k: number, sign = false) => {
  const v = Math.abs(k);
  return `${k < -0.05 ? '-' : sign && k > 0.05 ? '+' : ''}£${v >= 999.5 ? `${(v / 1000).toFixed(v < 9995 ? 2 : 1)}M` : `${v < 9.95 && v % 1 ? v.toFixed(1) : Math.round(v)}${v < 0.05 ? '' : 'k'}`}`;
};
export const lots = (d: Gilt, n: number) => `£${Math.abs(n) * d.rank.size}M`;
export const YEARS: Record<Term, string> = { 2: '2-year', 10: '10-year', 30: '30-year' };
/** £k won or lost if every rate moves by a quarter point. */
export const quarter = (d: Gilt, m = lean(d)) => -m * 0.25 * 10 * d.rank.size;
const tell = (say: string, bad = false) => Object.assign(gilt, { say, bad, sayAt: performance.now() });

export function startGiltRun() {
  const w = getWorld();
  if (!w) return;
  gilt.run = openGilt(career(GILT, servedAt(w, GILT)).index, makeRng(Math.floor(Math.random() * 1e9)), w.difficulty, spendEdges(GILT));
  Object.assign(gilt, { term: 10, say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [] });
  enterShiftRoom(GILT, GILT_SCENE);
}

export function pickTerm(t: Term) {
  if (gilt.term === t || gilt.run?.entry) return;
  gilt.term = t;
  playSfx('click');
}
/** Buy a lot for the right side, or sell one for the left. */
export function balance(side: 1 | -1) {
  const d = gilt.run;
  if (!d || !gilt.ready) return;
  const cost = hedge(d, gilt.term, side);
  if (cost === false) return;
  playSfx(Math.abs(lean(d)) <= LIMIT * 0.09 ? 'star' : 'pop');
}
export function answerClient(yes: boolean) {
  const d = gilt.run;
  const c = d && client(d);
  if (!d || !c || !gilt.ready) return;
  const heavy = Math.abs(after(d, c)) > LIMIT;
  const good = worth(d, c) > 0;
  guard(
    yes && heavy ? { title: 'That would tip the beam over', text: `Balance the beam first. ${c.side > 0 ? 'Sell' : 'Buy'} some 10-year bonds to add weight on the ${c.side > 0 ? 'left' : 'right'}, then take this trade.` }
      : yes && !good ? { title: 'You would lose money', text: `${c.who} is offering a bad price. You would lose ${gbp(-c.earn)} on this trade.` }
      : !yes && good && !heavy && { title: 'This one is worth taking', text: `You earn ${gbp(c.earn)}. If it tips the beam, you can level it again for much less.` },
    () => {
      serve(d, yes);
      if (!yes) {
        playSfx('whoosh');
        return;
      }
      if (c.earn >= 0) money(c.earn, gbp(c.earn, true), { note: 'from the trade', mini: true, at: [-2.6, 2.2, 1.6] });
      else {
        playSfx('wrong');
        tell(`You paid ${gbp(-c.earn)} to do that trade.`, true);
      }
    },
  );
}
export function callBank() {
  const d = gilt.run;
  if (!d || !gilt.ready || d.phase !== 'desk') return;
  if (!allServed(d)) {
    if (d.entry) tell('Serve your clients first.');
    return;
  }
  const m = lean(d);
  guard(levelOf(d) < STEADY && { title: 'Your beam is leaning', text: `If rates go ${m > 0 ? 'up' : 'down'}, you lose about ${gbp(Math.abs(quarter(d)))}. ${m > 0 ? 'Sell' : 'Buy'} 10-year bonds until it is level.` }, () => {
    if (ready(d)) playSfx('bill');
  });
}
export function onwards() {
  const d = gilt.run;
  if (!d || d.phase !== 'done') return;
  playSfx('click');
  gilt.say = '';
  clearFeedback();
  nextMeeting(d);
  if ((d.phase as Gilt['phase']) === 'over') gilt.leaving ||= performance.now();
}
/** Space: whatever the screen is waiting for. */
export function carryOn() {
  const d = gilt.run;
  if (!d) return;
  if (d.phase === 'done') onwards();
  else if (client(d)) answerClient(true);
  else callBank();
}

export const moved = (k: Meeting) => `${k.move > 0 ? 'up' : 'down'} ${Math.abs(k.move).toFixed(2)}%`;
const AT: [number, number, number] = [0, 3.4, 1];
function result(d: Gilt, k: Meeting) {
  const o = k.out!;
  const net = o.earned - o.hedges;
  const sum = net + o.swing;
  const rows = [{ label: 'This meeting', from: `${gbp(net, true)}`, to: gbp(sum, true), tone: sum < 0 ? ('bad' as const) : undefined }];
  const dir = o.moment > 0 ? 'right' : 'left';
  gilt.calls.push({ label: `Meeting ${d.i + 1}, rates ${k.move > 0 ? 'up' : 'down'}`, value: sum, text: gbp(sum, true) });
  if (o.tripped) verdict({ tone: 'bad', stamp: 'Closed out', why: 'The beam hit the floor, so the risk desk sold everything at a poor price. Balance before you take more on.', rows });
  else if (isLevel(k)) {
    verdict({ tone: 'good', stamp: 'Rock steady', why: `Rates went ${moved(k)}. ${Math.abs(o.owned) + Math.abs(o.owed) < 1 ? 'You held nothing, so it did not touch you.' : `The bonds you own ${o.owned < 0 ? 'lost' : 'made'} ${gbp(Math.abs(o.owned))}, and the ones you owe ${o.owed < 0 ? 'lost' : 'made'} ${gbp(Math.abs(o.owed))}.`}`, rows });
    celebrate();
  } else if (o.level >= STEADY) verdict({ tone: 'warn', stamp: 'Safe but quiet', why: 'Your beam was level, but you sent away trades that would have paid you.', rows });
  else if (o.swing < 0) verdict({ tone: 'bad', stamp: 'Caught leaning', why: `Your beam leaned ${dir} and rates went ${moved(k)}. That lost you ${gbp(-o.swing)}.`, rows });
  else verdict({ tone: 'warn', stamp: 'You got lucky', why: `Your beam leaned ${dir}, and rates happened to go your way. The other way, you would have lost ${gbp(o.swing)}.`, rows });
  money(sum, gbp(sum, true), { note: 'this meeting', big: isLevel(k), at: AT });
}

export function onGilt(events: GiltEvent[]) {
  const d = gilt.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'client') playSfx('door');
    else if (e.kind === 'left') {
      playSfx('wrong');
      tell(`${e.client.who} got tired of waiting.`, true);
    } else if (e.kind === 'warn') {
      playSfx('alarm');
      tell('Too much on one side! Balance it now or the risk desk will.', true);
    } else if (e.kind === 'trip') {
      money(-e.cost, gbp(-e.cost), { note: 'the risk desk sold everything', at: AT });
      tell('The beam hit the floor. You start again from empty.', true);
    } else if (e.kind === 'time') playSfx('bill');
    else if (e.kind === 'move') playSfx('unlock');
    else if (e.kind === 'result') result(d, e.m);
  }
}

/** Leave early: meetings already held still count. */
export function leaveGilt() {
  const d = gilt.run;
  if (!d || gilt.leaving) return;
  d.phase = 'over';
  gilt.leaving = performance.now();
}
export function endGilt() {
  const d = gilt.run;
  if (!d) return;
  gilt.run = null;
  clearFeedback();
  const n = met(d).length;
  const good = levelMeetings(d);
  const total = met(d).reduce((s, k) => s + k.out!.earned - k.out!.hedges + k.out!.swing, 0);
  settleRun(GILT, {
    calls: gilt.calls,
    score: giltScore(d),
    great: greatRun(d),
    count: good,
    best: Math.max(0, Math.round(total)),
    icon: '⚖️',
    title: n ? `You ${total >= 0 ? 'made' : 'lost'} ${gbp(Math.abs(total))}` : 'No meetings held',
    cause: `Your beam was level for ${good} of ${d.meetings.length} Bank meetings.`,
    takeaway: giltTakeaway(d),
    summary: `Dealt bonds through ${n} Bank ${n === 1 ? 'meeting' : 'meetings'}: ${gbp(total, true)}.`,
  });
}
export { DUR, LOT, meeting, stepGilt };
