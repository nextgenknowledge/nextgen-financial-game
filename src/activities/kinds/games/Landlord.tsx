'use client';
/**
 * Landlord Life (Real Estate Office): pick a place and a down payment, then three years run by at
 * a month every few seconds. Accept tenants when it's empty, fix repairs (or don't), and keep
 * enough cash to cover the mortgage. Model: src/game/sims/landlord.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { MONTHS, MONTH_SECONDS, PMI_RATE, START_CASH, accept, applicant, buyHome, endMonth, equity, fixRepair, landlordScore, listings, monthlyPayment, newLandlord, roi, takeaway, type Applicant, type LandlordState, type Listing } from '@/game/sims/landlord';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const DOWNS = [0.05, 0.1, 0.2];

export default function Landlord(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Rental key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Rental({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const homes = useMemo(() => listings(rng), [rng]);
  const s = useRef<LandlordState>(newLandlord());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [pick, setPick] = useState<Listing>(homes[0]);
  const [down, setDown] = useState(0.1);
  const [playing, setPlaying] = useState(false);
  const [apps, setApps] = useState<Applicant[]>([]);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const monthT = useRef(0);
  const appT = useRef(0);
  const id = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const r = roi(v);
    onEnd({
      score: landlordScore(v),
      won: !v.lost,
      icon: v.lost ? '💸' : r > 0.4 ? '🏆' : '🏠',
      title: v.lost ? 'Foreclosed' : `Return on your money: ${Math.round(r * 100)}%`,
      cause: v.lost?.cause ?? (v.evictions ? `${v.evictions} eviction${v.evictions > 1 ? 's' : ''} cost you ${usd(v.evictions * 2500)} in legal fees plus the lost rent. Tenants with low scores and thin income miss more payments.` : undefined),
      takeaway: takeaway(v),
      summary: `Return ${Math.round(r * 100)}% on ${usd(v.downPayment)} put in.`,
    });
  };

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    monthT.current += dt;
    if (!v.tenant) {
      appT.current -= dt;
      if (appT.current <= 0 && apps.length < 3) {
        appT.current = 1.4 + rng.next() * 1.2;
        setApps((a) => [...a, applicant(rng, v.home!.rent, id.current++)]);
      }
    }
    if (monthT.current >= MONTH_SECONDS) {
      monthT.current = 0;
      const ev = endMonth(v, rng);
      if (ev?.kind === 'repair') (playSfx('wrong'), setNote({ text: `${ev.what}: ${usd(ev.cost)}.`, tone: 'bad' }));
      else if (ev?.kind === 'missed') (playSfx('wrong'), setNote({ text: `${v.tenant?.name ?? 'Your tenant'} missed this month's rent (${usd(ev.amount)}).`, tone: 'bad' }));
      else if (ev?.kind === 'moveOut') (playSfx('pop'), setNote({ text: `${ev.why} The place is empty: pick a new tenant.`, tone: 'bad' }), setApps([]), (appT.current = 0.6));
      if (v.lost || v.month >= MONTHS) finishRun();
    }
    refresh();
  }, playing);

  const buy = () => {
    const v = s.current;
    if (!buyHome(v, pick, down)) {
      setNote({ text: `Not enough cash: you need ${usd(pick.price * (down + 0.03))} for the down payment and closing costs.`, tone: 'bad' });
      return;
    }
    playSfx('cash');
    setNote({ text: `You bought ${pick.name}. Now find a tenant: every empty month you still pay the mortgage.`, tone: 'info' });
    appT.current = 0.4;
    setPlaying(true);
  };
  const take = (a: Applicant) => {
    accept(s.current, a);
    setApps([]);
    playSfx('coin');
    setNote({ text: `${a.name} moves in at ${usd(a.offer)} a month.`, tone: 'good' });
  };
  const fix = () => {
    const v = s.current;
    const what = v.repair?.what;
    if (fixRepair(v)) (playSfx('cash'), setNote({ text: `${what} fixed.`, tone: 'good' }));
    else setNote({ text: 'Not enough cash to fix it right now.', tone: 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!playing) return;
      const n = Number(e.key);
      if (n >= 1 && n <= apps.length) take(apps[n - 1]);
      else if (e.key.toLowerCase() === 'f' && s.current.repair) fix();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  if (!playing) {
    const loan = pick.price * (1 - down);
    const pay = monthlyPayment(loan);
    const pmi = down < 0.2 ? (loan * PMI_RATE) / 12 : 0;
    const costs = (pick.price * (0.017 + pick.wear * 0.008)) / 12;
    const left = START_CASH - pick.price * (down + 0.03);
    return (
      <div className="col" style={{ gap: 10 }}>
        <b className="gk-db-title">You have {usd(START_CASH)} saved. Pick a rental to buy.</b>
        <div className="ll-homes">
          {homes.map((h) => (
            <button key={h.id} type="button" className={cls('ll-home', pick.id === h.id && 'on')} onClick={() => setPick(h)}>
              <span className="lf-icon" aria-hidden="true">
                {h.icon}
              </span>
              <b>{h.name}</b>
              <span>Price {usd(h.price)}</span>
              <span>Rent about {usd(h.rent)}/mo</span>
              <span className="tiny">Condition: {h.wear < 0.35 ? 'great' : h.wear < 0.7 ? 'fair (some repairs)' : 'worn (more repairs)'}</span>
            </button>
          ))}
        </div>
        <div className="bk-app">
          <span className="row between">
            <b className="small">Down payment</b>
            <span className="row" style={{ gap: 6 }}>
              {DOWNS.map((d) => (
                <button key={d} type="button" className={cls('btn small', down === d && 'gold')} onClick={() => setDown(d)}>
                  {d * 100}%
                </button>
              ))}
            </span>
          </span>
          <div className="ll-sums small">
            <span>Down + 3% closing</span>
            <b>{usd(pick.price * (down + 0.03))}</b>
            <span>Cash left as a reserve</span>
            <b className={cls(left < 8000 && 'bad')}>{usd(left)}</b>
            <span>Mortgage (30 yrs at 6.5%)</span>
            <b>{usd(pay)}/mo</b>
            {pmi > 0 && (
              <>
                <span>Mortgage insurance (PMI)</span>
                <b>{usd(pmi)}/mo</b>
              </>
            )}
            <span>Tax, insurance, upkeep</span>
            <b>{usd(costs)}/mo</b>
            <span>Cash flow with a tenant at full rent</span>
            <b className={cls(pick.rent - pay - pmi - costs < 0 ? 'bad' : 'good')}>{usd(pick.rent - pay - pmi - costs)}/mo</b>
          </div>
          {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn gold big" onClick={buy} disabled={left < 0}>
              Buy it
            </button>
          </div>
        </div>
      </div>
    );
  }

  const v = s.current;
  const flow = (v.tenant ? v.tenant.offer : 0) - v.payment - (v.home!.price * (0.017 + v.home!.wear * 0.008)) / 12 - (v.loan > v.home!.price * 0.8 ? (v.loan * PMI_RATE) / 12 : 0);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / START_CASH, text: usd(v.cash), tone: v.cash < 3000 ? 'bad' : v.cash < 8000 ? 'warn' : 'good' },
    { label: 'Cash flow', icon: '📈', value: flow, fill: 0.5 + flow / 2000, text: `${usd(flow)}/mo`, tone: flow < 0 ? 'bad' : 'good' },
    { label: 'Equity', icon: '🏠', value: equity(v), fill: equity(v) / v.home!.price, text: usd(equity(v)) },
    { label: 'Tenant', icon: '🔑', value: 0, fill: v.tenant ? 1 : 0, text: v.tenant ? v.tenant.name : 'Empty', tone: v.tenant ? 'good' : 'bad' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.month / MONTHS} label={`Month ${Math.min(MONTHS, v.month + 1)} of ${MONTHS} · ${v.home!.name}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="ll-board">
        <div className="bk-app">
          <b>{v.tenant ? 'Your tenant' : 'Applicants (tap to accept)'}</b>
          {v.tenant ? (
            <div className="ll-app on">
              <b>{v.tenant.name}</b>
              <span>Pays {usd(v.tenant.offer)}/mo</span>
              <span className="tiny">Credit {v.tenant.score} · income {v.tenant.incomeRatio}x rent</span>
            </div>
          ) : apps.length ? (
            apps.map((a, i) => (
              <button key={a.id} type="button" className="ll-app" onClick={() => take(a)}>
                <span className="tiny muted">{i + 1}</span>
                <b>{a.name}</b>
                <span>Offers {usd(a.offer)}/mo</span>
                <span className={cls('tiny', a.score < 640 && 'bad')}>Credit score {a.score}</span>
                <span className={cls('tiny', a.incomeRatio < 3 && 'bad')}>Income {a.incomeRatio}x the rent</span>
              </button>
            ))
          ) : (
            <span className="small muted">Waiting for applicants…</span>
          )}
        </div>
        <div className="bk-app">
          <b>Repairs</b>
          {v.repair ? (
            <>
              <span>
                {v.repair.what}: <b>{usd(v.repair.cost)}</b>
              </span>
              <span className="tiny muted">{v.repair.months ? `Waiting ${v.repair.months} month${v.repair.months > 1 ? 's' : ''}: it gets pricier, and tenants leave over it.` : 'Ignored repairs cost more each month.'}</span>
              <button type="button" className="btn gold" onClick={fix}>
                Fix it now (F)
              </button>
            </>
          ) : (
            <span className="small muted">Nothing broken right now.</span>
          )}
        </div>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>A month passes every few seconds. Empty months still cost the full mortgage.</p>
    </>
  );
}
