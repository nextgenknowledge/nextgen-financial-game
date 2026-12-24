'use client';
/** Draws a city sim's feedback over the screen (feedback.ts): coins, the amount, the stamp, Entry warnings and tips. */
import { useEffect, useRef, useState } from 'react';
import { cls } from '@/ui/format';
import { useUI } from '@/store/ui';
import { useSettings } from '@/store/settings';
import { NarwhalPortrait } from '@/ui/NarwhalPortrait';
import { playSfx } from '@/engine/audio';
import { answerWarning, biggest, calm, isEntry, useFeedback, type Call } from './feedback';

const ROOTS = '.td, .cf, .ib, .gd, .tp, .so, .pb, .ln, .ss, .st, .au, .dk, .gk-game';
/** The money readout coins fly to: the one marked `data-cash` in the sim's top bar. */
const purse = () => document.querySelector<HTMLElement>('[data-cash]');

/** Coins from the middle of the screen into your cash, or out of your cash and off the bottom. */
function Coins() {
  const cash = useFeedback((s) => s.cash);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!cash || !c) return;
    const box = purse()?.getBoundingClientRect();
    purse()?.animate?.([{ color: cash.up ? '#4be07a' : '#ff6a4d', transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 900, delay: cash.up ? 650 : 0, easing: 'ease-out' });
    if (calm()) return;
    if (!cash.up && !cash.mini) document.querySelector(ROOTS)?.animate?.([0, -9, 8, -6, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 420, composite: 'add' });
    const g = c.getContext('2d');
    if (!g) return;
    const [W, H] = [innerWidth, innerHeight];
    c.width = W;
    c.height = H;
    const to = box && box.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: W / 2, y: 24 };
    const n = cash.mini ? 7 : useSettings.getState().quality === 'low' ? 12 : 30;
    const size = Math.max(7, Math.min(12, H / 60));
    const coins = Array.from({ length: n }, (_, i) =>
      cash.up
        ? { x: W / 2, y: H * 0.42, vx: (Math.random() - 0.5) * 620, vy: -Math.random() * 420 - 60, wait: i * 0.012, spin: Math.random() * 6 }
        : { x: to.x, y: to.y, vx: (Math.random() - 0.5) * 420, vy: -Math.random() * 160, wait: i * 0.016, spin: Math.random() * 6 },
    );
    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = (now - start) / 1000;
      g.clearRect(0, 0, W, H);
      for (const p of coins) {
        const s = t - p.wait;
        if (s < 0) continue;
        let x = p.x + p.vx * s;
        let y = p.y + p.vy * s + 700 * s * s;
        if (cash.up) {
          // Fly out, then home to the purse
          const k = Math.max(0, Math.min(1, (s - 0.3) / 0.55));
          if (k >= 1) continue;
          const e = k * k * (3 - 2 * k);
          x += (to.x - x) * e;
          y += (to.y - y) * e;
        }
        const w = Math.abs(Math.cos(p.spin + s * 9)) * size + 1.5;
        g.fillStyle = cash.up ? '#ffcf3f' : '#c9a24a';
        g.strokeStyle = cash.up ? '#9a6a08' : '#5e4413';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x, y, w, size, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      if (t < 1.9) raf = requestAnimationFrame(draw);
      else g.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [cash]);
  return <canvas ref={ref} className="sfb-coins" aria-hidden="true" />;
}

/** Confetti over the whole screen when a run goes well. */
function Confetti() {
  const party = useFeedback((s) => s.party);
  const seen = useRef(party);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext('2d');
    if (party === seen.current || !c || !g || calm()) return;
    seen.current = party;
    const [W, H] = [innerWidth, innerHeight];
    c.width = W;
    c.height = H;
    const colors = ['#ffcf3f', '#22d38f', '#4fb3ff', '#ff6b5a', '#f6f0e2'];
    const bits = Array.from({ length: useSettings.getState().quality === 'low' ? 28 : 90 }, (_, i) => ({ x: Math.random() * W, vx: (Math.random() - 0.5) * 90, v: H * (0.35 + Math.random() * 0.4), wait: Math.random() * 0.5, spin: Math.random() * 6, c: colors[i % 5] }));
    let raf = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = (now - start) / 1000;
      g.clearRect(0, 0, W, H);
      g.globalAlpha = Math.max(0, Math.min(1, (2.6 - t) / 0.6));
      for (const b of bits) {
        const s = t - b.wait;
        if (s < 0) continue;
        g.fillStyle = b.c;
        g.fillRect(b.x + b.vx * s, -16 + b.v * s, 3 + 8 * Math.abs(Math.cos(b.spin + s * 7)), 12);
      }
      if (t < 2.6) raf = requestAnimationFrame(draw);
      else g.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [party]);
  return <canvas ref={ref} className="sfb-coins" aria-hidden="true" />;
}

