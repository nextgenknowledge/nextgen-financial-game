'use client';
/**
 * Rainy Day Run (Emergency Fund Center): a three-lane runner. Catch paychecks for your umbrella
 * fund, dodge temptations, and let the fund pay the emergencies you can't dodge.
 * Model: src/game/sims/rainyDay.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BURIED, DURATION, LANES, LOAN_APR, PLAYER_X, finished, inStorm, lossCause, move, newRainy, progress, rainyScore, takeaway, tick, type RainyState } from '@/game/sims/rainyDay';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function RainyDayRun(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Runner key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

function Runner({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<RainyState>(newRainy(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'Up and down arrows (or W and S) change lanes. Catch paychecks to fill your umbrella fund and dodge the wants. Emergency bills fill every lane: your fund has to pay them.', tone: 'info' });
  const over = useRef(false);
  const frame = useRef(0);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = rainyScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: v.buried ? '⛓' : score >= 70 ? '☂' : '🌧',
      title: v.buried ? `Buried by debt after ${Math.round(v.t)} seconds` : `You made it through the storm with ${usd(v.fund)} in the fund`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Emergencies</span>
          <b>
            {v.bills} · {usd(v.billTotal)}
          </b>
          <span>Paid by your fund</span>
          <b>{usd(v.paidFromFund)}</b>
          <span>Borrowed at {LOAN_APR * 100}%</span>
          <b className={v.borrowed > 0 ? 'bad' : undefined}>{usd(v.borrowed)}</b>
          <span>Spent on wants</span>
          <b className={v.wantsSpent > 0 ? 'bad' : undefined}>{usd(v.wantsSpent)}</b>
          <span>Distance</span>
          <b>{Math.round(progress(v) * 100)}%</b>
        </div>
      ),
      summary: v.buried ? 'Got buried by emergency debt.' : `Ran through the storm with ${usd(v.fund)} saved.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'coin') playSfx('pop');
      else if (e.kind === 'want') (playSfx('wrong'), setNote({ text: `${e.item.label}: -${usd(e.item.amount)}${e.borrowed > 0 ? `, ${usd(e.borrowed)} of it borrowed` : ''}.`, tone: 'bad' }));
      else if (e.kind === 'bill') (playSfx(e.borrowed > 0 ? 'wrong' : 'cash'), setNote(e.borrowed > 0 ? { text: `${e.item.label}: ${usd(e.item.amount)}. The fund was short, so ${usd(e.borrowed)} went on a ${LOAN_APR * 100}% loan.`, tone: 'bad' } : { text: `${e.item.label}: ${usd(e.item.amount)}, paid from your umbrella fund. Keep running!`, tone: 'good' }));
      else if (e.kind === 'storm') (playSfx('wrong'), setNote({ text: 'Job-loss storm! You were laid off: hardly any paychecks for a while, but the bills keep coming.', tone: 'bad' }));
      else if (e.kind === 'stormEnd') (playSfx('cash'), setNote({ text: 'You found a new job. Paychecks are back!', tone: 'good' }));
    }
    if (finished(v)) return finishRun();
    // Redraw about 20 times a second: smooth enough to dodge, light enough for Chromebooks
    frame.current += dt;
    if (frame.current >= 0.05 || ev.length) {
      frame.current = 0;
      refresh();
    }
  }, true);

  const go = (d: number) => {
    if (move(s.current, d)) refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') go(-1);
      else if (k === 'arrowdown' || k === 's') go(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const storm = inStorm(v);
  const meters: MeterSpec[] = [
    { label: 'Umbrella fund', icon: '☂', value: v.fund, fill: Math.min(1, v.fund / 1500), text: usd(v.fund), tone: v.fund < 250 ? 'warn' : 'good' },
    { label: `Loan at ${LOAN_APR * 100}%`, icon: '⛓', value: v.debt, fill: Math.min(1, v.debt / BURIED), text: v.debt > 0 ? `${usd(v.debt)} of ${usd(BURIED)}` : 'None', tone: v.debt > 0 ? 'bad' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={progress(v)} label={`${Math.max(0, Math.round(DURATION - v.t))} seconds to go${storm ? ' · laid off!' : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className={cls('rd-track', storm && 'storm')}>
        {Array.from({ length: LANES }, (_, lane) => (
          <button key={lane} type="button" className="rd-lane" style={{ top: `${(lane / LANES) * 100}%`, height: `${100 / LANES}%` }} onClick={() => go(lane < v.lane ? -1 : lane > v.lane ? 1 : 0)} aria-label={`Lane ${lane + 1}`} />
        ))}
        {v.items.map((it) => (
          <span key={it.id} className={cls('rd-item', it.kind)} style={{ left: `${it.x * 100}%`, top: `${((it.lane + 0.5) / LANES) * 100}%` }}>
            <span aria-hidden="true">{it.icon}</span>
            {it.kind !== 'coin' && <span className="rd-tag">{it.kind === 'bill' ? `${it.label} ${usd(it.amount)}` : usd(it.amount)}</span>}
          </span>
        ))}
        <span className={cls('rd-runner', v.debt > 0 && 'heavy')} style={{ left: `${PLAYER_X * 100}%`, top: `${((v.lane + 0.5) / LANES) * 100}%` }}>
          <span aria-hidden="true">{v.debt > 0 ? '⛓' : '☂'}</span>
          <span aria-hidden="true">🏃</span>
        </span>
      </div>
      <div className="lf-choices">
        <button type="button" className="btn small" onClick={() => go(-1)}>
          Up (W)
        </button>
        <button type="button" className="btn small" onClick={() => go(1)}>
          Down (S)
        </button>
      </div>
    </>
  );
}
