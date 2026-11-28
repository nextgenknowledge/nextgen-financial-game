/**
 * Sea and air routes between the cities. Boats and the seaplane or helicopter don't jump between
 * cities: you leave through a gate at the edge of the city (the open end of the harbour for boats,
 * the city limits for aircraft), cross an open stretch of sea or sky that follows the real-world
 * direction between the two places, then come in through the matching gate of the next city and
 * follow the route to its dock or runway.
 *
 * Pure layout here (tested in tests/routes.test.ts). The legs are driven by src/engine/route.ts,
 * the open stretch is drawn by src/world/VoyageScene.tsx and the trips are started from the HUD.
 */
import type { CityDef } from './content';
import type { LocationId } from './types';
import { AIRPORT, AIRPORT_WEST } from './airport';
import { STADIUM } from './speedway';

export type RouteMode = 'sea' | 'air';
/** A waypoint: x, z and the height to fly through it (0 on the water). */
export type RoutePoint = [number, number, number];
export type Side = 'east' | 'west' | 'north' | 'south';

/** Where each place sits on the globe. Fin-City Park is the game's own island, out in the Atlantic. */
export const GLOBE: Record<LocationId, { lon: number; lat: number }> = {
  'san-francisco': { lon: -122.4, lat: 37.8 },
  'new-york': { lon: -74.0, lat: 40.7 },
  park: { lon: -40, lat: 31 },
  london: { lon: -0.1, lat: 51.5 },
  'hong-kong': { lon: 114.2, lat: 22.3 },
  singapore: { lon: 103.8, lat: 1.3 },
};

