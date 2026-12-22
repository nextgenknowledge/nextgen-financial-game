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
import { BURIED, LANES, LOAN_APR, LOT, PLAYER_X, biggestBill, cashIn, finished, inStorm, invest, lossCause, move, newRainy, progress, rainyScore, takeaway, tick, type RainyState } from '@/game/sims/rainyDay';
import { Debrief, Light, Meters, Progress, book, call, flash, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function RainyDayRun(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Runner key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

function Runner({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<RainyState>(null as unknown as RainyState);
  if (!s.current) s.current = newRainy(rng, easy ? 'entry' : 'advanced');
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Tap a lane to move. Catch the coins and dodge the things you do not need. Big bills hit every lane, so save up for them.' : 'Up and down arrows (or W and S) change lanes. Catch paychecks, dodge the wants, and let the fund pay the bills you cannot dodge. Once the fund is big enough, invest the spare cash.', tone: 'info' });
  const over = useRef(false);
  const frame = useRef(0);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = rainyScore(v);
    call('Paychecks caught', v.coins * (easy ? 70 : 60));
    call('Index fund', v.invested + v.takenOut - v.putIn);
    onEnd({
      score,
      won: score >= 45,
      icon: v.buried ? '⛓' : score >= 70 ? '☂' : '🌧',
      title: v.buried ? `Buried by debt after ${Math.round(v.t)} seconds` : `You made it through the storm with ${usd(v.fund + v.invested)} saved`,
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
          {v.putIn > 0 && (
            <>
              <span>Put in the index fund</span>
              <b>{usd(v.putIn)}</b>
              <span>What it became</span>
              <b className={v.invested + v.takenOut < v.putIn ? 'bad' : undefined}>{usd(v.invested + v.takenOut)}</b>
            </>
          )}
          <span>Distance</span>
          <b>{Math.round(progress(v) * 100)}%</b>
        </div>
      ),
      summary: v.buried ? 'Got buried by emergency debt.' : `Ran through the storm with ${usd(v.fund + v.invested)} saved.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'coin') flash(easy ? 70 : 60, undefined, true);
      else if (e.kind === 'want') (book('Wants you ran into', -e.item.amount, e.item.label, true), setNote({ stamp: 'A want', text: `${e.item.label}: -${usd(e.item.amount)}${e.borrowed > 0 ? `, ${usd(e.borrowed)} of it borrowed` : ''}.`, tone: 'bad' }));
      else if (e.kind === 'bill') (e.borrowed > 0 ? book('Borrowed for bills', -e.borrowed, `${e.item.label}: borrowed`) : playSfx('star'), call('Bills your fund covered', e.item.amount - e.borrowed), setNote(e.borrowed > 0 ? { stamp: 'Not enough', text: easy ? `${e.item.label} cost ${usd(e.item.amount)}. You had to borrow ${usd(e.borrowed)}, and the loan grows until you pay it back.` : `${e.item.label}: ${usd(e.item.amount)}. The fund was short, so ${usd(e.borrowed)} went on a ${LOAN_APR * 100}% loan.`, tone: 'bad' } : { stamp: 'Covered', text: `${e.item.label}: ${usd(e.item.amount)}, paid from your umbrella fund. No loan needed!`, tone: 'good' }));
      else if (e.kind === 'storm') (e.fell > 1 ? flash(-e.fell, 'Index fund fell') : playSfx('wrong'), setNote({ stamp: 'Laid off', text: easy ? 'You lost your job! Few coins for a while, but bills keep coming. Your savings have to carry you.' : `Hardly any paychecks for a while, but the bills keep coming.${e.fell > 1 ? ` The market fell too: your index fund is down ${usd(e.fell)}.` : ''}`, tone: 'bad' }));
      else if (e.kind === 'stormEnd') (e.rose > 1 ? flash(e.rose, 'Index fund recovers') : playSfx('cash'), setNote({ stamp: 'New job', text: `Paychecks are back!${e.rose > 1 ? ` You kept the index fund, and it won back ${usd(e.rose)}.` : ''}`, tone: 'good' }));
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

  const put = () => {
    const v = s.current;
    const ok = invest(v);
    playSfx(ok ? 'coin' : 'wrong');
    setNote(ok ? (v.fund < biggestBill(v) ? { stamp: 'Risky', text: `${usd(LOT)} invested, but only ${usd(v.fund)} of cash is left. A bill can be ${usd(biggestBill(v))}.`, tone: 'bad' } : { stamp: 'Invested', text: `${usd(LOT)} is in the index fund, and ${usd(v.fund)} of cash is still there for bills.`, tone: 'good' }) : { text: `You need ${usd(LOT)} in the fund to invest.`, tone: 'info' });
    refresh();
  };
  const take = () => {
    const out = cashIn(s.current);
    if (!out) return playSfx('wrong');
    playSfx('cash');
    setNote(inStorm(s.current) ? { stamp: 'Sold low', text: `${usd(out)} back in cash, sold while prices are down.`, tone: 'bad' } : { stamp: 'Cashed in', text: `${usd(out)} is back in cash.`, tone: 'info' });
    refresh();
  };

  useNow(() => {
    const v = s.current;
    if (v.debt > 0) return `You owe ${usd(v.debt)}. Catch every coin: half of each one pays the loan.`;
    return v.fund < biggestBill(v) ? `Catch coins and skip the treats. You need ${usd(biggestBill(v) - v.fund)} more to be ready for any bill.` : 'You are ready for the next bill. Keep catching coins and dodge the treats.';
  });

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') go(-1);
      else if (k === 'arrowdown' || k === 's') go(1);
      else if (!easy && k === ' ') put();
      else if (!easy && k === 'x') take();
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
    { label: 'Umbrella fund', icon: '☂', value: v.fund, fill: Math.min(1, v.fund / 1500), text: usd(v.fund), tone: v.fund < biggestBill(v) ? 'warn' : 'good', purse: true },
    ...(easy ? [] : [{ label: 'Index fund', icon: '📈', value: v.invested, fill: Math.min(1, v.invested / 1500), text: usd(v.invested) } as MeterSpec]),
    { label: easy ? 'You owe' : `Loan at ${LOAN_APR * 100}%`, icon: '⛓', value: v.debt, fill: Math.min(1, v.debt / BURIED), text: v.debt > 0 ? `${usd(v.debt)} of ${usd(BURIED)}` : 'None', tone: v.debt > 0 ? 'bad' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={progress(v)} label={`${Math.max(0, Math.round(v.duration - v.t))} seconds to go${storm ? ' · laid off!' : ''}`} />
      <News note={note} />
      {easy && (
        <div className="rd-ready">
          <Light tone={v.fund >= biggestBill(v) ? 'good' : v.fund >= biggestBill(v) / 2 ? 'warn' : 'bad'} text={v.fund >= biggestBill(v) ? 'Ready for any bill' : `Save ${usd(biggestBill(v) - v.fund)} more to be ready`} />
          <span className="small">Next bill in {Math.max(1, Math.ceil(v.billIn + 3))} s</span>
        </div>
      )}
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
      <div className="lf-choices rd-buttons">
        <button type="button" className="btn small rd-step" onClick={() => go(-1)}>
          Up (W)
        </button>
        <button type="button" className="btn small rd-step" onClick={() => go(1)}>
          Down (S)
        </button>
        {!easy && (
          <>
            <button type="button" className="btn small" onClick={put} disabled={v.fund < LOT}>
              Invest {usd(LOT)} (Space)
            </button>
            <button type="button" className="btn small" onClick={take} disabled={v.invested <= 0}>
              Cash it in (X)
            </button>
          </>
        )}
      </div>
    </>
  );
}
