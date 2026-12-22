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
import { GOODS, HOLD, PORTS, SAIL_SECONDS as SAIL_FULL, START_CASH, CONTRACT_PENALTY, TARIFF, acceptFakeBuyer, bestPort, buy, buyPrice, canDeliver, deliver, fuelCost, missContract, signContract, tripProfit, cargoScore, declineFakeBuyer, finished, good, held, insure, insuranceCost, lossCause, newCargo, paidFor, profit, sail, sell, sellPrice, takeaway, type CargoState, type SeaEvent } from '@/game/sims/cargoCaptain';
import { Debrief, Meters, Progress, book, call, flash, guard, isEntry, useGameClock, useMoney, useNow, useRuns, News, type Note, type MeterSpec } from './kit';

export default function CargoCaptain(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Voyage key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `${Math.round(v) < 0 ? '-' : ''}HK$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

function Voyage({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<CargoState>(null as unknown as CargoState);
  const easy = isEntry();
  useMoney('HK$');
  if (!s.current) s.current = newCargo(rng, easy ? 'entry' : 'advanced');
  const VOYAGES = s.current.total;
  const SAIL_SECONDS = easy ? 3 : SAIL_FULL;
  const warned = useRef(0);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `You have ${hk(START_CASH)} and a ship. Buy something that sells for more at another port, then sail there and sell it.` : `You have ${hk(START_CASH)} and a ship that holds ${HOLD} crates. Buy where goods are cheap, watch the fuel, and sell where they're dear.`, tone: 'info' });
  const sea = useRef<{ to: number; t: number; ev: SeaEvent; shown: boolean } | null>(null);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    if (v.contract) canDeliver(v) ? handOver() : miss();
    for (const g of GOODS) if (v.hold[g.id]) trade(g.id, 'sell', 999, true);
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
          {!easy && (
            <>
              <span>Tariffs paid</span>
              <b className={v.tariffPaid ? 'bad' : undefined}>{hk(v.tariffPaid)}</b>
              <span>Fuel</span>
              <b>{hk(v.fuelPaid)}</b>
              <span>Contracts delivered</span>
              <b>{v.delivered}</b>
            </>
          )}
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
    const cargo = v.goods.filter((g) => v.hold[g]);
    const worse = cargo.find((g) => sellPrice(v, g, to) * v.hold[g] < v.paid[g]);
    const deal = v.goods.find((g) => bestPort(v, g).gain > 0 && v.cash > buyPrice(v, g) * 5);
    const warning = !cargo.length
      ? deal && { title: 'Your ship is empty', text: `${good(deal).name} costs ${hk(buyPrice(v, deal))} here and sells for ${hk(sellPrice(v, deal, bestPort(v, deal).port))} at ${PORTS[bestPort(v, deal).port].name}. An empty trip earns nothing.` }
      : worse
        ? { title: `${good(worse).name} sells for less there`, text: `You paid about ${hk(v.paid[worse] / v.hold[worse])} a crate, and ${PORTS[to].name} pays ${hk(sellPrice(v, worse, to))}.` }
        : !v.insured && warned.current < 2 && { title: 'Your cargo is not insured', text: `A storm sinks half the crates. Insurance costs ${hk(insuranceCost(v))}, and half your cargo is worth about ${hk(insuranceCost(v) / 0.06)}.` };
    if (warning) warned.current++;
    guard(warning || null, () => leave(to));
  };
  const leave = (to: number) => {
    const v = s.current;
    if (sea.current || over.current) return;
    if (v.contract && v.voyage >= v.contract.due) miss();
    if (v.fuel) {
      const f = Math.min(v.cash, fuelCost(v, to));
      flash(-f, 'Fuel', true);
      call('Fuel', -f);
    }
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
      if (ev.kind === 'storm') {
        if (ev.insured) playSfx('cash');
        else book('Storm, no insurance', -ev.lost, 'Lost at sea');
        setNote(ev.insured ? { stamp: 'Insurance paid', text: 'A storm hits and half the cargo washes overboard, but your insurance replaces all of it.', tone: 'good' } : { stamp: 'Storm', text: `Half the cargo washes overboard. That was ${hk(ev.lost)}, and it wasn't insured.`, tone: 'bad' });
      } else (playSfx('wrong'), setNote({ stamp: 'Tariff', text: `News at sea: ${PORTS[x.to].name} puts a ${Math.round(TARIFF * 100)}% tariff on imported ${good(ev.good).name.toLowerCase()}, starting today.`, tone: 'bad' }));
    }
    if (x.t >= SAIL_SECONDS) {
      sea.current = null;
      if (finished(v)) return finishRun();
      if (v.fakeBuyer || v.offer) playSfx('pop');
      refresh();
    } else if (Math.floor((x.t - dt) * 4) !== Math.floor(x.t * 4)) refresh();
  }, true);

  const trade = (g: (typeof GOODS)[number]['id'], side: 'buy' | 'sell', n: number, last = false) => {
    const v = s.current;
    if (sea.current) return;
    const name = good(g).name;
    if (side === 'sell') {
      const had = v.hold[g];
      const basis = v.paid[g];
      const taxed = v.tariff?.port === v.at && v.tariff.good === g;
      const got = sell(v, g, n);
      const crates = had - v.hold[g];
      const cost = basis - v.paid[g];
      if (!crates) return;
      book(`Selling ${name.toLowerCase()}`, got - cost, `${name} profit`);
      if (!last) setNote({ stamp: got > cost ? 'Profit' : 'Sold at a loss', text: `${crates} crates of ${name.toLowerCase()} sold for ${hk(got)}. You paid ${hk(cost)} for them.${taxed ? ` The ${Math.round(TARIFF * 100)}% tariff came out of that.` : ''}`, tone: got > cost ? 'good' : 'bad' });
      refresh();
      return;
    }
    const top = bestPort(v, g);
    guard(
      top.gain <= 0
        ? { title: `${name} is not cheap here`, text: `It costs ${hk(buyPrice(v, g))} a crate, and the best price anywhere else is ${hk(sellPrice(v, g, top.port))}. You would lose money.` }
        : tripProfit(v, g, top.port, n + v.hold[g]) - tripProfit(v, g, top.port, v.hold[g]) < 0 && { title: 'That is a lot of one thing', text: `Each crate you buy pushes the price up here, and each one you sell pushes it down there. More ${name.toLowerCase()} would lose money now.` },
      () => {
        const k = buy(v, g, n);
        playSfx(k ? 'coin' : 'wrong');
        if (!k) setNote({ stamp: 'No deal', text: held(v) >= HOLD ? 'The hold is full.' : 'Not enough cash for another crate.', tone: 'bad' });
        refresh();
      },
    );
  };
  const insureNow = () => {
    const v = s.current;
    const c = insuranceCost(v);
    if (sea.current || !insure(v)) return;
    flash(-c, 'Insurance', true);
    call('Insurance', -c);
    refresh();
  };
  const handOver = () => {
    const v = s.current;
    const c = v.contract;
    if (!c || !canDeliver(v)) return;
    const p = deliver(v);
    book('Delivery contract', p, 'Contract delivered');
    setNote({ stamp: 'Delivered', text: `${c.qty} crates of ${good(c.good).name.toLowerCase()} at the agreed ${hk(c.price)} each. The market pays ${hk(sellPrice(v, c.good))} today.`, tone: p >= 0 ? 'good' : 'bad' });
    refresh();
  };
  const miss = () => {
    missContract(s.current);
    book('Missed contract', -CONTRACT_PENALTY, 'Contract penalty');
  };
  const sign = (yes: boolean) => {
    const v = s.current;
    const o = v.offer;
    if (!o) return;
    if (yes) {
      signContract(v);
      playSfx('cash');
      setNote({ stamp: 'Signed', text: `Bring ${o.qty} crates of ${good(o.good).name.toLowerCase()} to ${PORTS[o.port].name} by voyage ${o.due} and you get ${hk(o.price)} each, whatever the market does.`, tone: 'info' });
    } else {
      v.offer = null;
      playSfx('click');
    }
    refresh();
  };

  const takeOffer = (yes: boolean) =>
    guard(yes && { title: 'Why would they pay so much?', text: 'The offer is far above the market price, and you would not be paid for 60 days. Once the goods are gone, you may never see the money.' }, () => settle(yes));
  const settle = (yes: boolean) => {
    const v = s.current;
    const f = v.fakeBuyer;
    if (!f) return;
    if (yes) {
      const was = v.scammed;
      acceptFakeBuyer(v);
      book('The pay-later buyer', was - v.scammed, 'Never paid');
      setNote({ stamp: 'Scammed', text: `The buyer loads your ${good(f.good).name.toLowerCase()} onto a truck, and the payment never arrives. An offer far above the market is a warning sign.`, tone: 'bad' });
    } else {
      declineFakeBuyer(v);
      playSfx('click');
      setNote({ stamp: 'Good call', text: 'Payment up front, or no deal. That buyer was never going to pay.', tone: 'good' });
    }
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      if (sea.current) return;
      const n = Number(e.key);
      const dests = PORTS.filter((p) => p.id !== v.at && v.ports.includes(p.id));
      if (n >= 1 && n <= dests.length) setSail(dests[n - 1].id);
      else if (e.key.toLowerCase() === 'i') insureNow();
      else if (e.key.toLowerCase() === 'c' && v.offer) sign(true);
      else if (e.key.toLowerCase() === 'd' && canDeliver(v)) handOver();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    if (sea.current) return 'Your ship is sailing. Wait until it docks.';
    if (c.fakeBuyer) return 'Say no thanks. They want your goods now, and promise to pay much later.';
    const sellNow = c.goods.find((g) => c.hold[g] && sellPrice(c, g) * c.hold[g] > c.paid[g]);
    if (sellNow) return `Sell your ${good(sellNow).name.toLowerCase()} here. It is worth more than you paid.`;
    const top = c.goods.map((g) => ({ g, ...bestPort(c, g) })).sort((a, b) => b.gain - a.gain)[0];
    if (held(c)) return `${c.insured ? '' : 'Insure your cargo, then '}${c.insured ? 'S' : 's'}ail to the port that pays the most for it.`;
    if (top.gain <= 0) return `Nothing here sells for more somewhere else. Sail on empty and buy at the next port.`;
    return `Buy ${good(top.g).name.toLowerCase()}. It sells for ${hk(top.gain)} more a crate at ${PORTS[top.port].name}.`;
  });

  const v = s.current;
  const x = sea.current;
  // Cargo counts at what it cost until it is sold
  const total = v.cash + paidFor(v);
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.min(1, v.cash / 45_000), text: hk(v.cash), purse: true },
    { label: 'Hold', icon: '📦', value: held(v), fill: held(v) / HOLD, text: `${held(v)} of ${HOLD}` },
    { label: 'Cash and cargo', icon: '📈', value: total, fill: Math.min(1, total / 45_000), text: hk(total), tone: total < START_CASH * 0.97 ? 'bad' : 'good' },
  ];

  if (x)
    return (
      <>
        <Meters items={meters} />
        <Progress value={x.t / SAIL_SECONDS} label={`Voyage ${v.voyage} of ${VOYAGES}: sailing to ${PORTS[x.to].name}`} />
        <News note={note} />
        <div className="cc-sea">
          <span className="cc-ship" style={{ left: `${Math.min(92, (x.t / SAIL_SECONDS) * 92)}%` }} aria-hidden="true">
            🚢
          </span>
        </div>
      </>
    );

  const dests = PORTS.filter((p) => p.id !== v.at && v.ports.includes(p.id));
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.voyage / VOYAGES} label={`Docked at ${PORTS[v.at].name} · ${VOYAGES - v.voyage} voyage${VOYAGES - v.voyage === 1 ? '' : 's'} left`} />
      <News note={note} />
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
      {v.offer && (
        <div className="bk-app cc-offer">
          <b>
            Contract offer: {v.offer.qty} crates of {good(v.offer.good).name.toLowerCase()} to {PORTS[v.offer.port].name} by voyage {v.offer.due}, at a fixed {hk(v.offer.price)} each. That is {hk(buyPrice(v, v.offer.good))} here today. Miss it and pay {hk(CONTRACT_PENALTY)}.
          </b>
          <div className="lf-choices">
            <button type="button" className="lf-choice right" onClick={() => sign(true)}>
              Sign (C)
            </button>
            <button type="button" className="lf-choice left" onClick={() => sign(false)}>
              Pass
            </button>
          </div>
        </div>
      )}
      {v.contract && (
        <div className="bk-news info">
          Contract: {v.contract.qty} {good(v.contract.good).name.toLowerCase()} to <b>{PORTS[v.contract.port].name}</b> by voyage {v.contract.due}, at {hk(v.contract.price)} each.
          {canDeliver(v) && (
            <button type="button" className="btn small gold" onClick={handOver}>
              Deliver now (D)
            </button>
          )}
        </div>
      )}
      <div className={cls('cc-market', easy && 'easy')}>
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
        {GOODS.filter((g) => v.goods.includes(g.id)).map((g) => {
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
      <span className="tiny muted cc-hint">{easy && 'Green means you would make money there. '}Each crate you buy nudges the price up, and each one you sell nudges it down. Prices at other ports change while you sail.</span>
      <div className="cc-actions">
        <button type="button" className={cls('btn small', v.insured && 'primary')} onClick={insureNow} disabled={v.insured || !held(v)}>
          {v.insured ? 'Cargo insured' : `Insure this cargo: ${hk(insuranceCost(v))} (I)`}
        </button>
        {dests.map((p, k) => (
          <button key={p.id} type="button" className="btn primary" onClick={() => setSail(p.id)}>
            Sail to {p.name} ({k + 1}){v.fuel > 0 && <span className="tiny"> fuel {hk(fuelCost(v, p.id))}</span>}
          </button>
        ))}
      </div>
    </>
  );
}
