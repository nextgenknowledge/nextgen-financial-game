/** Seed Street, the run: starts a fund, passes choices to the rules and pays out at the end. Scene: StreetScene.tsx, papers: StreetHud.tsx. */
import { getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { makeRng } from '@/game/rng';
import { career, servedAt } from '@/game/cityJobs';
import { FUND, PITCH_YEARS, YEARS, answer, backed, closeYear, decide, fund, fundIrr, fundScore, fundTakeaway, luckyFund, marks, multiple, nextYear, pitchLight, pitching, question, result, startFund, wellJudged, winners, type AskId, type Street } from '@/game/sims/ventureFund';
import { clearFeedback, guard, money, verdict } from './feedback';
import { spendEdges } from '../kinds/games/career';
import { enterShiftRoom, judgedText, settleRun } from './jobRun';

export const STREET = 'seed-street';
export const STREET_SCENE = `shift:${STREET}`;

export const street: {
  run: Street | null;
  /** The startup on the card and under the camera. */
  pick: number | null;
  ready: boolean;
  leaving: number;
  /** Bumped when buildings should redraw. */
  beat: number;
} = { run: null, pick: null, ready: false, leaving: 0, beat: 0 };

export const usd = (v: number) => (Math.abs(v) >= 100 ? `$${v.toFixed(0)}M` : `$${v.toFixed(1)}M`);

export function startStreetRun() {
  const w = getWorld();
  if (!w) return;
  street.run = startFund(career(STREET, servedAt(w, STREET)).index, makeRng(Math.floor(Math.random() * 1e9)), spendEdges(STREET), w.difficulty);
  Object.assign(street, { pick: null, ready: false, leaving: 0, beat: street.beat + 1 });
  enterShiftRoom(STREET, STREET_SCENE);
}

export function choose(id: number | null) {
  const s = street.run;
  if (!s || s.queue.length || street.pick === id) return;
  street.pick = id;
  playSfx('click');
}
export function askFounder(a: AskId) {
  const s = street.run;
  if (!s || street.pick === null || !question(s, street.pick, a)) return;
  const t = answer(s.firms[street.pick], a).tone;
  playSfx(t === 'good' ? 'coin' : t === 'bad' ? 'wrong' : 'pop');
}
export function cheque(v: number) {
  const s = street.run;
  if (!s || street.pick === null) return;
  const id = street.pick;
  const f = s.firms[id];
  const l = pitchLight(f);
  guard(
    v > 0 && !f.paid
      ? !l
        ? { title: 'You have not asked anything yet', text: 'The pitch only shows the good side. Ask a question or two before you put money in.' }
        : l === 'red' && { title: 'The answers were not good', text: `${f.name} has trouble under the surface. Most startups like this run out of money.` }
      : null,
    () => playSfx(fund(s, id, v) ? (v ? 'cash' : 'click') : 'error'),
  );
}
const follow = (s: Street) => {
  street.pick = s.queue[0]?.id ?? null;
  street.beat++;
};
export function endYear() {
  const s = street.run;
  if (!s || s.phase !== 'pitch') return;
  guard(pitching(s).length > 0 && s.year >= PITCH_YEARS && !backed(s).length && { title: 'You have not backed anyone', text: 'This is the last year startups pitch. A fund that never invests cannot win.' }, () => finishYear(s));
}
function finishYear(s: Street) {
  const before = s.cash + marks(s);
  const alive = backed(s).filter((f) => f.status !== 'dead').length;
  closeYear(s);
  follow(s);
  const now = s.cash + marks(s);
  const d = now - before;
  const died = backed(s).filter((f) => f.status === 'dead').length - (backed(s).length - alive);
  const best = backed(s).filter((f) => f.status === 'live').sort((a, b) => b.grew - a.grew)[0];
  if (Math.abs(d) < 0.05) {
    playSfx('star');
    return;
  }
  verdict({
    tone: d > 0 ? 'good' : died ? 'bad' : 'warn', stamp: d > 0 ? 'A good year' : died ? 'Startup failed' : 'A slow year',
    why: died ? `${died === 1 ? 'One startup' : `${died} startups`} ran out of cash. That is normal: a winner has to pay for them.` : best ? `${best.name} ${best.grew >= 0 ? 'grew' : 'shrank'} ${Math.abs(best.grew * 100).toFixed(0)}% this year, ${best.grew > 0.5 ? 'which pulls the whole fund up.' : 'the best of your startups.'}` : 'Your startups are worth less than last year.',
    rows: [{ label: 'Your fund', from: usd(before), to: usd(now), tone: d > 0 ? 'good' : 'bad' }],
  });
  money(d, `${d > 0 ? '+' : '-'}${usd(Math.abs(d))}`, { big: d > 4 });
}
export function settleChoice(yes: boolean) {
  const s = street.run;
  if (!s) return;
  const d = s.queue[0];
  const f = d && s.firms[d.id];
  const own = f?.own ?? 0;
  const n = decide(s, yes);
  if (n && d.kind === 'offer' && yes) {
    const g = d.yours - f.paid;
    const even = Math.abs(g) < 0.05;
    verdict({ tone: even ? 'warn' : g > 0 ? 'good' : 'bad', stamp: even ? 'Money back' : g > 0 ? 'Cashed out' : 'Sold at a loss', why: `You put ${usd(f.paid)} into ${f.name} and got ${usd(d.yours)} back, ${(d.yours / f.paid).toFixed(1)}x your money.` });
    if (!even) money(g, `${g >= 0 ? '+' : '-'}${usd(Math.abs(g))}`, { big: g > 2 });
  } else if (n && d.kind === 'raise') {
    const kept = f.own >= own - 1e-6;
    verdict({ tone: kept ? 'good' : 'warn', stamp: kept ? 'Share kept' : 'Diluted', why: kept ? `You put in ${usd(d.yours)} more, so your slice of ${f.name} stays the same size.` : `New investors got new shares, so your slice of ${f.name} shrank.`, rows: [{ label: 'You own', from: `${(own * 100).toFixed(1)}%`, to: `${(f.own * 100).toFixed(1)}%`, tone: kept ? 'good' : 'warn' }] });
    playSfx(kept ? 'coin' : 'click');
  } else if (n) playSfx('click');
  follow(s);
}
export function onNextYear() {
  const s = street.run;
  if (!s || s.phase !== 'decide' || s.queue.length) return;
  clearFeedback();
  nextYear(s);
  street.beat++;
  if ((s.phase as string) === 'over') {
    street.pick = null;
    street.leaving = performance.now();
    playSfx('levelup');
    return;
  }
  street.pick = pitching(s)[0]?.id ?? null;
  playSfx('click');
}
/** Leave early: the fund is paid on what it is worth today. */
export function leaveStreet() {
  if (!street.run || street.leaving) return;
  street.run.phase = 'over';
  street.pick = null;
  street.leaving = performance.now();
}

export function endStreet() {
  const s = street.run;
  if (!s) return;
  street.run = null;
  const x = multiple(s);
  const b = backed(s);
  // Leaving in the first year counts for nothing, or cash sitting still would score
  const played = s.year > 1;
  settleRun(STREET, {
    calls: played ? b.map((f) => { const g = result(f) * f.paid - f.paid; return { label: `Backed ${f.name}`, value: g, text: `${g >= 0 ? '+' : '-'}${usd(Math.abs(g))}` }; }) : [],
    score: played ? fundScore(s) : 0,
    count: played ? winners(s) : 0,
    best: played ? Math.round(x * 10) / 10 : 0,
    icon: x >= 1 ? '🌁' : '📉',
    title: played ? `The fund returned ${x.toFixed(1)}x` : 'You left before the first year closed',
    cause: b.length ? `$${FUND}M became ${usd(x * FUND)} in ${s.year >= YEARS ? YEARS : s.year} years, ${(fundIrr(s) * 100).toFixed(0)}% a year. ${b.length} backed, ${winners(s)} made 3x or more, ${b.filter((f) => f.status === 'dead').length} ran out of cash. ${luckyFund(s) ? 'Luck did a lot of the work, and a great return still earns a star. Sounder picks earn the rest.' : judgedText(wellJudged(s))}` : 'No startups backed.',
    takeaway: fundTakeaway(s),
    summary: `Ran a $${FUND}M venture fund to ${x.toFixed(1)}x, backing ${b.length} startups.`,
  });
}
