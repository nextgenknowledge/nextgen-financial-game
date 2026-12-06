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
import { BUDGET, CARDS, GRANT, act, bestPossible, current, finished, impactScore, isMatched, lossCause, matching, newImpact, takeaway, type Action, type ImpactState } from '@/game/sims/impactMission';
import { Debrief, Meters, Progress, useRuns, type MeterSpec } from './kit';

export default function ImpactMission(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Desk key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const CAUSE: Record<string, string> = { water: 'clean water', food: 'food', school: 'education', health: 'health', trees: 'trees and parks', shelter: 'shelter' };

function Desk({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<ImpactState | null>(null);
  if (!s.current) s.current = newImpact(makeRng(seed));
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: `You run a ${usd(BUDGET)} giving fund. ${CARDS} charities will ask for a ${usd(GRANT)} grant. Fund the ones that do the most good, pass on the rest, and report the fakes.`, tone: 'info' });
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
              <b className={c.fake ? 'bad' : undefined}>{c.fake ? 'fake: money gone' : `${c.people} people`}</b>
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
    const matched = isMatched(v, c);
    if (!act(v, a)) {
      playSfx('wrong');
      setNote({ text: 'The fund is empty. Pass or report the rest.', tone: 'bad' });
      return refresh();
    }
    if (a === 'fund') {
      playSfx(c.fake ? 'wrong' : 'cash');
      setNote(c.fake ? { text: `${c.name} was a fake. Your ${usd(GRANT)} is gone.`, tone: 'bad' } : { text: `Funded: ${c.outcome.replace('$1,000', 'your grant')}${matched ? ', doubled by the matching donor!' : '.'}`, tone: 'good' });
    } else if (a === 'report') {
      playSfx(c.fake ? 'cash' : 'wrong');
      setNote(c.fake ? { text: `Reported! ${c.name} was a scam.`, tone: 'good' } : { text: `${c.name} is a real registered charity. Reporting it hurt good work.`, tone: 'bad' });
    } else {
      playSfx('click');
      setNote(c.fake ? { text: `You passed. ${c.name} was a fake: reporting it would protect other donors.`, tone: 'info' } : null);
    }
    if (!wasMatching.current && matching(v)) setNote({ text: `A matching donor will double every grant to ${CAUSE[v.matchCause]} for the next few charities!`, tone: 'good' });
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
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const c = current(v);
  const meters: MeterSpec[] = [
    { label: 'Fund left', icon: '💝', value: v.cash, fill: v.cash / BUDGET, text: `${usd(v.cash)} (${v.cash / GRANT} grants)`, tone: v.cash < GRANT ? 'warn' : undefined },
    { label: 'People helped', icon: '🤝', value: v.helped, fill: Math.min(1, v.helped / 1500), text: v.helped.toLocaleString('en-US'), tone: 'good' },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={v.ix / CARDS} label={`Charity ${Math.min(v.ix + 1, CARDS)} of ${CARDS}${matching(v) ? ` · matching donor: ${CAUSE[v.matchCause]} doubled` : ''}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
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
          </div>
          <span className="small">{c.mission}</span>
          <div className="im-facts">
            <span>What your grant does</span>
            <b>{c.outcome}</b>
            <span>Registration</span>
            <b className={c.registered ? undefined : 'bad'}>{c.registered ?? 'Not found on the charity register'}</b>
            <span>Spent on running costs</span>
            <b className={c.overhead > 0.4 ? 'bad' : undefined}>{Math.round(c.overhead * 100)}%</b>
          </div>
          {c.flags.length > 0 && (
            <ul className="im-notes">
              {c.flags.map((f) => (
                <li key={f} className="small">
                  <span aria-hidden="true">🔍</span> {f}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="im-actions">
        <button type="button" className="lf-choice left" onClick={() => decide('fund')} disabled={!c || v.cash < GRANT}>
          Fund {usd(GRANT)} (1)
        </button>
        <button type="button" className="lf-choice im-pass" onClick={() => decide('pass')} disabled={!c}>
          Pass (2)
        </button>
        <button type="button" className="lf-choice right" onClick={() => decide('report')} disabled={!c}>
          Report as fake (3)
        </button>
      </div>
    </>
  );
}
