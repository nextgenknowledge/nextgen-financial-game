'use client';
/**
 * Trips to other cities by boat, seaplane or helicopter (the legs themselves are in
 * src/engine/route.ts). Picking a city lays a route of buoys or rings out of this city; at its
 * gate you head out onto the open sea or sky, and at the far end you come in through the next
 * city's gate and follow the route to its dock or runway.
 */
import { rt } from '@/engine/runtime';
import { flies, mountVehicle, vehicleDef } from '@/engine/vehicles';
import { getRoute, liftOver, onLegDone, setLeg, setRoute, type Route } from '@/engine/route';
import { playMusic, playSfx } from '@/engine/audio';
import { act, getWorld } from '@/store/game';
import { useScene } from '@/store/scene';
import { useUI } from '@/store/ui';
import { CITIES, CITY_META } from '@/world/cities';
import { useRide, waterSpot } from '@/world/ParkedVehicles';
import { recordEvent } from '@/game/progress/events';
import { AIR_ALT, airArrive, airGates, airLeave, bestGate, distanceKm, heading, routeSeed, seaGates, voyageLength, voyagePoints, voyageX, waterPath, type RouteMode, type RoutePoint } from '@/game/routes';
import type { LocationId } from '@/game/types';
import { saveNow } from './startWorld';

const icon = (mode: RouteMode, type?: string) => (mode === 'sea' ? '🛥️' : type === 'heli' ? '🚁' : '🛩️');

/** Boats too small for the open ocean. */
const COASTAL = new Set(['kayak']);

/** Which way a vehicle travels between cities, if it can. */
export function tripMode(type: string | undefined): RouteMode | null {
  return flies(type) ? 'air' : type === 'boat' ? 'sea' : null;
}

/** Lay a route to another city and set off along it. */
export function startTrip(to: LocationId) {
  const w = getWorld();
  const v = rt.vehicle;
  const scene = useScene.getState();
  const here = scene.location;
  if (!w || !v || getRoute() || scene.interior || scene.voyage || to === here) return;
  const mode = tripMode(v.type);
  if (!mode) return;
  const ui = useUI.getState();
  if (!w.progress.unlocked.includes(to)) {
    playSfx('error');
    ui.sayNarwhal(`${CITY_META[to].name} is still locked. Keep following my quests and I'll open the way there soon!`, 'skeptical');
    return;
  }
  if (COASTAL.has(v.itemId)) {
    ui.pushToast({ text: 'A kayak is for the harbour, not the open ocean. A speedboat or jet ski can make the crossing.', icon: '🛶', tone: 'info' });
    return;
  }
  const def = CITIES[here];
  const gate = bestGate(mode === 'sea' ? seaGates(def) : airGates(def), heading(here, to));
  if (!gate) {
    ui.pushToast({ text: 'There is no way out to sea from here.', icon: '⚓', tone: 'info' });
    return;
  }
  const km = distanceKm(here, to);
  const route: Route = { from: here, to, mode, km, length: voyageLength(km), seed: routeSeed(here, to), leg: 'leave', pts: [], idx: 0, legLen: 1, autopilot: true, back: false, busy: false };
  setRoute(route);
  const pts = mode === 'sea' ? waterPath(def, [v.pos.x, v.pos.z], [gate.x, gate.z]) : liftOver(airLeave([v.pos.x, v.pos.z], gate), v.pos);
  setLeg('leave', pts, v.pos);
  ui.closeAll();
  playSfx('whoosh');
  ui.pushToast({
    text:
      mode === 'sea'
        ? `Course set for ${CITY_META[to].name}. The autopilot is taking you out past the buoys to the open sea. Steer any time to take the wheel.`
        : `Course set for ${CITY_META[to].name}. The autopilot is flying you out through the gold rings. Steer any time to take the controls.`,
    icon: icon(mode, v.type),
    tone: 'gold',
  });
}

