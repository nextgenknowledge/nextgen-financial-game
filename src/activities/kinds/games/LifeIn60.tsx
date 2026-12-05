'use client';
/**
 * Life in 60 Seconds (Welcome Center). A year of being 16 in about two minutes: swipe each card
 * left or right (or use the arrow keys), watch cash, savings, happiness and stress move, and
 * collect the endings. Model and content: src/game/sims/lifeIn60.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KindProps } from '../../types';
import { makeRng } from '@/game/rng';
import { act, useGame } from '@/store/game';
import { CITY_META } from '@/world/cities';
import { playSfx } from '@/engine/audio';
import { cls } from '@/ui/format';
import {
  CARDS_PER_MONTH,
  ENDINGS,
  MONTHS,
  MONTH_SECONDS,
  choose,
  endMonth,
  endingFor,
  lifeScore,
  newLife,
  nextCard,
  suggestCity,
  takeaway,
  type Card,
  type LifeState,
} from '@/game/sims/lifeIn60';
import { Debrief, Meters, Progress, useGameClock, useRuns, type MeterSpec } from './kit';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const FOUND_KEY = 'life60:endings';
const usd = (v: number) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

export default function LifeIn60(props: KindProps) {
  const { run, ended, finish, again, done } = useRuns(props);
  return (
    <div className="gk-game">
      {ended ? <Debrief end={ended.end} out={ended.out} onAgain={again} onDone={done} starsDef={props.def} /> : <Year key={run} seed={props.seed + run * 7919} onEnd={finish} />}
    </div>
  );
}

function Year({ seed, onEnd }: { seed: number; onEnd: ReturnType<typeof useRuns>['finish'] }) {
  const rng = useMemo(() => makeRng(seed), [seed]);
  const s = useRef<LifeState>(newLife());
  const [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  const [card, setCard] = useState<Card | null>(null);
  const [after, setAfter] = useState<{ text: string; side: 'left' | 'right' } | null>(null);
  const t = useRef(0); // seconds into the current month
  const dealt = useRef(0); // cards dealt this month
  const gap = useRef(0.6); // seconds until the next card may be dealt
  const prev = useRef({ cash: 0, savings: 0, happy: 0, stress: 0 });
  const [pulse, setPulse] = useState<Record<string, number>>({});
  const over = useRef(false);
  const age = useRef(0); // seconds the current card has been up

  const snapshot = () => {
    const v = s.current;
    const p = prev.current;
    const d = (a: number, b: number) => (Math.abs(a - b) < 0.5 ? 0 : a > b ? 1 : -1);
    setPulse({ cash: d(v.cash, p.cash), savings: d(v.savings, p.savings), happy: d(v.happy, p.happy), stress: -d(v.stress, p.stress) });
    prev.current = { cash: v.cash, savings: v.savings, happy: v.happy, stress: v.stress };
  };

  const finishYear = () => {
    if (over.current) return;
    over.current = true;
    const v = s.current;
    const ending = endingFor(v);
    const sug = suggestCity(v);
    let isNew = false;
    let found = 0;
    act((w) => {
      const list = String(w.progress.flags[FOUND_KEY] ?? '').split(',').filter(Boolean);
      isNew = !list.includes(ending.id);
      if (isNew) list.push(ending.id);
      w.progress.flags[FOUND_KEY] = list.join(',');
      found = list.length;
    });
    onEnd({
      score: lifeScore(v),
      won: !v.lost,
      icon: ending.icon,
      title: ending.title,
      cause: v.lost?.cause,
      takeaway: takeaway(v),
      summary: `Ending: ${ending.title}`,
      extra: (
        <div className="lf-extra">
          <span>
            {ending.line} {isNew && <b className="lf-new">New ending!</b>}
          </span>
          <span className="small muted">
            Endings found: {found}/{ENDINGS.length} · Year end: cash {usd(v.cash)}, savings {usd(v.savings)}
          </span>
          <span className="small">
            Narwhal: {sug.why}. Try <b>{CITY_META[sug.city as keyof typeof CITY_META]?.name ?? sug.city}</b> next.
          </span>
        </div>
      ),
    });
  };

  const resolve = (side: 'left' | 'right', idle = false) => {
    if (!card || over.current) return;
    const c = choose(s.current, card, side);
    playSfx(idle ? 'wrong' : 'pop');
    setAfter({ text: (idle ? 'Too slow, the month moved on. ' : '') + c.after, side });
    setCard(null);
    gap.current = 1.3;
    snapshot();
    refresh();
    if (s.current.lost) finishYear();
  };

  useGameClock((dt) => {
    if (over.current) return;
    const v = s.current;
    t.current += dt;
    gap.current -= dt;
    if (card) age.current += dt;
    if (gap.current <= 0 && after) setAfter(null);
    // Deal the month's cards, a few seconds apart
    if (!card && gap.current <= 0 && dealt.current < CARDS_PER_MONTH && t.current < MONTH_SECONDS - 1.5) {
      const next = nextCard(v, rng);
      if (next) {
        setCard(next);
        age.current = 0;
        dealt.current++;
        if (next.surprise) playSfx('tick');
      }
    }
    if (t.current >= MONTH_SECONDS) {
      // A card left waiting a good while when the month ends takes its default; a fresh one
      // carries over into the next month
      const carry = !!card && age.current < 5;
      if (card && !carry) resolve(card.idle ?? 'left', true);
      endMonth(v, rng);
      t.current = 0;
      dealt.current = carry ? 1 : 0;
      snapshot();
      refresh();
      if (v.lost || v.month >= MONTHS) finishYear();
    } else if (Math.floor((t.current - dt) * 4) !== Math.floor(t.current * 4)) refresh();
  }, true);

  // Arrow keys and A / D swipe too
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') resolve('left');
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') resolve('right');
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  const v = s.current;
  const meters: MeterSpec[] = [
    { label: 'Cash', icon: '💵', value: v.cash, fill: v.cash / 1000, text: usd(v.cash), tone: v.cash < 0 ? 'bad' : v.cash < 60 ? 'warn' : 'good', pulse: pulse.cash },
    { label: 'Savings', icon: '🐷', value: v.savings, fill: v.savings / 3000, text: usd(v.savings), tone: 'good', pulse: pulse.savings },
    { label: 'Happiness', icon: '😊', value: v.happy, fill: v.happy / 100, text: `${Math.round(v.happy)}`, tone: v.happy < 25 ? 'bad' : v.happy < 45 ? 'warn' : 'good', pulse: pulse.happy },
    { label: 'Stress', icon: '😬', value: v.stress, fill: v.stress / 100, text: `${Math.round(v.stress)}`, tone: v.stress > 75 ? 'bad' : v.stress > 50 ? 'warn' : 'good', pulse: pulse.stress },
  ];
  const month = Math.min(MONTHS - 1, v.month);
  return (
    <>
      <Meters items={meters} />
      <Progress value={(v.month + t.current / MONTH_SECONDS) / MONTHS} label={`${MONTH_NAMES[month]} · age 16`} />
      <Flags s={v} />
      <div className="lf-stage">
        {card ? <SwipeCard key={card.id + v.month + dealt.current} card={card} onSwipe={resolve} /> : <div className={cls('lf-after', after && `from-${after.side}`)}>{after ? after.text : 'Living your life…'}</div>}
      </div>
      <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
        Swipe or drag the card, tap a choice, or use ← and →. Each month brings income and bills.
      </p>
    </>
  );
}

/** What's running in the background: job, phone plan, subscriptions… */
function Flags({ s }: { s: LifeState }) {
  const chips: [string, string][] = [];
  if (s.flags.has('job')) chips.push(['☕', 'Café job +$240/mo']);
  if (s.flags.has('tutor')) chips.push(['📚', 'Tutoring +$160/mo']);
  if (s.flags.has('phonePlan')) chips.push(['📱', 'Phone plan −$45/mo']);
  if (s.flags.has('stream')) chips.push(['📺', 'Streaming −$12/mo']);
  if (s.flags.has('gym')) chips.push(['🏋️', 'Gym −$25/mo']);
  if (s.flags.has('bus')) chips.push(['🚌', 'Bus fares −$40/mo']);
  if (s.flags.has('car')) chips.push(['🚗', 'Car costs −$160/mo']);
  if (s.flags.has('autosave')) chips.push(['🐷', 'Auto-save $40/mo']);
  if (s.flags.has('hysa')) chips.push(['🏦', 'Savings at 4%']);
  if (s.flags.has('invested')) chips.push(['📈', 'Index fund']);
  if (!chips.length) return null;
  return (
    <div className="row wrap" style={{ gap: 4 }}>
      {chips.map(([i, t]) => (
        <span key={t} className="chip small">
          {i} {t}
        </span>
      ))}
    </div>
  );
}

