'use client';
/**
 * Scam Defender (Cyber Safety Lab): scams fall down three lanes toward your savings. Pick the
 * right defence for each lane before a scam reaches the line; tap a scam to see its red flag.
 * Model: src/game/sims/scamDefender.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { BUILD, DEFENSES, LANES, LINE, REPORT_TIME, START_MONEY, active, defensesFor, report, totalScams, defenderScore, finished, inspect, lossCause, newDefender, place, takeaway, tick, type DefenderState, type Defense } from '@/game/sims/scamDefender';
import { Debrief, Light, Meters, Progress, book, call, flash, guard, isEntry, useNow, useGameClock, useRuns, News, type Note, type MeterSpec } from './kit';

export default function ScamDefender(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Lab key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const stops = (d: Defense) => DEFENSES.find((x) => x.id === d)!.stops;
/** The next scam to reach a lane's line. */
const front = (v: DefenderState, lane: number) => v.scams.filter((c) => c.lane === lane && c.pos < LINE).sort((a, b) => b.pos - a.pos)[0];
const KEYS = [['1', '2', '3', '4'], ['q', 'w', 'e', 'r'], ['a', 's', 'd', 'f']];

function Lab({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const easy = isEntry();
  const s = useRef<DefenderState>(newDefender(easy ? 'entry' : 'advanced'));
  const WAVES = s.current.waves;
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>({ text: easy ? 'Scams are coming for your savings. Read each one, then tap the defence under it that beats that trick.' : 'Scams are heading for your savings. Each defence stops one kind of trick. Read each message (tap it to see its red flag) and put the right defence in its lane before it reaches the line.', tone: 'info' });
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const score = defenderScore(v);
    onEnd({
      score,
      won: score >= 45,
      icon: score >= 70 ? '🏆' : score >= 45 ? '🛡' : '💸',
      title: `${v.blocked} scams stopped, ${usd(v.money)} saved`,
      cause: lossCause(v),
      takeaway: takeaway(v),
      extra: (
        <div className="sd-bill">
          {DEFENSES.map((d) => (
            <span key={d.id} style={{ display: 'contents' }}>
              <span>
                <span aria-hidden="true">{d.icon}</span> {d.stops}: {v.blockedBy[d.id]} stopped
              </span>
              <b className={v.stolenBy[d.id] ? 'bad' : undefined}>{v.stolenBy[d.id] ? `-${usd(v.stolenBy[d.id])}` : 'none lost'}</b>
            </span>
          ))}
          <span>Bosses stopped</span>
          <b>
            {v.bossesBlocked} of {v.bosses}
          </b>
          {v.recovered > 0 && (
            <>
              <span>Won back by reporting</span>
              <b>+{usd(v.recovered)}</b>
            </>
          )}
        </div>
      ),
      summary: `Stopped ${v.blocked} scams and kept ${usd(v.money)}.`,
    });
  };

  useGameClock((dt) => {
    const v = s.current;
    if (over.current) return;
    const ev = tick(v, dt, rng);
    for (const e of ev) {
      if (e.kind === 'blocked') {
        playSfx('pop');
        call(`Stopped ${stops(e.scam.kind)}`, e.scam.amount);
        if (e.scam.boss) flash(e.scam.amount, 'Kept safe');
        if (easy || e.scam.boss) setNote({ stamp: 'Stopped', text: `"${e.scam.msg.from}" got nothing. ${e.scam.msg.flag}`, tone: 'good' });
      } else if (e.kind === 'stolen') {
        book(`Lost to ${stops(e.scam.kind)}`, -e.scam.amount, e.scam.msg.from, e.scam.amount < 100);
        setNote({ stamp: 'Scammed', text: `"${e.scam.msg.from}" got through. ${e.scam.msg.flag}`, tone: 'bad', rows: [{ label: 'Savings', from: usd(v.money + e.scam.amount), to: usd(v.money), tone: 'bad' }] });
      } else if (e.kind === 'wave') setNote({ stamp: `Wave ${e.wave}`, text: `Wave ${e.wave} of ${WAVES}: faster and more of them.`, tone: 'info' });
      else if (e.kind === 'boss') {
        playSfx('wrong');
        setNote({ stamp: 'Boss scam', text: `Boss scam in the ${LANES[e.scam.lane].name} lane: "${e.scam.msg.from}". ${easy ? e.scam.msg.flag : 'Tap it to read the red flag.'}`, tone: 'bad' });
      }
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor((v.t - dt) * 8) !== Math.floor(v.t * 8)) refresh();
  }, true);

  const set = (lane: number, d: Defense) => {
    const v = s.current;
    if (!defensesFor(v, lane).some((x) => x.id === d)) return;
    const near = front(v, lane);
    guard(near && near.pos > 0.35 && near.kind !== d && v.lanes[lane].tower === near.kind && { title: 'That defence is working', text: `It is about to stop "${near.msg.from}". Change it once that one is gone.` }, () => {
      if (place(v, lane, d)) playSfx('click');
      refresh();
    });
  };
  const claim = () => {
    const c = s.current.claim;
    const back = report(s.current);
    if (back === null || !c) return;
    if (back) (book('Won back by reporting', back, 'Refunded'), setNote({ stamp: 'Refunded', text: `You told the card company fast, and it took back ${usd(back)} of the ${usd(c.amount)}.`, tone: 'good' }));
    else (playSfx('wrong'), setNote({ stamp: 'Gone', text: `${usd(c.amount)} went by wire or gift card, and nobody can take that back. That is why scammers ask for it.`, tone: 'bad' }));
    refresh();
  };
  const look = (id: number) => {
    inspect(s.current, id);
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === ' ' && s.current.claim) {
        claim();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      for (let lane = 0; lane < 3; lane++) {
        const i = KEYS[lane].indexOf(k);
        const d = defensesFor(s.current, lane)[i];
        if (i >= 0 && d) {
          set(lane, d.id);
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  useNow(() => {
    const c = s.current;
    const next = [0, 1, 2].map((l) => front(c, l)).filter((x) => x && c.lanes[x.lane].tower !== x.kind).sort((a, b) => b.pos - a.pos)[0];
    return next ? `In ${LANES[next.lane].name}, choose "${DEFENSES.find((d) => d.id === next.kind)!.name}". ${next.msg.flag}` : 'Every lane has the right defence. Read the next message when it appears.';
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Savings', icon: '💰', value: v.money, fill: v.money / START_MONEY, text: usd(v.money), tone: v.money < START_MONEY * 0.5 ? 'bad' : 'good', purse: true },
    { label: 'Stopped', icon: '🛡', value: v.blocked, fill: Math.min(1, v.blocked / totalScams(v.level)), text: `${v.blocked}` },
    { label: 'Got through', icon: '💸', value: v.stolenCount, fill: Math.min(1, v.stolenCount / 10), text: `${v.stolenCount}`, tone: v.stolenCount ? 'bad' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.wave - 1) / WAVES} label={`Wave ${v.wave} of ${WAVES}`} />
      <News note={note} />
      <div className={cls('sdf-lanes', easy && 'easy')}>
      {v.claim && (
        <button type="button" className="btn primary sdf-claim" onClick={claim}>
          Report {usd(v.claim.amount)} stolen by {v.claim.from} (Space)
          <span className="si-bar">
            <span style={{ width: `${(v.claim.left / REPORT_TIME) * 100}%` }} />
          </span>
        </button>
      )}
        {LANES.map((ln, lane) => {
          const l = v.lanes[lane];
          const near = front(v, lane);
          return (
            <div key={ln.name} className="sdf-lane">
              <div className="dd-row">
                <b className="small">
                  <span aria-hidden="true">{ln.icon}</span> {ln.name}
                </b>
                {easy && near && <Light tone={l.tower === near.kind ? 'good' : 'bad'} text={l.tower === near.kind ? 'Safe' : l.tower ? 'Wrong defence' : 'Not safe'} />}
              </div>
              <div className="sdf-track">
                {v.scams
                  .filter((c) => c.lane === lane)
                  .map((c) => (
                    <button key={c.id} type="button" className={cls('sdf-scam', c.boss && 'boss', c.seen && 'seen')} style={{ top: `${Math.min(c.pos, 1) * 84}%` }} onClick={() => look(c.id)}>
                      <span className="tiny sdf-from">{c.msg.from}</span>
                      <span className="tiny">{c.msg.text}</span>
                      {c.seen && <span className="tiny sdf-flag">Red flag: {c.msg.flag}</span>}
                    </button>
                  ))}
                <span className={cls('sdf-line', active(l) && 'on')} style={{ top: `${LINE * 84 + 6}%` }}>
                  {l.tower ? `${DEFENSES.find((d) => d.id === l.tower)!.icon} ${DEFENSES.find((d) => d.id === l.tower)!.name}${l.building > 0 ? ` (building ${Math.round((1 - l.building / BUILD) * 100)}%)` : ''}` : 'No defence'}
                </span>
              </div>
              <div className="sdf-defs">
                {defensesFor(v, lane).map((d, i) => (
                  <button key={d.id} type="button" className={cls('btn small', l.tower === d.id && 'primary')} onClick={() => set(lane, d.id)} title={`${d.name}: stops ${d.stops}`} aria-label={d.name}>
                    <span aria-hidden="true">{d.icon}</span> <span className="sdf-def-name">{d.name} ({KEYS[lane][i].toUpperCase()})</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {!easy && <div className="sdf-legend tiny muted">
        {DEFENSES.map((d) => (
          <span key={d.id}>
            <span aria-hidden="true">{d.icon}</span> {d.name} stops {d.stops}
          </span>
        ))}
      </div>}
    </>
  );
}
