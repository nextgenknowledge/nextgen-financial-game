/**
 * The one overall goal: a title from Intern to Fin City Tycoon. Every star and every promotion in the
 * twelve city sims is a career point (up to 6 a sim), and titles open the bigger homes and rides
 * (`unlockTitle` in src/data/shop). Points only ever go up, so nothing is stored for it.
 */
import type { WorldState } from '../types';
import { ALL_JOBS, career, playedJob, servedAt } from '../cityJobs';
import { VEHICLES } from '../sim/vehicleCatalog';
import property from '@/data/shop/property.json';

export const TITLES = [
  { name: 'Intern', at: 0 },
  { name: 'Analyst', at: 3 },
  { name: 'Associate', at: 8 },
  { name: 'Manager', at: 15 },
  { name: 'Director', at: 25 },
  { name: 'Partner', at: 38 },
  { name: 'Fin City Tycoon', at: 54 },
] as const;

/** Points from one sim: its best stars, plus one for each promotion. */
export const simPoints = (w: WorldState, id: string) => (playedJob(w, id) ? Math.min(3, w.progress.activities[id]?.stars ?? 0) + career(id, servedAt(w, id)).index : 0);
export const careerPoints = (w: WorldState) => ALL_JOBS.reduce((n, j) => n + simPoints(w, j.id), 0);

export function titleOf(w: WorldState) {
  const points = careerPoints(w);
  const index = TITLES.findLastIndex((t) => points >= t.at);
  return { points, index, name: TITLES[index].name as string, at: TITLES[index].at as number, next: TITLES[index + 1] as (typeof TITLES)[number] | undefined };
}

interface Lockable {
  unlockTitle?: number;
  unlockLevel?: number;
}
/** The title needed to buy this, or null if it is open. Saves from before titles keep whatever their level had opened. */
export function titleNeeded(w: WorldState, item: Lockable): string | null {
  const need = item.unlockTitle ?? 0;
  if (!need || titleOf(w).index >= need) return null;
  if (w.progress.flags.earlyShopper && w.progress.level >= (item.unlockLevel ?? 0)) return null;
  return TITLES[need].name;
}

/** The homes and rides a title opens. */
export function opensAt(index: number): string[] {
  const all: ({ name: string } & Lockable)[] = [...property.houses, ...VEHICLES];
  const condos = (property.condos as Lockable[]).some((c) => c.unlockTitle === index) ? ['City apartments'] : [];
  return [...condos, ...all.filter((x) => x.unlockTitle === index).map((x) => x.name)];
}