/** Great-circle distance in kilometres. */
export function distanceKm(a: LocationId, b: LocationId): number {
  const p = GLOBE[a];
  const q = GLOBE[b];
  const r = Math.PI / 180;
  const dLat = (q.lat - p.lat) * r;
  const dLon = (q.lon - p.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(q.lat * r) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/**
 * Which way to head on the map from a to b, as a unit vector in game axes (east is +x, north is
 * -z, as on the in-game map). Longitude wraps, so San Francisco to Hong Kong heads west over the
 * Pacific rather than east across America.
 */
export function heading(a: LocationId, b: LocationId): { x: number; z: number } {
  const p = GLOBE[a];
  const q = GLOBE[b];
  let dLon = q.lon - p.lon;
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;
  const x = dLon * Math.cos((((p.lat + q.lat) / 2) * Math.PI) / 180);
  const z = -(q.lat - p.lat);
  const len = Math.hypot(x, z) || 1;
  return { x: x / len, z: z / len };
}

/** How long the open stretch is in game metres: longer trips take longer, within a playable range. */
export function voyageLength(km: number): number {
  return Math.round(Math.max(900, Math.min(2000, 700 + km * 0.09)));
}

const SIDE_DIR: Record<Side, { x: number; z: number }> = { east: { x: 1, z: 0 }, west: { x: -1, z: 0 }, north: { x: 0, z: -1 }, south: { x: 0, z: 1 } };

/** The city's walkable limits (the same as the scene's collision bounds) and the edge of the city itself. */
export function cityBounds(def: CityDef) {
  const edge = def.id === 'park' ? def.half + 20 : def.half + 16;
  const north = def.landmarks.some((l) => l.type === 'speedway') ? Math.min(-edge, STADIUM.minZ) : -edge;
  return { minX: AIRPORT_WEST, maxX: edge, minZ: north, maxZ: edge, edge };
}

export interface Gate {
  side: Side;
  x: number;
  z: number;
  /** Facing out of the city (the way to leave). */
  yaw: number;
}

const yawOf = (d: { x: number; z: number }) => Math.atan2(d.x, d.z);
const INSET = 10;

/**
 * Harbour mouths: wherever a stretch of water runs on past the edge of the city, a boat can sail
 * out that way. The gate sits a little inside the limits, mid-channel.
 */
export function seaGates(def: CityDef): Gate[] {
  const b = cityBounds(def);
  const gates: Gate[] = [];
  for (const w of def.water) {
    const r = { minX: w.x - w.w / 2, maxX: w.x + w.w / 2, minZ: w.z - w.d / 2, maxZ: w.z + w.d / 2 };
    // The part of the water you can actually reach
    const c = { minX: Math.max(r.minX, b.minX), maxX: Math.min(r.maxX, b.maxX), minZ: Math.max(r.minZ, b.minZ), maxZ: Math.min(r.maxZ, b.maxZ) };
    const mx = (c.minX + c.maxX) / 2;
    const mz = (c.minZ + c.maxZ) / 2;
    if (r.maxX >= b.edge - 2) gates.push({ side: 'east', x: c.maxX - INSET, z: mz, yaw: yawOf(SIDE_DIR.east) });
    if (r.minX <= -b.edge + 2) gates.push({ side: 'west', x: c.minX + INSET, z: mz, yaw: yawOf(SIDE_DIR.west) });
    if (r.minZ <= -b.edge + 2) gates.push({ side: 'north', x: mx, z: c.minZ + INSET, yaw: yawOf(SIDE_DIR.north) });
    if (r.maxZ >= b.edge - 2) gates.push({ side: 'south', x: mx, z: c.maxZ - INSET, yaw: yawOf(SIDE_DIR.south) });
  }
  return gates;
}

export const AIR_ALT = 62;

/** Where aircraft cross the city limits: the middle of each edge, up high. */
export function airGates(def: CityDef): Gate[] {
  const b = cityBounds(def);
  const i = 16;
  return [
    { side: 'east', x: b.maxX - i, z: 0, yaw: yawOf(SIDE_DIR.east) },
    { side: 'west', x: b.minX + i, z: 0, yaw: yawOf(SIDE_DIR.west) },
    { side: 'north', x: 0, z: b.minZ + i, yaw: yawOf(SIDE_DIR.north) },
    { side: 'south', x: 0, z: b.maxZ - i, yaw: yawOf(SIDE_DIR.south) },
  ];
}

/** The gate that best faces a direction. Arrivals by air never come in over the airfield itself. */
export function bestGate(gates: Gate[], dir: { x: number; z: number }, avoid?: Side): Gate | null {
  let best: Gate | null = null;
  let score = -Infinity;
  for (const g of gates) {
    if (g.side === avoid && gates.some((o) => o.side !== avoid)) continue;
    const d = SIDE_DIR[g.side];
    const s = d.x * dir.x + d.z * dir.z;
    if (s > score) {
      score = s;
      best = g;
    }
  }
  return best;
}

/** Whether a place has a harbour you can sail out of. */
export const canSail = (def: CityDef) => seaGates(def).length > 0;

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
const inRect = (r: Rect, x: number, z: number, m = 0) => x > r.minX - m && x < r.maxX + m && z > r.minZ - m && z < r.maxZ + m;

/** Splits a straight run into steps about `step` metres apart (not counting the start). */
function subdivide(a: [number, number], b: [number, number], step: number, alt = 0): RoutePoint[] {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n, alt] as RoutePoint);
}

/**
 * A buoy line across the city's water from one point to another, through the overlap where two
 * stretches of water meet (the park's lake and its channel to the sea).
 */
