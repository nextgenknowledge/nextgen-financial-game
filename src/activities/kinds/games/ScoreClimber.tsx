'use client';
/**
 * Score Climber (Credit Bureau): two years with a credit card. Put purchases on the card or pay
 * by debit, then choose how to pay each statement: in full (a solid platform), the minimum (it
 * cracks, interest piles on) or skip (a gap). Your credit score is how high you climb.
 * Model: src/game/sims/credit.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { activeUnlocks } from './career';
import { MONTHS, MONTH_SECONDS, buy, climbScore, minimumDue, newCredit, offer, payStatement, purchase, takeOffer, takeaway, type CreditState, type Offer, type Pay, type Purchase } from '@/game/sims/credit';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function ScoreClimber(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Climb key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Climb({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<CreditState>(newCredit({ penalty: activeUnlocks('score-climber').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [item, setItem] = useState<Purchase | null>(null);
  const [deal, setDeal] = useState<Offer | null>(null);
  const [statement, setStatement] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const t = useRef(0);
  const gap = useRef(0.6);
  const age = useRef(0);
  const id = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    onEnd({
      score: climbScore(v),
      won: !v.lost,
      icon: v.lost ? '📉' : v.score >= 760 ? '🏆' : v.score >= 700 ? '📈' : '⬆️',
      title: v.lost ? 'Sent to collections' : v.score >= 760 ? `Summit: ${v.score}` : `Climbed to ${v.score}`,
      cause: v.lost?.cause ?? (v.score < 680 ? `Your score ended at ${v.score}: ${v.history.filter((h) => h === 'late').length} late payments and ${Math.round(v.util * 100)}% of your limit used held it down.` : undefined),
      takeaway: takeaway(v),
      summary: `Credit score ${v.score} after two years.`,
    });
  };

  const settle = (how: Pay) => {
    const v = s.current;
    const r = payStatement(v, how);
    const last = v.history[v.history.length - 1];
    playSfx(last === 'full' ? 'coin' : last === 'min' ? 'pop' : 'wrong');
    setNote(
      last === 'full'
        ? { text: `Paid in full (${usd(r.paid)}). Solid platform, no interest.`, tone: 'good' }
        : last === 'min'
          ? { text: `Paid the minimum. ${usd(r.interest)} interest added to what's left.`, tone: 'info' }
          : { text: `Missed payment! $35 late fee and a big hit to your score.${v.penalty ? ` Your card's rate is now ${(v.apr * 100).toFixed(2)}% for good.` : ''}`, tone: 'bad' },
    );
    setStatement(false);
    gap.current = 0.8;
    refresh();
    if (v.lost || v.month >= MONTHS) finishRun();
  };

  const choose = (how: 'card' | 'debit' | 'skip', withDeal = false) => {
    const v = s.current;
    const p = item;
    if (!p || over.current) return;
    if (withDeal && deal) {
      takeOffer(v);
      p.amount = Math.round(p.amount * (1 - deal.saving / 100));
      setNote({ text: `New store card: ${deal.saving}% off, $500 more credit, and a hard inquiry on your report.`, tone: 'info' });
    }
    if (!buy(v, p, how)) {
      playSfx('wrong');
      setNote({ text: how === 'skip' ? `${p.label} is a need: you can't skip it.` : how === 'debit' ? 'Not enough cash for debit. Use the card.' : 'Declined: that would go over your credit limit.', tone: 'bad' });
      return;
    }
    playSfx(how === 'skip' ? 'pop' : 'cash');
    setItem(null);
    setDeal(null);
    gap.current = 0.5;
    refresh();
  };

  useGameClock((dt) => {
    if (over.current || statement) return;
    const v = s.current;
    t.current += dt;
    gap.current -= dt;
    if (item) {
      age.current += dt;
      // Left too long: needs go on the card, wants are skipped
      if (age.current > 4) {
        const how = item.need ? 'card' : 'skip';
        if (!buy(v, item, how)) buy(v, item, 'debit');
        setItem(null);
        setDeal(null);
        gap.current = 0.4;
        refresh();
      }
    } else if (gap.current <= 0 && t.current < MONTH_SECONDS - 1) {
      const p = purchase(rng, id.current++);
      setItem(p);
      setDeal(!p.need && v.cards < 3 && rng.next() < 0.18 ? offer(rng, id.current++) : null);
      age.current = 0;
    }
    if (t.current >= MONTH_SECONDS) {
      t.current = 0;
      if (item) {
        const how = item.need ? 'card' : 'skip';
        if (!buy(v, item, how)) buy(v, item, 'debit');
        setItem(null);
        setDeal(null);
      }
      setStatement(true);
      playSfx('tick');
      refresh();
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (statement) {
        if (key === '1') settle('full');
        else if (key === '2') settle('min');
        else if (key === '3') settle('late');
        else return;
      } else if (item) {
        if (key === 'arrowleft' || key === 'c') choose('card');
        else if (key === 'arrowright' || key === 'd') choose('debit');
        else if (key === 'arrowdown' || key === 's') choose('skip');
        else return;
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const util = v.limit > 0 ? v.balance / v.limit : 0;
  const meters: MeterSpec[] = [
    { label: 'Credit score', icon: '📈', value: v.score, fill: (v.score - 300) / 550, text: `${v.score}`, tone: v.score >= 720 ? 'good' : v.score >= 640 ? 'warn' : 'bad' },
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / 1000, text: usd(v.cash), tone: v.cash < 50 ? 'warn' : 'good' },
    { label: 'Card balance', icon: '💳', value: v.balance, fill: util, text: `${usd(v.balance)} · ${Math.round(util * 100)}%`, tone: util > 0.5 ? 'bad' : util > 0.3 ? 'warn' : 'good' },
    { label: 'Interest paid', icon: '🔥', value: v.interestPaid, fill: v.interestPaid / 300, text: usd(v.interestPaid + v.fees), tone: v.interestPaid + v.fees > 0 ? 'bad' : 'good' },
  ];
  const min = minimumDue(v);
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month + t.current / MONTH_SECONDS) / MONTHS} label={`Month ${Math.min(MONTHS, v.month + 1)} of ${MONTHS} · $500 pay, $260 rent each month`} />
      <div className="sc-wrap">
        <Tower s={v} />
        <div className="sc-side">
          {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
          {statement ? (
            <div className="bk-app sc-statement">
              <b className="gk-db-title">Statement due</b>
              <div className="bk-facts">
                <span>
                  Balance <b>{usd(v.balance)}</b>
                </span>
                <span>
                  Minimum <b>{usd(min)}</b>
                </span>
                <span>
                  Your cash <b>{usd(v.cash)}</b>
                </span>
              </div>
              <div className="sc-pay">
                <button type="button" className="lf-choice right" disabled={v.balance > 0 && v.cash < v.balance} onClick={() => settle('full')}>
                  1 · Pay in full
                </button>
                <button type="button" className="lf-choice left" disabled={v.balance > 0 && v.cash < min} onClick={() => settle('min')}>
                  2 · Pay minimum
                </button>
                <button type="button" className="lf-choice skip" onClick={() => settle('late')}>
                  3 · Skip it
                </button>
              </div>
              <span className="tiny muted">In full: solid platform, $0 interest. Minimum: it cracks and 24% interest piles on. Skip: a gap and a late fee.</span>
            </div>
          ) : item ? (
            <div className="bk-app">
              <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                <span className="lf-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <div className="col" style={{ gap: 2 }}>
                  <b>
                    {item.label}: {usd(item.amount)}
                  </b>
                  <span className="small">{item.need ? 'A need' : 'A want'}</span>
                </div>
              </div>
              <div className="sc-pay">
                <button type="button" className="lf-choice right" onClick={() => choose('card')}>
                  ← Card
                </button>
                <button type="button" className="lf-choice left" onClick={() => choose('debit')}>
                  Debit →
                </button>
                <button type="button" className="lf-choice skip" disabled={item.need} onClick={() => choose('skip')}>
                  ↓ Skip
                </button>
              </div>
              {deal && (
                <button type="button" className="btn small gold" onClick={() => choose('card', true)}>
                  🏷️ {deal.text}
                </button>
              )}
            </div>
          ) : (
            <div className="lf-after">Out and about…</div>
          )}
        </div>
      </div>
    </>
  );
}

/** The climb: one platform per statement, the newest on top, your score as the height. */
function Tower({ s }: { s: CreditState }) {
  const rows = s.history.slice(-9).reverse();
  return (
    <div className="sc-tower" aria-label={`Credit score ${s.score}`}>
      <div className="sc-height">
        <span style={{ height: `${((s.score - 300) / 550) * 100}%` }} />
        <b>{s.score}</b>
      </div>
      <div className="sc-plats">
        <div className="sc-climber" aria-hidden="true">
          🧑
        </div>
        {rows.map((h, i) => (
          <div key={s.history.length - i} className={cls('sc-plat', h)}>
            {h === 'full' ? 'Paid in full' : h === 'min' ? 'Minimum: cracking' : 'Missed!'}
          </div>
        ))}
        {!rows.length && <div className="sc-plat ground">Start: no credit history yet</div>}
      </div>
    </div>
  );
}
