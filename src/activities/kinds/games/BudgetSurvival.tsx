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
import { DAY_SECONDS as DECIDE, OVERDRAFT_FEE, PERKS, RENT, SPLURGE, YEARLY_BILL, answerCard, autoSplit, budgetScore, dailyNeeds, drawCard, drop, endDay, finished, lossCause, newBudget, offerPerks, payBills, pickPerk, saved, takeaway, weeklyNeeds, type BudgetState, type Jar, type PerkId } from '@/game/sims/budgetSurvival';
import { Debrief, Meters, News, Progress, Light, book, call, flash, guard, isEntry, useGameClock, useNow, usePounds, useRuns, type MeterSpec, type Note } from './kit';

export default function BudgetSurvival(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Month key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const gbp = (v: number) => `${v < 0 ? '-' : ''}£${Math.round(Math.abs(v))}`;
/** "StreamBox free trial" is just StreamBox once you pay for it. */
const plain = (name: string) => name.replace(' free trial', '');
const JARS: { id: Jar; name: string; icon: string; hint: string }[] = [
  { id: 'needs', name: 'Needs', icon: '🏠', hint: 'Rent, food, travel, emergencies' },
  { id: 'wants', name: 'Wants', icon: '🎟', hint: 'Fun, treats, nights out' },
  { id: 'save', name: 'Savings', icon: '🐷', hint: 'Your buffer, and what you keep' },
];

function Month({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<BudgetState>(null as unknown as BudgetState);
  const easy = isEntry();
  usePounds();
  const DAY_SECONDS = easy ? 12 : DECIDE + 1;
  if (!s.current) s.current = newBudget(rng, easy ? 'entry' : 'advanced');
  const WEEKS = s.current.weeks;
  const DAYS = WEEKS * 7;
  /** Savings before this week's pay was split. */
  const savedBefore = useRef(s.current.jars.save);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ stamp: 'Payday', text: easy ? 'Drop your pay into the three jars. Fill Needs first: it pays the rent and your food.' : `You work shifts, so each payday is different. Rent comes out of Needs straight away, and a ${gbp(YEARLY_BILL.cost)} insurance bill lands in week 3.`, tone: 'info' });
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
      title: `${WEEKS === 4 ? 'Month' : 'Two weeks'} survived: ${gbp(saved(v))} saved of ${gbp(v.earned)} earned`,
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
    const need = weeklyNeeds(v);
    guard(v.jars.needs < need && { title: 'Your Needs jar is too small', text: `This week's rent, food and travel come to ${gbp(need)}, and Needs has ${gbp(v.jars.needs)}. The rest would come out of Savings.` }, begin);
  };
  const begin = () => {
    const v = s.current;
    const put = v.jars.save - savedBefore.current;
    if (put > 0) book('Paid into Savings', put, 'Paid into Savings');
    else playSfx('pop');
    const subs = v.subs.reduce((a, x) => a + x.weekly, 0);
    if (subs) call('Free trials you kept', -subs);
    const fees = v.feesPaid;
    payBills(v);
    if (v.feesPaid > fees) book('Overdraft fees', fees - v.feesPaid, 'Overdraft fee');
    setNote({ stamp: 'Bills paid', text: `Rent of ${gbp(RENT)}${v.subs.length ? ' and your subscriptions' : ''} paid from Needs.`, tone: 'info' });
    newDay();
  };

  const closeDay = () => {
    const v = s.current;
    const fees = v.feesPaid;
    const r = endDay(v);
    if (v.feesPaid - fees >= OVERDRAFT_FEE) {
      book('Overdraft fees', fees - v.feesPaid, 'Overdraft fee');
      setNote({ stamp: 'Overdrawn', text: `Needs and Savings are both empty, so the bank charged ${gbp(OVERDRAFT_FEE)}.`, tone: 'bad' });
    } else if (v.feesPaid > fees) call('Overdraft fees', fees - v.feesPaid);
    if (r.yearly) {
      flash(-YEARLY_BILL.cost, 'Yearly bill');
      setNote({ stamp: 'Yearly bill', text: `Your ${YEARLY_BILL.name} is due: ${gbp(YEARLY_BILL.cost)}. Putting a little aside each week for bills you know are coming is called a sinking fund.`, tone: v.jars.needs < 0 ? 'bad' : 'info' });
    }
    if (r.splurged) {
      book('Splurges', -SPLURGE, 'Splurge');
      setNote({ stamp: 'Splurge', text: `Your mood hit zero and you blew ${gbp(SPLURGE)}. A little planned fun is cheaper.`, tone: 'bad' });
    }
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
    guard(
      yes && c.kind === 'want' && c.cost > v.jars.wants
        ? { title: 'Your Wants jar cannot cover this', text: `It costs ${gbp(c.cost)} and Wants has ${gbp(v.jars.wants)}. The other ${gbp(c.cost - Math.max(0, v.jars.wants))} would come out of Savings.` }
        : yes && c.kind === 'trial' && { title: 'Free now, not later', text: `${plain(c.name!)} takes ${gbp(c.weekly!)} a week as soon as the trial ends. That is ${gbp(c.weekly! * 52)} a year.` },
      () => decide(yes),
    );
  };
  const decide = (yes: boolean) => {
    const v = s.current;
    const c = v.card;
    if (!c || over.current) return;
    const before = v.fees;
    const was = { save: v.jars.save, mood: v.mood };
    answerCard(v, yes);
    if (c.kind === 'emergency' || (yes && c.kind === 'want')) flash(-c.cost, undefined, c.kind === 'want');
    if (yes && c.kind === 'want') call('Fun and treats', -c.cost);
    const mood = { label: 'Mood', from: `${Math.round(was.mood)}`, to: `${Math.round(v.mood)}`, tone: 'good' as const };
    if (c.kind !== 'emergency') playSfx(yes ? 'coin' : 'click');
    if (v.fees > before) (book('Overdraft fees', -OVERDRAFT_FEE, 'Overdraft fee'), setNote({ stamp: 'Overdrawn', text: `There was nothing left to cover it, so the bank charged a ${gbp(OVERDRAFT_FEE)} fee.`, tone: 'bad' }));
    else if (c.kind === 'emergency') setNote({ stamp: 'Emergency paid', text: `${gbp(c.cost)} paid with no fee. ${v.jars.save < was.save ? 'Your savings covered what Needs could not.' : 'Your Needs jar had room for it.'}`, tone: 'good', rows: v.jars.save < was.save ? [{ label: 'Savings', from: gbp(was.save), to: gbp(v.jars.save), tone: 'bad' }] : undefined });
    else if (c.kind === 'trial' && yes) setNote({ stamp: 'Subscribed', text: `From next week ${plain(c.name!)} costs ${gbp(c.weekly!)} a week, ${gbp(c.weekly! * 52)} a year.`, tone: 'bad' });
    else if (c.kind === 'trial') setNote({ stamp: 'Cancelled', text: `You saved ${gbp(c.weekly! * 52)} a year by cancelling before the trial ended.`, tone: 'good' });
    else if (yes && c.kind === 'want') setNote(v.jars.save < was.save ? { stamp: 'Dipped into savings', text: 'Wants was empty, so Savings paid for it.', tone: 'bad', rows: [{ label: 'Savings', from: gbp(was.save), to: gbp(v.jars.save), tone: 'bad' }] } : { stamp: 'Planned fun', text: 'Paid from Wants, so your bills and savings are untouched.', tone: 'good', rows: [mood] });
    else if (yes) setNote({ stamp: 'Free fun', text: 'It cheered you up and cost nothing.', tone: 'good', rows: [mood] });
    else setNote(null);
    closeDay();
  };

  const perk = (p: PerkId) => {
    const v = s.current;
    if (!v.perkOffer) return;
    savedBefore.current = v.jars.save;
    pickPerk(v, p);
    playSfx('cash');
    setNote({ stamp: 'Payday', text: `${gbp(v.toSplit)} this week. New perk: ${PERKS[p].name.toLowerCase()}.`, tone: 'good' });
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

  useNow(() => {
    const c = s.current;
    if (c.perkOffer) return c.perkOffer.some((p) => p === 'mealprep' || p === 'bike') ? 'Meal prep and the bike cut a cost you pay every single day.' : 'Pick the one that saves you money every week.';
    if (!c.card) {
      const short = weeklyNeeds(c) - c.jars.needs;
      if (short > 0) return `Put ${gbp(Math.ceil(short / 10) * 10)} more into Needs. That covers this week's rent, food and travel.`;
      return c.toSplit > 0 ? 'Needs is covered. Put some of the rest in Wants, about £60, and save what is left.' : 'All split. Press Start the week.';
    }
    if (c.card.kind === 'trial') return 'Cancel it. Free trials turn into a cost every week.';
    if (c.card.kind === 'free') return 'Go! It lifts your mood and costs nothing.';
    if (c.card.kind === 'emergency') return 'This one has to be paid. It is what your savings are for.';
    if (c.card.cost > c.jars.wants) return 'Skip it. Your Wants jar does not have enough.';
    return c.mood < 60 ? 'Buy it. Your mood is getting low and Wants can pay for it.' : 'Your mood is fine, so you can skip this and save for something better.';
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Mood', icon: '😊', value: v.mood, fill: Math.max(0, v.mood) / 100, text: `${Math.round(Math.max(0, v.mood))}`, tone: v.mood < 25 ? 'bad' : v.mood < 45 ? 'warn' : 'good' },
    { label: 'Saved', icon: '🐷', value: v.jars.save, fill: Math.max(0, Math.min(1, v.jars.save / 250)), text: gbp(v.jars.save), purse: true },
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
          {easy && !v.card && j.id === 'needs' && <Light tone={v.jars.needs >= weeklyNeeds(v) ? 'good' : 'bad'} text={v.jars.needs >= weeklyNeeds(v) ? 'Enough for the week' : `Needs ${gbp(weeklyNeeds(v))}`} />}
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
        <News note={note} />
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
        <News note={note} />
        <div className="bs-pay">
          <b>
            {gbp(v.toSplit)} left to split
          </b>
          <span className="small muted">
            This week Needs will pay about {gbp(weeklyNeeds(v))}: rent {gbp(RENT)}, plus {gbp(dailyNeeds(v))} a day for food and travel{v.subs.length ? ', plus subscriptions' : ''}.{v.yearly && v.day <= YEARLY_BILL.day && ` The ${gbp(YEARLY_BILL.cost)} insurance bill is due on day ${YEARLY_BILL.day}.`}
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
      <News note={note} />
      <div className={cls('bs-card', c.kind)}>
        <span aria-hidden="true" className="bs-icon">
          {c.icon}
        </span>
        <b>{c.text}</b>
        {c.kind === 'want' && <span className="small">{gbp(c.cost)} from Wants</span>}
        {easy && c.kind === 'want' && <Light tone={c.cost <= v.jars.wants ? 'good' : 'bad'} text={c.cost <= v.jars.wants ? 'Your Wants jar can pay' : 'Not enough in Wants'} />}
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
