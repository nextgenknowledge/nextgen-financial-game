'use client';
/**
 * A city's two finance sims, kept in front of the player. Arriving brings up a big picture card with
 * both, the one you have not played first; walking off tucks it into a small button at the top that
 * brings the card back.
 */
import { inTutorial } from '@/game/progress/quests';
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
import { ALL_JOBS, JOB_BY_ID, bestText, career, howToOpen, isMain, jobName, jobsIn, opensNext, leadJob, partner, playedJob, servedAt, simPicture } from '@/game/cityJobs';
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
  // The tutorial already leads new players to both of the park's sims
  const learning = useGame((s) => inTutorial(s.world!));
  const [big, setBig] = useState<LocationId | null>(null);
  const lead = useGame((s) => leadJob(s.world, city).id);
  const job = JOB_BY_ID.get(lead)!;
  const other = partner(lead);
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
      <button type="button" className={`me-pill${low ? ' low' : ''}`} onClick={() => (playSfx('pop'), setBig(city))} title={`${jobName(job.id)}${other ? ` and ${jobName(other.id)}` : ''}`}>
        <img src={simPicture(job.id)} alt="" draggable={false} />
        <span>
          <small>{CITY_META[city].name}&apos;s two sims</small>
          <b>{jobName(job.id)}{other && <i> + 1 more</i>}</b>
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
    <section className="me-card" aria-label={`${CITY_META[city].name}'s two sims`}>
      <MainEventBody id={job.id}>
        <button type="button" className="me-play" onClick={() => play(job.id)}>
          Play now{!isTouch() && <kbd>Enter</kbd>}
        </button>
        <button type="button" className="me-later" onClick={() => (playSfx('click'), setBig(null))}>
          Look around first
        </button>
      </MainEventBody>
      {other && <OtherSim id={other.id} onGo={() => play(other.id)} />}
      <OpensNext city={city} />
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
        <span>{isMain(id) ? `${CITY_META[job.city].name}'s main event` : `Also in ${CITY_META[job.city].name}`}</span>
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

/** The city's other sim, one line under the big one. */
function OtherSim({ id, onGo }: { id: string; onGo?: () => void }) {
  const w = useGame((s) => s.world!);
  const job = JOB_BY_ID.get(id)!;
  const body = (
    <>
      <img src={simPicture(id)} alt="" draggable={false} />
      <span>
        <small>{playedJob(w, id) ? `Your rank: ${career(id, servedAt(w, id)).rank.name}` : isMain(id) ? 'Main event' : 'New for you'}</small>
        <b>{jobName(id)}</b>
        <q>{job.pitch}</q>
      </span>
    </>
  );
  if (!onGo) return <div className="me-other">{body}</div>;
  return (
    <button type="button" className="me-other" onClick={onGo}>
      {body}
      <em>Play</em>
    </button>
  );
}

/** Edges for this sim: the ones you hold, or how to get one. */
function EdgeLine({ id }: { id: string }) {
  const w = useGame((s) => s.world!);
  const all = EDGES.filter((e) => e.sim === id).slice(0, 2);
  if (!all.length) return null;
  const held = edgesFor(w, id);
  return (
    <small className={held.length ? 'me-edge on' : 'me-edge'}>
      {held.length ? `Edges ready: ${held.map((e) => e.name).join(' and ')}` : `Earn an edge first: ${all.map((e) => e.earn.charAt(0).toLowerCase() + e.earn.slice(1)).join(', or ')}`}
    </small>
  );
}

/** The sims on the map of any city: play them here, or travel there. */
export function MapMainEvent({ city }: { city: LocationId }) {
  const here = useScene((s) => s.location) === city;
  const unlocked = useGame((s) => s.world!.progress.unlocked.includes(city));
  const id = useGame((s) => leadJob(s.world, city).id);
  const other = partner(id);
  return (
    <section className="me-card me-map">
      <MainEventBody id={id}>
        {unlocked ? (
          <button type="button" className="me-play" onClick={() => (here ? play(id) : travelTo(city))}>
            {here ? 'Play now' : `Travel to ${CITY_META[city].name}`}
          </button>
        ) : (
          <HowToOpen city={city} />
        )}
      </MainEventBody>
      {other && <OtherSim id={other.id} onGo={here && unlocked ? () => play(other.id) : undefined} />}
      {unlocked && <OpensNext city={city} />}
    </section>
  );
}

function HowToOpen({ city }: { city: LocationId }) {
  const text = useGame((s) => howToOpen(s.world!, city));
  return <span className="me-locked">{text}</span>;
}

/** Playing both sims opens the next city: how far along you are here. */
function OpensNext({ city }: { city: LocationId }) {
  const w = useGame((s) => s.world!);
  const next = opensNext(w, city);
  if (!next || !next.left.length) return null;
  const done = jobsIn(city).length - next.left.length;
  return (
    <p className="me-opens">
      <span className="me-ticks" aria-hidden>
        {jobsIn(city).map((j, i) => (
          <i key={j.id} className={i < done ? 'on' : ''} />
        ))}
      </span>
      {done ? `Play ${jobName(next.left[0].id)} too and ${CITY_META[next.city].name} opens` : `Play both sims to open ${CITY_META[next.city].name}`}
    </p>
  );
}

/** After a run: the sim to try next. This city's other one if it is new to you, then new ones elsewhere. */
export function NextMainEvent({ id, onGo }: { id: string; onGo: () => void }) {
  const w = useGame((s) => s.world!);
  const mate = partner(id);
  const at = ALL_JOBS.findIndex((j) => j.id === id);
  const others = ALL_JOBS.map((_, i) => ALL_JOBS[(at + 1 + i) % ALL_JOBS.length]).filter((j) => j.id !== id && (j.city === 'park' || w.progress.unlocked.includes(j.city)));
  const next = (mate && !playedJob(w, mate.id) ? mate : undefined) ?? others.find((j) => !playedJob(w, j.id)) ?? others[0];
  if (!next) return null;
  const here = next.city === mate?.city;
  const opens = here ? opensNext(w, next.city) : null;
  const done = ALL_JOBS.filter((j) => playedJob(w, j.id)).length;
  return (
    <button
      type="button"
      className="me-next"
      onClick={() => {
        playSfx('pop');
        onGo();
        if (here) startShift(next.id);
        else travelTo(next.city);
      }}
    >
      <img src={simPicture(next.id)} alt="" draggable={false} />
      <span>
        <small>{opens?.left.some((j) => j.id === next.id) ? `Play this too and ${CITY_META[opens.city].name} opens:` : done < ALL_JOBS.length ? `You've played ${done} of ${ALL_JOBS.length} sims. Next:` : 'Play another sim:'}</small>
        <b>
          {jobName(next.id)}, {here ? 'right here' : CITY_META[next.city].name}
        </b>
      </span>
      <em>{here ? 'Play it' : 'Travel there'}</em>
    </button>
  );
}
