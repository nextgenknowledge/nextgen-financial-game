/**
 * Leaderboard rules shared by the game and its tests. Once a player chooses to share, scores go
 * to the team's Google Sheet (see docs/LEADERBOARD.md) by themselves as they play: the
 * nickname, level, net worth and Entry/Advanced, keyed by a random world id so each send updates
 * the same row. Never real names, world names or answers.
 */
import type { Difficulty, WorldState } from './types';
import { netWorth } from './finance/netWorth';

export interface ScoreEntry {
  /** The world's random id, so a player's row is updated rather than duplicated. */
  id: string;
  nickname: string;
  level: number;
  netWorth: number;
  difficulty: Difficulty;
}

/** How many players each leaderboard shows. */
export const BOARD_SIZE = 20;

export interface BoardRow extends ScoreEntry {
  rank: number;
}

/*
 * Words a nickname may not contain. Checked after folding look-alike characters (0→o, 1→i,
 * 3→e, 4→a, 5→s, 7→t, @→a, $→s) and dropping spaces, dots and underscores, so "b a d" and
 * "b4d" are caught too. The Google Sheet script runs the same check.
 */
const BLOCKED = [
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'piss',
  'penis', 'vagina', 'boob', 'tits', 'porn', 'sex', 'nude', 'naked', 'rape', 'nazi', 'hitler', 'kkk',
  'nigg', 'fag', 'retard', 'kys', 'killyourself', 'wank', 'twat', 'prick', 'dildo',
];

/** Everyday words that happen to contain a blocked one (peacock, grape, Sussex, LuckyStar...). */
const ALLOWED = [
  'lucky', 'jacky', 'ricky', 'rocky', 'nicky', 'micky', 'mickey', 'vicky', 'becky', 'sky', 'kyson',
  'peacock', 'hancock', 'cockatoo', 'cockpit', 'shuttlecock', 'woodcock', 'babcock',
  'grape', 'drape', 'scrape', 'skyscraper', 'trapeze', 'parapet',
  'sussex', 'essex', 'sextant', 'sextet', 'dickens', 'scunthorpe', 'shitake', 'shiitake', 'prickly',
].sort((a, b) => b.length - a.length); // longest first, so sky can't split skyscraper

function fold(s: string) {
  return s
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1|!|\|/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4|@/g, 'a')
    .replace(/5|\$/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
}

/** Why a nickname can't go on the leaderboard, or null if it's fine. */
export function nicknameProblem(nickname: string): string | null {
  const n = nickname.trim();
  if (n.length < 2) return 'Nicknames need at least 2 characters.';
  if (n.length > 16) return 'Nicknames can be at most 16 characters.';
  if (!/^[A-Za-z0-9 _.-]+$/.test(n)) return 'Use letters, numbers, spaces, dots, dashes or underscores.';
  // Allowed words become a gap, so nothing on either side can join across them into a blocked word
  const f = ALLOWED.reduce((x, a) => x.split(a).join('_'), fold(n));
  if (BLOCKED.some((w) => f.includes(w))) return 'Please pick a kinder nickname.';
  return null;
}

/** Change this world's nickname. Returns a problem to show, or null once it's changed. */
export function renameNickname(w: WorldState, nickname: string): string | null {
  const n = nickname.trim().replace(/\s+/g, ' ');
  const problem = nicknameProblem(n);
  if (problem) return problem;
  w.nickname = n;
  return null;
}

/** What gets sent for this world. */
export function scoreEntry(w: WorldState): ScoreEntry {
  return {
    id: w.id,
    nickname: w.nickname.trim().slice(0, 16),
    level: w.progress.level,
    netWorth: Math.max(0, Math.round(netWorth(w).total)),
    difficulty: w.difficulty,
  };
}

/** Every world is on the leaderboard by its nickname unless the player turned sharing off. */
export function sharesScore(w: WorldState): boolean {
  // Admin worlds (infinite money and the like) never go on the board
  return w.progress.flags.leaderboardShare !== false && w.progress.flags.admin !== true;
}

/** How often a score can go out during play, and when the player is leaving. */
export const SEND_GAP = 2 * 60_000;
export const LEAVING_GAP = 60_000;

export interface LastSend {
  entry: ScoreEntry;
  at: number;
}

/** Whether this score should go out now: the name is allowed, it changed, and it isn't too soon. */
export function shouldSend(entry: ScoreEntry, last: LastSend | undefined, now: number, leaving = false): boolean {
  if (nicknameProblem(entry.nickname)) return false;
  if (!last) return true;
  if (last.entry.level === entry.level && last.entry.netWorth === entry.netWorth && last.entry.nickname === entry.nickname) return false;
  return now - last.at >= (leaving ? LEAVING_GAP : SEND_GAP);
}

/** Reads the sheet's reply into ranked rows (richest first), dropping anything malformed. */
export function parseBoard(data: unknown, difficulty: Difficulty, limit = BOARD_SIZE): BoardRow[] {
  const rows = Array.isArray(data) ? data : Array.isArray((data as { rows?: unknown })?.rows) ? (data as { rows: unknown[] }).rows : [];
  const clean: ScoreEntry[] = [];
  for (const r of rows) {
    const o = r as Partial<ScoreEntry>;
    if (typeof o.id !== 'string' || typeof o.nickname !== 'string') continue;
    const level = Number(o.level);
    const nw = Number(o.netWorth);
    if (!Number.isFinite(level) || !Number.isFinite(nw)) continue;
    if (o.difficulty !== difficulty) continue;
    if (nicknameProblem(o.nickname)) continue;
    clean.push({ id: o.id, nickname: o.nickname, level, netWorth: nw, difficulty });
  }
  clean.sort((a, b) => b.netWorth - a.netWorth || b.level - a.level);
  return clean.slice(0, limit).map((r, i) => ({ ...r, rank: i + 1 }));
}
