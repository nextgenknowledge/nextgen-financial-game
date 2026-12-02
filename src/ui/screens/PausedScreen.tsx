'use client';
/**
 * Shown instead of the whole game while it is paused for a rework (src/data/pause.json). Nothing
 * else loads, and saved cities are left untouched on the player's device for when it reopens.
 */
import { useEffect, useState } from 'react';
import pause from '@/data/pause.json';
import { FIN_LOGO_CUT, ORG_LOGO } from '../common';
import { narwhalFace } from '../narwhalArt';
import { SkyBackdrop, ORG_SITE } from './TitleScreens';

/** True while the game is paused. In development, ?pause=off lets the game be tested anyway. */
export function gamePaused(): boolean {
  if (!pause.paused) return false;
  if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') {
    if (new URLSearchParams(window.location.search).get('pause') === 'off') return false;
  }
  return true;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "this Sunday, 6 December", "later today", or "very soon" once the date has passed. */
function whenBack(now: Date): string {
  const [y, m, d] = pause.backOn.split('-').map(Number);
  const back = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((back.getTime() - today.getTime()) / 86400000);
  const date = `${DAYS[back.getDay()]}, ${back.getDate()} ${MONTHS[back.getMonth()]}`;
  if (days < 0) return 'very soon';
  if (days === 0) return 'later today';
  if (days === 1) return `tomorrow, ${date}`;
  if (days < 7) return `this ${date}`;
  return `on ${date}`;
}

export function PausedScreen() {
  // Worked out after mounting, from the player's own clock
  const [when, setWhen] = useState<string | null>(null);
  useEffect(() => setWhen(whenBack(new Date())), []);
  return (
    <div className="screen paused-screen">
      <SkyBackdrop />
      <div className="paused-card" role="main">
        <img className="paused-logo" src={FIN_LOGO_CUT} alt="Fin City" />
        <div className="paused-body">
          <img className="paused-face" src={narwhalFace('hyped')} alt="" />
          <div>
            <h1 className="paused-title">Fin City is getting a rework!</h1>
            <p>
              We are rebuilding the game to make it a lot more fun: better buildings, better challenges and better activities.
              The game is paused while we finish it.
            </p>
            <p className="paused-when">{when ? `Come back ${when} for the new Fin City.` : ' '}</p>
            <p className="paused-small">Your saved cities are safe on this device and will be waiting for you.</p>
          </div>
        </div>
        <a className="paused-org" href={ORG_SITE} target="_blank" rel="noopener noreferrer">
          <img src={ORG_LOGO} alt="" />
          <span>Made by NextGen Knowledge</span>
        </a>
      </div>
    </div>
  );
}
