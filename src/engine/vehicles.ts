/** Arcade vehicle physics on top of the same collision world as walking. */
import { isDown, virtual } from './input';
import { rt } from './runtime';
import { inAirport } from '@/game/airport';
import { autopilot, CEILING, getRoute, skyTop, takeOver } from './route';
import * as THREE from 'three';
import { driftStep, DRIFT_MIN_SPEED } from '@/game/sim/drift';

import { vehicleDef, VEHICLES, RENTAL_SCOOTER, flies, airborne, REINDEER_CEILING, type VehicleDef, type VehicleType } from '@/game/sim/vehicleCatalog';
export { vehicleDef, VEHICLES, RENTAL_SCOOTER, flies, airborne };
export type { VehicleDef, VehicleType };

let lastLandNag = 0;
let unstuckNag: (() => void) | null = null;
/** What to say after a boat or aircraft was moved clear of something it was stuck on (set by the UI). */
export function onUnstuck(fn: () => void) {
  unstuckNag = fn;
}
/** How long a boat or aircraft has been pushing without getting anywhere. */
let stuckFor = 0;
let landNag: (() => void) | null = null;
/** What to say when the plane can't land here (set by the UI). */
export function onLandNag(fn: () => void) {
  landNag = fn;
}

const RADIUS: Record<VehicleType, number> = { bike: 0.5, scooter: 0.5, kart: 0.9, car: 1.2, boat: 1.4, plane: 2.2, heli: 2.0, sleigh: 1.5, reindeer: 0.7 };

/** Closest the chase camera sits to each kind of vehicle, so small rides stay big on screen. */
/** The kayak is much slimmer than the speedboat. */
const boatRadius = (itemId: string) => (itemId === 'kayak' ? 0.7 : itemId === 'jet-ski' ? 0.8 : RADIUS.boat);

export const CHASE_DIST: Record<VehicleType, number> = { bike: 6, scooter: 6, kart: 7, car: 9, boat: 9, plane: 16, heli: 14, sleigh: 12, reindeer: 7 };

let lastCeilingNag = 0;
let ceilingNag: (() => void) | null = null;
/** What to say when the reindeer reaches the top of its flight (set by the UI). */
export function onCeilingNag(fn: () => void) {
  ceilingNag = fn;
}

export function mountVehicle(uid: string, itemId: string, x: number, z: number, yaw: number) {
  const def = vehicleDef(itemId);
  if (!def) return;
  rt.vehicle = { uid, itemId, type: def.type, speed: 0, yaw, alt: 0, slip: 0, pos: new THREE.Vector3(x, 0, z) };
  rt.walkTarget = null;
}

export function dismountVehicle() {
  const v = rt.vehicle;
  if (!v) return;
  // Step off to the side, out of the vehicle's collider.
  const side = RADIUS[v.type] + 0.8;
  // Try the right-hand side, then the left (boats moored beside a pier step onto it)
  const sides = [1, -1].map((s) => [v.pos.x + Math.cos(v.yaw) * side * s, v.pos.z - Math.sin(v.yaw) * side * s] as const);
  const dry = sides.find(([x, z]) => !rt.collision.inWater(x, z) || rt.collision.onPlatform(x, z));
  rt.vehicle = null;
  // Out on open water: onto the nearest bank (or the garage spot)
  const bank = dry ? null : nearestBank(v.pos.x, v.pos.z);
  const land = dry ?? (bank ? [bank.x, bank.z] : [rt.garage.x, rt.garage.z]);
  rt.player.set(land[0], 0, land[1]);
  rt.playerVel.set(0, 0, 0);
}

/** The nearest dry ground just off the water from a point (the shore of the water it's in). */
function nearestBank(x: number, z: number) {
  const w = (rt.collision.water ?? []).find((r) => x >= r.minX - 8 && x <= r.maxX + 8 && z >= r.minZ - 8 && z <= r.maxZ + 8);
  if (!w) return null;
  const opts = [
    { d: Math.abs(x - w.minX), x: w.minX - 1.2, z },
    { d: Math.abs(w.maxX - x), x: w.maxX + 1.2, z },
    { d: Math.abs(z - w.minZ), x, z: w.minZ - 1.2 },
    { d: Math.abs(w.maxZ - z), x, z: w.maxZ + 1.2 },
  ].sort((a, b) => a.d - b.d);
  return opts[0];
}

