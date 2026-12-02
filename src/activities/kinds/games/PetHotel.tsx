'use client';
/**
 * Pet Hotel Rush (Pet Shop): choose whether to insure, set each night's price, then keep every
 * guest fed, walked and played with before their patience runs out. A vet emergency is coming.
 * Model: src/game/sims/petHotel.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { FAIR_PRICE, INSURANCE, KENNELS, NEEDS, NIGHTS, NIGHT_SECONDS, VET_BILL, arrive, bookings, endNight, hotelScore, newHotel, profit, serve, startNight, takeaway, tickGuests, vetEmergency, type HotelState } from '@/game/sims/petHotel';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function PetHotel(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Hotel key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Hotel({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<HotelState | null>(null);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'insure' | 'price' | 'night'>('insure');
  const [price, setPrice] = useState(FAIR_PRICE);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const arriveT = useRef(0.5);
  const vetAt = useRef(10 + rng.next() * 12);
  const id = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current || !s.current) return;
    over.current = true;
    const v = s.current;
    onEnd({
      score: hotelScore(v),
      won: !v.lost,
      icon: v.lost ? '💸' : v.reputation >= 4.3 ? '🏆' : '🐾',
      title: v.lost ? 'Hotel closed' : `Week profit ${usd(profit(v))} · ${v.reputation.toFixed(1)}★ reviews`,
      cause: v.lost?.cause ?? (v.walkedOut > 6 ? `${v.walkedOut} guests left before they were looked after. Slow service means refunds and bad reviews.` : undefined),
      takeaway: takeaway(v),
      summary: `Profit ${usd(profit(v))}, ${v.served} guests served.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (!v || phase !== 'night' || over.current) return;
    const gone = tickGuests(v, dt);
    if (gone.length) {
      playSfx('wrong');
      setNote({ text: `${gone[0].name} waited too long and went home. Refund, and a bad review.`, tone: 'bad' });
    }
    arriveT.current -= dt;
    if (arriveT.current <= 0) {
      arriveT.current = 1.6 + rng.next() * 1.2;
      if (arrive(v, rng, id.current++)) playSfx('pop');
    }
    if (!v.vet && v.night === v.vetNight && v.t >= vetAt.current) {
      vetEmergency(v, rng);
      playSfx('wrong');
      setNote({ text: v.insured ? `Vet emergency! The ${usd(v.vet!.bill)} bill is covered: you pay the ${usd(INSURANCE.deductible)} deductible.` : `Vet emergency! No insurance: you pay the whole ${usd(v.vet!.bill)}.`, tone: 'bad' });
    }
    if (v.t >= NIGHT_SECONDS) {
      endNight(v);
      setNote({ text: `Night ${v.night} done. Cash ${usd(v.cash)}, reviews ${v.reputation.toFixed(1)}★.`, tone: 'info' });
      if (v.lost || v.night >= NIGHTS) finishRun();
      else setPhase('price');
    }
    refresh();
  }, phase === 'night');

  const choose = (insured: boolean) => {
    s.current = newHotel(rng, insured);
    playSfx('click');
    setPhase('price');
  };
  const open = () => {
    if (!s.current) return;
    startNight(s.current, price);
    arriveT.current = 0.4;
    playSfx('coin');
    setNote(null);
    setPhase('night');
  };
  const tend = (i: number) => {
    const v = s.current;
    if (!v || phase !== 'night') return;
    const r = serve(v, i);
    if (r === 'done') {
      playSfx('cash');
      setNote({ text: `A happy guest checked out: +${usd(v.price)}.`, tone: 'good' });
    } else if (r === 'served') playSfx('coin');
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (phase === 'night' && n >= 1 && n <= KENNELS) {
        tend(n - 1);
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  if (phase === 'insure' || !s.current)
    return (
      <div className="bk-app" style={{ maxWidth: 620, margin: '0 auto' }}>
        <b className="gk-db-title">Before the week starts: pet insurance?</b>
        <p style={{ margin: 0 }}>
          Insurance costs <b>{usd(INSURANCE.premiumNight)} a night</b>. If a guest needs the vet, you pay only a <b>{usd(INSURANCE.deductible)} deductible</b>. Without it, a vet visit costs {usd(VET_BILL[0])} to {usd(VET_BILL[1])}.
        </p>
        <div className="lf-choices">
          <button type="button" className="lf-choice right" onClick={() => choose(true)}>
            Insure ({usd(INSURANCE.premiumNight * NIGHTS)} for the week)
          </button>
          <button type="button" className="lf-choice left" onClick={() => choose(false)}>
            Take the risk
          </button>
        </div>
      </div>
    );

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / 1500, text: usd(v.cash), tone: v.cash < 100 ? 'bad' : 'good' },
    { label: 'Reviews', icon: '⭐', value: v.reputation, fill: v.reputation / 5, text: `${v.reputation.toFixed(1)}★`, tone: v.reputation < 3 ? 'bad' : 'good' },
    { label: 'Guests served', icon: '🐾', value: v.served, fill: v.served / 40, text: `${v.served}` },
    { label: 'Insurance', icon: '🛡️', value: 0, fill: v.insured ? 1 : 0, text: v.insured ? 'Covered' : 'None', tone: v.insured ? 'good' : 'warn' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={phase === 'night' ? v.t / NIGHT_SECONDS : 0} label={`Night ${Math.min(NIGHTS, v.night + 1)} of ${NIGHTS}${phase === 'night' ? ` · ${v.waiting} more booked` : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {phase === 'price' ? (
        <div className="bk-app" style={{ maxWidth: 620, margin: '0 auto' }}>
          <b className="gk-db-title">Tonight's price</b>
          <label className="bk-rate">
            <span className="row between">
              <b className="small">Price per pet, per night</b>
              <b>{usd(price)}</b>
            </span>
            <input type="range" min={20} max={100} step={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            <span className="tiny muted">
              About {bookings(price, v.reputation)} bookings at this price with {v.reputation.toFixed(1)}★ reviews. Each guest costs you $9 to look after.
            </span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn gold big" onClick={open}>
              Open for the night
            </button>
          </div>
        </div>
      ) : (
        <div className="ph-kennels">
          {v.kennels.map((g, i) => (
            <button key={i} type="button" className={cls('ph-kennel', g && g.patience < 3 && 'urgent')} onClick={() => tend(i)} disabled={!g}>
              <span className="tiny muted">Kennel {i + 1}</span>
              {g ? (
                <>
                  <span className="ph-pet" aria-hidden="true">
                    {g.icon}
                  </span>
                  <b>{g.name}</b>
                  <span className="ph-need">
                    {NEEDS[g.needs[0]].icon} {NEEDS[g.needs[0]].label}
                    {g.needs.length > 1 && <span className="tiny muted"> then {g.needs.slice(1).map((n) => NEEDS[n].icon).join(' ')}</span>}
                  </span>
                  <span className="gk-meter-bar ph-patience">
                    <span style={{ width: `${(g.patience / g.maxPatience) * 100}%` }} />
                  </span>
                </>
              ) : (
                <span className="small muted">Empty</span>
              )}
            </button>
          ))}
        </div>
      )}
      {phase === 'night' && <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>Tap a kennel (or press 1 to 4) to do what that guest needs next.</p>}
    </>
  );
}
