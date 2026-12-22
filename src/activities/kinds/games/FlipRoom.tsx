'use client';
/**
 * Flip This Room (Furniture Store): three clients, 45 seconds each. Offers slide past; grab what
 * fits the room, the client's style and the budget. Fake sales and a budget cut keep you honest.
 * Model: src/game/sims/flipRoom.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CLIENT_SECONDS as ROOM_SECS, OFFER_SECONDS as OFFER_SECS, fee, priceLight, SLOTS, STYLES, budget, buy, flipScore, handOver, newFlip, nextOffer, takeaway, type FlipState, type Offer, type Slot } from '@/game/sims/flipRoom';
import { Debrief, Light, Meters, News, Progress, book, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function FlipRoom(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Rooms key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Rooms({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<FlipState>(null as unknown as FlipState);
  const easy = isEntry();
  const [CLIENT_SECONDS, OFFER_SECONDS] = easy ? [ROOM_SECS + 15, OFFER_SECS + 2.2] : [ROOM_SECS, OFFER_SECS];
  if (!s.current) s.current = newFlip(rng, easy ? 'entry' : 'advanced');
  const CLIENTS = s.current.clients.length;
  const [earned, setEarned] = useState(0);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const t = useRef(0);
  const offerT = useRef(0.2);
  const id = useRef(0);
  const cutAt = useRef(!easy && rng.next() < 0.6 ? 14 + rng.next() * 14 : 999);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = flipScore(v);
    onEnd({
      score,
      won: !v.lost,
      icon: v.lost ? '💸' : score >= 70 ? '🏆' : '🛋️',
      title: v.lost ? 'Over budget' : `${v.results.length} rooms done`,
      cause: v.lost?.cause,
      takeaway: takeaway(v),
      summary: `Average room score ${score}.`,
    });
  };

  const nextClient = () => {
    const v = s.current;
    const limit = budget(v);
    handOver(v);
    const r = v.results[v.results.length - 1];
    const paid = fee(r, limit);
    book(`${r.client.name}'s room`, paid, paid < 0 ? 'You cover the overspend' : `${r.client.name} paid you`);
    setEarned((x) => x + paid);
    setNote({ stamp: r.over ? 'Over budget' : paid >= 105 ? 'Loved it' : 'Room done', text: r.over ? `${r.client.name}'s room went ${usd(-paid)} over budget, and that comes out of your pocket.` : `${r.client.name}'s room: ${r.filled}/5 pieces, ${r.styleMatch} in their style, ${usd(r.client.budget - r.spent)} left for them.`, tone: r.over ? 'bad' : 'good' });
    t.current = 0;
    cutAt.current = !easy && (v.client > 1 || rng.next() < 0.6) ? 14 + rng.next() * 14 : 999;
    setOffer(null);
    refresh();
    if (v.lost || v.client >= CLIENTS) finishRun();
  };

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    t.current += dt;
    offerT.current -= dt;
    if (offerT.current <= 0) {
      setOffer(nextOffer(v, rng, id.current++));
      offerT.current = OFFER_SECONDS;
    }
    if (!v.budgetCut && t.current >= cutAt.current) {
      v.budgetCut = true;
      playSfx('alarm');
      setNote({ stamp: 'Budget cut', text: `${v.clients[v.client].name} just called: their budget is cut by 20% to ${usd(budget(v))}. Swap pieces if you have to.`, tone: 'bad' });
    }
    if (t.current >= CLIENT_SECONDS) nextClient();
    else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  const take = () => {
    const v = s.current;
    if (!offer || over.current) return;
    const old = v.room[offer.slot];
    const after = budget(v) - v.spent - offer.price + (old ? old.price * 0.5 : 0);
    const missing = 4 - Object.keys(v.room).length + (old ? 1 : 0);
    guard(
      after < 0
        ? { title: 'That goes over budget', text: `You would be ${usd(-after)} over, and the client will not pay for it. You would.` }
        : old
          ? { title: `You already have a ${SLOTS[offer.slot].name.toLowerCase()}`, text: `Swapping gives back only half of the ${usd(old.price)} you paid for it.` }
          : missing > 0 && after < missing * 55 && { title: 'Save some for the rest', text: `That leaves ${usd(after)} for ${missing} more piece${missing > 1 ? 's' : ''}.` },
      buyIt,
    );
  };
  const buyIt = () => {
    const v = s.current;
    const o = offer;
    if (!o) return;
    const had = v.room[o.slot];
    const r = buy(v, o);
    playSfx(o.sale?.fake ? 'pop' : 'cash');
    const [lo, hi] = SLOTS[o.slot].newPrice;
    const fits = o.style === v.clients[v.client].style;
    if (o.sale?.fake) setNote({ stamp: 'Fake sale', text: `It was never ${usd(o.sale.was)}. These usually sell for ${usd(lo)} to ${usd(hi)}, so you paid the normal price.`, tone: 'bad' });
    else if (o.payments) setNote({ stamp: 'Pay later', text: `${o.payments} payments of ${usd(o.price / o.payments)} is ${usd(o.price)}, about 10% more than paying at once.`, tone: 'bad' });
    else setNote({ stamp: had ? 'Swapped' : o.used || o.sale ? 'Bargain' : fits ? 'Good fit' : 'Bought', text: had ? `Swapped the ${SLOTS[o.slot].name.toLowerCase()} (old one returned for ${usd(r.refund)}).` : `${SLOTS[o.slot].name} bought for ${usd(o.price)}.`, tone: v.spent > budget(v) ? 'bad' : fits || o.used || o.sale ? 'good' : 'info', rows: [{ label: 'Budget left', from: usd(budget(v) - v.spent + o.price - r.refund), to: usd(budget(v) - v.spent), tone: v.spent > budget(v) ? 'bad' : 'warn' }] });
    setOffer(null);
    offerT.current = 0.5;
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') take();
      else if (e.key === 'ArrowRight') (setOffer(null), (offerT.current = 0.3));
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    if (c.client >= CLIENTS) return 'All done.';
    const need = c.clients[c.client].needs.filter((n) => !c.room[n]);
    if (!need.length) return 'Every piece is in. Hand the room over now to keep the money you saved.';
    if (!offer) return `Still needed: ${need.map((n) => SLOTS[n].name.toLowerCase()).join(', ')}.`;
    if (c.room[offer.slot]) return `You already have a ${SLOTS[offer.slot].name.toLowerCase()}. Pass and wait for something you need.`;
    if (offer.price > budget(c) - c.spent) return 'This costs more than you have left. Pass.';
    return offer.style === c.clients[c.client].style ? 'It fits the style and you still need it. Buy it.' : priceLight(offer) === 'good' ? 'Wrong style, but cheap. Buy it if you are running out of time or money.' : 'Wrong style and not cheap. Pass and wait for a better one.';
  });

  const v = s.current;
  const c = v.clients[Math.min(v.client, CLIENTS - 1)];
  const b = budget(v);
  const meters: MeterSpec[] = [
    { label: 'Budget left', icon: '💵', value: b - v.spent, fill: (b - v.spent) / b, text: usd(b - v.spent), tone: b - v.spent < 0 ? 'bad' : b - v.spent < 150 ? 'warn' : 'good' },
    { label: 'Pieces', icon: '🛋️', value: 0, fill: Object.keys(v.room).length / 5, text: `${Object.keys(v.room).length}/5` },
    { label: 'In their style', icon: '🎨', value: 0, fill: Object.values(v.room).filter((o) => o?.style === c.style).length / 5, text: `${Object.values(v.room).filter((o) => o?.style === c.style).length}/5` },
    { label: 'You earned', icon: '💰', value: earned, fill: earned / 400, text: usd(earned), tone: earned < 0 ? 'bad' : 'good', purse: true },
    { label: 'Client', icon: '🧑', value: v.client, fill: v.client / CLIENTS, text: `${Math.min(CLIENTS, v.client + 1)} of ${CLIENTS}` },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={t.current / CLIENT_SECONDS} label={`${c.name} wants a ${STYLES[c.style].toLowerCase()} room · budget ${usd(b)}${v.budgetCut ? ' (cut!)' : ''}`} />
      <News note={note} />
      <div className="fr-wrap">
        <div className="fr-room">
          {(Object.keys(SLOTS) as Slot[]).map((sl) => {
            const o = v.room[sl];
            return (
              <div key={sl} className={cls('fr-slot', o && 'filled', o && o.style === c.style && 'match')}>
                <span aria-hidden="true">{SLOTS[sl].icon}</span>
                <b>{SLOTS[sl].name}</b>
                <span className="tiny">{o ? `${STYLES[o.style]}${o.used ? ', secondhand' : ''} · ${usd(o.price)}` : `usually ${usd(SLOTS[sl].newPrice[0])}–${usd(SLOTS[sl].newPrice[1])} new`}</span>
              </div>
            );
          })}
        </div>
        <div className="fr-belt">
          {offer ? (
            <div key={offer.id} className="bk-app fr-offer">
              <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                <span className="lf-icon" aria-hidden="true">
                  {SLOTS[offer.slot].icon}
                </span>
                <div className="col" style={{ gap: 2 }}>
                  <b>
                    {STYLES[offer.style]} {SLOTS[offer.slot].name.toLowerCase()}
                    {offer.used ? ' (secondhand)' : ''}
                  </b>
                  <span className="small">Condition {Math.round(offer.quality * 10)}/10</span>
                  {easy && (
                    <span className="row wrap" style={{ gap: 6 }}>
                      <Light tone={offer.style === c.style ? 'good' : 'warn'} text={offer.style === c.style ? 'Their style' : 'Not their style'} />
                      <Light tone={priceLight(offer)} text={{ good: 'Cheap', warn: 'Fair price', bad: 'Pricey' }[priceLight(offer)]} />
                    </span>
                  )}
                </div>
                <div className="fr-price">
                  {offer.sale && <s>{usd(offer.sale.was)}</s>}
                  <b>{offer.payments ? `${offer.payments} × ${usd(offer.price / offer.payments)}` : usd(offer.price)}</b>
                  {offer.payments && <span className="tiny">pay later</span>}
                  {offer.sale && <span className="fr-tag">SALE</span>}
                </div>
              </div>
              <div className="lf-choices">
                <button type="button" className="lf-choice right" onClick={take}>
                  Buy it
                </button>
                <button type="button" className="lf-choice left" onClick={() => (setOffer(null), (offerT.current = 0.3))}>
                  Pass →
                </button>
              </div>
            </div>
          ) : (
            <div className="lf-after">Next piece coming…</div>
          )}
          <button type="button" className="btn small" onClick={nextClient}>
            Hand the room over now
          </button>
        </div>
      </div>
    </>
  );
}
