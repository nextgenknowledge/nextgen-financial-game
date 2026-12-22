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
import { BILLS, DOUBLE_DAY, JOBS, MATCH, OVERTIME, PASS, PLANS, PROMO_DAY, SHIFT_HOURS, SHORT_FEE, TAX_TOTAL, answer, choosePlan, decideDouble, finished, gross, isTestDay, matched, saved401k, shortFee, taxesFor, job, knock, lossCause, netPay, newShifts, rate, shiftScore, startShift, takeaway, taxLines, testJob, tick, type JobId, type ShiftState } from '@/game/sims/shiftGames';
import { Debrief, Meters, Progress, book, call, flash as coins, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function ShiftGames(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Week key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

function Week({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<ShiftState>(newShifts(easy ? 'entry' : 'advanced'));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Pick a job each day, then do it well. Get at least half right, or you are sent home early.' : `Five days, one job a day. Pick a job each morning, then do it well: get too much wrong and you're sent home early. On ${DAY_NAMES[2]} there's a promotion test in the job you've worked most.`, tone: 'info' });
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null);
  const over = useRef(false);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);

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
          {v.plan > 0 && (
            <>
              <span>Into your 401(k)</span>
              <b>-{usd(saved401k(v))}</b>
            </>
          )}
          <span>Take-home pay</span>
          <b>{usd(netPay(v))}</b>
          {!easy && (
            <>
              <span>Employer's 401(k) match</span>
              <b className={v.plan < MATCH ? 'bad' : undefined}>+{usd(matched(v))}</b>
            </>
          )}
          {shortFee(v) > 0 && (
            <>
              <span>Fee: pay did not cover {usd(BILLS)} of bills</span>
              <b className="bad">-{usd(SHORT_FEE)}</b>
            </>
          )}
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
        book(sh.kind === 'double' ? 'The double shift' : `${job(sh.job).name} shifts`, sh.pay + sh.tips, sh.sentHome ? 'Short shift' : 'Shift pay');
        if (sh.sentHome) call('Sent home early', -sh.rate * (SHIFT_HOURS - sh.hours));
        if (sh.sentHome) (playSfx('wrong'), setNote({ stamp: 'Sent home', text: `Too many mistakes: ${sh.right} right, ${sh.wrong} wrong. Paid for ${sh.hours} hours: ${usd(sh.pay)}.`, tone: 'bad' }));
        else (setNote({ stamp: 'Shift done', text: `Good work: ${sh.right} right, ${sh.wrong} wrong. ${sh.hours} hours at ${usd(sh.rate)} = ${usd(sh.pay)}${sh.tips ? ` plus ${usd(sh.tips)} in tips` : ''}.`, tone: 'good' }));
      } else if (e.kind === 'promoted') (call('Your promotion', (job(e.job).raise - job(e.job).rate) * SHIFT_HOURS * (v.days - PROMO_DAY)), playSfx('levelup'), setNote({ stamp: 'Promoted', text: `You passed the test, so ${job(e.job).name} pays more from tomorrow.`, tone: 'good', rows: [{ label: 'Pay an hour', from: usd(job(e.job).rate), to: usd(job(e.job).raise), tone: 'good' }] }));
      else if (e.kind === 'failed') setNote({ stamp: 'No raise', text: `You needed ${Math.round(PASS * 100)}% right to pass the promotion test. No raise this time.`, tone: 'bad' });
      else if (e.kind === 'double') setNote({ text: 'Your manager asks you to stay for a second shift tonight.', tone: 'info' });
      else if (e.kind === 'payday') (playSfx('pop'), setNote({ stamp: 'Payday', text: 'Knock the taxes off your paycheck pinata to see what you take home.', tone: 'info' }));
    }
    if (ev.length || Math.floor(v.t * 6) !== before) refresh();
  }, true);

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 250);
    return () => clearTimeout(id);
  }, [flash]);

  const pickJob = (id: JobId) => {
    const v = s.current;
    const test = isTestDay(v) ? testJob(v) : null;
    const best = JOBS.reduce((a, j) => (rate(v, j.id) > rate(v, a.id) ? j : a));
    guard(
      test && id !== test
        ? { title: 'You would miss the promotion test', text: `Today's test is for ${job(test).name}. Pass it and that job pays ${usd(job(test).raise)} an hour.` }
        : v.promoted && id !== v.promoted && { title: `${best.name} pays more now`, text: `You were promoted, so ${best.name} pays ${usd(rate(v, best.id))} an hour. This job pays ${usd(rate(v, id))}.` },
      () => work(id),
    );
  };
  const plan = (share: number) => {
    choosePlan(s.current, share);
    playSfx('click');
    setNote(share >= MATCH ? { stamp: 'Full match', text: `${Math.round(share * 100)}% of your pay goes into your 401(k), and your employer adds ${Math.round(MATCH * 100)}%.`, tone: 'good' } : { stamp: 'Match missed', text: `Your employer would add up to ${Math.round(MATCH * 100)}% of your pay. You get ${Math.round(Math.min(share, MATCH) * 100)}%.`, tone: 'bad' });
    refresh();
  };
  const work = (id: JobId) => {
    startShift(s.current, id, rng);
    playSfx('click');
    setNote(s.current.kind === 'test' ? { stamp: 'Test day', text: `${easy ? '' : 'Tasks come faster than on a normal shift. '}Get ${Math.round(PASS * 100)}% right for the raise.`, tone: 'info' } : null);
    refresh();
  };
  const pick = (i: number) => {
    const t = s.current.task;
    const ok = answer(s.current, i, rng);
    if (ok === null || !t) return;
    if (easy) setNote(ok ? null : { stamp: 'Not that one', text: `The answer was ${t.options[t.answer].label}.${s.current.job === 'aide' ? ' Breathing trouble, chest pain and heavy bleeding always go first.' : s.current.job === 'coder' ? ' Each bracket needs its matching partner.' : ''}`, tone: 'bad' });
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
    const v = s.current;
    const line = taxLines(v)[v.knocked];
    if (!knock(v)) return;
    if (line) coins(-line.amount, line.name, true);
    if (finished(v)) {
      call('Taxes', netPay(v) + saved401k(v) - gross(v));
      if (matched(v)) setTimeout(() => open.current && book('Employer 401(k) match', matched(v), 'Employer match'), 700);
      else if (!easy) call('401(k) match you turned down', -gross(v) * MATCH);
      if (shortFee(v)) setTimeout(() => open.current && book('Overdraft fee', -SHORT_FEE, 'Bills not covered'), 1500);
      setTimeout(() => open.current && finishRun(), easy ? 1300 : 2300);
    }
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (v.phase === 'benefits' && /^[1-4]$/.test(k)) plan(PLANS[Number(k) - 1]);
      else if (v.phase === 'board' && ['1', '2', '3'].includes(k)) pickJob(JOBS[Number(k) - 1].id);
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

  useNow(() => {
    const c = s.current;
    if (c.phase === 'board') return isTestDay(c) ? `Pick ${job(testJob(c)).name}. Pass the test today and it pays ${usd(job(testJob(c)).raise)} an hour.` : c.promoted ? `Pick ${job(c.promoted).name}. You were promoted, so it pays the most.` : 'Pick Trainee coder. It pays less now, but the raise is the biggest.';
    if (c.phase === 'shift' && c.task) return `Tap ${c.task.options[c.task.answer].label}.`;
    return 'Tap the pinata to take off each tax. What is left is yours to keep.';
  });

  const v = s.current;
  const DAYS = v.days, SHIFT_SECONDS = v.shiftSeconds, TAXES = taxesFor(v);
  const day = Math.min(v.day, DAYS);
  const meters: MeterSpec[] = [
    { label: 'Earned so far', icon: '💵', value: gross(v), fill: Math.min(1, gross(v) / 1200), text: usd(gross(v)), purse: true },
    { label: 'Hours', icon: '⏳', value: v.hoursWeek, fill: Math.min(1, v.hoursWeek / 48), text: `${v.hoursWeek} of ${DAYS * SHIFT_HOURS}${v.hoursWeek > 40 ? ' (overtime)' : ''}`, tone: v.hoursWeek > 40 ? 'warn' : undefined },
  ];
  const testFor = isTestDay(v) ? testJob(v) : null;
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.phase === 'payday' || v.phase === 'done' ? 1 : (day - 1 + (v.phase === 'shift' ? v.t / SHIFT_SECONDS : 0)) / DAYS} label={v.phase === 'payday' || v.phase === 'done' ? 'Payday' : `${DAY_NAMES[day - 1]}${v.kind === 'double' && v.phase === 'shift' ? ' night: double shift' : ''}${v.tired ? ' · tired' : ''}`} />
      <News note={note} />
      {v.phase === 'benefits' && (
        <div className="bk-app cc-offer">
          <b>First day: sign up for the 401(k)?</b>
          <span className="small">
            Your employer matches every dollar you put in, up to {Math.round(MATCH * 100)}% of your pay. What you put in skips income tax for now, but you cannot spend it on Friday, when {usd(BILLS)} of rent and bills are due.
          </span>
          <div className="lf-choices">
            {PLANS.map((p, i) => (
              <button key={p} type="button" className="lf-choice left" onClick={() => plan(p)}>
                {p ? `${Math.round(p * 100)}% of pay` : 'Nothing'} ({i + 1})
              </button>
            ))}
          </div>
        </div>
      )}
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
            <span style={{ width: `${Math.max(0, 1 - v.age / (v.taskTime * v.speed)) * 100}%` }} />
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
