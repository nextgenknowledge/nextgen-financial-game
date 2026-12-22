'use client';
/**
 * Shopkeeper (Corner Shop): each morning order stock and set prices, then open up. Customers buy
 * what's on the shelf; some pay with a note and you pick the right change before they get fed up.
 * Model: src/game/sims/shopkeeper.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { INFLATION, INFLATION_DAY, costOf, CHANGE_SECONDS as CHANGE_FAST, CUSTOMER_SECONDS, DEAL, DEAL_DAY, PRODUCTS, RENT, START_CASH, SUPERMARKET_DAY, WEATHER, changeOptions, rollWeather, closeDay, customersFor, demandFor, giveChange, gbp, lossCause, newShop, orderCost, over, placeOrder, product, profit, refPrice, serve, shopScore, stock, supermarketOpen, takeaway, type Customer, type ProductId, type ShopState } from '@/game/sims/shopkeeper';
import { Debrief, Meters, News, Progress, Light, book, call, flash, guard, isEntry, useGameClock, useNow, usePounds, useRuns, type MeterSpec, type Note } from './kit';

export default function Shopkeeper(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Shop key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

/** Entry's order: too few, about right, or too many for what shoppers want today. */
const orderLight = (s: ShopState, id: ProductId): ['good' | 'warn' | 'bad', string] => {
  const p = product(id);
  const have = s.order[id] + stock(s, id), want = Math.round(demandFor(s, p));
  if (have < want * 0.75) return ['warn', 'You may run out'];
  if (p.life && have > want * 1.35) return ['bad', 'Too many: some will go off'];
  return ['good', 'About right'];
};

type Change = { c: Customer; options: number[]; t: number };

