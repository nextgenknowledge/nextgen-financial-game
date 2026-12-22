'use client';
/**
 * Debt Knockdown (Borrowing Booth): aim each month's extra payment at a tower of debts while interest
 * makes the blocks grow. Model: src/game/sims/debtKnockdown.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { DEFER_MONTH, MOVE_APR, MOVE_FEE, MOVE_FREE, PAYDAY_FEE, aim, costliest, decideSurprise, extra, finished, knockScore, lossCause, minimum, minimums, newKnock, owed, setMinimumsOnly, takeaway, tick, type KnockState } from '@/game/sims/debtKnockdown';
import { Debrief, Light, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function DebtKnockdown(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Tower key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

function Tower({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<KnockState>(null as unknown as KnockState);
  if (!s.current) s.current = newKnock(rng, easy ? 'entry' : 'advanced');
  const { startTotal: START_TOTAL, budget: BUDGET, months: MONTHS } = s.current;
  const paid = useRef(0);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `You owe ${usd(START_TOTAL)}. Each month you pay ${usd(BUDGET)}. Tap the debt that gets your extra money: the one that costs the most.` : `You owe ${usd(START_TOTAL)} on four debts and have ${usd(BUDGET)} a month. Minimums are paid for you; aim the rest. The store card's 0% ends in month ${DEFER_MONTH}, and then all the interest it hid is added.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = knockScore(v);
    call('Interest', -(v.interest - v.backdated));
    call('Payday loan fees', -v.fees);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '💥' : score >= 45 ? '🎯' : '⚠',
      title: owed(v) ? `${easy ? 'A year' : 'Two years'} later you owe ${usd(owed(v))}` : `Debt-free in ${v.log.length} months!`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Interest paid</span>
          <b>{usd(v.interest)}</b>
          {v.fees > 0 && (
            <>
              <span>Payday loan fees</span>
              <b className="bad">{usd(v.fees)}</b>
            </>
          )}
          {v.wantsCharged > 0 && (
            <>
              <span>Wants charged to cards</span>
              <b className="bad">{usd(v.wantsCharged)}</b>
            </>
          )}
          {v.debts.map((d) => (
            <span key={d.id} style={{ display: 'contents' }}>
              <span>
                {d.name} ({pct(d.apr)})
              </span>
              <b>{d.paidOffMonth ? `paid off in month ${d.paidOffMonth}` : usd(d.balance)}</b>
            </span>
          ))}
        </div>
      ),
      summary: owed(v) ? `Knocked debt down to ${usd(owed(v))}.` : 'Knocked down every debt.',
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = Math.floor(v.t * 4);
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'knocked') (flash(e.debt.start, 'Knocked down!'), setNote({ stamp: 'Knocked down', text: easy ? `The ${e.debt.name} is gone! Now you have more extra money for the next one.` : `The ${e.debt.name.replace(', 0% for now', '')} is paid off. Its minimum now joins your extra payment.`, tone: 'good' }));
      else if (e.kind === 'promoEnd') {
        if (e.added > 0) book('Interest that came back', -e.added, 'Deferred interest');
        else playSfx('wrong');
        setNote({ stamp: '0% is over', text: e.added > 0 ? `The ${e.debt.name} added ${usd(e.added)}: every month of interest since the day you bought. It now charges ${pct(e.debt.apr)}.` : `The ${e.debt.name} now charges ${pct(e.debt.apr)} on the ${usd(e.debt.balance)} still there.`, tone: 'bad' });
      } else if (e.kind === 'month' && (e.month - 1) % 3 === 0) {
        flash(paid.current - v.interest, 'Interest, 3 months', true);
        paid.current = v.interest;
      } else if (e.kind === 'rollover') (flash(-e.fee, 'Payday fees', true), setNote({ stamp: 'Fees', text: `The payday loan rolled over: ${usd(e.fee)} in fees this month, and you still owe all of it.`, tone: 'bad' }));
      else if (e.kind === 'surprise') (playSfx('pop'), setNote(null));
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor(v.t * 4) !== before) refresh();
  }, true);

  const choose = (yes: boolean) => {
    const p = s.current.pending;
    if (!p) return;
    guard(
      yes &&
        (p.kind === 'surprise'
          ? { title: 'Payday loans cost a lot', text: `This one adds ${usd(PAYDAY_FEE * 2)} every month until you pay it all back. The credit card is much cheaper.` }
          : { title: 'This makes a debt grow', text: `${usd(p.cost)} goes back on a card you are trying to pay off.` }),
      () => settle(yes),
    );
  };
  const settle = (yes: boolean) => {
    const v = s.current;
    const p = v.pending;
    if (!p) return;
    decideSurprise(v, yes);
    if (p.kind === 'move') {
      const fee = Math.round(p.cost * MOVE_FEE);
      if (yes) (flash(-fee, 'Transfer fee', true), (paid.current += fee));
      else playSfx('click');
      setNote(yes ? { stamp: 'Moved', text: `${usd(p.cost)} now costs nothing for ${MOVE_FREE} months. Pay it down before the rate jumps to ${pct(MOVE_APR)}.`, tone: 'good' } : { stamp: 'Stayed', text: `${usd(p.cost)} stays on the card at ${pct(0.249)}, about ${usd((p.cost * 0.249) / 12)} of interest a month.`, tone: 'info' });
      return refresh();
    }
    if (p.kind === 'want' && yes) book('Wants charged to cards', -p.cost, p.name);
    else if (p.kind === 'want') call('Wants you skipped', p.cost);
    if (p.kind === 'surprise' || !yes) playSfx(yes ? 'alarm' : 'click');
    setNote(p.kind === 'want' ? (yes ? { stamp: 'Debt grew', text: `Charged ${usd(p.cost)}. That block just grew back.`, tone: 'bad' } : { stamp: 'Skipped', text: 'You skipped it. More of your money keeps knocking blocks down.', tone: 'good' }) : yes ? { stamp: 'Costly loan', text: `Payday loan: ${usd(p.cost)} now, and ${usd(PAYDAY_FEE)} every two weeks until it's repaid. Knock it down fast!`, tone: 'bad' } : { stamp: 'Cheaper way', text: `${usd(p.cost)} went on the credit card at ${pct(0.249)}${easy ? ', which costs far less than a payday loan' : ''}.`, tone: 'info' });
    refresh();
  };
  const target = (id: string) => {
    const v = s.current;
    const d = v.debts.find((x) => x.id === id), top = costliest(v);
    if (!d || d.balance <= 0) return;
    guard(top && top.id !== id && top.apr - d.apr > 0.1 && { title: `The ${top.name.toLowerCase()} costs more`, text: `It charges ${pct(top.apr)} a year. The ${d.name.toLowerCase()} only charges ${pct(d.apr)}, so it can wait.` }, () => {
      aim(v, id);
      playSfx('click');
      refresh();
    });
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      const i = ['1', '2', '3', '4', '5', '6'].indexOf(k);
      if (v.pending && (k === '1' || k === '2')) choose(k === '1');
      else if (!v.pending && i >= 0 && v.debts[i]) target(v.debts[i].id);
      else if (!easy && !v.pending && k === 'm') (setMinimumsOnly(v, !v.minimumsOnly), refresh());
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const v = s.current;
    if (v.pending) return v.pending.kind === 'want' ? 'Skip it. Your money is needed to pay off debt.' : 'Put it on the credit card. The payday loan costs far more.';
    const top = costliest(v);
    return !top ? 'All your debts are gone!' : top.id === v.target ? `Good: your extra money is on the ${top.name.toLowerCase()}, the one that costs the most.` : `Tap the ${top.name.toLowerCase()}. It costs the most.`;
  });

  const v = s.current;
  const dear = costliest(v);
  const top = Math.max(...v.debts.map((d) => d.start), ...v.debts.map((d) => d.balance));
  const meters: MeterSpec[] = [
    { label: 'Total owed', icon: '💳', value: owed(v), fill: Math.min(1, owed(v) / START_TOTAL), text: usd(owed(v)), tone: owed(v) > START_TOTAL ? 'bad' : undefined, purse: true },
    { label: 'Interest so far', icon: '⚠', value: v.interest + v.fees, fill: Math.min(1, (v.interest + v.fees) / (easy ? 800 : 2500)), text: usd(v.interest + v.fees), tone: v.fees > 0 ? 'bad' : 'warn' },
  ];
  const p = v.pending;
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month - 1 + v.t / v.seconds) / MONTHS} label={`Month ${Math.min(v.month, MONTHS)} of ${MONTHS} · ${easy ? `extra money this month: ${usd(extra(v))}` : `minimums ${usd(minimums(v))} · extra ${usd(extra(v))}`}`} />
      <News note={note} />
      {p && (
        <div className="bk-app cc-offer">
          <b>
            {p.name}: {usd(p.cost)}
          </b>
          {p.kind === 'move' ? (
            <>
              <span className="small">
                Move it off your {pct(0.249)} card to 0% for {MOVE_FREE} months. The fee is {MOVE_FEE * 100}% ({usd(p.cost * MOVE_FEE)}), and after that it charges {pct(MOVE_APR)}.
              </span>
              <div className="lf-choices">
                <button type="button" className="lf-choice left" onClick={() => choose(true)}>
                  Move it (1)
                </button>
                <button type="button" className="lf-choice right" onClick={() => choose(false)}>
                  Leave it (2)
                </button>
              </div>
            </>
          ) : p.kind === 'surprise' ? (
            <>
              <span className="small">
                {easy ? `A payday lender offers quick cash, for ${usd(PAYDAY_FEE)} every two weeks. Or you can use your credit card.` : `A payday lender offers easy money: ${usd(PAYDAY_FEE)} fee every two weeks, no credit check. That's about ${pct((PAYDAY_FEE * 26) / p.cost)} a year. Or put it on your credit card at ${pct(0.249)}.`}
              </span>
              <div className="lf-choices">
                <button type="button" className="lf-choice right" onClick={() => choose(true)}>
                  Take the payday loan (1)
                </button>
                <button type="button" className="lf-choice left" onClick={() => choose(false)}>
                  Put it on the card (2)
                </button>
              </div>
            </>
          ) : (
            <div className="lf-choices">
              <button type="button" className="lf-choice right" onClick={() => choose(true)}>
                Charge it (1)
              </button>
              <button type="button" className="lf-choice left" onClick={() => choose(false)}>
                Skip it (2)
              </button>
            </div>
          )}
        </div>
      )}
      <div className="dk-tower">
        {v.debts.map((d, i) => {
          const gone = d.balance <= 0;
          return (
            <button key={d.id} type="button" className={cls('dk-block', d.id === v.target && !gone && 'aim', gone && 'gone', d.payday && 'payday')} onClick={() => target(d.id)} disabled={gone || !!p}>
              <span className="dk-fill" style={{ height: `${Math.max(4, (d.balance / top) * 100)}%` }} />
              <span className="dk-label">
                <span aria-hidden="true">{gone ? '💥' : d.icon}</span>
                <b>
                  {d.name} ({i + 1})
                </b>
                <span className="small">{gone ? 'Knocked down!' : usd(d.balance)}</span>
                {!gone && (
                  <span className="tiny">
                    {d.payday ? `${usd(PAYDAY_FEE * 2)} fee a month` : easy ? `costs ${pct(d.apr)} a year` : `${pct(d.apr)} APR · min ${usd(minimum(d))}`}
                  </span>
                )}
                {!gone && d.freeUntil && (
                  <span className="tiny dk-due">
                    0% ends month {d.freeUntil}, then {pct(d.later!)}
                    {d.back ? ` + ${usd(d.back)}` : ''}
                  </span>
                )}
                {easy && !gone && <Light tone={d.id === dear?.id ? 'bad' : d.apr > 0.15 ? 'warn' : 'good'} text={d.id === dear?.id ? 'Costs most' : d.apr > 0.15 ? 'Next' : 'Can wait'} />}
                {d.id === v.target && !gone && (
                  <span className="tiny dk-aim">
                    <span aria-hidden="true">🎯</span> extra goes here
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {!easy && <label className="small dk-min">
        <input type="checkbox" checked={v.minimumsOnly} onChange={(e) => (setMinimumsOnly(v, e.target.checked), refresh())} /> Pay only the minimums and spend the rest (M)
      </label>}
    </>
  );
}
