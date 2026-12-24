/** Policy Band, the run: buying and selling your dollar, the path, what each year came to, and the pay. Scene: BandScene.tsx, controls: BandHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { PATHS, bandScore, bandTakeaway, flown, isSteady, latest, nextYear, openBand, recentre, setPath, steadyYears, takeOff, year, type Band, type BandEvent, type Path, type Year } from '@/game/sims/policyBand';
import { celebrate, clearFeedback, guard, money, verdict, type Call } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const BAND = 'policy-band';
export const BAND_SCENE = `shift:${BAND}`;

export const band: {
  run: Band | null;
  say: string;
  tone: 'good' | 'bad' | 'plain';
  sayAt: number;
  ready: boolean;
  leaving: number;
  calls: Call[];
  /** Year and event a hint has been given for, so it comes once. */
  hinted: string;
} = { run: null, say: '', tone: 'plain', sayAt: 0, ready: false, leaving: 0, calls: [], hinted: '' };

export const bn = (v: number, sign = false) => `${v <= -0.5 ? '-' : sign && v >= 0.5 ? '+' : ''}$${Math.abs(Math.round(v))}B`;
export const rate = (v: number) => `${Math.abs(v) < 0.05 ? '0.0' : v.toFixed(1)}%`;
const tell = (say: string, tone: 'good' | 'bad' | 'plain' = 'plain') => Object.assign(band, { say, tone, sayAt: performance.now() });

export function startBandRun() {
  const w = getWorld();
  if (!w) return;
  band.run = openBand(career(BAND, servedAt(w, BAND)).index, makeRng(Math.floor(Math.random() * 1e9)), w.difficulty, spendEdges(BAND));
  Object.assign(band, { say: '', tone: 'plain', sayAt: 0, ready: false, leaving: 0, calls: [], hinted: '' });
  enterShiftRoom(BAND, BAND_SCENE);
}

/** Held down: 1 buys your dollar, -1 sells it, 0 lets go. */
export function hold(way: -1 | 0 | 1) {
  const d = band.run;
  if (!d) return;
  if (way && (!band.ready || d.phase !== 'fly')) return;
  if (way && way !== d.push) playSfx(way > 0 && d.reserves <= 0 ? 'wrong' : 'pop');
  d.push = way;
}
export function steer(p: Path) {
  const d = band.run;
  if (!d || !band.ready || d.phase !== 'fly' || d.path === p || d.wait > 0) return;
  const n = latest(d);
  guard(d.path === d.need && { title: n && n.kind !== 'last' && d.t < n.to ? 'This will pass by itself' : 'The path is right as it is', text: n && n.kind !== 'last' && d.t < n.to ? 'Changing the path is for news that is here to stay. For a short gust, push up or down instead.' : `${PATHS[p].name} ${PATHS[p].does}, and prices are heading for 2% already.` }, () => {
    if (setPath(d, p)) {
      playSfx('whoosh');
      tell(p === 2 ? 'Steep: the band climbs faster. Imports get cheaper, so prices cool down.' : p === 0 ? 'Flat: the band stops climbing. Exports sell better, so prices pick up.' : 'Gentle: the band climbs slowly and prices settle.');
    }
  });
}
export function shift() {
  const d = band.run;
  if (!d || !band.ready || !recentre(d)) return;
  playSfx('unlock');
  tell('You moved the whole band. Traders will trust it less for the rest of the year.');
}
export function launch() {
  const d = band.run;
  if (d && band.ready && takeOff(d)) playSfx('whoosh');
}
export function onwards() {
  const d = band.run;
  if (!d || d.phase !== 'done') return;
  playSfx('click');
  clearFeedback();
  band.say = '';
  nextYear(d);
  if ((d.phase as Band['phase']) === 'over') band.leaving ||= performance.now();
}
export function carryOn() {
  const d = band.run;
  if (d?.phase === 'ready') launch();
  else if (d?.phase === 'done') onwards();
}

