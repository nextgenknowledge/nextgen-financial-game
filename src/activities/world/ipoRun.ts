/** IPO Bell, the run: passes price changes and calls to the rules, says how each opening went and pays out. Scene: IpoScene.tsx, controls: IpoHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { FIRSTS, SHOE, allIn, check, deal, demand, goodOpenings, ipoScore, ipoTakeaway, landed, missed, nextDeal, openIpo, outlook, priceOf, putFirst, raisedAll, ring, setRow, settleShoe, shoeRight, stepIpo, finished, type Deal, type Ipo, type IpoEvent, type Order } from '@/game/sims/ipoBell';
import { calm, celebrate, clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const IPO = 'ipo-bell';
export const IPO_SCENE = `shift:${IPO}`;

export const ipo: {
  run: Ipo | null;
  /** The order tapped on the wall. */
  pick: number | null;
  say: string;
  bad: boolean;
  sayAt: number;
  ready: boolean;
  /** When the bell rang; the shares open once the camera is back on the board. */
  rungAt: number;
  leaving: number;
  calls: Call[];
} = { run: null, pick: null, say: '', bad: false, sayAt: 0, ready: false, rungAt: 0, leaving: 0, calls: [] };

export const usd = (n: number) => `$${n.toFixed(n % 1 ? 2 : 0)}`;
export const cents = (n: number) => `$${n.toFixed(2)}`;
export const mil = (n: number, sign = false) => {
  const v = Math.abs(n);
  return `${n < -0.05 ? '-' : sign && n > 0.05 ? '+' : ''}$${v >= 1000 ? `${(v / 1000).toFixed(1)}B` : `${v < 10 ? v.toFixed(1) : Math.round(v)}M`}`;
};
export const sh = (n: number) => `${n < 9.95 ? n.toFixed(1) : Math.round(n)}M`;
export const pct = (x: number, sign = false) => `${x < -0.0005 ? '-' : sign && x > 0.0005 ? '+' : ''}${Math.abs(x * 100).toFixed(Math.abs(x) < 0.0995 ? 1 : 0)}%`;
const tell = (say: string, bad = false) => Object.assign(ipo, { say, bad, sayAt: performance.now() });
const BELL = () => (calm() ? 500 : 2900);
/** 0 to 1 while the camera is up at the bell. */
export const ringing = () => (ipo.rungAt ? Math.min(1, (performance.now() - ipo.rungAt) / BELL()) : 1);

export function startIpoRun() {
  const w = getWorld();
  if (!w) return;
  ipo.run = openIpo(career(IPO, servedAt(w, IPO)).index, makeRng(Math.floor(Math.random() * 1e9)), w.difficulty, spendEdges(IPO));
  Object.assign(ipo, { pick: null, say: '', bad: false, sayAt: 0, ready: false, rungAt: 0, leaving: 0, calls: [] });
  enterShiftRoom(IPO, IPO_SCENE);
}

export const pickedOrder = (): Order | null => (ipo.run?.phase === 'book' ? (landed(ipo.run).find((o) => o.id === ipo.pick) ?? null) : null);
export function pickOrder(id: number | null) {
  if (!ipo.run || ipo.pick === id) return;
  ipo.pick = id;
  playSfx('click');
}
export function toRow(row: number) {
  if (ipo.run && setRow(ipo.run, row)) playSfx('tick');
}
export const nudge = (by: number) => ipo.run && toRow(deal(ipo.run).row + by);

export function lookUp(id: number | null = null) {
  const d = ipo.run;
  if (!d || d.phase !== 'book' || d.entry) return;
  // With nothing picked, the biggest order still unchecked
  const o = pickedOrder();
  const to = id ?? (o && !o.known ? o.id : ([...landed(d)].filter((q) => !q.known).sort((a, b) => b.ask - a.ask)[0]?.id ?? null));
  if (to === null) return;
  if (!check(d, to)) {
    playSfx('error');
    if (deal(d).checks < 1) tell('No record checks left for this deal.', true);
    return;
  }
  ipo.pick = to;
  playSfx(landed(d).find((q) => q.id === to)!.kind === 'keep' ? 'star' : 'bill');
}
export function favour(id: number) {
  const d = ipo.run;
  if (!d) return;
  if (putFirst(d, id)) playSfx('pop');
  else {
    playSfx('error');
    tell(`Only ${FIRSTS} buyers can be first in line.`, true);
  }
}