function SwipeCard({ card, onSwipe }: { card: Card; onSwipe: (side: 'left' | 'right') => void }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const lean = dx < -30 ? 'left' : dx > 30 ? 'right' : null;
  return (
    <div
      className={cls('lf-card', card.surprise && 'surprise', lean && `lean-${lean}`)}
      style={{ transform: `translateX(${dx}px) rotate(${dx / 18}deg)` }}
      onPointerDown={(e) => {
        start.current = e.clientX;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => start.current !== null && setDx(e.clientX - start.current)}
      onPointerUp={() => {
        const d = dx;
        start.current = null;
        setDx(0);
        if (d < -80) onSwipe('left');
        else if (d > 80) onSwipe('right');
      }}
      onPointerCancel={() => {
        start.current = null;
        setDx(0);
      }}
    >
      {card.surprise && <span className="lf-surprise">Surprise!</span>}
      <span className="lf-icon" aria-hidden="true">
        {card.icon}
      </span>
      <p className="lf-text">{card.text}</p>
      <div className="lf-choices">
        <button type="button" className={cls('lf-choice left', lean === 'left' && 'hot')} onClick={() => onSwipe('left')}>
          ← {card.left.label}
        </button>
        <button type="button" className={cls('lf-choice right', lean === 'right' && 'hot')} onClick={() => onSwipe('right')}>
          {card.right.label} →
        </button>
      </div>
    </div>
  );
}

/** Endings found so far in this world (for the activity's intro or the Welcome Center). */
export function useEndingsFound() {
  return useGame((g) => String(g.world?.progress.flags[FOUND_KEY] ?? '').split(',').filter(Boolean));
}
