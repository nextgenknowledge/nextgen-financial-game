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
import { END_AGE, MATCH_CAP, RATES, START_AGE, TWIN_START, WORK_AGE, YEAR_SECONDS, decide, ending, finished, futureScore, lifeDelta, lossCause, matchFor, newFuture, rate, setRate, takeaway, tick, type FutureState } from '@/game/sims/futureYou';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function FutureYou(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Tower key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (r: number) => `${Math.round(r * 100)}%`;

function Tower({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<FutureState | null>(null);
  if (!s.current) s.current = newFuture(makeRng(seed), { fees: activeUnlocks('future-you').length > 0 });
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You're 16. The elevator rides to ${END_AGE}. From ${WORK_AGE}, the dial sets how much of each paycheck you save. Your employer matches half of the first ${pct(MATCH_CAP)}. Save too hard and Life runs out.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current!;
    const score = futureScore(v);
    const end = ending(v);
    onEnd({
      score,
      won: score >= 45,
      icon: end.icon,
      title: `Future You: ${end.title}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>At 65 you have</span>
          <b>{usd(v.balance)}</b>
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
          <span>Future You</span>
          <b>{end.text}</b>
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
      if (e.kind === 'burnout') (playSfx('wrong'), setNote({ text: 'Burned out! You take unpaid time off and live on early withdrawals for two years. You come back saving less.', tone: 'bad' }));
      else if (e.kind === 'crash') playSfx('wrong');
      else if (e.kind === 'ask') (playSfx('pop'), setNote(null));
      else if (e.kind === 'year' && e.age === WORK_AGE) setNote({ text: `You're ${WORK_AGE} and starting your first full-time job. Set your saving dial!`, tone: 'info' });
      else if (e.kind === 'year' && e.age === TWIN_START) setNote({ text: `Your twin starts saving 10% today, at ${TWIN_START}. Can they catch you?`, tone: 'info' });
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor(v.t * 4) !== before) refresh();
  }, true);

  const dial = (d: number) => {
    const v = s.current!;
    if (v.age < WORK_AGE - 1 && d) return;
    setRate(v, v.rateIx + d);
    playSfx('click');
    refresh();
  };
  const choose = (yes: boolean) => {
    const v = s.current!;
    if (!v.pending) return;
    decide(v, yes);
    playSfx(yes ? 'cash' : 'click');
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

  const v = s.current;
  const r = rate(v);
  const working = v.age >= WORK_AGE;
  const frac = (v.age - START_AGE + v.t / YEAR_SECONDS) / (END_AGE - START_AGE);
  const twinFrac = Math.max(0, (Math.max(v.age, TWIN_START) - TWIN_START + (v.age >= TWIN_START ? v.t / YEAR_SECONDS : 0)) / (END_AGE - TWIN_START)) * (END_AGE - TWIN_START) / (END_AGE - START_AGE) + (TWIN_START - START_AGE) / (END_AGE - START_AGE);
  const meters: MeterSpec[] = [
    { label: 'Retirement account', icon: '🪙', value: v.balance, fill: Math.min(1, v.balance / 2_000_000), text: usd(v.balance), tone: 'good' },
    { label: 'Life', icon: '🧑', value: v.life, fill: v.life / 100, text: v.burnout ? 'Burned out' : `${Math.round(v.life)}`, tone: v.life < 25 ? 'bad' : v.life < 45 ? 'warn' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={frac} label={`Age ${v.age}${working ? ` · salary ${usd(v.salary)}` : ' · school and summer jobs'}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
          <b className="small">Saving dial (left and right arrows)</b>
          <div className="fy-rates">
            {RATES.map((x, i) => (
              <button key={x} type="button" className={cls('fy-rate', v.rateIx === i && 'on', x >= MATCH_CAP && 'match')} onClick={() => (setRate(v, i), playSfx('click'), refresh())} disabled={!!v.pending || v.burnout > 0}>
                {pct(x)}
              </button>
            ))}
          </div>
          <span className="small">
            {working ? (
              <>
                You save {usd(v.salary * r)} a year, and your employer adds {usd(v.salary * matchFor(v))}
                {r < MATCH_CAP ? ` (save ${pct(MATCH_CAP)} to get the full match)` : ''}.
              </>
            ) : (
              `The dial starts at ${WORK_AGE}, with your first full-time job.`
            )}
          </span>
          <span className={cls('tiny', lifeDelta(r) < 0 ? 'bad' : 'muted')}>{lifeDelta(r) < 0 ? 'At this rate Life drains each year: little left for living now.' : 'Life holds up at this rate.'}</span>
        </div>
      </div>
    </>
  );
}