export function updateVehicle(dt: number) {
  const v = rt.vehicle;
  if (!v) return;
  const def = vehicleDef(v.itemId);
  if (!def) return;
  let throttle = (isDown('forward') ? 1 : 0) - (isDown('back') ? 1 : 0) + virtual.y;
  let steer = (isDown('left') ? 1 : 0) - (isDown('right') ? 1 : 0) - virtual.x;
  throttle = Math.max(-1, Math.min(1, throttle));
  steer = Math.max(-1, Math.min(1, steer));
  // On a trip the autopilot can steer; touching the wheel or the brake takes it back
  if (Math.abs(steer) > 0.2 || throttle < -0.2) takeOver();
  const ap = autopilot(def.topSpeed);
  // Shift comes down in anything that flies (on the ground the reindeer uses it to gallop faster)
  const descends = flies(v.type) || v.type === 'sleigh' || (v.type === 'reindeer' && v.alt > 0.5);
  let climb = (isDown('jump') || virtual.jump ? 1 : 0) - ((isDown('sprint') || virtual.down) && descends ? 1 : 0);
  if (ap) {
    throttle = ap.throttle;
    steer = ap.steer;
    if (flies(v.type)) climb = ap.climb;
  }
  v.throttle = throttle;
  // In the helicopter Shift descends, so it doesn't double as a boost
  const boost = isDown('sprint') && !descends ? 1.15 : 1;
  // Out on the open sea boats open up to a cruising speed, so crossings don't drag on
  const open = rt.sceneKey === 'voyage' ? (v.type === 'boat' ? 1.6 : 1.25) : 1;
  const max = def.topSpeed * boost * open;
  let handbrake = false;

  if (v.type === 'sleigh' || v.type === 'reindeer') {
    // Santa's sleigh and the reindeer take off and land anywhere: Space climbs, Shift comes down,
    // and in the air they hold their height. The sleigh flies as high as any aircraft; the reindeer
    // keeps low, over the trees and shops but never over the towers.
    const air = v.alt > 0.5;
    const top = v.type === 'sleigh' ? CEILING : REINDEER_CEILING;
    // On the ground the sleigh only slides along on its runners; the reindeer gallops at full pace
    const cap = air ? max * (v.type === 'reindeer' ? 1.2 : 1) : v.type === 'sleigh' ? max * 0.3 : max;
    v.speed += throttle * def.accel * dt;
    if (throttle === 0) v.speed -= v.speed * (air ? 0.5 : 1.4) * dt;
    v.speed = Math.max(-cap * 0.35, Math.min(cap, v.speed));
    if (climb > 0) v.alt += (v.type === 'sleigh' ? 7 : 6) * dt;
    if (climb < 0) v.alt -= 7 * dt;
    v.alt = Math.max(0, Math.min(top, v.alt));
    if (v.type === 'reindeer' && climb > 0 && v.alt >= top - 0.01) {
      const now = performance.now();
      if (now - lastCeilingNag > 8000) {
        lastCeilingNag = now;
        ceilingNag?.();
      }
    }
  } else if (v.type === 'heli') {
    // Hovers in place: Space climbs and Shift descends at any speed, W and S fly forward and back
    v.speed += throttle * def.accel * dt;
    if (throttle === 0) v.speed -= v.speed * 1.2 * dt;
    v.speed = Math.max(-max * 0.35, Math.min(max, v.speed));
    if (climb > 0) v.alt += 8 * dt;
    if (climb < 0) v.alt -= 8 * dt;
    v.alt = Math.max(0, Math.min(CEILING, v.alt));
    // On the ground it stays put until it lifts off; it can only touch down at an airfield
    if (v.alt < 0.5) v.speed *= Math.max(0, 1 - 4 * dt);
    if (!inAirport(v.pos.x, v.pos.z) && v.alt < 5) {
      v.alt = 5;
      const now = performance.now();
      if (now - lastLandNag > 6000) {
        lastLandNag = now;
        landNag?.();
      }
    }
  } else if (v.type === 'plane') {
    v.speed += throttle * def.accel * dt;
    v.speed -= v.speed * 0.15 * dt;
    // The autopilot brakes on the runway after touching down
    if (ap?.brake && v.alt < 0.5) v.speed -= v.speed * 1.6 * dt;
    v.speed = Math.max(0, Math.min(max, v.speed));
    const lift = v.speed > def.topSpeed * 0.45;
    if (lift && climb > 0) v.alt += 9 * dt;
    // The autopilot dives a little more steeply on its approach to the runway
    if (climb < 0 && v.alt > 0) v.alt -= (ap ? 13 : 9) * dt;
    if (!lift) v.alt -= 6 * dt;
    v.alt = Math.max(0, Math.min(CEILING, v.alt));
    // Touch down only at an airfield or on the water: over the city the plane holds a little height
    const canLand = inAirport(v.pos.x, v.pos.z) || rt.collision.inWater(v.pos.x, v.pos.z, 2);
    if (!canLand && v.alt < 5 && (v.alt > 0.5 || v.speed > 1)) {
      v.alt = Math.max(v.alt, 5);
      const now = performance.now();
      if (now - lastLandNag > 6000) {
        lastLandNag = now;
        landNag?.();
      }
    }
  } else {
    const braking = isDown('jump') || virtual.jump || !!ap?.brake;
    // In a car that can drift, the brake while steering at speed is a handbrake slide, not a stop
    handbrake = !!def.drift && !ap && braking && v.speed > DRIFT_MIN_SPEED;
    if (handbrake && steer !== 0) v.speed -= def.accel * 0.12 * dt;
    else if (braking) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), def.accel * 2.2 * dt);
    else v.speed += throttle * def.accel * dt;
    // Rolling resistance / water drag
    const drag = v.type === 'boat' ? 0.6 : 0.35;
    if (throttle === 0 && !braking) v.speed -= v.speed * drag * dt;
    v.speed = Math.max(-max * 0.35, Math.min(max, v.speed));
  }

  let turnScale = Math.max(-1, Math.min(1, v.speed / (def.topSpeed * 0.25)));
  // Boats can pivot on the spot under power, so you can always turn away from the shore
  if (v.type === 'boat' && throttle !== 0 && Math.abs(turnScale) < 0.45) turnScale = 0.45 * Math.sign(throttle);
  // The helicopter turns on the spot once it's off the ground
  if (v.type === 'heli') turnScale = v.alt > 0.5 ? 1 : 0;
  // The sleigh and the reindeer can turn on the spot in the air
  if ((v.type === 'sleigh' || v.type === 'reindeer') && v.alt > 0.5) turnScale = Math.max(Math.abs(turnScale), 0.6) * (v.speed < -0.3 ? -1 : 1);
  v.yaw += steer * def.turn * dt * turnScale;
  // Drifting: the nose swings past the way the car is going, which lags behind by the slip angle
  if (def.drift) {
    const d = driftStep(v.slip ?? 0, { speed: v.speed, steer, throttle, handbrake, topSpeed: def.topSpeed, turn: def.turn }, dt);
    v.yaw += d.yawRate * dt;
    v.slip = d.slip;
    v.speed -= d.scrub;
    v.drifting = d.drifting;
  }
  const travel = v.yaw - (v.slip ?? 0);

  const prevX = v.pos.x;
  const prevZ = v.pos.z;
  v.pos.x += Math.sin(travel) * v.speed * dt;
  v.pos.z += Math.cos(travel) * v.speed * dt;

  if (v.type === 'boat') {
    // Piers and moored things block boats too
    const b = { x: v.pos.x, y: -0.15, z: v.pos.z };
    if (rt.collision.resolve(b, boatRadius(v.itemId), 1.6, 0.6)) {
      v.pos.x = b.x;
      v.pos.z = b.z;
      v.speed *= 0.7;
    }
    if (!rt.collision.inWater(v.pos.x, v.pos.z, 1.2)) {
      v.pos.x = prevX;
      v.pos.z = prevZ;
      v.speed *= -0.25;
    }
    v.pos.y = -0.15;
  } else {
    // On the ground the plane taxis only on the airfield or the water
    if (v.type === 'plane' && v.alt < 0.5 && !inAirport(v.pos.x, v.pos.z) && !rt.collision.inWater(v.pos.x, v.pos.z, 2) && (inAirport(prevX, prevZ) || rt.collision.inWater(prevX, prevZ, 2))) {
      v.pos.x = prevX;
      v.pos.z = prevZ;
      v.speed *= -0.2;
    }
    const p = { x: v.pos.x, y: airborne(v.type) ? v.alt : 0, z: v.pos.z };
    const want = Math.hypot(p.x - prevX, p.z - prevZ);
    const hit = rt.collision.resolve(p, RADIUS[v.type], 1.6, 0.3);
    // Land vehicles stay out of water (the seaplane has floats and may taxi on it); the sleigh and
    // the reindeer can cross it in the air
    const overhead = (v.type === 'sleigh' || v.type === 'reindeer') && v.alt > 0.5;
    if (!flies(v.type) && !overhead && rt.collision.inWater(p.x, p.z, -RADIUS[v.type])) {
      p.x = prevX;
      p.z = prevZ;
      v.speed *= -0.3;
    } else if (hit && want > 1e-4) {
      // Slow down by how much the wall actually blocked us: scraping along it barely costs
      // speed, driving straight into it stops you.
      const got = Math.hypot(p.x - prevX, p.z - prevZ) / want;
      if (got < 0.95) {
        v.speed *= Math.max(0.3, got);
        // A wall straightens out a slide
        v.slip = 0;
      }
    }
    v.pos.x = p.x;
    v.pos.z = p.z;
    v.pos.y = airborne(v.type) ? v.alt : 0;
  }
  // Safety net: a boat or aircraft that is trying to go but barely moving (wedged against a tower
  // or a pier) or that ends up inside a building gets moved to the nearest open air or water.
  const canStick = v.type === 'boat' || airborne(v.type);
  const aloft = !airborne(v.type) || v.alt > 0.5;
  // Only pushing along counts: hovering, climbing or settling straight down is not being stuck
  const trying = ap ? ap.throttle > 0.3 : Math.abs(throttle) > 0.3;
  const moved = Math.hypot(v.pos.x - prevX, v.pos.z - prevZ) / Math.max(dt, 1e-3);
  const inside = airborne(v.type) && aloft && buriedIn(v.pos.x, v.pos.z, v.alt, RADIUS[v.type]);
  if (canStick && aloft && ((trying && moved < 1.5) || inside)) stuckFor += dt;
  else stuckFor = Math.max(0, stuckFor - dt * 2);
  if (stuckFor > (inside ? 0.35 : 1.5)) {
    stuckFor = 0;
    if (unstick()) unstuckNag?.();
  }
  rt.playerSpeed = Math.abs(v.speed);
}