/** Stop following the route (in a city), or turn round (out at sea). */
export function cancelTrip() {
  const r = getRoute();
  if (!r || r.busy) return;
  if (r.leg === 'voyage') return turnBack();
  setRoute(null);
  useUI.getState().pushToast({ text: 'Route cleared.', icon: '🧭', tone: 'info' });
}

export function toggleAutopilot() {
  const r = getRoute();
  if (!r || r.busy) return;
  r.autopilot = !r.autopilot;
}

/** Points of the open stretch, including where it starts. */
function voyageLine(r: Route): RoutePoint[] {
  const pts = voyagePoints(r.length, r.seed, r.mode);
  return [[voyageX(0, r.seed), 0, pts[0][2]], ...pts];
}

/** Out at sea: head back the way you came (or carry on again). */
export function turnBack() {
  const r = getRoute();
  const v = rt.vehicle;
  if (!r || r.leg !== 'voyage' || !v) return;
  r.back = !r.back;
  const all = voyageLine(r);
  const pts = r.back ? all.filter((p) => p[1] > v.pos.z + 6).reverse() : all.slice(1).filter((p) => p[1] < v.pos.z - 6);
  setLeg('voyage', pts.length ? pts : [all[r.back ? 0 : all.length - 1]], v.pos);
  const dest = r.back ? r.from : r.to;
  useUI.getState().pushToast({ text: r.back ? `Turning back to ${CITY_META[dest].name}.` : `Back on course for ${CITY_META[dest].name}.`, icon: '🧭', tone: 'info' });
}

/** Runs `fn` once the given scene has finished loading. */
function whenReady(key: string, fn: () => void) {
  const started = Date.now();
  const id = setInterval(() => {
    if (Date.now() - started > 20000) {
      clearInterval(id);
      setRoute(null);
      return;
    }
    if (rt.sceneKey !== key || useUI.getState().loading.active) return;
    clearInterval(id);
    fn();
  }, 120);
}

type Ride = { uid: string; itemId: string; speed: number; alt: number };

/** Step out of the ride while the next scene loads; get back in at the given spot. */
function stash(): Ride | null {
  const v = rt.vehicle;
  if (!v) return null;
  const ride = { uid: v.uid, itemId: v.itemId, speed: v.speed, alt: v.alt };
  rt.vehicle = null;
  rt.parked = null;
  useRide.getState().set(null);
  return ride;
}

function remount(ride: Ride, x: number, z: number, yaw: number, alt: number) {
  mountVehicle(ride.uid, ride.itemId, x, z, yaw);
  const v = rt.vehicle;
  if (v) {
    v.alt = alt;
    v.pos.y = alt;
    v.speed = ride.speed;
  }
  useRide.getState().set(ride.uid);
}

function toVoyage(r: Route) {
  const ui = useUI.getState();
  const name = CITY_META[r.to].name;
  ui.setLoading({ active: true, progress: 0.4, text: r.mode === 'sea' ? `Open sea · ${name} ahead` : `Cruising altitude · ${name} ahead`, kind: 'city', city: r.to, building: undefined });
  setTimeout(() => {
    const ride = stash();
    if (!ride) return setRoute(null);
    useScene.getState().goVoyage({ from: r.from, to: r.to, mode: r.mode, length: r.length, seed: r.seed });
    whenReady('voyage', () => {
      const all = voyageLine(r);
      const [x0, z0] = all[0];
      const yaw = Math.atan2(all[1][0] - x0, all[1][1] - z0);
      remount(ride, x0, z0, yaw, r.mode === 'air' ? Math.max(ride.alt, AIR_ALT - 10) : 0);
      setLeg('voyage', all.slice(1), { x: x0, z: z0 });
      ui.pushToast({ text: `${r.km.toLocaleString()} km to ${name}. ${r.mode === 'sea' ? 'Follow the buoys' : 'Fly through the rings'}, or switch on the autopilot.`, icon: icon(r.mode, vehicleDef(ride.itemId)?.type), tone: 'gold' });
    });
  }, 350);
}

