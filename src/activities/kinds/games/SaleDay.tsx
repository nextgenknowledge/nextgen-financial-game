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
import { BUDGET, CARD_SECONDS, WISHES, answerTill, buyNow, card, cardsOver, discount, lossCause, newSale, openTill, payLater, saleScore, settle, skip, takeaway, tillOffer, tillOver, type SaleState } from '@/game/sims/saleDay';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function SaleDay(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Sale key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `£${Math.round(v)}`;

function Sale({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<SaleState>(newSale(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You came for the four things on your list, with ${gbp(BUDGET)} to spend. You know what they usually cost.`, tone: 'info' });
  const t = useRef(0);
  const over = useRef(false);
  const fakeClock = useRef(rng.int(300, 900));

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const b = settle(v);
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
    if (how === 'skip') {
      skip(v);
      playSfx('click');
      return advance();
    }
    const r = how === 'buy' ? buyNow(v) : payLater(v);
    if (r === 'broke') {
      playSfx('wrong');
      setNote({ text: how === 'later' ? 'No pay-later offer on this one.' : `Not enough cash left for ${gbp(c.now)}.`, tone: 'bad' });
      return;
    }
    playSfx('cash');
    const onList = c.wish && v.got[c.wish] === c.now;
    setNote(
      onList
        ? { text: `${c.name} bought for ${gbp(c.now)} (usually ${gbp(c.usual)}).`, tone: c.now <= c.usual * 0.8 ? 'good' : 'bad' }
        : { text: `${c.name} for ${gbp(c.now)}. That wasn't on your list.`, tone: 'bad' },
    );
    advance();
  };

  const till = (yes: boolean) => {
    const v = s.current;
    if (!tillOffer(v) || over.current) return;
    answerTill(v, yes);
    playSfx(yes ? 'coin' : 'click');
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

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💷', value: v.cash, fill: v.cash / BUDGET, text: gbp(v.cash), tone: v.cash < 30 ? 'warn' : undefined },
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
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
        {c.payLater && <span className="small sd-later">Or 4 easy payments of {gbp(c.now / 4)}!</span>}
        <div className="lf-choices">
          <button type="button" className="lf-choice right" onClick={() => act('buy')} disabled={v.cash < c.now}>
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
