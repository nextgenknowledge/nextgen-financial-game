/** Trade Finance Docks, the run: passes choices to the rules, says how each one went and pays out at the end. Scene: DocksScene.tsx, papers: DocksHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { greatRun, CAPITAL, CURRENCIES, METHODS, METHOD_IDS, RESALE, advanceOf, atSea, bestFor, check, decline, dockScore, dockTakeaway, docked, finance, foreign, hedgePrice, lockRate, of, openDock, profit, sellDebt, shouldSell, soundDeals, swinging, type Dock, type DockEvent, type FeeId, type Method, type Ship } from '@/game/sims/tradeDocks';
import { clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const DOCKS = 'trade-docks';
export const DOCKS_SCENE = `shift:${DOCKS}`;

export const docks: {
  run: Dock | null;
  pick: number | null;
  method: Method | null;
  fee: FeeId;
  lock: boolean;
  say: string;
  bad: boolean;
  sayAt: number;
  ready: boolean;
  leaving: number;
  calls: Call[];
} = { run: null, pick: null, method: null, fee: 'normal', lock: false, say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [] };

/** $6.5M, or $320K below a million. */
export const usd = (m: number, sign = false) => {
  const a = Math.abs(m);
  const t = a < 0.0005 ? '$0' : a < 0.9995 ? `$${Math.round(a * 1000)}K` : `$${a.toFixed(1)}M`;
  return `${m < -0.0005 ? '-' : sign && m > 0.0005 ? '+' : ''}${t}`;
};
const tell = (say: string, bad = false) => Object.assign(docks, { say, bad, sayAt: performance.now() });

