'use client';
/**
 * What every city sim says back after a decision: money in (coins into your cash) or out, a stamp with
 * the reason, before and after figures, and at the end your three biggest calls. The run files call
 * these; SimFeedback.tsx draws them over the screen and SimFx.tsx in the scene.
 *
 * On Entry, `guard` lets Narwhal speak up before a costly mistake.
 */
import { create } from 'zustand';
import { playSfx } from '@/engine/audio';
import { getWorld } from '@/store/game';
import { useSettings } from '@/store/settings';

export type Tone = 'good' | 'warn' | 'bad';
export interface Change {
  label: string;
  from: string;
  to: string;
  tone?: Tone;
}
export interface Verdict {
  id: number;
  tone: Tone;
  /** Two or three words, stamped large. */
  stamp: string;
  /** One line of cause and effect. */
  why: string;
  rows?: Change[];
}
export interface Cash {
  id: number;
  up: boolean;
  text: string;
  note?: string;
  /** A small, frequent amount: a few coins and no shake. */
  mini?: boolean;
}
/** A decision and what it did to the money, for the strip at the end. */
export interface Call {
  label: string;
  value: number;
  text: string;
}
export interface Warning {
  title: string;
  text: string;
  go: () => void;
}
interface Feedback {
  verdict: Verdict | null;
  cash: Cash | null;
  warning: Warning | null;
  /** Answer to "What now?". */
  tip: string | null;
  /** Counts up for each shower of confetti. */
  party: number;
}
export const useFeedback = create<Feedback>(() => ({ verdict: null, cash: null, warning: null, tip: null, party: 0 }));

/** Counts up with each win or loss, for the coins and lamps in the scene. */
export const pulse: { n: number; up: boolean; big: boolean; at: [number, number, number] | null } = { n: 0, up: true, big: false, at: null };

let next = 1;
/** When the last win, loss or stamp came up; the guide waits for it. */
export const shownAt = { t: -1e9 };
export const calm = () => useSettings.getState().reducedMotion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
export const isEntry = () => getWorld()?.difficulty === 'entry';

export function clearFeedback() {
  useFeedback.setState({ verdict: null, cash: null, warning: null, tip: null });
}
/** Money made or lost. `big` adds confetti; `at` puts the burst somewhere other than the scene's usual spot. */
export function money(value: number, text: string, o: { note?: string; big?: boolean; mini?: boolean; at?: [number, number, number] } = {}) {
  const up = value >= 0;
  shownAt.t = performance.now();
  useFeedback.setState({ cash: { id: next++, up, text, note: o.note, mini: o.mini } });
  Object.assign(pulse, { n: pulse.n + 1, up, big: !!o.big, at: o.at ?? null });
  playSfx(up ? 'cash' : o.mini ? 'wrong' : 'alarm');
}
export const celebrate = () => useFeedback.setState((s) => ({ party: s.party + 1 }));
/** A great result always earns the first star, as in real life. The other stars still take sound choices. */
export const withLuck = (score: number, great: boolean, star: number, judged = 1) => ({ score: great ? Math.max(star, score) : score, lucky: great && (score < star || judged < 0.45) });
/** Entry marks more kindly: any score above zero is lifted toward full marks. */
export const easeScore = (score: number, entry: boolean) => (entry && score > 0 ? Math.min(100, Math.round(20 + score * 0.8)) : score);
export function verdict(v: Omit<Verdict, 'id'>) {
  shownAt.t = performance.now();
  useFeedback.setState({ verdict: { ...v, id: next++ } });
}
/** The calls that moved the money most, biggest first. */
export const biggest = (calls: Call[], n = 3) => calls.filter((c) => /[1-9]/.test(c.text)).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, n);

/** Entry: stop before a likely mistake and ask. Advanced goes straight through. */
export function guard(w: Omit<Warning, 'go'> | null | false | undefined, go: () => void) {
  if (!w || !isEntry()) {
    go();
    return;
  }
  playSfx('bill');
  useFeedback.setState({ warning: { ...w, go } });
}
export function answerWarning(yes: boolean) {
  const w = useFeedback.getState().warning;
  useFeedback.setState({ warning: null });
  if (yes) w?.go();
  else playSfx('click');
}
