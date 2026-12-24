'use client';
/**
 * Winter Festival pop-up: about a minute into play, a small card at the side tells the player
 * about the two free limited-edition rides (Santa's Sleigh and the Reindeer) and opens the Auto
 * Dealer on them. It only shows while the festival is on and the player is missing at least one
 * of them, and once checked out or closed it stays away for that world on this device.
 */
import { useEffect, useRef, useState } from 'react';
import { inTutorial } from '@/game/progress/quests';
import { useUI } from '@/store/ui';
import { useGame } from '@/store/game';
import { festivalOn } from '@/game/festival';
import { VEHICLES } from '@/game/sim/vehicleCatalog';
import { playSfx } from '@/engine/audio';

const DELAY = 60;
const key = (worldId: string) => `fc:limitedRidesCard:${worldId}`;

function seen(worldId: string): boolean {
  try {
    return localStorage.getItem(key(worldId)) === '1';
  } catch {
    return false;
  }
}

export function LimitedRides() {
  const worldId = useGame((s) => s.world?.id ?? null);
  const missing = useGame((s) => {
    const owned = new Set(s.world?.assets.vehicles.map((v) => v.itemId) ?? []);
    return VEHICLES.filter((d) => d.limited && !owned.has(d.id)).length;
  });
  const panel = useUI((s) => s.panel);
  const [show, setShow] = useState(false);
  const played = useRef(0);

  // Count a minute of actual play in this world (not paused on a menu, not loading, tab visible)
  useEffect(() => {
    played.current = 0;
    setShow(false);
    if (!worldId || seen(worldId) || !festivalOn('auto')) return;
    const id = setInterval(() => {
      const ui = useUI.getState();
      if (ui.screen !== 'game' || ui.loading.active || ui.panel || ui.rating || ui.tour || ui.run || document.visibilityState !== 'visible') return;
      const w = useGame.getState().world;
      if (w && inTutorial(w)) return;
      if (++played.current >= DELAY) {
        clearInterval(id);
        playSfx('pop');
        setShow(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [worldId]);

  if (!show || !worldId || !missing || panel) return null;
  const done = () => {
    try {
      localStorage.setItem(key(worldId), '1');
    } catch {}
    setShow(false);
  };
  return (
    <div className="santa-card rides-card" role="note">
      <span className="rc-icons" aria-hidden>🛷🦌</span>
      <span className="sc-text">
        <span className="sc-title">Free holiday rides!</span>
        <span className="sc-sub">Santa's Sleigh and a Reindeer are free for the Winter Festival only.</span>
      </span>
      <button
        className="sc-go"
        onClick={() => {
          playSfx('click');
          done();
          useUI.getState().open({ type: 'shop', id: 'vehicles:limited' });
        }}
      >
        Check them out
      </button>
      <button className="sc-x" aria-label="Close" title="Close" onClick={done}>
        ×
      </button>
    </div>
  );
}
