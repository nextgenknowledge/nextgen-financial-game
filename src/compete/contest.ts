'use client';
/**
 * What the game itself knows about the trading competition: is it coming soon, open or closed,
 * and is this browser signed in with the team's contest code. One small request to
 * /api/compete/status?lite=1 when the game starts (nothing personal is sent or kept). The
 * Compete shortcut, the title screen banner and the one-time "Win a share of $300" card follow it.
 * The contest itself lives on its own page, /compete, with its own money and leaderboard.
 */
import { create } from 'zustand';

export type ContestState = 'soon' | 'open' | 'closed';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const COMPETE_URL = `${BASE}/compete/`;

export const useContest = create<{ state: ContestState; admin: boolean; loaded: boolean }>(() => ({ state: 'soon', admin: false, loaded: false }));

let started = false;
export function loadContest() {
  if (started || typeof fetch === 'undefined') return;
  started = true;
  fetch(`${BASE}/api/compete/status?lite=1`, { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((s: { state?: ContestState; me?: { admin?: boolean } } | null) => {
      const state = s?.state === 'open' || s?.state === 'closed' ? s.state : 'soon';
      useContest.setState({ state, admin: !!s?.me?.admin, loaded: true });
    })
    .catch(() => useContest.setState({ loaded: true }));
}

/** The card shows only while the contest is open, or for the team before launch. */
export const promptAllowed = (s: { state: ContestState; admin: boolean }) => s.state === 'open' || (s.admin && s.state !== 'closed');

export const PROMPT_KEY = 'fc-compete-prompt';
