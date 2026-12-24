'use client';
/**
 * Christmas Eve card: on 24 December (or with ?santa=on) a small card under the wallet offers a
 * link to the live Santa tracker, opened in a new tab only when the player taps it. Nothing is
 * fetched by the game itself. It can be closed for the day.
 */
import { useState } from 'react';
import { useSettings } from '@/store/settings';
import { useGame } from '@/store/game';
import { inTutorial } from '@/game/progress/quests';
import { useUI } from '@/store/ui';
import { festivalOn, isChristmasEve, SANTA_TRACKER_URL } from '@/game/festival';
import { dayKey } from '@/game/progress/streak';
import { playSfx } from '@/engine/audio';

const KEY = 'fc:santaCardClosed';

function closedToday(): boolean {
  try {
    return localStorage.getItem(KEY) === dayKey();
  } catch {
    return false;
  }
}

export function SantaTracker() {
  const holiday = useSettings((s) => s.holiday);
  const panel = useUI((s) => s.panel);
  const [closed, setClosed] = useState(closedToday);
  // Nothing to compete with a new player's first minutes
  const learning = useGame((s) => !!s.world && inTutorial(s.world));
  if (learning || closed || panel || !festivalOn(holiday) || !isChristmasEve()) return null;
  return (
    <div className="santa-card" role="note">
      <span className="sc-text">
        <span className="sc-title">It's Christmas Eve!</span>
        <span className="sc-sub">Santa's sleigh is out tonight. Watch where it is on the real Santa tracker.</span>
      </span>
      <a className="sc-go" href={SANTA_TRACKER_URL} target="_blank" rel="noopener noreferrer" onClick={() => playSfx('click')}>
        🎁 Track Santa
      </a>
      <button
        className="sc-x"
        aria-label="Hide for today"
        title="Hide for today"
        onClick={() => {
          try {
            localStorage.setItem(KEY, dayKey());
          } catch {}
          setClosed(true);
        }}
      >
        ×
      </button>
    </div>
  );
}
