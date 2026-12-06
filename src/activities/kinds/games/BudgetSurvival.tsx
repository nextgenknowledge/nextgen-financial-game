'use client';
/**
 * Budget Survival (Budget Planner Hall): split each payday into three jars, then answer one card a
 * day for four weeks, with a perk to pick at the end of each week. Model: src/game/sims/budgetSurvival.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { DAYS, DAY_SECONDS, PERKS, RENT, WEEKS, answerCard, autoSplit, budgetScore, dailyNeeds, drawCard, drop, endDay, finished, lossCause, newBudget, offerPerks, payBills, pickPerk, saved, takeaway, weeklyNeeds, type BudgetState, type Jar, type PerkId } from '@/game/sims/budgetSurvival';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function BudgetSurvival(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Month key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `${v < 0 ? '-' : ''}£${Math.round(Math.abs(v))}`;
const JARS: { id: Jar; name: string; icon: string; hint: string }[] = [
  { id: 'needs', name: 'Needs', icon: '🏠', hint: 'Rent, food, travel, emergencies' },
  { id: 'wants', name: 'Wants', icon: '🎟', hint: 'Fun, treats, nights out' },
  { id: 'save', name: 'Savings', icon: '🐷', hint: 'Your buffer, and what you keep' },
];

function Month({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<BudgetState>(newBudget());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'Payday! Drop your pay into the three jars. Rent comes out of Needs straight away, and food and travel every day.', tone: 'info' });
  const t = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = budgetScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🐷' : '💸',
      title: `Month survived: ${gbp(saved(v))} saved of ${gbp(v.earned)} earned`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          <span>Fun spending</span>
          <b>{gbp(v.wantsSpent)}</b>
          <span>Subscriptions</span>
          <b className={v.subsPaid ? 'bad' : undefined}>{gbp(v.subsPaid)}</b>
          <span>Overdraft fees and charges</span>
          <b className={v.feesPaid ? 'bad' : undefined}>{gbp(v.feesPaid)}</b>
          <span>Splurges when your mood ran out</span>
          <b className={v.splurges ? 'bad' : undefined}>{v.splurges}</b>
        </div>
      ),
      summary: `Saved ${gbp(saved(v))} of ${gbp(v.earned)}.`,
    });
  };

  const newDay = () => {
    t.current = 0;
    drawCard(s.current, rng);
    refresh();
  };

  const doneSplit = () => {
    const v = s.current;
    if (v.toSplit > 0) return;
    payBills(v);
    playSfx('pop');
    setNote({ text: `Rent of ${gbp(RENT)}${v.subs.length ? ' and your subscriptions' : ''} paid from Needs.`, tone: 'info' });
    newDay();
  };

  const closeDay = () => {
    const v = s.current;
    const r = endDay(v);
    if (r.splurged) (playSfx('wrong'), setNote({ text: 'Your mood hit zero and you blew £40 on a splurge. A little planned fun is cheaper.', tone: 'bad' }));
    if (finished(v)) return finishRun();
    if (r.weekEnd) {
      offerPerks(v, rng);
      playSfx('pop');
      refresh();
      return;
    }
    newDay();
  };

  const answer = (yes: boolean) => {
    const v = s.current;
    const c = v.card;
    if (!c || over.current || t.current < 0.25) return;
    const before = v.fees;
    answerCard(v, yes);
    if (c.kind === 'emergency') playSfx('wrong');
    else playSfx(yes ? 'coin' : 'click');
    if (v.fees > before) setNote({ text: `Overdrawn! The bank charged a £25 fee.`, tone: 'bad' });
    else if (c.kind === 'emergency') setNote({ text: `Paid ${gbp(c.cost)} for that. ${v.jars.save > 0 ? 'Savings are there for this.' : ''}`, tone: 'info' });
    else if (c.kind === 'trial' && yes) setNote({ text: `Trial kept. From next week it costs £${c.weekly} a week.`, tone: 'info' });
    else setNote(null);
    closeDay();
  };

  const perk = (p: PerkId) => {
    const v = s.current;
    if (!v.perkOffer) return;
    pickPerk(v, p);
    playSfx('cash');
    setNote({ text: `${PERKS[p].name}: ${PERKS[p].text.toLowerCase()}. Payday again!`, tone: 'good' });
    refresh();
  };

  const coin = (jar: Jar, n: number) => {
    if (drop(s.current, jar, n)) playSfx('coin');
    refresh();
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current || !v.card) return;
    t.current += dt;
    if (t.current >= DAY_SECONDS) {
      t.current = 1;
      answer(false);
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const v = s.current;
      const key = e.key.toLowerCase();
      if (v.card && (key === 'y' || key === 'arrowright')) answer(true);
      else if (v.card && (key === 'n' || key === 'arrowleft')) answer(false);
      else if (v.perkOffer && (key === '1' || key === '2')) perk(v.perkOffer[Number(key) - 1]);
      else if (!v.card && !v.perkOffer && v.toSplit > 0 && ['1', '2', '3'].includes(key)) coin(JARS[Number(key) - 1].id, 1);
      else if (!v.card && !v.perkOffer && v.toSplit === 0 && key === 'enter') doneSplit();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Mood', icon: '😊', value: v.mood, fill: Math.max(0, v.mood) / 100, text: `${Math.round(Math.max(0, v.mood))}`, tone: v.mood < 25 ? 'bad' : v.mood < 45 ? 'warn' : 'good' },
    { label: 'Saved', icon: '🐷', value: v.jars.save, fill: Math.max(0, Math.min(1, v.jars.save / 250)), text: gbp(v.jars.save) },
    { label: 'Fees paid', icon: '🏦', value: v.feesPaid, fill: Math.min(1, v.feesPaid / 75), text: gbp(v.feesPaid), tone: v.feesPaid ? 'bad' : undefined },
  ];
  const week = Math.min(WEEKS, Math.floor((v.day - 1) / 7) + 1);
  const jars = (
    <div className="bs-jars">
      {JARS.map((j, k) => (
        <div key={j.id} className={cls('bs-jar', v.jars[j.id] < 0 && 'neg')}>
          <span aria-hidden="true" className="bs-icon">
            {j.icon}
          </span>
          <b>{j.name}</b>
          <b className="bs-amt">{gbp(v.jars[j.id])}</b>
          <span className="tiny muted">{j.hint}</span>
          {!v.card && !v.perkOffer ? (
            <span className="bs-coins">
              <button type="button" className="btn small" onClick={() => coin(j.id, -1)} disabled={v.jars[j.id] < 10}>
                -£10
              </button>
              <button type="button" className="btn small" onClick={() => coin(j.id, 1)} disabled={v.toSplit < 10}>
                +£10 ({k + 1})
              </button>
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );

  if (v.perkOffer)
    return (
      <>
        <Meters items={meters} />
        <Progress value={(v.day - 1) / DAYS} label={`End of week ${week - 1}: pick a perk`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
        <div className="bs-perks">
          {v.perkOffer.map((p, k) => (
            <button key={p} type="button" className="bk-app bs-perk" onClick={() => perk(p)}>
              <span aria-hidden="true" className="bs-icon">
                {PERKS[p].icon}
              </span>
              <b>
                {PERKS[p].name} ({k + 1})
              </b>
              <span className="small">{PERKS[p].text}</span>
            </button>
          ))}
        </div>
      </>
    );

  if (!v.card)
    return (
      <>
        <Meters items={meters} />
        <Progress value={(v.day - 1) / DAYS} label={`Payday, week ${week} of ${WEEKS}`} />
        {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
        <div className="bs-pay">
          <b>
            {gbp(v.toSplit)} left to split
          </b>
          <span className="small muted">
            This week Needs will pay about {gbp(weeklyNeeds(v))}: rent {gbp(RENT)}, plus {gbp(dailyNeeds(v))} a day for food and travel{v.subs.length ? ', plus subscriptions' : ''}.
          </span>
          <button type="button" className="btn small" onClick={() => (autoSplit(v), playSfx('coin'), refresh())} disabled={v.toSplit === 0}>
            Split the rest 50/30/20
          </button>
        </div>
        {jars}
        <button type="button" className="btn primary bs-go" onClick={doneSplit} disabled={v.toSplit > 0}>
          Start the week (Enter)
        </button>
      </>
    );

  const c = v.card;
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.day - 1 + t.current / DAY_SECONDS) / DAYS} label={`Week ${week}, day ${((v.day - 1) % 7) + 1} · ${DAYS - v.day + 1} days to go`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className={cls('bs-card', c.kind)}>
        <span aria-hidden="true" className="bs-icon">
          {c.icon}
        </span>
        <b>{c.text}</b>
        {c.kind === 'want' && <span className="small">{gbp(c.cost)} from Wants</span>}
        {c.kind === 'emergency' && <span className="small">{gbp(c.cost)}, from Needs (then Savings). This one has to be paid.</span>}
        <div className="lf-choices">
          {c.kind === 'emergency' ? (
            <button type="button" className="lf-choice right" onClick={() => answer(true)}>
              Pay it (Y)
            </button>
          ) : (
            <>
              <button type="button" className="lf-choice right" onClick={() => answer(true)}>
                {c.kind === 'trial' ? 'Keep it' : c.kind === 'free' ? 'Go' : 'Buy it'} (Y)
              </button>
              <button type="button" className="lf-choice left" onClick={() => answer(false)}>
                {c.kind === 'trial' ? 'Cancel' : 'Skip'} (N)
              </button>
            </>
          )}
        </div>
      </div>
      {jars}
    </>
  );
}
