'use client';
/**
 * Trading Floor Frenzy (Fin City Stock Exchange): hold a stock to own it, let go to sell, or park
 * everything in the index fund. News flashes on the big board; the ghost index investor sits on
 * the scoreboard beside you. Model: src/game/sims/tradingFloor.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { DAY_SECONDS, MARGIN, EARNINGS_DAY, FEE, START_MONEY, TICK, TICKS_PER_DAY, buyIndex, buyStock, closeDay, flash, floorScore, ghostWorth, indexLevel, lossCause, newFloor, reportIn, sellAll, takeaway, tick, worth, type FloorState } from '@/game/sims/tradingFloor';
import { activeUnlocks } from './career';
import { Debrief, Meters, News, Progress, book, flash as coins, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
const DAY_NAMES = ['Monday', 'Tuesday: hype day', 'Wednesday'];
const dayName = (v: FloorState, d: number) => (d === EARNINGS_DAY && v.earnings ? 'Wednesday: earnings day' : DAY_NAMES[d]);

export default function TradingFloor(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Floor key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Spark({ hist, up }: { hist: number[]; up: boolean }) {
  const lo = Math.min(...hist), hi = Math.max(...hist);
  const pts = hist.map((p, i) => `${(i / 119) * 100},${hi === lo ? 20 : 38 - ((p - lo) / (hi - lo)) * 36}`).join(' ');
  return (
    <svg className="tf-spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? '#1b9e5a' : '#d0453a'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Floor({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<FloorState>(null as unknown as FloorState);
  const easy = isEntry();
  /** Advanced: borrow to double the next buy. */
  const [borrow, setBorrow] = useState(false);
  const warned = useRef(false);
  if (!s.current) s.current = newFloor(rng, { level: easy ? 'entry' : 'advanced', earnings: activeUnlocks('trading-floor').some((u) => u.name === 'Earnings day') });
  const DAYS = s.current.days;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Tap a stock to buy it, tap again to sell. Or buy the index fund, which owns all three, and sit tight.' : 'Hold a stock to own it, let go to sell. Or put it all in the index fund and sit tight.', tone: 'info' });
  const acc = useRef(0);
  const newsT = useRef(5 + rng.next() * 4);
  const over = useRef(false);
  const held = useRef<number | null>(null);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    if (v.hold.kind === 'index') book('The index fund', worth(v) - v.hold.paid, 'The whole market');
    const sc = floorScore(v);
    const beat = worth(v) > ghostWorth(v);
    onEnd({
      edge: beat,
      score: sc,
      won: sc >= 45,
      icon: beat ? '🏆' : sc >= 45 ? '📈' : '📉',
      title: beat ? `You beat the ghost by ${usd(worth(v) - ghostWorth(v))}` : `The ghost won by ${usd(ghostWorth(v) - worth(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      summary: `${usd(worth(v))} vs the ghost's ${usd(ghostWorth(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    acc.current += dt;
    while (acc.current >= TICK) {
      acc.current -= TICK;
      const due = v.earnings && !v.earnings.done;
      const own = v.hold;
      const calls = v.marginCalls;
      const wasWorth = worth(v);
      tick(v, rng);
      if (v.marginCalls > calls && own.kind === 'stock') {
        held.current = null;
        setBorrow(false);
        book(v.stocks[own.i].name, v.cash - own.paid, 'Margin call');
        setNote({ stamp: 'Margin call', text: `${v.stocks[own.i].name} fell so far that the broker sold your shares to get its loan back.`, tone: 'bad', rows: [{ label: 'You', from: usd(own.paid), to: usd(v.cash), tone: 'bad' }] });
      }
      if (due && v.earnings!.done) {
        if (v.earnings!.held) coins(worth(v) - wasWorth, `${v.stocks[v.earnings!.i].name} reported`);
        else playSfx(v.earnings!.gap > 0 ? 'cash' : 'wrong');
      }
      newsT.current -= TICK;
      if (newsT.current <= 0) {
        newsT.current = 6 + rng.next() * 5;
        const had = worth(v);
        const f = flash(v, rng);
        const mine = v.hold.kind === 'stock' && v.hold.i === f.i;
        if (mine) {
          coins(worth(v) - had, `${v.stocks[f.i].name} news`, true);
          setNote({ stamp: f.good ? 'Good news' : 'Bad news', text: `${f.text}, and you own it. Most of the move happened before anyone could trade.`, tone: f.good ? 'good' : 'bad' });
        } else playSfx(f.good ? 'coin' : 'wrong');
      }
      if (v.tick >= TICKS_PER_DAY) {
        const wasStock = v.hold.kind === 'stock';
        if (v.hold.kind === 'stock') {
          const k = v.stocks[v.hold.i];
          book(k.name, sellAll(v), 'Sold at the bell');
        }
        closeDay(v, rng);
        held.current = null;
        if (v.day >= DAYS) return finishRun();
        playSfx('pop');
        setNote({ stamp: 'Closing bell', rows: [{ label: 'You vs ghost', from: usd(ghostWorth(v)), to: usd(worth(v)), tone: worth(v) >= ghostWorth(v) ? 'good' : 'bad' }], text: `${wasStock ? 'Your stock was sold at the bell. ' : ''}You ${usd(worth(v))}, ghost ${usd(ghostWorth(v))}. ${v.day === 1 ? 'Today one stock is all over social media…' : v.day === EARNINGS_DAY && v.earnings ? `${v.stocks[v.earnings.i].name} reports its results at midday. Hold it through the report, or stay clear?` : ''}`, tone: 'info' });
      }
    }
    refresh();
  }, true);

  const press = (i: number) => {
    if (over.current) return;
    const v = s.current;
    const old = v.hold;
    if (old.kind === 'stock' && old.i === i) return;
    if (old.kind !== 'cash') book(old.kind === 'index' ? 'The index fund' : v.stocks[old.i].name, sellAll(v), 'Sold to switch', true);
    held.current = i;
    buyStock(v, i, !easy && borrow);
    playSfx('click');
    setNote({ stamp: borrow && !easy ? 'Bought on margin' : 'Bought', text: `Everything you have is in ${v.stocks[i].name}${borrow && !easy ? `, and as much again borrowed (${usd(MARGIN.interest)} interest). Gains and losses count double` : ''}.`, tone: 'info' });
    refresh();
  };
  /** Entry: one tap buys, the next one sells. */
  const tap = (i: number) => {
    const v = s.current;
    if (v.hold.kind === 'stock' && v.hold.i === i) {
      held.current = i;
      return release(i);
    }
    const hype = v.day === 1 && i === v.hypeStock && v.stocks[i].price > v.stocks[i].open * 1.1;
    const many = v.trades >= 8 && !warned.current;
    if (many) warned.current = true;
    guard(
      hype
        ? { title: 'Everyone is talking about it', text: `${v.stocks[i].name} is already up ${pct(v.stocks[i].price / v.stocks[i].open - 1)} today with no real news. When the hype stops, it can fall faster than you can sell.` }
        : many && { title: 'The fees are adding up', text: `${v.trades} trades have cost you ${usd(v.fees)} so far. The ghost has paid nothing.` },
      () => press(i),
    );
  };
  const release = (i: number) => {
    if (held.current !== i) return;
    held.current = null;
    const v = s.current;
    if (v.hold.kind !== 'stock') return;
    const pnl = sellAll(v);
    book(v.stocks[i].name, pnl, undefined, Math.abs(pnl) < 250);
    setNote({ stamp: pnl >= 0 ? 'Profit' : 'Loss', text: `Sold ${v.stocks[i].name}: ${pnl >= 0 ? 'made' : 'lost'} ${usd(Math.abs(pnl))} after the ${usd(FEE)} fee and the spread.`, tone: pnl >= 0 ? 'good' : 'bad' });
    refresh();
  };
  const index = () => {
    const v = s.current;
    if (v.hold.kind === 'index') {
      const pnl = sellAll(v);
      book('The index fund', pnl, undefined, true);
      setNote({ stamp: 'Sold', text: `You sold the index fund for ${pnl >= 0 ? 'a profit' : 'a loss'} of ${usd(Math.abs(pnl))}.`, tone: pnl >= 0 ? 'good' : 'bad' });
    } else {
      if (v.hold.kind === 'stock') book(v.stocks[v.hold.i].name, sellAll(v), 'Sold to switch', true);
      held.current = null;
      buyIndex(v);
      playSfx('coin');
      setNote({ stamp: 'Spread out', text: 'Everything is in the index fund: all three stocks at once, one fee.', tone: 'good' });
    }
    refresh();
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 3) {
        if (!e.repeat) (easy ? tap : press)(n - 1);
      } else if (e.key.toLowerCase() === 'i') {
        if (!e.repeat) index();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (!easy && n >= 1 && n <= 3) release(n - 1);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  });

  useNow(() => {
    const c = s.current;
    if (c.hold.kind === 'index') return 'Do nothing. You own all three stocks, like the ghost, and you pay no more fees.';
    if (c.hold.kind === 'stock' && c.day === 1 && c.hold.i === c.hypeStock) return 'Sell this one. It is going up on talk alone, and it can drop in seconds.';
    return 'Buy the index fund and sit tight. By the time you read the news, most of the price move has already happened.';
  });

  const v = s.current;
  const you = worth(v), ghost = ghostWorth(v);
  const meters: MeterSpec[] = [
    { label: 'You', icon: '💼', value: you, fill: you / (START_MONEY * 1.1), text: usd(you), tone: you >= ghost ? 'good' : 'bad', purse: true },
    { label: 'Ghost (index, never trades)', icon: '🐢', value: ghost, fill: ghost / (START_MONEY * 1.1), text: usd(ghost) },
    { label: 'Fees and spreads', icon: '🧾', value: v.fees, fill: v.fees / 300, text: usd(v.fees), tone: v.fees > 120 ? 'bad' : undefined },
    { label: 'Trades', icon: '🔁', value: v.trades, fill: v.trades / 40, text: `${v.trades}` },
  ];
  const left = Math.ceil(((TICKS_PER_DAY - v.tick) * TICK));
  const soon = reportIn(v);
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.tick / TICKS_PER_DAY} label={`Day ${v.day + 1} of ${DAYS} · ${dayName(v, v.day)} · ${left}s to the closing bell`} />
      <div className="tf-board" role="status">
        {v.news.length ? (
          v.news.map((n, k) => (
            <span key={n.t} className={cls('tf-news', n.good ? 'up' : 'down', k === 0 && 'new')}>
              {n.good ? '▲' : '▼'} {n.text}
            </span>
          ))
        ) : (
          <span className="tf-news">Markets open. Index {indexLevel(v).toFixed(1)}</span>
        )}
        {soon !== null && v.earnings && (
          <span className="tf-news report">
            {v.stocks[v.earnings.i].ticker} reports in {Math.ceil(soon)}s
          </span>
        )}
      </div>
      <News note={note} />
      <div className="tf-stocks">
        {v.stocks.map((k, i) => {
          const ch = k.price / k.open - 1;
          const mine = v.hold.kind === 'stock' && v.hold.i === i;
          return (
            <button
              key={k.ticker}
              type="button"
              className={cls('tf-stock', mine && 'held')}
              onClick={easy ? () => tap(i) : undefined}
              onPointerDown={easy ? undefined : (e) => (e.currentTarget.setPointerCapture?.(e.pointerId), press(i))}
              onPointerUp={easy ? undefined : () => release(i)}
              onPointerCancel={easy ? undefined : () => release(i)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="row between">
                <b>
                  <span aria-hidden="true">{k.icon}</span> {k.ticker}
                </b>
                <span className={cls('tf-ch', ch >= 0 ? 'up' : 'down')}>{pct(ch)}</span>
              </span>
              <span className="tiny muted">{k.name}{v.day === 1 && i === v.hypeStock ? ' · trending!' : ''}{soon !== null && v.earnings?.i === i ? ' · reports at midday' : ''}</span>
              <Spark hist={k.hist} up={ch >= 0} />
              <b className="tf-px">${k.price.toFixed(2)}</b>
              <span className="tf-hold">{mine ? (easy ? 'YOU OWN IT: tap to sell' : `HOLDING${v.hold.kind === 'stock' && v.hold.loan ? ' ON MARGIN' : ''}: let go to sell`) : easy ? 'Tap to buy' : `Hold to buy (${i + 1})`}</span>
            </button>
          );
        })}
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
        <button type="button" className={cls('btn', v.hold.kind === 'index' ? 'gold' : '')} onClick={index}>
          {v.hold.kind === 'index' ? 'In the index fund (tap to sell)' : easy ? 'Buy the index fund' : 'Buy the index fund (I)'}
        </button>
        {!easy && (
          <button type="button" className={cls('btn', borrow && 'gold')} aria-pressed={borrow} onClick={() => (playSfx('click'), setBorrow(!borrow))}>
            Borrow to double up: {borrow ? 'on' : 'off'}
          </button>
        )}
      </div>
      <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
        {DAY_SECONDS} seconds a day. Each trade costs {usd(FEE)} plus the spread. Stocks you hold are sold at the closing bell.{!easy && ` On margin, the broker sells you out when less than ${MARGIN.floor * 100}% is your own money.`}
      </p>
    </>
  );
}
