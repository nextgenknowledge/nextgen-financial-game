/**
 * Fantasy Stock League (Investment Club): draft five companies like a fantasy sports team, then a
 * twelve-week season fast-forwards. Scandals are injuries, sector slumps hit whole groups, and the
 * club's Index team (which owns every company for a tiny fee) is in the league too. At the trade
 * deadline you hold or swap your falling star. Pure model (tests/sims/fantasyLeague.test.ts); the
 * screen is src/activities/kinds/games/FantasyLeague.tsx.
 */
import type { Rng } from '../rng';
import type { Difficulty } from '../types';

export const PICKS = 5;
export const WEEKS = 12;
export const WEEK_SECONDS = 9;
export const PICK_SECONDS = 6;
export const DEADLINE_WEEK = 7;
export const SWAP_FEE = 25;
/** Entry plays a shorter season. */
export const EASY_WEEKS = 8;
export const EASY_DEADLINE = 5;
/** Advanced: name a captain and this share of your money rides on that one company. */
export const CAPTAIN_SHARE = 0.4;
export const START_MONEY = 10_000;
export const INDEX_FEE_WEEK = 0.0005 / 52;

export type Sector = 'tech' | 'energy' | 'retail' | 'health';
export const SECTORS: Record<Sector, { name: string; icon: string }> = {
  tech: { name: 'Tech', icon: '💻' },
  energy: { name: 'Energy', icon: '⚡' },
  retail: { name: 'Shops', icon: '🛍️' },
  health: { name: 'Health', icon: '🩺' },
};

const NAMES: [string, Sector][] = [
  ['Quanta Chips', 'tech'], ['Pixelforge', 'tech'], ['Nimbus Cloud', 'tech'], ['ByteBazaar', 'tech'], ['Orbit Games', 'tech'],
  ['Sunridge Solar', 'energy'], ['Gale Turbines', 'energy'], ['Deepwell Oil', 'energy'], ['Volt Grid', 'energy'], ['Tidewater Power', 'energy'],
  ['Corner Grocer', 'retail'], ['Threadline', 'retail'], ['Hearth Home', 'retail'], ['Sprout Snacks', 'retail'], ['Kickstep Shoes', 'retail'],
  ['Mendwell Labs', 'health'], ['Clearsight Optics', 'health'], ['Pulse Clinics', 'health'], ['Bloom Pharma', 'health'], ['Steady Dental', 'health'],
];

export interface Company {
  id: number;
  name: string;
  sector: Sector;
  /** Last year's return, shown at the draft (hot stocks tend to cool off). */
  lastYear: number;
  price: number;
  week: number;
  injured: number;
}

export type TeamId = 'you' | 'hype' | 'tech' | 'index';
export interface Team {
  id: TeamId;
  name: string;
  /** Shares held per company id. */
  holdings: Record<number, number>;
  cash: number;
  fees: number;
  swaps: number;
}

export interface LeagueState {
  weeks: number;
  deadline: number;
  captain: number | null;
  companies: Company[];
  teams: Team[];
  /** Draft order of remaining picks. */
  order: TeamId[];
  week: number;
  slumps: { sector: Sector; week: number }[];
  scandals: { id: number; week: number }[];
  log: string[];
}

export function newLeague(rng: Rng, level?: Difficulty): LeagueState {
  const companies = NAMES.map(([name, sector], id) => ({ id, name, sector, lastYear: Math.round((rng.normal() * 0.28 + 0.08) * 100) / 100, price: 100, week: 0, injured: 0 }));
  const teams: Team[] = [
    { id: 'you', name: 'Your team', holdings: {}, cash: START_MONEY, fees: 0, swaps: 0 },
    { id: 'hype', name: 'Hype Hunters', holdings: {}, cash: START_MONEY, fees: 0, swaps: 0 },
    { id: 'tech', name: 'Tech Bros', holdings: {}, cash: START_MONEY, fees: 0, swaps: 0 },
    { id: 'index', name: 'Index Club', holdings: {}, cash: 0, fees: 0, swaps: 0 },
  ];
  for (const c of companies) teams[3].holdings[c.id] = START_MONEY / companies.length / c.price;
  const order: TeamId[] = [];
  for (let r = 0; r < PICKS; r++) order.push(...((r % 2 ? ['tech', 'hype', 'you'] : ['you', 'hype', 'tech']) as TeamId[]));
  const easy = level === 'entry';
  return { weeks: easy ? EASY_WEEKS : WEEKS, deadline: easy ? EASY_DEADLINE : DEADLINE_WEEK, captain: null, companies, teams, order, week: 0, slumps: [], scandals: [], log: [] };
}

