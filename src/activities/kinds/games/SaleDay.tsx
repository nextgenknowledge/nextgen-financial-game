'use client';
/**
 * Sale Day Mayhem (Grand Department Store): deal cards fly past every few seconds. Buy now, pay
 * later or skip; then say yes or no to the add-ons at the till. Model: src/game/sims/saleDay.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BUDGET, CARD_SECONDS as DECIDE, STORE_CARD_APR, WISHES, real, storeCardInterest, answerTill, buyNow, card, cardsOver, discount, lossCause, newSale, openTill, payLater, saleScore, settle, skip, takeaway, tillOffer, tillOver, type SaleState } from '@/game/sims/saleDay';
import { Debrief, Meters, News, Progress, book, call, guard, isEntry, useGameClock, useNow, usePounds, useRuns, type MeterSpec, type Note } from './kit';

export default function SaleDay(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Sale key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `£${Math.round(v)}`;

function Sale({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<SaleState>(null as unknown as SaleState);
  const easy = isEntry();
  usePounds();
  const CARD_SECONDS = easy ? 15 : DECIDE;
  if (!s.current) s.current = newSale(rng, easy ? 'entry' : 'advanced');
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: `You came for the four things on your list, with ${gbp(BUDGET)} to spend. ${easy ? 'Compare each "now" price with the usual price on your list.' : 'Read the small print: codes and delivery change the real price.'}`, tone: 'info' });
  const t = useRef(0);
  const over = useRef(false);
  const fakeClock = useRef(rng.int(300, 900));

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const b = settle(v);
    if (b.missing) call('List items you missed', -Math.round(b.missing * 0.3));
    if (b.lateFees) call('Pay-later late fees', -b.lateFees);
    const score = saleScore(b);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🛍' : '💸',
      title: b.saved >= 0 ? `Real saving: ${gbp(b.saved)} of a possible ${gbp(b.best)}` : `You paid ${gbp(-b.saved)} more than the usual prices`,
      cause: lossCause(v, b),
      takeaway: takeaway(v, b),
      extra: (
        <div className="sd-bill">
          <span>List items</span>
          <b>{gbp(b.listPaid)}</b>
          {b.missing > 0 && (
            <>
              <span>Missed, bought later at full price</span>
              <b>{gbp(b.missing)}</b>
            </>
          )}
          {b.extras > 0 && (
            <>
              <span>Things not on your list</span>
              <b className="bad">{gbp(b.extras)}</b>
            </>
          )}
          {b.addons > 0 && (
            <>
              <span>Till add-ons</span>
              <b className="bad">{gbp(b.addons)}</b>
            </>
          )}
          {b.lateFees > 0 && (
            <>
              <span>Pay-later late fees</span>
              <b className="bad">{gbp(b.lateFees)}</b>
            </>
          )}
          {b.cardSaving > 0 && (
            <>
              <span>Store card: 10% off, then interest</span>
              <b className="bad">
                -{gbp(b.cardSaving)} +{gbp(b.cardInterest)}
              </b>
            </>
          )}
          <span>Total against {gbp(b.usualTotal)} usual</span>
          <b>{gbp(b.total)}</b>
        </div>
      ),
      summary: `Saved ${gbp(b.saved)} of ${gbp(b.best)} possible.`,
    });
  };

  const advance = () => {
    const v = s.current;
    t.current = 0;
    fakeClock.current = rng.int(300, 900);
    if (cardsOver(v) && !v.till.length) {
      openTill(v);
      setNote({ text: 'At the till. The assistant has a few offers for you…', tone: 'info' });
      playSfx('pop');
    }
    refresh();
  };

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    t.current += dt;
    if (!cardsOver(v)) fakeClock.current = Math.max(1, fakeClock.current - dt * 7);
    if (t.current >= CARD_SECONDS) {
      if (!cardsOver(v)) skip(v), advance();
      else if (!tillOver(v)) answerTill(v, false), t.current = 0, tillOver(v) ? finishRun() : refresh();
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  const act = (how: 'buy' | 'later' | 'skip') => {
    const v = s.current;
    const c = card(v);
    // Ignore a tap that lands just as the next card slides in
    if (!c || over.current || t.current < 0.3) return;
    const price = real(c);
    if (how === 'skip') {
      const missed = c.wish && v.got[c.wish] === undefined && price <= c.usual * 0.8;
      skip(v);
      playSfx('click');
      setNote(missed ? { stamp: 'That was a real deal', text: `${c.name}: ${gbp(price)}, when the usual price is ${gbp(c.usual)}.`, tone: 'info' } : c.wish && price >= c.usual * 0.95 ? { stamp: 'Good skip', text: `The "was ${gbp(c.was)}" was made up. The usual price is ${gbp(c.usual)}.`, tone: 'good' } : null);
      return advance();
    }
    guard(
      !c.wish || v.got[c.wish] !== undefined
        ? { title: 'That is not on your list', text: `It says ${discount(c)}% off, but you did not come for it. Not buying it saves the whole ${gbp(price)}.` }
        : price >= c.usual * 0.95 && { title: 'Check the usual price', text: `The usual price is ${gbp(c.usual)}, so ${gbp(price)} is not a saving. The "was" price is made up.` },
      () => take(how),
    );
  };
  const take = (how: 'buy' | 'later') => {
    const v = s.current;
    const c = card(v);
    if (!c || over.current) return;
    const price = real(c);
    const fresh = !!c.wish && v.got[c.wish] === undefined;
    const r = how === 'buy' ? buyNow(v) : payLater(v);
    if (r === 'broke') {
      playSfx('wrong');
      setNote({ text: how === 'later' ? 'No pay-later offer on this one.' : `Not enough cash left: it comes to ${gbp(price)}.`, tone: 'bad' });
      return;
    }
    const small = c.code ? ' The code took 20% off.' : c.delivery ? ` ${gbp(c.delivery)} of that was delivery.` : '';
    const later = how === 'later' ? ` You still owe ${gbp(v.owed)}.` : '';
    if (fresh) {
      const kept = c.usual - price;
      book(c.name, kept, kept > 0 ? 'Really saved' : 'Paid over the usual price');
      if (!kept) playSfx('coin');
      setNote({ stamp: price <= c.usual * 0.8 ? 'Real deal' : price < c.usual * 0.95 ? 'Small saving' : 'Fake sale', text: `${price < c.usual * 0.95 ? `${c.name}: ticked off your list.` : `${c.name}: no cheaper than usual. The "was" price was made up.`}${small}${later}`, tone: price < c.usual * 0.95 ? 'good' : 'bad', rows: [{ label: 'Usual', from: gbp(c.usual), to: gbp(price), tone: price < c.usual ? 'good' : 'bad' }] });
    } else {
      book('Things not on your list', -price, 'Not on your list');
      setNote({ stamp: 'Impulse buy', text: `${c.name} for ${gbp(price)}. A discount on something you did not need is not a saving.${small}${later}`, tone: 'bad' });
    }
    advance();
  };

  const till = (yes: boolean) => {
    const v = s.current;
    const o = tillOffer(v);
    if (!o || over.current) return;
    guard(yes && (o.id === 'storecard' ? { title: 'A card that costs you later', text: `You save 10% today, then pay ${(STORE_CARD_APR * 100).toFixed(1)}% interest a year on what you owe.` } : { title: 'Did you come for this?', text: 'Add-ons at the till are where shops make easy money. It is fine to say no.' }), () => ring(yes));
  };
  const ring = (yes: boolean) => {
    const v = s.current;
    const o = tillOffer(v);
    if (!o || over.current) return;
    const cost = o.id === 'warranty' ? 12 : o.id === 'wrap' ? 4 : storeCardInterest(v) - Math.round((BUDGET - v.cash + v.owed) * 0.1);
    answerTill(v, yes);
    if (yes) book({ warranty: 'The warranty', wrap: 'Gift wrap', storecard: 'The store card' }[o.id], -cost, o.id === 'storecard' ? 'Interest, after the 10% off' : undefined);
    else playSfx('click');
    setNote(yes ? { stamp: o.id === 'storecard' ? 'Costs more later' : 'Add-on', text: o.id === 'storecard' ? `10% off now, then about ${gbp(storeCardInterest(v))} of interest over a year.` : `${gbp(cost)} more on the bill.`, tone: 'bad' } : { stamp: 'No thanks', text: 'You kept your money.', tone: 'good' });
    t.current = 0;
    if (tillOver(v)) finishRun();
    else refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const atTill = cardsOver(s.current);
      if (!atTill && (k === 'b' || k === 'enter')) act('buy');
      else if (!atTill && k === 'l') act('later');
      else if (!atTill && (k === 's' || k === 'arrowleft')) act('skip');
      else if (atTill && (k === 'y' || k === 'arrowright')) till(true);
      else if (atTill && (k === 'n' || k === 'arrowleft')) till(false);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const v = s.current;
    const c = card(v);
    if (!c) return 'Say no thanks. None of these were on your list.';
    if (!c.wish) return 'Skip it. That is not on your list.';
    if (v.got[c.wish] !== undefined) return 'Skip it. You already have one.';
    return real(c) <= c.usual * 0.85 ? `Buy it. ${gbp(real(c))} is well under the usual ${gbp(c.usual)}.` : `Skip it. The usual price is ${gbp(c.usual)}, so ${gbp(real(c))} is not much of a deal. A better one will come.`;
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💷', value: v.cash, fill: v.cash / BUDGET, text: gbp(v.cash), tone: v.cash < 30 ? 'warn' : undefined, purse: true },
    { label: 'Pay later owed', icon: '💳', value: v.owed, fill: Math.min(1, v.owed / BUDGET), text: gbp(v.owed), tone: v.owed > v.cash ? 'bad' : v.owed ? 'warn' : undefined },
    { label: 'Extras bought', icon: '🛍', value: v.extras, fill: Math.min(1, v.extras / 60), text: gbp(v.extras), tone: v.extras ? 'bad' : undefined },
  ];
  const wishlist = (
    <div className="sd-list">
      <b className="small">Your list</b>
      {WISHES.map((w) => (
        <span key={w.id} className={cls('sd-wish', v.got[w.id] !== undefined && 'got')}>
          <span aria-hidden="true">{w.icon}</span> {w.name} <span className="tiny muted">usually {gbp(w.usual)}</span>
          {v.got[w.id] !== undefined && <b className="tiny">{gbp(v.got[w.id])}</b>}
        </span>
      ))}
    </div>
  );

  const c = card(v);
  if (!c) {
    const o = tillOffer(v);
    return (
      <>
        <Meters items={meters} />
        <Progress value={t.current / CARD_SECONDS} label="At the till" />
        <News note={note} />
        {wishlist}
        {o && (
          <div className="bk-app sd-till">
            <span aria-hidden="true" className="sd-big">
              🧾
            </span>
            <b>{o.text}</b>
            <div className="lf-choices">
              <button type="button" className="lf-choice right" onClick={() => till(true)}>
                Yes please (Y)
              </button>
              <button type="button" className="lf-choice left" onClick={() => till(false)}>
                No thanks (N)
              </button>
            </div>
          </div>
        )}
      </>
    );
  }
  const mm = Math.floor(fakeClock.current / 60), ss = Math.floor(fakeClock.current % 60);
  return (
    <>
      <Meters items={meters} />
      <Progress value={t.current / CARD_SECONDS} label={`Deal ${v.i + 1} of ${v.cards.length}`} />
      <News note={note} />
      {wishlist}
      <div className="sd-card" key={c.id}>
        {c.banner === 'scarcity' && <span className="sd-banner">Only {(c.id % 3) + 1} left!</span>}
        {c.banner === 'countdown' && (
          <span className="sd-banner">
            Sale ends in {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
          </span>
        )}
        <span aria-hidden="true" className="sd-big">
          {c.icon}
        </span>
        <b className="gk-db-title">{c.name}</b>
        <span className="sd-prices">
          <s>Was {gbp(c.was)}</s> <b>Now {gbp(c.now)}</b> <span className="sd-off">-{discount(c)}%</span>
        </span>
        {c.code && <span className="small sd-print">Extra {c.code * 100}% off with code at the till</span>}
        {c.delivery && <span className="small sd-print">+ {gbp(c.delivery)} delivery</span>}
        {easy && c.wish && v.got[c.wish] === undefined && <span className="small">Usually costs <b>{gbp(c.usual)}</b></span>}
        {c.payLater && <span className="small sd-later">Or 4 easy payments of {gbp(real(c) / 4)}!</span>}
        <div className="lf-choices">
          <button type="button" className="lf-choice right" onClick={() => act('buy')} disabled={v.cash < real(c)}>
            Buy now (B)
          </button>
          {c.payLater && (
            <button type="button" className="lf-choice right" onClick={() => act('later')}>
              Pay later (L)
            </button>
          )}
          <button type="button" className="lf-choice left" onClick={() => act('skip')}>
            Skip (S)
          </button>
        </div>
      </div>
    </>
  );
}
