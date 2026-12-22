'use client';
/**
 * Backpacker Dash (Map & Travel): five cities in seven days. In each city get local money, take
 * or skip the sights (paying in the local currency, or not), then pick the next leg: bus, train or
 * flight. The clock never stops. Model: src/game/sims/backpacker.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { ATM_FEE, CITIES, CITY_SECS, DCC, MIN_STAY, MODES, MONEY, START, TRAVEL_SECS, advance, buy, chooseMoney, city, costUsd, dashScore, depart, fmt, newDash, offer, routes, takeaway, type DashState, type MoneyWay, type Offer, type Route } from '@/game/sims/backpacker';
import { Debrief, Light, Meters, News, Progress, book, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const usd = (v: number, cents = false) => `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
const clock = (h: number) => `Day ${Math.min(7, Math.floor((h - 9) / 24) + 1)}, ${String(Math.floor(h % 24)).padStart(2, '0')}:00`;

export default function Backpacker(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Dash key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Dash({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<DashState>(null as unknown as DashState);
  const easy = isEntry();
  if (!s.current) s.current = newDash(easy ? 'entry' : 'advanced');
  const { goal: GOAL, hours: HOURS, budget: BUDGET } = s.current;
  const slow = easy ? 1.4 : 1;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [legs, setLegs] = useState<Route[]>(() => routes(s.current, rng));
  const [deal, setDeal] = useState<Offer | null>(null);
  const [note, setNote] = useState<Note | null>({ text: `You're in London with ${usd(BUDGET)}. Visit ${GOAL} more cities before ${easy ? 'your five days are up' : 'the week is out'}.`, tone: 'info' });
  const acc = useRef(0);
  const dealT = useRef(1);
  const id = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    onEnd({
      score: dashScore(v),
      won: !v.lost,
      icon: v.lost ? '💸' : dashScore(v) >= 85 ? '🏆' : '🧳',
      title: v.lost ? `Trip over: ${v.visited.length} of ${GOAL} cities` : `${GOAL} cities in ${Math.ceil((v.hour - 9) / 24)} days, ${usd(v.usd)} left`,
      cause: v.lost?.cause,
      takeaway: takeaway(v),
      summary: `${v.visited.length} cities, ${v.memories} memories, ${usd(v.usd)} left.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    acc.current += dt / (v.moving ? TRAVEL_SECS : CITY_SECS * slow);
    while (acc.current >= 1 && !over.current) {
      acc.current -= 1;
      const ev = advance(v, 1);
      if (ev === 'arrived') {
        const c = city(v.at);
        playSfx('coin');
        setNote({ stamp: 'Arrived', rows: !easy && Math.abs(v.drift - 1) > 0.02 ? [{ label: 'Things here cost you', from: '100%', to: `${Math.round(v.drift * 100)}%`, tone: v.drift > 1 ? 'bad' : 'good' }] : undefined, text: v.done ? `You made it to ${c.name}: that's ${GOAL} cities!` : `Welcome to ${c.name}! Prices here are in ${c.cur} (${c.rate} to the dollar). How will you pay?`, tone: 'good' });
        setLegs(routes(v, rng));
        setDeal(null);
        dealT.current = 1.5;
      } else if (ev === 'night') {
        const c = city(v.at);
        setNote({ text: `A night in a ${c.name} hostel: ${fmt(c.bed, c)} (${usd(costUsd(c.bed, c, v.way, false, v.drift))}).`, tone: 'info' });
        flash(-costUsd(c.bed, c, v.way, false, v.drift), undefined, true);
      }
      if (v.done || v.lost) finishRun();
    }
    if (!v.moving && v.way) {
      dealT.current -= dt;
      if (dealT.current <= 0) {
        setDeal(offer(v, rng, id.current++));
        dealT.current = easy ? 7 : 4;
      }
    }
    refresh();
  }, true);

  const getMoney = (w: MoneyWay) => guard(w === 'kiosk' && { title: 'No fee is not free', text: 'Kiosks hide the cost in a bad rate. For every $100 you change, about $9 disappears.' }, () => cashOut(w));
  const cashOut = (w: MoneyWay) => {
    chooseMoney(s.current, w);
    setNote(w === 'kiosk' ? { stamp: 'Bad rate', text: 'The board said "no fee", but the rate is about 9% worse than the real one.', tone: 'bad' } : w === 'atm' ? { stamp: 'Good call', text: `One ${usd(ATM_FEE)} fee, then the real rate on everything here.`, tone: 'good' } : { stamp: 'Card it is', text: 'You pay 3% extra on everything. Fine for a short stop, dearer if you buy a lot.', tone: 'info' });
    if (w === 'atm') call('Fees and bad rates', -ATM_FEE);
    playSfx('click');
    dealT.current = 0.6;
    refresh();
  };
  const take = (inDollars: boolean) => {
    const v = s.current;
    if (!deal) return;
    const cost = costUsd(deal.local, city(v.at), v.way, inDollars, v.drift);
    guard(
      inDollars
        ? { title: 'Pay in local money', text: `When a machine abroad offers to charge you in dollars, it uses its own bad rate. You would pay about ${Math.round(DCC * 100)}% extra.` }
        : v.usd - cost < 90 && { title: 'Your money is getting low', text: `You would have ${usd(v.usd - cost)} left, and you still need tickets, food and beds.` },
      () => payFor(inDollars),
    );
  };
  const payFor = (inDollars: boolean) => {
    const v = s.current;
    if (!deal) return;
    const c = city(v.at);
    const paid = costUsd(deal.local, c, v.way, inDollars, v.drift);
    const fair = (deal.local / c.rate) * v.drift;
    buy(v, deal, inDollars);
    flash(-paid, deal.name, true);
    call('Fun things to do', -fair);
    call('Fees and bad rates', fair - paid);
    setNote(inDollars ? { stamp: 'Overcharged', text: `${deal.name}: charged ${usd(paid, true)} in dollars. The machine's rate added ${Math.round(DCC * 100)}%.`, tone: 'bad' } : { stamp: `+${deal.memories} ${deal.memories === 1 ? 'memory' : 'memories'}`, text: `${deal.name}: paid ${fmt(deal.local, c)} (${usd(paid, true)}).`, tone: 'good' });
    setDeal(null);
    dealT.current = 2.5;
  };
  const skip = () => {
    setDeal(null);
    dealT.current = 1.2;
  };
  const go = (r: Route) => {
    const v = s.current;
    const left = v.usd - r.usd - r.bag;
    const cheap = legs.filter((x) => x.to === r.to).reduce((a, b) => (a.usd + a.bag < b.usd + b.bag ? a : b));
    guard(left < 60 && v.visited.length < GOAL - 1 && cheap !== r && { title: 'That ticket takes most of your money', text: `You would have ${usd(left)} left. ${MODES[cheap.mode].name} costs ${usd(cheap.usd + cheap.bag)}.` }, () => leave(r));
  };
  const leave = (r: Route) => {
    const v = s.current;
    if (!depart(v, r, rng)) return;
    book(`${MODES[r.mode].name} to ${city(r.to).name}`, -(r.usd + r.bag), `${MODES[r.mode].name} ticket`, true);
    setDeal(null);
    const m = v.moving!;
    setNote({ stamp: m.delay ? 'Delayed' : 'On the way', text: `${MODES[r.mode].name} to ${city(r.to).name}: ${usd(r.usd + r.bag)}${r.bag ? ` (incl. ${usd(r.bag)} bag fee)` : ''}, ${r.hours} hours${m.delay ? `. Delayed ${m.delay} more hours!` : ''}.`, tone: m.delay ? 'bad' : 'info' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      if (v.moving) return;
      const k = e.key.toLowerCase();
      if (!v.way && ['1', '2', '3'].includes(k)) getMoney((['card', 'atm', 'kiosk'] as MoneyWay[])[Number(k) - 1]);
      else if (deal && (k === 'arrowleft' || k === 'l')) take(false);
      else if (deal && (k === 'arrowdown' || k === 's')) skip();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    if (c.moving) return 'Sit back until you arrive.';
    if (!c.way) return `Take cash from the bank machine: one ${usd(ATM_FEE)} fee and then the real rate. The kiosk is the worst deal.`;
    const daysLeft = (HOURS + 9 - c.hour) / 24;
    if (c.stay >= MIN_STAY) return daysLeft < (GOAL - c.visited.length) * 1.3 ? 'Time is short. Take a train or a flight to the nearest city.' : 'You can leave now. A bus or train to the nearest city saves money.';
    if (deal) return costUsd(deal.local, city(c.at), c.way, false, c.drift) > c.usd * 0.08 ? 'This one is pricey for what it is. Skip it unless you have plenty left.' : `Good value. Pay in ${city(c.at).cur}, never in dollars.`;
    return 'Look around until you can travel on. Cheap sights are worth it.';
  });

  const v = s.current;
  const here = city(v.at);
  const pos = v.moving ? (() => {
    const a = here, b = city(v.moving.route.to);
    const total = v.moving.route.hours + v.moving.delay;
    const f = Math.max(0, Math.min(1, 1 - v.moving.left / total));
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  })() : { x: here.x, y: here.y };
  const meters: MeterSpec[] = [
    { label: 'Money', icon: '💵', value: v.usd, fill: v.usd / BUDGET, text: usd(v.usd), tone: v.usd < 120 ? 'bad' : v.usd < 250 ? 'warn' : 'good', purse: true },
    { label: 'Cities', icon: '📍', value: v.visited.length, fill: v.visited.length / GOAL, text: `${v.visited.length}/${GOAL}` },
    { label: 'Memories', icon: '🎟', value: v.memories, fill: v.memories / 18, text: `${v.memories}` },
    { label: 'Fees paid', icon: '🧾', value: v.spent.fees, fill: v.spent.fees / 60, text: usd(v.spent.fees), tone: v.spent.fees > 25 ? 'bad' : 'good' },
  ];
  const byCity = CITIES.filter((c) => legs.some((r) => r.to === c.id));
  const canGo = v.stay >= MIN_STAY;
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.hour - 9) / HOURS} label={`${clock(v.hour)} · ${Math.max(0, Math.ceil((HOURS + 9 - v.hour) / 24 * 10) / 10)} days left`} />
      <News note={note} />
      <div className="bp-wrap">
        <div className="bp-map" aria-hidden="true">
          {CITIES.map((c) => (
            <span key={c.id} className={cls('bp-city', c.id === START && 'start', v.visited.includes(c.id) && 'seen', !v.moving && c.id === v.at && 'here')} style={{ left: `${c.x}%`, top: `${c.y}%` }}>
              <i />
              <b>{c.name}</b>
            </span>
          ))}
          <span className="bp-me" style={{ left: `${pos.x}%`, top: `${pos.y}%` }}>
            {v.moving ? MODES[v.moving.route.mode].icon : '🧳'}
          </span>
        </div>
        <div className="col" style={{ gap: 8 }}>
          {v.moving ? (
            <div className="bk-app">
              <b>
                {MODES[v.moving.route.mode].icon} On the {MODES[v.moving.route.mode].name.toLowerCase()} to {city(v.moving.route.to).name}
              </b>
              <span className="small">{Math.ceil(v.moving.left)} hours to go. Food on the way still costs money.</span>
            </div>
          ) : !v.way ? (
            <div className="bk-app">
              <b>Get some {here.cur} for {here.name}</b>
              <span className="tiny muted">A night's bed here is {fmt(here.bed, here)} (about {usd((here.bed / here.rate) * v.drift)} at the real rate).</span>
              {(['card', 'atm', 'kiosk'] as MoneyWay[]).map((w, i) => (
                <button key={w} type="button" className="ll-app" onClick={() => getMoney(w)}>
                  <b>
                    {i + 1}. {MONEY[w].name}
                  </b>
                  {easy && <Light tone={w === 'atm' ? 'good' : w === 'card' ? 'warn' : 'bad'} text={`$100 of money costs you ${usd({ atm: 105, card: 103, kiosk: 109 }[w])}`} />}
                  <span className="tiny">{MONEY[w].how}{w === 'atm' ? ` (${usd(ATM_FEE)} now)` : ''}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="bk-app">
                {deal ? (
                  <>
                    <b>
                      <span aria-hidden="true">{deal.icon}</span> {deal.name}
                    </b>
                    <span className="tiny muted">+{deal.memories} memories. The card machine offers to charge you in dollars.</span>
                    <div className="lf-choices">
                      <button type="button" className="lf-choice right" onClick={() => take(false)}>
                        Pay {fmt(deal.local, here)}
                      </button>
                      <button type="button" className="lf-choice right" onClick={() => take(true)}>
                        Pay {usd(costUsd(deal.local, here, v.way, true, v.drift), true)}
                      </button>
                      <button type="button" className="lf-choice left" onClick={skip}>
                        Skip
                      </button>
                    </div>
                  </>
                ) : (
                  <span className="small muted">Exploring {here.name}…</span>
                )}
              </div>
              <div className="bk-app bp-legs">
                <b>{canGo ? 'Next stop' : `Explore ${Math.ceil(MIN_STAY - v.stay)} more hours before you can leave`}</b>
                {byCity.map((c) => (
                  <div key={c.id} className="bp-leg">
                    <span className="small">
                      <b>{c.name}</b>
                    </span>
                    {legs
                      .filter((r) => r.to === c.id)
                      .map((r) => (
                        <button key={r.mode} type="button" className="btn small" disabled={!canGo || v.usd < r.usd + r.bag} onClick={() => go(r)} title={MODES[r.mode].name}>
                          <span aria-hidden="true">{MODES[r.mode].icon}</span> {r.hours}h · {usd(r.usd + r.bag)}
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