function toCity(r: Route) {
  const ui = useUI.getState();
  const dest = r.back ? r.from : r.to;
  const cameFrom = r.back ? r.to : r.from;
  const def = CITIES[dest];
  // Aircraft come in over the city, not over the airfield at its west edge
  const gate = bestGate(r.mode === 'sea' ? seaGates(def) : airGates(def), heading(dest, cameFrom), r.mode === 'air' ? 'west' : undefined);
  if (!gate) return setRoute(null);
  const yaw = gate.yaw + Math.PI;
  ui.setLoading({ active: true, progress: 0.4, text: r.back ? `Back to ${CITY_META[dest].name}` : `Arriving in ${CITY_META[dest].name}`, kind: 'city', city: dest, building: undefined });
  setTimeout(() => {
    const ride = stash();
    if (!ride) return setRoute(null);
    useScene.getState().go(dest, null, { x: gate.x, z: gate.z, rot: yaw });
    playMusic(def.music);
    act((d, fx) => {
      d.player.location = dest;
      if (!r.back) recordEvent(d, fx, { type: 'travel', target: dest });
      d.progress.flags[`flyover:${dest}`] = true;
    });
    whenReady(dest, () => {
      const heli = vehicleDef(ride.itemId)?.type === 'heli';
      let pts: RoutePoint[];
      if (r.mode === 'air') pts = liftOver(airArrive(gate, heli), gate);
      else {
        const spot = rt.dock ? waterSpot(rt.dock) : { x: gate.x, z: gate.z };
        pts = waterPath(def, [gate.x, gate.z], [spot.x, spot.z]);
      }
      // Come in at the height of the first ring, which already clears the rooftops by the gate
      remount(ride, gate.x, gate.z, yaw, r.mode === 'air' ? Math.max(AIR_ALT, pts[0]?.[2] ?? 0) : 0);
      setLeg('arrive', pts, gate);
      ui.pushToast({
        text: r.mode === 'sea' ? `Welcome to ${CITY_META[dest].name}! Follow the buoys in to the dock.` : heli ? `Welcome to ${CITY_META[dest].name}! Follow the rings to the airfield and set down.` : `Welcome to ${CITY_META[dest].name}! Follow the rings to the runway and land (hold Shift to descend).`,
        icon: icon(r.mode, heli ? 'heli' : undefined),
        tone: 'gold',
      });
      saveNow(false);
    });
  }, 350);
}

/** Out at sea without a ride: a ferry takes you on to the city ahead. */
export function rescue(to: LocationId) {
  setRoute(null);
  const ui = useUI.getState();
  ui.setLoading({ active: true, progress: 0.4, text: `Ferry to ${CITY_META[to].name}`, kind: 'city', city: to, building: undefined });
  setTimeout(() => {
    useScene.getState().go(to, null, null);
    playMusic(CITIES[to].music);
    act((d, fx) => {
      d.player.location = to;
      recordEvent(d, fx, { type: 'travel', target: to });
      d.progress.flags[`flyover:${to}`] = true;
    });
    whenReady(to, () => {
      ui.pushToast({ text: `A passing ferry picked you up and brought you to ${CITY_META[to].name}.`, icon: '⛴️', tone: 'info' });
      saveNow(false);
    });
  }, 350);
}

function finish(r: Route) {
  setRoute(null);
  const dest = r.back ? r.from : r.to;
  playSfx('star');
  useUI.getState().pushToast({
    text: r.mode === 'sea' ? `You made it to ${CITY_META[dest].name}! Hop off at the dock whenever you like.` : `Touchdown in ${CITY_META[dest].name}!`,
    icon: r.mode === 'sea' ? '⚓' : '🛬',
    tone: 'gold',
  });
}

onLegDone((r) => {
  if (r.leg === 'leave') toVoyage(r);
  else if (r.leg === 'voyage') toCity(r);
  else finish(r);
});
