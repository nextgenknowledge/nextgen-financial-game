'use client';
/** Scam Smash (Coin Arcade): 60 seconds of messages popping up. Smash the scams, spare the real ones. */
import { useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../../types';
import { makeRng } from '@/game/rng';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { CABINET_SECONDS, giveaway, smashScore, spawnMsg, type Msg, type SmashScore } from '@/game/sims/arcade';
import { Debrief, Meters, News, call, isEntry, useGameClock, useNow, useRuns, type MeterSpec, type Note } from '../kit';

export default function ScamSmash(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return <div className="gk-game">{ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Board key={run} seed={props.seed + run * 7919} onEnd={finish} />}</div>;
}

function Board({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const easy = isEntry();
  const [note, setNote] = useState<Note | null>(null);
  const [flash, setFlash] = useState<Record<number, 'good' | 'bad'>>({});
  const sc = useRef<SmashScore>({ smashed: 0, mistakes: 0, missed: 0 });
  const t = useRef(0);
  const spawnT = useRef(0.3);
  const id = useRef(0);
  const over = useRef(false);
  const [, bump] = useState(0);

  const acc = useRef(0);
  useGameClock((dt) => {
    if (over.current) return;
    t.current += dt;
    spawnT.current -= dt;
    // The board only changes ten times a second, so taps always land on a steady target
    acc.current += dt;
    if (acc.current < 0.1 && t.current < CABINET_SECONDS) return;
    const step = acc.current;
    acc.current = 0;
    setMsgs((list) => {
      const next: Msg[] = [];
      for (const m of list) {
        const ttl = m.ttl - step;
        if (ttl > 0) next.push({ ...m, ttl });
        else if (m.scam) sc.current.missed++;
      }
      if (spawnT.current <= 0) {
        spawnT.current = Math.max(0.45, 0.9 - t.current / 120) * (easy ? 1.9 : 1.15);
        const free = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => !next.some((m) => m.slot === i));
        if (free.length) next.push(spawnMsg(rng, id.current++, free[Math.floor(rng.next() * free.length)], t.current, easy ? 'entry' : 'advanced'));
      }
      return next;
    });
    if (t.current >= CABINET_SECONDS) {
      over.current = true;
      const s = sc.current;
      // Entry shows about half as many messages, so each one counts for more
      const score = easy ? smashScore({ ...s, smashed: s.smashed * 1.7 }) : smashScore(s);
      call('Scams smashed', s.smashed, 'caught');
      call('Real messages smashed', -s.mistakes, 'by mistake');
      call('Scams that got through', -s.missed, 'missed');
      onEnd({
        score,
        won: score >= 30,
        icon: s.mistakes > s.smashed / 3 ? '😬' : '🛡️',
        title: `${s.smashed} scams smashed`,
        cause: s.mistakes > 3 ? `You smashed ${s.mistakes} real messages. Scams copy real senders: look for urgency, prizes, links and requests for gift cards or passwords.` : s.missed > 8 ? `${s.missed} scams got through. Speed matters, but so does spotting the signs.` : undefined,
        takeaway: 'People in the US reported losing more than $10 billion to fraud in 2023, according to the FTC. Real banks, schools and government offices never ask for passwords, gift cards or a fee to claim a prize.',
        summary: `${s.smashed} smashed, ${s.mistakes} real messages hit, ${s.missed} got through.`,
      });
    }
    bump((n) => n + 1);
  }, true);

  const hit = (m: Msg) => {
    if (over.current) return;
    if (m.scam) {
      sc.current.smashed++;
      playSfx('coin');
      setNote({ stamp: 'Scam', text: giveaway(m.text), tone: 'good' });
    } else {
      sc.current.mistakes++;
      playSfx('wrong');
      setNote({ stamp: 'That was real', text: `${m.from} did not ask for money, passwords or a click on a strange link.`, tone: 'bad' });
    }
    setFlash((f) => ({ ...f, [m.slot]: m.scam ? 'good' : 'bad' }));
    setTimeout(() => setFlash((f) => ({ ...f, [m.slot]: undefined as unknown as 'good' })), 250);
    setMsgs((list) => list.filter((x) => x.id !== m.id));
  };

  useNow(() => 'Smash messages that ask for money, gift cards, passwords or a click on a strange link. Leave messages from people just telling you something.');

  const s = sc.current;
  const meters: MeterSpec[] = [
    { label: 'Time', icon: '⏱️', value: CABINET_SECONDS - t.current, fill: 1 - t.current / CABINET_SECONDS, text: `${Math.ceil(CABINET_SECONDS - t.current)}s` },
    { label: 'Scams smashed', icon: '🔨', value: s.smashed, fill: s.smashed / 25, text: `${s.smashed}`, tone: 'good' },
    { label: 'Real ones hit', icon: '💔', value: s.mistakes, fill: s.mistakes / 6, text: `${s.mistakes}`, tone: s.mistakes ? 'bad' : 'good' },
    { label: 'Got through', icon: '⚠️', value: s.missed, fill: s.missed / 10, text: `${s.missed}`, tone: s.missed > 4 ? 'bad' : 'warn' },
  ];
  return (
    <>
      <Meters items={meters} />
      {note ? <News note={note} /> : <div className="bk-news info">Tap the messages that are scams. Leave the real ones alone.</div>}
      <div className="ss-grid">
        {Array.from({ length: 9 }, (_, slot) => {
          const m = msgs.find((x) => x.slot === slot);
          return (
            <div key={slot} className={cls('ss-slot', flash[slot])}>
              {m && (
                <button type="button" className="ss-msg" onClick={() => hit(m)}>
                  <b>{m.from}</b>
                  <span>{m.text}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
        Tap a message to smash it. Only smash the scams!
      </p>
    </>
  );
}
