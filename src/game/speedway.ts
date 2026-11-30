/**
 * Fin City Grand Prix Circuit: a big road course past the park's north edge, about 1.5 km a lap.
 * A long main straight with the grandstand and pit building, a fast double-left at turn one, the
 * esses, a chicane on the back straight, a tight hairpin and a sweeping last corner onto the
 * straight. The park road runs north through a gap in the grandstand onto the main straight.
 * Drive through the start line, the gold arches in order and back over the line to set a lap time.
 * Pure layout and lap logic here (tested in tests/speedway.test.ts); the circuit is drawn in
 * src/world/builders/speedway.ts and timed by src/ui/hud/Speedway.tsx.
 */

/** Control points of the centre line, in driving order (a closed curve through them). */
const CONTROL: [number, number][] = [
  [-150, -200], [60, -200], [110, -207], [125, -244], [108, -284], [70, -292], [30, -304], [15, -336],
  [35, -368], [90, -382], [120, -416], [105, -456], [40, -468], [0, -468], [-20, -458], [-45, -458],
  [-65, -468], [-150, -468], [-215, -456], [-232, -416], [-205, -382], [-150, -391], [-112, -379],
  [-100, -359], [-112, -338], [-145, -329], [-200, -324], [-235, -290], [-225, -238], [-190, -207],
];

export const TRACK = {
  width: 16,
  /** Grass run-off between the tarmac edge and the barriers. */
  runoff: 6,
  /** The main straight's line (z) and the park road that meets it. */
  mainZ: -200,
} as const;
/** Centre line to the barriers. */
export const BARRIER = TRACK.width / 2 + TRACK.runoff;

/** Centripetal Catmull-Rom through four points, at t in [0, 1] between p1 and p2. */
function catmull(p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], t: number): [number, number] {
  const tj = (ti: number, a: [number, number], b: [number, number]) => ti + Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
  const t0 = 0;
  const t1 = tj(t0, p0, p1);
  const t2 = tj(t1, p1, p2);
  const t3 = tj(t2, p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a: [number, number], b: [number, number], ta: number, tb: number): [number, number] => [
    ((tb - tt) * a[0] + (tt - ta) * b[0]) / (tb - ta),
    ((tb - tt) * a[1] + (tt - ta) * b[1]) / (tb - ta),
  ];
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  return lerp(lerp(a1, a2, t0, t2), lerp(a2, a3, t1, t3), t1, t2);
}

/** The centre line as a closed polyline, a point every ~2 m. */
export const PATH: { x: number; z: number }[] = (() => {
  const out: { x: number; z: number }[] = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    const k = Math.max(4, Math.floor(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2));
    for (let j = 0; j < k; j++) {
      const [x, z] = catmull(p0, p1, p2, p3, j / k);
      out.push({ x, z });
    }
  }
  return out;
})();

/** Distance along the line at each PATH point, and the length of a lap. */
const CUM: number[] = [];
export const LAP_LENGTH = (() => {
  let s = 0;
  for (let i = 0; i < PATH.length; i++) {
    CUM.push(s);
    const a = PATH[i];
    const b = PATH[(i + 1) % PATH.length];
    s += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return s;
})();

/** Point on the line `s` metres round from PATH[0], `off` metres to the right, and its heading (atan2(dx, dz)). */
export function trackPoint(s: number, off = 0): { x: number; z: number; dir: number } {
  s = ((s % LAP_LENGTH) + LAP_LENGTH) % LAP_LENGTH;
  let lo = 0;
  let hi = PATH.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (CUM[mid] <= s) lo = mid;
    else hi = mid - 1;
  }
  const a = PATH[lo];
  const b = PATH[(lo + 1) % PATH.length];
  const segLen = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const t = (s - CUM[lo]) / segLen;
  const dx = (b.x - a.x) / segLen;
  const dz = (b.z - a.z) / segLen;
  // Right of the driving direction (driving east, right is south, +z)
  return { x: a.x + (b.x - a.x) * t - dz * off, z: a.z + (b.z - a.z) * t + dx * off, dir: Math.atan2(dx, dz) };
}

/** How sharply the line bends at `s` (1 / radius), from points a few metres either side. */
export function curvature(s: number): number {
  const a = trackPoint(s - 4);
  const b = trackPoint(s);
  const c = trackPoint(s + 4);
  const ab = Math.hypot(b.x - a.x, b.z - a.z);
  const bc = Math.hypot(c.x - b.x, c.z - b.z);
  const ac = Math.hypot(c.x - a.x, c.z - a.z);
  const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  return ab * bc * ac > 0 ? (2 * cross) / (ab * bc * ac) : 0;
}

