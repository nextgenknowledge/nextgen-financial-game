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
import { CLIENTS, CLIENT_SECONDS, OFFER_SECONDS, SLOTS, STYLES, budget, buy, flipScore, handOver, newFlip, nextOffer, takeaway, type FlipState, type Offer, type Slot } from '@/game/sims/flipRoom';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export default function FlipRoom(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Rooms key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Rooms({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<FlipState>(newFlip(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const t = useRef(0);
  const offerT = useRef(0.2);
  const id = useRef(0);
  const cutAt = useRef(rng.next() < 0.6 ? 14 + rng.next() * 14 : 999);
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
    handOver(v);
    const r = v.results[v.results.length - 1];
    setNote({ text: r.over ? `${r.client.name}'s room went over budget.` : `${r.client.name}'s room: ${r.filled}/5 pieces, ${r.styleMatch} in their style, ${usd(r.client.budget - r.spent)} left for them.`, tone: r.over ? 'bad' : 'good' });
    t.current = 0;
    cutAt.current = rng.next() < 0.6 ? 14 + rng.next() * 14 : 999;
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
      playSfx('wrong');
      setNote({ text: `${v.clients[v.client].name} just called: their budget is cut by 20% to ${usd(budget(v))}. Swap pieces if you have to.`, tone: 'bad' });
    }
    if (t.current >= CLIENT_SECONDS) nextClient();
    else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  const take = () => {
    const v = s.current;
    const o = offer;
    if (!o || over.current) return;
    const had = v.room[o.slot];
    const r = buy(v, o);
    playSfx(o.sale?.fake ? 'pop' : 'cash');
    setNote({ text: had ? `Swapped the ${SLOTS[o.slot].name.toLowerCase()} (old one returned for ${usd(r.refund)}).` : `${SLOTS[o.slot].name} bought for ${usd(o.price)}.`, tone: v.spent > budget(v) ? 'bad' : 'info' });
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

  const v = s.current;
  const c = v.clients[Math.min(v.client, CLIENTS - 1)];
  const b = budget(v);
  const meters: MeterSpec[] = [
    { label: 'Budget left', icon: '💵', value: b - v.spent, fill: (b - v.spent) / b, text: usd(b - v.spent), tone: b - v.spent < 0 ? 'bad' : b - v.spent < 150 ? 'warn' : 'good' },
    { label: 'Pieces', icon: '🛋️', value: 0, fill: Object.keys(v.room).length / 5, text: `${Object.keys(v.room).length}/5` },
    { label: 'In their style', icon: '🎨', value: 0, fill: Object.values(v.room).filter((o) => o?.style === c.style).length / 5, text: `${Object.values(v.room).filter((o) => o?.style === c.style).length}/5` },
    { label: 'Client', icon: '🧑', value: v.client, fill: v.client / CLIENTS, text: `${Math.min(CLIENTS, v.client + 1)} of ${CLIENTS}` },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={t.current / CLIENT_SECONDS} label={`${c.name} wants a ${STYLES[c.style].toLowerCase()} room · budget ${usd(b)}${v.budgetCut ? ' (cut!)' : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
                </div>
                <div className="fr-price">
                  {offer.sale && <s>{usd(offer.sale.was)}</s>}
                  <b>{usd(offer.price)}</b>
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
