import questsData from '@/data/quests.json';
import type { QuestDef, QuestStep } from '../content';
import { PRO_TWIN, sameActivity } from '../activities';
import { RETIRED } from '../rework';
import { CITY_NAMES, CITY_ORDER, citiesEarned } from '../cityJobs';
import type { LocationId, WorldState } from '../types';
import type { Fx } from '../effects';
import { grantXp } from './xp';
import { netWorth } from '../finance/netWorth';
import type { GameEvent } from './events';
import outfits from '@/data/shop/outfits.json';

export const QUESTS = questsData.quests as unknown as QuestDef[];
export const QUEST_BY_ID = new Map(QUESTS.map((q) => [q.id, q]));

/** Derived stats quests can check without anyone having to keep them up to date. */
export function derivedStat(w: WorldState, key: string): number {
  switch (key) {
    case 'savingsBalance':
      return w.finance.savings;
    case 'holdingsCount':
      return Object.values(w.finance.holdings).filter((h) => h.shares > 0).length;
    case 'propertiesOwned':
      return w.assets.properties.length;
    case 'businessesOwned':
      return w.assets.businesses.length;
    case 'buildingsVisited':
      return w.progress.seenBuildings.length;
    case 'vehiclesOwned':
      return w.assets.vehicles.length;
    case 'petsOwned':
      return w.assets.pets.length;
    case 'level':
      return w.progress.level;
    default:
      return w.progress.stats[key] ?? 0;
  }
}

function stepTarget(step: QuestStep) {
  return step.goal.count ?? (step.goal.type === 'move' ? step.goal.value ?? 1 : 1);
}

/** How much this event advances a step's goal (0 = not relevant). */
function stepProgress(w: WorldState, step: QuestStep, ev: GameEvent): number {
  const g = step.goal;
  switch (g.type) {
    case 'move':
      return ev.type === 'move' ? ev.value ?? 0 : 0;
    case 'jump':
      return ev.type === 'jump' ? 1 : 0;
    case 'menu':
      return ev.type === 'menu' && ev.target === g.target ? 1 : 0;
    case 'enter':
      return ev.type === 'enterBuilding' && ev.target === g.target ? 1 : 0;
    case 'travel':
      return ev.type === 'travel' && ev.target === g.target ? 1 : 0;
    case 'talk':
      return ev.type === 'talk' && (!g.target || ev.target === g.target) ? 1 : 0;
    case 'activity':
      if (ev.type !== 'activityComplete') return 0;
      if (g.target && g.target !== '*' && !sameActivity(ev.target, g.target)) return 0;
      if (g.value && (ev.stars ?? 0) < g.value) return 0;
      return 1;
    case 'event':
      if (ev.type !== g.target) return 0;
      if (g.value && (ev.value ?? 0) < g.value) return 0;
      return 1;
    default:
      return 0;
  }
}

/**
 * True when a step's goal is already satisfied, either a state goal (net worth, stats) or an
 * action the player did earlier, before the quest asked for it. Every event is tallied in
 * `stats['ev:<type>:<target>']`, so out-of-order play never leaves a step impossible to finish.
 */
/** An activity goal that can't be played: its activity was retired by the building-games rework. */
export function stepUnavailable(step: QuestStep): boolean {
  const g = step.goal;
  if (g.type !== 'activity' || !g.target || g.target === '*') return false;
  return RETIRED.has(g.target);
}

