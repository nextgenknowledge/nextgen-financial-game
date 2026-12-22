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
import { ARM, MONTH_SECONDS as MONTH, MORTGAGE_RATE, PMI_RATE, START_CASH, running, tenantLight, accept, applicant, buyHome, endMonth, equity, fixRepair, landlordScore, listings, monthlyPayment, newLandlord, roi, takeaway, type Applicant, type LandlordState, type Listing } from '@/game/sims/landlord';
import { Debrief, Light, Meters, News, Progress, book, call, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const DOWNS = [0.05, 0.1, 0.2];
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export default function Landlord(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Rental key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Rental({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const MONTH_SECONDS = easy ? MONTH + 0.8 : MONTH;
  const homes = useMemo(() => listings(rng, easy), [rng, easy]);
  const s = useRef<LandlordState>(null as unknown as LandlordState);
  if (!s.current) s.current = newLandlord(easy);
  const MONTHS = s.current.months;
  const [arm, setArm] = useState(false);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [pick, setPick] = useState<Listing>(homes[0]);
  const [down, setDown] = useState(isEntry() ? 0.2 : 0.1);
  const [playing, setPlaying] = useState(false);
  const [apps, setApps] = useState<Applicant[]>([]);
  const [note, setNote] = useState<Note | null>(null);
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
      const who = v.tenant;
      const waiting = v.repair;
      const ev = endMonth(v, rng);
      if (who && ev?.kind !== 'missed' && !(ev?.kind === 'moveOut' && ev.why.includes('evict'))) call(`Renting to ${who.name}`, who.offer);
      if (!who) call('Empty months', -v.payment);
      if (ev?.kind === 'repair') {
        // The inspector's bill is paid on the spot; a new repair is still your choice
        if (waiting) (book('Putting off repairs', -ev.cost, waiting.what), setNote({ stamp: 'Forced to fix', text: `${ev.what}: ${usd(ev.cost)}. Waiting made it dearer.`, tone: 'bad' }));
        else (playSfx('wrong'), setNote({ stamp: 'Broken', text: `${ev.what}: ${usd(ev.cost)} to fix. It costs more every month you wait.`, tone: 'bad' }));
      } else if (ev?.kind === 'missed') (book(`Renting to ${who!.name}`, -ev.amount, 'Rent not paid'), setNote({ stamp: 'No rent', text: `${who!.name} missed this month's rent. The mortgage still has to be paid.`, tone: 'bad' }));
      else if (ev?.kind === 'reset') (playSfx(ev.to > ev.from ? 'alarm' : 'cash'), setNote({ stamp: ev.to > ev.from ? 'Rate up' : 'Rate down', text: 'Your adjustable loan moved to the market rate.', rows: [{ label: 'Rate', from: pct(ev.from), to: pct(ev.to), tone: ev.to > ev.from ? 'bad' : 'good' }], tone: ev.to > ev.from ? 'bad' : 'good' }));
      else if (ev?.kind === 'moveOut') {
        if (ev.why.includes('evict')) book(`Renting to ${who!.name}`, -2500, 'Legal fees');
        else playSfx('pop');
        setNote({ stamp: 'Empty', text: `${ev.why} Pick a new tenant.`, tone: 'bad' });
        setApps([]);
        appT.current = 0.6;
      }
      if (v.lost || v.month >= MONTHS) finishRun();
    }
    refresh();
  }, playing);

  /** What a home leaves each month with a tenant paying full rent. */
  const leaves = (h: Listing, d = down) => h.rent - monthlyPayment(h.price * (1 - d), arm ? ARM.start : MORTGAGE_RATE) - running(h, h.price * (1 - d));
  const buy = () => {
    const kept = START_CASH - pick.price * (down + 0.03);
    guard(
      leaves(pick) < 0
        ? { title: 'This home loses money', text: `Even with a tenant, it costs ${usd(-leaves(pick))} more each month than the rent brings in.` }
        : kept < 6000 && kept >= 0 && { title: 'That leaves very little cash', text: `You would have ${usd(kept)} left. One big repair and an empty month could end the game.` },
      purchase,
    );
  };
  const purchase = () => {
    const v = s.current;
    if (!buyHome(v, pick, down, arm)) {
      setNote({ text: `Not enough cash: you need ${usd(pick.price * (down + 0.03))} for the down payment and closing costs.`, tone: 'bad' });
      return;
    }
    playSfx('cash');
    setNote({ stamp: 'Sold', text: `${pick.name} is yours. Now find a tenant: you pay the mortgage even when it is empty.`, tone: 'good', rows: [{ label: 'Cash', from: usd(START_CASH), to: usd(v.cash), tone: 'warn' }] });
    appT.current = 0.4;
    setPlaying(true);
  };
  const take = (a: Applicant) =>
    guard(tenantLight(a) === 'bad' && { title: 'This tenant may not pay', text: `${a.name} ${a.incomeRatio < 2.5 ? 'does not earn much more than the rent' : 'has often paid bills late'}. Missed rent and an eviction could cost you thousands. Someone else may come along.` }, () => moveIn(a));
  const moveIn = (a: Applicant) => {
    const light = tenantLight(a);
    accept(s.current, a);
    setApps([]);
    playSfx('coin');
    setNote({ stamp: light === 'good' ? 'Good tenant' : light === 'warn' ? 'A gamble' : 'Risky', text: `${a.name} moves in at ${usd(a.offer)} a month. ${light === 'good' ? 'Good credit and enough income to pay every month.' : light === 'warn' ? 'They will probably pay, but keep some cash ready.' : 'Expect missed rent.'}`, tone: light === 'good' ? 'good' : light === 'warn' ? 'info' : 'bad' });
  };
  const fix = () => {
    const v = s.current;
    const { what, cost } = v.repair ?? { what: '', cost: 0 };
    if (fixRepair(v)) (book('Repairs', -cost, what), setNote({ stamp: 'Fixed', text: `${what}: sorted, before it got dearer or drove your tenant away.`, tone: 'good' }));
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

  useNow(() => {
    const c = s.current;
    if (!playing) return `Pick a home that leaves money each month. ${homes.reduce((a, b) => (leaves(b) > leaves(a) ? b : a)).name} leaves the most. Keep some cash back for repairs.`;
    if (c.repair) return `Fix the ${c.repair.what.toLowerCase()} now. It gets dearer every month, and tenants leave over it.`;
    if (!c.tenant) return apps.some((a) => tenantLight(a) === 'good') ? 'Someone with a green light is waiting. Accept them: they are likely to pay every month.' : apps.length ? 'Nobody green yet. A yellow one is a gamble, but an empty home costs money too.' : 'Wait a moment for people to apply.';
    return 'All good. Rent is coming in. Keep an eye out for repairs.';
  });

  if (!playing) {
    const loan = pick.price * (1 - down);
    const pay = monthlyPayment(loan, arm ? ARM.start : MORTGAGE_RATE);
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
              {easy && <Light tone={leaves(h) > 60 ? 'good' : leaves(h) >= 0 ? 'warn' : 'bad'} text={leaves(h) >= 0 ? `Leaves ${usd(leaves(h))} a month` : `Loses ${usd(-leaves(h))} a month`} />}
              <span className="tiny">Condition: {h.wear < 0.35 ? 'great' : h.wear < 0.7 ? 'fair (some repairs)' : 'worn (more repairs)'}</span>
            </button>
          ))}
        </div>
        <div className="bk-app">
          <span className="row between">
            <b className="small">{easy ? 'How much to pay up front' : 'Down payment'}</b>
            <span className="row" style={{ gap: 6 }}>
              {DOWNS.filter((d) => !easy || d > 0.05).map((d) => (
                <button key={d} type="button" className={cls('btn small', down === d && 'gold')} onClick={() => setDown(d)}>
                  {d * 100}%
                </button>
              ))}
            </span>
          </span>
          {!easy && (
            <span className="row between">
              <b className="small">Loan</b>
              <span className="row" style={{ gap: 6 }}>
                <button type="button" className={cls('btn small', !arm && 'gold')} onClick={() => setArm(false)}>
                  Fixed {pct(MORTGAGE_RATE)}
                </button>
                <button type="button" className={cls('btn small', arm && 'gold')} onClick={() => setArm(true)}>
                  Adjustable {pct(ARM.start)}
                </button>
              </span>
            </span>
          )}
          {arm && <span className="tiny muted">After {ARM.resetAt} months the rate moves to the market, somewhere from {ARM.low * 100}% to {ARM.high * 100}%.</span>}
          {easy ? (
            <div className="ll-sums small">
              <span>You pay today</span>
              <b>{usd(pick.price * (down + 0.03))}</b>
              <span>Cash you keep for repairs</span>
              <b className={cls(left < 8000 && 'bad')}>{usd(left)}</b>
              <span>Rent coming in</span>
              <b>{usd(pick.rent)} a month</b>
              <span>Loan, tax and upkeep going out</span>
              <b>{usd(pay + pmi + costs)} a month</b>
              <span>What is left for you</span>
              <b className={cls(pick.rent - pay - pmi - costs < 0 ? 'bad' : 'good')}>{usd(pick.rent - pay - pmi - costs)} a month</b>
            </div>
          ) : (
          <div className="ll-sums small">
            <span>Down + 3% closing</span>
            <b>{usd(pick.price * (down + 0.03))}</b>
            <span>Cash left as a reserve</span>
            <b className={cls(left < 8000 && 'bad')}>{usd(left)}</b>
            <span>Mortgage (30 yrs at {pct(arm ? ARM.start : MORTGAGE_RATE)})</span>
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
          )}
          <News note={note} />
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
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / START_CASH, text: usd(v.cash), tone: v.cash < 3000 ? 'bad' : v.cash < 8000 ? 'warn' : 'good', purse: true },
    { label: easy ? 'Left each month' : 'Cash flow', icon: '📈', value: flow, fill: 0.5 + flow / 2000, text: `${usd(flow)}/mo`, tone: flow < 0 ? 'bad' : 'good' },
    { label: easy ? 'Your share of the home' : 'Equity', icon: '🏠', value: equity(v), fill: equity(v) / v.home!.price, text: usd(equity(v)) },
    { label: 'Tenant', icon: '🔑', value: 0, fill: v.tenant ? 1 : 0, text: v.tenant ? v.tenant.name : 'Empty', tone: v.tenant ? 'good' : 'bad' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.month / MONTHS} label={`Month ${Math.min(MONTHS, v.month + 1)} of ${MONTHS} · ${v.home!.name}`} />
      <News note={note} />
      <div className="ll-board">
        <div className="bk-app">
          <b>{v.tenant ? 'Your tenant' : 'Applicants (tap to accept)'}</b>
          {v.tenant ? (
            <div className="ll-app on">
              <b>{v.tenant.name}</b>
              <span>Pays {usd(v.tenant.offer)}/mo</span>
              {easy ? <Light tone={tenantLight(v.tenant)} text={{ good: 'Likely to pay', warn: 'Might miss some rent', bad: 'Often pays late' }[tenantLight(v.tenant)]} /> : <span className="tiny">Credit {v.tenant.score} · income {v.tenant.incomeRatio}x rent</span>}
            </div>
          ) : apps.length ? (
            apps.map((a, i) => (
              <button key={a.id} type="button" className="ll-app" onClick={() => take(a)}>
                <span className="tiny muted">{i + 1}</span>
                <b>{a.name}</b>
                <span>Offers {usd(a.offer)}/mo</span>
                {easy ? (
                  <Light tone={tenantLight(a)} text={{ good: 'Likely to pay', warn: 'Might miss some rent', bad: 'Often pays late' }[tenantLight(a)]} />
                ) : (
                  <>
                    <span className={cls('tiny', a.score < 640 && 'bad')}>Credit score {a.score}</span>
                    <span className={cls('tiny', a.incomeRatio < 3 && 'bad')}>Income {a.incomeRatio}x the rent</span>
                  </>
                )}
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
