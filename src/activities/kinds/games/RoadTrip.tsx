'use client';
/**
 * Real Cost Road Trip (Auto Dealer): pick a car and a way to pay, then drive a year of it out on
 * the park's ring road (src/activities/world/roadTrip.tsx). Coming back shows the debrief with
 * Play Again (same choice, straight back on the road) or a different car.
 */
import { useState } from 'react';
import type { KindProps } from '../../types';
import { useUI } from '@/store/ui';
import { exitBuilding } from '@/ui/interact';
import { Button } from '@/ui/common';
import { cls } from '@/ui/format';
import { CARS, PAYS, LEASE_KM_YEAR, START_SAVINGS, leasePayment, monthlyPayment, type CarId, type PayId } from '@/game/sims/roadTrip';
import { requestRoadTrip, roadTrip } from '../../world/roadTrip';
import { Debrief, guard, isEntry } from './kit';

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export default function RoadTrip({ def, seed, onFinish }: KindProps) {
  const [last] = useState(() => roadTrip.lastEnd);
  const [setup, setSetup] = useState(!last);
  const [car, setCar] = useState<CarId>(last?.car ?? 'used');
  const [pay, setPay] = useState<PayId>(last?.pay ?? 'cash');

  const easy = isEntry();
  const start = () => guard(car === 'new' && pay !== 'cash' && { title: 'A new car is an expensive first car', text: `It loses about ${usd(CARS.new.price * CARS.new.depreciation)} of its value in the first year alone, on top of the payments.` }, () => go(car, pay));
  const go = (c: CarId, p: PayId) => {
    requestRoadTrip(def.id, c, p, seed + Math.floor(Math.random() * 1e6));
    const ui = useUI.getState();
    ui.setRun(null);
    ui.closeAll();
    exitBuilding();
  };

  if (last && !setup)
    return (
      <div className="gk-game">
        <Debrief end={last.end} out={last.out} starsDef={def} onAgain={() => go(last.car, last.pay)} onDone={() => onFinish({ score: last.end.score, paid: last.out, summary: last.end.summary })} />
        <div className="row" style={{ justifyContent: 'center' }}>
          <Button variant="ghost" onClick={() => setSetup(true)}>
            Try a different car or way to pay
          </Button>
        </div>
      </div>
    );

  // Paying cash for the new car isn't possible with these savings
  const blocked = pay === 'cash' && CARS[car].price * 1.06 > START_SAVINGS;
  const c = CARS[car];
  const monthly = pay === 'loan' ? monthlyPayment(c.price * 0.9) : pay === 'lease' ? leasePayment(c) : 0;
  const upfront = pay === 'cash' ? c.price * 1.06 : pay === 'loan' ? c.price * 0.16 : 1000;
  return (
    <div className="gk-game">
      <p style={{ margin: 0 }}>
        You have <b>{usd(START_SAVINGS)}</b> saved and earn $1,500 a month. Pick a car and how to pay, then drive a year of it on the park loop. Your ghost drives the choice you didn't make.
      </p>
      <div className="rt-pick">
        {(Object.keys(CARS) as CarId[]).map((id) => (
          <button key={id} type="button" className={cls('rt-option', car === id && 'on')} onClick={() => setCar(id)}>
            <span className="rt-icon">{CARS[id].icon}</span>
            <b>{CARS[id].name}</b>
            <span>{usd(CARS[id].price)}</span>
            <span className="small">{CARS[id].blurb}</span>
          </button>
        ))}
      </div>
      <div className={cls('rt-pick', !easy && 'three')}>
        {(Object.keys(PAYS) as PayId[]).filter((id) => !easy || id !== 'lease').map((id) => (
          <button key={id} type="button" className={cls('rt-option', pay === id && 'on')} onClick={() => setPay(id)}>
            <span className="rt-icon">{PAYS[id].icon}</span>
            <b>{PAYS[id].name}</b>
            <span className="small">{easy && id === 'loan' ? 'Pay a little now and the rest every month, plus interest.' : PAYS[id].blurb}</span>
          </button>
        ))}
      </div>
      <div className="rt-sum">
        <span>
          Day one: <b>{usd(upfront)}</b>
          {pay !== 'lease' && <span className="small muted"> (incl. 6% tax)</span>}
        </span>
        <span>
          Each month: <b>{monthly ? usd(monthly) : '$0'}</b> + insurance {usd(c.insuranceYear / 12)}
        </span>
        {pay === 'lease' && <span className="small">Lease cap {LEASE_KM_YEAR.toLocaleString('en-US')} km a year, 15¢ for every km over</span>}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        {blocked && <b className="bad">You have {usd(START_SAVINGS)}, so you can&apos;t pay cash for this one.</b>}
        <Button variant="gold" size="big" disabled={blocked} onClick={start}>
          Hit the road
        </Button>
      </div>
    </div>
  );
}
