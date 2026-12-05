'use client';
/**
 * Lemonade to Empire (Lemonade Lane Business Hall): each morning set the recipe, cups and price
 * and choose how to grow; then open and move the price as the queue reacts. Twelve days.
 * Model: src/game/sims/lemonadeEmpire.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BATCH, BUYOUT, BUYOUT_STANDS, DAYS, DAY_SECONDS, FRANCHISE_COST, FRANCHISE_FROM, RECIPES, RIVAL_DAY, RIVAL_PRICE, ROYALTY, STAND_COST, STAND_RENT, WEATHER_ICON, remakeCost, standNeeds, buyFranchise, buyRival, canBuyout, canFranchise, closeDay, cupCost, dayOver, empire, fairPrice, finished, forecastCustomers, lemonScore, lossCause, newLemonade, openDay, openStand, pourSour, profit, rent, rivalOpen, sellSour, setCups, takeaway, tick, type LemonState, type Recipe } from '@/game/sims/lemonadeEmpire';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function LemonadeEmpire(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Stand key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `HK$${Math.round(v).toLocaleString('en-US')}`;
const WNAME = { rain: 'Rain', cloudy: 'Cloudy', sunny: 'Sunny', hot: 'Hot' } as const;

function Stand({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<LemonState>(newLemonade(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'One stand, HK$300 and twelve days. Make cups to match the forecast (leftover lemonade is poured away), price near what your recipe is worth, and grow.', tone: 'info' });
  const over = useRef(false);
  const flash = useRef(0);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = lemonScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🍋' : '💸',
      title: `${v.stands} stand${v.stands > 1 ? 's' : ''}${v.franchise ? ` and ${v.franchisees} franchisees` : ''}: worth ${hk(empire(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Cups sold</span>
          <b>{v.sold.toLocaleString('en-US')}</b>
          <span>Customers who found you sold out</span>
          <b className={v.missed > v.sold * 0.3 ? 'bad' : undefined}>{v.missed.toLocaleString('en-US')}</b>
          <span>Cups poured away</span>
          <b className={v.wastedCost > 600 ? 'bad' : undefined}>
            {v.wasted} ({hk(v.wastedCost)})
          </b>
          <span>Franchise royalties</span>
          <b>{hk(v.royalties)}</b>
          <span>Cash at the end</span>
          <b>{hk(v.cash)}</b>
        </div>
      ),
      summary: `Built a lemonade business worth ${hk(empire(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current || v.phase !== 'open' || v.sourPending) return;
    const sold = tick(v, dt);
    if (sold) flash.current = 0.25;
    else flash.current = Math.max(0, flash.current - dt);
    if (dayOver(v)) {
      const d = v.day;
      const t = v.today;
      const left = v.left;
      closeDay(v);
      const p = Math.round(t.revenue + t.royalty - t.costs);
      playSfx(p >= 0 ? 'cash' : 'wrong');
      if (finished(v)) return finishRun();
      const extra = t.missed > 10 ? ` ${t.missed} customers found you sold out.` : left > 10 ? ` ${left} cups poured away.` : '';
      setNote({ text: `Day ${d + 1}: sold ${t.sold} cups${t.royalty ? `, royalties ${hk(t.royalty)}` : ''}, profit ${hk(p)}.${extra}${v.day === RIVAL_DAY ? ` A big chain opens next door today, selling at ${hk(RIVAL_PRICE)} a cup.` : ''}${v.day === v.heatwave[0] ? ' Heatwave coming: two scorching days!' : ''}`, tone: p >= 0 ? 'good' : 'bad' });
      refresh();
    } else if (Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const open = () => {
    const v = s.current;
    if (v.phase !== 'morning' || over.current) return;
    const want = v.cups;
    openDay(v);
    playSfx('pop');
    if (v.sourPending) setNote({ text: 'Uh oh: this batch tastes sour! The lemons were bad. Pour it away and remake it with fresh lemons, or sell it and hope nobody notices?', tone: 'bad' });
    else setNote(v.cups < want ? { text: `You could only afford ${v.cups} cups today, keeping tomorrow's rent aside.`, tone: 'bad' } : null);
    refresh();
  };
  const sour = (pour: boolean) => {
    const v = s.current;
    if (pour) {
      pourSour(v);
      playSfx('click');
      setNote(v.left < v.cups ? { text: `Poured away, but you could only afford to remake ${v.left} cups. Reputation safe.`, tone: 'info' } : { text: `Poured away and remade: ${hk(v.pouredSour)} lost, reputation safe.`, tone: 'info' });
    } else {
      sellSour(v);
      playSfx('wrong');
      setNote({ text: 'You sell the sour lemonade. Customers pull faces, and word gets around…', tone: 'bad' });
    }
    refresh();
  };
  const cups = (d: number) => {
    const v = s.current;
    if (v.phase !== 'morning') return;
    setCups(v, v.cups + d * BATCH);
    refresh();
  };
  const price = (d: number) => {
    const v = s.current;
    v.price = Math.max(2, Math.min(30, v.price + d));
    playSfx('click');
    refresh();
  };
  const recipe = (r: Recipe) => {
    const v = s.current;
    if (v.phase !== 'morning') return;
    v.recipe = r;
    playSfx('click');
    refresh();
  };
  const grow = (what: 'stand' | 'franchise' | 'rival') => {
    const v = s.current;
    const ok = what === 'stand' ? openStand(v) : what === 'franchise' ? buyFranchise(v) : buyRival(v);
    playSfx(ok ? 'cash' : 'wrong');
    if (ok) setNote(what === 'stand' ? { text: `Stand ${v.stands} opens! More customers, and ${hk(STAND_RENT)} more rent a day.`, tone: 'good' } : what === 'franchise' ? { text: `Franchising! From tomorrow, people start opening stands under your name and pay you ${Math.round(ROYALTY * 100)}% of their takings, as long as your reputation stays good.`, tone: 'good' } : { text: `You bought the rival chain: ${BUYOUT_STANDS} more stands and no more cut-price competition.`, tone: 'good' });
    else setNote({ text: what === 'stand' ? `You need ${hk(standNeeds(v))}: the stand plus enough to stock every stand tomorrow.` : 'Not enough cash yet.', tone: 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key;
      if (v.sourPending && (k === '1' || k === '2')) sour(k === '1');
      else if (k === 'Enter' && v.phase === 'morning') open();
      else if (k === 'ArrowUp' && v.phase === 'morning') cups(1);
      else if (k === 'ArrowDown' && v.phase === 'morning') cups(-1);
      else if (k === 'ArrowRight' || k === '+' || k === '=') price(1);
      else if (k === 'ArrowLeft' || k === '-') price(-1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.min(1, Math.max(0, v.cash / 8000)), text: hk(v.cash), tone: v.cash < 100 ? 'bad' : 'good' },
    { label: 'Stands', icon: '🍋', value: v.stands, fill: Math.min(1, (v.stands + v.franchisees) / 10), text: `${v.stands}${v.franchise ? ` + ${v.franchisees} franchised` : ''}` },
    { label: 'Reputation', icon: '⭐', value: v.rep, fill: (v.rep - 0.5) / 1, text: `${Math.round(v.rep * 100)}%`, tone: v.rep < 0.9 ? 'bad' : v.rep > 1.05 ? 'good' : undefined },
  ];
  const d = Math.min(v.day, DAYS - 1);
  const priceBox = (
    <div className="le-price">
      <span className="small">Price a cup</span>
      <div className="le-step">
        <button type="button" className="btn small" onClick={() => price(-1)}>
          -
        </button>
        <b>{hk(v.price)}</b>
        <button type="button" className="btn small" onClick={() => price(1)}>
          +
        </button>
      </div>
      <span className="tiny muted">
        Cups cost {hk(cupCost(v))} · worth about {hk(fairPrice(v))}
        {rivalOpen(v) ? ` · chain next door: ${hk(RIVAL_PRICE)}` : ''}
      </span>
    </div>
  );

  if (v.phase === 'open') {
    const sold = v.cups - v.left;
    return (
      <>
        <Meters items={meters} />
        <Progress value={v.t / DAY_SECONDS} label={`Day ${v.day + 1} of ${DAYS} · ${WNAME[v.weather[v.day]]} · open for business`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
        {v.sourPending ? (
          <div className="bk-app cc-offer">
            <b>This batch is sour. What do you do?</b>
            <div className="lf-choices">
              <button type="button" className="lf-choice left" onClick={() => sour(true)}>
                Pour away and remake: {hk(remakeCost(v))} (1)
              </button>
              <button type="button" className="lf-choice right" onClick={() => sour(false)}>
                Sell it anyway (2)
              </button>
            </div>
          </div>
        ) : (
          <div className="le-day">
            <div className={cls('le-stand', flash.current > 0 && 'sell')}>
              <span aria-hidden="true">{WEATHER_ICON[v.weather[v.day]]}</span>
              <span aria-hidden="true" className="le-big">
                🍋
              </span>
              <span className="small">
                {v.left > 0 ? `${v.left} cups left` : 'SOLD OUT'}
              </span>
            </div>
            <div className="le-stats">
              <span>Sold today</span>
              <b>{sold}</b>
              <span>Sold out on</span>
              <b className={v.today.missed ? 'bad' : undefined}>{v.today.missed} customers</b>
              <span>Takings</span>
              <b>{hk(v.today.revenue)}</b>
            </div>
            {priceBox}
          </div>
        )}
        <span className="tiny muted cc-hint">Move the price with the arrow keys and watch the queue.</span>
      </>
    );
  }

  const exp = forecastCustomers(v);
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.day / DAYS} label={`Morning of day ${v.day + 1} of ${DAYS}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="le-forecast">
        {[0, 1, 2].map((k) =>
          d + k < DAYS ? (
            <div key={k} className={cls('le-fday', k === 0 && 'today')}>
              <span className="tiny">{k === 0 ? 'Today' : `Day ${d + k + 1}`}</span>
              <span aria-hidden="true" className="le-wicon">
                {WEATHER_ICON[v.forecast[d + k]]}
              </span>
              <span className="tiny">{WNAME[v.forecast[d + k]]}</span>
            </div>
          ) : null,
        )}
      </div>
      <div className="le-morning">
        <div className="le-col">
          <b className="small">Recipe</b>
          {(Object.keys(RECIPES) as Recipe[]).map((r) => (
            <button key={r} type="button" className={cls('btn small', v.recipe === r && 'primary')} onClick={() => recipe(r)}>
              {RECIPES[r].name}: {hk(RECIPES[r].cost)} a cup
            </button>
          ))}
        </div>
        <div className="le-col">
          <b className="small">Cups to make</b>
          <div className="le-step">
            <button type="button" className="btn small" onClick={() => cups(-1)}>
              -{BATCH}
            </button>
            <b>{v.cups}</b>
            <button type="button" className="btn small" onClick={() => cups(1)}>
              +{BATCH}
            </button>
          </div>
          <span className="tiny muted">
            Forecast: about {exp} customers at this price · cost {hk(v.cups * cupCost(v) + rent(v))} with rent
          </span>
          {priceBox}
        </div>
        <div className="le-col">
          <b className="small">Grow</b>
          <button type="button" className="btn small" onClick={() => grow('stand')} disabled={v.cash < standNeeds(v)}>
            Open a stand: {hk(STAND_COST)}
          </button>
          {v.cash < standNeeds(v) && <span className="tiny muted">Needs {hk(standNeeds(v))} in cash, so you can still stock every stand tomorrow.</span>}
          <button type="button" className="btn small" onClick={() => grow('franchise')} disabled={!canFranchise(v) || v.cash < FRANCHISE_COST}>
            {v.franchise ? `Franchising (${v.franchisees})` : v.day < FRANCHISE_FROM ? `Franchise from day ${FRANCHISE_FROM + 1}` : `Sell franchises: ${hk(FRANCHISE_COST)}`}
          </button>
          {(canBuyout(v) || v.boughtRival) && (
            <button type="button" className="btn small" onClick={() => grow('rival')} disabled={v.boughtRival || v.cash < BUYOUT}>
              {v.boughtRival ? 'Rival chain bought' : `Buy the rival chain: ${hk(BUYOUT)}`}
            </button>
          )}
          <span className="tiny muted">Profit so far: {hk(profit(v))}</span>
        </div>
      </div>
      <div className="cc-actions">
        <button type="button" className="btn primary" onClick={open}>
          Open the stand{v.stands > 1 ? 's' : ''} (Enter)
        </button>
      </div>
    </>
  );
}
