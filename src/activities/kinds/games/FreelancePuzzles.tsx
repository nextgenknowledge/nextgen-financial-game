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
import { BURNOUT, CAPACITY, LIVING, OFFER_LIFE, TAX_POTS, TAX_RATE, WEEKS, WEEK_SECONDS, accept, decline, finished, freelanceScore, lossCause, net, newFreelance, offeredHours, payFor, setPot, setRate, startWeek, strain, takeaway, tap, tick, type FreelanceState } from '@/game/sims/freelance';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function FreelancePuzzles(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Cafe key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;

function Cafe({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<FreelanceState>(newFreelance({ bust: activeUnlocks('freelance-puzzles').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You're a freelance coder with ${usd(500)} and ${usd(LIVING)} a week of living costs. Set your hourly rate and a tax pot, then take on client jobs. Clients pay the week after you deliver.`, tone: 'info' });
  const [shake, setShake] = useState(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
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
          <b className="bad">-{usd(LIVING * WEEKS)}</b>
          <span>Tax ({Math.round(TAX_RATE * 100)}%)</span>
          <b className="bad">-{usd(v.taxBill)}</b>
          <span>Tax penalty and overdraft fees</span>
          <b className={v.penalty + v.fees ? 'bad' : undefined}>{v.penalty + v.fees ? `-${usd(v.penalty + v.fees)}` : 'none'}</b>
          <span>Weeks lost to burnout</span>
          <b className={v.burnouts ? 'bad' : undefined}>{v.burnouts}</b>
        </div>
      ),
      summary: `Freelanced for ${WEEKS} weeks and kept ${usd(net(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = v.offers.length;
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'rush') (playSfx('pop'), setNote({ text: `Rush job from ${e.offer.client}: ${e.offer.hours} hours by tomorrow for half as much again. It counts double toward wearing you out.`, tone: 'info' }));
      else if (e.kind === 'paid' && e.late) (playSfx('cash'), setNote({ text: `${v.lateClient} finally paid, three weeks late. Freelancers need a cash buffer for clients like that.`, tone: 'info' }));
      else if (e.kind === 'bust') (playSfx('wrong'), setNote({ text: `${e.client} has gone out of business. Your ${usd(e.amount)} invoice will never be paid.`, tone: 'bad' }));
      else if (e.kind === 'tax') (playSfx(e.short ? 'wrong' : 'cash'), setNote(e.short ? { text: `Estimated tax due: ${usd(e.bill)}. Your tax pot was ${usd(e.short)} short, so it came out of your cash with a penalty.`, tone: 'bad' } : { text: `Estimated tax due: ${usd(e.bill)}, paid in full from your tax pot.`, tone: 'good' }));
      else if (e.kind === 'off') (playSfx('wrong'), setNote({ text: `You booked more than ${BURNOUT} hours and burned out. You need a week off, with no work and no pay.`, tone: 'bad' }));
      else if (e.kind === 'week' && e.fee) (playSfx('wrong'), setNote({ text: `Living costs left your account below zero: a ${usd(35)} overdraft fee.`, tone: 'bad' }));
    }
    if (finished(v)) return finishRun();
    if (ev.length || v.offers.length !== before || Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const take = (id: number) => {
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
  const begin = () => {
    const v = s.current;
    if (v.phase !== 'monday') return;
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
        if (k === 'enter') begin();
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

  const v = s.current;
  const owed = v.invoices.reduce((a, i) => a + i.amount, 0);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 5000)), text: usd(v.cash), tone: v.cash < 0 ? 'bad' : 'good' },
    { label: 'Tax pot', icon: '🐷', value: v.taxPot, fill: Math.min(1, v.taxPot / 2000), text: usd(v.taxPot) },
    { label: 'Clients owe you', icon: '🧾', value: owed, fill: Math.min(1, owed / 3000), text: usd(owed) },
  ];

  if (v.phase === 'monday') {
    const hrs = Math.round(offeredHours(v));
    return (
      <>
        <Meters items={meters} />
        <Progress value={(v.week - 1) / WEEKS} label={`Monday, week ${v.week} of ${WEEKS}`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
            <span className="tiny muted">
              A full week is {CAPACITY} hours. Past {BURNOUT} you burn out.
            </span>
          </div>
          <div className="le-col">
            <b className="small">Tax pot: set aside from each payment</b>
            <div className="fl-pots">
              {TAX_POTS.map((p) => (
                <button key={p} type="button" className={cls('btn small', v.pot === p && 'primary')} onClick={() => (setPot(v, p), refresh())}>
                  {Math.round(p * 100)}%
                </button>
              ))}
            </div>
            <span className="tiny muted">Freelancers have no tax taken out of their pay. Estimated tax is due after week 3 and at the end.</span>
          </div>
        </div>
        <div className="cc-actions">
          <button type="button" className="btn primary" onClick={begin}>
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
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="fl-hours">
        <span className="small">Booked this week</span>
        <div className="fl-bar">
          <span className={cls('fl-fill', v.booked > CAPACITY && 'over', v.booked > BURNOUT && 'burn')} style={{ width: `${Math.min(100, (v.booked / 60) * 100)}%` }} />
          <span className="fl-mark" style={{ left: `${(CAPACITY / 60) * 100}%` }} />
          <span className="fl-mark burn" style={{ left: `${(BURNOUT / 60) * 100}%` }} />
        </div>
        <b className="small">{v.booked} h</b>
      </div>
      <div className="dd-desk">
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
              <span className="tiny muted">Tap the tiles in order, 1 first, to deliver it. Keys 1 to 6 tap the tiles by position, left to right.</span>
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