export function startDocksRun() {
  const w = getWorld();
  if (!w) return;
  docks.run = openDock(career(DOCKS, servedAt(w, DOCKS)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(DOCKS), w.difficulty);
  Object.assign(docks, { pick: null, method: null, fee: 'normal', lock: false, say: '', bad: false, sayAt: 0, ready: false, leaving: 0, calls: [] });
  enterShiftRoom(DOCKS, DOCKS_SCENE);
}

export const picked = (): Ship | null => {
  const s = docks.pick === null ? null : docks.run?.ships[docks.pick];
  return s?.state === 'docked' ? s : null;
};
export function openShip(id: number | null, quiet = false) {
  if (!docks.run || docks.pick === id) return;
  if (id !== null && docks.run.ships[id]?.state !== 'docked') return;
  Object.assign(docks, { pick: id, method: null, fee: 'normal', lock: false });
  if (!quiet) playSfx('click');
}
export function pickMethod(m: Method) {
  if (!picked()) return;
  docks.method = m;
  playSfx('pop');
}
export function pickFee(f: FeeId) {
  docks.fee = f;
  playSfx('pop');
}
export function toggleLock() {
  const s = picked();
  if (!s || !foreign(s)) return;
  docks.lock = !docks.lock;
  playSfx('pop');
}
export function checkPapers() {
  const s = picked();
  if (docks.run && s && check(docks.run, s.id)) playSfx('click');
}

const whoPays = (s: Ship, m: Method) => (m === 'lc' ? `${of(s.buyer)} bank` : m === 'invoice' ? s.buyer : s.seller);
/** Can the one who owes you be counted on? What the papers show, not hidden facts. */
export const trust = (s: Ship, m: Method): 'green' | 'yellow' | 'red' => {
  if (m === 'lc') return s.bank === 'sound' ? 'green' : 'red';
  const g = m === 'invoice' ? s.buyerGrade : s.sellerGrade;
  return g === 'strong' ? 'green' : g === 'fair' ? 'yellow' : 'red';
};

export function sendShip() {
  const d = docks.run;
  const s = picked();
  const m = docks.method;
  if (!d || !s || !m || s.checking > 0) return;
  if (d.cash < advanceOf(s, m)) {
    playSfx('error');
    tell('Not enough money to lend yet. Wait for a ship to pay you back.', true);
    return;
  }
  const light = trust(s, m);
  guard(
    light !== 'green'
      ? { title: `Can ${whoPays(s, m)} pay you back?`, text: `The light is ${light}. If they do not pay, you lose about ${usd(advanceOf(s, m) * (m === 'invoice' ? 0.7 : 1))} to earn a small fee.` }
      : !docks.lock && swinging(d, s.cur) && { title: `The ${CURRENCIES[s.cur].short.toLowerCase()} is swinging`, text: `If it drops while the ship is at sea, you get less money back. Locking the rate costs ${usd(hedgePrice(d, s))}.` },
    () => send(d, s, m),
  );
}
function send(d: Dock, s: Ship, m: Method) {
  const lock = docks.lock;
  const top = bestFor(d, s);
  const out = finance(d, s.id, m, docks.fee, lock);
  if (!out || out === 'short') return;
  openShip(null, true);
  if (out === 'refused') {
    playSfx('wrong');
    verdict({ tone: 'warn', stamp: 'They said no', why: s.mood === 'rival' ? `${s.seller} took the other bank's offer. A lower fee would have had a better chance.` : `${s.seller} thought your fee was too high.` });
    return;
  }
  playSfx('whoosh');
  const cash = { label: 'Money to lend', from: usd(d.cash + advanceOf(s, m)), to: usd(d.cash) };
  if (s.sound) {
    verdict({ tone: 'good', stamp: 'Sound deal', why: `${whoPays(s, m)} pays you back, and can be trusted to.${lock ? ' The exchange rate is locked.' : ''}`, rows: [cash] });
    return;
  }
  const why =
    trust(s, m) !== 'green' ? `${whoPays(s, m)} has to pay you back, and may not be able to.${top ? ` ${whoPays(s, top.m)} was the safer choice.` : ' Nobody here could be trusted to pay.'}`
    : s.fake || (m === 'lc' && s.flawed && !s.checked) ? 'You did not check the papers. If something is wrong with them, nobody has to pay you.'
    : m === 'loan' && s.buyerGrade === 'weak' && !d.entry ? `If ${s.buyer} does not pay ${s.seller}, the loan may not be repaid either.`
    : !lock && swinging(d, s.cur) ? `You will be paid in ${CURRENCIES[s.cur].name}, which are swinging, and the rate is not locked.`
    : top && METHODS[top.m].fee > METHODS[m].fee ? `Safe, but the fee is small. ${whoPays(s, top.m)} could be trusted too, for a bigger fee.`
    : 'It may still work out, but the fee is small for the risk you are taking.';
  verdict({ tone: 'warn', stamp: trust(s, m) === 'green' && !s.fake && s.got > 0 ? 'Could be better' : 'Risky', why, rows: [cash] });
}
export function turnDown() {
  const d = docks.run;
  const s = picked();
  if (!d || !s) return;
  const top = bestFor(d, s);
  guard(top && { title: 'This one could earn you money', text: `${whoPays(s, top.m)} has a green light, so there is a safe way to do this deal.` }, () => {
    if (!decline(d, s.id)) return;
    openShip(null, true);
    if (s.sound) {
      playSfx('star');
      verdict({ tone: 'good', stamp: s.fake ? 'Fake cargo stopped' : 'Good call', why: s.fake ? `There were no ${s.goods} on that ship. You just saved ${usd(s.value)}.` : 'Nobody in this deal could be counted on to pay you back.' });
    } else {
      playSfx('wrong');
      verdict({ tone: 'warn', stamp: 'Missed deal', why: top ? `${METHODS[top.m].name} would have worked: ${whoPays(s, top.m)} could be trusted to pay.` : 'There was a safe way to do this one.' });
    }
  });
}
export function lockAtSea(id: number) {
  const d = docks.run;
  const s = d?.ships[id];
  if (!d || !s) return;
  const price = hedgePrice(d, s);
  if (!lockRate(d, id)) return;
  playSfx('coin');
  tell(`Rate locked for ${s.buyer}, for ${usd(price)}.`);
}
export function sellAtSea(id: number) {
  const d = docks.run;
  const s = d?.ships[id];
  if (!d || !s || s.state !== 'sea') return;
  const wise = shouldSell(d, s);
  const from = d.cash;
  const v = sellDebt(d, id);
  if (v === null) return;
  docks.calls.push({ label: `Sold ${of(s.buyer)} debt`, value: v, text: usd(v, true) });
  verdict({ tone: wise ? 'good' : 'warn', stamp: wise ? 'Got out in time' : 'Sold too soon', why: wise ? `You took a small loss and passed the risk of ${s.buyer} not paying to another bank.` : `${whoPays(s, s.method!)} was still likely to pay you in full.`, rows: [{ label: 'Money to lend', from: usd(from), to: usd(d.cash) }] });
  money(v, usd(v, true), { note: `another bank paid ${Math.round(RESALE * 100)}% of it`, mini: true });
}

/** Where the ships end up, for the coins in the scene. */
const FAR: [number, number, number] = [-6.5, 1.4, -1];
export function onDock(events: DockEvent[]) {
  const d = docks.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'over') {
      docks.leaving ||= performance.now();
      openShip(null, true);
      continue;
    }
    if ('cur' in e) {
      const c = CURRENCIES[e.cur].short.toLowerCase();
      playSfx(e.kind === 'calm' ? 'pop' : 'bill');
      if (e.kind === 'swing') tell(`Japan's central bank surprised everyone. The ${c} is swinging now.`, true);
      if (e.kind === 'rumour') tell(`Rumour: the ${c} is about to crash. Lock your rates before it does.`, true);
      if (e.kind === 'crash') tell(`The ${c} is crashing.`, true);
      if (e.kind === 'calm') tell(`The ${c} has stopped falling.`);
      continue;
    }
    const s = d.ships[e.id];
    if (e.kind === 'dock') {
      playSfx('pop');
      // After the first ship, the next one opens itself when nothing else is up
      if (docks.pick === null && d.ships.some((k) => k.state !== 'due' && k.state !== 'docked')) openShip(s.id, true);
    }
    if (e.kind === 'left') {
      if (docks.pick === s.id) openShip(null, true);
      if (s.best > 0) verdict({ tone: 'warn', stamp: 'They left', why: `${s.seller} got tired of waiting and went to another bank.` });
    }
    if (e.kind === 'checked') {
      playSfx(s.fake ? 'wrong' : 'star');
      tell(s.fake ? `The shipping line has never heard of this cargo. ${s.seller} made it up.` : s.flawed ? 'The papers had a mistake. It is fixed now, so the bank has to pay.' : 'The papers are in order.', s.fake);
    }
    if (e.kind === 'trouble') {
      playSfx('bill');
      const you = s.method === 'lc' ? `Their bank still owes you.` : s.method === 'invoice' ? 'They owe you this money.' : `${s.seller} is counting on their money.`;
      tell(`${s.buyer} is closing stores. ${you}`, true);
    }
    if (e.kind === 'paid') {
      docks.calls.push({ label: `${s.seller}, ${METHODS[s.method!].name.toLowerCase()}`, value: s.result, text: usd(s.result, true) });
      const fell = s.result < 0;
      if (fell) verdict({ tone: 'bad', stamp: 'Paid, but worth less', why: `${s.buyer} paid in full, but the ${CURRENCIES[s.cur].short.toLowerCase()} fell and you had not locked the rate.` });
      money(s.result, usd(s.result, true), { note: `${whoPays(s, s.method!)} paid you back`, at: FAR, mini: fell });
    }
    if (e.kind === 'lost') {
      docks.calls.push({ label: `${s.seller}, ${METHODS[s.method!].name.toLowerCase()}`, value: s.result, text: usd(s.result, true) });
      const why = s.fake ? `There was no cargo on that ship. ${s.seller} made up the papers and vanished with the money.`
        : s.method === 'lc' ? (s.flawed && !s.checked ? `The papers had a mistake, so ${of(s.buyer)} bank refused to pay, and ${s.buyer} could not.` : `${of(s.buyer)} bank ran out of money.`)
        : s.method === 'invoice' ? `${s.buyer} could not pay. You had only paid 85% up front, so you got a little back.` : `${s.seller} could not pay back the loan, and there was nothing behind it.`;
      verdict({ tone: 'bad', stamp: s.fake ? 'Fraud' : 'Not paid', why, rows: [{ label: 'Profit so far', from: usd(profit(d) - s.result, true), to: usd(profit(d), true), tone: 'bad' }] });
      money(s.result, usd(s.result), { note: s.sound ? 'a good risk that went wrong' : 'gone', at: FAR });
    }
  }
}

