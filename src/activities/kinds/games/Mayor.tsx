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
  BOND_RATE,
  DEBT_LIMIT,
  MONTHS,
  MONTH_SECONDS,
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
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const k = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v) / 1000).toLocaleString('en-US')}k`;

export default function Mayor(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <City key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function City({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<MayorState>(newCity(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [tool, setTool] = useState<Service>('park');
  const [card, setCard] = useState<EventCard | null>(null);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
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
        playSfx(ev.kind === 'storm' ? 'wrong' : 'tick');
        refresh();
      }
    }
    if (t.current >= MONTH_SECONDS) {
      t.current = 0;
      // A storm left unanswered at month's end is paid however it can be
      if (card?.kind === 'storm') payStorm(v, card, 'cash');
      if (card) setCard(null);
      endMonth(v);
      refresh();
      if (v.lost || v.month >= MONTHS) finishRun();
    } else if (Math.floor((t.current - dt) * 2) !== Math.floor(t.current * 2)) refresh();
  }, true);

  const v = s.current;
  const onTile = (i: number) => {
    if (over.current) return;
    const tile = v.tiles[i];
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
      playSfx('pop');
      setNote({ text: `Closed the ${was} in ${tile.name}: no more upkeep there, but people there are less happy.`, tone: 'info' });
    } else if ((armed.current = null), build(v, i, tool)) {
      playSfx('coin');
      setNote({ text: `${SERVICES[tool].name} built in ${tile.name}. Upkeep ${k(SERVICES[tool].upkeep)} a month.`, tone: 'good' });
      if (card?.kind === 'petition' && card.tile === i && card.want === tool) setCard(null);
    } else {
      playSfx('wrong');
      setNote({ text: `Not enough in the treasury for a ${SERVICES[tool].name} (${k(SERVICES[tool].build)}).`, tone: 'bad' });
    }
    refresh();
  };

  const net = monthlyRevenue(v) - monthlyUpkeep(v) - v.debt * (BOND_RATE / 12);
  const meters: MeterSpec[] = [
    { label: 'Happiness', icon: '😊', value: v.happy, fill: v.happy / 100, text: `${v.happy}`, tone: v.happy < 35 ? 'bad' : v.happy < 50 ? 'warn' : 'good' },
    { label: 'Treasury', icon: '🏛️', value: v.treasury, fill: v.treasury / 600_000, text: k(v.treasury) },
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
            {(Object.keys(SERVICES) as Service[]).map((sv) => (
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
          <label className="bk-rate">
            <span className="row between">
              <b className="small">Property tax rate</b>
              <b>{v.tax.toFixed(2)}%</b>
            </span>
            <input type="range" min={0.4} max={2.2} step={0.05} value={v.tax} onChange={(e) => (setTax(v, Number(e.target.value)), refresh())} />
            <span className="tiny muted">Brings in {k(monthlyRevenue(v))} a month. Above 1% people grumble; well above, they leave.</span>
          </label>
          {card && <EventView card={card} s={v} onDone={(text, tone) => (setCard(null), setNote({ text, tone }), refresh())} />}
          {note && !card && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
          <span className="tiny muted">Pick a service, then tap a neighbourhood to build it. Tap a built service to close it.</span>
        </div>
      </div>
    </>
  );
}

function EventView({ card, s, onDone }: { card: EventCard; s: MayorState; onDone: (text: string, tone: 'good' | 'bad' | 'info') => void }) {
  if (card.kind === 'storm')
    return (
      <div className="bk-app my-event bad">
        <b>🌪️ Storm damage: {k(card.cost)} to repair</b>
        <span className="small">{card.tiles.map((i) => s.tiles[i].name).join(', ')} hit. Damaged neighbourhoods are unhappy until it's fixed.</span>
        <div className="my-choices">
          <button type="button" className="btn small green" disabled={s.treasury < card.cost} onClick={() => (payStorm(s, card, 'cash'), playSfx('cash'), onDone(`Paid ${k(card.cost)} from the treasury.`, 'info'))}>
            Pay from treasury
          </button>
          <button type="button" className="btn small blue" onClick={() => (payStorm(s, card, 'bond'), playSfx('coin'), onDone(`Issued a ${k(card.cost)} city bond at ${(BOND_RATE * 100).toFixed(0)}%: repairs now, interest every month.`, 'info'))}>
            Borrow (bond at {(BOND_RATE * 100).toFixed(0)}%)
          </button>
          <button type="button" className="btn small" onClick={() => (payStorm(s, card, 'tax'), playSfx('pop'), onDone('Taxes up 0.3 points to pay for the repairs.', 'bad'))}>
            Raise taxes
          </button>
          <button type="button" className="btn small danger" onClick={() => (payStorm(s, card, 'cut'), playSfx('pop'), onDone('Closed the most expensive service to free up money.', 'bad'))}>
            Close a service
          </button>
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
        <button type="button" className="btn small green" onClick={() => ((s.treasury += card.amount), playSfx('cash'), onDone(`Grant received: +${k(card.amount)}. Build that ${SERVICES[card.condition].name}!`, 'good'))}>
          Accept the grant
        </button>
        <button type="button" className="btn small" onClick={() => onDone('Grant declined.', 'info')}>
          Decline
        </button>
      </div>
    </div>
  );
}
