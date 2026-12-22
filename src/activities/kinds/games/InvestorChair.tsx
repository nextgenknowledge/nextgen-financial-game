'use client';
/**
 * The Investor's Chair (Startup Pitch Theater): eight quick pitches. Slide the equity you want for
 * the founder's ask, haggle, pass, or lose the deal to a rival. Then five years fly by and the
 * outcomes land one at a time. Model: src/game/sims/investorChair.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { FUND, PITCH_SECONDS as DECIDE, easyOffers, strengthLight, acceptCounter, chairScore, endValue, fastForward, fundMultiple, lossCause, newChair, offer, pass, pitch, pitchesOver, takeaway, valuation, type ChairState } from '@/game/sims/investorChair';
import { activeUnlocks } from './career';
import { Debrief, Light, Meters, News, Progress, book, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const big = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1000)}K`);
const MARKET = { small: 'Small market', medium: 'Medium market', huge: 'Huge market' } as const;

export default function InvestorChair(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Chair key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Chair({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<ChairState>(null as unknown as ChairState);
  const easy = isEntry();
  const PITCH_SECONDS = easy ? 25 : DECIDE + 3;
  if (!s.current) s.current = newChair(rng, { level: easy ? 'entry' : 'advanced', growth: activeUnlocks('investor-chair').some((u) => u.name === 'Growth rounds') });
  const PITCHES = s.current.startups.length;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [pct, setPct] = useState(() => pitch(s.current)!.askPct);
  const [note, setNote] = useState<Note | null>({ text: `You have ${usd(FUND)} to invest. Each founder asks for money in exchange for a slice of their company.${easy ? '' : ' Companies that take off sell new shares later, which shrinks every early slice.'}`, tone: 'info' });
  const [phase, setPhase] = useState<'pitch' | 'future'>('pitch');
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const m = fundMultiple(v);
    onEnd({
      edge: m >= 2,
      score: chairScore(v),
      won: chairScore(v) >= 45,
      icon: m >= 2 ? '🏆' : m >= 1 ? '🚀' : '💸',
      title: `Five years later: your ${usd(FUND)} fund is worth ${usd(endValue(v))} (${m.toFixed(1)}x)`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      summary: `${v.deals.length} startups backed, fund ${m.toFixed(1)}x.`,
    });
  };

  const nextPitch = () => {
    const v = s.current;
    t.current = 0;
    if (pitchesOver(v)) {
      fastForward(v, rng);
      setPhase('future');
      setNote({ text: v.deals.length ? 'Five years fly by…' : 'You backed no one. Five years fly by anyway…', tone: 'info' });
      playSfx('pop');
    } else setPct(pitch(v)!.askPct);
    refresh();
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    t.current += dt;
    if (phase === 'pitch') {
      if (t.current >= PITCH_SECONDS) {
        const p = pitch(v)!;
        pass(v);
        setNote({ stamp: 'Too slow', text: `${p.name} took another investor's money.`, tone: 'bad' });
        nextPitch();
      } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
    } else if (t.current >= 2.2) {
      t.current = 0;
      if (v.revealed < v.deals.length) {
        const d = v.deals[v.revealed++];
        const made = (d.value ?? 0) - d.amount;
        const m = d.multiple ?? 0;
        book(d.startup.name, made, d.outcome);
        if (Math.abs(made) < 0.5) playSfx('coin');
        setNote({ stamp: m >= 3 ? 'Big winner' : m < 0.5 ? 'Failed' : 'So-so', tone: m >= 3 ? 'good' : m < 0.5 ? 'bad' : 'info', text: `${d.startup.name}: ${d.outcome?.toLowerCase()}.${d.dilutedTo ? ` New investors bought in, so your ${d.pct}% became ${d.dilutedTo}%.` : m < 0.5 ? ' Most startups end this way.' : ''}`, rows: [{ label: 'Your money', from: usd(d.amount), to: usd(d.value ?? 0), tone: made >= 0 ? 'good' : 'bad' }] });
        refresh();
      } else finishRun();
    }
  }, true);

  const makeOffer = (want = pct) => {
    const v = s.current;
    const p = pitch(v);
    if (!p || phase !== 'pitch') return;
    guard(
      strengthLight(p) === 'bad'
        ? { title: 'This one looks weak', text: `${p.name} has ${p.growth < 10 ? 'slow sales' : p.team < 3 ? 'a team with little experience' : 'a small market'}. Weak startups fail most of the time, and you need money left for better ones.` }
        : want >= easyOffers(p)[2] && v.counter === null && { title: 'That is a big ask', text: `The founder wants to give ${p.askPct}%. Asking for ${want}% may offend them, and they could walk away.` },
      () => send(want),
    );
  };
  const send = (want: number) => {
    const v = s.current;
    const p = pitch(v);
    if (!p) return;
    const r = offer(v, want);
    if (r.kind === 'accepted') {
      flash(-p.ask, `Into ${p.name}`, true);
      setNote({ stamp: r.pct > p.askPct ? 'Good deal' : 'Deal', text: `${usd(p.ask)} for ${r.pct}% of ${p.name}${easy ? '' : ` (valuing it at ${big(valuation(p.ask, r.pct))})`}.`, tone: 'good', rows: r.pct !== p.askPct ? [{ label: 'Your slice', from: `${p.askPct}%`, to: `${r.pct}%`, tone: r.pct > p.askPct ? 'good' : 'bad' }] : undefined });
      nextPitch();
    } else if (r.kind === 'counter') (playSfx('pop'), setNote({ stamp: 'Counter', text: `${p.name}'s founder counters: ${usd(p.ask)} for ${r.pct}%. Accept, or try once more?`, tone: 'info' }), refresh());
    else if (r.kind === 'walked') (playSfx('wrong'), setNote({ stamp: 'Walked off', text: `The founder of ${p.name} left. You asked for too much of the company for that money.`, tone: 'bad' }), nextPitch());
    else if (r.kind === 'outbid') (playSfx('wrong'), setNote({ stamp: 'Outbid', text: `A rival investor offered ${usd(p.ask)} for just ${r.pct}%, and the founder took it.`, tone: 'bad' }), nextPitch());
    else setNote({ stamp: 'Out of money', text: 'Not enough money left in the fund for this one.', tone: 'bad' });
  };
  const takeCounter = () => {
    const v = s.current;
    const p = pitch(v);
    if (!p || v.counter === null) return;
    const c = v.counter;
    acceptCounter(v);
    flash(-p.ask, `Into ${p.name}`, true);
    setNote({ stamp: 'Deal', text: `You took the founder's counter: ${usd(p.ask)} for ${c}%.`, tone: 'good' });
    nextPitch();
  };
  const skip = () => {
    const v = s.current;
    if (!pitch(v) || phase !== 'pitch') return;
    pass(v);
    playSfx('click');
    setNote(null);
    nextPitch();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (phase !== 'pitch') return;
      if (easy && e.key.startsWith('Arrow') && e.key !== 'ArrowLeft') return;
      if (easy && (e.key === 'Enter' || e.key === ' ')) return;
      if (e.key === 'ArrowUp') setPct((x) => Math.min(60, x + 1));
      else if (e.key === 'ArrowDown') setPct((x) => Math.max(1, x - 1));
      else if (e.key === 'Enter' || e.key === ' ') makeOffer();
      else if (e.key.toLowerCase() === 'a' && s.current.counter !== null) takeCounter();
      else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'p') skip();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    const q = pitch(c);
    if (phase !== 'pitch' || !q) return 'Watch how each company did. One big winner can pay for several failures.';
    if (c.counter !== null) return `Accept ${c.counter}%. It is still more than the ${q.askPct}% they first offered.`;
    if (c.cash < q.ask) return 'You do not have enough left for this one. Pass.';
    const l = strengthLight(q);
    if (l === 'bad') return 'The light is red: slow sales, a new team or a small market. Pass and save your money.';
    return l === 'good' ? `${q.name} looks strong. Ask for ${easyOffers(q)[1]}%: founders usually start a little low.` : `${q.name} is average. Back it if you have money to spare. Several bets are safer than one.`;
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Fund left', icon: '💼', value: v.cash, fill: v.cash / FUND, text: usd(v.cash), purse: true },
    { label: 'Startups backed', icon: '🚀', value: v.deals.length, fill: v.deals.length / 6, text: `${v.deals.length}` },
    { label: 'Walked off', icon: '🚪', value: v.walked, fill: v.walked / 4, text: `${v.walked}`, tone: v.walked ? 'bad' : undefined },
    { label: 'Lost to rivals', icon: '🤝', value: v.outbid, fill: v.outbid / 4, text: `${v.outbid}`, tone: v.outbid ? 'warn' : undefined },
  ];
  if (phase === 'future')
    return (
      <>
        <Meters items={meters} />
        <Progress value={v.deals.length ? v.revealed / v.deals.length : 1} label="Five years later…" />
        <News note={note} />
        <div className="ic-results">
          {v.deals.map((d, k) => (
            <div key={d.startup.id} className={cls('ic-result', k < v.revealed && ((d.multiple ?? 0) >= 3 ? 'win' : (d.multiple ?? 0) < 0.5 ? 'lose' : 'meh'))}>
              <b>
                <span aria-hidden="true">{d.startup.icon}</span> {d.startup.name}
              </b>
              <span className="tiny">
                {usd(d.amount)} for {d.pct}%{k < v.revealed && d.dilutedTo ? `, now ${d.dilutedTo}%` : ''}
              </span>
              {k < v.revealed ? (
                <>
                  <span className="small">{d.outcome}</span>
                  <b>{usd(d.value ?? 0)}</b>
                </>
              ) : (
                <span className="small muted">…</span>
              )}
            </div>
          ))}
        </div>
      </>
    );

  const p = pitch(v)!;
  const val = valuation(p.ask, pct);
  return (
    <>
      <Meters items={meters} />
      <Progress value={t.current / PITCH_SECONDS} label={`Pitch ${v.i + 1} of ${PITCHES} · ${Math.ceil(PITCH_SECONDS - t.current)}s to decide`} />
      <News note={note} />
      <div className="ic-stage">
        <div className="bk-app ic-pitch">
          <b className="gk-db-title">
            <span aria-hidden="true">{p.icon}</span> {p.name}
          </b>
          {p.stage === 'growth' && <span className="ic-round">Growth round: a bigger company, safer but with less upside</span>}
          <span>{p.idea}</span>
          {easy && <Light tone={strengthLight(p)} text={{ good: 'Looks strong', warn: 'Could go either way', bad: 'Looks weak' }[strengthLight(p)]} />}
          <div className="ic-stats">
            <span>
              <b>{p.growth}%</b>
              <span className="tiny">sales growth a month</span>
            </span>
            <span>
              <b>{'★'.repeat(p.team)}{'☆'.repeat(5 - p.team)}</b>
              <span className="tiny">team experience</span>
            </span>
            <span>
              <b>{MARKET[p.market]}</b>
              <span className="tiny">to sell into</span>
            </span>
          </div>
          <span className="small">
            The founder asks for <b>{usd(p.ask)}</b> for <b>{p.askPct}%</b> of the company{easy ? '' : ` (valuing it at ${big(valuation(p.ask, p.askPct))})`}.
          </span>
          {p.rival && <span className="small ic-rival">A rival investor is in the room too.</span>}
        </div>
        <div className="bk-app ic-offer">
          {easy ? (
            <div className="lf-choices ic-asks">
              {v.counter === null &&
                easyOffers(p).map((x, i) => (
                  <button key={i} type="button" className="lf-choice right" disabled={v.cash < p.ask} onClick={() => makeOffer(x)}>
                    {['Take their offer', 'Ask for more', 'Push hard'][i]}: {x}%
                  </button>
                ))}
            </div>
          ) : (
          <label className="bk-rate">
            <span className="row between">
              <b className="small">You offer {usd(p.ask)} for</b>
              <b>{pct}%</b>
            </span>
            <input type="range" min={1} max={60} step={1} value={pct} onChange={(e) => setPct(Number(e.target.value))} />
            <span className="tiny muted">That values {p.name} at {big(val)}. More equity for the same money means a lower valuation.</span>
          </label>
          )}
          <div className="lf-choices">
            {!easy && (
              <button type="button" className="lf-choice right" onClick={() => makeOffer()} disabled={v.cash < p.ask}>
                Make the offer
              </button>
            )}
            {v.counter !== null && (
              <button type="button" className="lf-choice right" onClick={takeCounter}>
                Accept {v.counter}%{easy ? '' : ' (A)'}
              </button>
            )}
            <button type="button" className="lf-choice left" onClick={skip}>
              Pass
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
