'use client';
/**
 * Money Mystery Rooms (Library): five rooms, one shared clock. Each room is a document; tap the
 * lines that are really wrong to unlock the door. One line per room is a red herring that costs
 * time. Model: src/game/sims/mysteryRooms.ts.
 */
import { useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { issuesIn, mysteryScore, newMystery, nextRoom, roomSolved, takeaway, tap, timeUp, type DocLine, type MysteryState } from '@/game/sims/mysteryRooms';
import { Debrief, Meters, News, book, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from './kit';

const amt = (v: number | undefined) => (v === undefined ? '' : `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`);

const NAMES = { statement: 'Checking the bank statement', paystub: 'Checking the pay stub', lease: 'Reading the lease', phone: 'Checking the phone bill', receipt: 'Checking the receipt' };

export default function MysteryRooms(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Rooms key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Rooms({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const s = useRef<MysteryState>(null as unknown as MysteryState);
  const easy = isEntry();
  if (!s.current) s.current = newMystery(makeRng(seed), easy ? 'entry' : 'advanced');
  const { rooms: ROOMS, seconds: TOTAL_SECONDS, penalty: WRONG_PENALTY } = s.current.level;
  /** Entry: the line "What now?" points at. */
  const [look, setLook] = useState<string | null>(null);
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [note, setNote] = useState<Note | null>(null);
  const opening = useRef(0);
  const over = useRef(false);

  const finishRun = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const escaped = v.room >= ROOMS;
    onEnd({
      score: mysteryScore(v),
      won: escaped,
      icon: escaped ? '🔓' : '🔒',
      title: escaped ? `Escaped with ${Math.round(v.timeLeft)}s to spare` : `Escaped ${v.room} of ${ROOMS} rooms`,
      cause: v.lost?.cause,
      takeaway: takeaway(v),
      summary: `${v.room}/${ROOMS} rooms, ${Math.round(v.timeLeft)}s left.`,
    });
  };

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    if (opening.current > 0) {
      opening.current -= dt;
      if (opening.current <= 0) {
        nextRoom(v);
        setNote(null);
        if (v.room >= ROOMS) finishRun();
      }
      refresh();
      return;
    }
    v.timeLeft -= dt;
    if (v.timeLeft <= 0) {
      v.timeLeft = 0;
      timeUp(v);
      finishRun();
    }
    if (Math.floor(v.timeLeft + dt) !== Math.floor(v.timeLeft)) refresh();
  }, true);

  const onTap = (l: DocLine) => {
    const v = s.current;
    if (opening.current > 0 || over.current) return;
    const r = tap(v, l);
    if (r === 'found') {
      book(NAMES[v.rooms[v.room].kind], Math.max(1, l.issue!.cost), 'Saved');
      setLook(null);
      setNote({ stamp: 'Caught it', text: l.issue!.why, tone: 'good' });
      if (roomSolved(v)) {
        playSfx('levelup');
        opening.current = 1.6;
      }
    } else if (r === 'herring') {
      playSfx('wrong');
      setNote({ stamp: 'Red herring', text: `That cost ${WRONG_PENALTY} seconds. ${l.herring}`, tone: 'bad' });
    } else if (r === 'normal') {
      playSfx('wrong');
      setNote({ stamp: 'That one is fine', text: `Nothing wrong with that line. It cost ${WRONG_PENALTY} seconds.`, tone: 'bad' });
    }
    refresh();
  };

  useNow(() => {
    const c = s.current;
    if (opening.current > 0 || c.room >= ROOMS) return 'The door is open. On to the next room.';
    const next = issuesIn(c.rooms[c.room]).find((l) => !c.found.has(l.id));
    if (!next) return 'Keep reading.';
    setLook(next.id);
    return 'Look hard at the line with the yellow edge. Does it match what really happened? Is it something you should have to pay?';
  });

  const v = s.current;
  const room = v.rooms[Math.min(v.room, ROOMS - 1)];
  const issues = issuesIn(room);
  const got = issues.filter((l) => v.found.has(l.id)).length;
  const meters: MeterSpec[] = [
    { label: 'Time left', icon: '⏳', value: v.timeLeft, fill: v.timeLeft / TOTAL_SECONDS, text: `${Math.ceil(v.timeLeft)}s`, tone: v.timeLeft < 30 ? 'bad' : v.timeLeft < 70 ? 'warn' : 'good' },
    { label: 'Room', icon: '🚪', value: v.room, fill: v.room / ROOMS, text: `${Math.min(ROOMS, v.room + 1)} of ${ROOMS}` },
    { label: 'Lock', icon: '🔐', value: got, fill: got / issues.length, text: easy ? `${got}/${issues.length} found` : `${got} found`, tone: got === issues.length ? 'good' : 'warn' },
    { label: 'Money saved', icon: '💰', value: v.saved, fill: Math.min(1, v.saved / 5000), text: `$${Math.round(v.saved).toLocaleString('en-US')}`, tone: 'good', purse: true },
  ];
  return (
    <>
      <Meters items={meters} />
      <div className={cls('mr-room', opening.current > 0 && 'open')}>
        <div className="mr-head">
          <span className="lf-icon" aria-hidden="true">
            {room.icon}
          </span>
          <div className="col" style={{ gap: 2 }}>
            <b className="gk-db-title">{room.title}</b>
            <span className="small">
              {room.brief} {easy ? `Tap the ${issues.length} line${issues.length > 1 ? 's' : ''} that should not be there.` : 'Find every problem to unlock the door.'}
            </span>
          </div>
          <div className="mr-lock" aria-label={`${got} of ${issues.length} locks open`}>
            {(easy ? issues : issues.filter((l) => v.found.has(l.id))).map((l) => (
              <span key={l.id} className={v.found.has(l.id) ? 'on' : ''} />
            ))}
          </div>
        </div>
        <div className="mr-doc" role="list">
          {room.lines.map((l) => (
            <button key={l.id} type="button" role="listitem" className={cls('mr-line', v.found.has(l.id) && 'found', v.wrong.has(l.id) && 'wrong', look === l.id && 'look')} onClick={() => onTap(l)}>
              <span>{l.text}</span>
              <b>{amt(l.amount)}</b>
            </button>
          ))}
        </div>
        <News note={note} />
        {opening.current > 0 && <div className="mr-opened">Door unlocked!</div>}
      </div>
    </>
  );
}
