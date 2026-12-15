'use client';
/**
 * Plays a city sim's coaching (simTutorials.ts): a card that points at one control at a time, with the
 * rest of the screen dimmed and the sim paused (`ui.coach`). `SimHelp` is the "How to play" button for
 * a sim's top bar, which plays the stage you are on again.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useUI } from '@/store/ui';
import { act, getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { isTouch } from '@/ui/touch';
import { SIM_TUTORIALS, type TutorialStage } from './simTutorials';

const seenKey = (id: string, stage: string) => `sim:${id}:${stage}`;
/** Asked for by the How to play button. */
let replay = false;

function visible(sel: string) {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight ? r : null;
}

export function SimTutorial({ id }: { id: string }) {
  const [stage, setStage] = useState<TutorialStage | null>(null);
  const [i, setI] = useState(0);
  // Wait for each stage's screen, and start it the first time it comes up in this world
  useEffect(() => {
    const stages = SIM_TUTORIALS[id] ?? [];
    const t = setInterval(() => {
      if (stage) return;
      const ui = useUI.getState();
      if (ui.panel || ui.loading.active || ui.tour || ui.coach) return;
      const seen = getWorld()?.progress.tipsShown ?? [];
      const s = stages.find((k) => k.when() && (replay || !seen.includes(seenKey(id, k.id))) && (!k.ready || visible(k.ready)));
      replay = false;
      if (!s) return;
      setI(0);
      setStage(s);
    }, 250);
    return () => clearInterval(t);
  }, [id, stage]);

  const steps = stage ? stage.steps.filter((s) => !s.at || document.querySelector(s.at)) : [];
  const step = steps[Math.min(i, steps.length - 1)];

  // The sim waits while a card is up
  useEffect(() => {
    if (!stage) return;
    useUI.setState({ coach: true });
    return () => useUI.setState({ coach: false });
  }, [stage]);

  const done = () => {
    if (!stage) return;
    const key = seenKey(id, stage.id);
    act((w) => {
      if (!w.progress.tipsShown.includes(key)) w.progress.tipsShown.push(key);
    });
    setStage(null);
  };
  const next = () => {
    playSfx('click');
    if (i + 1 >= steps.length) done();
    else setI(i + 1);
  };
  const back = () => i > 0 && (playSfx('click'), setI(i - 1));

  // Keys reach the card only, never the sim under it
  const nextRef = useRef(next);
  nextRef.current = next;
  const backRef = useRef(back);
  backRef.current = back;
  const doneRef = useRef(done);
  doneRef.current = done;
  useEffect(() => {
    if (!stage) return;
    const k = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight') nextRef.current();
      else if (e.code === 'ArrowLeft') backRef.current();
      else if (e.code === 'Escape') doneRef.current();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [stage]);

  // Follow the control as the screen settles or resizes
  const [box, setBox] = useState<DOMRect | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!step) return;
    let opened = false;
    const find = () => {
      if (step.at && step.open && !opened && !visible(step.at)) {
        opened = true;
        (document.querySelector(step.open) as HTMLElement | null)?.click();
      }
      const el = step.at ? document.querySelector(step.at) : null;
      if (el && 'scrollIntoView' in el) {
        const r0 = el.getBoundingClientRect();
        if (r0.top < 0 || r0.bottom > innerHeight) el.scrollIntoView({ block: 'nearest' });
      }
      const r = step.at ? visible(step.at) : null;
      setBox((b) => (b && r && Math.abs(b.x - r.x) + Math.abs(b.y - r.y) + Math.abs(b.width - r.width) + Math.abs(b.height - r.height) < 1 ? b : r));
    };
    find();
    const t = setInterval(find, 200);
    return () => clearInterval(t);
  }, [step]);
  useLayoutEffect(() => {
    const c = card.current;
    if (!c) return;
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    const pad = 12;
    if (!box) {
      setPos({ left: (innerWidth - w) / 2, top: Math.max(pad, (innerHeight - h) / 2) });
      return;
    }
    // Below the control, else above it, else beside it, else wherever it fits
    const cx = Math.min(innerWidth - w - pad, Math.max(pad, box.left + box.width / 2 - w / 2));
    const cy = Math.min(innerHeight - h - pad, Math.max(pad, box.top + box.height / 2 - h / 2));
    const spots = [
      { left: cx, top: box.bottom + pad },
      { left: cx, top: box.top - h - pad },
      { left: box.right + pad, top: cy },
      { left: box.left - w - pad, top: cy },
    ];
    const fits = spots.find((p) => p.left >= pad - 1 && p.top >= pad - 1 && p.left + w <= innerWidth - pad + 1 && p.top + h <= innerHeight - pad + 1);
    setPos(fits ?? { left: cx, top: box.top > innerHeight / 2 ? pad : innerHeight - h - pad });
  }, [box, step]);

  if (!stage || !step) return null;
  const last = i + 1 >= steps.length;
  return (
    <div className="stut" role="dialog" aria-modal="true" aria-labelledby="stut-title" onPointerDown={(e) => e.stopPropagation()}>
      {box ? <div className="stut-hole" style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} /> : <div className="stut-dim" />}
      <div ref={card} className="stut-card" style={pos ?? { visibility: 'hidden' }}>
        <small>
          How to play · {Math.min(i, steps.length - 1) + 1} of {steps.length}
        </small>
        <b id="stut-title">{step.title}</b>
        <p>{step.text}</p>
        {step.keys && !isTouch() && <p className="stut-keys">{step.keys}</p>}
        <div className="stut-go">
          <button type="button" className="stut-skip" onClick={() => (playSfx('click'), done())}>
            {last ? 'Close' : 'Skip'}
          </button>
          {i > 0 && (
            <button type="button" onClick={back}>
              Back
            </button>
          )}
          <button type="button" className="stut-next" onClick={next} autoFocus>
            {last ? 'Got it' : 'Next'}
            {!isTouch() && <kbd>Enter</kbd>}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "How to play" for a sim's top bar: plays the coaching for the screen you are on again. */
export function SimHelp({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => {
        playSfx('click');
        replay = true;
      }}
    >
      How to play
    </button>
  );
}
