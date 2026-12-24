/** Your Startup Offer, the run: choices made, what each one was worth, and the pay. Scene: OfferScene.tsx, controls: OfferHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { greatRun, MARKET, accept, answer, askFact, buyShares, calls, chapter, goodCalls, ifBig, leave, mine, nextChapter, odds, offerEv, offerScore, offerTakeaway, openCareer, played, sliceEv, vested, type CareerEvent, type CareerWithRng, type Chapter, type Fact } from '@/game/sims/startupOffer';
import { celebrate, clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const OFFER = 'startup-offer';
export const OFFER_SCENE = `shift:${OFFER}`;

export const offer: {
  run: CareerWithRng | null;
  say: string;
  tone: 'good' | 'bad' | 'plain';
  sayAt: number;
  ready: boolean;
  leaving: number;
  calls: Call[];
  /** Pie pointed at while choosing. */
  over: number | null;
} = { run: null, say: '', tone: 'plain', sayAt: 0, ready: false, leaving: 0, calls: [], over: null };

/** $k in, as people say it. */
export const cash = (k: number, sign = false) => {
  const v = Math.abs(k);
  return `${k <= -0.5 ? '-' : sign && k >= 0.5 ? '+' : ''}$${v >= 999.5 ? `${(v / 1000).toFixed(v < 9995 ? 2 : 1)}M` : v < 0.5 ? '0' : `${Math.round(v)}k`}`;
};
export const mil = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${m}M`);
export const pct = (q: number) => `${Math.round(q * 100)}%`;
export const thin = (q: number) => `${(q * 100).toFixed(q < 0.001 ? 3 : 2)}%`;
const tell = (say: string, tone: 'good' | 'bad' | 'plain' = 'plain') => Object.assign(offer, { say, tone, sayAt: performance.now() });

export function startOfferRun() {
  const w = getWorld();
  if (!w) return;
  offer.run = openCareer(career(OFFER, servedAt(w, OFFER)).index, makeRng(Math.floor(Math.random() * 1e9)), w.difficulty, spendEdges(OFFER));
  Object.assign(offer, { say: '', tone: 'plain', sayAt: 0, ready: false, leaving: 0, calls: [], over: null });
  enterShiftRoom(OFFER, OFFER_SCENE);
}

export function question(i: number, fact: Fact) {
  const d = offer.run;
  if (d && offer.ready && askFact(d, i, fact)) playSfx('pop');
}
export function take(i: number) {
  const d = offer.run;
  if (!d || !offer.ready || d.phase !== 'choose') return;
  const c = chapter(d);
  const o = c.offers[i];
  const best = c.offers.reduce((a, x) => (offerEv(x) > offerEv(a) ? x : a));
  guard(offerEv(best) - offerEv(o) > 100 && { title: 'Compare them once more', text: `${o.name} pays ${cash(o.pay * 4)} over four years, plus a ${pct(o.odds)} chance of ${cash(ifBig(o))}. Another offer here is worth more on average.` }, () => {
    if (!accept(d, i)) return;
    playSfx('correct');
    tell(`You joined ${o.name}! Your slice fills up as you work.`, 'good');
  });
}
export function quit() {
  const d = offer.run;
  if (!d || !offer.ready || d.phase !== 'years' || d.left !== null) return;
  const good = d.known && chapter(d).strong;
  guard(good ? { title: 'The company is doing well', text: 'If you leave now, you lose the part of your slice that you have not earned yet.' } : d.month < 12 && { title: 'Not one year yet', text: 'You earn the first part of your slice after a full year. If you leave now, you get none of it.' }, () => {
    if (leave(d)) playSfx('door');
  });
}
export function reply(yes: boolean) {
  const d = offer.run;
  if (!d || !offer.ready) return;
  if (d.phase === 'buy') {
    buyShares(d, yes);
    playSfx(yes ? 'pop' : 'whoosh');
    return;
  }
  if (d.phase !== 'ask') return;
  const a = chapter(d).ask;
  const good = a.kind === 'swap' ? a.ev > a.cost * 4 : a.cost > a.ev;
  guard(yes !== good && (a.kind === 'swap' ? { title: 'Do the sum first', text: `You give up ${cash(a.cost * 4)} for a ${pct(odds(d))} chance of ${cash(ifBig(mine(d)!) * a.extra)}. ${good ? 'On average that is a good swap.' : 'On average that costs you money.'}` } : { title: 'Do the sum first', text: `${cash(a.cost)} for sure, or a ${pct(odds(d))} chance of ${cash((ifBig(mine(d)!) * vested(d)) / 2)}. ${good ? 'The cash is worth more on average.' : 'Keeping it is worth more on average.'}` }), () => {
    answer(d, yes);
    if (yes && a.kind === 'tender') money(a.cost, cash(a.cost, true), { note: 'for half of your slice', mini: true, at: [0, 2.2, 1.8] });
    else playSfx(yes ? 'pop' : 'whoosh');
  });
}
export function onwards() {
  const d = offer.run;
  if (!d || d.phase !== 'done') return;
  playSfx('click');
  clearFeedback();
  offer.say = '';
  nextChapter(d);
  if ((d.phase as CareerWithRng['phase']) === 'over') offer.leaving ||= performance.now();
}

function result(d: CareerWithRng, c: Chapter) {
  const o = c.out!;
  const at = c.offers[c.pick!];
  const best = c.offers[o.best];
  const a = c.ask;
  offer.calls.push({ label: `${at.name}, ${o.ending === 'shut' ? 'shut down' : o.ending === 'big' ? 'made it' : 'sold cheaply'}`, value: o.total - MARKET * 4, text: cash(o.total) });
  const rows = [{ label: 'Pay, then with your slice', from: cash(o.pay), to: cash(o.total), tone: o.total < o.pay ? ('bad' as const) : undefined }];
  if (o.offer < 60) verdict({ tone: 'bad', stamp: 'Weaker offer', why: `${at.name} was worth about ${cash(offerEv(at))} on average. ${best.name} was worth ${cash(offerEv(best))}.`, rows });
  else if (o.leave < 60 && o.bestLeave === 'stay') verdict({ tone: 'warn', stamp: 'Left too soon', why: 'The company was not in trouble, and you walked away from the rest of your slice.', rows });
  else if (o.leave < 60) verdict({ tone: 'bad', stamp: 'Stayed too long', why: `The cash was running out from month ${Math.round(c.news)}. ${o.bestLeave === 'cliff' ? 'The time to go was right after your first year.' : 'Leaving then would have kept you paid.'}`, rows });
  else if (o.ask !== null && o.ask < 60) verdict({ tone: 'warn', stamp: 'Bad trade', why: a.kind === 'swap' ? `${cash(a.cost * 4)} of pay against shares worth ${cash(a.ev)} on average: you should have said ${a.answer ? 'no' : 'yes'}.` : `They offered ${cash(a.cost)} for shares worth ${cash(a.ev)} on average: you should have said ${a.answer ? 'no' : 'yes'}.`, rows });
  else {
    const lucky = o.ending === 'big';
    verdict({ tone: 'good', stamp: lucky ? 'Great call' : 'Right call', why: lucky ? `${at.name} made it, and your slice paid ${cash(o.slice)}.` : c.strong || o.bestLeave === 'stay' ? 'It did not work out this time, but you made the best choice with what you knew.' : 'You saw the trouble and got out in time.', rows });
    celebrate();
  }
  if (o.slice > 0.5) money(o.slice, cash(o.slice, true), { note: 'from your slice', big: o.score >= 80, at: [0, 2.4, 1.8] });
  else playSfx(o.score >= 70 ? 'star' : 'wrong');
}
export function onOffer(events: CareerEvent[]) {
  const d = offer.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'late') {
      const c = chapter(d);
      const o = c.offers.reduce((a, x) => (x.pay > a.pay ? x : a));
      accept(d, o.id);
      playSfx('bill');
      tell(`Time ran out, so you took the highest pay: ${o.name}.`, 'bad');
    } else if (e.kind === 'cliff') {
      playSfx('unlock');
      tell('One year done! A quarter of your slice is yours.', 'good');
    } else if (e.kind === 'news') {
      playSfx(e.strong ? 'correct' : 'alarm');
      tell(e.strong ? 'Customers love it! New investors want in.' : d.entry ? 'Trouble! Customers are leaving and the cash is running out.' : 'Growth has stalled and no new investors are coming.', e.strong ? 'good' : 'bad');
    } else if (e.kind === 'round') {
      playSfx('star');
      tell('A new round! Investors cut a slice, so yours is smaller, but the pie is much bigger.', 'good');
    } else if (e.kind === 'ask') playSfx('bill');
    else if (e.kind === 'shut') {
      playSfx('wrong');
      tell(`${mine(d)!.name} is out of cash and shuts down.`, 'bad');
    } else if (e.kind === 'four') playSfx('unlock');
    else if (e.kind === 'reveal') playSfx(d.shut || chapter(d).ending === 'shut' ? 'wrong' : 'whoosh');
    else if (e.kind === 'result') result(d, e.c);
  }
}

/** Leave early: jobs already finished still count. */
export function leaveOffer() {
  const d = offer.run;
  if (!d || offer.leaving) return;
  d.phase = 'over';
  offer.leaving = performance.now();
}
export function endOffer() {
  const d = offer.run;
  if (!d) return;
  offer.run = null;
  clearFeedback();
  const n = played(d).length;
  const good = goodCalls(d);
  settleRun(OFFER, {
    calls: offer.calls,
    score: offerScore(d),
    great: greatRun(d),
    count: good,
    best: Math.round(d.money),
    icon: '💼',
    title: n ? `You earned ${cash(d.money)}` : 'No job taken',
    cause: `${good} of your ${calls(d)} choices were right when you made them.`,
    takeaway: offerTakeaway(d),
    summary: `Worked at ${n} ${n === 1 ? 'startup' : 'startups'} and earned ${cash(d.money)}.`,
  });
}
export { sliceEv };
