/** Corner Café Cash Flow, the run: passes choices to the rules, says how each one went and pays out at the end. Scene: CafeScene.tsx, books: CafeHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { greatRun, EARLY, LATER, RESCUE, STEP, answer, answered, bestChoice, borrow, cafeScore, cafeTakeaway, carries, collectNow, forecast, openCafe, openOffer, payLater, pending, plan, repay, room, soundCalls, stepCafe, type Cafe, type CafeEvent, type Choice, type Flow, type Offer } from '@/game/sims/cafeCash';
import { clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const CAFE = 'corner-cafe-cash';
export const CAFE_SCENE = `shift:${CAFE}`;

export const cafe: {
  run: Cafe | null;
  /** The bill or invoice tapped in the pipes. */
  pick: number | null;
  /** The answer being looked at, drawn on the chart. */
  view: Choice;
  say: string;
  bad: boolean;
  sayAt: number;
  ready: boolean;
  leaving: number;
  calls: Call[];
} = { run: null, pick: null, view: 'take', say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [] };

export const cash = (n: number, sign = false) => {
  const v = Math.round(n);
  return `${v < 0 ? '-' : sign && v > 0 ? '+' : ''}$${Math.abs(v).toLocaleString('en-US')}`;
};
const tell = (say: string, bad = false) => Object.assign(cafe, { say, bad, sayAt: performance.now() });

export function startCafeRun() {
  const w = getWorld();
  if (!w) return;
  cafe.run = openCafe(career(CAFE, servedAt(w, CAFE)).index, makeRng(Math.floor(Math.random() * 1e9)), w.difficulty, spendEdges(CAFE));
  Object.assign(cafe, { pick: null, view: 'take', say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [] });
  enterShiftRoom(CAFE, CAFE_SCENE);
}

export const pickedFlow = (): Flow | null => cafe.run?.flows.find((f) => f.id === cafe.pick && !f.done) ?? null;
export function pickFlow(id: number | null) {
  if (!cafe.run || cafe.pick === id) return;
  cafe.pick = id;
  playSfx('click');
}
export function viewChoice(c: Choice) {
  if (cafe.view === c) return;
  cafe.view = c;
}
/** Lowest the tank would go, by the chart on screen. */
export const lowest = (d: Cafe, o: Offer | null = null, c: Choice = 'take') => Math.min(...forecast(d, o ? plan(d, o, c) : null));

const NAME: Record<Offer['kind'], (o: Offer) => string> = { job: (o) => o.who, machine: () => 'Espresso machine', stock: () => 'Bulk beans' };