function stateComplete(w: WorldState, step: QuestStep): boolean {
  const g = step.goal;
  const st = w.progress.stats;
  const need = g.count ?? 1;
  switch (g.type) {
    case 'netWorth':
      return netWorth(w).total >= (g.value ?? 0);
    case 'stat':
      return derivedStat(w, g.target ?? '') >= (g.value ?? 1);
    case 'jump':
      return (st['ev:jump'] ?? 0) >= need;
    case 'menu':
      return (st[`ev:menu:${g.target}`] ?? 0) >= need;
    case 'enter':
      return w.progress.seenBuildings.includes(g.target ?? '');
    case 'travel':
      return w.player.location === g.target || (st[`ev:travel:${g.target}`] ?? 0) >= 1;
    case 'talk':
      return (st[g.target ? `ev:talk:${g.target}` : 'ev:talk'] ?? 0) >= need;
    case 'activity': {
      const stars = g.value ?? 0;
      if (!g.target || g.target === '*') return Object.values(w.progress.activities).some((a) => a.plays > 0 && a.stars >= stars);
      const a = w.progress.activities[g.target] ?? w.progress.activities[PRO_TWIN.get(g.target) ?? ''];
      return !!a && a.plays > 0 && a.stars >= stars;
    }
    case 'event':
      return !g.value && (st[`ev:${g.target}`] ?? 0) >= need;
    default:
      return false;
  }
}

export function sayStep(w: WorldState, fx: Fx, step: QuestStep) {
  const lines = w.difficulty === 'entry' ? step.entrySay ?? step.say : step.proSay ?? step.say;
  for (const text of lines ?? []) fx.push({ type: 'narwhal', text, mood: 'talking' });
}

/** The story in order: the first four quests are the tutorial, then a city at a time with one short lesson after each of the first three. */
export const STORY: string[] = (() => {
  const out: string[] = [];
  for (let id: string | undefined = 'start-cafe'; id; id = QUEST_BY_ID.get(id)!.next?.find((n) => QUEST_BY_ID.get(n)?.onboarding)) out.push(id);
  return out;
})();
/** Still in the tutorial (the four quests before the story moves from city to city). */
export const inTutorial = (w: WorldState) => w.progress.quests.active.some((a) => a.id.startsWith('start-'));

/** The city each story quest used to open, before playing both of a city's sims did it. */
const OPENED: Record<string, LocationId> = { 'start-ride': 'new-york', 'start-portal': 'san-francisco', 'q4-sf': 'london', 'q9-london': 'hong-kong', 'q10-hk': 'singapore' };

/**
 * Saves from before version 4 had a 13-quest opening. Whatever they had finished counts, and they
 * carry on at the first story quest they have not done.
 */
export function migrateStory(w: WorldState) {
  const q = w.progress?.quests;
  if (!q) return;
  const done = new Set(q.completed);
  const at = (id: string) => q.active.find((a) => a.id === id)?.step ?? -1;
  const bank = at('q2-bank');
  const finished = (id: string) => void done.add(id);
  if (done.has('q11-sg')) STORY.forEach(finished);
  if (done.has('q1-welcome')) finished('start-cafe');
  if (done.has('q1b-portal')) finished('start-portal');
  if (bank >= 4) finished('start-bank');
  if (done.has('q2-bank') || done.has('q3-job') || at('q3-job') >= 0 || at('q3b-starter') >= 0 || done.has('q3b-starter') || done.has('q4-sf')) ['start-cafe', 'start-bank', 'start-ride', 'start-portal'].forEach(finished);
  const now = STORY.find((id) => !done.has(id));
  const was = q.active.find((a) => a.id === now);
  const step = now === 'start-cafe' ? (at('q1-welcome') > 0 ? 1 : 0) : now === 'start-bank' ? Math.max(0, Math.min(3, bank)) : 0;
  q.completed = [...done];
  q.active = q.active.filter((a) => QUEST_BY_ID.has(a.id) && !STORY.includes(a.id));
  if (now) q.active.unshift(was ?? { id: now, step, progress: 0 });
  for (const s of now ? QUEST_BY_ID.get(now)!.steps : []) if (s.goal.type === 'travel' && !w.progress.unlocked.includes(s.goal.target as LocationId)) w.progress.unlocked.push(s.goal.target as LocationId);
  // The cities now open in a different place in the story
  for (const id of done) if (OPENED[id] && !w.progress.unlocked.includes(OPENED[id])) w.progress.unlocked.push(OPENED[id]);
}

