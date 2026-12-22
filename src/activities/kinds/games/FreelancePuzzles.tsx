'use client';
/**
 * Freelance Puzzles (Coding Café): set your rate and tax pot each Monday, accept or decline client
 * offers during the week, and solve each job's tile puzzle to deliver it. Model:
 * src/game/sims/freelance.ts.
 */
import { activeUnlocks } from './career';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BURNOUT, CAPACITY, DEPOSIT_COST, LIVING, RETAINER_CUT, RETAINER_HOURS, TAX_RATE, WEEK_SECONDS, decideRetainer, fairRate, offerLife, potsFor, retainerPay, setDeposit, accept, decline, finished, freelanceScore, lossCause, net, newFreelance, offeredHours, payFor, setPot, setRate, startWeek, strain, takeaway, tap, tick, type FreelanceState } from '@/game/sims/freelance';
import { Debrief, Light, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function FreelancePuzzles(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Cafe key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

function Cafe({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<FreelanceState>(newFreelance({ level: easy ? 'entry' : 'advanced', bust: activeUnlocks('freelance-puzzles').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `You fix websites for shops. Living costs ${usd(LIVING)} a week. Set your price, save some for tax, then take on jobs.` : `You're a freelance coder with ${usd(500)} and ${usd(LIVING)} a week of living costs. Set your hourly rate and a tax pot, then take on client jobs. Clients pay the week after you deliver.`, tone: 'info' });
  const [shake, setShake] = useState(0);
  const over = useRef(false);
  const counted = useRef(0);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    // The last invoices are collected as the run ends
    call('Client work', v.earned - counted.current);
    const score = freelanceScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '💻' : '💸',
      title: `${v.delivered} jobs delivered, kept ${usd(net(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Invoiced and paid</span>
          <b>{usd(v.earned)}</b>
          <span>Living costs</span>
          <b className="bad">-{usd(LIVING * v.weeks)}</b>
          {v.badDebt > 0 && (
            <>
              <span>Work never paid for</span>
              <b className="bad">{usd(v.badDebt)}</b>
            </>
          )}
          <span>Tax ({Math.round(TAX_RATE * 100)}%)</span>
          <b className="bad">-{usd(v.taxBill)}</b>
          <span>Tax penalty and overdraft fees</span>
          <b className={v.penalty + v.fees ? 'bad' : undefined}>{v.penalty + v.fees ? `-${usd(v.penalty + v.fees)}` : 'none'}</b>
          <span>Weeks lost to burnout</span>
          <b className={v.burnouts ? 'bad' : undefined}>{v.burnouts}</b>
        </div>
      ),
      summary: `Freelanced for ${v.weeks} weeks and kept ${usd(net(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = v.offers.length;
    const ev = tick(v, dt, rng);
    const paid = ev.reduce((a, e) => a + (e.kind === 'paid' ? e.amount : 0), 0);
    if (paid) (flash(paid, 'Clients paid'), call('Client work', paid), (counted.current += paid));
    if (paid && ev.every((e) => e.kind === 'paid' || (e.kind === 'week' && !e.fee))) setNote({ stamp: 'Paid', text: `Clients paid ${usd(paid)}. ${v.pot ? `${usd(paid * v.pot)} went into your tax pot, and ` : 'None of it was put aside for tax, and '}${usd(LIVING)} went on living costs.`, tone: v.pot ? 'good' : 'info' });
    for (const e of ev) {
      if (e.kind === 'rush') (playSfx('pop'), setNote({ stamp: 'Rush job', text: `Rush job from ${e.offer.client}: ${e.offer.hours} hours by tomorrow for half as much again. It counts double toward wearing you out.`, tone: 'info' }));
      else if (e.kind === 'paid' && e.late) (setNote({ stamp: 'Paid late', text: `${v.lateClient} finally paid, three weeks late. Freelancers need a cash buffer for clients like that.`, tone: 'info' }));
      else if (e.kind === 'bust') (book('Work never paid for', -e.amount, 'Never paid'), setNote({ stamp: 'Not paid', text: e.ghost ? `${e.client} took the work and stopped answering. ${usd(e.amount)} is gone${v.deposit ? ', but you had half up front' : '. A deposit would have halved the loss'}.` : `${e.client} has gone out of business. Your ${usd(e.amount)} invoice will never be paid.`, tone: 'bad' }));
      else if (e.kind === 'tax') (call('Tax', -e.bill), e.short ? (flash(-e.short, 'Tax you had not saved'), call('Tax penalties', easy ? 0 : -e.short * 0.1)) : playSfx('cash'), setNote(e.short ? { stamp: 'Tax shock', text: `Estimated tax due: ${usd(e.bill)}. Your tax pot was ${usd(e.short)} short, so it came out of your cash${easy ? '' : ' with a penalty'}.`, tone: 'bad' } : { stamp: 'Tax covered', text: `Estimated tax due: ${usd(e.bill)}, paid in full from your tax pot.`, tone: 'good' }));
      else if (e.kind === 'off') (playSfx('alarm'), call('Weeks lost to burnout', -v.rate * 30), setNote({ stamp: 'Burned out', text: `You booked more than ${BURNOUT} hours and burned out. You need a week off, with no work and no pay.`, tone: 'bad' }));
      else if (e.kind === 'week' && e.fee) (book('Overdraft fees', -35, 'Overdraft fee', true), setNote({ stamp: 'Overdrawn', text: `Living costs left your account below zero: a ${usd(35)} overdraft fee.`, tone: 'bad' }));
    }
    if (finished(v)) return finishRun();
    if (ev.length || v.offers.length !== before || Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const take = (id: number) => {
    const v = s.current;
    const o = v.offers.find((x) => x.id === id);
    if (!o) return;
    const after = v.booked + strain(o);
    guard(after > BURNOUT ? { title: 'That is too much work', text: `This takes you to ${after} hours. Past ${BURNOUT} you burn out and lose next week's pay.` } : v.t > WEEK_SECONDS - 4 && v.todo.length > 1 && { title: 'The week is nearly over', text: 'Finish the jobs you have first. You are only paid for work you deliver.' }, () => load(id));
  };
  const load = (id: number) => {
    const v = s.current;
    if (accept(v, id, rng)) playSfx('pop');
    if (v.booked > CAPACITY) setNote({ text: `${v.booked} hours booked this week: past ${CAPACITY} you're into overtime, and past ${BURNOUT} you burn out.`, tone: 'bad' });
    refresh();
  };
  const pass = (id: number) => {
    decline(s.current, id);
    playSfx('click');
    refresh();
  };
  const tile = (n: number) => {
    const v = s.current;
    const j = v.todo[0];
    const r = tap(v, n);
    if (r === 'wrong') {
      playSfx('wrong');
      setShake((x) => x + 1);
    } else if (r === 'done' && j) {
      playSfx('coin');
      setNote({ text: `Delivered to ${j.client}. Invoice sent: ${usd(j.pay)}, paid next week${v.lateClient === j.client ? '… they say' : ''}.`, tone: 'good' });
    } else if (r === 'ok') playSfx('click');
    refresh();
  };
  const retain = (yes: boolean) => {
    const v = s.current;
    decideRetainer(v, yes);
    playSfx('click');
    setNote(yes ? { stamp: 'Retainer', text: `${RETAINER_HOURS} hours are booked every week from now on. With less to fill, you can afford to raise your price.`, tone: 'good' } : { text: 'You keep all your hours free for clients who pay your full rate.', tone: 'info' });
    refresh();
  };
  const begin = () => {
    const v = s.current;
    if (v.phase !== 'monday' || v.retainerAsk) return;
    const fair = fairRate(v);
    guard(
      v.pot === 0
        ? { title: 'You have not saved for tax', text: `No boss takes tax out for you. About ${Math.round(TAX_RATE * 100)}% of what you earn will be owed at the end.` }
        : v.rate > fair * 1.3
          ? { title: 'That price is very high', text: `Most clients expect to pay about ${usd(fair)} an hour. You would get very little work.` }
          : v.rate < fair * 0.75 && { title: 'You are working too cheaply', text: `Clients would pay about ${usd(fair)} an hour. At ${usd(v.rate)} you would be tired and still short of money.` },
      go,
    );
  };
  const go = () => {
    const v = s.current;
    startWeek(v);
    setNote(null);
    playSfx('pop');
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (v.phase === 'monday') {
        if (v.retainerAsk) {
          if (k !== '1' && k !== '2') return;
          retain(k === '1');
        } else if (k === 'enter') begin();
        else if (k === 'arrowright' || k === '+') (setRate(v, v.rate + 5), refresh());
        else if (k === 'arrowleft' || k === '-') (setRate(v, v.rate - 5), refresh());
        else return;
      } else if (k === 'a' && v.offers[0]) take(v.offers[0].id);
      else if (k === 'd' && v.offers[0]) pass(v.offers[0].id);
      else if (/^[1-6]$/.test(k) && v.todo[0]?.tiles[Number(k) - 1] !== undefined) tile(v.todo[0].tiles[Number(k) - 1]);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    const fair = Math.round(fairRate(c) / 5) * 5;
    if (c.phase === 'off') return 'You are resting this week. Take on fewer hours next time.';
    if (c.phase === 'monday') return c.rate < fair - 5 ? `Raise your price to about ${usd(fair)} an hour.` : c.rate > fair + 10 ? `Lower your price to about ${usd(fair)} an hour.` : c.pot === 0 ? `Put ${Math.round(TAX_RATE * 100)}% in the tax pot, then start the week.` : 'Your price and tax pot look good. Start the week.';
    if (c.todo[0]) return `Tap tile ${c.todo[0].next} to work on the job.`;
    if (c.offers.length) return c.booked + c.offers[0].hours > CAPACITY ? 'Your week is full. Turn this one down.' : 'Take this job. You have time for it.';
    return 'Wait for a client to call.';
  });

  const v = s.current;
  const WEEKS = v.weeks, OFFER_LIFE = offerLife(v), pots = potsFor(v);
  const owed = v.invoices.reduce((a, i) => a + i.amount, 0);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 5000)), text: usd(v.cash), purse: true, tone: v.cash < 0 ? 'bad' : 'good' },
    { label: 'Tax pot', icon: '🐷', value: v.taxPot, fill: Math.min(1, v.taxPot / 2000), text: usd(v.taxPot) },
    { label: 'Clients owe you', icon: '🧾', value: owed, fill: Math.min(1, owed / 3000), text: usd(owed) },
  ];

  if (v.phase === 'monday') {
    const hrs = Math.round(offeredHours(v));
    return (
      <>
        <Meters items={meters} />
        <Progress value={(v.week - 1) / WEEKS} label={`Monday, week ${v.week} of ${WEEKS}`} />
        <News note={note} />
        {v.retainerAsk && (
          <div className="bk-app cc-offer">
            <b>Bay Robotics Team wants you on a retainer</b>
            <span className="small">
              {RETAINER_HOURS} hours every week until the end, for {usd(retainerPay(v))} a week. That is {Math.round(RETAINER_CUT * 100)}% below your rate, but it always pays on time.
            </span>
            <div className="lf-choices">
              <button type="button" className="lf-choice left" onClick={() => retain(true)}>
                Sign it (1)
              </button>
              <button type="button" className="lf-choice right" onClick={() => retain(false)}>
                No thanks (2)
              </button>
            </div>
          </div>
        )}
        <div className="le-morning fl-monday">
          <div className="le-col">
            <b className="small">Your hourly rate</b>
            <div className="le-step">
              <button type="button" className="btn small" onClick={() => (setRate(v, v.rate - 5), refresh())}>
                -
              </button>
              <b>{usd(v.rate)}</b>
              <button type="button" className="btn small" onClick={() => (setRate(v, v.rate + 5), refresh())}>
                +
              </button>
            </div>
            <span className={cls('small', hrs < 15 && 'sk-warn')}>
              At this rate, clients will offer about {hrs} hours of work this week.
            </span>
            {easy && <Light tone={v.rate > fairRate(v) * 1.3 || v.rate < fairRate(v) * 0.75 ? 'bad' : v.rate > fairRate(v) * 1.15 || v.rate < fairRate(v) * 0.9 ? 'warn' : 'good'} text={v.rate > fairRate(v) * 1.15 ? 'Too high' : v.rate < fairRate(v) * 0.9 ? 'Too low' : 'Fair price'} />}
            <span className="tiny muted">
              A full week is {CAPACITY} hours. Past {BURNOUT} you burn out.
            </span>
          </div>
          <div className="le-col">
            <b className="small">Tax pot: set aside from each payment</b>
            <div className="fl-pots">
              {pots.map((p) => (
                <button key={p} type="button" className={cls('btn small', v.pot === p && 'primary')} onClick={() => (setPot(v, p), refresh())}>
                  {Math.round(p * 100)}%
                </button>
              ))}
            </div>
            <span className="tiny muted">Freelancers have no tax taken out of their pay. {easy ? 'You pay it at the end.' : 'Estimated tax is due after week 3 and at the end.'}</span>
            {!easy && (
              <button type="button" className={cls('btn small', v.deposit && 'primary')} onClick={() => (setDeposit(v, !v.deposit), refresh())}>
                Half up front: {v.deposit ? 'on' : 'off'} ({Math.round(DEPOSIT_COST * 100)}% less work)
              </button>
            )}
          </div>
        </div>
        <div className="cc-actions">
          <button type="button" className="btn primary" onClick={begin} disabled={v.retainerAsk}>
            Start the week (Enter)
          </button>
        </div>
      </>
    );
  }

  const j = v.todo[0];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.phase === 'off' ? 1 : v.t / WEEK_SECONDS} label={v.phase === 'off' ? `Week ${v.week}: burned out, resting` : `Week ${v.week} of ${WEEKS} · ${usd(v.rate)} an hour`} />
      <News note={note} />
      <div className="fl-hours">
        <span className="small">Booked this week</span>
        <div className="fl-bar">
          <span className={cls('fl-fill', v.booked > CAPACITY && 'over', v.booked > BURNOUT && 'burn')} style={{ width: `${Math.min(100, (v.booked / 60) * 100)}%` }} />
          <span className="fl-mark" style={{ left: `${(CAPACITY / 60) * 100}%` }} />
          <span className="fl-mark burn" style={{ left: `${(BURNOUT / 60) * 100}%` }} />
        </div>
        <b className="small">{v.booked} h</b>
      </div>
      <div className="dd-desk fl-desk">
        <div className="dd-offers">
          <b className="small">Job offers (A accept, D decline)</b>
          {v.phase === 'off' && <span className="small muted">Resting. No offers this week.</span>}
          {v.phase === 'week' && v.offers.length === 0 && <span className="tiny muted">Waiting for clients…</span>}
          {v.offers.map((o) => (
            <div key={o.id} className={cls('bk-app dd-offer', o.rush && 'fl-rush')}>
              <div className="dd-row">
                <b>{o.task}</b>
                <span className="tiny">{o.client}</span>
              </div>
              <div className="dd-row tiny">
                <span>
                  {o.hours} hours{o.rush ? ' (rush: counts as ' + strain(o) + ')' : ''}
                </span>
                <b>{usd(payFor(v, o))}</b>
              </div>
              {!o.rush && <span className="dd-expire" style={{ width: `${Math.max(0, 100 - (o.age / OFFER_LIFE) * 100)}%` }} />}
              <div className="lf-choices">
                <button type="button" className="lf-choice right" onClick={() => take(o.id)}>
                  Accept
                </button>
                <button type="button" className="lf-choice left" onClick={() => pass(o.id)}>
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="dd-side">
          <b className="small">{j ? `Working on: ${j.task} for ${j.client}` : 'No jobs to do'}</b>
          {j && (
            <>
              <span className="tiny muted">{easy ? 'Tap the tiles in order, 1 first, to finish it.' : 'Tap the tiles in order, 1 first, to deliver it. Keys 1 to 6 tap the tiles by position, left to right.'}</span>
              <div className={cls('fl-tiles', shake % 2 === 1 && 'shake')} key={`${j.id}-${shake}`}>
                {j.tiles.map((n) => (
                  <button key={n} type="button" className={cls('fl-tile', n < j.next && 'done')} onClick={() => tile(n)} disabled={n < j.next}>
                    {n}
                  </button>
                ))}
              </div>
            </>
          )}
          {v.todo.length > 1 && <span className="tiny muted">{v.todo.length - 1} more job{v.todo.length > 2 ? 's' : ''} waiting</span>}
        </div>
      </div>
    </>
  );
}
