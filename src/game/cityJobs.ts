/**
 * The finance sims, one main event per city plus the second sims (SECOND_JOBS), for everything that points to them: the marquee where you
 * arrive, the building they run in and the career ladder. Each is only open in its own city.
 */
import { DESK_RANKS } from './sims/earningsDesk';
import { DOCK_RANKS } from './sims/tradeDocks';
import { AUCTION_RANKS } from './sims/auctionRoom';
import { LOAN_RANKS } from './sims/loanDesk';
import { BAND_RANKS } from './sims/policyBand';
import { OFFER_RANKS } from './sims/startupOffer';
import { TAP_RANKS } from './sims/tapPay';
import { GILT_RANKS } from './sims/giltDesk';
import { IPO_RANKS } from './sims/ipoBell';
import { CAFE_RANKS } from './sims/cafeCash';
import { STORM_RANKS } from './sims/stormDesk';
import { FUND_RANKS } from './sims/ventureFund';
import { ACTIVITY_BY_ID } from './activities';
import type { LocationId, WorldState } from './types';

export interface CityJob {
  id: string;
  city: LocationId;
  building: string;
  /** What you do, in a few words. */
  pitch: string;
  /** What the career counts. */
  unit: 'deals' | 'wins' | 'calls' | 'loans' | 'seasons' | 'winners' | 'choices' | 'openings' | 'meetings' | 'shifts' | 'rightCalls' | 'steady';
  /** The skills in it, in a few words. */
  length: string;
  /** Where the marquee stands if nowhere in front of the arrival spot is clear (src/world/mainEvent.ts). */
  board: { x: number; z: number; rot: number };
}

export const CITY_JOBS: CityJob[] = [
  { id: 'loan-desk', city: 'park', building: 'bank', pitch: 'Meet borrowers, check their story, set the rate.', unit: 'loans', length: 'Papers, risk, rates', board: { x: -2.9, z: 28.5, rot: 0.2 } },
  { id: 'earnings-desk', city: 'new-york', building: 'ny-exchange', pitch: 'Run a $10M book through earnings season.', unit: 'wins', length: 'Long, short, options', board: { x: -3.6, z: -5.4, rot: 0.35 } },
  { id: 'auction-room', city: 'london', building: 'auction-house', pitch: 'Value companies and buy them at auction.', unit: 'calls', length: 'Checks, bids, buyouts', board: { x: -3.6, z: 5.4, rot: 0.35 } },
  { id: 'trade-docks', city: 'hong-kong', building: 'harbor-trading', pitch: 'Pay for ships full of cargo, and pick who pays you back.', unit: 'deals', length: 'Credit, cargo, currencies', board: { x: -3.6, z: 2.4, rot: 0.35 } },
  { id: 'seed-street', city: 'san-francisco', building: 'tech-campus', pitch: 'Back startups before anyone knows who wins.', unit: 'winners', length: 'Pitches, rounds, exits', board: { x: 3.6, z: 4.4, rot: -0.35 } },
  { id: 'storm-desk', city: 'singapore', building: 'storm-center', pitch: 'Insure island ports, then watch the typhoons come.', unit: 'seasons', length: 'Quotes, cover, storms', board: { x: -3.8, z: 4.4, rot: 0.4 } },
];
/** Each city's other sim, in a building of its own. It has a career too. The big street sign leads with the main event; everything else shows both. */
export const SECOND_JOBS: CityJob[] = [
  { id: 'corner-cafe-cash', city: 'park', building: 'corner-cafe', pitch: 'Keep a busy café from running out of cash.', unit: 'choices', length: 'Bills, loans, late payers', board: { x: -2.9, z: 28.5, rot: 0.2 } },
  { id: 'policy-band', city: 'singapore', building: 'currency-house', pitch: 'Fly the dollar between the lines and beat the speculators.', unit: 'steady', length: 'Three years at the central bank', board: { x: -3.6, z: -5.4, rot: 0.35 } },
  { id: 'startup-offer', city: 'san-francisco', building: 'equity-bakery', pitch: 'Pick a job, earn your slice, know when to go.', unit: 'rightCalls', length: 'Three startup jobs', board: { x: -3.6, z: -5.4, rot: 0.35 } },
  { id: 'tap-pay', city: 'hong-kong', building: 'harbour-station', pitch: 'Run the card gates: stop thieves, keep the queue moving.', unit: 'shifts', length: 'Three busy shifts', board: { x: -3.6, z: -5.4, rot: 0.35 } },
  { id: 'gilt-desk', city: 'london', building: 'gilt-house', pitch: 'Trade bonds and keep the beam level when rates move.', unit: 'meetings', length: 'Three Bank meetings', board: { x: -3.6, z: -5.4, rot: 0.35 } },
  { id: 'ipo-bell', city: 'new-york', building: 'ny-listing-hall', pitch: 'Price a company, ring the bell, watch day one.', unit: 'openings', length: 'Orders, prices, day one', board: { x: -3.6, z: -5.4, rot: 0.35 } },
];
export const JOB_BY_ID = new Map([...CITY_JOBS, ...SECOND_JOBS].map((j) => [j.id, j]));
export const jobIn = (city: LocationId) => CITY_JOBS.find((j) => j.city === city)!;
/** A city's two sims, main event first. */
export const jobsIn = (city: LocationId) => [...CITY_JOBS, ...SECOND_JOBS].filter((j) => j.city === city);
export const ALL_JOBS: CityJob[] = CITY_JOBS.flatMap((j) => jobsIn(j.city));
export const isMain = (id: string) => CITY_JOBS.some((j) => j.id === id);
/** The cities in the order they open: playing both sims in one opens the next. */
export const CITY_ORDER: LocationId[] = ['park', 'new-york', 'san-francisco', 'london', 'hong-kong', 'singapore'];
const cityOpen = (w: WorldState, city: LocationId) => city === 'park' || w.progress.unlocked.includes(city);
/** Cities that should be open by now but are not yet, in order. */
export function citiesEarned(w: WorldState): LocationId[] {
  return CITY_ORDER.filter((c, i) => i > 0 && !cityOpen(w, c) && jobsIn(CITY_ORDER[i - 1]).every((j) => playedJob(w, j.id)));
}
/** The city after this one, if it is still closed, and the sims left to play here to open it. */
export function opensNext(w: WorldState, city: LocationId): { city: LocationId; left: CityJob[] } | null {
  const next = CITY_ORDER[CITY_ORDER.indexOf(city) + 1];
  return next && !cityOpen(w, next) ? { city: next, left: jobsIn(city).filter((j) => !playedJob(w, j.id)) } : null;
}
export const CITY_NAMES: Record<LocationId, string> = { park: 'Fin-City Park', 'new-york': 'New York', 'san-francisco': 'San Francisco', london: 'London', 'hong-kong': 'Hong Kong', singapore: 'Singapore' };
/** How to open a closed city, as a sentence. */
export function howToOpen(w: WorldState, city: LocationId): string {
  const before = openedBy(city);
  if (!cityOpen(w, before)) return `Cities open one at a time. ${CITY_NAMES[city]} comes after ${CITY_NAMES[before]}.`;
  const left = jobsIn(before).filter((j) => !playedJob(w, j.id)).map((j) => jobName(j.id));
  return `Play ${left.join(' and ')} in ${before === 'park' ? 'the park' : CITY_NAMES[before]} to open ${CITY_NAMES[city]}.`;
}
/** Which city's sims open this one. */
export const openedBy = (city: LocationId) => CITY_ORDER[Math.max(0, CITY_ORDER.indexOf(city) - 1)];
/** The other sim in the same city. */
export const partner = (id: string) => ALL_JOBS.find((j) => j.id !== id && j.city === JOB_BY_ID.get(id)?.city);
export const playedJob = (w: WorldState | null | undefined, id: string) => (w?.progress.activities[id]?.plays ?? 0) > 0;
/** The sim to put first in a city: the one not played yet, or the main event. */
export const leadJob = (w: WorldState | null | undefined, city: LocationId) => jobsIn(city).find((j) => !playedJob(w, j.id)) ?? jobIn(city);
/** A real picture of the sim being played (public/sims). */
export const simPicture = (id: string) => `/sims/${id}.webp`;
export const jobName = (id: string) => ACTIVITY_BY_ID.get(id)?.name ?? id;