export function startQuest(w: WorldState, fx: Fx, id: string, silent = false) {
  const q = QUEST_BY_ID.get(id);
  if (!q) return;
  // Done already (a save from before the story was reordered): carry on with what comes after it
  if (w.progress.quests.completed.includes(id)) {
    if (q.onboarding) for (const n of q.next ?? []) startQuest(w, fx, n, silent);
    return;
  }
  if (w.progress.quests.active.some((a) => a.id === id)) return;
  w.progress.quests.active.push({ id, step: 0, progress: 0 });
  // The story never sends anyone to a closed city, whatever an older save had or hadn't played
  if (q.onboarding) for (const s of q.steps) if (s.goal.type === 'travel') unlockLocation(w, fx, s.goal.target as LocationId);
  // Skip straight past anything the player already did; otherwise introduce step 1.
  if (stateComplete(w, q.steps[0])) questsOnEvent(w, fx, { type: '__none' });
  else if (!silent && !q.epic) sayStep(w, fx, q.steps[0]);
}

/** Legendary quests run alongside the story from the start (once per world, per difficulty). */
export function startEpics(w: WorldState, fx: Fx) {
  for (const q of QUESTS) if (q.epic && (!q.difficulty || q.difficulty === w.difficulty)) startQuest(w, fx, q.id, true);
}

export function unlockLocation(w: WorldState, fx: Fx, loc: LocationId) {
  if (w.progress.unlocked.includes(loc)) return;
  w.progress.unlocked.push(loc);
  fx.push({ type: 'unlock', location: loc });
  fx.push({ type: 'toast', text: `${CITY_NAMES[loc]} is open! Its portal is in the park.`, icon: '🌀', tone: 'gold' });
}

/** Admin: finish the tutorial chain (or every story and side quest), with their rewards. */
export function finishQuestsForAdmin(w: WorldState, fx: Fx, all: boolean) {
  for (let guard = 0; guard < 200; guard++) {
    const a = w.progress.quests.active.find((x) => {
      const q = QUEST_BY_ID.get(x.id);
      return q && !q.epic && (all || q.onboarding);
    });
    if (!a) break;
    completeQuest(w, fx, QUEST_BY_ID.get(a.id)!);
  }
  for (const loc of CITY_ORDER) unlockLocation(w, fx, loc);
}

/** Playing both of a city's sims opens the next city. */
export function openCities(w: WorldState, fx: Fx) {
  for (const loc of citiesEarned(w)) unlockLocation(w, fx, loc);
}

function completeQuest(w: WorldState, fx: Fx, q: QuestDef) {
  w.progress.quests.active = w.progress.quests.active.filter((a) => a.id !== q.id);
  w.progress.quests.completed.push(q.id);
  fx.push({ type: 'questComplete', title: q.title });
  if (q.id === 'start-portal') fx.push({ type: 'track', name: 'tutorial_finished' });
  fx.push({ type: 'confetti' });
  const r = q.reward;
  if (r.cash) {
    w.finance.cash += r.cash;
    fx.push({ type: 'toast', text: `Quest reward: +$${r.cash}`, icon: '💵', tone: 'good' });
    fx.push({ type: 'sfx', name: 'cash' });
  }
  if (r.xp) grantXp(w, fx, r.xp);
  if (r.title && !w.progress.titles.includes(r.title)) {
    w.progress.titles.push(r.title);
    w.progress.activeTitle = r.title;
    fx.push({ type: 'toast', text: `New honor: ${r.title}`, icon: '🏅', tone: 'gold' });
  }
  if (r.item) {
    const it = outfits.items.find((i) => i.id === r.item);
    if (it && !w.assets.items.some((x) => x.itemId === it.id)) {
      w.assets.items.push({ uid: `reward_${it.id}`, itemId: it.id, value: 0, price: 0, boughtMonth: w.time.month });
      fx.push({ type: 'toast', text: `Reward: ${it.name}!`, icon: it.icon, tone: 'gold' });
    }
  }
  for (const n of q.next ?? []) {
    // Side quests join the Career app quietly; only the story speaks up
    const side = q.onboarding && !QUEST_BY_ID.get(n)?.onboarding;
    if (side && !w.progress.quests.completed.includes(n)) fx.push({ type: 'toast', text: `New side quest: ${QUEST_BY_ID.get(n)?.title}. It is in Career on your FinPhone.`, icon: QUEST_BY_ID.get(n)?.icon ?? '📜', tone: 'gold' });
    startQuest(w, fx, n, side);
  }
}

