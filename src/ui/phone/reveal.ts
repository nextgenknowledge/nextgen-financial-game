/**
 * FinPhone apps appear as the player first needs them, instead of all at once on a new player's
 * phone. Each rule is worked out from the save, so nothing new is stored but which apps the player
 * has been told about (`flags['app:<id>']`, for the "New on your FinPhone" note). A quest step that
 * asks for an app always shows it, and by level 5 everything is out.
 */
import type { WorldState } from '@/game/types';
import { QUEST_BY_ID } from '@/game/progress/quests';
import { CITY_JOBS } from '@/game/cityJobs';

const startedOrDone = (w: WorldState, id: string) => w.progress.quests.completed.includes(id) || w.progress.quests.active.some((a) => a.id === id);
const owns = (w: WorldState) => w.assets.items.length + w.assets.pets.length + w.assets.vehicles.length + w.assets.properties.length + w.assets.businesses.length > 0;

/** Why each app shows up. Apps not listed are always there. */
const RULES: Record<string, (w: WorldState) => boolean> = {
  bag: (w) => owns(w) || startedOrDone(w, 'q3b-starter'),
  goals: (w) => w.finance.goals.length > 0 || startedOrDone(w, 'q6-goal'),
  networth: (w) => startedOrDone(w, 'q8-networth') || w.progress.level >= 3,
  portfolio: (w) => Object.values(w.finance.holdings).some((h) => h.shares > 0) || startedOrDone(w, 'q5-invest'),
  bills: (w) => w.finance.loans.length > 0 || w.finance.subscriptions.length > 0 || w.finance.summaries.length > 1,
  badges: (w) => Object.keys(w.progress.achievements).length > 0,
  news: (w) => w.progress.level >= 3,
  calc: (w) => w.progress.level >= 3,
  leaderboard: (w) => CITY_JOBS.some((j) => (w.progress.activities[j.id]?.plays ?? 0) > 0),
  credit: (w) => w.progress.level >= 4,
  taxes: (w) => w.progress.level >= 4,
};

/** Apps the current quest step points at (Open FinPhone → Goals, say). */
function asked(w: WorldState): Set<string> {
  const out = new Set<string>();
  for (const a of w.progress.quests.active) {
    const step = QUEST_BY_ID.get(a.id)?.steps[a.step];
    if (step?.appSpot) out.add(step.appSpot);
    if (step?.goal.type === 'menu' && step.goal.target) out.add(step.goal.target);
  }
  return out;
}

export function appShown(w: WorldState, id: string, wanted = asked(w)): boolean {
  const rule = RULES[id];
  return !rule || w.progress.level >= 5 || wanted.has(id) || rule(w);
}

/** The ids, of those given, the player can see now. */
export function shownApps(w: WorldState, ids: string[]): string[] {
  const wanted = asked(w);
  return ids.filter((id) => appShown(w, id, wanted));
}

/** Apps that come and go by these rules (the rest are always on the phone). */
export const REVEALED = Object.keys(RULES);
