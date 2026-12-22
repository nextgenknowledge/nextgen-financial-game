'use client';
/**
 * Impact Mission (Charity & Giving Center): direct a $10,000 giving fund. Fund, pass on or report
 * each charity that crosses the desk. Model: src/game/sims/impactMission.ts.
 */
import { useEffect, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { GRANT, act, bestPossible, check, current, finished, impactScore, isMatched, lossCause, matching, newImpact, takeaway, type Action, type ImpactState } from '@/game/sims/impactMission';
import { Debrief, Light, Meters, Progress, book, guard, isEntry, tally, useNow, useRuns, News, type Note, type MeterSpec } from './kit';

export default function ImpactMission(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Desk key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const CAUSE: Record<string, string> = { water: 'clean water', food: 'food', school: 'education', health: 'health', trees: 'trees and parks', shelter: 'shelter' };

function Desk({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<ImpactState | null>(null);
  const easy = isEntry();
  if (!s.current) s.current = newImpact(makeRng(seed), easy ? 'entry' : 'advanced');
  const { budget: BUDGET } = s.current;
  const CARDS = s.current.deck.length;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? `You have ${usd(BUDGET)} to give away, ${usd(GRANT)} at a time. Pick the charities that help the most people, and watch for fakes.` : `You run a ${usd(BUDGET)} giving fund: ${BUDGET / GRANT} grants for ${CARDS} charities. Big claims are easy to print. You have ${s.current.checks} checks to find out what is behind them.`, tone: 'info' });
  const over = useRef(false);
  const wasMatching = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current!;
    const score = impactScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '💝' : score >= 45 ? '🤝' : '🚩',
      title: `Your fund helped ${v.helped.toLocaleString('en-US')} people`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          {v.funded.map((c) => (
            <span key={c.id} style={{ display: 'contents' }}>
              <span>{c.name}</span>
              <b className={c.fake ? 'bad' : undefined}>{c.fake ? 'fake: money gone' : `${c.people} people${c.truth ? ', not the number it claimed' : ''}`}</b>
            </span>
          ))}
          <span>Fakes reported</span>
          <b>
            {v.fakesReported} of {v.deck.filter((c) => c.fake).length}
          </b>
          <span>Most this deck could help</span>
          <b>{bestPossible(v).toLocaleString('en-US')} people</b>
          {v.cash > 0 && (
            <>
              <span>Never given</span>
              <b className="bad">{usd(v.cash)}</b>
            </>
          )}
        </div>
      ),
      summary: `Gave ${usd(v.funded.length * GRANT)} and helped ${v.helped.toLocaleString('en-US')} people.`,
    });
  };

  const decide = (a: Action) => {
    const v = s.current!;
    const c = current(v);
    if (!c) return;
    guard(
      a === 'fund' && c.fake
        ? { title: 'Look at the warning signs', text: `${c.flags.join('. ')}. Real charities do not do this.` }
        : a === 'report' && !c.fake
          ? { title: 'This one looks real', text: `${c.name} is on the charity list and tells you what it does with the money.` }
          : a === 'fund' && c.people < 10 && v.cash / GRANT < v.deck.length - v.ix && { title: 'Could the money do more?', text: `Here ${usd(GRANT)} helps ${c.people} people. Others help far more, and you have ${v.cash / GRANT} gifts left.` },
      () => settle(a),
    );
  };
  const look = () => {
    const c = check(s.current!);
    if (!c) return playSfx('wrong');
    playSfx('pop');
    setNote(c.fake ? { stamp: 'Red flags', text: `${c.name}: ${c.flags.join('. ')}.`, tone: 'bad' } : c.truth ? { stamp: 'Thin results', text: c.truth, tone: 'bad' } : { stamp: 'Checks out', text: `${c.name} is registered, publishes its accounts and can show where the money went.`, tone: 'good' });
    refresh();
  };
  const settle = (a: Action) => {
    const v = s.current!;
    const c = current(v);
    if (!c) return;
    const matched = isMatched(v, c);
    if (!act(v, a)) {
      playSfx('wrong');
      setNote({ text: 'The fund is empty. Pass or report the rest.', tone: 'bad' });
      return refresh();
    }
    if (a === 'fund') {
      const people = c.people * (matched ? 2 : 1);
      if (c.fake) book('Given to fakes', -GRANT, c.name);
      else tally(c.name, people, 'people', matched ? 'Doubled by the donor' : undefined);
      setNote(c.fake ? { stamp: 'Fake', text: `${c.name} took your ${usd(GRANT)}. ${c.flags.join('. ')}.`, tone: 'bad' } : c.truth ? { stamp: 'Thin results', text: c.truth, tone: 'bad' } : { stamp: people >= 60 ? 'Big impact' : people < 10 ? 'Small impact' : 'Funded', text: `${c.outcome.replace('$1,000', 'Your grant')}${matched ? ', doubled by the matching donor!' : '.'}`, tone: people < 10 ? 'info' : 'good', rows: [{ label: 'People helped', from: v.helped - people + '', to: v.helped + '', tone: 'good' }] });
    } else if (a === 'report') {
      playSfx(c.fake ? 'cash' : 'wrong');
      setNote(c.fake ? { stamp: 'Caught', text: `${c.name} was a scam: ${c.flags[0].toLowerCase()}. Other donors are safe now.`, tone: 'good' } : { stamp: 'Mistake', text: `${c.name} is a real registered charity. Reporting it hurt good work.`, tone: 'bad' });
    } else {
      playSfx('click');
      setNote(c.fake ? { stamp: 'Missed', text: `${c.name} was a fake. Reporting it would protect other donors.`, tone: 'info' } : c.people >= 60 ? { stamp: 'Passed', text: `${c.name} could have helped ${c.people} people with that grant.`, tone: 'info' } : null);
    }
    if (!wasMatching.current && matching(v)) setNote({ stamp: 'Match', text: `A matching donor will double every grant to ${CAUSE[v.matchCause]} for the next few charities!`, tone: 'good' });
    wasMatching.current = matching(v);
    if (finished(v)) return finishRun();
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === '1') decide('fund');
      else if (k === '2') decide('pass');
      else if (k === '3') decide('report');
      else if (k === '4' && !easy) look();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = current(s.current!);
    if (!c) return 'That was the last one.';
    if (c.fake) return `Warning signs: ${c.flags.join('. ')}. Report it.`;
    return c.people >= 40 ? `${usd(GRANT)} helps ${c.people} people here. That is a lot, so fund it.` : `${usd(GRANT)} helps ${c.people} people here. Others may help more, so you can pass.`;
  });

  const v = s.current;
  const c = current(v);
  const meters: MeterSpec[] = [
    { label: 'Fund left', icon: '💝', value: v.cash, fill: v.cash / BUDGET, text: `${usd(v.cash)} (${v.cash / GRANT} ${easy ? 'gifts' : 'grants'})`, tone: v.cash < GRANT ? 'warn' : undefined },
    { label: 'People helped', icon: '🤝', value: v.helped, fill: Math.min(1, v.helped / 1500), text: v.helped.toLocaleString('en-US'), tone: 'good', purse: true },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.ix / CARDS} label={`Charity ${Math.min(v.ix + 1, CARDS)} of ${CARDS}${matching(v) ? ` · matching donor: ${CAUSE[v.matchCause]} doubled` : ''}`} />
      <News note={note} />
      {c && (
        <div className={cls('im-card', c && isMatched(v, c) && 'match')}>
          <div className="im-head">
            <span className="im-icon" aria-hidden="true">
              {c.icon}
            </span>
            <span>
              <b>{c.name}</b>
              <span className="small muted"> · {CAUSE[c.cause]}</span>
            </span>
            {isMatched(v, c) && <span className="im-badge">Matched 2x</span>}
            {easy && <Light tone={c.fake ? 'bad' : c.people >= 40 ? 'good' : 'warn'} text={c.fake ? 'Warning signs' : c.people >= 40 ? 'Helps many' : 'Helps a few'} />}
          </div>
          <span className="small">{c.mission}</span>
          <div className="im-facts">
            <span>{easy ? 'What $1,000 does' : 'What it says a grant does'}</span>
            <b>{c.outcome}</b>
            <span>{easy ? 'On the charity list?' : 'Registration'}</span>
            <b className={v.checked && !c.registered ? 'bad' : undefined}>{!v.checked ? 'Not checked yet' : easy ? (c.registered ? 'Yes' : 'No') : (c.registered ?? 'Not found on the charity register')}</b>
            {!easy && (
              <>
                <span>Running costs{v.checked ? '' : ' (it says)'}</span>
                <b className={c.overhead > 0.4 || (v.checked && c.fake) ? 'bad' : undefined}>{v.checked && c.fake ? 'No accounts published' : `${Math.round(c.overhead * 100)}%`}</b>
              </>
            )}
          </div>
          {v.checked && (c.flags.length > 0 || c.truth) && (
            <ul className="im-notes">
              {[...c.flags, ...(c.truth ? [c.truth] : [])].map((f) => (
                <li key={f} className="small">
                  <span aria-hidden="true">🔍</span> {f}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className={cls('im-actions', !easy && 'four')}>
        <button type="button" className="lf-choice left" onClick={() => decide('fund')} disabled={!c || v.cash < GRANT}>
          Fund {usd(GRANT)} (1)
        </button>
        <button type="button" className="lf-choice im-pass" onClick={() => decide('pass')} disabled={!c}>
          Pass (2)
        </button>
        <button type="button" className="lf-choice right" onClick={() => decide('report')} disabled={!c}>
          Report as fake (3)
        </button>
        {!easy && (
          <button type="button" className="lf-choice im-look" onClick={look} disabled={!c || v.checked || v.checks <= 0}>
            Look into it (4): {v.checks} left
          </button>
        )}
      </div>
    </>
  );
}
