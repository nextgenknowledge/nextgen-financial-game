'use client';
/**
 * Shift Games (Job Center): a work week of quick job games, a promotion test, a double-shift offer
 * and a Friday paycheck pinata that knocks the taxes off your gross pay. Model:
 * src/game/sims/shiftGames.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { DAYS, DOUBLE_DAY, JOBS, OVERTIME, PASS, SHIFT_SECONDS, TASK_TIME, TAXES, TAX_TOTAL, answer, decideDouble, finished, gross, isTestDay, job, knock, lossCause, netPay, newShifts, rate, shiftScore, startShift, takeaway, taxLines, testJob, tick, type JobId, type ShiftState } from '@/game/sims/shiftGames';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function ShiftGames(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Week key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

function Week({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<ShiftState>(newShifts());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `Five days, one job a day. Pick a job each morning, then do it well: get too much wrong and you're sent home early. On ${DAY_NAMES[2]} there's a promotion test in the job you've worked most.`, tone: 'info' });
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = shiftScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '💵' : '💸',
      title: `Take-home pay: ${usd(netPay(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Gross pay ({v.hoursWeek} hours)</span>
          <b>{usd(gross(v))}</b>
          {taxLines(v).map((t) => (
            <span key={t.name} style={{ display: 'contents' }}>
              <span>{t.name}</span>
              <b className="bad">-{usd(t.amount)}</b>
            </span>
          ))}
          <span>Take-home pay</span>
          <b>{usd(netPay(v))}</b>
        </div>
      ),
      summary: `Worked a week and took home ${usd(netPay(v))} of ${usd(gross(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = Math.floor(v.t * 6);
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'timeout') (playSfx('wrong'), setFlash('wrong'));
      else if (e.kind === 'end') {
        const sh = e.shift;
        if (sh.sentHome) (playSfx('wrong'), setNote({ text: `Sent home early: ${sh.right} right, ${sh.wrong} wrong. Paid for ${sh.hours} hours: ${usd(sh.pay)}.`, tone: 'bad' }));
        else (playSfx('cash'), setNote({ text: `Shift done: ${sh.right} right, ${sh.wrong} wrong. ${sh.hours} hours at ${usd(sh.rate)} = ${usd(sh.pay)}${sh.tips ? ` plus ${usd(sh.tips)} in tips` : ''}.`, tone: 'good' }));
      } else if (e.kind === 'promoted') (playSfx('cash'), setNote({ text: `Promoted! You passed the test. ${job(e.job).name} now pays ${usd(job(e.job).raise)} an hour instead of ${usd(job(e.job).rate)}.`, tone: 'good' }));
      else if (e.kind === 'failed') setNote({ text: `You needed ${Math.round(PASS * 100)}% right to pass the promotion test. No raise this time.`, tone: 'bad' });
      else if (e.kind === 'double') setNote({ text: 'Your manager asks you to stay for a second shift tonight.', tone: 'info' });
      else if (e.kind === 'payday') (playSfx('pop'), setNote({ text: 'Friday: payday! Knock the taxes off your paycheck pinata to see what you take home.', tone: 'info' }));
    }
    if (ev.length || Math.floor(v.t * 6) !== before) refresh();
  }, true);

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 250);
    return () => clearTimeout(id);
  }, [flash]);

  const pickJob = (id: JobId) => {
    startShift(s.current, id, rng);
    playSfx('click');
    setNote(s.current.kind === 'test' ? { text: `Promotion test! It's faster than a normal shift. Get ${Math.round(PASS * 100)}% right for the raise.`, tone: 'info' } : null);
    refresh();
  };
  const pick = (i: number) => {
    const ok = answer(s.current, i, rng);
    if (ok === null) return;
    playSfx(ok ? 'pop' : 'wrong');
    setFlash(ok ? 'right' : 'wrong');
    refresh();
  };
  const double = (take: boolean) => {
    decideDouble(s.current, take, rng);
    playSfx('click');
    setNote(take ? { text: `Double shift: you're past 40 hours this week, so it pays ${OVERTIME}x. You'll be tired, so tasks come faster.`, tone: 'info' } : { text: 'You head home and rest.', tone: 'info' });
    refresh();
  };
  const hit = () => {
    if (!knock(s.current)) return;
    playSfx('wrong');
    if (finished(s.current)) setTimeout(finishRun, 900);
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (v.phase === 'board' && ['1', '2', '3'].includes(k)) pickJob(JOBS[Number(k) - 1].id);
      else if (v.phase === 'shift' && ['1', '2', '3'].includes(k)) pick(Number(k) - 1);
      else if (v.phase === 'double-offer' && (k === '1' || k === '2')) double(k === '1');
      else if (v.phase === 'payday' && (k === ' ' || k === 'enter')) hit();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const day = Math.min(v.day, DAYS);
  const meters: MeterSpec[] = [
    { label: 'Earned so far', icon: '💵', value: gross(v), fill: Math.min(1, gross(v) / 1200), text: usd(gross(v)) },
    { label: 'Hours', icon: '⏳', value: v.hoursWeek, fill: Math.min(1, v.hoursWeek / 48), text: `${v.hoursWeek} of 40${v.hoursWeek > 40 ? ' (overtime)' : ''}`, tone: v.hoursWeek > 40 ? 'warn' : undefined },
  ];
  const testFor = isTestDay(v) ? testJob(v) : null;
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.phase === 'payday' || v.phase === 'done' ? 1 : (day - 1 + (v.phase === 'shift' ? v.t / SHIFT_SECONDS : 0)) / DAYS} label={v.phase === 'payday' || v.phase === 'done' ? 'Payday' : `${DAY_NAMES[day - 1]}${v.kind === 'double' && v.phase === 'shift' ? ' night: double shift' : ''}${v.tired ? ' · tired' : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {v.phase === 'board' && (
        <div className="sg-board">
          <b className="small">Pick today's job (1 to 3)</b>
          {JOBS.map((j, i) => (
            <button key={j.id} type="button" className={cls('sg-job', testFor === j.id && 'test', v.promoted === j.id && 'raised')} onClick={() => pickJob(j.id)}>
              <span className="sg-icon" aria-hidden="true">
                {j.icon}
              </span>
              <span className="sg-jobtext">
                <b>
                  {j.name} ({i + 1})
                </b>
                <span className="small">
                  {usd(rate(v, j.id))} an hour{j.tips ? ` + up to ${usd(j.tips)} tips` : ''}
                  {v.promoted === j.id ? ' · promoted' : ''}
                </span>
                <span className="tiny muted">{testFor === j.id ? `Promotion test today: pass for ${usd(j.raise)} an hour.` : j.what}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {v.phase === 'shift' && v.task && (
        <div className={cls('sg-shift', flash)}>
          <div className="dd-row">
            <b className="small">
              <span aria-hidden="true">{job(v.job).icon}</span> {job(v.job).name}
              {v.kind === 'test' ? ': promotion test' : ''}
            </b>
            <span className="tiny">
              {v.right} right · {v.wrong} wrong
            </span>
          </div>
          <div className="sg-prompt">{v.task.prompt}</div>
          {v.task.sub && <code className="sg-code">{v.task.sub}</code>}
          <span className="si-bar">
            <span style={{ width: `${Math.max(0, 1 - v.age / (TASK_TIME * v.speed)) * 100}%` }} />
          </span>
          <div className="sg-options">
            {v.task.options.map((o, i) => (
              <button key={i} type="button" className={cls('sg-opt', v.job === 'coder' && 'mono')} onClick={() => pick(i)}>
                {o.icon && (
                  <span className="sg-icon" aria-hidden="true">
                    {o.icon}
                  </span>
                )}
                <span>{o.label}</span>
                <span className="tiny muted">({i + 1})</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {v.phase === 'double-offer' && (
        <div className="bk-app cc-offer">
          <b>Work a double shift tonight?</b>
          <span className="small">
            It takes you past 40 hours, so it pays time and a half: {usd(rate(v, v.job) * OVERTIME)} an hour. You'll be tired tomorrow ({DAY_NAMES[DOUBLE_DAY]}).
          </span>
          <div className="lf-choices">
            <button type="button" className="lf-choice left" onClick={() => double(true)}>
              Take the double shift (1)
            </button>
            <button type="button" className="lf-choice right" onClick={() => double(false)}>
              Go home and rest (2)
            </button>
          </div>
        </div>
      )}
      {(v.phase === 'payday' || v.phase === 'done') && (
        <div className="sg-pay">
          <button type="button" className="sg-pinata" onClick={hit} disabled={v.phase === 'done'}>
            <span className="tiny">Gross pay</span>
            <b>{usd(gross(v))}</b>
            <span className="tiny">{v.phase === 'done' ? `Take-home: ${usd(netPay(v))}` : 'Tap or press Space to knock off a tax'}</span>
          </button>
          <div className="sg-chunks">
            {taxLines(v).map((t, i) => (
              <span key={t.name} className={cls('sg-chunk', i < v.knocked && 'off')}>
                <span>{t.name}</span>
                <b>{i < v.knocked ? `-${usd(t.amount)}` : `${Math.round(TAXES[i].rate * 1000) / 10}%`}</b>
              </span>
            ))}
          </div>
          {v.phase === 'done' && <span className="small">About {Math.round(TAX_TOTAL * 100)}% of your pay went to taxes.</span>}
        </div>
      )}
    </>
  );
}
