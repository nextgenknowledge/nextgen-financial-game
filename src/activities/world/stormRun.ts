/** Storm Desk, the run: opens the company, passes choices to the rules and pays out at the end. Scene: StormScene.tsx, papers: StormHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { greatRun, CAPITAL, bind, buyCover, goodSeasons, nextSeason, premiumOf, priceRatio, quote, roe, setLayer, startStorm, stormScore, stormTakeaway, wellJudged, type Desk, type QuoteId, type StormEvent } from '@/game/sims/stormDesk';
import { clearFeedback, guard, money, verdict, type Call } from './feedback';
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
  /** What each port and each reinsurance deal made or lost, season by season. */
  calls: Call[];
} = { calls: [], run: null, pick: null, say: '', ready: false, leaving: 0, hit: {}, fast: false };

export const mil = (v: number, sign = false) => `${v < -0.04 ? '-' : sign && v > 0.04 ? '+' : ''}$${Math.abs(v).toFixed(1)}M`;

export function startStormRun() {
  const w = getWorld();
  if (!w) return;
  storm.run = startStorm(career(STORM, servedAt(w, STORM)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(STORM), w.difficulty);
  Object.assign(storm, { calls: [], pick: null, say: '', ready: false, leaving: 0, hit: {}, fast: false });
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
  if (!d) return;
  const thin = d.risks.find((k) => k.quote && priceRatio(k) < 1.15);
  guard(
    !d.risks.some((k) => k.quote)
      ? { title: 'You have not offered to insure anyone', text: 'With no ports insured, you earn nothing this season. Look for a port with a green price.' }
      : thin && { title: `${thin.port.name} pays too little`, text: 'Storms are likely to cost you about as much as this port pays. Ask for more, or leave it out.' },
    bindQuotes,
  );
}
function bindQuotes() {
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
  if (got) money(d.live.premium, mil(d.live.premium, true), { note: 'premiums collected' });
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
      if (k.bound) {
        const cost = e.cost;
        verdict({ tone: 'bad', stamp: `${k.port.name} hit`, why: d.covered ? 'Your last-minute cover pays most of this.' : `You insured it, so you pay for the damage. You charged ${mil(premiumOf(k))} for this risk.` });
        money(-cost, mil(-cost), { note: 'and rising while the storm is near', at: [k.port.x, 0.9, k.port.z] });
      } else playSfx('pop');
    }
    if (e.kind === 'gone') storm.say = 'The storm has passed.';
    if (e.kind === 'calm') {
      storm.say = '';
      storm.fast = false;
      onSeason(d);
    }
  }
}
/** The season's accounts: one result, and a note of what each port did for the end. */
function onSeason(d: Desk) {
  const s = d.seasons[d.seasons.length - 1];
  for (const k of d.risks) if (k.bound) {
    const v = premiumOf(k) - k.lost;
    storm.calls.push({ label: `${k.port.name}, season ${d.season}`, value: v, text: mil(v, true) });
  }
  const re = s.recovered - s.reinsurance;
  if (s.reinsurance > 0) storm.calls.push({ label: `Reinsurance, season ${d.season}`, value: re, text: mil(re, true) });
  if (s.premium < 0.1) return;
  const good = s.profit >= 0;
  verdict({
    tone: good ? 'good' : 'bad', stamp: good ? 'Profitable season' : 'Costly season',
    why: good ? (s.claims < 0.1 ? 'No storm hit your ports, so you keep the premiums.' : 'Your premiums covered the storm damage and left some over.') : s.recovered > 0 ? 'Claims were bigger than your premiums. Reinsurance paid part of them.' : 'Claims were bigger than your premiums, and you paid all of them yourself.',
    rows: [{ label: 'Your capital', from: mil(d.capital - s.profit), to: mil(d.capital), tone: good ? 'good' : 'bad' }],
  });
  money(s.profit, mil(s.profit, true), { big: true });
}
export function nextUp() {
  const d = storm.run;
  if (!d) return;
  clearFeedback();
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
    calls: storm.calls,
    score: stormScore(d),
    great: greatRun(d),
    judged: played ? wellJudged(d) : undefined,
    count: goodSeasons(d),
    best: played ? Math.max(0, Math.round(gain * 10) / 10) : 0,
    icon: gain >= 0 ? '🌀' : '📉',
    title: d.closed ? 'The regulator closed your company' : played ? `You ${gain >= 0 ? 'made' : 'lost'} ${mil(Math.abs(gain))}` : 'You left before the first season',
    cause: played ? `$${CAPITAL}M of capital became ${mil(d.capital)} in ${n} ${n === 1 ? 'season' : 'seasons'}, ${(roe(d) * 100).toFixed(0)}% a season. ${goodSeasons(d)} made a profit.` : '',
    takeaway: stormTakeaway(d),
    summary: `Insured island ports through ${n} storm seasons: ${mil(gain, true)}.`,
  });
}
