/** Earnings Desk, the run: starts one, passes the terminal's buttons to the rules and pays out at the end. Scene: DeskScene.tsx, terminal: DeskTerminal.tsx. */
import { act, getWorld } from '@/store/game';
import { EDGE_BY_ID } from '@/game/careers';
import { spendEdges } from '../kinds/games/career';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { BOOK, deskScore, deskTakeaway, nextDay, releaseReport, returnPct, ringBell, sharpe, startDesk, totalPnl, wins, type Desk, type DeskEvent } from '@/game/sims/earningsDesk';
import { enterShiftRoom, settleRun, shift } from './jobRun';

export const DESK = 'earnings-desk';
export const DESK_SCENE = `shift:${DESK}`;

export const desk: {
  run: Desk | null;
  said: { text: string; tone: 'good' | 'bad' | 'info'; at: number } | null;
  /** The terminal's page element; the scene lays it over the middle monitor. */
  el: HTMLDivElement | null;
  seated: boolean;
  /** When the player got up from the desk, 0 while working. */
  leaving: number;
} = { run: null, said: null, el: null, seated: false, leaving: 0 };

export const money = (v: number, sign = false) => {
  const a = Math.abs(v);
  const t = a >= 1e6 ? `$${(a / 1e6).toFixed(2)}M` : a >= 1000 ? `$${Math.round(a / 1000)}k` : `$${Math.round(a)}`;
  return (v < -0.5 ? '-' : sign && v > 0.5 ? '+' : '') + t;
};

export function startDeskRun() {
  const w = getWorld();
  if (!w) return;
  shift.lastEnd = null;
  const edges = spendEdges(DESK);
  desk.run = startDesk(career(DESK, servedAt(w, DESK)).index, makeRng(Math.floor(Math.random() * 1e9)), edges);
  desk.said = null;
  if (edges.length) say(`Edges this season: ${edges.map((e) => EDGE_BY_ID.get(e)!.name).join(' and ')}.`, 'good');
  desk.seated = false;
  desk.leaving = 0;
  enterShiftRoom(DESK, DESK_SCENE);
}

function say(text: string, tone: 'good' | 'bad' | 'info') {
  desk.said = { text, tone, at: performance.now() };
}

export function onDesk(events: DeskEvent[]) {
  const s = desk.run;
  if (!s) return;
  for (const e of events) {
    if (e === 'gap') playSfx(s.equity >= s.dayStart ? 'coin' : 'wrong');
    if (e === 'bell') playSfx('star');
    if (e === 'headline') {
      say(s.companies[s.day].headline.text, 'info');
      playSfx('tick');
    }
    if (e === 'halved') {
      say('Risk desk: you are down 5%. Your limits are cut in half.', 'bad');
      playSfx('error');
    }
    if (e === 'closed') {
      say('Risk desk: you are down 10%. Everything is sold and your book is closed.', 'bad');
      playSfx('error');
    }
    if (e === 'done') playSfx(s.equity >= s.dayStart ? 'cash' : 'pop');
  }
}

export function release() {
  if (desk.run) onDesk(releaseReport(desk.run));
}
export function ring() {
  if (desk.run) onDesk(ringBell(desk.run));
}
export function next() {
  const s = desk.run;
  if (!s) return;
  nextDay(s);
  desk.said = null;
  if (s.phase === 'over') desk.leaving = performance.now();
  playSfx('click');
}
/** Leave early: today is dropped, finished days still count. */
export function leaveDesk() {
  const s = desk.run;
  if (!s || desk.leaving) return;
  s.phase = 'over';
  desk.leaving = performance.now();
}

export function endDesk() {
  const s = desk.run;
  if (!s) return;
  desk.run = null;
  const r = returnPct(s);
  const n = s.results.length;
  // The New York tickers show your last season (src/world/Street.tsx)
  if (n)
    act((d) => {
      d.progress.stats['fund:desk'] = Math.round(r * 100);
      d.progress.stats['fund:deskSeasons'] = (d.progress.stats['fund:deskSeasons'] ?? 0) + 1;
    });
  const ratio = n > 2 ? `, Sharpe ratio ${sharpe(s).toFixed(1)}` : '';
  settleRun(DESK, {
    score: n ? deskScore(s) : 0,
    count: wins(s),
    best: Math.max(0, Math.round(totalPnl(s) / 1000)),
    icon: s.closed ? '💥' : r >= 0 ? '📈' : '📉',
    title: s.closed ? 'Your book was closed' : `${r >= 0 ? 'Up' : 'Down'} ${Math.abs(r).toFixed(1)}%, ${money(totalPnl(s), true)}`,
    cause: n ? `${wins(s)} of ${n} reports made money. Worst drop ${(s.drawdown * 100).toFixed(1)}%${ratio}.` : 'You left before the first report.',
    takeaway: deskTakeaway(s),
    summary: `Ran a ${money(BOOK)} book through ${n} earnings reports: ${r >= 0 ? '+' : ''}${r.toFixed(1)}%.`,
  });
}
