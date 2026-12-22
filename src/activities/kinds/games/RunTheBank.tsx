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
  outlook,
  resolveSituation,
  riskLight,
  situationFor,
  takeaway,
  type Situation,
  type Applicant,
  type BankState,
} from '@/game/sims/bank';
import { Debrief, Light, Meters, News, Progress, book, call, flash, guard, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const k = (v: number) => `${v < 0 ? '-' : ''}$${Math.round(Math.abs(v) / 1000).toLocaleString('en-US')}k`;
const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

/** The big decisions, as they read among your biggest calls. */
const CALLS: Record<Situation['id'], string> = { 'big-deposit': 'The big deposit', 'late-borrower': 'The borrower who fell behind', examiner: "The examiner's visit", 'sell-loans': 'Selling your loans' };

export default function RunTheBank(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Bank key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Bank({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<BankState>(null as unknown as BankState);
  const easy = isEntry();
  const monthSecs = easy ? MONTH_SECONDS + 1.5 : MONTH_SECONDS;
  if (!s.current) {
    const extra = activeUnlocks('run-the-bank').length > 0;
    s.current = newBank({ easy, hikes: !easy || extra, hikeAgain: !easy && extra });
  }
  const quarter = useRef(0);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [app, setApp] = useState<Applicant | null>(null);
  const [sit, setSit] = useState<Situation | null>(null);
  const [news, setNews] = useState<Note | null>(null);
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
    const was = s.current.profit;
    const text = resolveSituation(s.current, sit.id, yes);
    const cost = s.current.profit - was;
    if (text) setNews({ text, tone: cost < 0 ? 'bad' : 'info', stamp: cost < 0 ? 'Costly' : 'Decided' });
    if (cost) book(CALLS[sit.id], cost);
    else playSfx(yes ? 'cash' : 'pop');
    setSit(null);
    refresh();
  };

  const decide = (yes: boolean) => {
    const a = app;
    if (!a || over.current || sit) return;
    const b = s.current;
    const light = riskLight(b, a);
    const left = (b.vault - b.owedCentral - a.amount) / b.deposits;
    guard(
      yes && a.amount <= b.vault
        ? light === 'bad'
          ? { title: 'This one looks risky', text: `${a.name} often misses bills or already owes a lot. If they stop paying, your bank loses about ${k(a.amount * 0.6)}.` }
          : left < 0.12 && { title: 'Your vault would run low', text: `Only ${pct(Math.max(0, left), 0)} of your savers' money would still be in the vault. Every month some of them come for their cash, and an empty vault ends the game.` }
        : null,
      () => rule(yes),
    );
  };
  const rule = (yes: boolean) => {
    const a = app;
    if (!a) return;
    const light = riskLight(s.current, a);
    const o = outlook(s.current, a);
    const sum = easy ? '' : ` Expected: ${k(o.interest)} interest against ${k(o.loss)} of likely losses.`;
    const was = k(s.current.vault);
    if (yes) {
      if (!approve(s.current, a)) {
        playSfx('wrong');
        setNews({ text: `Not enough cash in the vault for ${a.name}'s loan.`, tone: 'bad' });
        return;
      }
      playSfx('cash');
      setNews({
        stamp: light === 'good' ? 'Smart loan' : light === 'warn' ? 'A gamble' : 'Risky loan',
        tone: light === 'good' ? 'good' : light === 'warn' ? 'info' : 'bad',
        text: (light === 'good' ? `${a.name} is likely to pay it all back, with about ${k(o.interest)} of interest this year.` : light === 'warn' ? `${a.name} could go either way.` : `${a.name} may well stop paying, and that would cost ${k(a.amount * 0.6)}.`) + sum,
        rows: [{ label: 'Vault', from: was, to: k(s.current.vault), tone: 'warn' }],
      });
    } else {
      decline(s.current);
      playSfx('pop');
      setNews({
        stamp: light === 'good' ? 'Missed out' : light === 'bad' ? 'Good no' : 'Turned down',
        tone: light === 'good' ? 'bad' : light === 'bad' ? 'good' : 'info',
        text: (light === 'good' ? `${a.name} was a safe borrower. That was about ${k(o.interest)} of interest you will not earn.` : light === 'bad' ? `${a.name} was more likely to cost the bank money than to make it.` : `${a.name} could have gone either way.`) + sum,
      });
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
      if (appAge.current > monthSecs * (easy ? 1.5 : 0.9)) {
        decline(v);
        setApp(null);
        setNews({ text: `${app.name} got tired of waiting and went to the bank across the street.`, tone: 'info' });
        appT.current = 0.4;
      }
    } else if (appT.current <= 0) {
      setApp(applicant(rng, nextId.current++));
      appAge.current = 0;
    }
    if (t.current >= monthSecs) {
      t.current = 0;
      const r = endMonth(v, rng);
      appT.current = Math.min(appT.current, monthSecs / APPS_PER_MONTH);
      // Interest adds up quietly for each loan, and shows as one payday a quarter
      for (const p of r.paidIn) call(`Lending to ${p.name}`, p.amount);
      quarter.current += r.net;
      const failed = r.failed.reduce((x, f) => x + f.loss, 0);
      if (failed) {
        const mine = r.failed.filter((f) => f.name);
        for (const f of mine) call(`Lending to ${f.name}`, -f.loss);
        flash(-failed, mine[0] ? `${mine[0].name} stopped paying` : 'An old loan went bad');
      } else if (v.week % 3 === 0 && !r.rush) {
        flash(quarter.current, 'Interest earned, less what savers got');
        quarter.current = 0;
      }
      if (r.hike) setNews({ stamp: 'Rate hike', text: `The central bank raised rates by ${HIKE * 100} points. The bank across the street now pays savers ${(v.rival.save * 100).toFixed(1)}%. Your loans already made keep their old rates.`, tone: 'bad' });
      else if (r.rush) setNews({ stamp: 'Rush', text: `Worried customers took out ${k(r.withdrawn)} in one month.`, rows: [{ label: 'Vault', from: k(v.vault + r.withdrawn), to: k(v.vault), tone: 'bad' }], tone: 'bad' });
      else if (r.defaulted) setNews({ stamp: 'Bad loan', text: `${r.failed.find((f) => f.name)?.name ?? 'A borrower'} stopped paying. You got 40% of the ${k(r.defaulted)} back and lost the rest.`, tone: 'bad' });
      else if (v.rumour) setNews({ text: 'Rumour going round town: people are nervous about your bank. Expect a rush next month!', tone: 'bad' });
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

  useNow(() => {
    const b = s.current;
    if (sit) return sit.id === 'late-borrower' ? 'Cutting the rate means you earn less, but the borrower can keep paying. Writing it off loses most of the loan today.' : 'Holding at least 10% of deposits as cash is the rule. If you are short, borrowing costs less than the fine.';
    if (!app) return 'Wait for the next customer. Keep an eye on the vault: savers can ask for their money any time.';
    if ((b.vault - app.amount) / b.deposits < 0.12) return 'Your vault is getting low. Say no for now so savers can still get their money.';
    const l = riskLight(b, app);
    return l === 'good' ? `The light is green, so ${app.name} will probably pay you back. Approve it.` : l === 'warn' ? `The light is yellow: ${app.name} might pay, might not. It is fine to say no.` : `The light is red. ${app.name} would probably cost you money. Decline it.`;
  });

  const v = s.current;
  const rr = reserveRatio(v);
  const meters: MeterSpec[] = [
    { label: 'Vault cash', icon: '🔐', value: v.vault, fill: rr / 0.4, text: `${k(v.vault)} · ${pct(rr, 0)}`, tone: rr < 0.1 ? 'bad' : rr < 0.18 ? 'warn' : 'good' },
    { label: 'Deposits', icon: '🏦', value: v.deposits, fill: v.deposits / 1_500_000, text: k(v.deposits) },
    { label: 'Loans out', icon: '📄', value: loansOut(v), fill: loansOut(v) / 1_000_000, text: `${k(loansOut(v))} · ${v.loans.length}` },
    { label: 'Profit', icon: '💰', value: v.profit, fill: Math.max(0, v.profit) / 60000, text: k(v.profit), tone: v.profit < 0 ? 'bad' : 'good', purse: true },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.week + t.current / monthSecs) / MONTHS} label={`Month ${Math.min(MONTHS, v.week + 1)} of ${MONTHS}`} />
      {easy ? (
        <p className="bk-fixed">
          You pay savers <b>{pct(v.saveRate, 0)}</b> and charge borrowers <b>{pct(v.loanRate, 0)}</b>. The difference is how a bank makes money.
        </p>
      ) : (
      <div className="bk-rates">
        <RateSlider label="Savings rate you pay" value={v.saveRate} min={0} max={0.06} rival={v.rival.save} onChange={(x) => ((v.saveRate = x), refresh())} hint={v.saveRate > v.rival.save ? 'Above the rival: deposits flow in' : v.saveRate < v.rival.save ? 'Below the rival: savers drift away' : 'Same as the rival'} />
        <RateSlider label="Loan rate you charge" value={v.loanRate} min={0.04} max={0.2} rival={v.rival.loan} onChange={(x) => ((v.loanRate = x), refresh())} hint={v.loanRate > v.rival.loan + 0.02 ? 'Steep: more borrowers will struggle to pay' : v.loanRate < v.rival.loan ? 'Cheap: thin earnings on each loan' : 'Close to the market'} />
      </div>
      )}
      <News note={news} />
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
            {easy ? (
              <>
                <Light tone={riskLight(v, app)} text={{ good: 'Likely to pay you back', warn: 'Could go either way', bad: 'Likely to lose you money' }[riskLight(v, app)]} />
                <div className="bk-facts">
                  <span>
                    Pays bills on time: <b>{app.score >= 700 ? 'almost always' : app.score >= 620 ? 'usually' : 'often late'}</b>
                  </span>
                  <span>
                    Already owes <b>{app.dti <= 0.25 ? 'a little' : app.dti <= 0.4 ? 'some' : 'a lot'}</b>
                  </span>
                </div>
              </>
            ) : (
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
            )}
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
        <button type="button" className="btn small danger" disabled={v.emergency} onClick={() => (borrowEmergency(v) && (book('Emergency loan fee', -EMERGENCY.fee), setNews({ stamp: 'Rescued', text: `The central bank lent you ${k(EMERGENCY.cash)} for a ${k(EMERGENCY.fee)} fee. Only once!`, tone: 'info' })), refresh())}>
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
