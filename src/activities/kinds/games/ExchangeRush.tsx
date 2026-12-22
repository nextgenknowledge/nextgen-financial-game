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
import { accepts, rivalMargin, WAR_AT, BANK_LOT, EASY_QUOTES, HEDGE_FEE, KIND_TEXT, QUOTES as ALL_QUOTES, QUOTE_SECONDS as DECIDE, bankBuy, bestQuote, hedge, bankSell, bestPossible, dayProfit, drift, finished, gets, lossCause, newRush, newsSoon, profitAt, quote, rushScore, takeaway, traveller, type RushState } from '@/game/sims/exchangeRush';
import { Debrief, Meters, News, Progress, book, call, flash, guard, isEntry, useGameClock, useNow, usePounds, useRuns, type MeterSpec, type Note } from './kit';

export default function ExchangeRush(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Booth key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `${Math.round(v) < 0 ? '-' : ''}£${Math.abs(Math.round(v)).toLocaleString('en-GB')}`;
const eur = (v: number) => `€${Math.round(v).toLocaleString('en-GB')}`;

function Booth({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<RushState>(null as unknown as RushState);
  const easy = isEntry();
  usePounds();
  const QUOTE_SECONDS = easy ? 14 : DECIDE + 1.5;
  const QUOTES = easy ? EASY_QUOTES : ALL_QUOTES;
  if (!s.current) s.current = newRush(rng, { level: easy ? 'entry' : 'advanced', priceWar: activeUnlocks('exchange-rush').length > 0 });
  const TRAVELLERS = s.current.people.length;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Your booth is open. Read what each traveller is like, then choose a price. Too dear and they walk to the other booth.' : 'Your booth is open. Quote each traveller a margin: too high and they cross the hall to the rival, too low and you earn nothing.', tone: 'info' });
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
          <span>Bank fees{v.hedged ? ' and the hedge' : ''}</span>
          <b>-{gbp(v.bankFees + v.hedgeFees)}</b>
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
    if (!easy) drift(v, rng);
    if (finished(v)) return finishRun();
    refresh();
  };

  const give = (m: number | null) => {
    const v = s.current;
    const p = traveller(v);
    if (!p || over.current) return;
    guard(
      m !== null &&
        m > accepts(v, p) &&
        (p.kind === 'savvy'
          ? { title: `${p.name} checks prices`, text: `The other booth gives ${p.side === 'buy' ? eur(gets(v, p, rivalMargin(v, p))) : gbp(gets(v, p, rivalMargin(v, p)))}. You are offering less than that.` }
          : { title: `${p.name} likes the "0%" sign`, text: 'Only your lowest price will win them back from it.' }),
      () => trade(m),
    );
  };
  const trade = (m: number | null) => {
    const v = s.current;
    const p = traveller(v);
    if (!p || over.current) return;
    const best = bestQuote(p, v);
    const could = profitAt(v, p, best);
    const midBefore = v.mid;
    const r = quote(v, m);
    if (r.kind === 'deal') {
      const left = could - r.profit;
      flash(r.profit, p.name, r.profit < 25);
      call({ savvy: 'Travellers who compare', sign: 'Travellers drawn by the sign', hurry: 'Travellers in a hurry' }[p.kind], r.profit);
      if (left > 1) call('Priced too low', -left);
      setNote(left > 1 ? { stamp: 'Too cheap', text: `${p.name} took it, but ${p.kind === 'hurry' ? 'someone in a hurry' : 'they'} would have paid more. You earned ${gbp(r.profit)} and could have had ${gbp(could)}.`, tone: 'info' } : { stamp: 'Deal', text: `${p.name} took it. That was the best price they would accept.`, tone: 'good', rows: [{ label: 'Booth profit', from: gbp(dayProfit(v) - r.profit), to: gbp(dayProfit(v)), tone: 'good' }] });
    } else if (r.kind === 'nostock') {
      playSfx('wrong');
      call('Ran out of euros', -could);
      setNote({ stamp: 'Out of euros', text: `The drawer was too low for ${p.name}, who would have paid you ${gbp(could)}. Buy more from the bank.`, tone: 'bad' });
    } else {
      playSfx('wrong');
      call('Lost to the rival', -could);
      setNote({ stamp: m === null ? 'Too slow' : 'Walked away', text: m === null ? `${p.name} got tired of waiting. That was ${gbp(could)} you could have earned.` : `${p.name} went to the other booth: ${p.kind === 'savvy' ? 'its rate was better than yours' : p.kind === 'sign' ? 'the "0%" sign won' : 'even in a hurry, that was too much'}. A lower price would have earned ${gbp(could)}.`, tone: 'bad' });
    }
    if (v.mid !== midBefore && Math.abs(v.mid / midBefore - 1) > 0.02) {
      if (v.hedged) playSfx('cash');
      else book('Euros in the drawer', v.newsResult, 'The news moved your euros');
      setNote({ stamp: v.hedged ? 'Hedge paid off' : 'Bank of England', rows: [{ label: 'Your drawer', from: gbp(v.eur / midBefore), to: gbp(v.eur / v.mid), tone: v.newsMove > 0 ? 'bad' : 'good' }], text: `The pound ${v.newsMove > 0 ? 'jumps' : 'falls'} ${Math.round(Math.abs(v.newsMove) * 100)}%.${v.hedged ? ` The hedge ${v.newsMove > 0 ? 'paid you back' : 'took back'} ${gbp(Math.abs(v.newsResult))}, so you ended level.` : ` The euros you hold are worth ${v.newsMove > 0 ? 'less' : 'more'} in pounds.`}`, tone: v.hedged || v.newsMove < 0 ? 'good' : 'bad' });
    }
    next();
  };

  const bank = (side: 'buy' | 'sell') => {
    const v = s.current;
    const ok = side === 'buy' ? bankBuy(v) : bankSell(v);
    playSfx(ok ? 'coin' : 'wrong');
    if (ok) setNote({ stamp: side === 'buy' ? 'Restocked' : 'Sold to the bank', text: `The drawer now holds ${eur(v.eur)}. The bank's own margin is 0.3%.`, tone: 'info' });
    if (!ok) setNote({ text: side === 'buy' ? 'Not enough pounds to buy more euros.' : `Fewer than ${eur(BANK_LOT)} in the drawer.`, tone: 'bad' });
    refresh();
  };

  const lock = () => {
    const v = s.current;
    if (!hedge(v)) return;
    flash(-HEDGE_FEE, 'Hedge', true);
    call('The hedge', -HEDGE_FEE);
    setNote({ stamp: 'Hedged', text: `For ${gbp(HEDGE_FEE)}, today's rate is locked on your drawer. Whichever way the pound goes, you neither gain nor lose.`, tone: 'good' });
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
      else if (k === 'h' && newsSoon(s.current)) lock();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    const q = traveller(c);
    if (!q) return 'The last traveller has gone.';
    if (q.side === 'buy' && c.eur < gets(c, q, 0.01)) return 'You do not have enough euros. Buy some from the bank first.';
    return { savvy: `${q.name} compares both booths. Pick the fair price: it still beats the other booth.`, sign: `${q.name} is tempted by the "0%" sign. Only your cheapest price will win.`, hurry: `${q.name} has no time to compare, so the top price works.` }[q.kind];
  });

  const v = s.current;
  const p = traveller(v);
  const meters: MeterSpec[] = [
    { label: 'Pounds', icon: '💷', value: v.gbp, fill: Math.min(1, v.gbp / 5000), text: gbp(v.gbp) },
    { label: 'Euros in drawer', icon: '💶', value: v.eur, fill: Math.min(1, v.eur / 5000), text: eur(v.eur), tone: v.eur < 600 ? 'bad' : newsSoon(v) && v.eur > 2000 ? 'warn' : undefined },
    { label: 'Profit today', icon: '📈', value: dayProfit(v), fill: Math.max(0, Math.min(1, dayProfit(v) / 250)), text: gbp(dayProfit(v)), tone: dayProfit(v) < 0 ? 'bad' : 'good', purse: true },
  ];
  if (!p) return null;
  const midText = `£1 = €${v.mid.toFixed(3)}`;
  return (
    <>
      <Meters items={meters} />
      <Progress value={t.current / QUOTE_SECONDS} label={`Traveller ${v.i + 1} of ${TRAVELLERS} · real rate ${midText}`} />
      <News note={note} />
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
                  {easy ? ['Cheap', 'Fair', 'Dear'][k] : `${Math.round(m * 100)}% margin (${k + 1})`}
                </b>
                <span className="tiny">
                  They get {p.side === 'buy' ? eur(gets(v, p, m)) : gbp(gets(v, p, m))} · you {easy ? 'keep' : 'earn'} {gbp(profitAt(v, p, m))}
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
          <span className="tiny">{easy ? 'It takes a hidden ' + gbp(p.side === 'buy' ? p.amount * rivalMargin(v, p) : (p.amount / v.mid) * rivalMargin(v, p)) : <>(the rate hides {Math.round(rivalMargin(v, p) * 1000) / 10}%)</>}</span>
        </div>
      </div>
      {(!easy || v.eur < 1200) && <div className="xr-bank">
        <button type="button" className="btn small" onClick={() => bank('buy')}>
          Buy {eur(BANK_LOT)} from the bank (B)
        </button>
        <button type="button" className="btn small" onClick={() => bank('sell')}>
          Sell {eur(BANK_LOT)} to the bank (S)
        </button>
        {newsSoon(v) && (
          <button type="button" className={cls('btn small', !v.hedged && 'gold')} disabled={v.hedged} onClick={lock}>
            {v.hedged ? 'Drawer hedged' : `Hedge the drawer for ${gbp(HEDGE_FEE)} (H)`}
          </button>
        )}
      </div>}
    </>
  );
}
