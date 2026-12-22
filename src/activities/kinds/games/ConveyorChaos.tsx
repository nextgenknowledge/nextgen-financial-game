'use client';
/**
 * Conveyor Chaos (Needs vs. Wants Sorting Center): sort what rolls down the belt into Need, Want
 * or Save for the shopper on the card. Model: src/game/sims/conveyorChaos.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { conveyorScore, rightBin, finished, lossCause, newConveyor, shopper, sort, takeaway, tick, type Bin, type ConveyorState } from '@/game/sims/conveyorChaos';
import { Debrief, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function ConveyorChaos(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Belt key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const BINS: { id: Bin; name: string; icon: string; hint: string }[] = [
  { id: 'need', name: 'Need', icon: '🏠', hint: 'Buy it: they really need it' },
  { id: 'want', name: 'Want', icon: '🎁', hint: 'Buy it from the fun budget' },
  { id: 'save', name: 'Save', icon: '🐷', hint: 'Skip it and save the money' },
];

function Belt({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<ConveyorState>(null as unknown as ConveyorState);
  if (!s.current) s.current = newConveyor(rng, easy ? 'entry' : 'advanced');
  const ROUNDS = s.current.shoppers.length;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Read about the shopper. Is each thing a need, or just nice to have? Sort it before it falls off the belt.' : 'Read the shopper card. Needs get bought, wants only while the fun budget lasts, and everything else goes to Save. Keys 1, 2 and 3 sort the item nearest the end; or click an item first.', tone: 'info' });
  const [picked, setPicked] = useState<number | null>(null);
  const over = useRef(false);
  const tAcc = useRef(0);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = conveyorScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🐷' : '💸',
      title: `${v.results.reduce((a, r) => a + r.right, 0)} items sorted right`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          {v.results.map((r) => (
            <span key={r.name} style={{ display: 'contents' }}>
              <span>
                {r.name}: earned {usd(r.income)}, needs {usd(r.needs)}, wants {usd(r.wants)}
              </span>
              <b className={r.saved < r.target ? 'bad' : undefined}>saved {r.saved < 0 ? `-${usd(r.saved)}` : usd(r.saved)}</b>
            </span>
          ))}
        </div>
      ),
      summary: `Sorted needs and wants for ${ROUNDS} shoppers.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const ev = tick(v, dt, rng);
    tAcc.current += dt;
    for (const e of ev) {
      if (e.kind === 'impulse') {
        if (e.item.need) playSfx('wrong');
        else book('Impulse buys', -e.item.price, e.item.name, e.item.price < 100);
        setNote({ stamp: 'Impulse buy', text: `${e.item.name} fell off the belt and got bought without a thought: ${usd(e.item.price)}.`, tone: 'bad' });
      } else if (e.kind === 'round') {
        const r = v.results[v.results.length - 1];
        if (r.saved > 0) flash(r.saved, `${r.name.split(',')[0]} saved`);
        else playSfx('wrong');
        setNote({ stamp: r.missedNeeds.length ? 'Needs missed' : r.saved >= r.target ? 'Well saved' : 'Overspent', text: r.missedNeeds.length ? `${r.name.split(',')[0]} went without ${r.missedNeeds.slice(0, 2).join(' and ').toLowerCase()}. Next shopper: read their card!` : `${r.name.split(',')[0]} saved ${usd(Math.max(0, r.saved))} this month. Next shopper: read their card!`, tone: r.saved >= r.target ? 'good' : 'info' });
      }
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor((tAcc.current - dt) * 8) !== Math.floor(tAcc.current * 8)) refresh();
  }, true);

  const put = (bin: Bin) => {
    const v = s.current;
    const id = picked !== null && v.belt.some((x) => x.id === picked) ? picked : undefined;
    const it = id === undefined ? [...v.belt].sort((a, b) => b.pos - a.pos)[0] : v.belt.find((x) => x.id === id);
    if (!it || v.pause > 0) return;
    const who = shopper(v).name.split(',')[0].replace(' again', '');
    guard(
      it.need && bin === 'save'
        ? { title: `Could ${who} manage without it?`, text: `${it.name}: ${it.why ?? 'this is something people need every month.'}` }
        : bin === 'want' && !it.need && it.price > v.funLeft && { title: 'The fun money will not cover it', text: `${it.name} costs ${usd(it.price)} and only ${usd(Math.max(0, v.funLeft))} of fun money is left.` },
      () => drop(bin, it.id),
    );
  };
  const drop = (bin: Bin, id: number) => {
    const v = s.current;
    const left = v.funLeft;
    const r = sort(v, bin, id);
    setPicked(null);
    if (!r) return;
    const { item } = r;
    const p = item.price;
    if (item.need && bin === 'save') (call('Needs that went without', -p), playSfx('alarm'));
    else if (!item.need && bin === 'save') (call('Wants you skipped', p), flash(p, 'Saved', true));
    else if (!item.need && p > left) book('Over the fun budget', -p, item.name, true);
    else playSfx(r.ok ? 'coin' : 'wrong');
    if (r.ok) setNote(item.split && bin === 'save' ? { stamp: 'Not fooled', text: `${item.tag} is still ${usd(p)}.`, tone: 'good' } : easy ? { stamp: item.need ? 'A need' : bin === 'want' ? 'A treat' : 'Saved', text: item.need ? `${item.name}: ${item.why ?? 'something people need every month.'}` : bin === 'want' ? `${item.name} fits the fun money, so it is fine to enjoy it.` : `${usd(p)} stays in the bank.`, tone: 'good' } : null);
    else if (item.split && !item.need && bin === 'want') setNote({ stamp: 'Real price', text: `${item.tag} adds up to ${usd(p)}, and only ${usd(Math.max(0, left))} of fun money was left.`, tone: 'bad' });
    else if (r.item.need) setNote({ stamp: 'A need', text: `${r.item.name}: ${shopper(v).name.split(',')[0].replace(' again', '')} cannot do without this. ${r.item.why ?? ''}`, tone: 'bad' });
    else if (r.right === 'save') setNote({ stamp: 'Too much', text: `${r.item.name} (${usd(r.item.price)}) doesn't fit what's left of the fun budget, so it should go to Save.`, tone: 'bad' });
    else setNote({ stamp: 'A want', text: `${r.item.name}: nice to have, not a need. ${r.item.why ?? ''}`, tone: 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const i = ['1', '2', '3'].indexOf(e.key);
      if (i < 0) return;
      put(BINS[i].id);
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    if (c.pause > 0) return 'Read the card. What does this person really need this month?';
    const it = [...c.belt].sort((a, b) => b.pos - a.pos)[0];
    if (!it) return 'Wait for the next thing to roll down the belt.';
    const b = rightBin(c, it);
    return b === 'need' ? `Tap Need for ${it.name}. ${it.why ?? 'People need this every month.'}` : b === 'want' ? `${it.name}: nice to have, and there is fun money left for it. Tap Want, or Save to keep the money.` : `${it.name}: nice to have, but it costs more than the fun money left. Tap Save.`;
  });

  const v = s.current;
  const sh = shopper(v);
  const front = [...v.belt].sort((a, b) => b.pos - a.pos)[0];
  const target = picked !== null && v.belt.some((x) => x.id === picked) ? picked : front?.id;
  const saved = sh.income - v.needs - v.wants;
  const meters: MeterSpec[] = [
    { label: 'Pay this month', icon: '💵', value: sh.income, fill: 1, text: usd(sh.income) },
    { label: 'Fun budget left', icon: '🎁', value: v.funLeft, fill: Math.max(0, v.funLeft / sh.fun), text: v.funLeft < 0 ? `over by ${usd(v.funLeft)}` : usd(v.funLeft), tone: v.funLeft < 0 ? 'bad' : undefined },
    { label: 'Left to save', icon: '🐷', value: saved, fill: Math.max(0, Math.min(1, saved / sh.income)), text: usd(saved), tone: saved < 0 ? 'bad' : 'good', purse: true },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.round / ROUNDS} label={`Shopper ${Math.min(v.round + 1, ROUNDS)} of ${ROUNDS}${v.pause > 0 ? ' · read the card' : ''}`} />
      <News note={note} />
      <div className={cls('cv-card', v.pause > 0 && 'fresh')}>
        <b>{sh.name}</b>
        <span className="small">{sh.about}</span>
        <span className="small">
          Pay {usd(sh.income)} · fun budget {usd(sh.fun)}
        </span>
      </div>
      <div className="cv-belt">
        {v.belt.map((it) => (
          <button key={it.id} type="button" className={cls('cv-item', it.id === target && 'next', it.pos > 0.75 && 'late')} style={{ left: `${it.pos * 86}%` }} onClick={() => setPicked(it.id)}>
            <span aria-hidden="true" className="cv-icon">
              {it.icon}
            </span>
            <span className="tiny">{it.name}</span>
            {it.tag && <span className="tiny cv-tag">{it.tag}</span>}
            {!it.split && <b className="tiny">{usd(it.price)}</b>}
          </button>
        ))}
        {v.pause > 0 && <span className="cv-wait small">The belt starts in {Math.ceil(v.pause)}…</span>}
        <span className="cv-edge tiny">Impulse buy</span>
      </div>
      <div className="cv-bins">
        {BINS.map((b, i) => (
          <button key={b.id} type="button" className="btn cv-bin" onClick={() => put(b.id)} disabled={!v.belt.length || v.pause > 0}>
            <span aria-hidden="true">{b.icon}</span> {b.name} ({i + 1})<span className="tiny">{b.hint}</span>
          </button>
        ))}
      </div>
    </>
  );
}
