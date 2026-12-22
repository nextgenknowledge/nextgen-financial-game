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
import { LOAN_FEE, boxesFor, refund, STD_DEDUCTION, customer, decideLoan, decideMissing, drop, finished, leftOutBill, lossCause, newTax, paper, taxScore, takeaway, tick, totals, type Box, type TaxState } from '@/game/sims/taxDayRush';
import { Debrief, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function TaxDayRush(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Desk key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const money = (v: number) => (v >= 0 ? `a refund of ${usd(v)}` : `${usd(v)} owed`);
const clock = (t: number, day: number) => {
  const mins = Math.floor((t / day) * 8 * 60);
  const h = 9 + Math.floor(mins / 60);
  return `${h > 12 ? h - 12 : h}:${String(mins % 60).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
};

function Desk({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<TaxState>(null as unknown as TaxState);
  if (!s.current) s.current = newTax(rng, easy ? 'entry' : 'advanced');
  const BOXES = boxesFor(s.current.level), CUSTOMERS = s.current.customers.length, DAY_SECONDS = s.current.daySeconds;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Each person brings a box of papers. Put each one where it belongs, and the government works out if they get money back.' : "It's the last day of tax season. Drop each paper into the right box on the return (keys 1 to 6). Get every return right before the office closes at 5pm.", tone: 'info' });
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
    const p = paper(s.current);
    guard(box === 'shred' && p && p.box !== 'shred' && { title: 'Are you sure it is not needed?', text: `This is a ${p.title}. The government gets a copy of it too, so leaving it out means a bill later.` }, () => file(box));
  };
  const file = (box: Box) => {
    const v = s.current;
    const k = v.k;
    const p = paper(v);
    if (!p || over.current) return;
    const ok = drop(v, box);
    playSfx(ok ? 'coin' : 'wrong');
    const f = v.filed[v.filed.length - 1];
    if (v.k !== k || v.pending === 'loan') {
      if (f.bill) book('Bills from the IRS', -f.bill, `${f.name}'s IRS bill`);
      else if (f.filedRefund < f.trueRefund) book('Money left behind', f.filedRefund - f.trueRefund, 'Money left behind');
      else if (f.trueRefund > 0) (flash(f.trueRefund, `${f.name}'s refund`), call('Refunds you won back', f.trueRefund));
    }
    if (v.k !== k || v.pending === 'loan') {
      // That was the last paper: the return is filed
      setNote(f.wrong ? { stamp: 'Mistakes', text: `${f.name}'s return is filed with ${f.wrong} mistake${f.wrong > 1 ? 's' : ''}${f.filedRefund !== f.trueRefund ? `: it shows ${money(f.filedRefund)}, but the right answer is ${money(f.trueRefund)}.` : '.'}${f.bill ? ` The IRS will send a bill for ${usd(f.bill)} with a penalty.` : ''}`, tone: 'bad' } : { stamp: 'Filed', text: f.trueRefund >= 0 ? `${f.name} gets ${usd(f.trueRefund)} back. All correct!` : `${f.name} owes ${usd(f.trueRefund)}, and there will be no surprise bill later. All correct!`, tone: 'good' });
      if (v.pending === 'loan') setNote({ text: `${f.name} is getting a ${usd(Math.max(0, f.trueRefund))} refund. A man at the door says: "Why wait? Get it today with our Instant Refund Loan, just a ${usd(LOAN_FEE)} fee!"`, tone: 'info' });
    } else if (!ok) setNote({ stamp: 'Wrong box', text: `"${p.title}" should go in ${BOXES.find((b) => b.id === p.box)!.name}. ${p.why}`, tone: 'bad' });
    else setNote(easy ? { stamp: 'Right', text: p.why, tone: 'good' } : null);
    if (finished(v)) return finishRun();
    refresh();
  };

  const missing = (wait: boolean) => guard(!wait && { title: 'The government already knows', text: 'Every 1099 is sent to the tax office too. If it is left out, a bill comes later, with extra to pay.' }, () => fetchIt(wait));
  const fetchIt = (wait: boolean) => {
    const v = s.current;
    decideMissing(v, wait);
    if (wait) playSfx('click');
    else book('Bills from the IRS', -leftOutBill(v), 'IRS bill later');
    setNote(wait ? { stamp: 'Worth the wait', text: `${customer(v)!.name} runs home for the form and is back soon. Better a short wait than a bill from the IRS.`, tone: 'good' } : { stamp: 'Left out', text: "Filed without it. The IRS gets its own copy of every 1099, so a bill with a penalty will follow.", tone: 'bad' });
    refresh();
  };
  const loan = (take: boolean) => guard(take && { title: `That costs ${usd(LOAN_FEE)}`, text: 'It is their own money, and it arrives free in about three weeks.' }, () => advise(take));
  const advise = (take: boolean) => {
    const v = s.current;
    decideLoan(v, take);
    if (take) book('Refund loan fee', -LOAN_FEE, 'Loan fee');
    else (playSfx('coin'), call('Loan fee avoided', LOAN_FEE));
    setNote(take ? { stamp: 'Costly loan', text: `The loan fee eats ${usd(LOAN_FEE)} of the refund. Filing online, the free refund usually arrives in about three weeks.`, tone: 'bad' } : { stamp: 'Good advice', text: 'Worth waiting: a refund filed online usually arrives in about three weeks, for free.', tone: 'good' });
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

  useNow(() => {
    const c = s.current;
    if (c.pending === 'missing') return 'Send them home for the form. It is worth the short wait.';
    if (c.pending === 'loan') return 'Tell them to wait. The refund is free.';
    const q = paper(c);
    return q ? `Put it in ${BOXES.find((b) => b.id === q.box)!.name}. ${q.why}` : 'Wait for the next person to sit down.';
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
      <Progress value={v.t / DAY_SECONDS} label={`${clock(v.t, DAY_SECONDS)} · closes at 5:00 pm`} />
      <News note={note} />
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
          <div className="tx-boxes six">
            {BOXES.map((b, i) => (
              <button key={b.id} type="button" className="btn tx-box" onClick={() => put(b.id)} disabled={!p}>
                <span aria-hidden="true">{b.icon}</span> {b.name} ({i + 1})
              </button>
            ))}
          </div>
        </div>
        <div className="tx-return">
          <b className="small">{easy ? 'Tax return' : 'Form 1040 (simplified)'}{c ? `: ${c.name}` : ''}</b>
          {sofar && (
            <div className="le-stats">
              <span>{easy ? 'Pay from jobs' : 'Wages'}</span>
              <b>{usd(sofar.wages)}</b>
              <span>{easy ? 'Side-job money' : 'Side-hustle income'}</span>
              <b>{usd(sofar.side)}</b>
              {!easy && (
                <>
                  <span>Minus side-hustle costs</span>
                  <b>{usd(sofar.expense)}</b>
                  <span>Minus student loan interest</span>
                  <b>{usd(sofar.student ?? 0)}</b>
                </>
              )}
              <span>Bank interest</span>
              <b>{usd(sofar.interest)}</b>
              <span>{easy ? 'Tax-free amount' : 'Standard deduction'}</span>
              <b>{usd(STD_DEDUCTION)}</b>
              <span>{easy ? 'Tax already paid' : 'Tax already withheld'}</span>
              <b>{usd(sofar.withheld)}</b>
              <span>{refund(sofar) >= 0 ? 'Refund so far' : 'Owed so far'}</span>
              <b className={refund(sofar) < 0 ? 'bad' : undefined}>{usd(refund(sofar))}</b>
            </div>
          )}
          <span className="tiny muted">{easy ? 'If too much tax was taken from their pay, they get it back.' : 'The return works out the tax: 10% then 12% on income above the standard deduction, plus about 15% self-employment tax on side-hustle profit.'}</span>
        </div>
      </div>
    </>
  );
}
