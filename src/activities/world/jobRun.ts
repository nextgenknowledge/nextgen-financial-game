/**
 * City sims, getting in and out: `startShift` is the one way in, from the building or the marquee
 * in the street, and only works in the sim's own city. `settleRun` pays a finished run. Each sim keeps
 * its own run file (deskRun.ts, loanRun.ts, ...), scene and HUD.
 */
import { rt } from '@/engine/runtime';
import { useScene } from '@/store/scene';
import { useUI } from '@/store/ui';
import { act, getWorld } from '@/store/game';
import { playMusic, playSfx } from '@/engine/audio';
import { getOff } from '@/world/ParkedVehicles';
import { ACTIVITY_BY_ID } from '@/game/activities';
import { CITIES } from '@/world/cities';
import { finishActivity, type RewardOutcome } from '@/game/progress/activities';
import { titleOf } from '@/game/progress/title';
import { recordEvent } from '@/game/progress/events';
import { JOB_BY_ID, bestText, career, servedAt, servedKey } from '@/game/cityJobs';
import type { RunEnd } from '../kinds/games/kit';
import { CareerNote, TitleNews, UnlockNews, settleEdge } from '../kinds/games/career';
import { BiggestCalls } from './SimFeedback';
import { clearFeedback, isEntry, type Call, easeScore, withLuck } from './feedback';
import { Fragment, createElement } from 'react';
import { unlocksAt } from '@/game/careers';

import { BAND, startBandRun } from './bandRun';
import { OFFER, startOfferRun } from './offerRun';
import { TAP, startTapRun } from './tapRun';
import { GILT, startGiltRun } from './giltRun';
import { IPO, startIpoRun } from './ipoRun';
import { CAFE, startCafeRun } from './cafeRun';
import { DOCKS, startDocksRun } from './docksRun';
import { DESK, startDeskRun } from './deskRun';
import { AUCTION, startAuctionRun } from './auctionRun';
import { LOAN, startLoanRun } from './loanRun';
import { STORM, startStormRun } from './stormRun';
import { STREET, startStreetRun } from './streetRun';

const STARTS: Record<string, () => void> = { [DESK]: startDeskRun, [DOCKS]: startDocksRun, [CAFE]: startCafeRun, [IPO]: startIpoRun, [GILT]: startGiltRun, [TAP]: startTapRun, [OFFER]: startOfferRun, [BAND]: startBandRun, [AUCTION]: startAuctionRun, [LOAN]: startLoanRun, [STORM]: startStormRun, [STREET]: startStreetRun };

/** `street`: the sim was started from the street, so that is where the player goes back to. */
export const shift: { lastEnd: null | { id: string; end: RunEnd; out: RewardOutcome; after: number }; street: boolean } = { lastEnd: null, street: false };

/** Puts the player in a sim's room, remembering the spot in the street to come back to. */
export function enterShiftRoom(id: string, scene: string) {
  const info = JOB_BY_ID.get(id)!;
  const ui = useUI.getState();
  const sc = useScene.getState();
  const spawn = sc.interior ? sc.spawn : { x: rt.player.x, z: rt.player.z, rot: rt.playerRotY };
  // Playing again starts from the results, which are already back in the street or the room
  shift.street = !sc.interior;
  ui.setRun(null);
  ui.closeAll();
  ui.clearNarwhal();
  ui.setLoading({ active: true, progress: 0.6, text: ACTIVITY_BY_ID.get(id)!.name, kind: 'building', city: info.city, building: info.building });
  setTimeout(() => {
    useScene.getState().go(info.city, scene, spawn);
    playMusic('activity');
  }, 120);
}

/** Start a city's sim. Only works while you are in that city. */
export function startShift(id: string): boolean {
  const w = getWorld();
  const info = JOB_BY_ID.get(id);
  if (!w || !info) return false;
  if (useScene.getState().location !== info.city) {
    playSfx('error');
    return false;
  }
  if (rt.vehicle) getOff();
  if (rt.vehicle) return false;
  clearFeedback();
  STARTS[id]();
  return true;
}

