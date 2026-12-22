'use client';
/**
 * Mayor for a Year (Town Hall): a year of running the park's city in about two and a half
 * minutes. Set the tax rate, build services where people need them, answer petitions and grants,
 * and decide how to pay when storms hit. Model: src/game/sims/mayor.ts.
 */
import { useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import {
  DEBT_LIMIT,
  DOWNGRADE_AT,
  EASY_SERVICES,
  JUNK_RATE,
  MONTH_SECONDS as MONTH,
  SERVICES,
  build,
  close,
  endMonth,
  mayorScore,
  monthlyRevenue,
  monthlyUpkeep,
  newCity,
  payStorm,
  rollEvent,
  setTax,
  takeaway,
  tileHappiness,
  type EventCard,
  type MayorState,
  type Service,
} from '@/game/sims/mayor';
import { Debrief, Meters, News, Progress, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const k = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v) / 1000).toLocaleString('en-US')}k`;

export default function Mayor(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <City key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function City({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const MONTH_SECONDS = easy ? MONTH + 2 : MONTH;
  const s = useRef<MayorState>(null as unknown as MayorState);
  if (!s.current) s.current = newCity(rng, easy ? 'entry' : 'advanced');
  const MONTHS = s.current.months;
  /** Remember what a decision did to the city's happiness. */
  const felt = (label: string, was: number) => call(label, s.current.happy - was, 'happiness');
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [tool, setTool] = useState<Service>('park');
  const [card, setCard] = useState<EventCard | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const t = useRef(0);
  const evT = useRef(4);
  const over = useRef(false);
  const armed = useRef<number | null>(null);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    onEnd({
      score: mayorScore(v),
      won: !v.lost,
      icon: v.lost ? '📉' : v.happy >= 65 ? '🏆' : '🏛️',
      title: v.lost ? 'Out of office' : v.happy >= 65 ? 'Re-elected in a landslide' : `Year done: happiness ${v.happy}`,
      cause: v.lost?.cause ?? (v.happy < 50 ? `Happiness ended at ${v.happy}: too few services where people live, or taxes too high.` : undefined),
      takeaway: takeaway(v),
      summary: `Happiness ${v.happy}, debt ${k(v.debt)}.`,
    });
  };

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    t.current += dt;
    evT.current -= dt;
    if (!card && evT.current <= 0) {
      const ev = rollEvent(v, rng);
      evT.current = MONTH_SECONDS / 2;
      if (ev) {
        setCard(ev);
        playSfx(ev.kind === 'storm' ? 'alarm' : 'tick');
        refresh();
      }
    }
    if (t.current >= MONTH_SECONDS) {
      t.current = 0;
      // A storm left unanswered at month's end is paid however it can be
      if (card?.kind === 'storm') payStorm(v, card, 'cash');
      if (card) setCard(null);
      const [gold, owed, rate] = [v.treasury, v.debt, v.bondRate];
      endMonth(v);
      flash(v.treasury - gold - (v.debt - owed), v.treasury - gold - (v.debt - owed) < 0 ? 'You spent more than you collected' : 'Taxes in, services paid', true);
      if (v.bondRate > rate) setNote({ stamp: 'Downgraded', text: `You owe more than ${k(DOWNGRADE_AT)}, so lenders see the city as riskier. All your borrowing now costs ${JUNK_RATE * 100}% a year.`, rows: [{ label: 'Interest', from: `${rate * 100}%`, to: `${v.bondRate * 100}%`, tone: 'bad' }], tone: 'bad' });
      refresh();
      if (v.lost || v.month >= MONTHS) finishRun();
    } else if (Math.floor((t.current - dt) * 2) !== Math.floor(t.current * 2)) refresh();
  }, true);

  const v = s.current;
  const onTile = (i: number) => {
    if (over.current) return;
    const tile = v.tiles[i];
    const cost = SERVICES[tool].build;
    const after = monthlyRevenue(v) - monthlyUpkeep(v) - SERVICES[tool].upkeep;
    guard(
      !tile.service && v.treasury >= cost && (after < 0 ? { title: 'You cannot keep this running', text: `Running it costs ${k(SERVICES[tool].upkeep)} a month. You would spend more than you collect in tax every month.` } : v.treasury - cost < 40_000 && { title: 'That empties the treasury', text: `You would have ${k(v.treasury - cost)} left. If a storm hits, you would have to borrow.` }),
      () => tap(i),
    );
  };
  const tap = (i: number) => {
    const tile = v.tiles[i];
    const [happy, gold] = [v.happy, v.treasury];
    if (tile.service) {
      const was = SERVICES[tile.service].name;
      // Closing takes a second tap, so a stray tap never shuts a school
      if (armed.current !== i) {
        armed.current = i;
        playSfx('tick');
        setNote({ text: `Tap ${tile.name} again to close its ${was} (saves ${k(SERVICES[tile.service].upkeep)} a month, but people there will be less happy).`, tone: 'info' });
        return;
      }
      armed.current = null;
      close(v, i);
      felt(`Closing the ${was}`, happy);
      playSfx('pop');
      setNote({ stamp: 'Closed', rows: [{ label: 'Happiness', from: `${happy}`, to: `${v.happy}`, tone: v.happy < happy ? 'bad' : 'good' }], text: `Closed the ${was} in ${tile.name}: no more upkeep there, but people there are less happy.`, tone: 'info' });
    } else if ((armed.current = null), build(v, i, tool)) {
      felt(`${SERVICES[tool].name} in ${tile.name}`, happy);
      flash(v.treasury - gold, `${SERVICES[tool].name} built`, true);
      setNote({ stamp: v.happy - happy >= 2 ? 'Good spot' : 'Built', text: `${SERVICES[tool].name} in ${tile.name}. It ${v.happy - happy >= 2 ? 'reaches a lot of people' : 'only reaches a few people'} and costs ${k(SERVICES[tool].upkeep)} a month to run.`, rows: [{ label: 'Happiness', from: `${happy}`, to: `${v.happy}`, tone: v.happy > happy ? 'good' : 'warn' }], tone: 'good' });
      if (card?.kind === 'petition' && card.tile === i && card.want === tool) setCard(null);
    } else {
      playSfx('wrong');
      setNote({ text: `Not enough in the treasury for a ${SERVICES[tool].name} (${k(SERVICES[tool].build)}).`, tone: 'bad' });
    }
    refresh();
  };

  const net = monthlyRevenue(v) - monthlyUpkeep(v) - v.debt * (v.bondRate / 12);
  useNow(() => {
    if (card?.kind === 'storm') return v.treasury > card.cost + 40_000 ? 'You have enough in the treasury. Pay for the repairs now, so there is no interest.' : 'The treasury is low. Borrow with a bond and pay it back over the coming months.';
    if (card?.kind === 'grant') return 'Free money for the city. Accept it.';
    if (net < 0) return 'You are spending more than you collect each month. Raise the tax a little, or stop building.';
    // The empty square whose people would gain the most
    const best = v.tiles.map((t, i) => ({ t, i })).filter((x) => !x.t.service && v.tiles.every((y, j) => !y.service || Math.max(Math.abs((j % 5) - (x.i % 5)), Math.abs(Math.floor(j / 5) - Math.floor(x.i / 5))) > 1)).sort((a, b) => b.t.pop - a.t.pop)[0];
    return v.treasury > 110_000 && best ? `Build in ${best.t.name}. Lots of people live there and nothing is close by.` : 'Let the money build up for a month or two before you build again.';
  });
  const meters: MeterSpec[] = [
    { label: 'Happiness', icon: '😊', value: v.happy, fill: v.happy / 100, text: `${v.happy}`, tone: v.happy < 35 ? 'bad' : v.happy < 50 ? 'warn' : 'good' },
    { label: 'Treasury', icon: '🏛️', value: v.treasury, fill: v.treasury / 600_000, text: k(v.treasury), purse: true },
    { label: 'Each month', icon: '📅', value: net, fill: Math.max(0, net) / 60_000, text: `${net >= 0 ? '+' : ''}${k(net)}`, tone: net < 0 ? 'bad' : 'good' },
    { label: 'City debt', icon: '📜', value: v.debt, fill: v.debt / DEBT_LIMIT, text: k(v.debt), tone: v.debt > DEBT_LIMIT * 0.6 ? 'bad' : v.debt > 0 ? 'warn' : 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month + t.current / MONTH_SECONDS) / MONTHS} label={`Month ${Math.min(MONTHS, v.month + 1)} of ${MONTHS}`} />
      <div className="my-wrap">
        <div className="my-grid" role="grid" aria-label="City map">
          {v.tiles.map((tile, i) => {
            const h = tileHappiness(v, i);
            const ask = card?.kind === 'petition' && card.tile === i;
            const hit = card?.kind === 'storm' && card.tiles.includes(i);
            return (
              <button key={tile.name} type="button" className={cls('my-tile', h >= 55 ? 'happy' : h >= 38 ? 'ok' : 'sad', ask && 'ask', hit && 'hit')} onClick={() => onTile(i)} title={`${tile.name}: ${tile.pop.toLocaleString('en-US')} people, happiness ${Math.round(h)}`}>
                <span className="my-name">{tile.name}</span>
                <span className="my-icon" aria-hidden="true">
                  {tile.service ? SERVICES[tile.service].icon : tile.damaged ? '🌪️' : ''}
                </span>
                <span className="my-pop">{(tile.pop / 1000).toFixed(1)}k</span>
              </button>
            );
          })}
        </div>
        <div className="my-side">
          <div className="my-tools">
            {(easy ? EASY_SERVICES : (Object.keys(SERVICES) as Service[])).map((sv) => (
              <button key={sv} type="button" className={cls('rt-option', tool === sv && 'on')} onClick={() => setTool(sv)}>
                <b>
                  {SERVICES[sv].icon} {SERVICES[sv].name}
                </b>
                <span className="tiny">
                  Build {k(SERVICES[sv].build)} · {k(SERVICES[sv].upkeep)}/mo · reaches {SERVICES[sv].reach}
                </span>
              </button>
            ))}
          </div>
          {easy ? (
            <div className="my-choices">
              {([['Low tax', 0.8], ['Normal tax', 1], ['High tax', 1.3]] as [string, number][]).map(([name, r]) => (
                <button key={name} type="button" className={cls('btn small', Math.abs(v.tax - r) < 0.01 && 'gold')} onClick={() => (setTax(v, r), playSfx('click'), refresh())}>
                  {name}
                </button>
              ))}
              <span className="small">
                Brings in {k(monthlyRevenue(v))} a month. High tax makes people unhappy.
              </span>
            </div>
          ) : (
          <label className="bk-rate">
            <span className="row between">
              <b className="small">Property tax rate</b>
              <b>{v.tax.toFixed(2)}%</b>
            </span>
            <input type="range" min={0.4} max={2.2} step={0.05} value={v.tax} onChange={(e) => (setTax(v, Number(e.target.value)), refresh())} />
            <span className="tiny muted">Brings in {k(monthlyRevenue(v))} a month. Above 1% people grumble; well above, they leave.</span>
          </label>
          )}
          {card && <EventView card={card} s={v} easy={easy} onDone={(text, tone, stamp) => (setCard(null), setNote({ text, tone, stamp }), refresh())} />}
          {!card && <News note={note} />}
          <span className="tiny muted">Pick a service, then tap a neighbourhood to build it. Tap a built service to close it.</span>
        </div>
      </div>
    </>
  );
}

function EventView({ card, s, easy, onDone }: { card: EventCard; s: MayorState; easy: boolean; onDone: (text: string, tone: 'good' | 'bad' | 'info', stamp?: string) => void }) {
  if (card.kind === 'storm')
    return (
      <div className="bk-app my-event bad">
        <b>🌪️ Storm damage: {k(card.cost)} to repair</b>
        <span className="small">{card.tiles.map((i) => s.tiles[i].name).join(', ')} hit. Damaged neighbourhoods are unhappy until it's fixed.</span>
        <div className="my-choices">
          <button type="button" className="btn small green" disabled={s.treasury < card.cost} onClick={() => (payStorm(s, card, 'cash'), flash(-card.cost, 'Storm repairs'), onDone(`${k(card.cost)} from the treasury. No debt, no interest.`, 'good', 'Paid'))}>
            Pay from treasury
          </button>
          <button type="button" className="btn small blue" onClick={() => (payStorm(s, card, 'bond'), playSfx('coin'), onDone(`Issued a ${k(card.cost)} city bond at ${(s.bondRate * 100).toFixed(0)}%: repairs now, interest every month until it is paid back.`, 'info', 'Borrowed'))}>
            Borrow (bond at {(s.bondRate * 100).toFixed(0)}%)
          </button>
          {!easy && (
          <>
          <button type="button" className="btn small" onClick={() => (payStorm(s, card, 'tax'), playSfx('pop'), onDone('Taxes up 0.3 points to pay for the repairs.', 'bad', 'Unpopular'))}>
            Raise taxes
          </button>
          <button type="button" className="btn small danger" onClick={() => (payStorm(s, card, 'cut'), playSfx('pop'), onDone('Closed the most expensive service to free up money.', 'bad', 'Unpopular'))}>
            Close a service
          </button>
          </>
          )}
        </div>
      </div>
    );
  if (card.kind === 'petition')
    return (
      <div className="bk-app my-event">
        <b>
          📣 {s.tiles[card.tile].name} asks for a {SERVICES[card.want].name}
        </b>
        <span className="small">Pick {SERVICES[card.want].name} and tap their (flashing) square, or let it go.</span>
        <div className="my-choices">
          <button type="button" className="btn small" onClick={() => onDone(`You turned down ${s.tiles[card.tile].name}.`, 'info')}>
            Not this year
          </button>
        </div>
      </div>
    );
  return (
    <div className="bk-app my-event good">
      <b>
        🎁 State grant: {k(card.amount)} toward a {SERVICES[card.condition].name}
      </b>
      <span className="small">Take it and the money goes into the treasury now.</span>
      <div className="my-choices">
        <button type="button" className="btn small green" onClick={() => ((s.treasury += card.amount), flash(card.amount, 'State grant'), onDone(`Grant received: +${k(card.amount)}. Build that ${SERVICES[card.condition].name}!`, 'good'))}>
          Accept the grant
        </button>
        <button type="button" className="btn small" onClick={() => onDone('Grant declined.', 'info')}>
          Decline
        </button>
      </div>
    </div>
  );
}
