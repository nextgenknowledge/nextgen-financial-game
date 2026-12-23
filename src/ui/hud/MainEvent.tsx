'use client';
/**
 * A city's main event, its finance sim, kept in front of the player. Arriving brings up a big
 * picture card; walking off tucks it into a small Play button at the top that stays while you're there.
 */
import { useEffect, useState, type ReactNode, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useUI } from '@/store/ui';
import { useGame } from '@/store/game';
import { useScene } from '@/store/scene';
import { rt } from '@/engine/runtime';
import { isTyping } from '@/engine/input';
import { playSfx } from '@/engine/audio';
import { CITY_META } from '@/world/cities';
import { EDGES, edgesFor } from '@/game/careers';
import { CITY_JOBS, JOB_BY_ID, bestText, career, jobIn, jobName, servedAt, simPicture } from '@/game/cityJobs';
import type { LocationId } from '@/game/types';
import { startShift } from '@/activities/world/jobRun';
import { useRide } from '@/world/ParkedVehicles';
import { isTouch } from '../touch';
import { travelTo } from '../interact';

/** Other helpers keep quiet while the big card is up. */
export const mainEvent = { open: false };
/** The city whose card has had its turn, until the player goes somewhere else. */
let greeted: LocationId | null = null;

const play = (id: string) => {
  playSfx('pop');
  mainEvent.open = false;
  startShift(id);
};

export function MainEvent() {
  const city = useScene((s) => s.location);
  const inside = useScene((s) => !!s.interior || !!s.voyage);
  const busy = useUI((s) => !!(s.panel || s.loading.active || s.worldActivity || s.decor || s.streakShow || s.streakCal || s.rating || s.costSummary || s.narwhal.length));
  const run = useUI((s) => !!s.run);
  // The screen tour points at the small button, so it stays; the big card waits until the tour is over
  const touring = useUI((s) => s.tour);
  const riding = useRide((s) => !!s.riding);
  // Brand new players learn to walk first
  const learning = useGame((s) => s.world!.progress.quests.active.some((a) => a.id === 'q1-welcome'));
  const [big, setBig] = useState<LocationId | null>(null);
  const job = jobIn(city);
  const free = !inside && !busy && !riding;

  // Once per arrival, when the opening sweep over the city is done
  useEffect(() => {
    if (big && big !== city) setBig(null);
    if (!free || touring || greeted === city) return;
    const id = setInterval(() => {
      if (rt.flyover || rt.flyoverPending) return;
      greeted = city;
      if (!(learning && city === 'park')) setBig(city);
    }, 300);
    return () => clearInterval(id);
  }, [free, touring, city, big, learning]);

  const open = free && !touring && big === city;
  // Walking away says "later"
  const low = useLowScreen();
  useEffect(() => {
    mainEvent.open = open;
    if (!open) return;
    const { x, z } = rt.player;
    const id = setInterval(() => {
      if (Math.hypot(rt.player.x - x, rt.player.z - z) > 3) setBig(null);
    }, 200);
    const k = (e: KeyboardEvent) => {
      if (isTyping(e) || e.repeat) return;
      if (e.code === 'Enter') {
        e.preventDefault();
        play(job.id);
      }
    };
    window.addEventListener('keydown', k);
    return () => {
      mainEvent.open = false;
      clearInterval(id);
      window.removeEventListener('keydown', k);
    };
  }, [open, job]);

  if (!free) return null;
  const hud = document.querySelector('.hud');
  if (!open) {
    // Brand new players finish learning to walk first; the Next card says when it is time
    const pill = run || learning ? null : (
      <button type="button" className={`me-pill${low ? ' low' : ''}`} onClick={() => play(job.id)} title={`Play ${jobName(job.id)}`}>
        <img src={simPicture(job.id)} alt="" draggable={false} />
        <span>
          <small>{CITY_META[city].name}&apos;s main event</small>
          <b>{jobName(job.id)}</b>
        </span>
        <em>Play</em>
      </button>
    );
    // Phones keep the top for the quest bubble: the button sits between the touch controls
    return low && hud ? createPortal(pill, hud) : pill;
  }
  // The small button lives in the top-middle stack; the card gets the whole screen to sit in
  if (!hud) return null;
  return createPortal(
    <section className="me-card" aria-label={`${CITY_META[city].name}'s main event`}>
      <MainEventBody id={job.id}>
        <button type="button" className="me-play" onClick={() => play(job.id)}>
          Play now{!isTouch() && <kbd>Enter</kbd>}
        </button>
        <button type="button" className="me-later" onClick={() => (playSfx('click'), setBig(null))}>
          Look around first
        </button>
      </MainEventBody>
    </section>,
    hud,
  );
}

