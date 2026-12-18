/** Storm Desk, the run: opens the company, passes choices to the rules and pays out at the end. Scene: StormScene.tsx, papers: StormHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { CAPITAL, bind, buyCover, goodSeasons, nextSeason, quote, roe, setLayer, startStorm, stormScore, stormTakeaway, type Desk, type QuoteId, type StormEvent } from '@/game/sims/stormDesk';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, settleRun } from './jobRun';

export const STORM = 'storm-desk';
export const STORM_SCENE = `shift:${STORM}`;

export const storm: {
  run: Desk | null;
  pick: number | null;
  say: string;
  ready: boolean;
  leaving: number;
  /** When each port was last hit, for the flash. */
  hit: Record<number, number>;
  fast: boolean;
} = { run: null, pick: null, say: '', ready: false, leaving: 0, hit: {}, fast: false };

export const mil = (v: number, sign = false) => `${v < -0.04 ? '-' : sign && v > 0.04 ? '+' : ''}$${Math.abs(v).toFixed(1)}M`;

export function startStormRun() {
  const w = getWorld();
  if (!w) return;
  storm.run = startStorm(career(STORM, servedAt(w, STORM)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(STORM));
  Object.assign(storm, { pick: null, say: '', ready: false, leaving: 0, hit: {}, fast: false });
  enterShiftRoom(STORM, STORM_SCENE);
}
export function openPort(id: number | null) {
  if (!storm.run || storm.run.phase !== 'price' || storm.pick === id) return;
  storm.pick = id;
  playSfx('click');
}
export function setQuote(id: number, q: QuoteId) {
  if (!storm.run) return;
  quote(storm.run, id, q);
  playSfx('pop');
}
export function pickLayer(l: number) {
  if (!storm.run) return;
  setLayer(storm.run, l);
  playSfx('pop');
}
export function sendQuotes() {
  const d = storm.run;
  if (!d || !bind(d)) {
    playSfx('error');
    return;
  }
  const asked = d.risks.filter((k) => k.quote).length;
  const got = d.risks.filter((k) => k.bound).length;
  storm.pick = null;
  storm.say = !asked ? 'You insured nobody this season.' : got === asked ? `All ${got} ${got === 1 ? 'port' : 'ports'} signed.` : `${got} of ${asked} ports signed. The others found it too dear.`;
  playSfx('star');
}
export function lastMinute() {
  if (storm.run && buyCover(storm.run)) {
    storm.say = 'Covered. Most of what this storm still does is someone else\'s bill.';
    playSfx('coin');
  }
}
export function onStorm(events: StormEvent[]) {
  const d = storm.run;
  if (!d) return;
  for (const e of events) {
    if (e.kind === 'born') {
      storm.say = 'A storm has formed in the east.';
      playSfx('whoosh');
    }
    if (e.kind === 'hit') {
      const k = d.risks.find((r) => r.port.id === e.id)!;
      storm.hit[e.id] = performance.now();
      storm.say = k.bound ? `${k.port.name} is hit. Claims are coming in.` : `${k.port.name} is hit. You do not insure it.`;
      playSfx(k.bound ? 'wrong' : 'pop');
    }
    if (e.kind === 'gone') storm.say = 'The storm has passed.';
    if (e.kind === 'calm') {
      storm.say = '';
      storm.fast = false;
      playSfx(d.seasons[d.seasons.length - 1].profit > 0 ? 'cash' : 'wrong');
    }
  }
}
export function nextUp() {
  const d = storm.run;
  if (!d) return;
  nextSeason(d);
  if (d.phase === 'over') storm.leaving = performance.now();
  playSfx('click');
}
/** Leave early: seasons already finished still count. */
export function leaveStorm() {
  const d = storm.run;
  if (!d || storm.leaving) return;
  d.phase = 'over';
  storm.leaving = performance.now();
}
export function endStorm() {
  const d = storm.run;
  if (!d) return;
  storm.run = null;
  const gain = d.capital - CAPITAL;
  const played = d.seasons.length > 0;
  const n = d.seasons.length;
  settleRun(STORM, {
    score: stormScore(d),
    count: goodSeasons(d),
    best: played ? Math.max(0, Math.round(gain * 10) / 10) : 0,
    icon: gain >= 0 ? '🌀' : '📉',
    title: d.closed ? 'The regulator closed your company' : played ? `You ${gain >= 0 ? 'made' : 'lost'} ${mil(Math.abs(gain))}` : 'You left before the first season',
    cause: played ? `$${CAPITAL}M of capital became ${mil(d.capital)} in ${n} ${n === 1 ? 'season' : 'seasons'}, ${(roe(d) * 100).toFixed(0)}% a season. ${goodSeasons(d)} made a profit.` : '',
    takeaway: stormTakeaway(d),
    summary: `Insured island ports through ${n} storm seasons: ${mil(gain, true)}.`,
  });
}
