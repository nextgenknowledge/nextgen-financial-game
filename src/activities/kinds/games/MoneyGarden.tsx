'use client';
/**
 * Money Garden (Savings Garden): plant seed money in savings, CDs or an index-fund grove for 25
 * years, ride out storms and pay for emergencies. Model: src/game/sims/moneyGarden.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BEDS, CD_PENALTY, SEED, SEED_SECONDS, YEARS, YEAR_SECONDS, allSavings, cdTotal, cdUnlocked, decideStorm, finished, gardenScore, lossCause, newGarden, payEmergency, plant, takeaway, tick, total, type Bed, type GardenState } from '@/game/sims/moneyGarden';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function MoneyGarden(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Garden key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
/** How many trees to draw for a bed's value (a little grove, not a counter). */
const trees = (v: number) => Math.max(0, Math.min(12, Math.round(Math.sqrt(Math.max(0, v) / 400))));

function Garden({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<GardenState>(newGarden(rng));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `Every few seconds a ${usd(SEED)} seed falls. Plant it in a bed (1, 2 or 3) before it lands in the jar, where it earns nothing. You have ${YEARS} years.`, tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = gardenScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🌳' : '🌱',
      title: `Your garden after ${YEARS} years: ${usd(total(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>You planted</span>
          <b>{usd(v.contributed)}</b>
          <span>Savings / CDs / index</span>
          <b>
            {usd(v.savings)} / {usd(cdTotal(v))} / {usd(v.index)}
          </b>
          {v.jar > 0 && (
            <>
              <span>Left in the jar</span>
              <b className="bad">{usd(v.jar)}</b>
            </>
          )}
          {v.debt > 0 && (
            <>
              <span>Credit card debt</span>
              <b className="bad">-{usd(v.debt)}</b>
            </>
          )}
          <span>All in savings would be</span>
          <b>{usd(allSavings())}</b>
        </div>
      ),
      summary: `Grew a money garden to ${usd(total(v))}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const before = Math.floor(v.seedT * 5);
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'jar') (playSfx('wrong'), setNote({ text: `A seed fell in the jar. ${usd(v.jar)} in there now, earning nothing.`, tone: 'bad' }));
      else if (e.kind === 'storm') (playSfx('wrong'), setNote({ text: `A storm! The index trees lost ${usd(e.lost)}. Hold on, or dig them up and move the money to savings?`, tone: 'bad' }));
      else if (e.kind === 'emergency') (playSfx('wrong'), setNote({ text: `${e.e.name}: ${usd(e.e.cost)}. Which bed pays for it?`, tone: 'bad' }));
      else if (e.kind === 'year' && !v.pending) setNote({ text: `Year ${e.year}. Your garden is worth ${usd(total(v))}.`, tone: 'info' });
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor(v.seedT * 5) !== before) refresh();
  }, true);

  const put = (bed: Bed) => {
    if (plant(s.current, bed)) playSfx('pop');
    refresh();
  };
  const storm = (dig: boolean) => {
    const v = s.current;
    const had = v.index;
    decideStorm(v, dig);
    playSfx('click');
    setNote(dig ? { text: `You sold ${usd(had)} of index trees at the bottom and moved it to savings.`, tone: 'bad' } : { text: 'You hold on. Storms pass, and the trees regrow.', tone: 'good' });
    refresh();
  };
  const pay = (bed: Bed) => {
    const owed = payEmergency(s.current, bed);
    playSfx(owed > 0 ? 'wrong' : 'cash');
    setNote(owed > 0 ? { text: `That bed couldn't cover it: ${usd(owed)} went on a credit card at 25% a year.`, tone: 'bad' } : { text: 'Paid. That is what an emergency cushion is for.', tone: 'good' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      const i = ['1', '2', '3'].indexOf(k);
      if (v.pending?.kind === 'storm' && (k === '1' || k === '2')) storm(k === '2');
      else if (v.pending?.kind === 'emergency' && i >= 0) pay(BEDS[i].id);
      else if (!v.pending && i >= 0) put(BEDS[i].id);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const value = (b: Bed) => (b === 'savings' ? v.savings : b === 'cd' ? cdTotal(v) : v.index);
  const meters: MeterSpec[] = [
    { label: 'Garden value', icon: '💰', value: total(v), fill: Math.min(1, total(v) / 80000), text: usd(total(v)), tone: v.debt > 0 ? 'bad' : undefined },
    { label: 'In the jar', icon: '🫙', value: v.jar, fill: Math.min(1, v.jar / 5000), text: usd(v.jar), tone: v.jar > 0 ? 'warn' : undefined },
  ];
  const pend = v.pending;
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.year - 1 + v.t / YEAR_SECONDS) / YEARS} label={`Year ${Math.min(v.year, YEARS)} of ${YEARS}${v.debt > 0 ? ` · card debt ${usd(v.debt)}` : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {pend?.kind === 'storm' && (
        <div className="bk-app cc-offer">
          <b>Storm over the index grove</b>
          <span className="small">Selling now locks in the loss. Index funds have always regrown after storms, but it can take a year or two.</span>
          <div className="lf-choices">
            <button type="button" className="lf-choice left" onClick={() => storm(false)}>
              Hold on (1)
            </button>
            <button type="button" className="lf-choice right" onClick={() => storm(true)}>
              Dig them up and sell (2)
            </button>
          </div>
        </div>
      )}
      {pend?.kind === 'emergency' && (
        <div className="bk-app cc-offer">
          <b>
            {pend.e.name}: {usd(pend.e.cost)}
          </b>
          <span className="small">Cash in the jar is used first ({usd(v.jar)}). Whatever a bed can't cover goes on a credit card at 25%.</span>
          <div className="mg-pay">
            {BEDS.map((b, i) => (
              <button key={b.id} type="button" className="btn small" onClick={() => pay(b.id)}>
                {b.name} ({i + 1}): {b.id === 'cd' ? `${usd(cdUnlocked(v))} free, rest ${CD_PENALTY * 100}% penalty` : usd(value(b.id))}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mg-sky">
        {v.seed && !pend ? (
          <span className="mg-seed" style={{ top: `${(v.seedT / SEED_SECONDS) * 70}%` }}>
            <span aria-hidden="true">🌱</span> {usd(SEED)}
          </span>
        ) : (
          <span className="tiny muted">{pend ? 'Decide first' : 'Next seed coming...'}</span>
        )}
        {v.stormNow && (
          <span className="mg-storm" aria-hidden="true">
            ⛈
          </span>
        )}
      </div>
      <div className="mg-beds">
        {BEDS.map((b, i) => (
          <button key={b.id} type="button" className={cls('mg-bed', b.id, v.stormNow && b.id === 'index' && 'storm')} onClick={() => put(b.id)} disabled={!!pend || !v.seed}>
            <span className="dd-row">
              <b>
                <span aria-hidden="true">{b.icon}</span> {b.name} ({i + 1})
              </b>
              <b>{usd(value(b.id))}</b>
            </span>
            <span className="mg-grove" aria-hidden="true">
              {Array.from({ length: trees(value(b.id)) }, (_, k) => (
                <span key={k}>{b.id === 'index' ? '🌳' : b.id === 'cd' ? '🍎' : '🌱'}</span>
              ))}
            </span>
            <span className="tiny muted">{b.what}</span>
          </button>
        ))}
      </div>
    </>
  );
}