export function choose(c: Choice) {
  const d = cafe.run;
  const o = d && openOffer(d);
  if (!d || !o) return;
  const low = lowest(d, o, c);
  const top = bestChoice(d, o);
  guard(
    c !== 'pass' && c !== top && !carries(d, o, c)
      ? { title: 'Your tank could run dry', text: `The dashed line drops to about ${cash(low)}, and you can only borrow ${cash(room(d))} more. ${o.kind === 'machine' ? 'Paying in parts is easier on the tank.' : 'The bills come before the money does.'}` }
      : c === 'take' && o.kind === 'job' && o.grade === 'shaky' ? { title: `Will ${o.who} pay?`, text: 'They owe money to other cafés. If they only pay half, you lose money on this job.' }
      : c === 'pass' && top !== 'pass' && { title: 'You can afford this one', text: `It should make you ${cash(plan(d, o, top).value)}, and your tank stays full enough until you are paid.` },
    () => settle(d, o, c, top),
  );
}
function settle(d: Cafe, o: Offer, c: Choice, top: Choice) {
  const value = plan(d, o, c).value;
  const before = lowest(d);
  const low = lowest(d, o, c);
  const safe = carries(d, o, c);
  const best = plan(d, o, top).value;
  const out = answer(d, c);
  if (!out) return;
  cafe.pick = null;
  cafe.view = 'take';
  if (out === 'refused') {
    playSfx('wrong');
    verdict({ tone: o.sound ? 'good' : 'warn', stamp: 'They said no', why: `${o.who} would not pay half up front.${o.sound ? ' Asking was still the right call.' : ' They always pay on the day, so you did not need to ask.'}` });
    return;
  }
  playSfx(o.sound ? 'star' : 'wrong');
  const rows = c === 'pass' ? undefined : [{ label: 'Lowest your tank should go', from: cash(before), to: cash(low), tone: low < 0 ? ('bad' as const) : undefined }];
  if (c !== 'pass') cafe.calls.push({ label: NAME[o.kind](o), value: o.kind === 'machine' ? value : o.kind === 'job' ? o.amount - o.cost : value, text: cash(o.kind === 'job' ? o.amount - o.cost : value, true) });
  if (o.sound) {
    const dips = c === 'take' && low < 0 ? ` Borrow about ${cash(-low)} to get through the dip.` : '';
    const why =
      o.kind === 'machine' ? (c === 'take' ? 'You own it and pay nothing extra.' : 'It costs 20% more in the end, but your tank stays full enough to pay the staff.')
      : o.kind === 'stock' ? (c === 'take' ? `You save ${cash(value)} on things you were going to buy anyway.` : 'A bargain is no good if it leaves you unable to pay the staff.')
      : c === 'half' ? `${o.who} pays half today, so their money covers the costs.`
      : c === 'take' ? `It makes ${cash(o.amount - o.cost)}. ${dips ? 'It is worth doing.' : `Your tank can cover the costs until ${o.who} pays.`}`
      : o.grade === 'shaky' ? `${o.who} probably would not have paid in full.` : `Good money, but the costs land ${o.payIn - 1} weeks before the pay does. Your tank could not cover that.`;
    verdict({ tone: 'good', stamp: c === 'pass' ? 'Good call' : 'Smart move', why: why + dips, rows });
    return;
  }
  const why =
    c === 'pass' ? `It should have made about ${cash(best)}, and your tank could have covered it.`
    : !safe ? (low < 0 ? `Your bills now come to more than you will have. You need ${cash(-low)} from somewhere.` : 'That leaves almost nothing spare. One late payment and you are stuck.')
    : o.grade === 'shaky' && o.kind === 'job' ? `${o.who} owes money all over town. If they pay half, this job loses you money.`
    : o.kind === 'machine' ? `You had the cash to buy it, and would have saved ${cash(-value)}.`
    : 'It works, but there was a better way to do it.';
  verdict({ tone: 'warn', stamp: c === 'pass' ? 'Missed chance' : safe ? 'Could be better' : 'Tight squeeze', why, rows });
}

export function takeLoan() {
  const d = cafe.run;
  if (!d) return;
  if (!borrow(d)) {
    playSfx('error');
    tell('The bank will not lend you any more.', true);
    return;
  }
  playSfx('coin');
  tell(`Borrowed ${cash(STEP)}. The blue part of the tank is the bank's money.`);
}
export function payLoan() {
  const d = cafe.run;
  if (!d) return;
  const v = repay(d);
  playSfx(v ? 'pop' : 'error');
  if (v) tell(d.loan > 0.5 ? `Paid back ${cash(v)}. You still owe ${cash(d.loan)}.` : 'The loan is paid off.');
}
export function delay(id: number) {
  const d = cafe.run;
  if (!d || !payLater(d, id)) return;
  cafe.pick = null;
  playSfx('whoosh');
  tell(`They will wait ${LATER.weeks} more weeks, for ${Math.round(LATER.fee * 100)}% extra.`);
}
export function collect(id: number) {
  const d = cafe.run;
  const f = d?.flows.find((k) => k.id === id);
  if (!d || !f) return;
  const out = collectNow(d, id);
  if (!out) return;
  cafe.pick = null;
  if (out === 'cannot') {
    playSfx('wrong');
    tell(`${f.label} says there is no money to pay you early.`, true);
  } else {
    playSfx('whoosh');
    tell(`${f.label} pays now, for ${Math.round(EARLY * 100)}% less.`);
  }
}

