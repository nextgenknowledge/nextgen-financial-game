'use client';
/**
 * Disaster Year (Insurance Office): pick coverage cards before each season, then roll across a
 * board of everyday risks. Model: src/game/sims/disasterYear.ts.
 */
import { useEffect, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { RERATE, linePremium, INCOME, LINES, LIVING, ROLLS, SEASONS, disasterScore, finished, lossCause, netWorth, newDisaster, premium, roll, setPick, startSeason, takeaway, tick, type DisasterEvent, type DisasterState } from '@/game/sims/disasterYear';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function DisasterYear(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Board key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

function Board({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<DisasterState | null>(null);
  if (!s.current) s.current = newDisaster(makeRng(seed), { rerate: activeUnlocks('disaster-year').length > 0 });
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `Two years, eight seasons. Before each season, pick your cover: every card costs a premium each season, and you pay the deductible when something happens. Then roll across the board.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current!;
    const score = disasterScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🛡' : score >= 45 ? '☀' : '🌧',
      title: `After two years you're worth ${usd(netWorth(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Premiums paid</span>
          <b>{usd(v.premiums)}</b>
          <span>Deductibles and bills you paid</span>
          <b>{usd(v.outOfPocket)}</b>
          <span>Claims your insurers paid</span>
          <b>{usd(v.claimsPaid)}</b>
          {v.uncovered.map((u, i) => (
            <span key={i} style={{ display: 'contents' }}>
              <span>No cover: {u.label}</span>
              <b className="bad">-{usd(u.cost)}</b>
            </span>
          ))}
          {v.debt > 0 && (
            <>
              <span>Credit card debt</span>
              <b className="bad">-{usd(v.debt)}</b>
            </>
          )}
        </div>
      ),
      summary: `Survived two years of disasters, worth ${usd(netWorth(v))}.`,
    });
  };

  const react = (ev: DisasterEvent[]) => {
    const v = s.current!;
    for (const e of ev) {
      if (e.kind === 'land') {
        if (e.tile.kind === 'risk') {
          playSfx(e.covered ? 'pop' : 'wrong');
          setNote(e.covered ? { text: `${e.tile.label}. Insurance paid ${usd(e.covered)}; you paid the ${usd(e.paid)} deductible.${e.rerated ? ` Because you claimed, this cover now costs ${RERATE * 100}% more every season.` : ''}`, tone: 'good' } : { text: `${e.tile.label}: you pay all ${usd(e.paid)}.${e.tile.line === 'flood' && v.pick.renters && !v.pick.flood ? ' Renters insurance does not cover floods.' : ''}${e.tile.line === 'car' && e.paid >= 1000 ? ' Liability only pays for the other car, not yours.' : ''}`, tone: e.paid >= 1000 ? 'bad' : 'info' });
        } else if (e.tile.kind === 'bonus') (playSfx('cash'), setNote({ text: e.tile.label, tone: 'good' }));
      } else if (e.kind === 'season') setNote({ text: `${SEASON_NAMES[(e.season - 1) % 4]} is coming. Change your cover if you want, then start the season.`, tone: 'info' });
    }
  };

  useGameClock((dt) => {
    const v = s.current!;
    if (over.current) return;
    const ev = tick(v, dt);
    react(ev);
    if (finished(v)) return finishRun();
    if (ev.length) refresh();
  }, true);

  const go = () => {
    const v = s.current!;
    if (v.phase === 'plan') {
      startSeason(v);
      playSfx('cash');
      setNote({ text: `Season paid: ${usd(INCOME - LIVING)} left after rent and food, minus ${usd(premium(v))} in premiums. Rolling...`, tone: 'info' });
    } else if (v.phase === 'roll') {
      playSfx('click');
      react(roll(v));
      if (finished(v)) return finishRun();
    }
    refresh();
  };
  const cycle = (i: number) => {
    const v = s.current!;
    const l = LINES[i];
    setPick(v, l.id, v.pick[l.id] + 1);
    playSfx('click');
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current!;
      const k = e.key.toLowerCase();
      const i = ['1', '2', '3', '4', '5'].indexOf(k);
      if (v.phase === 'plan' && i >= 0) cycle(i);
      else if (k === 'enter' || k === ' ') go();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const season = Math.min(v.season, SEASONS);
  const tiles = v.board[season - 1];
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 8000)), text: usd(v.cash), tone: v.cash < 1000 ? 'warn' : undefined },
    { label: 'Card debt', icon: '💳', value: v.debt, fill: Math.min(1, v.debt / 10000), text: usd(v.debt), tone: v.debt > 0 ? 'bad' : 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(season - 1 + (v.phase === 'roll' ? v.roll / ROLLS : 0)) / SEASONS} label={`Year ${Math.ceil(season / 4)}, ${SEASON_NAMES[(season - 1) % 4]} · cover costs ${usd(premium(v))} a season`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="dy-board">
        {tiles.map((t, i) => {
          const seen = v.phase === 'roll' ? i < v.roll : false;
          return (
            <span key={i} className={cls('dy-tile', seen && 'seen', seen && t.kind === 'risk' && 'hit', v.phase === 'roll' && i === v.roll && 'next')}>
              <span aria-hidden="true">{seen ? t.icon : '🎲'}</span>
              <span className="tiny">{seen ? (t.kind === 'risk' ? usd(t.cost) : t.kind === 'bonus' ? '+$150' : 'Calm') : `Square ${i + 1}`}</span>
            </span>
          );
        })}
      </div>
      {v.phase === 'plan' ? (
        <div className="dy-plan">
          <b className="small">Your cover this season (tap a card or press 1 to 5 to change it)</b>
          {LINES.map((l, i) => {
            const o = l.options[v.pick[l.id]];
            return (
              <button key={l.id} type="button" className={cls('dy-card', o.covers && 'on')} onClick={() => cycle(i)}>
                <span aria-hidden="true">{l.icon}</span>
                <span className="dy-cardtext">
                  <b>
                    {l.name} ({i + 1}): {o.name}
                  </b>
                  <span className="tiny">{o.premium ? `${usd(linePremium(v, l.id, o))} a season${o.deductible ? ` · ${usd(o.deductible)} deductible` : ''}` : 'Free'}</span>
                  {l.id === 'renters' && <span className="tiny muted">Covers theft and fire. Fine print: floods are not covered.</span>}
                  {l.id === 'car' && v.pick.car === 0 && <span className="tiny muted">Pays the other driver if you crash, but not your own car.</span>}
                </span>
              </button>
            );
          })}
          <button type="button" className="btn" onClick={go}>
            Start the season (Enter): {usd(premium(v))} in premiums
          </button>
        </div>
      ) : (
        <button type="button" className="btn" onClick={go} disabled={v.phase !== 'roll'}>
          Roll now (Space)
        </button>
      )}
    </>
  );
}
