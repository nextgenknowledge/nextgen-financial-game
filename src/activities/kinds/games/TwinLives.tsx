'use client';
/**
 * Twin Lives (Rent vs Buy Office): two twins side by side for fifteen years. Years tick by on
 * their own; when life throws a choice at one twin, their side lights up and waits for you.
 * Model: src/game/sims/twinLives.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CALLS, WHY, YEARS, YEAR_SECONDS as YEAR_FAST, advanceYear, effect, answer, cardsFor, finished, lossCause, makeMarket, netWorth, newTwins, takeaway, twinScore, wisePlay, type Card, type Twin, type TwinState } from '@/game/sims/twinLives';
import { Debrief, Meters, News, Progress, call, flash, guard, isEntry, useGameClock, useNow, usePounds, useRuns, type MeterSpec, type Note } from './kit';

export default function TwinLives(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Lives key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `${v < 0 ? '-' : ''}£${Math.round(Math.abs(v)).toLocaleString('en-GB')}`;
const k = (v: number) => `${v < 0 ? '-' : ''}£${Math.round(Math.abs(v) / 1000)}K`;

function Lives({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<TwinState>(null as unknown as TwinState);
  const easy = isEntry();
  usePounds();
  const YEAR_SECONDS = YEAR_FAST - 2;
  if (!s.current) s.current = newTwins(makeMarket(rng), easy ? 'entry' : 'advanced');
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const queue = useRef<Card[]>(cardsFor(s.current));
  const hist = useRef<{ r: number; b: number }[]>([{ r: netWorth(s.current.renter), b: netWorth(s.current.buyer) }]);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Two twins, the same job, the same £35,000. One rents and invests. The other buys a home. Choose for both of them.' : 'Same job, same £35,000 of savings. One twin rents and invests the difference; the other buys a £250,000 flat. Steer both lives for fifteen years.', tone: 'info' });
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const w = wisePlay(v.market, v.level);
    const score = twinScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🏠' : '💸',
      title: `Year ${YEARS}: renter ${gbp(netWorth(v.renter))}, buyer ${gbp(netWorth(v.buyer))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Renting twin (wisest path {k(netWorth(w.renter))})</span>
          <b>{gbp(netWorth(v.renter))}</b>
          <span>Buying twin (wisest path {k(netWorth(w.buyer))})</span>
          <b>{gbp(netWorth(v.buyer))}</b>
          <span>Wise choices</span>
          <b>
            {v.wise} of {v.wise + v.unwise}
          </b>
        </div>
      ),
      summary: `Renter ${k(netWorth(v.renter))}, buyer ${k(netWorth(v.buyer))}.`,
    });
  };

  useGameClock((dt) => {
    if (over.current || queue.current.length) return;
    const v = s.current;
    t.current += dt;
    if (t.current >= YEAR_SECONDS) {
      t.current = 0;
      const was = { r: netWorth(v.renter), b: netWorth(v.buyer) };
      const rate = v.buyer.rate;
      advanceYear(v);
      const now = { r: netWorth(v.renter), b: netWorth(v.buyer) };
      const moved = now.r + now.b - was.r - was.b;
      flash(moved, `Year ${v.year - 1}, both twins`, moved > -10_000);
      hist.current.push({ r: netWorth(v.renter), b: netWorth(v.buyer) });
      if (finished(v)) return finishRun();
      const y = v.year - 1;
      if (y === 3) setNote({ stamp: 'House prices fall', text: 'Homes lost 15% this year.', tone: 'bad', rows: [{ label: 'Buying twin', from: k(was.b), to: k(now.b), tone: now.b < was.b ? 'bad' : 'good' }] });
      else if (y === 8) setNote({ stamp: 'Market crash', text: 'The stock market fell 25% this year.', tone: 'bad', rows: [{ label: 'Renting twin', from: k(was.r), to: k(now.r), tone: now.r < was.r ? 'bad' : 'good' }] });
      else if (y === 9 && v.renter.inStocks) setNote({ stamp: 'Rebound', text: 'Stocks jumped 22%, and the renting twin was still invested to catch it.', tone: 'good', rows: [{ label: 'Renting twin', from: k(was.r), to: k(now.r), tone: 'good' }] });
      else if (y === 9) setNote({ stamp: 'Missed the rebound', text: 'Stocks jumped 22% this year, but the renting twin had sold.', tone: 'bad' });
      else if (v.buyer.owns && v.buyer.rate > rate) setNote({ stamp: 'Rates jump', text: `The floating mortgage went from ${(rate * 100).toFixed(1)}% to ${(v.buyer.rate * 100).toFixed(1)}%.`, tone: 'bad' });
      else if (!easy && y === 7 && v.market.rateJump && v.buyer.owns && v.buyer.fixed) setNote({ stamp: 'Rates jump', text: 'Floating mortgages now cost 7.2%. The buying twin fixed at 5.2%.', tone: 'good' });
      queue.current = cardsFor(v);
      if (queue.current.length) playSfx('pop');
      refresh();
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  const choose = (pick: 0 | 1) => {
    const c = queue.current[0];
    if (!c || over.current) return;
    guard(!c.choices[pick].wise && { title: 'Think about that one', text: WHY[c.id] }, () => settle(c, pick));
  };
  const settle = (c: Card, pick: 0 | 1) => {
    if (queue.current[0] !== c || over.current) return;
    const v = s.current;
    const who = c.who === 'renter' ? v.renter : v.buyer;
    const was = netWorth(who);
    call(CALLS[c.id][pick], effect(v, c, pick));
    answer(v, c, pick);
    const now = netWorth(who);
    // The mortgage bet isn't right or wrong until rates move
    const open = c.id === 'fix';
    const ok = c.choices[pick].wise;
    if (now < was - 1) flash(now - was, c.choices[pick].label, was - now < 5000);
    else playSfx(open ? 'pop' : ok ? 'coin' : 'wrong');
    setNote({ stamp: open ? 'Locked in' : ok ? 'Good call' : 'Costly', text: WHY[c.id], tone: open ? 'info' : ok ? 'good' : 'bad', rows: now < was - 1 ? [{ label: c.who === 'renter' ? 'Renting twin' : 'Buying twin', from: gbp(was), to: gbp(now), tone: 'bad' }] : undefined });
    queue.current = queue.current.slice(1);
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!queue.current.length) return;
      if (e.key === '1' || e.key === 'ArrowLeft') choose(0);
      else if (e.key === '2' || e.key === 'ArrowRight') choose(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const q = queue.current[0];
    if (!q) return 'Nothing to do. Watch the two twins and wait for the next choice.';
    return `Pick "${q.choices[q.choices[0].wise ? 0 : 1].label}". ${WHY[q.id]}`;
  });

  const v = s.current;
  const c = queue.current[0];
  const meters: MeterSpec[] = [
    { label: 'Renting twin', icon: '🏢', value: netWorth(v.renter), fill: Math.max(0, Math.min(1, netWorth(v.renter) / 400_000)), text: gbp(netWorth(v.renter)), purse: true },
    { label: 'Buying twin', icon: '🏠', value: netWorth(v.buyer), fill: Math.max(0, Math.min(1, netWorth(v.buyer) / 400_000)), text: gbp(netWorth(v.buyer)) },
  ];
  const max = Math.max(1, ...hist.current.flatMap((h) => [h.r, h.b]));
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.year - 1 + (queue.current.length ? 0 : t.current / YEAR_SECONDS)) / YEARS} label={c ? `Year ${v.year}: a decision` : `Year ${v.year} of ${YEARS}`} />
      <News note={note} />
      <div className="tl-split">
        <Side title="Renting twin" icon="🏢" t={v.renter} card={c?.who === 'renter' ? c : null} onPick={choose} dim={!!c && c.who !== 'renter'} />
        <Side title="Buying twin" icon="🏠" t={v.buyer} card={c?.who === 'buyer' ? c : null} onPick={choose} dim={!!c && c.who !== 'buyer'} />
      </div>
      <div className="tl-key small" aria-hidden="true">
        <span className="r">Renting twin</span>
        <span className="b">Buying twin</span>
        <span className="muted">What each owns, year by year</span>
      </div>
      <div className="tl-chart" aria-label="Net worth each year">
        {Array.from({ length: YEARS + 1 }, (_, y) => {
          const h = hist.current[y];
          return (
            <span key={y} className="tl-year">
              <span className="tl-bar r" style={{ height: h ? `${Math.max(2, (h.r / max) * 100)}%` : 0 }} />
              <span className="tl-bar b" style={{ height: h ? `${Math.max(2, (h.b / max) * 100)}%` : 0 }} />
            </span>
          );
        })}
      </div>
    </>
  );
}

function Side({ title, icon, t, card, onPick, dim }: { title: string; icon: string; t: Twin; card: Card | null; onPick: (k: 0 | 1) => void; dim: boolean }) {
  return (
    <div className={cls('bk-app tl-side', card && 'asking', dim && 'dim')}>
      <b>
        <span aria-hidden="true">{icon}</span> {title}
      </b>
      {t.owns ? (
        <>
          <span className="small">
            Flat worth <b>{gbp(t.value)}</b>
          </span>
          <span className="small">
            Mortgage left <b>{gbp(t.balance)}</b> at {(t.rate * 100).toFixed(1)}%{t.fixed ? ' fixed' : ''}{t.interestOnly ? ', interest-only' : ''}
          </span>
          <span className="small">
            Savings <b>{gbp(t.pot)}</b>
          </span>
        </>
      ) : (
        <>
          {title.startsWith('Buying') && <span className="small tl-debt">Sold the flat, now renting</span>}
          <span className="small">
            Rent <b>{gbp(t.rent / 12)}</b> a month
          </span>
          <span className="small">
            Invested <b>{gbp(t.pot)}</b>
            {!t.inStocks || t.outYears ? ' (in cash)' : t.fee ? ' (managed fund)' : ''}
          </span>
        </>
      )}
      {t.debt > 1 && (
        <span className="small tl-debt">
          Debt <b>{gbp(t.debt)}</b>
        </span>
      )}
      {card && (
        <div className="tl-card">
          <span>{card.text}</span>
          <div className="lf-choices">
            {card.choices.map((ch, k) => (
              <button key={k} type="button" className={cls('lf-choice', k ? 'left' : 'right')} onClick={() => onPick(k as 0 | 1)}>
                {ch.label} ({k + 1})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