export function waterPath(def: CityDef, from: [number, number], to: [number, number], step = 34): RoutePoint[] {
  const b = cityBounds(def);
  const rects: Rect[] = def.water.map((w) => {
    const r = { minX: w.x - w.w / 2, maxX: w.x + w.w / 2, minZ: w.z - w.d / 2, maxZ: w.z + w.d / 2 };
    return { minX: Math.max(r.minX, b.minX), maxX: Math.min(r.maxX, b.maxX), minZ: Math.max(r.minZ, b.minZ), maxZ: Math.min(r.maxZ, b.maxZ) };
  });
  const ra = rects.find((r) => inRect(r, from[0], from[1], 2));
  const rb = rects.find((r) => inRect(r, to[0], to[1], 2));
  const pts: RoutePoint[] = [];
  let at = from;
  if (ra && rb && ra !== rb) {
    const o = { minX: Math.max(ra.minX, rb.minX), maxX: Math.min(ra.maxX, rb.maxX), minZ: Math.max(ra.minZ, rb.minZ), maxZ: Math.min(ra.maxZ, rb.maxZ) };
    if (o.minX <= o.maxX && o.minZ <= o.maxZ) {
      // Line up with the channel inside the first stretch, then go through the opening
      const cx = (o.minX + o.maxX) / 2;
      const cz = (o.minZ + o.maxZ) / 2;
      const ax = Math.max(ra.minX + 6, Math.min(ra.maxX - 6, cx));
      const az = Math.max(ra.minZ + 6, Math.min(ra.maxZ - 6, cz));
      const bx = Math.max(rb.minX + 6, Math.min(rb.maxX - 6, cx));
      const bz = Math.max(rb.minZ + 6, Math.min(rb.maxZ - 6, cz));
      pts.push(...subdivide(at, [ax, az], step));
      pts.push([bx, bz, 0]);
      at = [bx, bz];
    }
  }
  pts.push(...subdivide(at, to, step));
  return pts;
}

/** Points through the city sky out to a gate. */
export function airLeave(from: [number, number], gate: Gate): RoutePoint[] {
  return subdivide(from, [gate.x, gate.z], 70, AIR_ALT);
}

/** The runway: touch down at its east end heading west, then roll out. */
export const RUNWAY_APPROACH: RoutePoint[] = [
  [-70, AIRPORT.runway.z, 52],
  [-118, AIRPORT.runway.z, 24],
  [-150, AIRPORT.runway.z, 4],
  [-196, AIRPORT.runway.z, 0],
];

/** Points from an arrival gate in the sky to the airfield. The helicopter settles on the apron. */
export function airArrive(gate: Gate, heli: boolean): RoutePoint[] {
  const first = RUNWAY_APPROACH[0];
  const pts = subdivide([gate.x, gate.z], [first[0], first[1]], 70, AIR_ALT);
  pts.pop();
  if (heli) return [...pts, [-90, AIRPORT.runway.z, 40], [-150, AIRPORT.runway.z, 14], [-185, AIRPORT.runway.z, 0]];
  return [...pts, ...RUNWAY_APPROACH];
}

/** A tiny seeded random generator so a route looks the same every trip. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function routeSeed(a: LocationId, b: LocationId) {
  const k = [a, b].sort().join('>');
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Sideways drift of the open-water route at a distance along it. */
export function voyageX(z: number, seed: number) {
  const ph = (seed % 628) / 100;
  return Math.sin(-z / 260 + ph) * 46 + Math.sin(-z / 97 + ph * 2) * 12;
}

/**
 * The open stretch: it starts at the origin (0, 0) and runs north (-z) for `length` metres,
 * weaving gently so there is some steering to do. Aircraft rise and dip a little along it.
 */
export function voyagePoints(length: number, seed: number, mode: RouteMode): RoutePoint[] {
  const n = Math.round(length / 90);
  return Array.from({ length: n }, (_, i) => {
    const z = -((i + 1) * length) / n;
    const alt = mode === 'air' ? AIR_ALT - 8 + Math.sin(i * 0.9 + seed) * 10 : 0;
    return [voyageX(z, seed), z, Math.round(alt)] as RoutePoint;
  });
}

/** Share of the whole trip done, from the leg and how far along it you are (0 … 1 each). */
export function tripProgress(phase: 'leave' | 'voyage' | 'arrive', legFrac: number) {
  const f = Math.max(0, Math.min(1, legFrac));
  return phase === 'leave' ? f * 0.1 : phase === 'voyage' ? 0.1 + f * 0.8 : 0.9 + f * 0.1;
}