/** Stat that counts a sim's good results over every run. */
export const servedKey = (id: string) => `served:${id}`;

const RANKS: Record<string, { name: string; news: string; at: number }[]> = { 'policy-band': BAND_RANKS, 'startup-offer': OFFER_RANKS, 'tap-pay': TAP_RANKS, 'gilt-desk': GILT_RANKS, 'ipo-bell': IPO_RANKS, 'corner-cafe-cash': CAFE_RANKS, 'trade-docks': DOCK_RANKS, 'earnings-desk': DESK_RANKS, 'auction-room': AUCTION_RANKS, 'loan-desk': LOAN_RANKS, 'storm-desk': STORM_RANKS, 'seed-street': FUND_RANKS };
/** What the career bar counts, spelled out. */
export const UNIT = { deals: 'sound deals', wins: 'winning days', calls: 'good calls', loans: 'sound decisions', seasons: 'profitable seasons', winners: 'winners backed', choices: 'sound decisions', openings: 'fair openings', meetings: 'level meetings', shifts: 'smooth shifts', rightCalls: 'right calls', steady: 'steady years' } as const;

/** A personal best, in what the sim counts. */
export function bestText(id: string, best: number): string {
  switch (JOB_BY_ID.get(id)?.unit) {
    case 'deals':
    case 'wins':
      return `+$${best}k`;
    case 'steady':
      return `$${best}B kept in reserve`;
    case 'rightCalls':
      return `$${best >= 1000 ? `${(best / 1000).toFixed(2)}M` : `${best}k`} earned`;
    case 'shifts':
      return `$${best.toLocaleString('en-US')} profit`;
    case 'meetings':
      return best >= 1000 ? `£${(best / 1000).toFixed(1)}M profit` : `£${best}k profit`;
    case 'openings':
      return `$${best}M in fees`;
    case 'choices':
      return `$${best.toLocaleString('en-US')}`;
    case 'winners':
      return `${best}x`;
    case 'seasons':
      return `+$${best}M`;
    case 'loans':
      return `$${best}k`;
    default:
      return `+£${best}M`;
  }
}

/** Where a player stands on a job's ladder. */
export function career(id: string, served: number) {
  const ranks = RANKS[id];
  const index = ranks.findLastIndex((k) => served >= k.at);
  return { ranks, index, rank: ranks[index], next: ranks[index + 1] as (typeof ranks)[number] | undefined };
}
export const servedAt = (w: WorldState | null | undefined, id: string) => w?.progress.stats[servedKey(id)] ?? 0;
