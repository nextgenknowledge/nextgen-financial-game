'use client';
/**
 * Run the Bank (Fin City Bank): one year in about a minute and a half. You take over a bank with
 * loans already on the books: set the savings and loan rates, judge a couple of big loan
 * applications a month, and make four bigger calls (a costly deposit, a borrower falling behind,
 * the bank examiner, an offer for your loans) while the clock waits. Model: src/game/sims/bank.ts.
 */
import { activeUnlocks } from './career';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import {
  APPS_PER_MONTH,
  EMERGENCY,
  MONTHS,
  MONTH_SECONDS,
  HIKE,
  applicant,
  approve,
  bankScore,
  borrowEmergency,
  decline,
  endMonth,
  loansOut,
  newBank,
  reserveRatio,
  resolveSituation,
  situationFor,
  takeaway,
  type Situation,
  type Applicant,
  type BankState,
} from '@/game/sims/bank';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const k = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v) / 1000).toLocaleString('en-US')}k`;
const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

export default function RunTheBank(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Bank key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Bank({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<BankState>(newBank({ hikes: activeUnlocks('run-the-bank').length > 0 }));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [app, setApp] = useState<Applicant | null>(null);
  const [sit, setSit] = useState<Situation | null>(null);
  const [news, setNews] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const t = useRef(0);
  const appT = useRef(0.8);
  const appAge = useRef(0);
  const nextId = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    onEnd({
      score: bankScore(v),
      won: !v.lost,
      icon: v.lost ? '🏃' : v.profit > 0 ? '🏦' : '📉',
      title: v.lost ? 'Bank run!' : v.profit >= 60000 ? 'A rock-solid bank' : v.profit > 0 ? 'Doors open, books in the black' : 'Open, but losing money',
      cause: v.lost?.cause ?? (v.profit <= 0 ? `You paid savers ${k(v.interestPaid)} but earned only ${k(v.interestEarned)} from loans${v.defaults ? ` and lost ${k(v.defaults * 0.6)} to bad loans` : ''}.` : undefined),
      takeaway: takeaway(v),
      summary: `Profit ${k(v.profit)} over the year.`,
    });
  };

  const choose = (yes: boolean) => {
    if (!sit) return;
    const text = resolveSituation(s.current, sit.id, yes);
    if (text) setNews({ text, tone: 'info' });
    playSfx(yes ? 'cash' : 'pop');
    setSit(null);
    refresh();
  };

  const decide = (yes: boolean) => {
    const a = app;
    if (!a || over.current || sit) return;
    if (yes) {
      if (!approve(s.current, a)) {
        playSfx('wrong');
        setNews({ text: `Not enough cash in the vault for ${a.name}'s loan.`, tone: 'bad' });
        return;
      }
      playSfx('cash');
    } else {
      decline(s.current);
      playSfx('pop');
    }
    setApp(null);
    appT.current = 0.6;
    refresh();
  };

  useGameClock((dt) => {
    if (over.current || sit) return;
    const v = s.current;
    t.current += dt;
    appT.current -= dt;
    if (app) {
      appAge.current += dt;
      // Waiting too long: the customer goes to the rival bank
      if (appAge.current > MONTH_SECONDS * 0.9) {
        decline(v);
        setApp(null);
        setNews({ text: `${app.name} got tired of waiting and went to the bank across the street.`, tone: 'info' });
        appT.current = 0.4;
      }
    } else if (appT.current <= 0) {
      setApp(applicant(rng, nextId.current++));
      appAge.current = 0;
    }
    if (t.current >= MONTH_SECONDS) {
      t.current = 0;
      const r = endMonth(v, rng);
      appT.current = Math.min(appT.current, MONTH_SECONDS / APPS_PER_MONTH);
      if (r.hike) setNews({ text: `The central bank raised rates by ${HIKE * 100} points. The bank across the street now pays savers ${(v.rival.save * 100).toFixed(1)}%. Your loans already made keep their old rates.`, tone: 'bad' });
      else if (r.rush) setNews({ text: `A rush! Customers pulled ${k(r.withdrawn)} in one month.`, tone: 'bad' });
      else if (r.defaulted) setNews({ text: `A borrower couldn't pay: ${k(r.defaulted)} loan went bad (you got 40% back).`, tone: 'bad' });
      else if (v.rumour) setNews({ text: 'Rumour going round town: people are nervous about your bank. Expect a rush next month!', tone: 'bad' });
      else setNews(null);
      if (v.rumour) playSfx('tick');
      refresh();
      if (v.lost || v.week >= MONTHS) finishRun();
      else {
        const next = situationFor(v);
        if (next) {
          setSit(next);
          playSfx('pop');
        }
      }
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const yes = e.key === 'ArrowRight' || e.key.toLowerCase() === 'y';
      const no = e.key === 'ArrowLeft' || e.key.toLowerCase() === 'n';
      if (sit && (yes || (no && sit.no))) choose(yes);
      else if (yes) decide(true);
      else if (no) decide(false);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const rr = reserveRatio(v);
  const meters: MeterSpec[] = [
    { label: 'Vault cash', icon: '🔐', value: v.vault, fill: rr / 0.4, text: `${k(v.vault)} · ${pct(rr, 0)}`, tone: rr < 0.1 ? 'bad' : rr < 0.18 ? 'warn' : 'good' },
    { label: 'Deposits', icon: '🏦', value: v.deposits, fill: v.deposits / 1_500_000, text: k(v.deposits) },
    { label: 'Loans out', icon: '📄', value: loansOut(v), fill: loansOut(v) / 1_000_000, text: `${k(loansOut(v))} · ${v.loans.length}` },
    { label: 'Profit', icon: '💰', value: v.profit, fill: Math.max(0, v.profit) / 60000, text: k(v.profit), tone: v.profit < 0 ? 'bad' : 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.week + t.current / MONTH_SECONDS) / MONTHS} label={`Month ${Math.min(MONTHS, v.week + 1)} of ${MONTHS}`} />
      <div className="bk-rates">
        <RateSlider label="Savings rate you pay" value={v.saveRate} min={0} max={0.06} rival={v.rival.save} onChange={(x) => ((v.saveRate = x), refresh())} hint={v.saveRate > v.rival.save ? 'Above the rival: deposits flow in' : v.saveRate < v.rival.save ? 'Below the rival: savers drift away' : 'Same as the rival'} />
        <RateSlider label="Loan rate you charge" value={v.loanRate} min={0.04} max={0.2} rival={v.rival.loan} onChange={(x) => ((v.loanRate = x), refresh())} hint={v.loanRate > v.rival.loan + 0.02 ? 'Steep: more borrowers will struggle to pay' : v.loanRate < v.rival.loan ? 'Cheap: thin earnings on each loan' : 'Close to the market'} />
      </div>
      {news && <div className={cls('bk-news', news.tone)}>{news.text}</div>}
      <div className="bk-stage">
        {sit ? (
          <div className="bk-app bk-sit">
            <b className="bk-sit-title">{sit.title}</b>
            <span className="small">{sit.text}</span>
            <div className="lf-choices">
              {sit.no && (
                <button type="button" className="lf-choice left" onClick={() => choose(false)}>
                  {sit.no}
                </button>
              )}
              <button type="button" className="lf-choice right" onClick={() => choose(true)}>
                {sit.yes}
              </button>
            </div>
          </div>
        ) : app ? (
          <div className="bk-app">
            <div className="row" style={{ gap: 10, alignItems: 'center' }}>
              <span className="lf-icon" aria-hidden="true">
                {app.icon}
              </span>
              <div className="col" style={{ gap: 2 }}>
                <b>
                  {app.name} wants {k(app.amount)}
                </b>
                <span className="small">to {app.purpose}</span>
              </div>
            </div>
            <div className="bk-facts">
              <span className={cls(app.score >= 700 ? 'good' : app.score < 620 ? 'bad' : '')}>
                Credit score <b>{app.score}</b>
              </span>
              <span className={cls(app.dti <= 0.36 ? 'good' : app.dti > 0.45 ? 'bad' : '')}>
                Debt-to-income <b>{pct(app.dti, 0)}</b>
              </span>
              <span>
                Earns you <b>{k((app.amount * v.loanRate * (MONTHS - v.week)) / 12)}</b> by year end at {pct(v.loanRate)}
              </span>
            </div>
            <div className="lf-choices">
              <button type="button" className="lf-choice left" onClick={() => decide(false)}>
                ← Decline
              </button>
              <button type="button" className="lf-choice right" onClick={() => decide(true)}>
                Approve →
              </button>
            </div>
          </div>
        ) : (
          <div className="lf-after">Waiting for the next customer…</div>
        )}
      </div>
      <div className="row between wrap" style={{ gap: 8 }}>
        <span className="tiny muted">Approve with → or Y, decline with ← or N. Keep cash in the vault: every month some customers withdraw.</span>
        <button type="button" className="btn small danger" disabled={v.emergency} onClick={() => (borrowEmergency(v) && (playSfx('coin'), setNews({ text: `The central bank lent you ${k(EMERGENCY.cash)} for a ${k(EMERGENCY.fee)} fee. Only once!`, tone: 'info' })), refresh())}>
          {v.emergency ? 'Central bank loan used' : `Emergency: borrow ${k(EMERGENCY.cash)} from the central bank`}
        </button>
      </div>
    </>
  );
}

function RateSlider({ label, value, min, max, rival, onChange, hint }: { label: string; value: number; min: number; max: number; rival: number; onChange: (v: number) => void; hint: string }) {
  return (
    <label className="bk-rate">
      <span className="row between">
        <b className="small">{label}</b>
        <b>{pct(value)}</b>
      </span>
      <input type="range" min={min} max={max} step={0.0025} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="tiny muted">
        Rival bank: {pct(rival)} · {hint}
      </span>
    </label>
  );
}