const LOW = '(max-height: 500px)';

function useLowScreen() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(LOW);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(LOW).matches,
    () => false,
  );
}

/** The picture, name, pitch and where you stand. Shared by the arrival card and the map. */
export function MainEventBody({ id, children }: { id: string; children?: ReactNode }) {
  const job = JOB_BY_ID.get(id)!;
  const w = useGame((s) => s.world!);
  const plays = w.progress.activities[id]?.plays ?? 0;
  const best = w.progress.stats[`bestShift:${id}`] ?? 0;
  const { rank } = career(id, servedAt(w, id));
  return (
    <>
      <div className="me-pic">
        <img src={simPicture(id)} alt={`${jobName(id)} being played`} draggable={false} />
        <span>{CITY_META[job.city].name}&apos;s main event</span>
      </div>
      <div className="me-text">
        <b>{jobName(id)}</b>
        <p>{job.pitch}</p>
        <small>{plays ? `Your rank: ${rank.name}${best > 0 ? `. Your best is ${bestText(id, best)}` : ''}` : job.length}</small>
        <EdgeLine id={id} />
        {children && <div className="me-go">{children}</div>}
      </div>
    </>
  );
}

/** Edges from the city's building games: the ones you hold, or how to get one. */
function EdgeLine({ id }: { id: string }) {
  const w = useGame((s) => s.world!);
  const all = EDGES.filter((e) => e.sim === id);
  if (!all.length) return null;
  const held = edgesFor(w, id);
  return (
    <small className={held.length ? 'me-edge on' : 'me-edge'}>
      {held.length ? `Edges ready: ${held.map((e) => e.name).join(' and ')}` : `Earn an edge first: ${all.map((e) => e.earn.charAt(0).toLowerCase() + e.earn.slice(1)).join(', or ')}`}
    </small>
  );
}

/** The sim on the map of any city: play it here, or travel there for it. */
export function MapMainEvent({ city }: { city: LocationId }) {
  const here = useScene((s) => s.location) === city;
  const unlocked = useGame((s) => s.world!.progress.unlocked.includes(city));
  const id = jobIn(city).id;
  return (
    <section className="me-card me-map">
      <MainEventBody id={id}>
        {unlocked ? (
          <button type="button" className="me-play" onClick={() => (here ? play(id) : travelTo(city))}>
            {here ? 'Play now' : `Travel to ${CITY_META[city].name}`}
          </button>
        ) : (
          <span className="me-locked">Opens with {CITY_META[city].name}. Keep following your quests.</span>
        )}
      </MainEventBody>
    </section>
  );
}

/** After a run: the next city's sim, newest to the player first. */
export function NextMainEvent({ id, onGo }: { id: string; onGo: () => void }) {
  const w = useGame((s) => s.world!);
  const at = CITY_JOBS.findIndex((j) => j.id === id);
  const others = CITY_JOBS.map((_, i) => CITY_JOBS[(at + 1 + i) % CITY_JOBS.length]).filter((j) => j.id !== id && j.city !== JOB_BY_ID.get(id)?.city && w.progress.unlocked.includes(j.city));
  const played = (j: { id: string }) => (w.progress.activities[j.id]?.plays ?? 0) > 0;
  const next = others.find((j) => !played(j)) ?? others[0];
  if (!next) return null;
  const done = CITY_JOBS.filter(played).length;
  return (
    <button
      type="button"
      className="me-next"
      onClick={() => {
        playSfx('pop');
        onGo();
        travelTo(next.city);
      }}
    >
      <img src={simPicture(next.id)} alt="" draggable={false} />
      <span>
        <small>{done < CITY_JOBS.length ? `You've played ${done} of ${CITY_JOBS.length} main events. Next:` : 'Next main event:'}</small>
        <b>
          {jobName(next.id)}, {CITY_META[next.city].name}
        </b>
      </span>
      <em>Travel there</em>
    </button>
  );
}
