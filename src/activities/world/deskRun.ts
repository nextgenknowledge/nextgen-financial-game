/** Earnings Desk, the run: starts one, passes the terminal's buttons to the rules and pays out at the end. Scene: DeskScene.tsx, terminal: DeskTerminal.tsx. */
import { act, getWorld } from '@/store/game';
import { EDGE_BY_ID } from '@/game/careers';
import { clearFeedback, guard, money as showMoney, useFeedback, verdict } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { BOOK, bookNow, company, dayPnl, deskScore, greatRun, leanDir, deskTakeaway, nextDay, releaseReport, returnPct, ringBell, sharpe, startDesk, totalPnl, wellJudged, wins, type Desk, type DeskEvent } from '@/game/sims/earningsDesk';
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
  desk.run = startDesk(career(DESK, servedAt(w, DESK)).index, makeRng(Math.floor(Math.random() * 1e9)), edges, w.difficulty);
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
    if (e === 'gap') onGap(s);
    if (e === 'bell') playSfx('star');
    if (e === 'headline') {
      say(s.companies[s.day].headline.text, 'info');
      playSfx('tick');
    }
    if (e === 'halved') {
      say('Risk desk: you are down 5%. Your limits are cut in half.', 'bad');
      verdict({ tone: 'bad', stamp: 'Limits cut', why: 'You are down 5%, so the firm halves how much you may hold. Smaller bets next time.' });
      playSfx('error');
    }
    if (e === 'closed') {
      say('Risk desk: you are down 10%. Everything is sold and your book is closed.', 'bad');
      verdict({ tone: 'bad', stamp: 'Book closed', why: 'You are down 10%. The firm sells everything to stop the losses.' });
      playSfx('error');
    }
    if (e === 'done') onClose(s);
  }
}
let atOpen = 0;
/** The report is out and the stock has jumped: did your side pay? */
function onGap(s: Desk) {
  const p = dayPnl(s);
  const c = company(s);
  const move = `${c.firm.ticker} opened ${c.report.gap >= 0 ? 'up' : 'down'} ${Math.abs(c.report.gap * 100).toFixed(1)}%`;
  atOpen = p;
  if (!s.side && Math.abs(p) < 500) {
    verdict({ tone: 'warn', stamp: 'You sat out', why: `${move}. No position, so nothing won or lost.` });
    playSfx('pop');
    return;
  }
  const share = Math.abs(p) / BOOK;
  verdict({
    tone: p >= 0 ? 'good' : 'bad', stamp: p >= 0 ? 'You called it' : share > 0.03 ? 'Too big a bet' : 'Wrong way',
    why: `${move} and you were ${s.side > 0 ? 'betting on a rise' : s.side < 0 ? 'betting on a fall' : 'holding both sides'}. ${p < 0 && share > 0.03 ? 'A smaller position would have hurt less.' : ''}`.trim(),
    rows: [{ label: 'Your fund', from: money(s.dayStart), to: money(s.equity), tone: p >= 0 ? 'good' : 'bad' }],
  });
  showMoney(p, money(p, true), { big: share > 0.015 });
}
/** The closing bell: what trading the session added or gave back. */
function onClose(s: Desk) {
  const d = dayPnl(s) - atOpen;
  useFeedback.setState({ verdict: null });
  if (Math.abs(d) < 500) playSfx('pop');
  else showMoney(d, money(d, true), { note: 'since the open' });
}

export function release() {
  const s = desk.run;
  if (!s || s.phase !== 'research') return;
  const held = bookNow(s).shares;
  const way = leanDir(company(s));
  guard(
    Math.abs(held) > 1 && way && Math.sign(held) !== way
      ? { title: 'The clues point the other way', text: `Most of the clues say the stock should ${way > 0 ? 'rise' : 'fall'}, and you are betting it will ${way > 0 ? 'fall' : 'rise'}.` }
      : !way && Math.abs(held) > BOOK * 0.2 && { title: 'That is a big bet', text: 'The clues are mixed, so this report could go either way. A small bet, or sitting out, is safer.' },
    () => onDesk(releaseReport(s)),
  );
}
export function ring() {
  if (desk.run) onDesk(ringBell(desk.run));
}
export function next() {
  const s = desk.run;
  if (!s) return;
  clearFeedback();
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
    calls: s.results.map((d) => ({ label: `${d.side > 0 ? 'Bet on' : d.side < 0 ? 'Bet against' : 'Traded'} ${d.ticker}`, value: d.pnl, text: money(d.pnl, true) })),
    score: n ? deskScore(s) : 0,
    great: greatRun(s),
    judged: n ? wellJudged(s) : undefined,
    count: wins(s),
    best: Math.max(0, Math.round(totalPnl(s) / 1000)),
    icon: s.closed ? '💥' : r >= 0 ? '📈' : '📉',
    title: s.closed ? 'Your book was closed' : `${r >= 0 ? 'Up' : 'Down'} ${Math.abs(r).toFixed(1)}%, ${money(totalPnl(s), true)}`,
    cause: n ? `${wins(s)} of ${n} reports made money. Worst drop ${(s.drawdown * 100).toFixed(1)}%${ratio}.` : 'You left before the first report.',
    takeaway: deskTakeaway(s),
    summary: `Ran a ${money(BOOK)} book through ${n} earnings reports: ${r >= 0 ? '+' : ''}${r.toFixed(1)}%.`,
  });
}
