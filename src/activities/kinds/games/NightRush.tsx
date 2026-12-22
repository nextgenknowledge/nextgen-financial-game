'use client';
/**
 * Night Market Rush (Temple Street Night Market): afternoon prep (forecast, fish balls, price),
 * then a night of serving the queue with Space while nudging the chalkboard price. Model:
 * src/game/sims/nightRush.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BATCH, COST, HELPER_FEE, NIGHT_SECONDS, RIVAL_PRICE, STALL_FEE, buyBatch, canServe, fixedCosts, closeNight, finished, forecastCustomers, lossCause, newRush, nightOver, openNight, profit, rushScore, serve, takeaway, tick, tonight, type RushState } from '@/game/sims/nightRush';
import { Debrief, Light, Meters, Progress, book, call, flash, guard, isEntry, useGameClock, useMoney, useNow, useRuns, News, type Note, type MeterSpec } from './kit';

export default function NightRush(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Stall key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `${Math.round(v) < 0 ? '-' : ''}HK$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const CROWD = { quiet: 'Quiet night', normal: 'Normal crowd', festival: 'Festival crowds!' } as const;

function Stall({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<RushState>(null as unknown as RushState);
  const easy = isEntry();
  useMoney('HK$');
  if (!s.current) s.current = newRush(rng, easy ? 'entry' : 'advanced');
  const NIGHTS = s.current.total;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'prep' | 'night'>('prep');
  const [order, setOrder] = useState(2);
  const [note, setNote] = useState<Note | null>({ text: easy ? `Your fish-ball stall on Temple Street. Fish balls cost ${hk(COST)} each and don't keep overnight. The stall costs ${hk(STALL_FEE)} a night.` : `Your fish-ball stall on Temple Street. The wholesale price changes daily, nothing keeps overnight, and the pitch costs ${hk(STALL_FEE)} a night.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = rushScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🏮' : '💸',
      title: `${NIGHTS} nights on Temple Street: profit ${hk(profit(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          {v.log.map((l) => (
            <span key={l.night} style={{ display: 'contents' }}>
              <span>
                Night {l.night}: {l.served} served, {l.walked} walked off, {l.wasted} binned
              </span>
              <b className={l.profit < 0 ? 'bad' : undefined}>{hk(l.profit)}</b>
            </span>
          ))}
        </div>
      ),
      summary: `Profit ${hk(profit(v))}.`,
      stats: { bestStallProfit: Math.round(profit(v)), bestHedgeScore: score },
    });
  };

  const open = () => {
    const v = s.current;
    if (phase !== 'prep' || over.current) return;
    const want = forecastCustomers(v);
    guard(
      v.price > 25
        ? { title: 'That price is very high', text: `At ${hk(v.price)}, only about ${want} people will buy. Around HK$18 brings in far more, and a festival night can take a little extra.` }
        : order * BATCH > want * 1.5 + 5
        ? { title: 'That is a lot of fish balls', text: `About ${want} people want one tonight, and you are buying ${order * BATCH}. What you do not sell goes in the bin.` }
        : v.price <= COST * 2
          ? { title: 'That price is very low', text: `Each one costs you ${hk(COST)}, and the stall costs ${hk(STALL_FEE)} a night. At ${hk(v.price)} there is hardly any profit left.` }
          : order === 0 && { title: 'You have nothing to sell', text: 'Buy some fish balls before you open.' },
      start,
    );
  };
  const start = () => {
    const v = s.current;
    if (phase !== 'prep' || over.current) return;
    if (!buyBatch(v, order)) {
      playSfx('wrong');
      setNote({ stamp: 'Too much', text: `${order * BATCH} fish balls cost more than the ${hk(v.cash)} you have.`, tone: 'bad' });
      return;
    }
    openNight(v);
    setPhase('night');
    setNote(tonight(v).rain ? { stamp: 'Rain', text: 'It is pouring, and the street is half empty. A lower price may bring some people back.', tone: 'bad' } : tonight(v).critic ? { text: 'A food critic is somewhere in tonight\'s crowd. Fast service counts!', tone: 'info' } : null);
    playSfx('pop');
  };

  const close = () => {
    const v = s.current;
    const left = v.stock;
    const each = tonight(v).cost;
    const gave = v.tonight.walked + v.queue.length;
    const price = v.price;
    const lost = left * each;
    const r = closeNight(v);
    const before = profit(v) - r.profit;
    book(`Night ${v.night}`, r.profit, 'Profit tonight');
    call('Fish balls in the bin', -lost);
    call('Customers who gave up', -gave * Math.max(0, price - each));
    if (finished(v)) return finishRun();
    setNote({
      stamp: r.review === 'rave' ? 'Rave review' : left > 5 ? 'Stock binned' : gave > 4 ? 'Lost customers' : r.profit > 0 ? 'Good night' : 'Bad night',
      rows: [{ label: 'Total profit', from: hk(before), to: hk(profit(v)), tone: r.profit >= 0 ? 'good' : 'bad' }],
      text: `Night ${v.night} ${r.profit < 0 ? 'lost' : 'made'} ${hk(Math.abs(r.profit))}.${left ? ` ${left} fish balls thrown away (${hk(lost)}).` : ''}${gave ? ` ${gave} customers left without buying.` : ''}${r.review === 'rave' ? ' The critic loved your speedy service: expect bigger crowds!' : r.review === 'meh' ? ' The critic grumbled about the wait. Crowds will be a little smaller.' : ''}`,
      tone: r.profit > 0 && left <= 5 && gave <= 4 ? 'good' : r.profit > 0 ? 'info' : 'bad',
    });
    setOrder(Math.max(1, Math.round(forecastCustomers(v) / BATCH)));
    setPhase('prep');
    refresh();
  };

  useGameClock((dt) => {
    if (over.current || phase !== 'night') return;
    const v = s.current;
    const r = tick(v, dt, rng);
    if (r.left) playSfx('wrong');
    if (nightOver(v)) return close();
    if (r.arrived || r.left || Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const doServe = () => {
    const v = s.current;
    const r = serve(v);
    if (r === 'served') flash(v.price, undefined, true);
    else if (r === 'sold-out') setNote({ stamp: 'Sold out', text: 'There is nothing left to serve, so the queue will give up. Order more on a busy night.', tone: 'bad' });
    refresh();
  };
  const setPrice = (d: number) => {
    const v = s.current;
    v.price = Math.max(6, Math.min(40, v.price + d));
    refresh();
  };

  const hireHelper = () => {
    s.current.helper = !s.current.helper;
    playSfx('click');
    refresh();
  };

  useNow(() => {
    const c = s.current;
    if (phase === 'night') return !c.queue.length ? 'Wait for the next customer.' : c.stock <= 0 ? 'You sold out. Order more next time.' : 'Press Serve! Each customer leaves when their green bar runs out.';
    const want = forecastCustomers(c);
    const best = Math.max(1, Math.round(want / BATCH));
    if (c.price > 25) return 'Put your price down to about HK$18. At this price most people walk past.';
    if (c.price <= COST * 2) return `Put your price up. Each fish ball costs you ${hk(COST)}.`;
    if (best !== order) return `About ${want} people want one, so order ${best * BATCH}.`;
    return 'Your order looks right. Open the stall.';
  });

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key;
      if (phase === 'night' && (k === ' ' || k === 'Enter')) doServe();
      else if (k === 'ArrowUp' || k === '+' || k === '=') setPrice(1);
      else if (k === 'ArrowDown' || k === '-') setPrice(-1);
      else if (phase === 'prep' && k === 'ArrowRight') setOrder((o) => Math.min(8, o + 1));
      else if (phase === 'prep' && k === 'ArrowLeft') setOrder((o) => Math.max(0, o - 1));
      else if (phase === 'prep' && !easy && k.toLowerCase() === 'h') hireHelper();
      else if (phase === 'prep' && k === 'Enter') open();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const n = tonight(v);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.min(1, v.cash / 1500), text: hk(v.cash), purse: true },
    { label: 'Profit', icon: '📈', value: profit(v), fill: Math.max(0, Math.min(1, profit(v) / 900)), text: hk(profit(v)), tone: profit(v) < 0 ? 'bad' : 'good' },
    { label: 'Fish balls', icon: '🍜', value: v.stock, fill: Math.min(1, v.stock / 40), text: `${phase === 'prep' ? order * BATCH : v.stock}`, tone: phase === 'night' && v.stock < 5 ? 'warn' : undefined },
  ];
  const priceBox = (
    <div className="nr-board">
      <span className="tiny">Chalkboard price</span>
      <span className="row">
        <button type="button" className="btn small" onClick={() => setPrice(-1)}>
          -1
        </button>
        <b className="nr-price">{hk(v.price)}</b>
        <button type="button" className="btn small" onClick={() => setPrice(1)}>
          +1
        </button>
      </span>
      {n.rival && <span className="tiny nr-rival">Rival stall: {hk(RIVAL_PRICE)}</span>}
    </div>
  );

  const want = forecastCustomers(v);
  const orderLight: ['good' | 'warn' | 'bad', string] = order * BATCH < want * 0.75 ? ['warn', 'You may run out'] : order * BATCH > want * 1.4 + 3 ? ['bad', 'Too many'] : ['good', 'About right'];
  if (phase === 'prep')
    return (
      <>
        <Meters items={meters} />
        <Progress value={v.night / NIGHTS} label={`Afternoon before night ${v.night + 1} of ${NIGHTS}`} />
        <News note={note} />
        <div className="nr-prep">
          <div className="bk-app nr-forecast">
            <b>Tonight's forecast</b>
            <span>
              <span aria-hidden="true">{n.crowd === 'festival' ? '🏮' : n.crowd === 'quiet' ? '🌙' : '🏙'}</span> {CROWD[n.crowd]}
            </span>
            <span>
              <span aria-hidden="true">🌧</span> {n.rainChance}% chance of rain
            </span>
            {n.rival && <span className="nr-rival">A rival stall opposite is selling at {hk(RIVAL_PRICE)}.</span>}
            {n.critic && <span>A food critic may visit tonight.</span>}
            {!easy && (
              <span>
                <span aria-hidden="true">🐟</span> Wholesale price today: <b>{hk(n.cost)}</b> each
              </span>
            )}
            <span className="small muted">
              At {hk(v.price)}, expect about {forecastCustomers(v)} customers.{!easy && ` You can serve about ${canServe(v)}.`}
            </span>
            {!easy && <span className="small muted">Break-even: {Math.ceil(fixedCosts(v) / Math.max(1, v.price - n.cost))} sales at this price.</span>}
          </div>
          <div className="bk-app nr-order">
            <b>Buy fish balls</b>
            <span className="row">
              <button type="button" className="btn small" onClick={() => setOrder((o) => Math.max(0, o - 1))}>
                -{BATCH}
              </button>
              <b className="nr-price">{order * BATCH}</b>
              <button type="button" className="btn small" onClick={() => setOrder((o) => Math.min(8, o + 1))}>
                +{BATCH}
              </button>
            </span>
            <span className="small muted">
              Costs {hk(order * BATCH * n.cost)}. Unsold ones go in the bin.
            </span>
            {easy && <Light tone={orderLight[0]} text={orderLight[1]} />}
            {!easy && (
              <button type="button" className={cls('btn small', v.helper && 'primary')} onClick={hireHelper}>
                {v.helper ? `Helper hired tonight: ${hk(HELPER_FEE)}` : `Hire a helper tonight: ${hk(HELPER_FEE)} (H)`}
              </button>
            )}
            {priceBox}
          </div>
        </div>
        <button type="button" className="btn primary nr-open" onClick={open}>
          Open the stall (Enter)
        </button>
      </>
    );

  return (
    <>
      <Meters items={meters} />
      <Progress value={Math.min(1, v.t / NIGHT_SECONDS)} label={`Night ${v.night + 1} of ${NIGHTS}${v.t >= NIGHT_SECONDS ? ' · last orders' : ''}${n.rain ? ' · rain' : ''}`} />
      <News note={note} />
      <div className="nr-night">
        <div className="nr-queue">
          {v.queue.length ? (
            v.queue.map((c, k) => (
              <span key={c.id} className={cls('nr-cust', k === 0 && 'front')}>
                <span aria-hidden="true">🧑</span>
                <span className="nr-wait" style={{ width: `${Math.max(0, 1 - c.wait / v.patience) * 100}%` }} />
              </span>
            ))
          ) : (
            <span className="small muted">No one in the queue right now…</span>
          )}
        </div>
        <div className="nr-side">
          <button type="button" className="btn primary nr-serve" onClick={doServe} disabled={!v.queue.length}>
            Serve (Space)
          </button>
          {priceBox}
        </div>
      </div>
    </>
  );
}
