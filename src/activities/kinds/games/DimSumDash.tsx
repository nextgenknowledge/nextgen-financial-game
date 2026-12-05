'use client';
/**
 * Dim Sum Dash (Golden Dragon Dim Sum): a six-hour delivery shift squeezed into two and a half
 * minutes. Accept or skip order offers; the scooter rides out with whatever is in the bag.
 * Model: src/game/sims/dimSumDash.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { ADVERTISED, APP_CUT, DETOUR_KM, FUEL_JUMP, HOUR_SECONDS, MAX_BAG, OFFER_LIFE, RENT, SHIFT_HOURS, SHIFT_SECONDS, accept, dashScore, earned, endShift, finished, fuelFor, hour, hourly, keep, lossCause, net, newDash, raining, skip, takeaway, tick, type DashState } from '@/game/sims/dimSumDash';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function DimSumDash(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Shift key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;
const clock = (t: number) => {
  const mins = Math.floor((t / HOUR_SECONDS) * 60);
  const h = 11 + Math.floor(mins / 60);
  return `${h > 12 ? h - 12 : h}:${String(mins % 60).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
};

function Shift({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<DashState>(newDash(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `Orders pop up every few seconds. Accept the good ones; your scooter takes everything in the bag on its next run. Tips shrink while food waits, the app keeps ${Math.round(APP_CUT * 100)}% of every fee, and fuel is on you.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    endShift(v);
    const score = dashScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🛵' : '💸',
      title: `${v.delivered} deliveries: ${hk(hourly(v))} an hour`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Delivery fees</span>
          <b>{hk(v.fees)}</b>
          <span>The app's {Math.round(APP_CUT * 100)}% cut</span>
          <b className="bad">-{hk(v.cut)}</b>
          <span>Tips</span>
          <b>{hk(v.tips)}</b>
          <span>Fuel</span>
          <b className="bad">-{hk(v.fuel)}</b>
          <span>Scooter rent</span>
          <b className="bad">-{hk(RENT)}</b>
          <span>You kept, for {SHIFT_HOURS} hours</span>
          <b>{hk(net(v))}</b>
        </div>
      ),
      summary: `Earned ${hk(net(v))} in ${SHIFT_HOURS} hours.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = v.offers.length;
    const ev = tick(v, dt, rng);
    let changed = v.offers.length !== before || ev.length > 0;
    for (const e of ev) {
      if (e.kind === 'rain') (playSfx('wrong'), setNote({ text: 'Rain! The roads are slower for an hour, but the app adds a rain bonus to every fee.', tone: 'info' }));
      else if (e.kind === 'dry') setNote({ text: 'The rain stops. Back to normal speed.', tone: 'info' });
      else if (e.kind === 'fuel') (playSfx('wrong'), setNote({ text: `Fuel prices jump to ${hk(FUEL_JUMP)} a km. Long rides just got dearer.`, tone: 'bad' }));
      else if (e.kind === 'wrong') (playSfx('wrong'), setNote({ text: `Wrong address for the ${e.to} order! A ${DETOUR_KM} km detour, on your fuel and your time.`, tone: 'bad' }));
      else if (e.kind === 'paid') {
        playSfx(e.late ? 'wrong' : 'coin');
        setNote(e.late ? { text: `Late to ${e.to}: no tip, and the app paid only half the fee. Your rating drops.`, tone: 'bad' } : e.tipLost > 0 ? { text: `Delivered to ${e.to}: ${hk(e.pay)} + ${hk(e.tip)} tip (${hk(e.tipLost)} of the tip faded while it waited).`, tone: 'info' } : { text: `Delivered to ${e.to}: ${hk(e.pay)} + ${hk(e.tip)} tip.`, tone: 'good' });
      }
    }
    if (finished(v)) return finishRun();
    if (!changed && Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) changed = true;
    if (changed) refresh();
  }, true);

  const take = (id: number) => {
    const v = s.current;
    if (over.current) return;
    if (accept(v, id)) playSfx('pop');
    else {
      playSfx('wrong');
      setNote({ text: `Your bag is full (${MAX_BAG} orders). Wait for the scooter to head out.`, tone: 'bad' });
    }
    refresh();
  };
  const pass = (id: number) => {
    skip(s.current, id);
    playSfx('click');
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      const first = v.offers[0];
      if (k === 'a' && first) take(first.id);
      else if (k === 's' && first) pass(first.id);
      else if ((k === '1' || k === '2') && v.offers[Number(k) - 1]) take(v.offers[Number(k) - 1].id);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const tr = v.trip;
  const sofar = earned(v) - v.fuel - RENT;
  const hoursIn = Math.max(0.25, v.t / HOUR_SECONDS);
  const meters: MeterSpec[] = [
    { label: 'Kept so far', icon: '💰', value: sofar, fill: Math.max(0, Math.min(1, sofar / 500)), text: hk(sofar), tone: sofar < 0 ? 'bad' : 'good' },
    { label: 'Per hour', icon: '⏱', value: sofar / hoursIn, fill: Math.max(0, Math.min(1, sofar / hoursIn / ADVERTISED)), text: `${hk(Math.max(0, sofar) / hoursIn)} / ${hk(ADVERTISED)} ad` },
    { label: 'Rating', icon: '⭐', value: v.rating, fill: (v.rating - 3.5) / 1.5, text: v.rating.toFixed(2), tone: v.rating < 4.5 ? 'bad' : 'good' },
  ];
  let status = 'Waiting at Golden Dragon for orders…';
  if (tr) {
    if (tr.phase === 'pickup') status = `Picking up ${tr.jobs.length} order${tr.jobs.length > 1 ? 's' : ''} at Golden Dragon`;
    else if (tr.phase === 'drop') {
      const o = tr.jobs[tr.idx].offer;
      status = `Riding to ${o.to}${tr.detour ? ' (wrong address, detour)' : ''} · ${o.km} km · stop ${tr.idx + 1} of ${tr.jobs.length}`;
    } else status = 'Heading back to Golden Dragon';
  }
  const rideFill = tr ? 1 - Math.max(0, tr.left) / tr.total : 0;
  const waiting = [...(tr && tr.phase !== 'return' ? tr.jobs.slice(tr.idx) : []), ...v.bag];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.t / SHIFT_SECONDS} label={`${clock(v.t)} · hour ${hour(v) + 1} of ${SHIFT_HOURS}${raining(v) ? ' · raining' : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="dd-desk">
        <div className="dd-offers">
          <b className="small">New orders (A accept, S skip)</b>
          {v.offers.length === 0 && <span className="tiny muted">No offers right now…</span>}
          {v.offers.map((o, k) => {
            const fuel = fuelFor(v, o.km);
            return (
              <div key={o.id} className="bk-app dd-offer">
                <div className="dd-row">
                  <b>
                    <span aria-hidden="true">🥟</span> {o.dish} to {o.to}
                  </b>
                  <span className="tiny">{o.km} km</span>
                </div>
                <div className="dd-row tiny">
                  <span>Fee {hk(o.fee)} (you keep {hk(keep(o.fee))})</span>
                  <span>Tip {o.tip ? hk(o.tip) : 'none'}</span>
                  <span className="muted">Fuel about {hk(fuel)}</span>
                </div>
                <span className="dd-expire" style={{ width: `${Math.max(0, 100 - (o.age / OFFER_LIFE) * 100)}%` }} />
                <div className="lf-choices">
                  <button type="button" className="lf-choice right" onClick={() => take(o.id)}>
                    Accept ({k + 1})
                  </button>
                  <button type="button" className="lf-choice left" onClick={() => pass(o.id)}>
                    Skip
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="dd-side">
          <div className={cls('dd-road', raining(v) && 'rain')}>
            <span className="dd-scooter" style={{ left: `${tr && tr.phase === 'return' ? (1 - rideFill) * 88 : tr && tr.phase === 'drop' ? rideFill * 88 : 0}%` }} aria-hidden="true">
              🛵
            </span>
          </div>
          <span className="small">{status}</span>
          <b className="small">
            Bag ({v.bag.length} of {MAX_BAG} waiting)
          </b>
          {waiting.length === 0 && <span className="tiny muted">Empty</span>}
          {waiting.map((j) => {
            const waited = v.t - j.acceptedAt;
            return (
              <div key={j.offer.id} className="dd-job tiny">
                <span>{j.offer.to}</span>
                <span>{j.offer.km} km</span>
                <span className={cls(waited > 14 && 'sk-warn')}>waiting {Math.round((waited / HOUR_SECONDS) * 60)} min</span>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
