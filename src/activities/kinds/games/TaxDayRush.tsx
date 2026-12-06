'use client';
/**
 * Tax Day Rush (Tax Office): sort each customer's papers into the right box on their return
 * before closing time. Model: src/game/sims/taxDayRush.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BOXES, CUSTOMERS, DAY_SECONDS, LOAN_FEE, STD_DEDUCTION, customer, decideLoan, decideMissing, drop, finished, leftOutBill, lossCause, newTax, paper, taxScore, takeaway, tick, totals, type Box, type TaxState } from '@/game/sims/taxDayRush';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function TaxDayRush(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Desk key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const money = (v: number) => (v >= 0 ? `refund ${usd(v)}` : `owes ${usd(v)}`);
const clock = (t: number) => {
  const mins = Math.floor((t / DAY_SECONDS) * 8 * 60);
  const h = 9 + Math.floor(mins / 60);
  return `${h > 12 ? h - 12 : h}:${String(mins % 60).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
};

function Desk({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<TaxState>(newTax(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: "It's the last day of tax season. Drop each paper into the right box on the return (keys 1 to 5). Get every return right before the office closes at 5pm.", tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = taxScore(v);
    const right = v.filed.reduce((a, f) => a + f.right, 0);
    const total = v.filed.reduce((a, f) => a + f.right + f.wrong, 0);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🧾' : '💸',
      title: `${v.filed.length} of ${CUSTOMERS} returns filed, ${right} of ${total} papers right`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          {v.filed.map((f) => (
            <span key={f.name} style={{ display: 'contents' }}>
              <span>
                {f.name}: {money(f.trueRefund)}
              </span>
              <b className={f.wrong ? 'bad' : undefined}>{f.wrong ? (f.bill ? `IRS bill ${usd(f.bill)}` : f.filedRefund !== f.trueRefund ? `filed ${money(f.filedRefund)}` : `${f.wrong} misfiled`) : 'correct'}</b>
            </span>
          ))}
          {v.leftOut && (
            <>
              <span>Missing 1099 filed without</span>
              <b className="bad">IRS bill about {usd(leftOutBill(v))}</b>
            </>
          )}
          {v.loanTaken && (
            <>
              <span>Refund loan fee</span>
              <b className="bad">{usd(LOAN_FEE)}</b>
            </>
          )}
        </div>
      ),
      summary: `Filed ${v.filed.length} tax returns.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = Math.ceil(v.t);
    tick(v, dt);
    if (finished(v)) return finishRun();
    if (Math.ceil(v.t) !== before) refresh();
  }, true);

  const put = (box: Box) => {
    const v = s.current;
    const k = v.k;
    const p = paper(v);
    if (!p || over.current) return;
    const ok = drop(v, box);
    playSfx(ok ? 'coin' : 'wrong');
    const f = v.filed[v.filed.length - 1];
    if (v.k !== k || v.pending === 'loan') {
      // That was the last paper: the return is filed
      setNote(f.wrong ? { text: `${f.name}'s return is filed with ${f.wrong} mistake${f.wrong > 1 ? 's' : ''}${f.filedRefund !== f.trueRefund ? `: it shows ${money(f.filedRefund)}, but the right answer is ${money(f.trueRefund)}.` : '.'}${f.bill ? ` The IRS will send a bill for ${usd(f.bill)} with a penalty.` : ''}`, tone: 'bad' } : { text: `${f.name}'s return is filed: ${money(f.trueRefund)}. All correct!`, tone: 'good' });
      if (v.pending === 'loan') setNote({ text: `${f.name} is getting a ${usd(Math.max(0, f.trueRefund))} refund. A man at the door says: "Why wait? Get it today with our Instant Refund Loan, just a ${usd(LOAN_FEE)} fee!"`, tone: 'info' });
    } else if (!ok) setNote({ text: `"${p.title}" should go in ${BOXES.find((b) => b.id === p.box)!.name}. ${p.why}`, tone: 'bad' });
    else setNote(null);
    if (finished(v)) return finishRun();
    refresh();
  };

  const missing = (wait: boolean) => {
    const v = s.current;
    decideMissing(v, wait);
    playSfx(wait ? 'click' : 'wrong');
    setNote(wait ? { text: `${customer(v)!.name} runs home for the form and is back soon. Better a short wait than a bill from the IRS.`, tone: 'good' } : { text: "Filed without it. The IRS gets its own copy of every 1099, so a bill with a penalty will follow.", tone: 'bad' });
    refresh();
  };
  const loan = (take: boolean) => {
    const v = s.current;
    decideLoan(v, take);
    playSfx(take ? 'wrong' : 'coin');
    setNote(take ? { text: `The loan fee eats ${usd(LOAN_FEE)} of the refund. Filing online, the free refund usually arrives in about three weeks.`, tone: 'bad' } : { text: 'Good advice: a refund filed online usually arrives in about three weeks, for free.', tone: 'good' });
    if (finished(v)) return finishRun();
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const n = Number(e.key);
      if (v.pending && (n === 1 || n === 2)) {
        if (v.pending === 'missing') missing(n === 1);
        else loan(n === 1);
      } else if (n >= 1 && n <= BOXES.length) put(BOXES[n - 1].id);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const c = customer(v);
  const p = paper(v);
  const right = v.filed.reduce((a, f) => a + f.right, 0);
  const total = v.filed.reduce((a, f) => a + f.right + f.wrong, 0);
  const meters: MeterSpec[] = [
    { label: 'Returns filed', icon: '🧾', value: v.filed.length, fill: v.filed.length / CUSTOMERS, text: `${v.filed.length} of ${CUSTOMERS}` },
    { label: 'Papers right', icon: '⭐', value: right, fill: total ? right / total : 0, text: total ? `${Math.round((right / total) * 100)}%` : '-', tone: total && right / total < 0.8 ? 'bad' : 'good' },
    { label: 'Queue', icon: '🧑', value: CUSTOMERS - v.k, fill: (CUSTOMERS - v.k) / CUSTOMERS, text: `${Math.max(0, CUSTOMERS - v.k - 1)} waiting` },
  ];
  const sofar = c ? totals(c.papers.slice(0, v.boxes.length), v.boxes) : null;
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.t / DAY_SECONDS} label={`${clock(v.t)} · closes at 5:00 pm`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {v.pending === 'missing' && c && (
        <div className="bk-app cc-offer">
          <b>{c.name}: "Oh no, I also did photography through an app this year. They sent me a 1099 but I left it at home. Can we just file without it?"</b>
          <div className="lf-choices">
            <button type="button" className="lf-choice left" onClick={() => missing(true)}>
              Go and get it (1)
            </button>
            <button type="button" className="lf-choice right" onClick={() => missing(false)}>
              File without it (2)
            </button>
          </div>
        </div>
      )}
      {v.pending === 'loan' && (
        <div className="bk-app cc-offer">
          <b>What do you tell {c?.name}?</b>
          <div className="lf-choices">
            <button type="button" className="lf-choice right" onClick={() => loan(true)}>
              Take the instant loan (1)
            </button>
            <button type="button" className="lf-choice left" onClick={() => loan(false)}>
              Wait for the free refund (2)
            </button>
          </div>
        </div>
      )}
      <div className="tx-desk">
        <div className="tx-left">
          {c && (
            <span className="small">
              <b>{c.name}</b>'s shoebox: {c.papers.length - v.i} paper{c.papers.length - v.i === 1 ? '' : 's'} left
            </span>
          )}
          {p ? (
            <div className="tx-paper" key={`${v.k}-${v.i}`}>
              <b className="tx-form">{p.title}</b>
              <span>{p.detail}</span>
            </div>
          ) : (
            <div className="tx-paper muted">{v.pending ? 'Waiting for your advice…' : v.k < CUSTOMERS ? 'Next customer walking up…' : 'No one left in the queue.'}</div>
          )}
          <div className="tx-boxes">
            {BOXES.map((b, i) => (
              <button key={b.id} type="button" className="btn tx-box" onClick={() => put(b.id)} disabled={!p}>
                <span aria-hidden="true">{b.icon}</span> {b.name} ({i + 1})
              </button>
            ))}
          </div>
        </div>
        <div className="tx-return">
          <b className="small">Form 1040 (simplified){c ? `: ${c.name}` : ''}</b>
          {sofar && (
            <div className="le-stats">
              <span>Wages</span>
              <b>{usd(sofar.wages)}</b>
              <span>Side-hustle income</span>
              <b>{usd(sofar.side)}</b>
              <span>Minus side-hustle costs</span>
              <b>{usd(sofar.expense)}</b>
              <span>Bank interest</span>
              <b>{usd(sofar.interest)}</b>
              <span>Standard deduction</span>
              <b>{usd(STD_DEDUCTION)}</b>
              <span>Tax already withheld</span>
              <b>{usd(sofar.withheld)}</b>
            </div>
          )}
          <span className="tiny muted">The return works out the tax: 10% then 12% on income above the standard deduction, plus about 15% self-employment tax on side-hustle profit.</span>
        </div>
      </div>
    </>
  );
}
