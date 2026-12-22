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
import { DEAR_COST, DEAR_FROM, EASY_NIGHTS, FAIR_PRICE, INSURANCE, KENNELS, LITE, NEEDS, NIGHTS as FULL_WEEK, NIGHT_SECONDS, VET_BILL, arrive, bookings, endNight, hotelScore, newHotel, profit, serve, startNight, takeaway, tickGuests, vetEmergency, type HotelState } from '@/game/sims/petHotel';
import { Debrief, Meters, News, Progress, book, call, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function PetHotel(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Hotel key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Hotel({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const NIGHTS = easy ? EASY_NIGHTS : FULL_WEEK;
  const s = useRef<HotelState | null>(null);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'insure' | 'price' | 'night'>('insure');
  const [price, setPrice] = useState(FAIR_PRICE);
  const [note, setNote] = useState<Note | null>(null);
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
      title: v.lost ? 'Hotel closed' : `Profit ${usd(profit(v))} · ${v.reputation.toFixed(1)}★ reviews`,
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
      book('Guests who gave up waiting', -gone.length * v.each, 'Guest left', true);
      setNote({ stamp: 'Walked out', text: `${gone[0].name} waited too long. No pay, and a bad review means fewer bookings tomorrow.`, tone: 'bad', rows: [{ label: 'Reviews', from: `${Math.min(5, v.reputation + 0.25 * gone.length).toFixed(1)}★`, to: `${v.reputation.toFixed(1)}★`, tone: 'bad' }] });
    }
    arriveT.current -= dt;
    if (arriveT.current <= 0) {
      arriveT.current = (1.6 + rng.next() * 1.2) * (easy ? 1.5 : 1);
      if (arrive(v, rng, id.current++)) playSfx('pop');
    }
    if (!v.vet && v.night === v.vetNight && v.t >= vetAt.current) {
      vetEmergency(v, rng);
      const { bill, paid } = v.vet!;
      book(v.insured ? 'Buying insurance' : 'Going without insurance', -paid, 'Vet emergency');
      // Insurance also saved the rest of the bill
      if (v.insured) call('Buying insurance', bill);
      setNote({ stamp: 'Vet emergency', text: v.insured ? `A guest got sick. The bill was ${usd(bill)}, but insurance paid ${usd(bill - paid)} of it.` : `A guest got sick and you had no insurance, so you paid the whole ${usd(bill)}.`, tone: v.insured ? 'info' : 'bad' });
    }
    if (v.t >= NIGHT_SECONDS) {
      const left = v.kennels.filter(Boolean).length;
      call('Guests you looked after', left * (v.price - v.each));
      if (v.insured) call('Buying insurance', -v.plan.premiumNight);
      endNight(v);
      setNote({ stamp: 'Night over', rows: undefined, text: `${v.level === 'advanced' && v.night === DEAR_FROM ? `Pet food prices jumped: each guest now costs you ${usd(DEAR_COST)}. ` : ''}Night ${v.night} done. Cash ${usd(v.cash)}, reviews ${v.reputation.toFixed(1)}★.`, tone: 'info' });
      if (v.lost || v.night >= NIGHTS) finishRun();
      else setPhase('price');
    }
    refresh();
  }, phase === 'night');

  const choose = (insured: boolean, plan: HotelState['plan'] = INSURANCE) =>
    guard(!insured && { title: 'A vet visit is coming', text: `Without insurance you pay the whole bill, up to ${usd(VET_BILL[1])}. That could be most of what you earn.` }, () => begin(insured, plan));
  const begin = (insured: boolean, plan: HotelState['plan']) => {
    s.current = newHotel(rng, insured, easy ? 'entry' : 'advanced', plan);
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
      book('Guests you looked after', v.price - v.each, undefined, true);
      setNote({ stamp: 'Happy guest', text: `Paid ${usd(v.price)} and left a good review. Looking after them cost you ${usd(v.each)}.`, tone: 'good' });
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

  useNow(() => {
    if (phase === 'insure') return `A vet visit will happen. Insurance costs ${usd(INSURANCE.premiumNight * NIGHTS)} in all, and a vet bill can be ${usd(VET_BILL[1])}. Insuring is the safe choice.`;
    if (phase === 'price') return `${usd(FAIR_PRICE)} is a fair price. Go lower and you are busier but earn less from each pet. Go higher and fewer pets come.`;
    const g = s.current?.kennels.map((x, i) => ({ x, i })).filter((k) => k.x).sort((a, b) => a.x!.patience / a.x!.maxPatience - b.x!.patience / b.x!.maxPatience)[0];
    return g ? `Tap kennel ${g.i + 1} next. ${g.x!.name} has the shortest bar and will leave first.` : 'Wait for a guest to arrive.';
  });

  if (phase === 'insure' || !s.current)
    return (
      <div className="bk-app" style={{ maxWidth: 620, margin: '0 auto' }}>
        <b className="gk-db-title">Before you open: pet insurance?</b>
        <p style={{ margin: 0 }}>
          {easy ? (
            <>
              One of your guests will need the vet. With insurance you pay <b>{usd(INSURANCE.premiumNight)} a night</b>, and only <b>{usd(INSURANCE.deductible)}</b> of the vet bill. Without it, you pay the whole bill: {usd(VET_BILL[0])} to {usd(VET_BILL[1])}.
            </>
          ) : (
            <>
              One guest will need the vet this week, at {usd(VET_BILL[0])} to {usd(VET_BILL[1])}. A higher premium buys a lower deductible, the part you pay yourself. Work out which plan costs least in all.
            </>
          )}
        </p>
        <div className="lf-choices">
          <button type="button" className="lf-choice right" onClick={() => choose(true)}>
            {easy ? `Insure (${usd(INSURANCE.premiumNight * NIGHTS)} in all)` : `Full: ${usd(INSURANCE.premiumNight)} a night, ${usd(INSURANCE.deductible)} deductible`}
          </button>
          {!easy && (
            <button type="button" className="lf-choice right" onClick={() => choose(true, LITE)}>
              Basic: {usd(LITE.premiumNight)} a night, {usd(LITE.deductible)} deductible
            </button>
          )}
          <button type="button" className="lf-choice left" onClick={() => choose(false)}>
            Take the risk
          </button>
        </div>
      </div>
    );

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / 1500, text: usd(v.cash), tone: v.cash < 100 ? 'bad' : 'good', purse: true },
    { label: 'Reviews', icon: '⭐', value: v.reputation, fill: v.reputation / 5, text: `${v.reputation.toFixed(1)}★`, tone: v.reputation < 3 ? 'bad' : 'good' },
    { label: 'Guests served', icon: '🐾', value: v.served, fill: v.served / 40, text: `${v.served}` },
    { label: 'Insurance', icon: '🛡️', value: 0, fill: v.insured ? 1 : 0, text: v.insured ? 'Covered' : 'None', tone: v.insured ? 'good' : 'warn' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={phase === 'night' ? v.t / NIGHT_SECONDS : 0} label={`Night ${Math.min(NIGHTS, v.night + 1)} of ${NIGHTS}${phase === 'night' ? ` · ${v.waiting} more booked` : ''}`} />
      <News note={note} />
      {phase === 'price' ? (
        <div className="bk-app" style={{ maxWidth: 620, margin: '0 auto' }}>
          <b className="gk-db-title">Tonight's price</b>
          {easy ? (
            <div className="rt-pick three">
              {([[34, 'Cheap', 'More pets, less from each'], [FAIR_PRICE, 'Fair', 'A steady night'], [62, 'High', 'Fewer pets, more from each']] as [number, string, string][]).map(([p, name, blurb]) => (
                <button key={p} type="button" className={cls('rt-option', price === p && 'on')} onClick={() => setPrice(p)}>
                  <b>
                    {name}: {usd(p)}
                  </b>
                  <span className="small">{blurb}</span>
                  <span className="small">About {bookings(p, v.reputation)} pets tonight</span>
                </button>
              ))}
            </div>
          ) : (
          <label className="bk-rate">
            <span className="row between">
              <b className="small">Price per pet, per night</b>
              <b>{usd(price)}</b>
            </span>
            <input type="range" min={20} max={100} step={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            <span className="tiny muted">
              About {bookings(price, v.reputation)} bookings at this price with {v.reputation.toFixed(1)}★ reviews. Each guest costs you {usd(v.level === 'advanced' && v.night >= DEAR_FROM ? DEAR_COST : v.each)} to look after.
            </span>
          </label>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn gold big" onClick={open}>
              Open for the night
            </button>
          </div>
        </div>
      ) : (
        <div className="ph-kennels">
          {v.kennels.map((g, i) => (
            <button key={i} type="button" className={cls('ph-kennel', g && g.patience < (easy ? 5 : 3) && 'urgent')} onClick={() => tend(i)} disabled={!g}>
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
