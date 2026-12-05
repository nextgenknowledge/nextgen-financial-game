'use client';
/**
 * Cargo Captain (Harbor Trading Company): at each port sell, buy, maybe insure, then pick where
 * to sail. At sea, storms and tariffs; on the quay, a buyer with an offer that's too good.
 * Model: src/game/sims/cargoCaptain.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { GOODS, HOLD, PORTS, SAIL_SECONDS, TARIFF, VOYAGES, acceptFakeBuyer, buy, buyPrice, cargoScore, declineFakeBuyer, finished, good, held, insure, insuranceCost, lossCause, newCargo, profit, sail, sell, sellPrice, takeaway, worth, type CargoState, type SeaEvent } from '@/game/sims/cargoCaptain';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function CargoCaptain(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Voyage key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;

function Voyage({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<CargoState>(newCargo(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You have ${hk(15_000)} and a ship that holds ${HOLD} crates. Buy where goods are cheap, sail, and sell where they're dear.`, tone: 'info' });
  const sea = useRef<{ to: number; t: number; ev: SeaEvent; shown: boolean } | null>(null);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    for (const g of GOODS) if (v.hold[g.id]) sell(v, g.id, 999);
    const score = cargoScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🚢' : '💸',
      title: `${VOYAGES} voyages: profit ${hk(profit(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Lost in storms (uninsured)</span>
          <b className={v.stormLoss ? 'bad' : undefined}>{hk(v.stormLoss)}</b>
          <span>Insurance paid</span>
          <b>{hk(v.insurancePaid)}</b>
          <span>Tariffs paid</span>
          <b className={v.tariffPaid ? 'bad' : undefined}>{hk(v.tariffPaid)}</b>
          <span>Taken by the pay-later buyer</span>
          <b className={v.scammed ? 'bad' : undefined}>{hk(v.scammed)}</b>
        </div>
      ),
      summary: `Profit ${hk(profit(v))}.`,
    });
  };

  const setSail = (to: number) => {
    const v = s.current;
    if (sea.current || over.current || to === v.at) return;
    if (v.fakeBuyer) declineFakeBuyer(v);
    const ev = sail(v, to, rng);
    sea.current = { to, t: 0, ev, shown: false };
    setNote(null);
    playSfx('pop');
    refresh();
  };

  useGameClock((dt) => {
    const x = sea.current;
    if (!x || over.current) return;
    const v = s.current;
    x.t += dt;
    if (!x.shown && x.t >= SAIL_SECONDS * 0.5 && x.ev) {
      x.shown = true;
      const ev = x.ev;
      if (ev.kind === 'storm') (playSfx(ev.insured ? 'pop' : 'wrong'), setNote(ev.insured ? { text: 'A storm hits! Half the cargo washes overboard, but your insurance pays for it.', tone: 'info' } : { text: `A storm hits! Half the cargo washes overboard: ${hk(ev.lost)} lost. It wasn't insured.`, tone: 'bad' }));
      else (playSfx('wrong'), setNote({ text: `News at sea: ${PORTS[x.to].name} puts a ${Math.round(TARIFF * 100)}% tariff on imported ${good(ev.good).name.toLowerCase()}, starting today.`, tone: 'bad' }));
    }
    if (x.t >= SAIL_SECONDS) {
      sea.current = null;
      if (finished(v)) return finishRun();
      if (v.fakeBuyer) playSfx('pop');
      refresh();
    } else if (Math.floor((x.t - dt) * 4) !== Math.floor(x.t * 4)) refresh();
  }, true);

  const trade = (g: (typeof GOODS)[number]['id'], side: 'buy' | 'sell', n: number) => {
    const v = s.current;
    if (sea.current) return;
    const k = side === 'buy' ? buy(v, g, n) : sell(v, g, n) > 0 ? 1 : 0;
    playSfx(k ? 'coin' : 'wrong');
    if (!k && side === 'buy') setNote({ text: held(v) >= HOLD ? 'The hold is full.' : 'Not enough cash.', tone: 'bad' });
    refresh();
  };

  const takeOffer = (yes: boolean) => {
    const v = s.current;
    const f = v.fakeBuyer;
    if (!f) return;
    if (yes) {
      acceptFakeBuyer(v);
      playSfx('wrong');
      setNote({ text: `The buyer loads your ${good(f.good).name.toLowerCase()} onto a truck… and the payment never arrives.`, tone: 'bad' });
    } else {
      declineFakeBuyer(v);
      playSfx('click');
      setNote({ text: 'You turn the buyer down. Payment up front, or no deal.', tone: 'good' });
    }
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      if (sea.current) return;
      const n = Number(e.key);
      const dests = PORTS.filter((p) => p.id !== v.at);
      if (n >= 1 && n <= dests.length) setSail(dests[n - 1].id);
      else if (e.key.toLowerCase() === 'i') insure(v) && (playSfx('coin'), refresh());
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const x = sea.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.min(1, v.cash / 45_000), text: hk(v.cash) },
    { label: 'Hold', icon: '📦', value: held(v), fill: held(v) / HOLD, text: `${held(v)} of ${HOLD}` },
    { label: 'Worth', icon: '📈', value: worth(v), fill: Math.min(1, worth(v) / 45_000), text: hk(worth(v)), tone: worth(v) < 15_000 ? 'bad' : 'good' },
  ];

  if (x)
    return (
      <>
        <Meters items={meters} />
        <Progress value={x.t / SAIL_SECONDS} label={`Voyage ${v.voyage} of ${VOYAGES}: sailing to ${PORTS[x.to].name}`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
        <div className="cc-sea">
          <span className="cc-ship" style={{ left: `${Math.min(92, (x.t / SAIL_SECONDS) * 92)}%` }} aria-hidden="true">
            🚢
          </span>
        </div>
      </>
    );

  const dests = PORTS.filter((p) => p.id !== v.at);
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.voyage / VOYAGES} label={`Docked at ${PORTS[v.at].name} · ${VOYAGES - v.voyage} voyages left`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {v.fakeBuyer && (
        <div className="bk-app cc-offer">
          <b>
            A buyer on the quay offers {Math.round((v.fakeBuyer.offer - 1) * 100)}% above market for all your {good(v.fakeBuyer.good).name.toLowerCase()}: {hk(v.hold[v.fakeBuyer.good] * sellPrice(v, v.fakeBuyer.good) * v.fakeBuyer.offer)}, paid in 60 days.
          </b>
          <div className="lf-choices">
            <button type="button" className="lf-choice right" onClick={() => takeOffer(true)}>
              Deal
            </button>
            <button type="button" className="lf-choice left" onClick={() => takeOffer(false)}>
              No thanks
            </button>
          </div>
        </div>
      )}
      <div className="cc-market">
        <span className="tiny muted">Good</span>
        <span className="tiny muted">Buy here</span>
        <span className="tiny muted">Sell here</span>
        {dests.map((p) => (
          <span key={p.id} className="tiny muted">
            Sells at {p.name}
          </span>
        ))}
        <span className="tiny muted">In hold</span>
        <span />
        {GOODS.map((g) => {
          const taxed = v.tariff && v.tariff.port === v.at && v.tariff.good === g.id;
          return (
            <span key={g.id} style={{ display: 'contents' }}>
              <b>
                <span aria-hidden="true">{g.icon}</span> {g.name}
              </b>
              <span>{hk(buyPrice(v, g.id))}</span>
              <span className={cls(taxed && 'cc-tax')}>
                {hk(sellPrice(v, g.id))}
                {taxed ? ` -${Math.round(TARIFF * 100)}%` : ''}
              </span>
              {dests.map((p) => (
                <span key={p.id} className={cls(sellPrice(v, g.id, p.id) > buyPrice(v, g.id) * 1.15 && 'cc-good')}>
                  {hk(sellPrice(v, g.id, p.id))}
                </span>
              ))}
              <b>{v.hold[g.id]}</b>
              <span className="cc-btns">
                <button type="button" className="btn small" onClick={() => trade(g.id, 'buy', 10)}>
                  Buy 10
                </button>
                <button type="button" className="btn small" onClick={() => trade(g.id, 'sell', 10)} disabled={!v.hold[g.id]}>
                  Sell 10
                </button>
                <button type="button" className="btn small" onClick={() => trade(g.id, 'sell', 999)} disabled={!v.hold[g.id]}>
                  Sell all
                </button>
              </span>
            </span>
          );
        })}
      </div>
      <span className="tiny muted cc-hint">Each crate you buy nudges the price up, and each one you sell nudges it down. Prices at other ports change while you sail.</span>
      <div className="cc-actions">
        <button type="button" className={cls('btn small', v.insured && 'primary')} onClick={() => insure(v) && (playSfx('coin'), refresh())} disabled={v.insured || !held(v)}>
          {v.insured ? 'Cargo insured' : `Insure this cargo: ${hk(insuranceCost(v))} (I)`}
        </button>
        {dests.map((p, k) => (
          <button key={p.id} type="button" className="btn primary" onClick={() => setSail(p.id)}>
            Sail to {p.name} ({k + 1})
          </button>
        ))}
      </div>
    </>
  );
}
