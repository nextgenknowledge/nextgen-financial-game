'use client';
/**
 * The link between a building game and its city's sim (src/game/careers.ts), shown on the building
 * game's results: the edge you just earned, or how to earn it, and anything the sim has unlocked here.
 */
import { act, getWorld } from '@/store/game';
import { career, jobName } from '@/game/cityJobs';
import { UNLOCKS, bankEdge, inWords, edgeFrom, hasEdge, takeEdges, unlocksAt, unlocksFor, type Edge, type EdgeId } from '@/game/careers';
import { opensAt, titleOf } from '@/game/progress/title';
import { ACTIVITY_BY_ID } from '@/game/activities';

/** A sim's name without a leading "The", for use after "the" or "your". */
const bare = (id: string) => jobName(id).replace(/^The /, '');

export type EdgeResult = { edge: Edge; state: 'new' | 'held' | 'missed' } | null;

/** Call once when a run ends: banks the activity's edge if `earned`, and says what happened. */
export function settleEdge(activity: string, earned: boolean): EdgeResult {
  const edge = edgeFrom(activity);
  const w = getWorld();
  if (!edge || !w) return null;
  if (!earned) return { edge, state: hasEdge(w, edge.id) ? 'held' : 'missed' };
  let fresh = false;
  act((d) => {
    fresh = bankEdge(d, edge.id);
  });
  return { edge, state: fresh ? 'new' : 'held' };
}

/** Harder versions of this building game opened by ranks in the city sim. */
export function activeUnlocks(activity: string) {
  const w = getWorld();
  return w ? unlocksFor(w, activity) : [];
}

export function CareerNote({ result }: { result: EdgeResult }) {
  if (!result) return null;
  const { edge, state } = result;
  const sim = bare(edge.sim);
  return (
    <div className={`gk-career ${state}`}>
      <small>{sim}</small>
      {state === 'missed' ? (
        <p>
          <b>{edge.earn}</b> to earn an edge for the {sim}: {edge.name}. {edge.does}
        </p>
      ) : (
        <p>
          <b>{state === 'new' ? `Edge earned: ${edge.name}.` : `You still hold ${edge.name}.`}</b> {edge.does} It lasts for your next {sim} season.
        </p>
      )}
    </div>
  );
}

/** A new overall title, and what it opens in the shops. */
export function TitleNews() {
  const w = getWorld();
  if (!w) return null;
  const t = titleOf(w);
  const opens = opensAt(t.index);
  return (
    <div className="gk-career new title-news">
      <small>New title</small>
      <p>
        <b>You are now {/^[AEIOU]/.test(t.name) ? 'an' : 'a'} {t.name}!</b> {opens.length ? `Now open in the shops: ${opens.join(', ')}.` : 'That is the top of the ladder.'}
      </p>
    </div>
  );
}

/** On a promotion in a city sim: what it opened in the city's building games. */
export function UnlockNews({ sim, rank }: { sim: string; rank: number }) {
  const list = unlocksAt(sim, rank).map((u) => inWords(u, getWorld()?.difficulty ?? 'entry'));
  if (!list.length) return null;
  return (
    <div className="gk-career new">
      <small>New in {list.map((u) => ACTIVITY_BY_ID.get(u.activity)?.name).join(' and ')}</small>
      {list.map((u) => (
        <p key={u.name}>
          <b>{u.name}.</b> {u.does}
        </p>
      ))}
    </div>
  );
}

/** At the start of a sim season: use up every edge held for it, and say which they were. */
export function spendEdges(sim: string): EdgeId[] {
  let held: EdgeId[] = [];
  act((d) => {
    held = takeEdges(d, sim);
  });
  return held;
}

/** On a building game's intro: the sim edge it earns, and any harder twist the sim has unlocked. */
export function CareerIntro({ activity }: { activity: string }) {
  const edge = edgeFrom(activity);
  const w = getWorld();
  if (!edge || !w) return null;
  const sim = bare(edge.sim);
  const twists = unlocksFor(w, activity);
  const later = UNLOCKS.find((u) => u.activity === activity && !twists.some((t) => t.rank === u.rank && t.sim === u.sim));
  const next = later && inWords(later, w.difficulty);
  return (
    <div className={`gk-career intro ${hasEdge(w, edge.id) ? 'held' : 'missed'}`}>
      <small>Part of your {sim} career</small>
      <p>
        {hasEdge(w, edge.id) ? (
          <>
            <b>You hold {edge.name}.</b> It is waiting for your next {sim} season.
          </>
        ) : (
          <>
            <b>{edge.earn}</b> to earn {edge.name} for the {sim}. {edge.does}
          </>
        )}
      </p>
      {twists.map((u) => (
        <p key={u.name}>
          <b>Unlocked: {u.name}.</b> {u.does}
        </p>
      ))}
      {next && <p className="muted">Reach {career(next.sim, 0).ranks[next.rank].name} on the {sim} to unlock {next.name}.</p>}
    </div>
  );
}
