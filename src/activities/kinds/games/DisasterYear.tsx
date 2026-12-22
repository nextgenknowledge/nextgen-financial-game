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
import { ENROLL, RERATE, linePremium, INCOME, LIVING, locked, rainAhead, waiting, worstCase, disasterScore, finished, lossCause, netWorth, newDisaster, premium, roll, setPick, startSeason, takeaway, tick, type DisasterEvent, type DisasterState } from '@/game/sims/disasterYear';
import { Debrief, Light, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function DisasterYear(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Board key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

function Board({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<DisasterState | null>(null);
  const easy = isEntry();
  if (!s.current) s.current = newDisaster(makeRng(seed), { rerate: activeUnlocks('disaster-year').length > 0, level: easy ? 'entry' : 'advanced' });
  const { seasons: SEASONS, rolls: ROLLS } = s.current;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Pick what to protect, then roll. Cover the things that would cost more than you could ever pay.' : `Six seasons. Pick your cover, then roll. Health plans can only be changed in seasons ${ENROLL.join(' and ')}, and flood cover starts one season after you buy it.`, tone: 'info' });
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
      title: `After ${easy ? 'a year' : 'six seasons'} you're worth ${usd(netWorth(v))}`,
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
      summary: `Survived ${easy ? 'a year' : 'six seasons'} of disasters, worth ${usd(netWorth(v))}.`,
    });
  };

  const react = (ev: DisasterEvent[]) => {
    const v = s.current!;
    for (const e of ev) {
      if (e.kind === 'land') {
        if (e.tile.kind === 'risk') {
          const wait = e.tile.line === 'flood' && v.pick.flood > 0 && !e.covered;
          if (e.covered) (book('Bills insurance paid', e.covered, 'Insurance paid'), call('Your share of bills', -e.paid));
          else if (e.paid >= 1000) book(`No cover: ${v.lines.find((l) => l.id === e.tile.line)?.name.toLowerCase()}`, -e.paid, 'No cover');
          else book('Small bills', -e.paid, undefined, true);
          setNote(e.covered ? { stamp: 'Covered', text: `${e.tile.label}. Insurance paid ${usd(e.covered)}; you paid ${easy ? `the first ${usd(e.paid)}` : `${usd(e.paid)}${e.tile.line === 'health' ? ' (deductible, then your share)' : ', the deductible'}`}.${e.rerated ? ` Because you claimed, this cover now costs ${RERATE * 100}% more every season.` : ''}`, tone: 'good' } : { stamp: e.paid >= 1000 ? 'No cover' : 'Small bill', text: `${e.tile.label}: you pay all ${usd(e.paid)}.${wait ? ' Your flood cover had not started yet.' : ''}${e.tile.line === 'flood' && v.pick.renters && !v.pick.flood ? ' Renters insurance does not cover floods.' : ''}${!easy && e.tile.line === 'car' && e.paid >= 1000 ? ' The cover the law asks for only pays for the other car, not yours.' : ''}`, tone: e.paid >= 1000 ? 'bad' : 'info' });
        } else if (e.tile.kind === 'bonus') (flash(150, 'Extra shift', true), setNote({ stamp: 'Extra pay', text: 'You picked up an extra shift.', tone: 'good' }));
      } else if (e.kind === 'season') setNote(rainAhead(v) ? { stamp: 'Forecast', text: `Heavy rain and floods are forecast for ${SEASON_NAMES[(e.season - 1) % 4].toLowerCase()}. ${v.pick.flood && !waiting(v) ? 'Your flood cover is already running.' : 'Flood cover bought now only starts next season.'}`, tone: 'bad' } : { text: `${SEASON_NAMES[(e.season - 1) % 4]} is coming.${!easy && ENROLL.includes(e.season) ? ' Open enrollment: you can change your health plan.' : ''} Change your cover if you want, then start the season.`, tone: 'info' });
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
    const bare = v.lines.filter((l) => !v.pick[l.id] && worstCase(v, l.id) > Math.max(1000, v.cash));
    guard(v.phase === 'plan' && bare.length > 0 && { title: 'Could you pay for this yourself?', text: `${bare.map((l) => `${l.name}: up to ${usd(worstCase(v, l.id))}`).join('. ')}. You have ${usd(v.cash)}, and no cover for ${bare.length > 1 ? 'these' : 'it'}.` }, next);
  };
  const next = () => {
    const v = s.current!;
    if (v.phase === 'plan') {
      const p = premium(v);
      startSeason(v);
      flash(INCOME - LIVING - p, 'Pay, after costs', true);
      call('Premiums', -p);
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
    const l = v.lines[i];
    if (!l) return;
    if (locked(v, l.id)) {
      playSfx('wrong');
      setNote({ stamp: 'Closed', text: `Health plans can only be changed in open enrollment: seasons ${ENROLL.join(' and ')}.`, tone: 'info' });
      return refresh();
    }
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

  useNow(() => {
    const v = s.current!;
    if (v.phase !== 'plan') return 'Tap Roll now to move to the next square.';
    const big = v.lines.find((l) => !v.pick[l.id] && worstCase(v, l.id) > 1000);
    return big ? `Tap ${big.name} to cover it. A bad day could cost ${usd(worstCase(v, big.id))}.` : v.pick.phone ? 'A broken phone costs $400. You could pay that yourself and save the cover money.' : 'The big things are covered. Start the season.';
  });

  const v = s.current;
  const season = Math.min(v.season, SEASONS);
  const tiles = v.board[season - 1];
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 8000)), text: usd(v.cash), tone: v.cash < 1000 ? 'warn' : undefined, purse: true },
    { label: 'Card debt', icon: '💳', value: v.debt, fill: Math.min(1, v.debt / 10000), text: usd(v.debt), tone: v.debt > 0 ? 'bad' : 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(season - 1 + (v.phase === 'roll' ? v.roll / ROLLS : 0)) / SEASONS} label={`${SEASON_NAMES[(season - 1) % 4]}, season ${season} of ${SEASONS} · cover costs ${usd(premium(v))} a season`} />
      <News note={note} />
      <div className="dy-board" style={{ gridTemplateColumns: `repeat(${ROLLS}, 1fr)` }}>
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
        <div className={cls('dy-plan', !easy && 'five')}>
          <b className="small">{easy ? 'What do you want to protect? Tap a card to change it.' : 'Your cover this season (tap a card or press 1 to 5 to change it)'}</b>
          {v.lines.map((l, i) => {
            const o = l.options[v.pick[l.id]];
            return (
              <button key={l.id} type="button" className={cls('dy-card', o.covers && 'on', locked(v, l.id) && 'locked')} onClick={() => cycle(i)}>
                <span aria-hidden="true">{l.icon}</span>
                <span className="dy-cardtext">
                  <b>
                    {l.name} ({i + 1}): {o.name}
                  </b>
                  <span className="tiny">{o.premium ? `${usd(linePremium(v, l.id, o))} a season${o.deductible ? (easy ? ` · you pay the first ${usd(o.deductible)}` : ` · ${usd(o.deductible)} deductible${o.most ? `, ${usd(o.most)} most` : ''}`) : ''}` : easy ? `A bad day could cost ${usd(worstCase(v, l.id))}` : 'Free'}</span>
                  {locked(v, l.id) && <span className="tiny muted">Locked until open enrollment in season {ENROLL.find((x) => x > season) ?? 'next year'}.</span>}
                  {l.id === 'flood' && <span className="tiny muted">{waiting(v) ? 'Waiting period: this starts next season.' : v.pick.flood ? 'Running.' : 'Starts one season after you buy it.'}</span>}
                  {!easy && l.id === 'renters' && <span className="tiny muted dy-print">Covers theft and fire. Fine print: floods are not covered.</span>}
                  {!easy && l.id === 'car' && v.pick.car === 0 && <span className="tiny muted dy-print">Pays the other driver if you crash, but not your own car.</span>}
                </span>
                {easy && <Light tone={worstCase(v, l.id) < 1000 ? (o.covers ? 'warn' : 'good') : o.covers ? 'good' : 'bad'} text={worstCase(v, l.id) < 1000 ? (o.covers ? 'You could pay this' : 'Small: skip it') : o.covers ? 'Protected' : 'Too big to pay'} />}
              </button>
            );
          })}
          <button type="button" className="btn" onClick={go}>
            Start the season (Enter): {usd(premium(v))} {easy ? 'for cover' : 'in premiums'}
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