function Shop({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<ShopState>(null as unknown as ShopState);
  const easy = isEntry();
  usePounds(true);
  const CHANGE_SECONDS = easy ? 14 : CHANGE_FAST + 1;
  if (!s.current) {
    s.current = newShop({ level: easy ? 'entry' : 'advanced', inflation: activeUnlocks('shopkeeper').length > 0 });
    if (!easy) rollWeather(s.current, rng);
  }
  const DAYS = s.current.total;
  const dayStart = useRef(0);
  const opening = useRef({ revenue: 0, away: 0 });
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [phase, setPhase] = useState<'morning' | 'open'>('morning');
  const [deal, setDeal] = useState(false);
  const [note, setNote] = useState<Note | null>({ text: easy ? `Your corner shop has ${gbp(START_CASH)} in the till. Order enough stock for today, then open up. Rent is ${gbp(RENT)} a night.` : `Your corner shop, ${gbp(START_CASH)} in the till and ${gbp(RENT)} rent due every night. Check the forecast, order stock and set your prices.`, tone: 'info' });
  const queue = useRef<Customer[]>([]);
  const served = useRef(0);
  const change = useRef<Change | null>(null);
  const clock = useRef(0);
  const done = useRef(false);

  const finishRun = () => {
    if (done.current) return;
    done.current = true;
    const v = s.current;
    const score = shopScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: v.broke ? '💸' : score >= 70 ? '🏆' : '🏪',
      title: v.broke ? `Closed on day ${v.day - 1}: no money for the rent` : `${DAYS} days of trading: profit ${gbp(profit(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Takings</span>
          <b>{gbp(v.revenue)}</b>
          <span>Stock bought</span>
          <b>-{gbp(v.stockCost)}</b>
          <span>Rent</span>
          <b>-{gbp(v.rentPaid)}</b>
          <span>Out-of-date stock binned</span>
          <b className={v.waste ? 'bad' : undefined}>{gbp(v.waste)}</b>
          <span>Change given right</span>
          <b>
            {v.changeRight} of {v.changeRight + v.changeWrong}
          </b>
        </div>
      ),
      summary: `Profit ${gbp(profit(v))} over ${DAYS} days.`,
    });
  };

  const open = () => {
    const v = s.current;
    if (phase !== 'morning' || done.current) return;
    const over = PRODUCTS.find((p) => orderLight(v, p.id)[0] === 'bad');
    guard(
      deal
        ? { title: 'Can you sell 60 milk?', text: `About ${Math.round(demandFor(v, product('milk')))} shoppers want milk today, and it goes off after 2 days. Most of the deal would end up in the bin.` }
        : over && { title: `That is a lot of ${over.name.toLowerCase()}`, text: `About ${Math.round(demandFor(v, over))} shoppers want it today, and you would have ${v.order[over.id] + stock(v, over.id)}. What goes off is money in the bin.` },
      start,
    );
  };
  const start = () => {
    const v = s.current;
    const paidOut = v.cash;
    if (!placeOrder(v, deal)) {
      playSfx('wrong');
      setNote({ stamp: 'Too much', text: `That order costs more than the ${gbp(v.cash)} in the till.`, tone: 'bad' });
      return;
    }
    flash(v.cash - paidOut, 'Stock', true);
    opening.current = { revenue: v.revenue, away: v.turnedAway };
    queue.current = customersFor(v, rng);
    served.current = 0;
    clock.current = 0;
    setDeal(false);
    setPhase('open');
    setNote(!easy && v.weather !== v.forecast ? { stamp: 'Forecast wrong', text: `It turned out ${WEATHER[v.weather].name.toLowerCase()}, so today's shoppers will want different things.`, tone: 'bad' } : null);
  };

  const endDay = () => {
    const v = s.current;
    const before = v.waste;
    const worthAtOpen = dayStart.current;
    const binned = Object.fromEntries(PRODUCTS.map((p) => [p.id, stock(v, p.id)]));
    // What you sold, less what it cost you
    const lostSales = v.turnedAway - opening.current.away;
    closeDay(v);
    const d = v.days[v.days.length - 1];
    book(`Day ${d.day}`, profit(v) - worthAtOpen, 'Profit today');
    dayStart.current = profit(v);
    if (v.waste > before) call('Stock in the bin', before - v.waste);
    if (over(v)) return finishRun();
    if (!easy) rollWeather(v, rng);
    const gone = PRODUCTS.filter((p) => stock(v, p.id) < binned[p.id]).map((p) => `${binned[p.id] - stock(v, p.id)} ${p.name.toLowerCase()}`);
    setNote({
      stamp: v.waste > before ? 'Stock binned' : lostSales > 8 ? 'Sold out' : 'Good day',
      text: `Day ${d.day}: took ${gbp(v.revenue - opening.current.revenue)}, and paid ${gbp(RENT)} rent.${lostSales > 8 ? ` ${lostSales} more items would have sold if you had stocked them.` : ''}${gone.length ? ` Out of date and binned: ${gone.join(', ')} (${gbp(v.waste - before)}).` : ''}${v.day === v.rival ? ' A big supermarket just opened down the road, with lower prices.' : ''}${v.inflation && v.day === INFLATION_DAY ? ` Your supplier has put every price up ${INFLATION * 100}%.` : ''}`,
      tone: v.waste > before ? 'bad' : lostSales > 8 ? 'info' : 'good',
    });
    for (const p of PRODUCTS) v.order[p.id] = Math.max(0, Math.round(demandFor(v, p)) - stock(v, p.id));
    setPhase('morning');
    refresh();
  };

  useGameClock((dt) => {
    if (done.current || phase !== 'open') return;
    const v = s.current;
    const ch = change.current;
    if (ch) {
      ch.t += dt;
      if (ch.t >= CHANGE_SECONDS) pick(null);
      else if (Math.floor((ch.t - dt) * 4) !== Math.floor(ch.t * 4)) refresh();
      return;
    }
    clock.current += dt;
    if (clock.current < CUSTOMER_SECONDS) return;
    clock.current = 0;
    const c = queue.current[served.current];
    if (!c) return endDay();
    served.current++;
    const paid = serve(v, c);
    if (paid > 0) flash(paid, undefined, true);
    if (c.note && paid > 0 && c.note > paid) change.current = { c, options: changeOptions(paid, c.note, rng), t: 0 };
    if (easy && change.current) {
      // Three answers, not four
      const right = Math.round((c.note! - paid) * 100) / 100;
      const o = change.current.options;
      o.splice(o.findIndex((x) => x !== right), 1);
    }
    refresh();
  }, true);

  const pick = (given: number | null) => {
    const ch = change.current;
    if (!ch) return;
    const r = giveChange(s.current, ch.c.total, ch.c.note!, given);
    const right = Math.round((ch.c.note! - ch.c.total) * 100) / 100;
    change.current = null;
    if (r === 'right') playSfx('cash');
    else if (r === 'over') book('Too much change', right - given!, 'Out of your till');
    else playSfx('wrong');
    setNote(
      r === 'right'
        ? { stamp: 'Right change', text: `${gbp(right)}. Happy customers come back.`, tone: 'good' }
        : r === 'over'
          ? { stamp: 'Too much', text: `The change was ${gbp(right)}; ${gbp(given! - right)} walked out of your till.`, tone: 'bad' }
          : r === 'under'
            ? { stamp: 'Short-changed', text: `They were owed ${gbp(right)} and won't be back so often.`, tone: 'bad' }
            : { stamp: 'Too slow', text: `The customer got fed up waiting for ${gbp(right)}.`, tone: 'bad' },
    );
    refresh();
  };

  const setOrder = (id: ProductId, d: number) => {
    s.current.order[id] = Math.max(0, Math.min(80, s.current.order[id] + d));
    refresh();
  };
  const setPrice = (id: ProductId, d: number) => {
    s.current.price[id] = Math.max(0.1, Math.round((s.current.price[id] + d) * 100) / 100);
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const ch = change.current;
      const n = Number(e.key);
      if (ch && n >= 1 && n <= 4) pick(ch.options[n - 1]);
      else if (!ch && phase === 'morning' && e.key === 'Enter') open();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    const ch = change.current;
    if (ch) return `Count up from ${gbp(ch.c.total)} to ${gbp(ch.c.note!)}. The gap is ${gbp(ch.c.note! - ch.c.total)}.`;
    if (phase === 'open') return 'Wait for a customer who pays with a note, then give the right change.';
    if (deal) return 'Untick the milk deal. You cannot sell 60 before it goes off.';
    const off = PRODUCTS.find((p) => orderLight(c, p.id)[0] !== 'good');
    if (off) return `Change your ${off.name.toLowerCase()} order to about ${Math.max(0, Math.round(demandFor(c, off)) - stock(c, off.id))}.`;
    return 'Your order looks right. Open the shop.';
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Till', icon: '💷', value: v.cash, fill: Math.min(1, v.cash / 120), text: gbp(v.cash), tone: v.cash < RENT * 2 ? 'bad' : undefined, purse: true },
    { label: 'Profit', icon: '📈', value: profit(v), fill: Math.max(0, Math.min(1, profit(v) / 60)), text: gbp(profit(v)), tone: profit(v) < 0 ? 'bad' : 'good' },
    { label: 'Goodwill', icon: '⭐', value: v.rep, fill: v.rep / 1.15, text: `${Math.round(v.rep * 100)}%`, tone: v.rep < 0.9 ? 'warn' : undefined },
    { label: 'Binned', icon: '🗑', value: v.waste, fill: Math.min(1, v.waste / 20), text: gbp(v.waste), tone: v.waste ? 'bad' : undefined },
  ];
  const shelfRows = PRODUCTS.map((p) => {
    const goesOff = p.life ? v.shelf[p.id].filter((b) => v.day - b.day + 1 >= p.life).reduce((t, b) => t + b.qty, 0) : 0;
    return { p, n: stock(v, p.id), goesOff };
  });

  if (phase === 'morning') {
    const cost = orderCost(v) + (deal ? DEAL.qty * DEAL.each : 0);
    return (
      <>
        <Meters items={meters} />
        <Progress value={(v.day - 1) / DAYS} label={`Morning of day ${v.day} of ${DAYS}${supermarketOpen(v) ? ' · supermarket open down the road' : ''}`} />
        <News note={note} />
        {!easy && (
          <div className="bk-news info">
            Forecast: {WEATHER[v.forecast].icon} <b>{WEATHER[v.forecast].name}</b>. {v.forecast === 'normal' ? 'A usual day.' : v.forecast === 'sun' ? 'Snacks sell more, bread sells less.' : 'Fewer shoppers for everything.'} Forecasts are right about 3 days in 4.
          </div>
        )}
        <div className="sk-morning">
          {shelfRows.map(({ p, n, goesOff }) => (
            <div key={p.id} className="bk-app sk-prod">
              <b>
                <span aria-hidden="true">{p.icon}</span> {p.name}
              </b>
              <span className="tiny muted">
                Costs you {gbp(costOf(v, p))} · {p.life ? `goes off after ${p.life} day${p.life > 1 ? 's' : ''}` : 'keeps'} · {supermarketOpen(v) ? 'supermarket' : 'usual'} price {gbp(refPrice(v, p))}
              </span>
              <span className="small">
                On the shelf: <b>{n}</b>
                {goesOff ? <span className="sk-warn"> ({goesOff} go off tonight)</span> : null}
              </span>
              <div className="sk-step">
                <span className="small">Order</span>
                {!easy && <button type="button" className="btn small" onClick={() => setOrder(p.id, -5)}>
                  -5
                </button>}
                <button type="button" className="btn small" onClick={() => setOrder(p.id, easy ? -3 : -1)}>
                  {easy ? '-3' : '-1'}
                </button>
                <b>{v.order[p.id]}</b>
                <button type="button" className="btn small" onClick={() => setOrder(p.id, easy ? 3 : 1)}>
                  {easy ? '+3' : '+1'}
                </button>
                {!easy && <button type="button" className="btn small" onClick={() => setOrder(p.id, 5)}>
                  +5
                </button>}
              </div>
              {easy && <Light tone={orderLight(v, p.id)[0]} text={orderLight(v, p.id)[1]} />}
              <div className="sk-step">
                <span className="small">Price</span>
                <button type="button" className="btn small" onClick={() => setPrice(p.id, -0.1)}>
                  -10p
                </button>
                <b>{gbp(v.price[p.id])}</b>
                <button type="button" className="btn small" onClick={() => setPrice(p.id, 0.1)}>
                  +10p
                </button>
              </div>
              <span className="tiny muted">{easy ? `About ${Math.round(demandFor(v, p))} shoppers want it at this price.` : `Expect ${Math.round(demandFor(v, p) * 0.85)} to ${Math.round(demandFor(v, p) * 1.15)} sales · gross margin ${Math.round((1 - costOf(v, p) / v.price[p.id]) * 100)}%`}</span>
            </div>
          ))}
        </div>
        {v.day === DEAL_DAY && (
          <label className={cls('bk-app sk-deal', deal && 'on')}>
            <input type="checkbox" checked={deal} onChange={(e) => setDeal(e.target.checked)} />
            <span>
              <b>Supplier deal:</b> {DEAL.qty} milk at {gbp(DEAL.each)} each, half price! ({gbp(DEAL.qty * DEAL.each)})
            </span>
          </label>
        )}
        <button type="button" className="btn primary sk-open" onClick={open}>
          Pay {gbp(cost)} for stock and open the shop (Enter)
        </button>
      </>
    );
  }

  const ch = change.current;
  const q = queue.current;
  return (
    <>
      <Meters items={meters} />
      <Progress value={served.current / Math.max(1, q.length)} label={`Day ${v.day} of ${DAYS} · customer ${served.current} of ${q.length}`} />
      <News note={note} />
      <div className="sk-shelf">
        {shelfRows.map(({ p, n }) => (
          <span key={p.id} className={cls('sk-slot', !n && 'empty')}>
            <span aria-hidden="true">{p.icon}</span> {n} <span className="tiny muted">at {gbp(v.price[p.id])}</span>
          </span>
        ))}
      </div>
      {ch ? (
        <div className="bk-app sk-change">
          <Progress value={ch.t / CHANGE_SECONDS} label="The customer is waiting…" />
          <b>
            {ch.c.items.map((it) => `${it.qty} ${product(it.id).name.toLowerCase()}`).join(' and ')} come to {gbp(ch.c.total)}. They pay with a {gbp(ch.c.note!).replace('.00', '')} note.
          </b>
          <span className="small">How much change?</span>
          <div className="sk-opts">
            {ch.options.map((o, k) => (
              <button key={k} type="button" className="lf-choice right" onClick={() => pick(o)}>
                {gbp(o)} ({k + 1})
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="sk-queue">
          {q.slice(served.current, served.current + 8).map((c, k) => (
            <span key={served.current + k} className="sk-cust" aria-hidden="true">
              {c.items.map((it) => product(it.id).icon).join('')}
            </span>
          ))}
          {served.current >= q.length && <span className="small muted">Closing up…</span>}
        </div>
      )}
    </>
  );
}
