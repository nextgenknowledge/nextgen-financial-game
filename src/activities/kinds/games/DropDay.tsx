'use client';
/**
 * Drop Day (Style Studio): three limited drops. Plan each one (fabric, how many, price), then
 * run it live for 35 seconds: reprice, restock or mark down as hype rises and falls. Leftovers
 * clear below cost. Model: src/game/sims/dropDay.ts.
 */
import { useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { DROP_SECONDS, RETURNS, likelySales, FABRICS, FAIR_PRICE, RESTOCK, breakEven, closeDrop, dropScore, launch, newStudio, profit, restock, setPrice, takeaway, tick, unitCost, type DropPlan, type DropState, type Fabric } from '@/game/sims/dropDay';
import { Debrief, Light, Meters, News, Progress, book, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function DropDay(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Studio key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Studio({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<DropState>(null as unknown as DropState);
  const easy = isEntry();
  if (!s.current) s.current = newStudio(easy ? 'entry' : 'advanced');
  const DROPS = s.current.drops;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [plan, setPlan] = useState<DropPlan>({ fabric: 'basic', units: 60, price: 28 });
  const [live, setLive] = useState(false);
  const [news, setNews] = useState<Note | null>(null);
  const bars = useRef<number[]>([]);
  const lastSold = useRef(0);
  const barT = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const p = profit(v);
    onEnd({
      score: dropScore(v),
      won: !v.lost,
      icon: v.lost ? '📦' : p >= 2000 ? '🔥' : p > 0 ? '👕' : '📉',
      title: v.lost ? 'Studio closed' : p >= 2000 ? 'Hit brand' : p > 0 ? `Profit: ${usd(p)}` : `Loss: ${usd(p)}`,
      cause: v.lost?.cause ?? (p <= 0 ? 'Your drops cost more to make than they brought in.' : undefined),
      takeaway: takeaway(v),
      summary: `Profit ${usd(p)} over ${v.results.length} drops.`,
    });
  };

  const go = () => {
    const sales = likelySales(plan);
    guard(
      plan.price > FAIR_PRICE[plan.fabric] * 1.3
        ? { title: 'That price is very high', text: `People expect to pay about ${usd(FAIR_PRICE[plan.fabric])}. At ${usd(plan.price)} most of them will walk away.` }
        : plan.units > sales * 1.35 && { title: 'That is a lot of shirts', text: `At this price about ${sales} usually sell. The rest go for ${usd(unitCost(plan.fabric) * 0.3)} each, less than they cost to make.` },
      open,
    );
  };
  const open = () => {
    if (!launch(s.current, plan)) {
      playSfx('wrong');
      setNews({ text: `Not enough cash: ${plan.units} shirts cost ${usd(plan.units * unitCost(plan.fabric))} to make.`, tone: 'bad' });
      return;
    }
    playSfx('coin');
    bars.current = [];
    lastSold.current = 0;
    barT.current = 0;
    setNews(null);
    setLive(true);
  };

  useGameClock((dt) => {
    if (!live || over.current) return;
    const v = s.current;
    const ev = tick(v, dt, rng);
    if (ev) {
      setNews({ stamp: ev.kind === 'influencer' || ev.kind === 'viral' ? 'Demand up' : 'Demand down', text: ev.text + (ev.kind === 'influencer' || ev.kind === 'viral' ? ' You can raise the price or restock.' : ' A lower price would keep them selling.'), tone: ev.kind === 'influencer' || ev.kind === 'viral' ? 'good' : 'bad' });
      playSfx(ev.kind === 'influencer' || ev.kind === 'viral' ? 'star' : 'tick');
    }
    barT.current += dt;
    if (barT.current >= 1) {
      barT.current = 0;
      bars.current = [...bars.current.slice(-24), v.sold - lastSold.current];
      lastSold.current = v.sold;
    }
    if (v.t >= DROP_SECONDS) {
      closeDrop(v);
      setLive(false);
      const r = v.results[v.results.length - 1];
      const made = r.revenue - r.cost;
      book(`Drop ${v.drop}: ${r.plan.units} shirts`, made, made >= 0 ? 'Sales less what they cost' : 'They cost more than they sold for');
      setNews({ stamp: r.left > r.sold * 0.3 ? 'Made too many' : r.missed > r.sold * 0.25 ? 'Sold out early' : made > 0 ? 'Good drop' : 'Loss', text: `${r.returned ? `${r.returned} buyers sent theirs back for a refund. ` : ''}Drop ${v.drop} done: sold ${r.sold}, ${r.left} left over${r.left ? ` (cleared for ${usd(r.clearance)})` : ''}${r.missed > 3 ? `, about ${r.missed} buyers missed out` : ''}.`, tone: r.left > r.sold * 0.3 || made <= 0 ? 'bad' : 'good' });
      // Next plan: start from the last one, trimmed to what you can afford
      const maxUnits = Math.floor(v.cash / unitCost(plan.fabric));
      setPlan((p) => ({ ...p, price: r.plan.price, units: Math.max(10, Math.min(p.units, maxUnits)) }));
      if (v.lost || v.drop >= DROPS) finishRun();
    }
    refresh();
  }, live);

  useNow(() => {
    const c = s.current;
    if (!live) return `People expect to pay about ${usd(FAIR_PRICE[plan.fabric])}. At ${usd(plan.price)}, about ${likelySales(plan)} should sell, so make close to that many. Then press Launch.`;
    const left = c.plan!.units * (1 - c.t / DROP_SECONDS);
    if (c.stock < 5) return 'You are nearly out. Restock if there is plenty of time left.';
    return c.stock > left * 1.3 ? 'They are selling slowly. Mark the price down so you are not stuck with leftovers.' : c.stock < left * 0.6 ? 'They are selling fast. Nudge the price up to earn more on each one.' : 'Selling at a good pace. Keep the price where it is.';
  });

  const v = s.current;
  const p = v.plan ?? plan;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / 6000, text: usd(v.cash), tone: v.cash < 300 ? 'bad' : 'good', purse: true },
    { label: 'Profit so far', icon: '💰', value: profit(v), fill: Math.max(0, profit(v)) / 3000, text: usd(profit(v)), tone: profit(v) < 0 ? 'bad' : 'good' },
    { label: 'Stock', icon: '📦', value: v.stock, fill: live && v.plan ? v.stock / Math.max(1, v.plan.units) : 0, text: live ? `${Math.round(v.stock)}${v.incoming.length ? ` +${v.incoming.reduce((t, r) => t + r.units, 0)} coming` : ''}` : '-' },
    { label: 'Sold this drop', icon: '👕', value: v.sold, fill: live && v.plan ? v.sold / Math.max(1, v.plan.units) : 0, text: live ? `${Math.round(v.sold)}` : '-' },
  ];
  const maxUnits = Math.max(10, Math.floor(v.cash / unitCost(plan.fabric)));
  return (
    <>
      <Meters items={meters} />
      <Progress value={live ? v.t / DROP_SECONDS : 0} label={live ? `Drop ${v.drop + 1} of ${DROPS} · selling` : `Drop ${v.drop + 1} of ${DROPS} · plan it`} />
      <News note={news} />
      {!live ? (
        <div className="bk-app dd-plan">
          <b className="gk-db-title">Plan drop {v.drop + 1}</b>
          <div className="rt-pick">
            {(Object.keys(FABRICS) as Fabric[]).map((f) => (
              <button key={f} type="button" className={cls('rt-option', plan.fabric === f && 'on')} onClick={() => setPlan((x) => ({ ...x, fabric: f, price: FAIR_PRICE[f], units: Math.min(x.units, Math.floor(v.cash / unitCost(f))) }))}>
                <b>{FABRICS[f].name}</b>
                <span>{usd(FABRICS[f].cost)} each to make</span>
                <span className="small">{FABRICS[f].blurb}</span>
              </button>
            ))}
          </div>
          <label className="bk-rate">
            <span className="row between">
              <b className="small">How many to make</b>
              <b>
                {plan.units} · costs {usd(plan.units * unitCost(plan.fabric))}
              </b>
            </span>
            <input type="range" min={10} max={maxUnits} step={5} value={Math.min(plan.units, maxUnits)} onChange={(e) => setPlan((x) => ({ ...x, units: Number(e.target.value) }))} />
          </label>
          <label className="bk-rate">
            <span className="row between">
              <b className="small">Price</b>
              <b>{usd(plan.price)}</b>
            </span>
            <input type="range" min={10} max={100} step={1} value={plan.price} onChange={(e) => setPlan((x) => ({ ...x, price: Number(e.target.value) }))} />
            <span className="tiny muted">
              {easy && (
                <>
                  <Light tone={plan.price > FAIR_PRICE[plan.fabric] * 1.3 ? 'bad' : plan.units > likelySales(plan) * 1.35 ? 'bad' : plan.units > likelySales(plan) * 1.1 ? 'warn' : 'good'} text={`About ${likelySales(plan)} should sell at this price`} />{' '}
                </>
              )}
              Break even after selling {breakEven(plan)} of {plan.units}. Leftovers clear at {usd(unitCost(plan.fabric) * 0.3)} each.{!easy && ` About ${RETURNS * 100}% of buyers return theirs for a full refund.`}
            </span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn gold big" onClick={go}>
              Launch the drop
            </button>
          </div>
        </div>
      ) : (
        <div className="bk-app">
          <div className="dd-bars" aria-label="Sales per second">
            {bars.current.map((b, i) => (
              <span key={i} style={{ height: `${Math.min(100, b * 14)}%` }} />
            ))}
          </div>
          <label className="bk-rate">
            <span className="row between">
              <b className="small">Price now</b>
              <b>{usd(p.price)}</b>
            </span>
            <input type="range" min={10} max={100} step={1} value={p.price} onChange={(e) => (setPrice(v, Number(e.target.value)), refresh())} />
          </label>
          <div className="row wrap" style={{ gap: 8 }}>
            <button type="button" className="btn blue" onClick={() => (restock(v) ? (playSfx('coin'), flash(-RESTOCK.units * unitCost(p.fabric) * RESTOCK.premium, undefined, true), setNews({ stamp: 'Restocked', text: `Rush order: ${RESTOCK.units} more on the way (${RESTOCK.delay}s), at a higher cost each.`, tone: 'info' })) : playSfx('wrong'), refresh())}>
              Restock +{RESTOCK.units} ({usd(RESTOCK.units * unitCost(p.fabric) * RESTOCK.premium)})
            </button>
            <button type="button" className="btn" onClick={() => (setPrice(v, p.price * 0.8), playSfx('pop'), refresh())}>
              Mark down 20%
            </button>
          </div>
        </div>
      )}
    </>
  );
}
