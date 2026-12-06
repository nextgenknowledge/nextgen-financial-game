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
import { BUDGET, MONTHS, MONTH_SECONDS, PAYDAY_FEE, START_TOTAL, aim, decideSurprise, extra, finished, knockScore, lossCause, minimum, minimums, newKnock, owed, setMinimumsOnly, takeaway, tick, type KnockState } from '@/game/sims/debtKnockdown';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function DebtKnockdown(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Tower key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

function Tower({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<KnockState>(newKnock(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You owe ${usd(START_TOTAL)} on four debts and have ${usd(BUDGET)} a month for them. The minimums are paid automatically; tap a block (or press 1 to 4) to aim the rest. Interest grows every block while you wait.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = knockScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '💥' : score >= 45 ? '🎯' : '⚠',
      title: owed(v) ? `Two years later you owe ${usd(owed(v))}` : `Debt-free in ${v.log.length} months!`,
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
      if (e.kind === 'knocked') (playSfx('cash'), setNote({ text: `Knocked down! The ${e.debt.name} is paid off. Its minimum now joins your extra payment.`, tone: 'good' }));
      else if (e.kind === 'rollover') (playSfx('wrong'), setNote({ text: `The payday loan rolled over: ${usd(e.fee)} in fees this month, and you still owe all of it.`, tone: 'bad' }));
      else if (e.kind === 'surprise') (playSfx('pop'), setNote(null));
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor(v.t * 4) !== before) refresh();
  }, true);

  const choose = (yes: boolean) => {
    const v = s.current;
    const p = v.pending;
    if (!p) return;
    decideSurprise(v, yes);
    playSfx(yes ? 'wrong' : 'click');
    setNote(p.kind === 'want' ? (yes ? { text: `Charged ${usd(p.cost)}. That block just grew back.`, tone: 'bad' } : { text: 'You skipped it. More of your money keeps knocking blocks down.', tone: 'good' }) : yes ? { text: `Payday loan: ${usd(p.cost)} now, and ${usd(PAYDAY_FEE)} every two weeks until it's repaid. Knock it down fast!`, tone: 'bad' } : { text: `${usd(p.cost)} went on the credit card at ${pct(0.249)}.`, tone: 'info' });
    refresh();
  };
  const target = (id: string) => {
    aim(s.current, id);
    playSfx('click');
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      const i = ['1', '2', '3', '4', '5', '6'].indexOf(k);
      if (v.pending && (k === '1' || k === '2')) choose(k === '1');
      else if (!v.pending && i >= 0 && v.debts[i]) target(v.debts[i].id);
      else if (!v.pending && k === 'm') (setMinimumsOnly(v, !v.minimumsOnly), refresh());
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const top = Math.max(...v.debts.map((d) => d.start), ...v.debts.map((d) => d.balance));
  const meters: MeterSpec[] = [
    { label: 'Total owed', icon: '💳', value: owed(v), fill: Math.min(1, owed(v) / START_TOTAL), text: usd(owed(v)), tone: owed(v) > START_TOTAL ? 'bad' : undefined },
    { label: 'Interest so far', icon: '⚠', value: v.interest + v.fees, fill: Math.min(1, (v.interest + v.fees) / 3000), text: usd(v.interest + v.fees), tone: v.fees > 0 ? 'bad' : 'warn' },
  ];
  const p = v.pending;
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month - 1 + v.t / MONTH_SECONDS) / MONTHS} label={`Month ${Math.min(v.month, MONTHS)} of ${MONTHS} · minimums ${usd(minimums(v))} · extra ${usd(extra(v))}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {p && (
        <div className="bk-app cc-offer">
          <b>
            {p.name}: {usd(p.cost)}
          </b>
          {p.kind === 'surprise' ? (
            <>
              <span className="small">
                A payday lender offers easy money: {usd(PAYDAY_FEE)} fee every two weeks, no credit check. That's about {pct((PAYDAY_FEE * 26) / p.cost)} a year. Or put it on your credit card at {pct(0.249)}.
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
                    {d.payday ? `${usd(PAYDAY_FEE * 2)} fee a month` : `${pct(d.apr)} APR · min ${usd(minimum(d))}`}
                  </span>
                )}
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
      <label className="small dk-min">
        <input type="checkbox" checked={v.minimumsOnly} onChange={(e) => (setMinimumsOnly(v, e.target.checked), refresh())} /> Pay only the minimums and spend the rest (M)
      </label>
    </>
  );
}
