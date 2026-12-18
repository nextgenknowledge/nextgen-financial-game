'use client';
/**
 * Exchange Booth Rush (Currency Exchange): travellers step up one at a time; quote a margin before
 * they wander over to the "0% commission" booth. Keep euros in the drawer and watch the news.
 * Model: src/game/sims/exchangeRush.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { rivalMargin, WAR_AT, BANK_LOT, KIND_TEXT, QUOTES, QUOTE_SECONDS, RIVAL_MARGIN, TRAVELLERS, bankBuy, bankSell, bestPossible, dayProfit, drift, finished, gets, lossCause, newRush, newsSoon, profitAt, quote, rushScore, takeaway, traveller, type RushState } from '@/game/sims/exchangeRush';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function ExchangeRush(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Booth key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `£${Math.round(v).toLocaleString('en-GB')}`;
const eur = (v: number) => `€${Math.round(v).toLocaleString('en-GB')}`;

function Booth({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<RushState>(newRush(rng, { priceWar: activeUnlocks('exchange-rush').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'Your booth is open. Quote each traveller a margin: too high and they cross the hall to the rival, too low and you earn nothing.', tone: 'info' });
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = rushScore(v);
    const p = dayProfit(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '💱' : '💸',
      title: `Booth closed: ${p >= 0 ? 'made' : 'lost'} ${gbp(Math.abs(p))} (best possible about ${gbp(bestPossible(v))})`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Margin earned</span>
          <b>{gbp(v.earned)}</b>
          <span>Exchange-rate moves on your euros</span>
          <b className={v.fxResult < 0 ? 'bad' : undefined}>{v.fxResult < 0 ? '-' : '+'}{gbp(Math.abs(v.fxResult))}</b>
          <span>Bank fees</span>
          <b>-{gbp(v.bankFees)}</b>
          <span>Travellers served</span>
          <b>
            {v.served} of {TRAVELLERS}
          </b>
        </div>
      ),
      summary: `Booth profit ${gbp(p)}.`,
    });
  };

  const next = () => {
    const v = s.current;
    t.current = 0;
    drift(v, rng);
    if (finished(v)) return finishRun();
    refresh();
  };

  const give = (m: number | null) => {
    const v = s.current;
    const p = traveller(v);
    if (!p || over.current) return;
    const midBefore = v.mid;
    const r = quote(v, m);
    if (r.kind === 'deal') {
      playSfx('cash');
      setNote({ text: `${p.name} took it: you earned ${gbp(r.profit)}.`, tone: 'good' });
    } else if (r.kind === 'nostock') {
      playSfx('wrong');
      setNote({ text: `Not enough euros in the drawer for ${p.name}! Buy some from the bank.`, tone: 'bad' });
    } else {
      playSfx('wrong');
      setNote({ text: m === null ? `${p.name} got tired of waiting and went to the rival booth.` : `${p.name} went to the rival booth instead.`, tone: 'bad' });
    }
    if (v.mid !== midBefore && Math.abs(v.mid / midBefore - 1) > 0.02) {
      playSfx('pop');
      setNote({ text: `News: the Bank of England surprises markets. The pound ${v.newsMove > 0 ? 'jumps' : 'falls'} ${Math.round(Math.abs(v.newsMove) * 100)}%: €1 is now worth ${Math.round(100 / v.mid)}p.`, tone: v.newsMove > 0 ? 'bad' : 'good' });
    }
    next();
  };

  const bank = (side: 'buy' | 'sell') => {
    const v = s.current;
    const ok = side === 'buy' ? bankBuy(v) : bankSell(v);
    playSfx(ok ? 'coin' : 'wrong');
    if (!ok) setNote({ text: side === 'buy' ? 'Not enough pounds to buy more euros.' : `Fewer than ${eur(BANK_LOT)} in the drawer.`, tone: 'bad' });
    refresh();
  };

  useGameClock((dt) => {
    if (over.current) return;
    t.current += dt;
    if (t.current >= QUOTE_SECONDS) give(null);
    else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const n = Number(e.key);
      const k = e.key.toLowerCase();
      if (n >= 1 && n <= QUOTES.length) give(QUOTES[n - 1]);
      else if (k === 'b') bank('buy');
      else if (k === 's') bank('sell');
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const p = traveller(v);
  const meters: MeterSpec[] = [
    { label: 'Pounds', icon: '💷', value: v.gbp, fill: Math.min(1, v.gbp / 5000), text: gbp(v.gbp) },
    { label: 'Euros in drawer', icon: '💶', value: v.eur, fill: Math.min(1, v.eur / 5000), text: eur(v.eur), tone: v.eur < 600 ? 'bad' : newsSoon(v) && v.eur > 2000 ? 'warn' : undefined },
    { label: 'Profit today', icon: '📈', value: dayProfit(v), fill: Math.max(0, Math.min(1, dayProfit(v) / 250)), text: gbp(dayProfit(v)), tone: dayProfit(v) < 0 ? 'bad' : 'good' },
  ];
  if (!p) return null;
  const midText = `£1 = €${v.mid.toFixed(3)}`;
  return (
    <>
      <Meters items={meters} />
      <Progress value={t.current / QUOTE_SECONDS} label={`Traveller ${v.i + 1} of ${TRAVELLERS} · real rate ${midText}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {v.priceWar && v.i >= WAR_AT && v.i < WAR_AT + 3 && <div className="bk-news bad">Price war: the booth across the hall just cut its hidden margin to 4.5%. Savvy travellers will compare.</div>}
      {newsSoon(v) && <div className="bk-news bad">Breaking: a Bank of England announcement is due any minute. The pound could move sharply.</div>}
      <div className="xr-hall">
        <div className="bk-app xr-person">
          <b className="gk-db-title">{p.name}</b>
          <span className="small muted">{KIND_TEXT[p.kind]}</span>
          <span>
            Wants to change <b>{p.side === 'buy' ? `${gbp(p.amount)} into euros` : `${eur(p.amount)} into pounds`}</b>
          </span>
          <div className="xr-quotes">
            {QUOTES.map((m, k) => (
              <button key={m} type="button" className="lf-choice right" onClick={() => give(m)}>
                <b>
                  {Math.round(m * 100)}% margin ({k + 1})
                </b>
                <span className="tiny">
                  They get {p.side === 'buy' ? eur(gets(v, p, m)) : gbp(gets(v, p, m))} · you earn {gbp(profitAt(v, p, m))}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="xr-rival">
          <b>RIVAL BOOTH</b>
          <span className="xr-sign">0% COMMISSION!</span>
          <span className="small">
            Gives {p.side === 'buy' ? eur(gets(v, p, rivalMargin(v, p))) : gbp(gets(v, p, rivalMargin(v, p)))}
          </span>
          <span className="tiny">(the rate hides {Math.round(rivalMargin(v, p) * 1000) / 10}%)</span>
        </div>
      </div>
      <div className="xr-bank">
        <button type="button" className="btn small" onClick={() => bank('buy')}>
          Buy {eur(BANK_LOT)} from the bank (B)
        </button>
        <button type="button" className="btn small" onClick={() => bank('sell')}>
          Sell {eur(BANK_LOT)} to the bank (S)
        </button>
      </div>
    </>
  );
}