/** Arc length of the PATH point nearest (x, z). */
export function nearestS(x: number, z: number): number {
  let best = Infinity;
  let bi = 0;
  for (let i = 0; i < PATH.length; i++) {
    const d = (PATH[i].x - x) ** 2 + (PATH[i].z - z) ** 2;
    if (d < best) {
      best = d;
      bi = i;
    }
  }
  return CUM[bi];
}

const bbox = PATH.reduce((b, p) => ({ minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minZ: Math.min(b.minZ, p.z), maxZ: Math.max(b.maxZ, p.z) }), {
  minX: Infinity,
  maxX: -Infinity,
  minZ: Infinity,
  maxZ: -Infinity,
});

/** Everything the circuit covers (track, run-off, grandstand and the hills round it stay outside). */
export const STADIUM = {
  minX: Math.floor(bbox.minX - BARRIER - 8),
  maxX: Math.ceil(bbox.maxX + BARRIER + 8),
  minZ: Math.floor(bbox.minZ - BARRIER - 8),
  maxZ: Math.ceil(bbox.maxZ + BARRIER + 22),
} as const;

export function inStadium(x: number, z: number, m = 0): boolean {
  return x > STADIUM.minX - m && x < STADIUM.maxX + m && z > STADIUM.minZ - m && z < STADIUM.maxZ + m;
}

/** Distance from a point to the track's centre line. */
export function trackDist(x: number, z: number): number {
  if (x < bbox.minX - 60 || x > bbox.maxX + 60 || z < bbox.minZ - 60 || z > bbox.maxZ + 60) return 60;
  let best = Infinity;
  for (let i = 0; i < PATH.length; i++) {
    const a = PATH[i];
    const b = PATH[(i + 1) % PATH.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** On (or right beside) the tarmac, with `m` metres to spare. */
export function onTrack(x: number, z: number, m = 0): boolean {
  return trackDist(x, z) < TRACK.width / 2 + m;
}

/** Where the start line sits, metres round the lap from PATH[0] (on the main straight, east of the park road). */
const START_S = nearestS(30, TRACK.mainZ);
/** The gold arches, in driving order, each at the corner it's named after. */
const ARCHES: [string, number, number][] = [
  ['Turn 1', 125, -244],
  ['The Esses', 15, -336],
  ['Back straight', 62, -468],
  ['Chicane', -32, -458],
  ['Hairpin', -100, -359],
  ['Last corner', -232, -268],
];

/** Start line, then the gold arches, in driving order. */
export const CHECKPOINTS: { x: number; z: number; s: number; name: string }[] = [
  { name: 'Start', s: START_S },
  ...ARCHES.map(([name, x, z]) => ({ name, s: nearestS(x, z) })),
].map(({ name, s }) => {
  const p = trackPoint(s);
  return { x: p.x, z: p.z, s, name };
});
export const CHECK_R = 11;

/** The park road onto the circuit: north from the park's road end to the main straight. */
export const ACCESS = { x: 0, fromZ: -152, toZ: TRACK.mainZ + TRACK.width / 2, halfWidth: 5 } as const;

export type Lap = { next: number; start: number } | null;
export type LapEvent = { type: 'start' } | { type: 'check'; index: number } | { type: 'lap'; time: number } | null;

/**
 * Advance the lap state for a vehicle at (x, z) at time `now` (seconds). The lap starts the first
 * time you cross the line, each arch must be passed in order, and crossing the line again after
 * the last arch finishes the lap and starts the next one.
 */
export function stepLap(lap: Lap, x: number, z: number, now: number): { lap: Lap; ev: LapEvent } {
  const near = (i: number) => Math.hypot(x - CHECKPOINTS[i].x, z - CHECKPOINTS[i].z) < CHECK_R;
  if (!lap) return near(0) ? { lap: { next: 1, start: now }, ev: { type: 'start' } } : { lap, ev: null };
  if (lap.next === 0) {
    if (near(0)) return { lap: { next: 1, start: now }, ev: { type: 'lap', time: now - lap.start } };
    return { lap, ev: null };
  }
  if (near(lap.next)) {
    const index = lap.next;
    return { lap: { ...lap, next: (lap.next + 1) % CHECKPOINTS.length }, ev: { type: 'check', index } };
  }
  return { lap, ev: null };
}

/** 41.27 → "0:41.3" */
export function lapClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

/** XP for a lap: something for every lap (a few a day), more for a new best. */
export const LAP_XP = 15;
export const RECORD_XP = 30;
export const XP_LAPS_PER_DAY = 5;