export const team = (s: LeagueState, id: TeamId) => s.teams.find((t) => t.id === id)!;
export const owner = (s: LeagueState, cid: number): TeamId | null => (s.teams.find((t) => t.id !== 'index' && t.holdings[cid] !== undefined)?.id ?? null);
export const roster = (s: LeagueState, id: TeamId) => s.companies.filter((c) => team(s, id).holdings[c.id] !== undefined);
export const freeAgents = (s: LeagueState) => s.companies.filter((c) => owner(s, c.id) === null);

/** Draft a company (a fifth of your money goes into it). */
export function draft(s: LeagueState, id: TeamId, cid: number): boolean {
  if (s.order[0] !== id || owner(s, cid) !== null) return false;
  const t = team(s, id);
  const spend = START_MONEY / PICKS;
  t.holdings[cid] = spend / s.companies[cid].price;
  t.cash -= spend;
  s.order.shift();
  return true;
}

/** Before the season: put 40% of the team's money in one company and split the rest. */
export function nameCaptain(s: LeagueState, cid: number) {
  const t = team(s, 'you');
  if (t.holdings[cid] === undefined || s.week > 0) return;
  const total = value(s, 'you') - t.cash;
  const ids = Object.keys(t.holdings).map(Number);
  for (const id of ids) t.holdings[id] = (total * (id === cid ? CAPTAIN_SHARE : (1 - CAPTAIN_SHARE) / (ids.length - 1))) / s.companies[id].price;
  s.captain = cid;
}

/** What a computer manager drafts: the hype team chases last year's winners, the tech team loves tech. */
export function botPick(s: LeagueState, id: TeamId, rng: Rng): number {
  const free = freeAgents(s);
  if (id === 'hype') return free.sort((a, b) => b.lastYear - a.lastYear)[0].id;
  const tech = free.filter((c) => c.sector === 'tech');
  return (tech.length ? tech.sort((a, b) => b.lastYear - a.lastYear)[0] : rng.pick(free)).id;
}

/** Your pick if the clock runs out: the best of last year still free. */
export const autoPick = (s: LeagueState) => freeAgents(s).sort((a, b) => b.lastYear - a.lastYear)[0].id;

export function value(s: LeagueState, id: TeamId): number {
  const t = team(s, id);
  return t.cash + Object.entries(t.holdings).reduce((v, [cid, sh]) => v + sh * s.companies[+cid].price, 0);
}

/** Swap one of your companies for a free agent (sell, pay the fee, buy). */
export function swap(s: LeagueState, id: TeamId, out: number, inn: number): boolean {
  const t = team(s, id);
  if (t.holdings[out] === undefined || owner(s, inn) !== null) return false;
  const cash = t.holdings[out] * s.companies[out].price - SWAP_FEE;
  delete t.holdings[out];
  t.holdings[inn] = cash / s.companies[inn].price;
  t.fees += SWAP_FEE;
  t.swaps++;
  return true;
}

export type WeekNews = { kind: 'slump'; sector: Sector; hit: number } | { kind: 'scandal'; id: number } | { kind: 'boom'; sector: Sector };