function result(d: Band, y: Year) {
  const o = y.out!;
  const rows = [
    { label: 'Reserves', from: bn(o.from), to: bn(o.to), tone: o.to < o.from - 12 ? ('bad' as const) : undefined },
    { label: 'Price rises', from: rate(2), to: rate(o.price), tone: Math.abs(o.price - 2) > 1 ? ('bad' as const) : undefined },
  ];
  band.calls.push({ label: `Year ${d.i + 1}, ${isSteady(y) ? 'steady' : o.worst === 'band' ? 'band broken' : o.worst === 'price' ? 'prices drifted' : 'reserves drained'}`, value: Math.round(o.score - 60), text: `prices ${rate(o.price)}` });
  const bad = o.score < 40 ? ('bad' as const) : ('warn' as const);
  if (isSteady(y)) {
    verdict({ tone: 'good', stamp: 'Steady year', why: o.beaten ? 'You held the band through an attack, and the speculators paid for it.' : o.breaks ? 'The band broke once, but you got things back under control.' : 'The dollar stayed in its band, and shoppers hardly noticed prices move.', rows });
    celebrate();
  } else if (o.worst === 'band' || !o.worst) verdict({ tone: bad, stamp: 'Band broken', why: `Your dollar left the band ${o.breaks === 1 ? 'once' : `${o.breaks} times`}, and speculators made money${o.breaks === 1 ? '' : ' each time'}. Push back before the edge.`, rows });
  else if (o.worst === 'price') verdict({ tone: bad, stamp: o.price >= 2 ? 'Prices climbed' : 'Prices sagged', why: o.price >= 2 ? 'The path was too flat for the news, so everything from abroad cost more.' : 'The path was too steep for the news, so exporters lost sales and prices sank.', rows });
  else verdict({ tone: bad, stamp: 'Reserves drained', why: 'You spent dollars fighting a push that needed a new path, or that would have passed by itself.', rows });
  if (!isSteady(y)) playSfx('wrong');
}
export function onBand(events: BandEvent[]) {
  const d = band.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'news') playSfx(e.n.kind === 'attack' ? 'alarm' : 'bill');
    else if (e.kind === 'passed') {
      if (d.entry && e.n.kind === 'pass') tell('That one has blown over. The dollar drifts back a little.');
    } else if (e.kind === 'break') {
      money(-e.loss, bn(-e.loss), { note: 'to speculators', at: [0, e.way * 1.6, 0.6] });
      tell(e.way < 0 ? 'The band broke! Buy your dollar to get back in.' : 'The band broke! Sell your dollar to get back in.', 'bad');
    } else if (e.kind === 'back') {
      playSfx('correct');
      tell('Back in the band.', 'good');
    } else if (e.kind === 'beaten') {
      money(e.gain, bn(e.gain, true), { note: 'speculators gave up', at: [0, 0.6, 0.8] });
      tell('The band held! The speculators lost their bet.', 'good');
    } else if (e.kind === 'empty') {
      playSfx('wrong');
      tell('No reserves left. You cannot hold the dollar up any more!', 'bad');
    } else if (e.kind === 'result') result(d, e.y);
  }
  // Entry: say so when the path is what needs to change
  const n = latest(d);
  const key = `${d.i}:${n?.from}`;
  if (d.entry && d.phase === 'fly' && n && d.path !== d.need && d.t > n.from + 4.5 && band.hinted !== key) {
    band.hinted = key;
    tell(d.need > d.path ? 'Prices are climbing. This will not pass, so make the path steeper!' : 'Prices are sinking. This will not pass, so make the path flatter!', 'bad');
  }
}

/** Leave early: years already finished still count. */
export function leaveBand() {
  const d = band.run;
  if (!d || band.leaving) return;
  d.phase = 'over';
  band.leaving = performance.now();
}
export function endBand() {
  const d = band.run;
  if (!d) return;
  band.run = null;
  clearFeedback();
  const n = flown(d).length;
  const good = steadyYears(d);
  settleRun(BAND, {
    calls: band.calls,
    score: bandScore(d),
    count: good,
    best: Math.round(d.reserves),
    icon: '🏛️',
    title: n ? `${good} of ${d.years.length} years were steady` : 'The balloon never flew',
    cause: n ? `You finished with ${bn(d.reserves)} in reserve and prices rising ${rate(d.price)} a year.` : 'Come back when you are ready to fly.',
    takeaway: bandTakeaway(d),
    summary: `Ran the central bank for ${n} ${n === 1 ? 'year' : 'years'}, ${good} of them steady.`,
  });
}
export { year };
