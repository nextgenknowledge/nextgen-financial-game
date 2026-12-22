'use client';
/**
 * "How to play" for an activity: the goal, the steps in order, and what each button does (with its
 * keyboard key). Shown on the intro screen before a run, and from the How to play button during one
 * (which pauses the run while it's open and never costs stars). Content: src/game/howto.ts.
 */
import { useEffect, useMemo } from 'react';
import { EASY_HOW_TO, HOW_TO, type HowTo } from '@/game/howto';
import { ReadAloud } from '@/ui/common';
import { playSfx } from '@/engine/audio';
import { unlocksFor } from '@/game/careers';
import { useGame } from '@/store/game';

const speech = (h: HowTo) => [`Goal: ${h.goal}`, ...h.steps.map((s, i) => `Step ${i + 1}. ${s}`), ...h.controls.map((c) => `${c.label}: ${c.does}`)].join(' ');

/** The one-line goal for an activity, in this level's words. */
export const goalFor = (kind: string, entry: boolean) => (entry ? EASY_HOW_TO[kind]?.goal : undefined) ?? HOW_TO[kind]?.goal ?? '';

/** `activity`: also list the harder twists this run has (career unlocks, src/game/careers.ts). */
export function HowToPlay({ kind, className, activity }: { kind: string; className?: string; activity?: string }) {
  const h = HOW_TO[kind];
  const world = useGame((s) => s.world);
  const twists = useMemo(() => (activity && world ? unlocksFor(world, activity) : []), [activity, world]);
  const easy = world?.difficulty === 'entry' ? EASY_HOW_TO[kind] : undefined;
  if (easy)
    return (
      <section className={`howto ${className ?? ''}`} aria-label="How to play">
        <div className="howto-head">
          <span className="learn-kicker">How to play</span>
          <ReadAloud text={`Goal: ${easy.goal} ${easy.steps.map((s, i) => `Step ${i + 1}. ${s.text}`).join(' ')}`} />
        </div>
        <div className="howto-goal">
          <span className="howto-tag">Goal</span>
          <b>{easy.goal}</b>
        </div>
        <ol className="howto-easy">
          {easy.steps.map((s, i) => (
            <li key={i}>
              <span className="howto-pic" aria-hidden="true">
                {s.icon}
              </span>
              <span>
                <b>{i + 1}.</b> {s.text}
              </span>
            </li>
          ))}
        </ol>
      </section>
    );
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
      {twists.length > 0 && (
        <div className="howto-goal howto-twist">
          <span className="howto-tag">This run</span>
          <span>
            {twists.map((u) => (
              <span key={u.name}>
                <b>{u.name}.</b> {u.does}{' '}
              </span>
            ))}
          </span>
        </div>
      )}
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
export function HowToOverlay({ kind, open, setOpen, activity }: { kind: string; open: boolean; setOpen: (v: boolean) => void; activity?: string }) {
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
            <HowToPlay kind={kind} activity={activity} />
            <button type="button" className="btn gold big howto-resume" onClick={() => setOpen(false)} autoFocus>
              ▶ Back to the game
            </button>
          </div>
        </div>
      )}
    </>
  );
}