export function ringBell() {
  const d = ipo.run;
  if (!d || d.phase !== 'book' || !ipo.ready) return;
  const k = deal(d);
  if (d.entry && !allIn(d)) {
    tell('Wait for all the orders to come in.');
    playSfx('error');
    return;
  }
  const o = outlook(d, k, k.row);
  const keep = demand(landed(d), k.row).keep;
  guard(
    o.pop < 0
      ? { title: 'Not enough buyers will stay', text: `At ${usd(priceOf(k, k.row))} the green buyers want ${sh(keep)} of your ${sh(k.shares)} shares. Fast traders would sell the rest tomorrow, and the price would drop.` }
      : o.pop > 0.22 && { title: 'That is very cheap', text: `Green buyers would still fill the deal at a higher price. ${k.co.name} would miss out on a lot of money.` },
    () => {
      if (!ring(d)) {
        tell('Too few orders to open yet.', true);
        return;
      }
      ipo.pick = null;
      ipo.rungAt = performance.now();
      playSfx('bell');
    },
  );
}
export function answerShoe(how: 'market' | 'option') {
  const d = ipo.run;
  if (!d || d.phase !== 'shoe') return;
  const k = deal(d);
  if (!settleShoe(d, how)) return;
  const o = k.out!;
  const right = shoeRight(k);
  playSfx(right ? 'star' : 'wrong');
  const gap = Math.abs(o.price - o.mid) * SHOE * k.shares;
  if (how === 'market')
    verdict(right ? { tone: 'good', stamp: 'Bank steps in', why: `You bought ${sh(SHOE * k.shares)} shares below the price you sold them for. That earns ${mil(gap)} and holds the price up.` } : { tone: 'bad', stamp: 'Costly buy', why: `You sold these shares at ${usd(o.price)} and bought them back at ${cents(o.mid)}. The company would have sold them to you at ${usd(o.price)}.` });
  else verdict(right ? { tone: 'good', stamp: 'Right call', why: `${k.co.name} prints ${sh(SHOE * k.shares)} more shares at ${usd(o.price)}. Buying them in the market would have cost ${mil(gap)} more.` } : { tone: 'warn', stamp: 'Missed chance', why: `The market was cheaper. Buying there would have earned ${mil(gap)} and helped hold the price up.` });
  if (how === 'market') money(o.shoeGain, mil(o.shoeGain, true), { note: 'on the extra shares', mini: true });
}
export function nextCompany() {
  const d = ipo.run;
  if (!d || d.phase !== 'done') return;
  playSfx('click');
  Object.assign(ipo, { pick: null, rungAt: 0, say: '' });
  nextDeal(d);
  if ((d.phase as Ipo['phase']) === 'over') ipo.leaving ||= performance.now();
}

const AT: [number, number, number] = [0, 3.4, 0.2];
function closing(d: Ipo, k: Deal) {
  const o = k.out!;
  const move = o.close / o.price - 1;
  const lost = missed(k);
  const rows = [{ label: 'Share price', from: usd(o.price), to: cents(o.close), tone: move < 0 ? ('bad' as const) : undefined }];
  const name = k.co.name;
  const cheap = o.expected > o.price * 1.12;
  if (o.grade === 'good') {
    verdict({ tone: 'good', stamp: 'Fair price', why: `${name} raised ${mil(o.raised)}, and buyers gained ${pct(move)}. Both sides are happy.`, rows });
    money(o.fee, mil(o.fee, true), { note: 'your fee', big: true, at: AT });
    celebrate();
    ipo.calls.push({ label: name, value: o.fee, text: `${mil(o.fee, true)} fee` });
  } else if (o.grade === 'broken' || move < -0.005) {
    verdict({ tone: 'bad', stamp: o.short ? 'Not enough buyers' : 'Price broke', why: o.short ? `Too few people wanted ${name} at ${usd(o.price)}. Your bank is stuck with the leftover shares, and the price fell.` : `Only ${pct(o.keepers)} of the shares went to buyers who stayed. The rest were sold, and there was nobody left to buy.`, rows });
    money(Math.min(-0.1, lost), mil(Math.min(-0.1, lost)), { note: 'lost by your buyers', at: AT });
    ipo.calls.push({ label: name, value: lost, text: mil(lost) });
  } else if (cheap) {
    verdict({ tone: o.grade === 'ok' ? 'warn' : 'bad', stamp: o.grade === 'ok' ? 'A bit cheap' : 'Far too cheap', why: `Buyers would have paid more. ${name} sold ${sh(k.shares)} shares and missed out on ${mil(lost)}.`, rows });
    money(-lost, mil(-lost), { note: `left on the table by ${name}`, at: AT, mini: o.grade === 'ok' });
    ipo.calls.push({ label: name, value: -lost, text: mil(-lost) });
  } else {
    verdict({ tone: 'warn', stamp: 'A bit high', why: `${name} raised plenty, but buyers gained almost nothing. One row lower would have kept them happy.`, rows });
    money(o.fee, mil(o.fee, true), { note: 'your fee', mini: true, at: AT });
    ipo.calls.push({ label: name, value: o.fee, text: `${mil(o.fee, true)} fee` });
  }
}

export function onIpo(events: IpoEvent[]) {
  const d = ipo.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'order') playSfx('pop');
    else if (e.kind === 'wobble') {
      playSfx('alarm');
      tell('The market just dropped. Every buyer will now pay one row less.', true);
    } else if (e.kind === 'late') {
      ipo.pick = null;
      ipo.rungAt = performance.now();
      playSfx('bell');
      tell(`Out of time. ${deal(d).co.name} opens at the price on the bar.`, true);
    } else if (e.kind === 'open') playSfx(deal(d).out!.close >= deal(d).out!.price ? 'correct' : 'wrong');
    else if (e.kind === 'shoe') playSfx('bill');
    else if (e.kind === 'close') closing(d, e.deal);
  }
}

/** Leave early: companies already opened still count. */
export function leaveIpo() {
  const d = ipo.run;
  if (!d || ipo.leaving) return;
  d.phase = 'over';
  ipo.leaving = performance.now();
}
export function endIpo() {
  const d = ipo.run;
  if (!d) return;
  ipo.run = null;
  clearFeedback();
  const good = goodOpenings(d);
  const n = finished(d).length;
  const lined = d.entry || d.deals.every((k) => !k.out || k.out.keepers > k.out.bestKeepers - 0.05);
  settleRun(IPO, {
    calls: ipo.calls,
    score: ipoScore(d),
    count: good,
    best: Math.max(0, Math.round(d.fees)),
    icon: '📣',
    title: n ? `You raised ${mil(raisedAll(d))}` : 'No companies opened',
    cause: `${good} of ${d.deals.length} companies opened at a fair price. You earned ${mil(d.fees)} in fees.${good > 0 && !lined ? ' Put big keepers first in line to score higher.' : ''}`,
    takeaway: ipoTakeaway(d),
    summary: `Took ${n} ${n === 1 ? 'company' : 'companies'} public and raised ${mil(raisedAll(d))}.`,
  });
}
export { stepIpo };
