'use client';
/**
 * "How to play" for an activity: the goal, the steps in order, and what each button does (with its
 * keyboard key). Shown on the intro screen before a run, and from the How to play button during one
 * (which pauses the run while it's open and never costs stars). Content: src/game/howto.ts.
 */
import { useEffect } from 'react';
import { HOW_TO, type HowTo } from '@/game/howto';
import { ReadAloud } from '@/ui/common';
import { playSfx } from '@/engine/audio';

const speech = (h: HowTo) => [`Goal: ${h.goal}`, ...h.steps.map((s, i) => `Step ${i + 1}. ${s}`), ...h.controls.map((c) => `${c.label}: ${c.does}`)].join(' ');

export function HowToPlay({ kind, className }: { kind: string; className?: string }) {
  const h = HOW_TO[kind];
  if (!h) return null;
  return (
    <section className={`howto ${className ?? ''}`} aria-label="How to play">
      <div className="howto-head">
        <span className="learn-kicker">How to play</span>
        <ReadAloud text={speech(h)} />
      </div>
      <div className="howto-goal">
        <span className="howto-tag">Goal</span>
        <b>{h.goal}</b>
      </div>
      <div className="howto-cols">
        <ol className="howto-steps">
          {h.steps.map((s, i) => (
            <li key={i}>
              <span className="howto-num">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <div className="howto-controls">
          <span className="howto-sub">What the buttons do</span>
          {h.controls.map((c) => (
            <div key={c.label} className="howto-ctl">
              <span className="howto-btn">{c.label}</span>
              <span className="howto-does">
                {c.does}
                {c.key && (
                  <>
                    {' '}
                    <kbd className="howto-key" title="Keyboard shortcut">
                      {c.key}
                    </kbd>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The How to play button during a run, and the card it opens. The run pauses while it's open. */
export function HowToOverlay({ kind, open, setOpen }: { kind: string; open: boolean; setOpen: (v: boolean) => void }) {
  useEffect(() => {
    if (!open) return;
    const kd = (e: KeyboardEvent) => {
      // Keep the game's own shortcuts from firing behind the card
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', kd, true);
    return () => window.removeEventListener('keydown', kd, true);
  }, [open, setOpen]);
  if (!HOW_TO[kind]) return null;
  return (
    <>
      <button
        type="button"
        className="howto-open-btn"
        title="How to play (pauses the game)"
        onClick={() => {
          playSfx('pop');
          setOpen(true);
        }}
      >
        ? How to play
      </button>
      {open && (
        <div className="howto-overlay" role="dialog" aria-label="How to play" onClick={() => setOpen(false)}>
          <div className="howto-card" onClick={(e) => e.stopPropagation()}>
            <div className="howto-paused">Paused</div>
            <HowToPlay kind={kind} />
            <button type="button" className="btn gold big howto-resume" onClick={() => setOpen(false)} autoFocus>
              ▶ Back to the game
            </button>
          </div>
        </div>
      )}
    </>
  );
}
