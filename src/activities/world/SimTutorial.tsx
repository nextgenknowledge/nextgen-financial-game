'use client';
/**
 * Plays a city sim's coaching (simTutorials.ts): a card that points at one control at a time, with the
 * rest of the screen dimmed and the sim paused (`ui.coach`). On a step with `do`, the screen stays live
 * and the card waits until the player has done it. `SimHelp` is the help in a sim's top bar: How to play
 * (the stage you are on again), and "What now?" on Entry or the list of terms on Advanced. `SimGoal` is
 * the line under it.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useUI } from '@/store/ui';
import { act, getWorld } from '@/store/game';
import { playSfx } from '@/engine/audio';
import { isTouch } from '@/ui/touch';
import { SIM_TUTORIALS, type TutorialStage, type TutorialStep } from './simTutorials';
import { SIM_GOALS, WHAT_NOW } from './simGuide';
import { isEntry, shownAt, useFeedback } from './feedback';
import { createPortal } from 'react-dom';

const seenKey = (id: string, stage: string) => `guide:${id}:${stage}`;
/** Whether a step belongs in this world now: right difficulty, control on screen, and not already done. */
const fits = (s: TutorialStep) => (!s.only || (s.only === 'entry') === isEntry()) && !s.do?.() && (!s.at || !!document.querySelector(s.at));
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
  const [shown, setShown] = useState(1);
  // Wait for each stage's screen, and start it the first time it comes up in this world
  useEffect(() => {
    const stages = SIM_TUTORIALS[id] ?? [];
    const t = setInterval(() => {
      if (stage) return;
      const ui = useUI.getState();
      // Let the player watch what their last decision did first
      if (ui.panel || ui.loading.active || ui.tour || ui.coach || useFeedback.getState().warning || performance.now() - shownAt.t < 3200) return;
      const seen = getWorld()?.progress.tipsShown ?? [];
      const s = stages.find((k) => k.when() && (replay || !seen.includes(seenKey(id, k.id))) && (!k.ready || visible(k.ready)));
      replay = false;
      if (!s) return;
      setShown(1);
      setI(Math.max(0, s.steps.findIndex(fits)));
      setStage(s);
    }, 250);
    return () => clearInterval(t);
  }, [id, stage]);

  const step = stage?.steps[i];
  const act1 = !!step?.do;

  // The sim waits while a card is up
  useEffect(() => {
    if (!stage || act1) return;
    useUI.setState({ coach: true });
    return () => useUI.setState({ coach: false });
  }, [stage, act1]);

  const done = () => {
    if (!stage) return;
    const key = seenKey(id, stage.id);
    act((w) => {
      if (!w.progress.tipsShown.includes(key)) w.progress.tipsShown.push(key);
    });
    setStage(null);
  };
  const next = () => {
    if (!stage) return;
    const n = stage.steps.findIndex((s, k) => k > i && fits(s));
    playSfx(act1 ? 'correct' : 'click');
    if (n < 0) done();
    else {
      setI(n);
      setShown(shown + 1);
    }
  };
  // Steps already done cannot be gone back to
  const prev = stage ? stage.steps.findLastIndex((s, k) => k < i && fits(s) && !s.do) : -1;
  const back = () => prev >= 0 && (playSfx('click'), setI(prev), setShown(Math.max(1, shown - 1)));

  // Keys reach the card only, never the sim under it
  const nextRef = useRef(next);
  nextRef.current = next;
  const backRef = useRef(back);
  backRef.current = back;
  const doneRef = useRef(done);
  doneRef.current = done;
  // A `do` step moves on once it is done; a stage whose screen has gone is over
  useEffect(() => {
    if (!stage) return;
    const t = setInterval(() => {
      if (step?.do?.()) nextRef.current();
      else if (!stage.when()) doneRef.current();
    }, 150);
    return () => clearInterval(t);
  }, [stage, step]);
  useEffect(() => {
    if (!stage || act1) return;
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
  }, [stage, act1]);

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
    // Clear of the phone's camera cutout too, whichever side it is on
    const css = getComputedStyle(document.documentElement);
    const padL = pad + (parseFloat(css.getPropertyValue('--safe-l')) || 0);
    const padR = pad + (parseFloat(css.getPropertyValue('--safe-r')) || 0);
    if (!box) {
      setPos({ left: (innerWidth - w) / 2, top: Math.max(pad, (innerHeight - h) / 2) });
      return;
    }
    // Next to the control wherever there is room
    const cx = Math.min(innerWidth - w - padR, Math.max(padL, box.left + box.width / 2 - w / 2));
    const cy = Math.min(innerHeight - h - pad, Math.max(pad, box.top + box.height / 2 - h / 2));
    const above = [
      { left: cx, top: box.bottom + pad },
      { left: cx, top: box.top - h - pad },
    ];
    const beside = [
      { left: box.right + pad, top: cy },
      { left: box.left - w - pad, top: cy },
    ];
    // On the player's turn, keep the panel the control sits in readable
    const spots = act1 ? [...beside, ...above] : [...above, ...beside];
    const fits = spots.find((p) => p.left >= padL - 1 && p.top >= pad - 1 && p.left + w <= innerWidth - padR + 1 && p.top + h <= innerHeight - pad + 1);
    setPos(fits ?? { left: cx, top: box.top > innerHeight / 2 ? pad : innerHeight - h - pad });
  }, [box, step, act1]);

  const asking = useFeedback((s) => !!s.warning || !!s.tip);
  if (!stage || !step || asking) return null;
  const last = !act1 && !stage.steps.some((s, k) => k > i && (!s.only || (s.only === 'entry') === isEntry()));
  const text = step.say?.() ?? (isEntry() ? (step.entry ?? step.text) : step.text);
  return (
    <div className={act1 ? 'stut act' : 'stut'} role="dialog" aria-modal={!act1} aria-labelledby="stut-title" onPointerDown={(e) => e.stopPropagation()}>
      {box ? <div className="stut-hole" style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} /> : <div className="stut-dim" />}
      <div ref={card} className="stut-card" style={pos ?? { visibility: 'hidden' }}>
        <small>
          {act1 ? 'Your turn' : 'How to play'} · step {shown}
        </small>
        <b id="stut-title">{step.title}</b>
        <p>{text}</p>
        {step.keys && !isTouch() && <p className="stut-keys">{step.keys}</p>}
        <div className="stut-go">
          <button type="button" className="stut-skip" onClick={() => (playSfx('click'), done())}>
            {last ? 'Close' : 'Skip the guide'}
          </button>
          {prev >= 0 && !act1 && (
            <button type="button" onClick={back}>
              Back
            </button>
          )}
          {!act1 && (
            <button type="button" className="stut-next" onClick={next} autoFocus>
              {last ? 'Got it' : 'Next'}
              {!isTouch() && <kbd>Enter</kbd>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The goal, always on screen under a sim's top bar. */
export function SimGoal({ id }: { id: string }) {
  return <p className="sim-goal">{SIM_GOALS[id][isEntry() ? 'entry' : 'advanced']}</p>;
}

/** Help for a sim's top bar: the coaching again, plus "What now?" on Entry or every term on Advanced. */
export function SimHelp({ id, terms, className }: { id?: string; terms?: Record<string, [string, string]>; className?: string }) {
  const [open, setOpen] = useState(false);
  const entry = isEntry();
  useEffect(() => {
    if (!open) return;
    useUI.setState({ coach: true });
    const k = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', k, true);
    return () => {
      useUI.setState({ coach: false });
      window.removeEventListener('keydown', k, true);
    };
  }, [open]);
  return (
    <>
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
      {id && terms && <button
        type="button"
        className="sim-now"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => {
          playSfx('pop');
          if (entry) useFeedback.setState({ tip: WHAT_NOW[id]() });
          else setOpen(true);
        }}
      >
        {entry ? 'What now?' : 'Terms'}
      </button>}
      {open && terms &&
        createPortal(
          <div className="sim-terms" role="dialog" aria-modal="true" aria-label="Terms in this sim" onClick={() => setOpen(false)}>
            <div onClick={(e) => e.stopPropagation()}>
              <h2>Terms</h2>
              <dl>
                {Object.entries(terms).map(([k, [name, def]]) => (
                  <div key={k}>
                    <dt>{name}</dt>
                    <dd>{def}</dd>
                  </div>
                ))}
              </dl>
              <button type="button" autoFocus onClick={() => setOpen(false)}>
                Back to the sim
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
