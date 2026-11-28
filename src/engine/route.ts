/**
 * A trip to another city by boat or aircraft, leg by leg: out of this city to its gate, across the
 * open sea or sky, then into the next city to its dock or runway. Each leg is a line of waypoints
 * (buoys on the water, rings in the air) that you steer through, or the autopilot steers for you.
 * The UI (src/ui/travel.ts) starts trips and moves between scenes when a leg is finished.
 */
import type { LocationId } from '@/game/types';
import type { RouteMode, RoutePoint } from '@/game/routes';
import { tripProgress } from '@/game/routes';
import { inAirport } from '@/game/airport';
import { rt } from './runtime';

export type Leg = 'leave' | 'voyage' | 'arrive';

export interface Route {
  from: LocationId;
  to: LocationId;
  mode: RouteMode;
  km: number;
  /** Open-sea stretch in game metres. */
  length: number;
  seed: number;
  leg: Leg;
  pts: RoutePoint[];
  /** The next waypoint to pass. */
  idx: number;
  /** Length of this leg from where it started, for the progress bar. */
  legLen: number;
  autopilot: boolean;
  /** Turned round mid-ocean: heading back where you came from. */
  back: boolean;
  /** A scene change is under way; ignore the waypoints until it's done. */
  busy: boolean;
}

let route: Route | null = null;
let legDone: ((r: Route) => void) | null = null;

export const getRoute = () => route;
export function setRoute(r: Route | null) {
  route = r;
}
/** What happens when the last waypoint of a leg is passed (set by the UI). */
export function onLegDone(fn: (r: Route) => void) {
  legDone = fn;
}

/** Sets a new line of waypoints for the current leg. */
export function setLeg(leg: Leg, pts: RoutePoint[], from: { x: number; z: number }) {
  if (!route) return;
  route.leg = leg;
  route.pts = pts;
  route.idx = 0;
  route.legLen = pathLen(pts, from);
  route.busy = false;
}

function pathLen(pts: RoutePoint[], from: { x: number; z: number }) {
  let len = 0;
  let px = from.x;
  let pz = from.z;
  for (const p of pts) {
    len += Math.hypot(p[0] - px, p[1] - pz);
    px = p[0];
    pz = p[1];
  }
  return Math.max(1, len);
}

/**
 * Where you are between the two cities (0 at the start, 1 at the end), for the progress bar.
 * Out at sea it is simply how far along the open stretch you are, whichever way you're heading.
 */
export function routeProgress(): number {
  const r = route;
  const v = rt.vehicle;
  if (!r) return 0;
  if (r.leg === 'voyage') return v ? 0.1 + 0.8 * Math.max(0, Math.min(1, -v.pos.z / r.length)) : 0.1;
  const left = v ? pathLen(r.pts.slice(r.idx), v.pos) : r.legLen;
  const f = Math.max(0, Math.min(1, 1 - left / r.legLen));
  // Turned back: coming home into the city you left
  if (r.back) return (1 - f) * 0.1;
  return tripProgress(r.leg, f);
}

const PASS = { sea: 14, air: 24 };

/** Ticks off waypoints as you pass them; reports the end of a leg. */
export function updateRoute() {
  const r = route;
  const v = rt.vehicle;
  if (!r || r.busy) return;
  if (!v) {
    // Got off (or the ride was taken away) in a city: the trip is over
    if (rt.sceneKey !== 'voyage') route = null;
    return;
  }
  while (r.idx < r.pts.length) {
    const p = r.pts[r.idx];
    const last = r.idx === r.pts.length - 1;
    const d = Math.hypot(p[0] - v.pos.x, p[1] - v.pos.z);
    let passed = d < (last ? (r.mode === 'sea' ? 9 : 16) : PASS[r.mode]);
    // Sailed or flown past it without touching it: that's fine, move on to the next
    if (!passed && !last) {
      const q = r.pts[r.idx + 1];
      const prev = r.idx > 0 ? r.pts[r.idx - 1] : null;
      const sx = q[0] - (prev ? prev[0] : p[0]);
      const sz = q[1] - (prev ? prev[1] : p[1]);
      const len = Math.hypot(sx, sz) || 1;
      passed = ((v.pos.x - p[0]) * sx + (v.pos.z - p[1]) * sz) / len > 4 && d < 120;
    }
    // Coming in to land: the leg ends on the ground at the airfield
    if (last && r.leg === 'arrive' && r.mode === 'air') passed = v.alt < 0.5 && inAirport(v.pos.x, v.pos.z) && Math.abs(v.speed) < (v.type === 'heli' ? 4 : 12);
    if (!passed) break;
    r.idx++;
  }
  if (r.idx >= r.pts.length) {
    // The autopilot stays on into the next leg (the trip ends when you arrive)
    r.busy = true;
    legDone?.(r);
  }
}

/** Manual steering hands control back from the autopilot. */
export function takeOver() {
  if (route?.autopilot) route.autopilot = false;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Autopilot controls for this frame: steer at the next waypoint at a steady speed, climb or
 * descend to its height, and ease off at the end (the dock, or the runway).
 */
export function autopilot(topSpeed: number): { throttle: number; steer: number; climb: number; brake: boolean } | null {
  const r = route;
  const v = rt.vehicle;
  if (!r || !r.autopilot || r.busy || !v || r.idx >= r.pts.length) return null;
  const p = r.pts[r.idx];
  // Aim a little past the waypoint along the line, so the turn starts in time
  const next = r.pts[r.idx + 1];
  const dist = Math.hypot(p[0] - v.pos.x, p[1] - v.pos.z);
  const tx = next && dist < 30 ? p[0] + (next[0] - p[0]) * 0.3 : p[0];
  const tz = next && dist < 30 ? p[1] + (next[1] - p[1]) * 0.3 : p[1];
  const want = Math.atan2(tx - v.pos.x, tz - v.pos.z);
  const diff = wrap(want - v.yaw);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const last = r.idx === r.pts.length - 1;
  let throttle = Math.abs(diff) > 1.1 ? 0.45 : 1;
  let brake = false;
  let climb = 0;
  if (r.mode === 'air') {
    const dAlt = p[2] - v.alt;
    climb = Math.abs(dAlt) > 1.2 ? Math.sign(dAlt) : 0;
    if (last && r.leg === 'arrive') {
      if (v.type === 'heli') {
        // Hover over the apron, then settle
        throttle = dist > 12 ? Math.min(1, dist / 40) : 0;
        climb = dist > 12 ? climb : -1;
      } else if (v.alt < 0.5) {
        throttle = 0;
        brake = true;
      } else {
        climb = -1;
        throttle = 0.6;
      }
    }
  } else if (last) {
    // Slow right down coming in to the dock
    // Slow right down coming in to the dock: no faster than you could stop in the space left
    const safe = 2 + dist * 0.35;
    throttle = Math.abs(v.speed) > safe ? 0 : dist > 40 ? 1 : 0.35;
    brake = Math.abs(v.speed) > safe + 1;
  }
  // Keep a sensible pace in the city on the way in and out
  if (r.leg !== 'voyage' && r.mode === 'sea' && Math.abs(v.speed) > topSpeed * 0.75) throttle = Math.min(throttle, 0);
  return { throttle, steer, climb, brake };
}
