'use client';
/**
 * Future You (Retirement Tower): ride the elevator from 16 to 65 with a saving dial, an employer
 * match, life choices and a twin who starts at 32. Model: src/game/sims/futureYou.ts.
 */
import { useEffect, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { END_AGE, LIVE_TO, MATCH_CAP, NEW_JOB_RAISE, START_AGE, TWIN_START, WORK_AGE, decide, ending, finished, futureScore, lifeDelta, lossCause, matchFor, newFuture, rate, setRate, takeaway, tick, type FutureState } from '@/game/sims/futureYou';
import { Debrief, Light, Meters, Progress, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function FutureYou(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Tower key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (r: number) => `${Math.round(r * 100)}%`;

function Tower({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<FutureState | null>(null);
  const easy = isEntry();
  if (!s.current) s.current = newFuture(makeRng(seed), { fees: activeUnlocks('future-you').length > 0, level: easy ? 'entry' : 'advanced' });
  const { rates: RATES, seconds: YEAR_SECONDS } = s.current;
  const decade = useRef(0);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `You're 16, and the elevator goes up to ${END_AGE}. Save a little of your pay every year. Your boss adds free money when you do!` : `You're 16. The elevator rides to ${END_AGE}. From ${WORK_AGE}, the dial sets how much of each paycheck you save. Your employer matches half of the first ${pct(MATCH_CAP)}. Save too hard and Life runs out.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current!;
    const score = futureScore(v);
    call('Free employer match', v.matched);
    call('Match you missed', v.missedMatch > 1000 ? -v.missedMatch : 0);
    call('Taken out early', -v.cashedOut);
    call('Growth', v.balance - v.contributed - v.matched + v.cashedOut + v.forfeited);
    const end = ending(v);
    onEnd({
      score,
      won: score >= 45,
      icon: end.icon,
      title: v.lasts && v.lasts < LIVE_TO ? `Future You: out of money at ${v.lasts}` : `Future You: ${end.title}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>At 65 you have</span>
          <b>{usd(v.balance)}</b>
          {v.lasts > 0 && (
            <>
              <span>Spending {usd(v.draw)} a year, it lasted to</span>
              <b className={v.lasts < LIVE_TO ? 'bad' : undefined}>{v.lasts < LIVE_TO ? `age ${v.lasts}` : `${LIVE_TO} and beyond`}</b>
            </>
          )}
          {v.forfeited > 0 && (
            <>
              <span>Match left behind at 25</span>
              <b className="bad">{usd(v.forfeited)}</b>
            </>
          )}
          <span>Your twin (started at {TWIN_START})</span>
          <b>{usd(v.twin)}</b>
          <span>Free employer match</span>
          <b>{usd(v.matched)}</b>
          {v.missedMatch > 1000 && (
            <>
              <span>Match you missed</span>
              <b className="bad">{usd(v.missedMatch)}</b>
            </>
          )}
          {v.cashedOut > 0 && (
            <>
              <span>Taken out early</span>
              <b className="bad">{usd(v.cashedOut)}</b>
            </>
          )}
          <p className="small fy-end">{v.lasts && v.lasts < LIVE_TO ? 'Future You spent too fast, and lives on Social Security alone.' : end.text}</p>
        </div>
      ),
      summary: `Reached 65 with ${usd(v.balance)} saved.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current!;
    if (over.current) return;
    const before = Math.floor(v.t * 4);
    const ev = tick(v, dt);
    for (const e of ev) {
      if (e.kind === 'burnout') (playSfx('wrong'), setNote({ stamp: 'Burned out', text: 'Burned out! You take unpaid time off and live on early withdrawals for two years. You come back saving less.', tone: 'bad' }));
      else if (e.kind === 'crash') flash(-v.crashLoss, 'Market crash');
      else if (e.kind === 'year' && e.age % 10 === 0 && v.balance > decade.current) (flash(v.balance - decade.current, `Growth by ${e.age}`), (decade.current = v.balance));
      else if (e.kind === 'ask') (playSfx('pop'), setNote(e.ask.kind === 'crash' ? { stamp: 'Crash', text: `Prices fell by about a third, and your savings are down ${usd(v.crashLoss)}.`, tone: 'bad' } : null));
      else if (e.kind === 'year' && e.age === WORK_AGE) setNote({ stamp: 'First job', text: easy ? `You're ${WORK_AGE}. Set the dial to 6% or more to get all the free money.` : `You're ${WORK_AGE} and starting your first full-time job. Set your saving dial!`, tone: 'info' });
      else if (e.kind === 'year' && e.age === TWIN_START) setNote({ stamp: 'Twin starts', text: `Your twin starts saving 10% today, at ${TWIN_START}. Can they catch you?`, tone: 'info' });
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor(v.t * 4) !== before) refresh();
  }, true);

  const dial = (d: number) => {
    const v = s.current!;
    if (v.age < WORK_AGE - 1 && d) return;
    turn(v.rateIx + d);
  };
  const turn = (ix: number) => {
    const v = s.current!;
    const r = v.rates[ix];
    if (r === undefined) return;
    guard(ix < v.rateIx && r < MATCH_CAP && { title: 'You would miss free money', text: `Your boss only adds the full amount if you save ${pct(MATCH_CAP)} or more.` }, () => {
      setRate(v, ix);
      playSfx('click');
      refresh();
    });
  };
  const choose = (yes: boolean) => {
    const p = s.current!.pending;
    if (!p) return;
    guard(
      !yes &&
        (p.kind === 'job'
          ? { title: 'That costs a lot', text: `About a third goes on tax and penalties, and the rest stops growing for ${END_AGE - s.current!.age} years.` }
          : p.kind === 'crash'
            ? { title: 'Prices are low now', text: 'Stopping means you miss buying while everything is cheap. Prices have always come back after a crash.' }
            : p.kind === 'roth' && { title: 'Small now, big later', text: 'Money saved at 16 has almost 50 years to grow. $2,000 could become more than $50,000.' }),
      () => settle(yes),
    );
  };
  const settle = (yes: boolean) => {
    const v = s.current!;
    const p = v.pending;
    if (!p) return;
    const had = v.balance;
    decide(v, yes);
    if (finished(v)) return finishRun();
    const lost = had - v.balance;
    if (p.kind === 'roth' && yes) flash(v.balance - had, 'Saved');
    else if (lost > 1) flash(-lost, p.kind === 'vest' ? 'Match left behind' : 'Taken out');
    else playSfx(yes ? 'cash' : 'click');
    const why: Partial<Record<typeof p.kind, [string, string, string, string]>> = {
      roth: ['Early start', 'That money now has almost 50 years to grow.', 'Spent', 'Fun now, but the first dollars you save are the ones that grow the most.'],
      raise: ['Saving more', `You now save ${pct(v.rates[v.rateIx])} of your pay, and you never got used to spending the raise.`, 'Enjoyed', 'Life feels easier, and your saving stays the same.'],
      job: ['Rolled over', 'Every dollar moved with you and keeps growing.', 'Cashed out', `${usd(had)} left your account, and about a third of it went on tax and penalties.`],
      crash: ['Held on', 'You keep buying while prices are low. When they recover, those shares grow the most.', 'Stopped', 'No saving for three years, so you miss the cheap prices and the match.'],
      want: ['Withdrawn', `The trip cost ${usd(lost)} of savings once the penalty and tax were paid.`, 'Skipped', 'The money stays invested.'],
      vest: ['New job', `You left ${usd(v.forfeited)} of unvested match behind, but ${pct(NEW_JOB_RAISE)} more pay lifts every year of saving after this.`, 'Stayed', 'The match becomes fully yours, but the higher pay went to somebody else.'],
      fund: ['Low fees', 'Almost all of the growth stays yours.', 'High fees', 'The fee comes off your balance every year, in good years and bad.'],
    };
    const w = why[p.kind];
    if (w) setNote({ stamp: yes ? w[0] : w[2], text: yes ? w[1] : w[3], tone: p.kind === 'want' ? (yes ? 'bad' : 'good') : p.kind === 'vest' ? 'info' : yes ? 'good' : p.kind === 'raise' ? 'info' : 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current!;
      const k = e.key.toLowerCase();
      if (v.pending && (k === '1' || k === '2')) choose(k === '1');
      else if (!v.pending && (k === 'arrowleft' || k === 'a')) dial(-1);
      else if (!v.pending && (k === 'arrowright' || k === 'd')) dial(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const v = s.current!;
    if (v.pending) return v.pending.kind === 'raise' ? 'Saving more is good if your Life bar is healthy.' : v.pending.kind === 'want' ? 'Leave the money in. Taking it out early costs a lot.' : 'Keep the money growing: pick the first choice.';
    if (v.age < WORK_AGE) return `Wait until you start work at ${WORK_AGE}.`;
    return rate(v) < MATCH_CAP ? `Turn the dial up to ${pct(MATCH_CAP)}. You are missing free money from your boss.` : v.life < 35 ? 'Your Life bar is low. Turn the dial down a little.' : v.life > 65 && v.rateIx < v.rates.length - 1 ? 'Your Life bar is healthy. You could save a little more.' : 'You are saving well. Keep going!';
  });

  const v = s.current;
  const r = rate(v);
  const working = v.age >= WORK_AGE;
  const frac = (v.age - START_AGE + v.t / YEAR_SECONDS) / (END_AGE - START_AGE);
  const twinFrac = Math.max(0, (Math.max(v.age, TWIN_START) - TWIN_START + (v.age >= TWIN_START ? v.t / YEAR_SECONDS : 0)) / (END_AGE - TWIN_START)) * (END_AGE - TWIN_START) / (END_AGE - START_AGE) + (TWIN_START - START_AGE) / (END_AGE - START_AGE);
  const meters: MeterSpec[] = [
    { label: 'Retirement account', icon: '🪙', value: v.balance, fill: Math.min(1, v.balance / 2_000_000), text: usd(v.balance), tone: 'good', purse: true },
    { label: 'Life', icon: '🧑', value: v.life, fill: v.life / 100, text: v.burnout ? 'Burned out' : `${Math.round(v.life)}`, tone: v.life < 25 ? 'bad' : v.life < 45 ? 'warn' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={frac} label={`Age ${v.age}${working ? ` · salary ${usd(v.salary)}` : ' · school and summer jobs'}`} />
      <News note={note} />
      {v.pending && (
        <div className="bk-app cc-offer">
          <b>{v.pending.title}</b>
          <span className="small">{v.pending.text}</span>
          <div className="lf-choices">
            <button type="button" className="lf-choice left" onClick={() => choose(true)}>
              {v.pending.yes} (1)
            </button>
            <button type="button" className="lf-choice right" onClick={() => choose(false)}>
              {v.pending.no} (2)
            </button>
          </div>
        </div>
      )}
      <div className="fy-desk">
        <div className="fy-shafts">
          {[
            { who: 'You', f: frac, bal: v.balance, mine: true },
            { who: `Twin (from ${TWIN_START})`, f: v.age >= TWIN_START ? twinFrac : 0, bal: v.twin, mine: false },
          ].map((x) => (
            <div key={x.who} className={cls('fy-shaft', x.mine && 'mine')}>
              <span className="fy-top" aria-hidden="true">
                ⛵
              </span>
              <span className="fy-car" style={{ bottom: `calc(20px + ${Math.min(1, x.f) * 72}%)` }}>
                <span aria-hidden="true">🛗</span>
                <b>{usd(x.bal)}</b>
              </span>
              <span className="tiny fy-who">{x.who}</span>
            </div>
          ))}
        </div>
        <div className="fy-dial">
          <b className="small">{easy ? 'How much of your pay do you save?' : 'Saving dial (left and right arrows)'}</b>
          <div className="fy-rates" style={{ gridTemplateColumns: `repeat(${RATES.length}, 1fr)` }}>
            {RATES.map((x, i) => (
              <button key={x} type="button" className={cls('fy-rate', v.rateIx === i && 'on', x >= MATCH_CAP && 'match')} onClick={() => turn(i)} disabled={!!v.pending || v.burnout > 0}>
                {pct(x)}
              </button>
            ))}
          </div>
          <span className="small">
            {working ? (
              <>
                You save {usd(v.salary * r)} a year, and your {easy ? 'boss' : 'employer'} adds {usd(v.salary * matchFor(v))}
                {r < MATCH_CAP ? ` (save ${pct(MATCH_CAP)} to get the full match)` : ''}.
              </>
            ) : (
              `The dial starts at ${WORK_AGE}, with your first full-time job.`
            )}
          </span>
          {easy && working && <Light tone={r < MATCH_CAP ? 'bad' : lifeDelta(r, v.level) < 0 && v.life < 40 ? 'warn' : 'good'} text={r < MATCH_CAP ? 'Missing free money' : lifeDelta(r, v.level) < 0 && v.life < 40 ? 'Too tight' : 'Saving well'} />}
          <span className={cls('tiny', lifeDelta(r, v.level) < 0 ? 'bad' : 'muted')}>{lifeDelta(r, v.level) < 0 ? 'At this rate Life drains each year: little left for living now.' : 'Life holds up at this rate.'}</span>
        </div>
      </div>
    </>
  );
}
