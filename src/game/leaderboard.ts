/**
 * Leaderboard rules shared by the game and its tests. Once a player chooses to share, scores go
 * to the team's Google Sheet (see docs/LEADERBOARD.md) by themselves as they play: the
 * nickname, level, net worth and Entry/Advanced, keyed by a random world id so each send updates
 * the same row. Never real names, world names or answers.
 */
import type { Difficulty, WorldState } from './types';
import { netWorth } from './finance/netWorth';
import { nicknameProblem } from './nickname';

export { nicknameProblem };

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