/** What a finished run of any city job hands over to be paid and shown. */
export interface Settled {
  score: number;
  /** Did so well with the money that it earns a star however sound the choices were (`greatRun` in each model). */
  great?: boolean;
  /** How sound the choices were, 0 to 1, for a line about it on the results. */
  judged?: number;
  /** Added to the career (sound decisions, winning days...). */
  count: number;
  /** Counts toward the personal best; leave out to use `count`. */
  best?: number;
  icon?: string;
  title: string;
  cause: string;
  takeaway: string;
  summary: string;
  /** What each decision did to the money: the three biggest go on the results card. */
  calls?: Call[];
}


/** One line on how sound the choices were (0 to 1), apart from how lucky the run was. */
export const judgedText = (v: number) => (v >= 0.75 ? 'Your choices were sound, and that is most of your score.' : v >= 0.45 ? 'Some of your choices were sound, and some were not.' : 'Your choices held you back more than luck did.');

/** Pay a run, move the career on, go back to the building and show how it went. */
export function settleRun(id: string, run: Settled) {
  const def = ACTIVITY_BY_ID.get(id)!;
  const eased = easeScore(run.score, isEntry());
  const luck = withLuck(eased, !!run.great, def.stars?.[0] ?? 40, run.judged);
  const line = luck.lucky ? 'Luck did a lot of the work, and a great result still earns a star. Sounder choices earn the rest.' : run.judged === undefined ? '' : judgedText(run.judged);
  const r = { ...run, score: luck.score, cause: [run.cause, line].filter(Boolean).join(' ') };
  clearFeedback();
  const ui = useUI.getState();
  ui.setWorldActivity(null);
  ui.setPrompt(null);
  const info = JOB_BY_ID.get(id)!;
  const before = servedAt(getWorld(), id);
  const bestKey = `bestShift:${id}`;
  const best = getWorld()?.progress.stats[bestKey] ?? 0;
  const mine = r.best ?? r.count;
  const after = before + r.count;
  const now = career(id, after);
  const up = now.index > career(id, before).index;
  const record = mine > best && best > 0;
  const end: RunEnd = {
    score: r.score,
    won: up || r.score >= (def.stars?.[0] ?? 40),
    icon: up || record ? '🏆' : (r.icon ?? def.icon),
    title: up ? `Promoted to ${now.rank.name}!` : `${r.title}${record ? ', a new best!' : ''}`,
    extra: createElement(Fragment, null, r.calls ? createElement(BiggestCalls, { calls: r.calls }) : null, up && unlocksAt(id, now.index).length ? createElement(UnlockNews, { sim: id, rank: now.index }) : null),
    cause: [up ? isEntry() ? `${r.title}.` : `${r.title}. ${now.rank.news}` : '', r.cause, !up && !record && best > 0 ? `Your best is ${bestText(id, best)}.` : ''].filter(Boolean).join(' '),
    takeaway: r.takeaway,
    summary: r.summary,
    stats: { [servedKey(id)]: r.count, shiftsWorked: 1 },
  };
  let out: RewardOutcome | null = null;
  const titleBefore = titleOf(getWorld()!).index;
  act((w, fx) => {
    w.progress.stats[bestKey] = Math.max(best, mine);
    out = finishActivity(w, fx, def, { score: r.score, summary: end.summary, stats: end.stats });
    recordEvent(w, fx, { type: 'shift', target: id, value: r.count });
    if (titleOf(w).index > titleBefore) fx.push({ type: 'confetti' });
  });
  const edge = out ? settleEdge(id, (out as RewardOutcome).stars >= 2) : null;
  if (titleOf(getWorld()!).index > titleBefore) end.extra = createElement(Fragment, null, createElement(TitleNews), end.extra);
  if (edge) end.extra = createElement(Fragment, null, end.extra, createElement(CareerNote, { result: edge }));
  shift.lastEnd = out ? { id, end, out, after } : null;
  playSfx(up || r.score >= 65 ? 'levelup' : 'star');
  const scene = useScene.getState();
  const street = shift.street;
  ui.setLoading({ active: true, progress: 0.6, text: def.name, kind: street ? 'city' : 'building', city: info.city, building: street ? undefined : info.building });
  setTimeout(() => {
    useScene.getState().go(info.city, street ? null : info.building, scene.spawn);
    playMusic(street ? CITIES[info.city].music : 'interior');
    useUI.getState().open({ type: 'activity', id, autostart: true });
  }, 120);
}

