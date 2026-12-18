/**
 * The one thing to do next, shown on Narwhal's Next card and followed by the gold line on the
 * ground (src/ui/goal.ts). The story quests come first, because they open the cities. Between and
 * after them the guide follows the city's career (src/game/careers.ts): play the sim, earn an edge
 * in one of its two building games, take it back to the sim, and once you have a rank there, try
 * the next city. Side quests come last.
 */
import type { LocationId, WorldState } from '../types';
import type { QuestDef, QuestStep } from '../content';
import { currentStep } from './quests';
import { CITY_JOBS, career, jobIn, jobName, servedAt } from '../cityJobs';
import { EDGES, edgesFor, hasEdge } from '../careers';
import { ACTIVITY_BY_ID } from '../activities';

export interface CareerStep {
  /** Card heading, e.g. "Your Loan Desk career". */
  title: string;
  /** What to do, in a few words. */
  text: string;
  /** What Narwhal says when you tap the card. */
  say: string;
  /** The activity to go and play, in `city`. */
  activity: string;
  city: LocationId;
}

export type NextStep =
  | { kind: 'quest'; quest: QuestDef; step: QuestStep; index: number; progress: number }
  | ({ kind: 'career'; step: QuestStep } & CareerStep);

/** A sim's name inside a sentence: "the Loan Desk", "Seed Street". */
const name = (id: string) => jobName(id).replace(/^The /, 'the ');
const played = (w: WorldState, id: string) => (w.progress.activities[id]?.plays ?? 0) > 0;
const open = (w: WorldState, city: LocationId) => city === 'park' || w.progress.unlocked.includes(city);

/** The career step for where the player is, or null when the city has no sim. */
export function careerStep(w: WorldState, here: LocationId, cityName: (c: LocationId) => string): CareerStep | null {
  const job = CITY_JOBS.find((j) => j.city === here) ?? jobIn('park');
  const sim = job.id;
  const title = `Your ${name(sim).replace(/^the /, '')} career`;
  const at = (activity: string, text: string, say: string): CareerStep => ({ title, text, say, activity, city: job.city });
  if (!played(w, sim)) return at(sim, `Play ${name(sim)}, ${cityName(job.city)}'s main event`, `${cityName(job.city)}'s big lit sign is its main event: ${name(sim)}. Follow the gold line to it and press Play.`);
  const held = edgesFor(w, sim);
  if (held.length) return at(sim, `Back to ${name(sim)}: your ${held.length > 1 ? 'edges are' : 'edge is'} ready`, `You hold ${held.map((e) => e.name).join(' and ')}. It makes your next season of ${name(sim)} easier, so go and use it.`);
  // A rank in this city's sim: time to see the next one
  if (career(sim, servedAt(w, sim)).index >= 1) {
    const other = CITY_JOBS.find((j) => j.city !== here && open(w, j.city) && !played(w, j.id));
    if (other) return { title: 'A new city', text: `Go to ${cityName(other.city)} and play ${name(other.id)}`, say: `You have a rank on ${name(sim)}. ${cityName(other.city)} has a career of its own, starting with ${name(other.id)}. The gold line leads to the portal.`, activity: other.id, city: other.city };
  }
  const edge = EDGES.find((e) => e.sim === sim && !hasEdge(w, e.id) && ACTIVITY_BY_ID.has(e.from));
  if (!edge) return null;
  return at(edge.from, `Earn an edge: ${edge.earn.charAt(0).toLowerCase()}${edge.earn.slice(1)}`, `${edge.earn} to earn ${edge.name} for ${name(sim)}. ${edge.does} The building with the gold diamond over its door is the one.`);
}

/** The step the Next card shows and the gold line follows. */
export function nextStep(w: WorldState, here: LocationId, cityName: (c: LocationId) => string): NextStep | null {
  const cs = currentStep(w);
  if (cs?.quest.onboarding) return { kind: 'quest', ...cs };
  const c = careerStep(w, here, cityName);
  if (c) return { kind: 'career', ...c, step: { id: `career:${c.activity}`, text: c.text, goal: { type: 'activity', target: c.activity }, say: [c.say] } };
  return cs ? { kind: 'quest', ...cs } : null;
}
