'use client';
/**
 * Market Sweep (Covered Market): three timed shopping trips. Tap an offer at another stall to walk
 * there (walking takes time), tap it again to buy. Compare unit prices to dodge shrunken packs,
 * "3 for" multibuys and creeping prices; grab coupons as they fly past. Model: src/game/sims/marketSweep.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { STALLS, bestOffer, bestTotal, buy, cover, done, endTrip, gbp, grabCoupon, itemDef, listDone, lossCause, newSweep, perMeal, spawnCoupon, startTrip, sweepScore, takeaway, tick, unitPrice, walk, type Offer, type SweepState } from '@/game/sims/marketSweep';
import { Debrief, Meters, News, Progress, call, flash, guard, isEntry, useGameClock, useNow, usePounds, useRuns, type MeterSpec, type Note } from './kit';

type Coupon = { item: string; stall: number; off: number; left: number };

export default function MarketSweep(props: KindProps) {
  const { run, ended, finish, again, done: close } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={close} starsDef={props.def} /> : <Sweep key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const sizeText = (o: Offer) => {
  const d = itemDef(o.item);
  const multi = o.trick === 'multibuy' && o.multi ? `${o.multi} x ` : '';
  return d.unit === 'each' ? `${multi}${o.size === 1 ? '1 item' : `pack of ${o.size}`}` : `${multi}${o.size} ${d.unit}`;
};
const unitText = (o: Offer) => `${unitPrice(o).toFixed(1)}p ${itemDef(o.item).unit === 'each' ? 'each' : `per 100 ${itemDef(o.item).unit}`}`;

function Sweep({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<SweepState>(null as unknown as SweepState);
  const easy = isEntry();
  usePounds(true);
  if (!s.current) {
    s.current = newSweep(easy ? 'entry' : 'advanced');
    startTrip(s.current, rng);
  }
  const { trips: TRIPS, seconds: TRIP_SECONDS } = s.current;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: `Tap an item at another stall to walk there, then tap it again to buy. ${easy ? 'The yellow price lets you compare big and small packs.' : 'Some tags leave out the unit price: work it out.'}`, tone: 'info' });
  const coupon = useRef<Coupon | null>(null);
  const nextCoupon = useRef(6);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = sweepScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🛒' : '💸',
      title: `${TRIPS === 2 ? 'Two' : 'Three'} trips for ${gbp(v.spent)}: ${gbp(perMeal(v, v.spent))} a meal`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      summary: `Spent ${gbp(v.spent)} against a best basket of ${gbp(bestTotal(v))}.`,
    });
  };

  const endThisTrip = (why: string) => {
    const v = s.current;
    const expressBefore = v.express;
    endTrip(v);
    const r = v.results[v.results.length - 1];
    const extra = v.express - expressBefore;
    if (extra) (call('The express shop', -extra / 100), flash(-extra / 100, 'Express shop'));
    const gap = (r.spent - r.best) / 100;
    coupon.current = null;
    if (done(v)) return finishRun();
    startTrip(v, rng);
    nextCoupon.current = 6;
    setNote({ stamp: gap < 0.5 ? 'Great basket' : gap < 2 ? 'Good basket' : 'Overpaid', rows: [{ label: 'Best vs you', from: gbp(r.best), to: gbp(r.spent), tone: gap < 1 ? 'good' : 'bad' }], text: `${why} Trip ${v.results.length} is done${r.express.length ? `, with a dear express shop stop for ${r.express.join(', ')}` : ''}. Here is a new list.`, tone: r.express.length || r.spent > r.best * 1.1 ? 'bad' : 'good' });
    playSfx('pop');
    refresh();
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const wasWalking = v.walking > 0;
    tick(v, dt);
    if (wasWalking && !v.walking) playSfx('click');
    nextCoupon.current -= dt;
    if (nextCoupon.current <= 0) {
      nextCoupon.current = rng.range(8, 13);
      const c = spawnCoupon(v, rng);
      if (c) (coupon.current = { ...c, left: 4 }), refresh();
    }
    if (coupon.current) {
      coupon.current.left -= dt;
      if (coupon.current.left <= 0) coupon.current = null;
    }
    if (v.t >= TRIP_SECONDS) endThisTrip("Time's up!");
    else if (Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4) || wasWalking !== v.walking > 0) refresh();
  }, true);

  const tap = (o: Offer) => {
    const v = s.current;
    if (over.current || v.bought[o.item]) return;
    if (v.walking || o.stall !== v.at) {
      walk(v, o.stall);
      refresh();
      return;
    }
    const best = bestOffer(v, o.item);
    const cost = cover(o, itemDef(o.item).need).cost;
    guard(cost > cover(best, itemDef(o.item).need).cost * 1.12 && { title: `Cheaper ${itemDef(o.item).name.toLowerCase()} elsewhere`, text: `Compare the yellow prices. ${STALLS[best.stall].name} has a better one${o.trick === 'multibuy' ? ', and "3 for" makes you buy more than you need' : ''}.` }, () => take(o));
  };
  const take = (o: Offer) => {
    const v = s.current;
    const best = bestOffer(v, o.item);
    const cheapest = cover(best, itemDef(o.item).need).cost;
    const c = buy(v, o);
    if (!c) return;
    const name = itemDef(o.item).name;
    const over = (c.cost - cheapest) / 100;
    if (over > 0.02) call(name, -over);
    if (o.coupon) call('Coupons', o.coupon / 100);
    flash(-c.cost / 100, name, true);
    if (over > 0.3) playSfx('wrong');
    const unit = itemDef(o.item).unit === 'each' ? 'items' : itemDef(o.item).unit;
    setNote(
      over <= 0.02
        ? { stamp: 'Best price', text: `${name} for ${gbp(c.cost)}. Nobody here sells it for less.`, tone: 'good' }
        : {
            stamp: o.trick === 'shrink' ? 'Shrunken pack' : o.trick === 'multibuy' ? 'Multibuy trap' : o.trick === 'rose' ? 'Price crept up' : 'Overpaid',
            text: o.trick === 'shrink' ? `That pack used to hold ${o.was} ${unit}. Same price, less inside.` : o.trick === 'multibuy' ? `"3 for" cost more than you needed to spend on ${name.toLowerCase()}.` : o.trick === 'rose' ? `${name} was ${gbp(o.was!)} here last week.` : `${STALLS[best.stall].name} had ${name.toLowerCase()} for less.`,
            tone: over > 0.3 ? 'bad' : 'info',
            rows: [{ label: 'Best vs you', from: gbp(cheapest), to: gbp(c.cost), tone: 'bad' }],
          },
    );
    if (listDone(v)) endThisTrip('List done!');
    else refresh();
  };

  const grab = () => {
    const c = coupon.current;
    if (!c) return;
    grabCoupon(s.current, c);
    playSfx('cash');
    setNote({ stamp: 'Coupon', text: `${gbp(c.off)} off ${itemDef(c.item).name} at ${STALLS[c.stall].name}.`, tone: 'good' });
    coupon.current = null;
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= STALLS.length) walk(s.current, n - 1), refresh();
      else if (e.key.toLowerCase() === 'c' && coupon.current) grab();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    const todo = c.list.filter((i) => !c.bought[i]).map((i) => bestOffer(c, i));
    if (!todo.length) return 'You have everything on your list.';
    if (c.walking) return `You are walking to ${STALLS[c.walkTo].name}.`;
    const next = todo.find((o) => o.stall === c.at) ?? todo[0];
    return next.stall === c.at ? `Buy the ${itemDef(next.item).name.toLowerCase()} here, at the best price in the market.` : `Walk to ${STALLS[next.stall].name}. It has the cheapest ${itemDef(next.item).name.toLowerCase()}.`;
  });

  const v = s.current;
  const spentNow = v.spent + Object.values(v.bought).reduce((t, b) => t + b.cost, 0);
  const meters: MeterSpec[] = [
    { label: 'Spent', icon: '🛒', value: spentNow, fill: Math.min(1, spentNow / 6000), text: gbp(spentNow), purse: true },
    { label: 'List', icon: '📝', value: Object.keys(v.bought).length, fill: Object.keys(v.bought).length / v.list.length, text: `${Object.keys(v.bought).length} of ${v.list.length}` },
    { label: 'Trip', icon: '🧭', value: v.trip + 1, fill: (v.trip + 1) / TRIPS, text: `${v.trip + 1} of ${TRIPS}` },
  ];
  const left = Math.max(0, TRIP_SECONDS - v.t);
  const cp = coupon.current;
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.t / TRIP_SECONDS} label={`${Math.ceil(left)}s before the market closes${v.walking ? ` · walking to ${STALLS[v.walkTo].name}…` : ` · at ${STALLS[v.at].name}`}`} />
      <News note={note} />
      <div className="ms-top">
        <div className="ms-list">
          <b className="small">Shopping list</b>
          {v.list.map((id) => {
            const d = itemDef(id);
            const b = v.bought[id];
            return (
              <span key={id} className={cls('ms-need', b && 'got')}>
                <span aria-hidden="true">{d.icon}</span> {d.name} <span className="tiny muted">{d.need} {d.unit === 'each' ? '' : d.unit}</span>
                {b && <b className="tiny">{gbp(b.cost)}</b>}
              </span>
            );
          })}
        </div>
        {cp && (
          <button type="button" className="ms-coupon" onClick={grab}>
            <b>Coupon! {gbp(cp.off)} off</b>
            <span className="tiny">
              {itemDef(cp.item).name} at {STALLS[cp.stall].name} (C)
            </span>
          </button>
        )}
      </div>
      <div className="ms-stalls">
        {STALLS.map((st) => {
          const offers = v.offers.filter((o) => o.stall === st.id);
          const here = !v.walking && v.at === st.id;
          return (
            <div key={st.id} className={cls('ms-stall', here && 'here', v.walking > 0 && v.walkTo === st.id && 'going')}>
              <b className="small">
                {st.id + 1}. {st.name} {here && <span className="ms-you">You</span>}
              </b>
              {offers.length ? (
                offers.map((o) => {
                  const got = !!v.bought[o.item];
                  const c = cover(o, itemDef(o.item).need);
                  return (
                    <button key={o.id} type="button" className={cls('ms-offer', got && 'done', v.bought[o.item]?.offer.id === o.id && 'mine')} disabled={got} onClick={() => tap(o)}>
                      <span className="row between">
                        <span>
                          <span aria-hidden="true">{itemDef(o.item).icon}</span> {itemDef(o.item).name}
                        </span>
                        <b>{o.trick === 'multibuy' ? `3 for ${gbp(o.price)}` : gbp(o.price)}</b>
                      </span>
                      <span className="row between tiny">
                        <span>{sizeText(o)}</span>
                        {o.noUnit ? <span className="muted">no unit price</span> : <span className="ms-unit">{unitText(o)}</span>}
                      </span>
                      {o.coupon ? <span className="tiny ms-off">Coupon {gbp(o.coupon)} off</span> : null}
                      {here && !got && <span className="tiny muted">Tap to buy {c.packs} for {gbp(c.cost)}</span>}
                    </button>
                  );
                })
              ) : (
                <span className="tiny muted">Nothing on your list here</span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