/** Inside a building's box at this height (not just touching its side). */
function buriedIn(x: number, z: number, alt: number, r: number): boolean {
  const m = r * 0.5;
  return rt.collision.query(x - m, x + m, z - m, z + m).some((b) => b.minY < alt + 0.5 && b.maxY > alt + 1 && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
}

/** Free of every building within r of the point at this height. */
function openAt(x: number, z: number, alt: number, r: number): boolean {
  return !rt.collision.query(x - r, x + r, z - r, z + r).some((b) => b.minY < alt + 1.6 && b.maxY > alt + 0.3);
}

/**
 * Moves the boat or aircraft you're in to the nearest open space: up over the rooftops for an
 * aircraft (or sideways if they're too tall), the nearest clear water for a boat. On a trip it
 * prefers spots toward the next waypoint and points you at it.
 */
export function unstick(): boolean {
  const v = rt.vehicle;
  if (!v) return false;
  const r = getRoute();
  const next = r && !r.busy ? r.pts[r.idx] : null;
  const def = vehicleDef(v.itemId);
  const rad = v.type === 'boat' ? boatRadius(v.itemId) : RADIUS[v.type];
  const face = (x: number, z: number) => {
    if (next && Math.hypot(next[0] - x, next[1] - z) > 6) v.yaw = Math.atan2(next[0] - x, next[1] - z);
  };
  if (airborne(v.type)) {
    // Straight up over whatever is in the way, if that's under the ceiling (the reindeer's is low)
    const top = skyTop(v.pos.x, v.pos.z, rad + 4);
    if (top + 6 <= (v.type === 'reindeer' ? REINDEER_CEILING : CEILING)) {
      v.alt = Math.max(v.alt, top + 6);
      v.pos.y = v.alt;
      face(v.pos.x, v.pos.z);
      if (v.type === 'plane' && def) v.speed = Math.max(v.speed, def.topSpeed * 0.6);
      return true;
    }
  }
  // Search rings outward for the closest open spot (nudged toward the way you're going)
  let best: { x: number; z: number; score: number } | null = null;
  const alt = airborne(v.type) ? v.alt : -0.15;
  for (let d = 4; d <= 120 && !best; d += 4) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const x = v.pos.x + Math.sin(a) * d;
      const z = v.pos.z + Math.cos(a) * d;
      const ok = v.type === 'boat' ? rt.collision.inWater(x, z, rad + 6) && openAt(x, z, -0.15, rad + 3) : openAt(x, z, alt, rad + 2);
      if (!ok) continue;
      const toward = next ? ((next[0] - v.pos.x) * Math.sin(a) + (next[1] - v.pos.z) * Math.cos(a)) / (Math.hypot(next[0] - v.pos.x, next[1] - v.pos.z) || 1) : 0;
      const score = d - toward * 3;
      if (!best || score < best.score) best = { x, z, score };
    }
  }
  if (!best) return false;
  v.pos.x = best.x;
  v.pos.z = best.z;
  if (next) face(best.x, best.z);
  else if (v.type === 'boat') {
    // No route to follow: point out toward the open middle of this stretch of water
    const w = (rt.collision.water ?? []).find((r) => best.x >= r.minX && best.x <= r.maxX && best.z >= r.minZ && best.z <= r.maxZ);
    if (w) {
      const wide = w.maxX - w.minX > w.maxZ - w.minZ;
      // Across the narrow way, toward the middle: that's where the open water is
      const cx = wide ? best.x : (w.minX + w.maxX) / 2;
      const cz = wide ? (w.minZ + w.maxZ) / 2 : best.z;
      if (Math.hypot(cx - best.x, cz - best.z) > 2) v.yaw = Math.atan2(cx - best.x, cz - best.z);
    }
  }
  if (v.type === 'boat') v.speed = 0;
  else if (v.type === 'plane' && def) v.speed = Math.max(v.speed, def.topSpeed * 0.6);
  else v.speed = 0;
  return true;
}
