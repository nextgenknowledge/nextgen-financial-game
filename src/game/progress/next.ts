/**
 * The one thing to do next, shown on Narwhal's Next card and followed by the gold line on the
 * ground (src/ui/goal.ts). The story quests come first, because they open the cities. Between and
 * after them the guide follows the city's career (src/game/careers.ts): play its main event, then its
 * second sim, use any edge you hold, and once you have a rank here, try the next city. After that,
 * earn edges in the building games and take them back. Side quests come last.
 */
import type { LocationId, WorldState } from '../types';
import type { QuestDef, QuestStep } from '../content';
import { currentStep } from './quests';
import { ALL_JOBS, CITY_JOBS, JOB_BY_ID, career, isMain, jobIn, jobName, jobsIn, playedJob as played, servedAt } from '../cityJobs';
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
const open = (w: WorldState, city: LocationId) => city === 'park' || w.progress.unlocked.includes(city);

/** The career step for where the player is, or null when the city has no sim. */
export function careerStep(w: WorldState, here: LocationId, cityName: (c: LocationId) => string): CareerStep | null {
  const job = CITY_JOBS.find((j) => j.city === here) ?? jobIn('park');
  const sim = job.id;
  const second = jobsIn(job.city).find((j) => j.id !== sim)!;
  const at = (activity: string, text: string, say: string, of = sim): CareerStep => ({ title: `Your ${name(of).replace(/^the /, '')} career`, text, say, activity, city: job.city });
  if (!played(w, sim)) return at(sim, `Play ${name(sim)}, ${cityName(job.city)}'s main event`, `${cityName(job.city)}'s big lit sign is its main event: ${name(sim)}. Follow the gold line to it and press Play.`);
  if (!played(w, second.id)) return at(second.id, `Play ${name(second.id)}, ${cityName(job.city)}'s other big sim`, `${cityName(job.city)} has two sims, and you have not tried ${name(second.id)} yet. ${second.pitch} Follow the gold line to its door.`, second.id);
  for (const s of [sim, second.id]) {
    const held = edgesFor(w, s);
    if (held.length) return at(s, `Back to ${name(s)}: your ${held.length > 1 ? 'edges are' : 'edge is'} ready`, `You hold ${held.map((e) => e.name).join(' and ')}. It makes your next run of ${name(s)} easier, so go and use it.`, s);
  }
  // A rank in this city's sim: time to see the next one
  if ([sim, second.id].some((s) => career(s, servedAt(w, s)).index >= 1)) {
    const elsewhere = [...CITY_JOBS, ...ALL_JOBS].filter((j) => j.city !== job.city && open(w, j.city));
    const other = elsewhere.find((j) => !played(w, j.id));
    if (other) return { title: isMain(other.id) ? 'A new city' : 'A new sim', text: `Go to ${cityName(other.city)} and play ${name(other.id)}`, say: `You have made a good start here. ${JOB_BY_ID.get(other.id)!.pitch} That is ${name(other.id)}, in ${cityName(other.city)}. The gold line leads to the portal.`, activity: other.id, city: other.city };
  }
  const edge = EDGES.find((e) => (e.sim === sim || e.sim === second.id) && !hasEdge(w, e.id) && ACTIVITY_BY_ID.has(e.from));
  if (!edge) return null;
  return at(edge.from, `Earn an edge: ${edge.earn.charAt(0).toLowerCase()}${edge.earn.slice(1)}`, `${edge.earn} to earn ${edge.name} for ${name(edge.sim)}. ${edge.does} The building has a diamond over its door.`, edge.sim);
}

/** The step the Next card shows and the gold line follows. */
export function nextStep(w: WorldState, here: LocationId, cityName: (c: LocationId) => string): NextStep | null {
  const cs = currentStep(w);
  if (cs?.quest.onboarding) return { kind: 'quest', ...cs };
  const c = careerStep(w, here, cityName);
  if (c) return { kind: 'career', ...c, step: { id: `career:${c.activity}`, text: c.text, goal: { type: 'activity', target: c.activity }, say: [c.say] } };
  return cs ? { kind: 'quest', ...cs } : null;
}
