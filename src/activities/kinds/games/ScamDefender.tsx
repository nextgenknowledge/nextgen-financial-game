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
import { BUILD, DEFENSES, LANES, LINE, START_MONEY, WAVES, active, defenderScore, finished, inspect, lossCause, newDefender, place, takeaway, tick, type DefenderState, type Defense } from '@/game/sims/scamDefender';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

export default function ScamDefender(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Lab key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`;
const KEYS = [['1', '2', '3', '4'], ['q', 'w', 'e', 'r'], ['a', 's', 'd', 'f']];

function Lab({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<DefenderState>(newDefender());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>({ text: 'Scams are heading for your savings. Each defence stops one kind of trick. Read each message (tap it to see its red flag) and put the right defence in its lane before it reaches the line.', tone: 'info' });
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
          <b>{v.bossesBlocked} of 2</b>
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
      if (e.kind === 'blocked') playSfx('pop');
      else if (e.kind === 'stolen') {
        playSfx('wrong');
        setNote({ text: `"${e.scam.msg.from}" got through: -${usd(e.scam.amount)}. Red flag: ${e.scam.msg.flag}`, tone: 'bad' });
      } else if (e.kind === 'wave') setNote({ text: `Wave ${e.wave} of ${WAVES}: faster and more of them.`, tone: 'info' });
      else if (e.kind === 'boss') {
        playSfx('wrong');
        setNote({ text: `Boss scam in the ${LANES[e.scam.lane].name} lane: "${e.scam.msg.from}". Tap it to read the red flag.`, tone: 'bad' });
      }
    }
    if (finished(v)) return finishRun();
    if (ev.length || Math.floor((v.t - dt) * 8) !== Math.floor(v.t * 8)) refresh();
  }, true);

  const set = (lane: number, d: Defense) => {
    if (place(s.current, lane, d)) playSfx('click');
    refresh();
  };
  const look = (id: number) => {
    inspect(s.current, id);
    refresh();
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      for (let lane = 0; lane < 3; lane++) {
        const i = KEYS[lane].indexOf(k);
        if (i >= 0) {
          set(lane, DEFENSES[i].id);
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Savings', icon: '💰', value: v.money, fill: v.money / START_MONEY, text: usd(v.money), tone: v.money < START_MONEY * 0.5 ? 'bad' : 'good' },
    { label: 'Stopped', icon: '🛡', value: v.blocked, fill: Math.min(1, v.blocked / 57), text: `${v.blocked}` },
    { label: 'Got through', icon: '💸', value: v.stolenCount, fill: Math.min(1, v.stolenCount / 10), text: `${v.stolenCount}`, tone: v.stolenCount ? 'bad' : undefined },
  ];
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.wave - 1) / WAVES} label={`Wave ${v.wave} of ${WAVES}`} />
      {note && <div className={cls('bk-news', note.tone)}>{note.text}</div>}
      <div className="sdf-lanes">
        {LANES.map((ln, lane) => {
          const l = v.lanes[lane];
          return (
            <div key={ln.name} className="sdf-lane">
              <b className="small">
                <span aria-hidden="true">{ln.icon}</span> {ln.name}
              </b>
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
                {DEFENSES.map((d, i) => (
                  <button key={d.id} type="button" className={cls('btn small', l.tower === d.id && 'primary')} onClick={() => set(lane, d.id)} title={`${d.name}: stops ${d.stops}`} aria-label={d.name}>
                    <span aria-hidden="true">{d.icon}</span> <span className="sdf-def-name">{d.name} ({KEYS[lane][i].toUpperCase()})</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="sdf-legend tiny muted">
        {DEFENSES.map((d) => (
          <span key={d.id}>
            <span aria-hidden="true">{d.icon}</span> {d.name} stops {d.stops}
          </span>
        ))}
      </div>
    </>
  );
}
