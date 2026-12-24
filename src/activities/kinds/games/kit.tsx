'use client';
/**
 * Shared shell for the building simulation games. Every game:
 *  - runs on a clock that stops while the activity is tucked away (useGameClock),
 *  - shows its meters along the top (Meters),
 *  - ends a run with a short debrief card: win or the one thing that sank you, one takeaway with
 *    a real number, the stars and what was paid into the real game (Debrief),
 *  - says what each decision did: coins and an amount (book), a stamp in the news line (News), and
 *    your three biggest calls on the card at the end,
 *  - offers Play Again straight away. Each finished run is paid as it ends (payRun), and Done
 *    hands the totals to the host so nothing is paid twice.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { KindProps } from '../../types';
import type { ActivityResult, RewardOutcome } from '@/game/progress/activities';
import { starsFor } from '@/game/progress/activities';
import { usePausedRef } from '../../paused';
import { Button } from '@/ui/common';
import { FinBucks } from '@/ui/FinBucks';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import { act } from '@/store/game';
import { useUI } from '@/store/ui';
import { spend } from '@/game/finance/accounts';
import { CareerNote, settleEdge } from './career';
import { celebrate, clearFeedback, easeScore, isEntry, money, type Call, type Change } from '../../world/feedback';
import { BiggestCalls } from '../../world/SimFeedback';

export { guard, isEntry } from '../../world/feedback';

/** The run in progress: its decisions so far, and what "What now?" should say. */
const live: { calls: Call[]; now: (() => string) | null } = { calls: [], now: null };
const freshRun = () => {
  live.calls = [];
  clearFeedback();
};
/** The money this game counts in. Small shops count pennies too. */
const unit = { sign: '$', pennies: false };
export const signed = (v: number) => `${v < 0 ? '-' : '+'}${unit.sign}${unit.pennies ? Math.abs(v).toFixed(2) : Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const tiny = (v: number) => Math.abs(v) < (unit.pennies ? 0.005 : 0.5);
/** Count in another currency instead of dollars while this game is open. */
export function useMoney(sign: string, pennies = false) {
  useEffect(() => {
    Object.assign(unit, { sign, pennies });
    return () => void Object.assign(unit, { sign: '$', pennies: false });
  }, [sign, pennies]);
}
export const usePounds = (pennies = false) => useMoney('£', pennies);

/** Remember a decision for "Your 3 biggest calls". The same label adds up. Points instead of money with `points`. */
export function call(label: string, value: number, points?: string) {
  if (tiny(value)) return;
  const text = (v: number) => (points ? `${v < 0 ? '-' : '+'}${Math.abs(Math.round(v))} ${points}` : signed(v));
  const old = live.calls.find((c) => c.label === label);
  if (old) Object.assign(old, { value: old.value + value, text: text(old.value + value) });
  else live.calls.push({ label, value, text: text(value) });
}
/** Money made or lost by a decision: coins, the amount, a sound, and a place among your biggest calls. */
export function book(label: string, value: number, note?: string, mini?: boolean) {
  if (tiny(value)) return;
  call(label, value);
  money(value, signed(value), { note, mini });
}
/** Money in or out that no single decision caused: coins and the amount only. */
export const flash = (value: number, note?: string, mini?: boolean) => !tiny(value) && money(value, signed(value), { note, mini });

/** Like `book`, for games that count something other than money, such as people helped. */
export function tally(label: string, value: number, unitName: string, note?: string) {
  if (Math.abs(value) < 0.5) return;
  call(label, value, unitName);
  money(value, `${value < 0 ? '-' : '+'}${Math.abs(Math.round(value)).toLocaleString('en-US')} ${unitName}`, { note });
}

/** On Entry the "What now?" button says this. Pass a function that reads the game as it is now. */
export function useNow(now: () => string) {
  const ref = useRef(now);
  ref.current = now;
  useEffect(() => {
    const f = () => ref.current();
    live.now = f;
    return () => {
      if (live.now === f) live.now = null;
    };
  }, []);
}
export const whatNow = () => live.now?.() ?? null;

export interface Note {
  text: string;
  tone: 'good' | 'bad' | 'info';
  /** Two or three words, stamped at the front. */
  stamp?: string;
  /** Figures before and after. */
  rows?: Change[];
}
/** What just happened, in one line: a stamp, the reason, and the figures it moved. */
export function News({ note }: { note: Note | null }) {
  if (!note) return null;
  return (
    <div key={note.text} className={cls('bk-news', note.tone, note.stamp && 'stamped')} role="status">
      {note.stamp && <b className="bk-stamp">{note.stamp}</b>}
      <span>{note.text}</span>
      {note.rows?.map((r) => (
        <span key={r.label} className="bk-change">
          {r.label} <s>{r.from}</s> <i aria-hidden="true">→</i> <b className={r.tone}>{r.to}</b>
        </span>
      ))}
    </div>
  );
}

/** Entry's traffic light: how risky something looks, in words as well as color. */
export function Light({ tone, text }: { tone: 'good' | 'warn' | 'bad'; text: string }) {
  return (
    <span className={cls('gk-light', tone)}>
      <i aria-hidden="true" />
      {text}
    </span>
  );
}

/** Calls `tick(dt)` every animation frame while `running` and the activity isn't tucked away. */
export function useGameClock(tick: (dt: number) => void, running: boolean) {
  const paused = usePausedRef();
  const cb = useRef(tick);
  cb.current = tick;
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!paused.current) cb.current(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, paused]);
}

export interface MeterSpec {
  label: string;
  icon: string;
  value: number;
  /** 0..1 fill of the bar. */
  fill: number;
  text: string;
  tone?: 'good' | 'bad' | 'warn';
  /** Flash briefly when it just changed: +1 up, -1 down. */
  pulse?: number;
  /** Your money: coins fly here. */
  purse?: boolean;
}

export function Meters({ items }: { items: MeterSpec[] }) {
  return (
    <div className="gk-meters">
      {items.map((m) => (
        <div key={m.label} className={cls('gk-meter', m.tone && `tone-${m.tone}`, m.pulse === 1 && 'up', m.pulse === -1 && 'down')}>
          <span className="gk-meter-label">
            <span aria-hidden="true">{m.icon}</span> {m.label}
          </span>
          <span className="gk-meter-bar">
            <span style={{ width: `${Math.round(Math.max(0, Math.min(1, m.fill)) * 100)}%` }} />
          </span>
          <b className="gk-meter-text" data-cash={m.purse ? '' : undefined}>
            {m.text}
          </b>
        </div>
      ))}
    </div>
  );
}

/** A thin progress strip, e.g. the months of the year. */
export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="gk-progress" aria-label={label}>
      <span style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} />
      <b>{label}</b>
    </div>
  );
}

export interface RunEnd {
  /** 0..100 */
  score: number;
  won: boolean;
  icon: string;
  title: string;
  /** For a loss: the one thing that sank the run. */
  cause?: string;
  /** One real-world takeaway with a real number in it. */
  takeaway: string;
  /** Anything extra to show on the card (an ending collected, a suggestion). */
  extra?: ReactNode;
  stats?: Record<string, number>;
  summary?: string;
  /** Did this run earn the city sim's edge (src/game/careers.ts)? Defaults to two stars. */
  edge?: boolean;
}

/** Run bookkeeping: pays each finished run, keeps totals for when the player leaves. */
export function useRuns({ def, payRun, onFinish }: Pick<KindProps, 'def' | 'payRun' | 'onFinish'>) {
  const [run, setRun] = useState(0);
  const [ended, setEnded] = useState<null | { end: RunEnd; out: RewardOutcome }>(null);
  const totals = useRef<RewardOutcome | null>(null);
  const best = useRef(0);
  useEffect(() => {
    freshRun();
    return freshRun;
  }, []);
  const finish = useCallback(
    (end: RunEnd) => {
      const calls = live.calls;
      clearFeedback();
      const r: ActivityResult = { score: easeScore(Math.max(0, Math.min(100, Math.round(end.score))), isEntry()), stats: end.stats, summary: end.summary };
      if (!payRun) {
        onFinish(r);
        return;
      }
      const out = payRun(r);
      best.current = Math.max(best.current, r.score);
      const t = totals.current;
      totals.current = t
        ? { ...out, stars: Math.max(t.stars, out.stars), cash: t.cash + out.cash, xp: t.xp + out.xp, tickets: t.tickets + out.tickets, newBest: t.newBest || out.newBest, firstTime: t.firstTime }
        : out;
      playSfx(end.won ? (out.stars >= 3 ? 'levelup' : 'star') : 'wrong');
      if (end.won && (out.stars ?? starsFor(def, r.score)) >= 2) celebrate();
      const edge = settleEdge(def.id, end.edge ?? (out.stars ?? starsFor(def, r.score)) >= 2);
      setEnded({ end: { ...end, extra: <>{calls.length > 0 && <BiggestCalls calls={calls} />}{end.extra}{edge && <CareerNote result={edge} />}</> }, out });
    },
    [payRun, onFinish, def.id],
  );
  const again = useCallback(() => {
    // Arcade cabinets charge their fee for every game, Play Again included
    if (def.fee) {
      let ok = false;
      act((d, fx) => {
        ok = spend(d, fx, def.fee!, `${def.name} (arcade)`);
      });
      if (!ok) return;
      playSfx('coin');
    } else playSfx('click');
    freshRun();
    useUI.getState().setRun({ id: def.id, name: def.name });
    setEnded(null);
    setRun((n) => n + 1);
  }, [def.fee, def.id, def.name]);
  const done = useCallback(() => {
    const t = totals.current;
    onFinish({ score: best.current, paid: t ?? undefined, summary: `${def.name}: best run ${best.current}%.` });
  }, [onFinish, def.name]);
  return { run, ended, finish, again, done };
}

/** The end-of-run card: about ten seconds of reading, then Play Again or Done. */
export function Debrief({ end, out, onAgain, onDone, starsDef, next }: { end: RunEnd; out: RewardOutcome; onAgain: () => void; onDone: () => void; starsDef: KindProps['def']; /** In the tutorial the big button goes on to the next step instead of round again. */ next?: { label: string; go: () => void } }) {
  const nextGo = useRef(next?.go);
  nextGo.current = next?.go;
  const againRef = useRef<HTMLButtonElement>(null);
  // The run is over and paid: closing this card must not leave it "paused" on the main screen
  useEffect(() => useUI.getState().setRun(null), []);
  useEffect(() => {
    againRef.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (nextGo.current && e.key.toLowerCase() !== 'r') nextGo.current();
        else onAgain();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onAgain]);
  const stars = out.stars ?? starsFor(starsDef, end.score);
  return (
    <div className={cls('gk-debrief', end.won ? 'won' : 'lost', stars < 2 && 'poor')} role="dialog" aria-label="Run over">
      <div className="gk-db-head">
        <span className="gk-db-icon" aria-hidden="true">
          {end.icon}
        </span>
        <div className="col" style={{ gap: 2 }}>
          <span className="gk-db-kicker">{end.won ? 'Run complete' : 'Run over'}</span>
          <b className="gk-db-title">{end.title}</b>
        </div>
        <span className="gk-db-stars" aria-label={`${stars} stars`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < stars ? 'on' : ''}>
              ★
            </span>
          ))}
        </span>
      </div>
      {end.cause && <p className="gk-db-cause">{end.cause}</p>}
      <div className="gk-db-take">
        <span className="gk-db-take-label">Takeaway</span>
        <p>{end.takeaway}</p>
      </div>
      {end.extra}
      <div className="gk-db-pay">
        <span>
          <FinBucks value={out.cash} sign /> {out.repeatFactor === 0 && <span className="tiny muted">(played out for today)</span>}
        </span>
        <span>+{out.xp} XP</span>
        {out.tickets > 0 && <span>🎟️ +{out.tickets}</span>}
      </div>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <Button variant="ghost" onClick={next ? onAgain : onDone}>
          {next ? 'Play again' : 'Done'}
        </Button>
        <button type="button" className="btn gold big" ref={againRef} onClick={next ? next.go : onAgain}>
          {next ? next.label : 'Play again'}
        </button>
      </div>
    </div>
  );
}
