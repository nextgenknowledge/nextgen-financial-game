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
import { BRANCH_COST, INVESTOR, LLC_COST, MARKETING, LOAN, LOAN_MAX, LOAN_RATE, ORDER_PENALTY, PARTS, PER_STAFF, PRICE, QUARTER_SECONDS as QUARTER_FULL, SALARY, TAX, becomeLlc, borrow, repay, capacity, chooseSplit, companyValue, costs, demand, eventFor, finished, fire, garageScore, hire, lossCause, newGarage, openBranch, ownPct, resolve, runQuarter, takeaway, yourWealth, type Event, type GarageState } from '@/game/sims/garageGlobal';
import { Debrief, Light, Meters, Progress, book, call, guard, isEntry, useGameClock, useMoney, useNow, useRuns, News, type Note, type MeterSpec } from './kit';

export default function GarageGlobal(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Garage key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const hk = (v: number) => `${v < 0 ? '-' : ''}HK$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
const MKT = ['None', 'Flyers', 'Online ads'];

function Garage({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<GarageState>(null as unknown as GarageState);
  const easy = isEntry();
  useMoney('HK$');
  if (!s.current) s.current = newGarage({ slowPay: activeUnlocks('garage-global').length > 0, level: easy ? 'entry' : 'advanced' });
  const QUARTERS = s.current.total;
  const QUARTER_SECONDS = easy ? 12 : QUARTER_FULL;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: 'You and a friend are starting a bike-repair business in your garage. First: how do you split the company?', tone: 'info' });
  const ev = useRef<Event | null>(null);
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = garageScore(v);
    // What the split was worth in the end: half the company, or only the part they stayed to earn
    if (v.leftWith) v.split === 'vest' ? call('Vesting the shares', (companyValue(v) * (50 - v.leftWith)) / 100) : call('Giving half away', (-companyValue(v) * (easy ? 44 : 38)) / 100);
    call('Setting up the LLC', v.shielded);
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
          {!easy && (
            <>
              <span>Profits tax paid</span>
              <b>{hk(v.taxPaid)}</b>
            </>
          )}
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
      const wasCash = v.cash;
      const r = runQuarter(v, rng);
      const short = Math.max(0, r.demand - r.jobs);
      book(`Quarter ${v.q - 1}`, r.profit, 'Profit this quarter');
      call('Customers turned away', -short * (PRICE - PARTS));
      if (r.missedOrder) book('The missed order', -ORDER_PENALTY, 'Penalty');
      setNote(
        r.missedOrder
          ? { stamp: 'Order missed', text: `You did not have enough people to fill the big order. That is a ${hk(ORDER_PENALTY)} penalty, and the chain tells everyone.`, tone: 'bad' }
          : { stamp: r.profit < 0 ? 'Loss' : short > 20 ? 'Too few staff' : 'Profit', text: `Quarter ${v.q - 1}: ${r.jobs} repairs${short > 20 ? `, and ${short} customers turned away because nobody was free` : ''}.${r.profit < 0 ? ' Wages and rent came to more than the repairs earned.' : ''}${r.tax ? ` Profits tax took ${hk(r.tax)}.` : ''}`, tone: r.profit < 0 ? 'bad' : short > 20 ? 'info' : 'good', rows: [{ label: 'Company cash', from: hk(wasCash), to: hk(v.cash), tone: v.cash >= wasCash ? 'good' : 'bad' }] },
      );
      if (finished(v)) return finishRun();
      startQuarter();
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  const split = (k: 'equal' | 'vest') =>
    guard(k === 'equal' && { title: 'What if your friend leaves?', text: 'If they quit next year, they keep half of everything you build. With vesting, they only keep what they stayed to earn.' }, () => agree(k));
  const agree = (k: 'equal' | 'vest') => {
    chooseSplit(s.current, k);
    playSfx('cash');
    setNote({ stamp: 'Signed', text: k === 'equal' ? 'Fifty-fifty, and all of it from today.' : 'Fifty-fifty, earned over four years: each quarter your co-founder stays, they earn a little more of their half.', tone: 'info' });
    startQuarter();
  };

  const answer = (yes: boolean) => {
    const v = s.current;
    const e = ev.current;
    if (!e) return;
    const before = v.personal;
    const had = v.cash;
    const mine = ownPct(v);
    resolve(v, e, yes);
    ev.current = null;
    if (e.id === 'cofounder') setNote({ stamp: e.keeps > 20 ? 'Half gone' : 'Vesting worked', text: `Your co-founder leaves to travel and keeps ${e.keeps}% of the company${e.keeps > 20 ? ', and you do all the work.' : ', the part they stayed to earn.'}`, tone: e.keeps > 20 ? 'bad' : 'good', rows: [{ label: 'You own', from: `${mine}%`, to: `${ownPct(v)}%`, tone: ownPct(v) > mine ? 'good' : 'bad' }] });
    else if (e.id === 'lawsuit') {
      book('The lawsuit', v.cash - had + v.personal - before, 'Lawsuit');
      setNote(v.personal < before ? { stamp: 'Savings hit', text: `The company couldn't cover it all, and as a sole trader ${hk(before - v.personal)} came out of your own savings.`, tone: 'bad' } : v.structure === 'llc' && v.shielded ? { stamp: 'Savings safe', text: `The company paid what it could. Because it is an LLC, the other ${hk(v.shielded)} can't touch your own savings.`, tone: 'good' } : { stamp: 'Paid', text: 'The company had enough cash to pay the settlement.', tone: 'info' });
    }
    else if (e.id === 'investor') setNote(yes ? { stamp: 'Funded', rows: [{ label: 'You own', from: `${mine}%`, to: `${ownPct(v)}%`, tone: 'bad' }], text: `${hk(INVESTOR.cash)} in the bank; the investor owns ${INVESTOR.pct}%. Now put it to work.`, tone: 'info' } : { text: 'You keep your share and grow at your own pace.', tone: 'info' });
    else setNote(yes ? { stamp: 'Order taken', text: easy ? 'Hire until the light turns green, so you can fill it this quarter!' : 'Make sure you have the staff to fill it this quarter. New people work at half speed.', tone: 'info' } : { text: 'You pass on the big order.', tone: 'info' });
    playSfx('click');
    refresh();
  };

  const act = (f: () => boolean | void, msg?: string) => {
    if (over.current || !s.current.split) return;
    const ok = f() !== false;
    playSfx(ok ? 'coin' : 'wrong');
    if (!ok && msg) setNote({ stamp: 'Not yet', text: msg, tone: 'bad' });
    refresh();
  };

  const hireOne = () => {
    const v = s.current;
    guard(v.split && capacity(v) > (demand(v) + v.order) * 1.08 && { title: 'You have enough people', text: `Your team can do ${capacity(v)} repairs, and about ${demand(v) + v.order} customers want one. Another person costs ${hk(SALARY)} a quarter.` }, () => act(() => hire(v)));
  };
  const branch = () => {
    const v = s.current;
    guard(v.split && v.cash >= BRANCH_COST && v.cash - BRANCH_COST < 5000 && { title: 'That leaves you very little cash', text: `A branch costs ${hk(BRANCH_COST)}, and you need cash for wages and surprises. One bad quarter could close you.` }, () => act(() => openBranch(v), `A branch costs ${hk(BRANCH_COST)}.`));
  };

  useNow(() => {
    const c = s.current;
    const e = ev.current;
    if (!c.split) return 'Pick vesting. If your friend leaves early, they keep less of the company.';
    if (e?.id === 'order') return `You can do ${capacity(c)} repairs now. With this order you need ${demand(c) + e.jobs}, and each new person does ${PER_STAFF}. ${c.cash > 15_000 ? 'You can afford to hire, so say yes.' : 'Cash is low, so it is safer to say no.'}`;
    if (e) return 'Read what happened, then press OK.';
    const short = demand(c) + c.order - capacity(c);
    if (c.structure === 'sole' && c.cash >= LLC_COST) return `Register as an LLC for ${hk(LLC_COST)}. It keeps your own savings safe if something goes wrong.`;
    if (short > 40) return `Customers are being turned away. Hire ${Math.max(1, Math.round(short / PER_STAFF))} more.`;
    if (c.cash > BRANCH_COST + 12_000 && c.q < c.total - 1) return 'You have enough cash to open another branch.';
    return 'Your team matches your customers. Let the quarter run and save up for a branch.';
  });

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const k = e.key.toLowerCase();
      if (!v.split && (k === '1' || k === '2')) split(k === '1' ? 'equal' : 'vest');
      else if (ev.current && (k === 'y' || k === '1')) answer(true);
      else if (ev.current && (k === 'n' || k === '2')) answer(false);
      else if (!ev.current && v.split && k === 'h') hireOne();
      else if (!ev.current && v.split && k === 'f') act(() => fire(v));
      else if (!ev.current && v.split && k === 'b') branch();
      else if (!easy && !ev.current && v.split && k === 'l') act(() => borrow(v), `The bank stops at ${LOAN_MAX} loans.`);
      else if (!easy && !ev.current && v.split && k === 'r') act(() => repay(v), `Paying back takes ${hk(LOAN)} in cash.`);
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
    { label: 'Company cash', icon: '🏢', value: v.cash, fill: Math.max(0, Math.min(1, v.cash / 150_000)), text: hk(v.cash), tone: v.cash < 5000 ? 'bad' : undefined, purse: true },
    { label: 'Your savings', icon: '🐷', value: v.personal, fill: Math.max(0, Math.min(1, v.personal / 40_000)), text: hk(v.personal), tone: v.personal < 40_000 ? 'bad' : undefined },
    { label: 'You own', icon: '📊', value: ownPct(v), fill: ownPct(v) / 100, text: `${ownPct(v)}%` },
  ];

  if (!v.split)
    return (
      <>
        <Meters items={meters} />
        <News note={note} />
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
      <News note={note} />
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
          {easy && <Light tone={cap < (want + v.order) * 0.92 ? 'warn' : cap > (want + v.order) * 1.5 ? 'bad' : 'good'} text={cap < (want + v.order) * 0.92 ? 'Not enough people' : cap > (want + v.order) * 1.5 ? 'Too many people' : 'Right number of people'} />}
          <span className={cls('small', cap < want + v.order && 'sk-warn')}>
            Repairs your team can do: <b>{cap}</b> ({v.staff} {v.staff === 1 ? 'person' : 'people'}{v.trainees ? `, ${v.trainees} in training` : ''})
          </span>
          <span className="small">
            Costs: <b>{hk(costs(v))}</b> · expected profit <b className={est < 0 ? 'sk-warn' : undefined}>{hk(est)}</b>
          </span>
          <span className="tiny muted">
            Each repair earns {hk(PRICE - PARTS)} after parts. Each extra person costs {hk(SALARY)} a quarter.{!easy && ` New people work at half speed for one quarter. Profits tax: ${TAX[v.structure] * 100}%.`}
          </span>
        </div>
        <div className="bk-app gg-panel">
          <b>Decisions</b>
          <div className="gg-btns">
            <button type="button" className="btn small" onClick={hireOne} disabled={!!e}>
              Hire (H)
            </button>
            <button type="button" className="btn small" onClick={() => act(() => fire(v))} disabled={!!e || v.staff <= 1}>
              Let one go (F)
            </button>
            <button type="button" className="btn small" onClick={branch} disabled={!!e || (easy && v.cash < BRANCH_COST)}>
              Open a branch: {hk(BRANCH_COST)} (B)
            </button>
            <button type="button" className="btn small" onClick={() => act(() => void (v.marketing = (v.marketing + 1) % 3))} disabled={!!e}>
              {easy ? 'Adverts' : 'Marketing'}: {MKT[v.marketing]} {MARKETING[v.marketing] ? `(${hk(MARKETING[v.marketing])})` : ''} (M)
            </button>
            {!easy && (
              <>
                <button type="button" className="btn small" onClick={() => act(() => borrow(v))} disabled={!!e || v.loans >= LOAN_MAX}>
                  Borrow {hk(LOAN)} at {LOAN_RATE * 100}% a quarter (L)
                </button>
                {v.loans > 0 && (
                  <button type="button" className="btn small" onClick={() => act(() => repay(v))} disabled={!!e || v.cash < LOAN}>
                    Repay {hk(LOAN)} (R)
                  </button>
                )}
              </>
            )}
            <button type="button" className={cls('btn small', v.structure === 'llc' && 'primary')} onClick={() => act(() => becomeLlc(v), 'Not enough cash.')} disabled={!!e || v.structure === 'llc'}>
              {v.structure === 'llc' ? 'Registered as an LLC' : `Register as an LLC: ${hk(LLC_COST)}`}
            </button>
          </div>
          <span className="tiny muted">
            {v.branches} branch{v.branches > 1 ? 'es' : ''} · owners: you {ownPct(v)}%{v.cofounderPct ? `, co-founder ${v.cofounderPct}%` : ''}
            {v.investorPct ? `, investor ${v.investorPct}%` : ''}
            {v.loans ? ` · owed to the bank ${hk(v.loans * LOAN)}` : ''}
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
