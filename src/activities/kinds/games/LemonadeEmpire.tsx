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
import { BATCH, BUYOUT, BUYOUT_STANDS, DAY_SECONDS, FRANCHISE_COST, FRANCHISE_FROM, FROST, FROST_DAYS, RECIPES, RIVAL_PRICE, ROYALTIES, STAND_RENT, costOf, frosty, WEATHER_ICON, remakeCost, standNeeds, buyFranchise, buyRival, canBuyout, canFranchise, closeDay, cupCost, dayOver, empire, fairPrice, finished, forecastCustomers, lemonScore, lossCause, newLemonade, openDay, openStand, pourSour, profit, rent, rivalOpen, sellSour, setCups, takeaway, tick, type LemonState, type Recipe } from '@/game/sims/lemonadeEmpire';
import { Debrief, Light, Meters, Progress, book, call, guard, isEntry, useGameClock, useMoney, useNow, useRuns, News, type Note, type MeterSpec } from './kit';

export default function LemonadeEmpire(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Stand key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

/** Whole dollars, or cents for the price of one cup. */
const hk = (v: number) => {
  const cents = v % 1 !== 0 && Math.abs(v) < 20 ? 2 : 0;
  return `${v < 0 ? '-' : ''}HK$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents, maximumFractionDigits: cents })}`;
};
const WNAME = { rain: 'Rain', cloudy: 'Cloudy', sunny: 'Sunny', hot: 'Hot' } as const;

function Stand({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<LemonState>(null as unknown as LemonState);
  const easy = isEntry();
  useMoney('HK$');
  if (!s.current) s.current = newLemonade(rng, easy ? 'entry' : 'advanced');
  const DAYS = s.current.total;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'You have one stand and HK$300. Look at the weather, make enough cups, then open. Leftover lemonade is poured away.' : 'One stand, HK$300 and ten days. Make cups to match the forecast (leftovers are poured away), price near what your recipe is worth, and grow.', tone: 'info' });
  const over = useRef(false);
  const puff = useRef(0);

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
          {!easy && (
            <>
              <span>Franchise royalties</span>
              <b>{hk(v.royalties)}</b>
            </>
          )}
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
    if (sold) puff.current = 0.25;
    else puff.current = Math.max(0, puff.current - dt);
    if (dayOver(v)) {
      const d = v.day;
      const t = v.today;
      const left = v.left;
      const cup = cupCost(v);
      const rep = v.rep;
      const price = v.price;
      closeDay(v);
      const p = Math.round(t.revenue + t.royalty - t.costs);
      book(`Day ${d + 1}`, p, 'Profit today');
      call('Cups poured away', -left * cup);
      call('Customers you ran out on', -t.missed * Math.max(0, price - cup));
      call('Franchise royalties', t.royalty);
      if (finished(v)) return finishRun();
      const extra = t.missed > 10 ? ` ${t.missed} customers found you sold out.` : left > 10 ? ` ${left} cups poured away.` : '';
      setNote({ stamp: p < 0 ? 'Loss' : t.missed > 10 ? 'Sold out' : left > 15 ? 'Too many cups' : 'Good day', rows: Math.round(rep * 100) !== Math.round(v.rep * 100) ? [{ label: 'Reputation', from: `${Math.round(rep * 100)}%`, to: `${Math.round(v.rep * 100)}%`, tone: v.rep > rep ? 'good' : 'bad' }] : undefined, text: `Day ${d + 1}: sold ${t.sold} cups${t.royalty ? `, royalties ${hk(t.royalty)}` : ''}, profit ${hk(p)}.${extra}${v.day === v.rivalDay ? ` A big chain opens next door today, selling at ${hk(RIVAL_PRICE)} a cup.` : ''}${v.day === v.heatwave[0] ? ' Heatwave coming: two scorching days!' : ''}${v.day === v.frost ? ` Frost has hit the lemon groves: every cup costs ${Math.round((FROST - 1) * 100)}% more for ${FROST_DAYS} days.` : v.frost >= 0 && v.day === v.frost - 1 ? ' Farmers warn of frost tomorrow, which would push lemon prices up.' : ''}`, tone: p >= 0 ? 'good' : 'bad' });
      refresh();
    } else if (Math.floor((v.t - dt) * 4) !== Math.floor(v.t * 4)) refresh();
  }, true);

  const open = () => {
    const v = s.current;
    if (v.phase !== 'morning' || over.current) return;
    const want = forecastCustomers(v);
    guard(
      v.price < cupCost(v) * 1.3
        ? { title: 'That price is too low', text: `Each cup costs you ${hk(cupCost(v))}. At ${hk(v.price)}, you earn almost nothing after rent.` }
        : v.price > fairPrice(v) * 1.35
          ? { title: 'That is a high price', text: `People think this lemonade is worth about ${hk(fairPrice(v))}. At ${hk(v.price)}, most of them walk past.` }
          : v.cups > want * 1.5 + 10
            ? { title: 'That is a lot of cups', text: `About ${want} people will want one today, and you are making ${v.cups}. The rest get poured away.` }
            : v.cups < want * 0.6 && v.cash > v.cups * cupCost(v) + rent(v) * 2 + 20 * cupCost(v) && { title: 'You will run out', text: `About ${want} people will want a cup, and you are making ${v.cups}.` },
      start,
    );
  };
  const start = () => {
    const v = s.current;
    if (v.phase !== 'morning' || over.current) return;
    const want = v.cups;
    openDay(v);
    playSfx('pop');
    if (v.sourPending) setNote({ stamp: 'Sour batch', text: 'This batch tastes awful! The lemons were bad. Pour it away and remake it with fresh lemons, or sell it and hope nobody notices?', tone: 'bad' });
    else setNote(v.cups < want ? { text: `You could only afford ${v.cups} cups today, keeping tomorrow's rent aside.`, tone: 'bad' } : null);
    refresh();
  };
  const sour = (pour: boolean) =>
    guard(!pour && { title: 'People will notice', text: `Making it again costs ${hk(remakeCost(s.current))} once. Selling it sour costs you a quarter of your reputation, and fewer customers every day after.` }, () => decide(pour));
  const decide = (pour: boolean) => {
    const v = s.current;
    if (pour) {
      pourSour(v);
      book('The sour batch', -v.pouredSour, 'Made again');
      setNote(v.left < v.cups ? { text: `Poured away, but you could only afford to remake ${v.left} cups. Reputation safe.`, tone: 'info' } : { stamp: 'Good call', text: `Poured away and made again. It cost ${hk(v.pouredSour)}, and your reputation is safe.`, tone: 'good' });
    } else {
      sellSour(v);
      playSfx('wrong');
      setNote({ stamp: 'Bad call', text: 'Customers pull faces, and word gets around. Your reputation will drop tonight.', tone: 'bad' });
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
  const grow = (what: 'stand' | 'franchise' | 'rival', rate?: number) => {
    const v = s.current;
    const ok = what === 'stand' ? openStand(v) : what === 'franchise' ? buyFranchise(v, rate) : buyRival(v);
    playSfx(ok ? 'cash' : 'wrong');
    if (ok) setNote(what === 'stand' ? { stamp: 'New stand', text: `Stand ${v.stands} opens! More customers, and ${hk(STAND_RENT)} more rent a day.`, tone: 'good' } : what === 'franchise' ? { stamp: 'Franchising', text: `From tomorrow, people start opening stands under your name and pay you ${Math.round(v.royaltyRate * 100)}% of their takings, as long as your reputation stays good.`, tone: 'good' } : { stamp: 'Bought out', text: `You own the rival chain now: ${BUYOUT_STANDS} more stands and no more cut-price competition.`, tone: 'good' });
    else setNote({ text: what === 'stand' ? `You need ${hk(standNeeds(v))}: the stand plus enough to stock every stand tomorrow.` : 'Not enough cash yet.', tone: 'bad' });
    refresh();
  };

  useNow(() => {
    const c = s.current;
    if (c.sourPending) return 'Pour it away and make it again. It costs a little now, and keeps your customers.';
    if (c.phase === 'open') return c.left ? 'Watch the cups sell. If they go very fast, put the price up a little.' : 'You sold out. Make more cups tomorrow.';
    if (c.cash >= standNeeds(c) && c.day < c.total - 2) return 'You have enough to open another stand. More stands sell more cups.';
    const want = forecastCustomers(c);
    if (Math.abs(c.price - fairPrice(c)) > 3) return `Set your price near ${hk(fairPrice(c))}. That is what people think this lemonade is worth.`;
    const best = Math.max(BATCH, Math.round(want / BATCH) * BATCH);
    if (Math.abs(best - c.cups) >= BATCH) return c.cash < best * cupCost(c) + 2 * rent(c) ? 'You cannot afford enough cups for everyone yet. Make as many as you can.' : `About ${want} people will want one, so make ${best} cups.`;
    return 'Everything looks right. Open the stand.';
  });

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
    { label: 'Cash', icon: '💰', value: v.cash, fill: Math.min(1, Math.max(0, v.cash / 8000)), text: hk(v.cash), tone: v.cash < 100 ? 'bad' : 'good', purse: true },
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
        <News note={note} />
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
            <div className={cls('le-stand', puff.current > 0 && 'sell')}>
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
      <News note={note} />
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
          {(Object.keys(RECIPES) as Recipe[]).filter((r) => !easy || r !== 'watery').map((r) => (
            <button key={r} type="button" className={cls('btn small', v.recipe === r && 'primary')} onClick={() => recipe(r)}>
              {RECIPES[r].name}: {hk(costOf(v, r))} a cup
            </button>
          ))}
          {frosty(v) && <span className="tiny sk-warn">Frost: lemons cost {Math.round((FROST - 1) * 100)}% more until day {v.frost + FROST_DAYS}.</span>}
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
            {easy ? 'About' : 'Forecast: about'} {exp} customers at this price · cost {hk(v.cups * cupCost(v) + rent(v))} with rent
          </span>
          {easy && <Light tone={v.cups < exp * 0.75 ? 'warn' : v.cups > exp * 1.35 + 8 ? 'bad' : 'good'} text={v.cups < exp * 0.75 ? 'You may run out' : v.cups > exp * 1.35 + 8 ? 'Too many cups' : 'About right'} />}
          {priceBox}
        </div>
        <div className="le-col">
          <b className="small">Grow</b>
          <button type="button" className="btn small" onClick={() => grow('stand')} disabled={v.cash < standNeeds(v)}>
            Open a stand: {hk(v.standCost)}
          </button>
          {v.cash < standNeeds(v) && <span className="tiny muted">Needs {hk(standNeeds(v))} in cash, so you can still stock every stand tomorrow.</span>}
          {!easy && !canFranchise(v) && <span className="tiny muted">{v.franchise ? `Franchising at a ${Math.round(v.royaltyRate * 100)}% royalty: ${v.franchisees} open` : `Franchising starts on day ${FRANCHISE_FROM + 1}`}</span>}
          {canFranchise(v) && (
            <>
              <span className="tiny">Sell franchises for {hk(FRANCHISE_COST)}. Your royalty:</span>
              <span className="le-roy">
                {ROYALTIES.map((r) => (
                  <button key={r} type="button" className="btn small" onClick={() => grow('franchise', r)} disabled={v.cash < FRANCHISE_COST}>
                    {Math.round(r * 100)}%
                  </button>
                ))}
              </span>
              <span className="tiny muted">A lower royalty brings people in faster.</span>
            </>
          )}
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
