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
import { BEDS, CD_PENALTY, HOUSE_COST, HOUSE_YEAR, INDEX_AVG, allSavings, cdLock, cdRate, cdTotal, cdUnlocked, decideStorm, finished, gardenScore, lossCause, newGarden, payEmergency, plant, realValue, savingsRate, takeaway, tick, total, type Bed, type GardenState } from '@/game/sims/moneyGarden';
import { Debrief, Light, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function MoneyGarden(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Garden key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const rateText = (r: number) => `${Math.round(r * 1000) / 10}%`;
/** How many trees to draw for a bed's value (a little grove, not a counter). */
const trees = (v: number) => Math.max(0, Math.min(12, Math.round(Math.sqrt(Math.max(0, v) / 400))));

function Garden({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<GardenState>(null as unknown as GardenState);
  if (!s.current) s.current = newGarden(rng, easy ? 'entry' : 'advanced');
  const { years: YEARS, seedValue: SEED, seedSeconds: SEED_SECONDS } = s.current;
  const YEAR_SECONDS = SEED_SECONDS * s.current.seeds;
  const last = useRef({ total: 0, put: 0 });
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `Money seeds fall from the sky. Tap a bed to plant each one. Fill savings first for emergencies, then grow index trees.` : `A ${usd(HOUSE_COST)} house deposit is due in year ${HOUSE_YEAR}, and the market will not wait for you. Every few seconds a ${usd(SEED)} seed falls. Plant it in a bed (1, 2 or 3) before it lands in the jar, where it earns nothing. `, tone: 'info' });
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
          {!easy && (
            <>
              <span>House deposit</span>
              <b className={v.houseShort > 0 ? 'bad' : undefined}>{v.houseShort > 0 ? `${usd(v.houseShort)} went on a card` : 'paid in full'}</b>
              <span>In today's prices</span>
              <b>{usd(realValue(v))}</b>
            </>
          )}
          <span>All in savings, with no bills to pay</span>
          <b>{usd(allSavings(v))}</b>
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
      if (e.kind === 'jar') (playSfx('wrong'), setNote({ stamp: 'Missed', text: `A seed fell in the jar. ${usd(v.jar)} in there now, earning nothing.`, tone: 'bad' }));
      else if (e.kind === 'storm') (book('Storms', -e.lost, 'Storm'), setNote({ stamp: 'Storm', text: `The index trees lost ${usd(e.lost)}. Hold on, or dig them up and move the money to savings?`, tone: 'bad' }));
      else if (e.kind === 'rates') (playSfx(e.when === 'cut' ? 'wrong' : 'pop'), setNote(e.when === 'soon' ? { stamp: 'News', text: `The central bank hints at rate cuts in two years. CDs still lock in ${rateText(cdRate(v))} for ${cdLock(v)} years.`, tone: 'info' } : e.when === 'cut' ? { stamp: 'Rate cut', text: `Savings now pay ${rateText(savingsRate(v))} and new CDs ${rateText(cdRate(v))}. CDs you already planted keep their old rate.`, tone: 'bad' } : { stamp: 'Rates up', text: `Savings pay ${rateText(savingsRate(v))} again, and new CDs ${rateText(cdRate(v))}.`, tone: 'good' }));
      else if (e.kind === 'emergency') (playSfx('bill'), setNote({ stamp: e.e.house ? 'Deposit due' : 'Emergency', text: `${e.e.name}: ${usd(e.e.cost)}. Which bed pays for it?`, tone: e.e.house ? 'info' : 'bad' }));
      else if (e.kind === 'year') {
        const grew = total(v) - last.current.total - (v.contributed - last.current.put);
        last.current = { total: total(v), put: v.contributed };
        if (grew > 0) (call('Growth', grew), flash(grew, 'Growth this year', true));
        if (!v.pending) setNote({ text: `Year ${e.year}. Your garden is worth ${usd(total(v))}.`, tone: 'info' });
      }
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor(v.seedT * 5) !== before) refresh();
  }, true);

  const put = (bed: Bed) => {
    if (plant(s.current, bed)) playSfx('pop');
    refresh();
  };
  const storm = (dig: boolean) => guard(dig && { title: 'Selling now locks in the loss', text: 'The trees are at their lowest. They have always grown back after a storm.' }, () => ride(dig));
  const ride = (dig: boolean) => {
    const v = s.current;
    const had = v.index;
    decideStorm(v, dig);
    last.current = { total: total(v), put: v.contributed };
    if (dig) call('Sold trees in a storm', -had * 0.24);
    playSfx(dig ? 'alarm' : 'click');
    setNote(dig ? { stamp: 'Sold low', text: `You sold ${usd(had)} of index trees at the bottom and moved it to savings.`, tone: 'bad' } : { stamp: 'Held on', text: 'You hold on. Storms pass, and the trees regrow.', tone: 'good' });
    refresh();
  };
  const pay = (bed: Bed) => {
    const v = s.current;
    if (v.pending?.kind !== 'emergency') return;
    const { cost } = v.pending.e;
    const has = value(bed) + v.jar;
    guard(has < cost ? { title: 'Not enough money in that bed', text: `It only has ${usd(value(bed))}. The rest would go on a credit card.` } : bed === 'cd' && cdUnlocked(v) + v.jar < cost ? { title: 'Those CDs are still locked', text: `Breaking them early costs ${CD_PENALTY * 100}%.` } : bed === 'index' && v.savings + v.jar >= cost && { title: 'Savings can pay this', text: 'That is what savings are for. Leave the trees to grow.' }, () => settle(bed));
  };
  const settle = (bed: Bed) => {
    const v = s.current;
    if (v.pending?.kind !== 'emergency') return;
    const { e } = v.pending;
    const fees = v.penalties, low = bed === 'index' && v.stormNow;
    const owed = payEmergency(v, bed);
    const fee = v.penalties - fees;
    last.current = { total: total(v), put: v.contributed };
    flash(-e.cost, e.house ? 'House deposit' : 'Emergency', true);
    call('CD penalties', -fee);
    call('Put on a credit card', -owed);
    if (low) call('Sold trees in a storm', -e.cost * 0.24);
    setNote(owed <= 0 && (fee > 1 || low) ? { stamp: low ? 'Sold low' : 'Penalty', text: low ? `The trees had just fallen 30%, so you sold at the bottom and miss the rebound.` : `Breaking a locked CD cost you ${usd(fee)}.`, tone: 'bad' } : owed <= 0 && e.house ? { stamp: 'New home', text: 'The deposit is paid, right on time.', tone: 'good' } : owed > 0 ? { stamp: 'Card debt', text: `That bed couldn't cover it: ${usd(owed)} went on a credit card at 25% a year.`, tone: 'bad' } : { stamp: 'Paid', text: 'Paid. That is what an emergency cushion is for.', tone: 'good' });
    refresh();
  };

  useNow(() => {
    const v = s.current;
    if (v.pending?.kind === 'storm') return 'Hold on. The trees grow back after a storm.';
    if (v.pending) return v.savings + v.jar >= v.pending.e.cost ? 'Pay from savings. That is what they are for.' : 'Pay from the bed with enough money in it.';
    return v.savings < 2500 ? 'Plant in savings first, so you can pay for an emergency.' : 'Savings are ready for an emergency. Plant index trees now, they grow the most.';
  });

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
  function value(b: Bed) {
    return b === 'savings' ? s.current.savings : b === 'cd' ? cdTotal(s.current) : s.current.index;
  }
  const meters: MeterSpec[] = [
    { label: 'Garden value', icon: '💰', value: total(v), fill: Math.min(1, total(v) / (easy ? 35000 : 65000)), text: usd(total(v)), tone: v.debt > 0 ? 'bad' : undefined, purse: true },
    { label: 'In the jar', icon: '🫙', value: v.jar, fill: Math.min(1, v.jar / 5000), text: usd(v.jar), tone: v.jar > 0 ? 'warn' : undefined },
  ];
  const pend = v.pending;
  const cushion = v.savings + v.jar >= 2500;
  const bedText: Record<Bed, string> = easy
    ? { savings: 'Safe. Take it out any time.', cd: `Safe, but locked for ${cdLock(v)} years.`, index: 'Grows the most. Storms knock it down, then it grows back.' }
    : { savings: `${rateText(savingsRate(v))} a year now. Take it out any time.`, cd: `${rateText(cdRate(v))} a year, fixed for ${cdLock(v)} years. Early: ${CD_PENALTY * 100}% penalty.`, index: `About ${INDEX_AVG * 100}% a year on average. Storms knock it down, then it regrows.` };
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.year - 1 + v.t / YEAR_SECONDS) / YEARS} label={`Year ${Math.min(v.year, YEARS)} of ${YEARS}${v.debt > 0 ? ` · card debt ${usd(v.debt)}` : ''}${!easy && v.year < HOUSE_YEAR ? ` · ${usd(HOUSE_COST)} deposit due in year ${HOUSE_YEAR}` : ''}`} />
      <News note={note} />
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
            <span className="tiny muted">{bedText[b.id]}</span>
            {!easy && b.id === 'cd' && <span className="tiny muted">Unlocked now: {usd(cdUnlocked(v))}</span>}
            {easy && b.id !== 'cd' && <Light tone={b.id === 'savings' ? (cushion ? 'good' : 'bad') : cushion ? 'good' : 'warn'} text={b.id === 'savings' ? (cushion ? 'Ready for a bill' : 'Fill this first') : cushion ? 'Plant here now' : 'Next'} />}
          </button>
        ))}
      </div>
    </>
  );
}