/** A week of the season. */
export function playWeek(s: LeagueState, rng: Rng): WeekNews[] {
  const news: WeekNews[] = [];
  const mkt = 0.0125 + 0.015 * rng.normal();
  const sec: Record<Sector, number> = { tech: 0, energy: 0, retail: 0, health: 0 };
  for (const k of Object.keys(sec) as Sector[]) sec[k] = 0.02 * rng.normal();
  // Lingering slumps
  for (const sl of s.slumps) if (s.week - sl.week > 0 && s.week - sl.week <= 2) sec[sl.sector] -= 0.025;
  if (rng.chance(0.3)) {
    const sector = rng.pick(Object.keys(SECTORS) as Sector[]);
    sec[sector] -= 0.09;
    s.slumps.push({ sector, week: s.week });
    news.push({ kind: 'slump', sector, hit: -0.09 });
  } else if (rng.chance(0.2)) {
    const sector = rng.pick(Object.keys(SECTORS) as Sector[]);
    sec[sector] += 0.06;
    news.push({ kind: 'boom', sector });
  }
  let scandal = -1;
  if (rng.chance(0.3)) {
    scandal = rng.int(0, s.companies.length - 1);
    s.scandals.push({ id: scandal, week: s.week });
    news.push({ kind: 'scandal', id: scandal });
  }
  for (const c of s.companies) {
    // Last year's hot stocks cool off a little on average, and swing more
    const idio = 0.002 - c.lastYear * 0.02 + 0.03 * (1 + Math.abs(c.lastYear)) * rng.normal();
    let r = mkt + sec[c.sector] + idio;
    if (c.id === scandal) (r -= 0.25), (c.injured = 3);
    else if (c.injured > 0) c.injured--;
    c.week = r;
    c.price = Math.max(1, c.price * (1 + r));
  }
  const idx = team(s, 'index');
  for (const k of Object.keys(idx.holdings)) idx.holdings[+k] *= 1 - INDEX_FEE_WEEK;
  // The computer teams chase: the hype team swaps its worst for the hottest free agent now and then
  if (rng.chance(0.35)) {
    const worst = roster(s, 'hype').sort((a, b) => a.week - b.week)[0];
    const hot = freeAgents(s).sort((a, b) => b.week - a.week)[0];
    if (worst && hot) swap(s, 'hype', worst.id, hot.id);
  }
  s.week++;
  return news;
}

export const ret = (s: LeagueState, id: TeamId) => value(s, id) / START_MONEY - 1;

export function standings(s: LeagueState): Team[] {
  return [...s.teams].sort((a, b) => value(s, b.id) - value(s, a.id));
}

export function sectorsHeld(s: LeagueState, id: TeamId): Record<Sector, number> {
  const out: Record<Sector, number> = { tech: 0, energy: 0, retail: 0, health: 0 };
  for (const c of roster(s, id)) out[c.sector]++;
  return out;
}

/** 0..100: matching the Index Club is about 60; beating it, finishing first and spreading across sectors score more. */
export function leagueScore(s: LeagueState): number {
  const diff = ret(s, 'you') - ret(s, 'index');
  const place = standings(s).findIndex((t) => t.id === 'you');
  const sectors = Object.values(sectorsHeld(s, 'you')).filter(Boolean).length;
  return Math.round(Math.max(0, Math.min(100, 55 + diff * 300 + (3 - place) * 5 + (sectors - 3) * 5)));
}

export function lossCause(s: LeagueState): string | undefined {
  if (leagueScore(s) >= 45) return undefined;
  const held = sectorsHeld(s, 'you');
  const top = (Object.keys(held) as Sector[]).sort((a, b) => held[b] - held[a])[0];
  const slumped = s.slumps.filter((x) => x.sector === top).length;
  if (held[top] >= 3 && slumped) return `${held[top]} of your 5 companies were in ${SECTORS[top].name}, and ${SECTORS[top].name} slumped ${slumped > 1 ? `${slumped} times` : 'mid-season'}. One sector's bad news hit most of your team at once.`;
  if (s.captain !== null && s.companies[s.captain].price < 90) return `Your captain, ${s.companies[s.captain].name}, held ${CAPTAIN_SHARE * 100}% of your money and fell ${Math.round(100 - s.companies[s.captain].price)}%. The bigger one position is, the more its bad news becomes yours.`;
  const t = team(s, 'you');
  if (t.swaps >= 4) return `${t.swaps} swaps cost $${t.fees.toLocaleString('en-US')} in fees, and chasing last week's winners sold low and bought high.`;
  return `Your five picks trailed the Index Club by ${Math.round((ret(s, 'index') - ret(s, 'you')) * 100)} points. Picking winners is hard; owning everything isn't.`;
}

export function takeaway(s: LeagueState): string {
  const pct = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
  const held = sectorsHeld(s, 'you');
  const n = (Object.keys(held) as Sector[]).filter((k) => held[k] > 0).length;
  return `The Index Club owned all 20 companies for a 0.05% fee and finished ${pct(ret(s, 'index'))}; your 5-company team spread across ${n} of 4 sectors finished ${pct(ret(s, 'you'))}. Owning many companies in many sectors means no single scandal or slump can sink you.`;
}