const BIG_GOALS = new Set<QuestStep['goal']['type']>(['enter', 'activity', 'travel']);

/** Feed an event to all active quests. Returns true if anything advanced. */
export function questsOnEvent(w: WorldState, fx: Fx, ev: GameEvent): boolean {
  let changed = false;
  // Copy: completing a quest can start new ones.
  for (const a of [...w.progress.quests.active]) {
    const q = QUEST_BY_ID.get(a.id);
    if (!q) continue;
    // Doing something big from later in a tutorial quest moves it on, so a small step skipped
    // along the way (a jump, say) can't hold back everything after it
    if (q.onboarding) {
      const ahead = q.steps.findIndex(
        (s, i) => i > a.step && BIG_GOALS.has(s.goal.type) && stepTarget(s) === 1 && stepProgress(w, s, ev) > 0 && !q.steps.slice(a.step, i).some((x) => x.mustDo),
      );
      if (ahead > a.step) {
        for (const s of q.steps.slice(a.step, ahead)) {
          if (s.reward?.cash) w.finance.cash += s.reward.cash;
          if (s.reward?.xp) grantXp(w, fx, s.reward.xp);
        }
        a.step = ahead;
        a.progress = 0;
      }
    }
    let guard = 0;
    while (guard++ < 30) {
      const step = q.steps[a.step];
      if (!step) break;
      // A step whose activity isn't playable yet (its city's new game is still being built)
      // is passed over quietly, without its reward, so the quest never gets stuck
      if (stepUnavailable(step)) {
        a.step++;
        a.progress = 0;
        changed = true;
        if (a.step >= q.steps.length) {
          completeQuest(w, fx, q);
          break;
        }
        continue;
      }
      const inc = stepProgress(w, step, ev);
      let done = false;
      if (inc > 0) {
        a.progress += inc;
        changed = true;
        done = a.progress >= stepTarget(step);
      }
      if (!done && stateComplete(w, step)) done = true;
      if (!done) break;
      // Step complete
      if (step.reward?.cash) {
        w.finance.cash += step.reward.cash;
        fx.push({ type: 'toast', text: `Bonus: +$${step.reward.cash}`, icon: '💵', tone: 'good' });
      }
      if (step.reward?.xp) grantXp(w, fx, step.reward.xp);
      fx.push({ type: 'sfx', name: 'star' });
      a.step++;
      a.progress = 0;
      changed = true;
      if (a.step >= q.steps.length) {
        completeQuest(w, fx, q);
        break;
      }
      // The next step only advances on a *new* event, unless it was already done earlier,
      // in which case we skip it without Narwhal announcing it.
      ev = { type: '__none' };
      if (q.epic) fx.push({ type: 'toast', text: `${q.title}: milestone reached!`, icon: q.icon, tone: 'gold' });
      else if (!stateComplete(w, q.steps[a.step])) sayStep(w, fx, q.steps[a.step]);
    }
  }
  return changed;
}

export function currentStep(w: WorldState): { quest: QuestDef; step: QuestStep; index: number; progress: number } | null {
  // Onboarding first, then side quests
  const sorted = [...w.progress.quests.active].sort((a, b) => Number(!!QUEST_BY_ID.get(b.id)?.onboarding) - Number(!!QUEST_BY_ID.get(a.id)?.onboarding));
  for (const a of sorted) {
    const q = QUEST_BY_ID.get(a.id);
    if (q?.epic) continue;
    if (q && q.steps[a.step]) return { quest: q, step: q.steps[a.step], index: a.step, progress: a.progress };
  }
  return null;
}
