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
import { BATCH, COST, NIGHTS, NIGHT_SECONDS, PATIENCE, RIVAL_PRICE, STALL_FEE, buyBatch, closeNight, finished, forecastCustomers, lossCause, newRush, nightOver, openNight, profit, rushScore, serve, takeaway, tick, tonight, type RushState } from '@/game/sims/nightRush';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function NightRush(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Stall key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;
const CROWD = { quiet: 'Quiet night', normal: 'Normal crowd', festival: 'Festival crowds!' } as const;

function Stall({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<RushState>(newRush(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'prep' | 'night'>('prep');
  const [order, setOrder] = useState(2);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `Your fish-ball stall on Temple Street. Fish balls cost ${hk(COST)} each and don't keep overnight; the pitch costs ${hk(STALL_FEE)} a night.`, tone: 'info' });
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
    if (!buyBatch(v, order)) {
      playSfx('wrong');
      setNote({ text: `Not enough cash for ${order * BATCH} fish balls.`, tone: 'bad' });
      return;
    }
    openNight(v);
    setPhase('night');
    setNote(tonight(v).rain ? { text: 'It is pouring. The street is half empty.', tone: 'bad' } : tonight(v).critic ? { text: 'A food critic is somewhere in tonight\'s crowd. Fast service counts!', tone: 'info' } : null);
    playSfx('pop');
  };

  const close = () => {
    const v = s.current;
    const left = v.stock;
    const r = closeNight(v);
    if (finished(v)) return finishRun();
    setNote({
      text: `Night ${v.night} made ${hk(r.profit)}.${left ? ` ${left} fish balls thrown away (${hk(left * COST)}).` : ''}${r.review === 'rave' ? ' The critic loved your speedy service: expect bigger crowds!' : r.review === 'meh' ? ' The critic grumbled about the wait. Crowds will be a little smaller.' : ''}`,
      tone: r.profit > 0 && !left ? 'good' : r.profit > 0 ? 'info' : 'bad',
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
    if (r === 'served') playSfx('coin');
    else if (r === 'sold-out') setNote({ text: 'Sold out! Customers in the queue will give up.', tone: 'bad' });
    refresh();
  };
  const setPrice = (d: number) => {
    const v = s.current;
    v.price = Math.max(6, Math.min(40, v.price + d));
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key;
      if (phase === 'night' && (k === ' ' || k === 'Enter')) doServe();
      else if (k === 'ArrowUp' || k === '+' || k === '=') setPrice(1);
      else if (k === 'ArrowDown' || k === '-') setPrice(-1);
      else if (phase === 'prep' && k === 'ArrowRight') setOrder((o) => Math.min(8, o + 1));
      else if (phase === 'prep' && k === 'ArrowLeft') setOrder((o) => Math.max(0, o - 1));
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
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.min(1, v.cash / 1500), text: hk(v.cash) },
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

  if (phase === 'prep')
    return (
      <>
        <Meters items={meters} />
        <Progress value={v.night / NIGHTS} label={`Afternoon before night ${v.night + 1} of ${NIGHTS}`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
            <span className="small muted">At {hk(v.price)}, expect about {forecastCustomers(v)} customers.</span>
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
              Costs {hk(order * BATCH * COST)}. Unsold ones go in the bin.
            </span>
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
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="nr-night">
        <div className="nr-queue">
          {v.queue.length ? (
            v.queue.map((c, k) => (
              <span key={c.id} className={cls('nr-cust', k === 0 && 'front')}>
                <span aria-hidden="true">🧑</span>
                <span className="nr-wait" style={{ width: `${Math.max(0, 1 - c.wait / PATIENCE) * 100}%` }} />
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