/** True for `ms` after `id` changes. */
function useBrief(id: number | undefined, ms: number) {
  const [on, setOn] = useState<number | null>(null);
  useEffect(() => {
    if (id === undefined) return;
    setOn(id);
    const t = setTimeout(() => setOn(null), ms);
    return () => clearTimeout(t);
  }, [id, ms]);
  return on !== null && on === id;
}

/** `small`: over a building game, where the amount is smaller and stamps sit in the game's own news line. */
export function SimFeedback({ small }: { small?: boolean }) {
  const { verdict: v, cash, warning, tip } = useFeedback();
  const slow = isEntry();
  const showV = useBrief(v?.id, slow ? 6500 : 4200);
  const showC = useBrief(cash?.id, 2100);
  const ask = !!warning || !!tip;
  // The sim waits while Narwhal is talking
  useEffect(() => {
    if (!ask) return;
    useUI.setState({ coach: true });
    return () => useUI.setState({ coach: false });
  }, [ask]);
  // Listening from the start puts this ahead of the game's own shortcuts
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const { warning, tip } = useFeedback.getState();
      if (!warning && !tip) return;
      if (e.key === 'Tab' || e.metaKey || e.ctrlKey) return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        if (tip) useFeedback.setState({ tip: null });
        else answerWarning(false);
      } else if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);
  return (
    <div className={cls('sfb', small && 'small')}>
      <Coins />
      {small && <Confetti />}
      {showC && cash && (
        <div key={cash.id} className={cls('sfb-cash', cash.up ? 'up' : 'down', cash.mini && 'mini')} role="status">
          <b>{cash.text}</b>
          {cash.note && <span>{cash.note}</span>}
        </div>
      )}
      {showV && v && (
        <div key={v.id} className={cls('sfb-verdict', v.tone)} role="status">
          <b className="sfb-stamp">{v.stamp}</b>
          <p>{v.why}</p>
          {v.rows && (
            <ul>
              {v.rows.map((r) => (
                <li key={r.label}>
                  <span>{r.label}</span>
                  <s>{r.from}</s>
                  <i aria-hidden="true">→</i>
                  <b className={r.tone}>{r.to}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {(warning || tip) && (
        <div className="sfb-ask" role="alertdialog" aria-modal="true" aria-labelledby="sfb-ask-title">
          <div className="sfb-card">
            <NarwhalPortrait mood={warning ? 'disappointed' : 'talking'} size={76} />
            <div>
              <b id="sfb-ask-title">{warning ? warning.title : 'What to do now'}</b>
              <p>{warning ? warning.text : tip}</p>
              <div className="sfb-go">
                {warning ? (
                  <>
                    <button type="button" onClick={() => answerWarning(true)}>
                      Do it anyway
                    </button>
                    <button type="button" className="main" autoFocus onClick={() => answerWarning(false)}>
                      Go back
                    </button>
                  </>
                ) : (
                  <button type="button" className="main" autoFocus onClick={() => (playSfx('click'), useFeedback.setState({ tip: null }))}>
                    Got it
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** A figure that counts up or down to its new value instead of jumping. */
export function Roll({ value, show, className, purse: isPurse }: { value: number; show: (v: number) => string; className?: string; purse?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const at = useRef(value);
  const fmt = useRef(show);
  fmt.current = show;
  useEffect(() => {
    const from = at.current;
    if (from === value) return;
    if (calm()) {
      at.current = value;
      if (ref.current) ref.current.textContent = fmt.current(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const run = (now: number) => {
      const k = Math.min(1, (now - start) / 800);
      at.current = k >= 1 ? value : from + (value - from) * (1 - (1 - k) ** 3);
      if (ref.current) ref.current.textContent = fmt.current(at.current);
      if (k < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  // React only writes the first figure; the effect above owns the text after that
  const [first] = useState(() => show(value));
  return (
    <b ref={ref} className={cls('sfb-roll', className)} data-cash={isPurse ? '' : undefined}>
      {first}
    </b>
  );
}

/** On the results card: the three decisions that moved the money most, as bars either side of zero. */
export function BiggestCalls({ calls, title }: { calls: Call[]; title?: string }) {
  const top = biggest(calls);
  if (!top.length) return null;
  const max = Math.max(...top.map((c) => Math.abs(c.value)));
  return (
    <div className="gk-calls">
      <small>{title ?? `Your ${top.length === 1 ? 'biggest call' : `${top.length} biggest calls`}`}</small>
      <ul>
        {top.map((c, i) => (
          <li key={i} className={c.value >= 0 ? 'up' : 'down'}>
            <span>{c.label}</span>
            <i aria-hidden="true">
              <em style={{ width: `${(Math.abs(c.value) / max) * 50}%`, [c.value < 0 ? 'right' : 'left']: '50%' }} />
            </i>
            <b>{c.text}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
