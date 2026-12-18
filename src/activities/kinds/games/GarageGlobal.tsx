'use client';
/**
 * Garage to Global (Business Registry Tower): agree the co-founder split, then run twelve quarters.
 * Each quarter ticks by on its own while you hire, open branches, set marketing and choose the
 * company's structure; events pause it until you decide. Model: src/game/sims/garageGlobal.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { BRANCH_COST, INVESTOR, LLC_COST, MARKETING, ORDER_PENALTY, PARTS, PRICE, QUARTERS, QUARTER_SECONDS, SALARY, becomeLlc, capacity, chooseSplit, companyValue, costs, demand, eventFor, finished, fire, garageScore, hire, lossCause, newGarage, openBranch, ownPct, resolve, runQuarter, takeaway, yourWealth, type Event, type GarageState } from '@/game/sims/garageGlobal';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function GarageGlobal(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Garage key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `${v < 0 ? '-' : ''}HK$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const MKT = ['None', 'Flyers', 'Online ads'];

function Garage({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<GarageState>(newGarage({ slowPay: activeUnlocks('garage-global').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'You and a friend are starting a bike-repair business in your garage. First: how do you split the company?', tone: 'info' });
  const ev = useRef<Event | null>(null);
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = garageScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: v.broke ? '💸' : score >= 70 ? '🏆' : '🔧',
      title: v.broke ? `Closed in quarter ${v.q - 1}: out of cash` : `You own ${ownPct(v)}% of a business worth ${hk(companyValue(v))}`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Your savings</span>
          <b className={v.personal < 40_000 ? 'bad' : undefined}>{hk(v.personal)}</b>
          <span>Your share of the business ({ownPct(v)}%)</span>
          <b>{hk((companyValue(v) * ownPct(v)) / 100)}</b>
          <span>Branches · staff</span>
          <b>
            {v.branches} · {v.staff}
          </b>
          <span>Structure</span>
          <b>{v.structure === 'llc' ? 'LLC (limited company)' : 'Sole trader'}</b>
        </div>
      ),
      summary: `Your wealth ${hk(yourWealth(v))}.`,
    });
  };

  const startQuarter = () => {
    const v = s.current;
    t.current = 0;
    ev.current = eventFor(v);
    if (ev.current) playSfx('pop');
    refresh();
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current || !v.split || ev.current) return;
    t.current += dt;
    if (t.current >= QUARTER_SECONDS) {
      const r = runQuarter(v, rng);
      playSfx(r.profit >= 0 ? 'coin' : 'wrong');
      setNote(
        r.missedOrder
          ? { text: `You couldn't fill the big order: a ${hk(ORDER_PENALTY)} penalty, and the retailer tells everyone.`, tone: 'bad' }
          : { text: `Quarter ${v.q - 1}: ${r.jobs} repairs (${r.demand} wanted), profit ${hk(r.profit)}.${r.demand > r.jobs ? ' Customers were turned away.' : ''}`, tone: r.profit >= 0 ? 'good' : 'bad' },
      );
      if (finished(v)) return finishRun();
      startQuarter();
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  const split = (k: 'equal' | 'vest') => {
    chooseSplit(s.current, k);
    playSfx('cash');
    setNote({ text: k === 'equal' ? 'Fifty-fifty, signed today.' : 'Fifty-fifty, earned over four years: each quarter your co-founder stays, they earn a little more of their half.', tone: 'info' });
    startQuarter();
  };

  const answer = (yes: boolean) => {
    const v = s.current;
    const e = ev.current;
    if (!e) return;
    const before = v.personal;
    resolve(v, e, yes);
    ev.current = null;
    if (e.id === 'cofounder') setNote({ text: `Your co-founder leaves to travel and keeps ${e.keeps}% of the company.`, tone: e.keeps > 20 ? 'bad' : 'info' });
    else if (e.id === 'lawsuit') setNote(v.personal < before ? { text: `The company couldn't cover it all, and as a sole trader ${hk(before - v.personal)} came out of your own savings.`, tone: 'bad' } : v.structure === 'llc' && v.shielded ? { text: `The company paid what it could. As an LLC, the rest can't touch your savings.`, tone: 'good' } : { text: 'The company paid the settlement from its cash.', tone: 'info' });
    else if (e.id === 'investor') setNote(yes ? { text: `${hk(INVESTOR.cash)} in the bank; the investor owns ${INVESTOR.pct}%. Now put it to work.`, tone: 'info' } : { text: 'You keep your share and grow at your own pace.', tone: 'info' });
    else setNote(yes ? { text: 'Order accepted. Make sure you have the staff to fill it this quarter!', tone: 'info' } : { text: 'You pass on the big order.', tone: 'info' });
    playSfx('click');
    refresh();
  };

  const act = (f: () => boolean | void, msg?: string) => {
    if (over.current || !s.current.split) return;
    const ok = f() !== false;
    playSfx(ok ? 'coin' : 'wrong');
    if (!ok && msg) setNote({ text: msg, tone: 'bad' });
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (!v.split && (k === '1' || k === '2')) split(k === '1' ? 'equal' : 'vest');
      else if (ev.current && (k === 'y' || k === '1')) answer(true);
      else if (ev.current && (k === 'n' || k === '2')) answer(false);
      else if (!ev.current && v.split && k === 'h') act(() => hire(v));
      else if (!ev.current && v.split && k === 'f') act(() => fire(v));
      else if (!ev.current && v.split && k === 'b') act(() => openBranch(v), `A branch costs ${hk(BRANCH_COST)}.`);
      else if (!ev.current && v.split && k === 'm') act(() => void (v.marketing = (v.marketing + 1) % 3));
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Company cash', icon: '🏢', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 150_000)), text: hk(v.cash), tone: v.cash < 5000 ? 'bad' : undefined },
    { label: 'Your savings', icon: '🐷', value: v.personal, fill: Math.max(0, Math.min(1, v.personal / 40_000)), text: hk(v.personal), tone: v.personal < 40_000 ? 'bad' : undefined },
    { label: 'You own', icon: '📊', value: ownPct(v), fill: ownPct(v) / 100, text: `${ownPct(v)}%` },
  ];

  if (!v.split)
    return (
      <>
        <Meters items={meters} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
        <div className="gg-split">
          <button type="button" className="bk-app gg-choice" onClick={() => split('equal')}>
            <b>Fifty-fifty, today (1)</b>
            <span className="small">You each own half from day one, whatever happens next.</span>
          </button>
          <button type="button" className="bk-app gg-choice" onClick={() => split('vest')}>
            <b>Fifty-fifty, with vesting (2)</b>
            <span className="small">Your co-founder earns their half bit by bit over four years. Leave early, keep less.</span>
          </button>
        </div>
      </>
    );

  const e = ev.current;
  const want = demand(v);
  const cap = capacity(v);
  const est = Math.min(want + v.order, cap) * (PRICE - PARTS) - costs(v);
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.q - 1 + (e ? 0 : t.current / QUARTER_SECONDS)) / QUARTERS} label={`Quarter ${v.q} of ${QUARTERS} (year ${Math.ceil(v.q / 4)})${e ? ' · decision' : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      {e && (
        <div className="bk-app gg-event">
          <b>
            {e.id === 'cofounder'
              ? `Your co-founder is quitting to travel the world. ${v.split === 'vest' ? `With vesting, they've earned ${e.keeps}% so far.` : 'With a straight 50/50 split, they keep half.'}`
              : e.id === 'lawsuit'
                ? `A customer's bike failed after a repair and they sue: ${hk(e.amount)}. ${v.structure === 'llc' ? 'Your business is an LLC.' : 'Your business is not a separate company: you are a sole trader.'}`
                : e.id === 'investor'
                  ? `An investor offers ${hk(INVESTOR.cash)} for ${INVESTOR.pct}% of the business.`
                  : `A bike shop chain wants ${e.jobs} extra repairs this quarter. Fail to deliver and it's a ${hk(ORDER_PENALTY)} penalty.${v.slowPay ? ' They pay six months after the work is done.' : ''} You can handle ${cap} repairs now (${want} regular customers).`}
          </b>
          <div className="lf-choices">
            {e.id === 'cofounder' || e.id === 'lawsuit' ? (
              <button type="button" className="lf-choice right" onClick={() => answer(true)}>
                OK (Y)
              </button>
            ) : (
              <>
                <button type="button" className="lf-choice right" onClick={() => answer(true)}>
                  {e.id === 'investor' ? 'Take the money' : 'Accept the order'} (Y)
                </button>
                <button type="button" className="lf-choice left" onClick={() => answer(false)}>
                  No thanks (N)
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <div className="gg-desk">
        <div className="bk-app gg-panel">
          <b>This quarter</b>
          <span className="small">
            Customers wanting repairs: <b>{want + v.order}</b>
          </span>
          <span className={cls('small', cap < want + v.order && 'sk-warn')}>
            Repairs your team can do: <b>{cap}</b> ({v.staff} {v.staff === 1 ? 'person' : 'people'})
          </span>
          <span className="small">
            Costs: <b>{hk(costs(v))}</b> · expected profit <b className={est < 0 ? 'sk-warn' : undefined}>{hk(est)}</b>
          </span>
          <span className="tiny muted">
            Each repair earns {hk(PRICE - PARTS)} after parts. Each extra person costs {hk(SALARY)} a quarter.
          </span>
        </div>
        <div className="bk-app gg-panel">
          <b>Decisions</b>
          <div className="gg-btns">
            <button type="button" className="btn small" onClick={() => act(() => hire(v))} disabled={!!e}>
              Hire (H)
            </button>
            <button type="button" className="btn small" onClick={() => act(() => fire(v))} disabled={!!e || v.staff <= 1}>
              Let one go (F)
            </button>
            <button type="button" className="btn small" onClick={() => act(() => openBranch(v), `A branch costs ${hk(BRANCH_COST)}.`)} disabled={!!e}>
              Open a branch: {hk(BRANCH_COST)} (B)
            </button>
            <button type="button" className="btn small" onClick={() => act(() => void (v.marketing = (v.marketing + 1) % 3))} disabled={!!e}>
              Marketing: {MKT[v.marketing]} {MARKETING[v.marketing] ? `(${hk(MARKETING[v.marketing])})` : ''} (M)
            </button>
            <button type="button" className={cls('btn small', v.structure === 'llc' && 'primary')} onClick={() => act(() => becomeLlc(v), 'Not enough cash.')} disabled={!!e || v.structure === 'llc'}>
              {v.structure === 'llc' ? 'Registered as an LLC' : `Register as an LLC: ${hk(LLC_COST)}`}
            </button>
          </div>
          <span className="tiny muted">
            {v.branches} branch{v.branches > 1 ? 'es' : ''} · owners: you {ownPct(v)}%{v.cofounderPct ? `, co-founder ${v.cofounderPct}%` : ''}
            {v.investorPct ? `, investor ${v.investorPct}%` : ''}
          </span>
        </div>
      </div>
      <div className="tl-chart gg-chart" aria-label="Profit each quarter">
        {Array.from({ length: QUARTERS }, (_, k) => {
          const h = v.history[k];
          const max = Math.max(1, ...v.history.map((x) => Math.abs(x.profit)));
          return (
            <span key={k} className="tl-year">
              <span className={cls('tl-bar', h && h.profit < 0 ? 'b' : 'r')} style={{ height: h ? `${Math.max(3, (Math.abs(h.profit) / max) * 100)}%` : 0 }} />
            </span>
          );
        })}
      </div>
    </>
  );
}
