'use client';
/** Compound Runner (Coin Arcade): grab coins, dodge impulse-buy shops; the pot grows every few seconds. */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CABINET_SECONDS, GROWTH, LANES, newRunner, runnerScore, stepRunner, type RunnerState } from '@/game/sims/arcade';
import { Debrief, Meters, call, flash, isEntry, useGameClock, useNow, useRuns, type MeterSpec } from '../kit';

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;

export default function CompoundRunner(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Track key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Track({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<RunnerState>(null as unknown as RunnerState);
  const easy = isEntry();
  if (!s.current) s.current = newRunner(easy ? 'entry' : 'advanced');
  const id = useRef(0);
  const over = useRef(false);
  const [pop, setPop] = useState<string | null>(null);
  const [, bump] = useState(0);

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    const r = stepRunner(v, dt, rng, () => id.current++);
    if (r.got === 'coin') playSfx('coin');
    if (r.got === 'shop') {
      flash(-(r.bite ?? 0), 'Impulse buy', true);
      setPop(`Impulse buy! −${easy ? 12 : 20}% of your pot`);
    }
    if (r.grew) {
      flash(r.grew, 'Growth', true);
      setPop(`Growth: +${usd(r.grew)}`);
    }
    if (r.fell) {
      flash(-r.fell, 'The market dropped 30%');
      setPop('Market drop! Keep saving: it grows back');
    }
    if (v.t >= CABINET_SECONDS) {
      over.current = true;
      call('Coins you saved', v.saved);
      call('Growth on top', v.growth);
      call('Impulse buys', -v.spent);
      if (v.crashed) call('The market drop', -v.crashed);
      const share = v.saved > 0 ? Math.round((v.growth / v.saved) * 100) : 0;
      onEnd({
        score: runnerScore(v),
        won: v.pot > 0,
        icon: '🏃',
        title: `Pot: ${usd(v.pot)}`,
        cause: v.spent > v.pot ? `Impulse buys took ${usd(v.spent)}, more than you ended with.` : undefined,
        takeaway: `You put in ${usd(v.saved)} and growth added ${usd(v.growth)} on top, ${share}% more without lifting a finger. Money saved early grows the longest, because growth earns growth.${v.crashed ? ` The market drop took ${usd(v.crashed)}, but whatever stayed in kept growing.` : ''}`,
        summary: `Pot ${usd(v.pot)}.`,
      });
    }
    bump((n) => n + 1);
  }, true);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') v.lane = Math.max(0, v.lane - 1);
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') v.lane = Math.min(LANES - 1, v.lane + 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  }, []);
  useEffect(() => {
    if (!pop) return;
    const id2 = setTimeout(() => setPop(null), 900);
    return () => clearTimeout(id2);
  }, [pop]);

  useNow(() => 'Move into the lanes with coins and out of the lanes with shopping bags. Coins you grab early grow the most.');

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Time', icon: '⏱️', value: CABINET_SECONDS - v.t, fill: 1 - v.t / CABINET_SECONDS, text: `${Math.ceil(CABINET_SECONDS - v.t)}s` },
    { label: 'Pot', icon: '💰', value: v.pot, fill: v.pot / 600, text: usd(v.pot), tone: 'good', purse: true },
    { label: 'Put in', icon: '🪙', value: v.saved, fill: v.saved / 400, text: usd(v.saved) },
    { label: 'Growth', icon: '📈', value: v.growth, fill: v.growth / 200, text: `+${usd(v.growth)} · every ${GROWTH.every}s`, tone: 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <div className="cr-track">
        {Array.from({ length: LANES }, (_, l) => (
          <div key={l} className="cr-lane" onClick={() => (v.lane = l)} />
        ))}
        {v.things.map((th) => (
          <span key={th.id} className={cls('cr-thing', th.kind)} style={{ left: `${(th.lane + 0.5) * (100 / LANES)}%`, top: `${th.y * 100}%` }} aria-hidden="true">
            {th.kind === 'coin' ? '🪙' : '🛍️'}
          </span>
        ))}
        <span className="cr-you" style={{ left: `${(v.lane + 0.5) * (100 / LANES)}%` }} aria-hidden="true">
          🏃
        </span>
        {pop && <span className="cr-pop">{pop}</span>}
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
        <button type="button" className="btn big" onClick={() => (v.lane = Math.max(0, v.lane - 1))}>
          ← Left
        </button>
        <button type="button" className="btn big" onClick={() => (v.lane = Math.min(LANES - 1, v.lane + 1))}>
          Right →
        </button>
      </div>
    </>
  );
}