/** Where the money comes in, for the coins in the scene. */
const IN: [number, number, number] = [1.5, 2.6, 1.6];
const NEWS = {
  repair: 'The fridge broke. There is a repair bill coming next week.',
  roadworks: 'Roadworks outside start next week. Fewer people will come in for two weeks.',
  festival: 'A street festival is on next week. Expect a busy week.',
} as const;
export function onCafe(events: CafeEvent[]) {
  const d = cafe.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'over') {
      cafe.leaving ||= performance.now();
      cafe.pick = null;
    } else if (e.kind === 'news') {
      playSfx('bill');
      tell(NEWS[e.shock.kind], e.shock.kind !== 'festival');
    } else if (e.kind === 'offer') {
      playSfx('pop');
      cafe.pick = null;
      cafe.view = 'take';
    } else if (e.kind === 'expired') {
      const o = e.offer;
      if (o.kind === 'machine') verdict({ tone: 'warn', stamp: 'Too slow', why: 'You cannot open without a machine, so the shop signed you up to pay in parts.' });
      else verdict({ tone: 'warn', stamp: 'They left', why: `${o.who} got tired of waiting and went elsewhere.` });
      playSfx('wrong');
    } else if (e.kind === 'out') playSfx(e.amount > 3000 ? 'bill' : 'pop');
    else if (e.kind === 'in') money(e.amount, cash(e.amount, true), { note: `${e.flow.label} paid you`, at: IN });
    else if (e.kind === 'late') {
      playSfx('bill');
      verdict({ tone: 'warn', stamp: 'Late payer', why: `${e.flow.label} has not paid. The money should come in three weeks. Your own bills will not wait.` });
    } else if (e.kind === 'short') {
      cafe.calls.push({ label: `${e.flow.label} paid half`, value: e.amount - e.flow.amount, text: cash(e.amount - e.flow.amount) });
      verdict({ tone: 'bad', stamp: 'Only half paid', why: `${e.flow.label} ran out of money and paid half of what they owed you.` });
      money(e.amount - e.flow.amount, cash(e.amount - e.flow.amount), { note: 'never paid', at: IN, mini: true });
    } else if (e.kind === 'missed') {
      const fee = e.gap * RESCUE;
      cafe.calls.push({ label: `Could not pay ${e.flow.label.toLowerCase()}`, value: -fee, text: cash(-fee) });
      verdict({ tone: 'bad', stamp: d.closed ? 'Out of cash' : 'Tank ran dry', why: d.closed ? `You could not pay ${e.flow.label.toLowerCase()} and the bank said no. The café has to close.` : `You were ${cash(e.gap)} short for ${e.flow.label.toLowerCase()}. The bank covered it, for ${Math.round(RESCUE * 100)}% extra. ${d.maxStrikes - d.strikes === 1 ? 'Next time it will not.' : ''}`.trim(), rows: [{ label: 'You owe the bank', from: cash(d.loan - e.gap - fee), to: cash(d.loan), tone: 'bad' }] });
      money(-fee, cash(-e.gap), { note: `short for ${e.flow.label.toLowerCase()}` });
    }
  }
}

/** Leave early: what has been decided so far still counts. */
export function leaveCafe() {
  const d = cafe.run;
  if (!d || cafe.leaving) return;
  d.phase = 'over';
  cafe.leaving = performance.now();
}
export function endCafe() {
  const d = cafe.run;
  if (!d) return;
  cafe.run = null;
  clearFeedback();
  const n = answered(d);
  const made = d.profit;
  settleRun(CAFE, {
    calls: cafe.calls,
    score: cafeScore(d),
    great: greatRun(d),
    count: soundCalls(d),
    best: d.closed ? 0 : Math.max(0, Math.round(made)),
    icon: d.closed ? '📉' : '☕',
    title: d.closed ? (made > 0 ? `Closed, with ${cash(made)} of profit on paper` : 'The café ran out of cash') : `You ${made >= 0 ? 'made' : 'lost'} ${cash(Math.abs(made))}`,
    cause: `${soundCalls(d)} of your ${n} decisions were sound. ${d.closed ? 'The profit was real, but the cash was not there when the bills came.' : d.strikes ? `The tank ran dry ${d.strikes === 1 ? 'once' : 'twice'}.` : 'Every bill was paid on time.'}`,
    takeaway: cafeTakeaway(d),
    summary: `Ran the Corner Café for ${Math.min(d.weeks, Math.ceil(d.t))} weeks: ${cash(made, true)}.`,
  });
}
export { openOffer, pending, stepCafe };