/** Leave early: deals already made still count. */
export function leaveDocks() {
  const d = docks.run;
  if (!d || docks.leaving) return;
  d.phase = 'over';
  docks.leaving = performance.now();
}
export function endDocks() {
  const d = docks.run;
  if (!d) return;
  docks.run = null;
  clearFeedback();
  const made = profit(d);
  const sound = soundDeals(d);
  const lost = d.ships.filter((s) => s.state === 'lost').length;
  const unread = d.ships.filter((s) => s.method === 'lc' && s.flawed && !s.checked && !s.sound).length;
  settleRun(DOCKS, {
    calls: docks.calls,
    score: dockScore(d),
    great: greatRun(d),
    count: d.sent ? sound : 0,
    best: Math.max(0, Math.round(made * 1000)),
    icon: made >= 0 ? '🚢' : '📉',
    title: d.closed ? 'Head office closed your desk' : d.sent ? `You ${made >= 0 ? 'made' : 'lost'} ${usd(Math.abs(made))}` : 'No ships left the dock',
    cause: d.sent ? `You paid for ${d.sent} of ${d.ships.length} ships with $${CAPITAL}M to lend. ${lost ? `${lost} ${lost === 1 ? 'was' : 'were'} never paid back. ` : ''}${sound} of ${d.ships.length} choices were sound.${unread ? ` ${unread === 1 ? 'One letter of credit' : `${unread} letters of credit`} went out with mistakes in the papers, which cost you the most. Check papers before you trust a bank's promise.` : ''}` : '',
    takeaway: dockTakeaway(d),
    summary: `Financed ${d.sent} ships out of Hong Kong: ${usd(made, true)}.`,
  });
}
export { METHOD_IDS, atSea, docked };
