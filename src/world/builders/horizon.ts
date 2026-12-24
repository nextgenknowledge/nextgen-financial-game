/**
 * What lies beyond the edge of each place. Every city stands in its own country: New York's canyon
 * of towers runs on to a river and low brick neighbourhoods, London is rooftops and spires with a
 * few towers, Hong Kong climbs green mountains round a harbour, San Francisco's painted houses
 * step up hills beside a great red bridge, Singapore is towers standing in trees by a sea full of
 * ships, and the park lies among farms, woods and snowy peaks.
 *
 * All of it goes into the `far` mesh: no shadows, one draw call.
 */
import * as THREE from 'three';
import { cylinder, sphere, trs, type VoxelBuilder } from '@/engine/voxel';
import type { CityDef } from '@/game/content';
import type { Rng } from '@/game/rng';
import type { Rect } from './sceneBuilder';

type Blocked = (x: number, z: number, m?: number) => boolean;
interface Ctx {
  b: VoxelBuilder;
  rng: Rng;
  /** Water, the airfield and the race circuit. */
  blocked: Blocked;
  H: number;
}

/** The sea as you see it: wider than the stretch you can sail (which stays in the city data). */
const SEA: Record<string, Rect[]> = {
  'new-york': [{ minX: 104, maxX: 192, minZ: -330, maxZ: 330 }],
  london: [{ minX: -330, maxX: 330, minZ: -154, maxZ: -103 }],
  'hong-kong': [{ minX: -330, maxX: 330, minZ: -238, maxZ: -104 }],
  'san-francisco': [{ minX: -330, maxX: 330, minZ: -252, maxZ: -104 }],
  singapore: [{ minX: -330, maxX: 330, minZ: -330, maxZ: -107 }],
};
export function seaView(def: CityDef, water: Rect[]): Rect[] {
  return SEA[def.id] ?? water;
}

/* ───────── Shapes ───────── */

let prismGeo: THREE.BufferGeometry | null = null;
/** A gable roof: 1 × 1 × 1, ridge along x, sitting on y = 0. */
export function prism() {
  if (prismGeo) return prismGeo;
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0, 1);
  s.closePath();
  prismGeo = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  return prismGeo;
}
const pyramid = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
const dome = new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);

function gable(b: VoxelBuilder, x: number, y: number, z: number, w: number, h: number, d: number, rot: number, color: string, tex = 'slate') {
  b.geom(prism(), trs(x, y, z, 0, rot, 0, w, h, d), color, tex);
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(0, 1, x - ix);
  const fz = smooth(0, 1, z - iz);
  const a = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * fx;
  const c = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * fx;
  return a + (c - a) * fz;
}
/** Mountain ridges: sharp crests, rounded valleys. */
const ridged = (x: number, z: number) => (1 - Math.abs(noise(x, z) * 2 - 1)) * 0.65 + (1 - Math.abs(noise(x * 2.3 + 7, z * 2.3) * 2 - 1)) * 0.25 + noise(x * 5.1, z * 5.1) * 0.1;

/** How clear of blocked ground a spot is: 0 on it, 1 from `m` metres away. */
function clearance(blocked: Blocked, x: number, z: number, m: number) {
  if (blocked(x, z, 2)) return 0;
  for (let k = 1; k <= 4; k++) if (blocked(x, z, 2 + (m * k) / 4)) return (k - 1) / 4 + 0.05;
  return 1;
}

/** A ring of land from r0 to r1 round the city, shaped by `height` and coloured by `color`. */
function land(c: Ctx, r0: number, r1: number, height: (x: number, z: number, r: number) => number, color: (x: number, z: number, h: number, steep: number) => string, tex = 'leaves', segA = 132, segR = 15) {
  const cache: number[] = [];
  const px = (i: number, j: number) => {
    const a = (i / segA) * Math.PI * 2;
    // Squared-off ring, so it follows the city's edge
    const r = r0 + ((r1 - r0) * j) / segR;
    const k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const f = r * (k * 0.55 + 0.45 * Math.min(1.15, k));
    return [Math.cos(a) * f, Math.sin(a) * f] as const;
  };
  const h = (i: number, j: number) => {
    const key = (i % segA) * 100 + j;
    if (cache[key] === undefined) {
      const [x, z] = px(i, j);
      cache[key] = j === 0 ? 0 : height(x, z, Math.hypot(x, z)) * clearance(c.blocked, x, z, 40);
    }
    return cache[key];
  };
  const pos: number[] = [];
  const col: number[] = [];
  const cc = new THREE.Color();
  const put = (i: number, j: number, steep: number) => {
    const [x, z] = px(i, j);
    const y = h(i, j);
    pos.push(x, y - 0.4, z);
    cc.set(color(x, z, y, steep)).multiplyScalar(0.92 + hash(i * 3.1, j * 7.7) * 0.16);
    col.push(cc.r, cc.g, cc.b);
  };
  for (let i = 0; i < segA; i++)
    for (let j = 0; j < segR; j++) {
      const hs = [h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)];
      if (Math.max(...hs) < 0.5) continue;
      const steep = (Math.max(...hs) - Math.min(...hs)) / ((r1 - r0) / segR);
      put(i, j, steep); put(i, j + 1, steep); put(i + 1, j, steep);
      put(i + 1, j, steep); put(i, j + 1, steep); put(i + 1, j + 1, steep);
    }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // Faces must look up whichever way the ring was wound
  const n = g.getAttribute('normal');
  if (n.getY(0) < 0) {
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]];
    for (let i = 0; i < col.length; i += 9) for (let k = 0; k < 3; k++) [col[i + 3 + k], col[i + 6 + k]] = [col[i + 6 + k], col[i + 3 + k]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
  }
  c.b.geom(g, new THREE.Matrix4(), null, tex);
}

const GREENS = ['#3d6a34', '#47763a', '#35602f', '#528040', '#2f5a30'];

/** A clump of tree crowns seen from afar. */
function wood(c: Ctx, x: number, y: number, z: number, n: number, spread: number, size: [number, number], greens = GREENS) {
  for (let k = 0; k < n; k++) {
    const r = c.rng.range(size[0], size[1]);
    const tx = x + c.rng.range(-spread, spread);
    const tz = z + c.rng.range(-spread, spread);
    if (c.blocked(tx, tz, 3)) continue;
    c.b.geom(sphere(1, 6, 4), trs(tx, y + r * 0.62, tz, 0, k, 0, r, r * 0.82, r), c.rng.pick(greens), 'leaves');
  }
}

/** Visits spots along square rings round the city, a building's width apart. */
function rings(c: Ctx, dists: number[], step: (ring: number) => number, at: (x: number, z: number, rot: number, ring: number, side: number) => void, clear = 9) {
  dists.forEach((dist, ring) => {
    for (let side = 0; side < 4; side++)
      for (let t = -dist + (side % 2) * 6; t < dist; t += step(ring)) {
        const x = side === 0 ? t : side === 1 ? t : side === 2 ? -dist : dist;
        const z = side === 0 ? -dist : side === 1 ? dist : t;
        if (c.blocked(x, z, clear)) continue;
        // Front door toward the city
        at(x, z, side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? Math.PI / 2 : -Math.PI / 2, ring, side);
      }
  });
}

type Crown = 'flat' | 'plant' | 'spire' | 'pyramid' | 'slope' | 'stepped' | 'dome' | 'fins';
/** A distant tower with a real outline: optional setbacks and one of several crowns. */
function tower(c: Ctx, x: number, z: number, w: number, d: number, h: number, color: string, tex: string, o: { rot?: number; steps?: number; crown?: Crown; accent?: string } = {}) {
  const { b, rng } = c;
  const { rot = 0, steps = 0, crown = 'plant', accent = '#8d939c' } = o;
  let y = 0;
  let tw = w;
  let td = d;
  const parts = steps + 1;
  for (let k = 0; k < parts; k++) {
    const share = parts === 1 ? 1 : k === 0 ? 0.52 : 0.48 / steps;
    const th = h * share;
    b.box(x, y + th / 2, z, tw, th, td, color, { rotY: rot, tex, topTex: 'roof-gravel', worldTop: false });
    if (steps) b.box(x, y + th - 0.4, z, tw + 0.5, 0.9, td + 0.5, new THREE.Color(color).multiplyScalar(1.12), { rotY: rot, ao: false });
    y += th;
    if (k < parts - 1) {
      tw *= rng.range(0.7, 0.82);
      td *= rng.range(0.7, 0.82);
    }
  }
  switch (crown) {
    case 'plant':
      b.box(x, y + 1.6, z, tw * 0.55, 3.2, td * 0.5, '#8a8f96', { rotY: rot, tex: 'metal' });
      break;
    case 'spire':
      b.box(x, y + 2, z, tw * 0.5, 4, td * 0.5, color, { rotY: rot, tex: 'stone' });
      b.geom(new THREE.ConeGeometry(tw * 0.13, h * 0.2, 6), trs(x, y + 4 + h * 0.1, z), accent, 'metal');
      break;
    case 'pyramid':
      b.geom(pyramid, trs(x, y, z, 0, rot, 0, tw, tw * 0.9, td), accent, 'metal');
      break;
    case 'slope': {
      b.geom(prism(), trs(x, y, z, 0, rot, 0, tw, tw * 0.45, td), color, tex);
      break;
    }
    case 'stepped':
      for (let k = 0; k < 3; k++) b.box(x, y + 1.4 + k * 2.8, z, tw * (0.76 - k * 0.2), 2.8, td * (0.76 - k * 0.2), k === 2 ? accent : color, { rotY: rot, tex: 'stone' });
      break;
    case 'dome':
      b.geom(dome, trs(x, y, z, 0, 0, 0, tw * 0.42, tw * 0.42, td * 0.42), accent, 'metal');
      break;
    case 'fins':
      for (const s of [-1, 1]) b.box(x + Math.cos(rot) * s * tw * 0.42, y + 3.5, z - Math.sin(rot) * s * tw * 0.42, 0.8, 7, td * 0.9, accent, { rotY: rot, tex: 'metal' });
      break;
  }
  if (h > 70 && crown !== 'spire' && rng.chance(0.5)) b.box(x, y + 6, z, 0.5, 10, 0.5, '#9aa0a8');
}

/** Water tank on legs, the mark of a New York roof. */
function tank(b: VoxelBuilder, x: number, y: number, z: number) {
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(x + dx, y + 1, z + dz, 0.2, 2, 0.2, '#3a3f45');
  b.geom(cylinder(1.4, 1.5, 2.8, 8), trs(x, y + 3.4, z), '#7a5a3e', 'wood');
  b.geom(new THREE.ConeGeometry(1.6, 1.1, 8), trs(x, y + 5.3, z), '#5a4a3a');
}

/** A terrace of brick houses under one slate roof, with a stack of chimneys on every party wall. */
function terraceRow(c: Ctx, x: number, z: number, rot: number, len: number, h: number, brick: string, o: { tex?: string; roof?: string; d?: number; y?: number } = {}) {
  const { b } = c;
  const { tex = 'fac-georgian', roof = '#48545c', d = 10, y = 0 } = o;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  b.box(x, y + h / 2, z, len, h, d, brick, { rotY: rot, tex, topTex: 'slate' });
  b.box(x, y + 1.7, z, len + 0.12, 3.4, d + 0.12, '#e6dfd0', { rotY: rot, tex: 'fac-rustic' });
  gable(b, x, y + h, z, len, 3.4, d + 0.6, rot, roof);
  for (let t = -len / 2; t <= len / 2 + 0.1; t += 6.2) {
    const cx = x + cs * t;
    const cz = z - sn * t;
    b.box(cx, y + h + 2.9, cz, 0.9, 3.4, 2.2, brick, { rotY: rot, tex: 'brick' });
    for (const k of [-0.6, 0, 0.6]) b.box(cx + sn * k, y + h + 5, cz + cs * k, 0.3, 0.8, 0.3, '#b8673f', { rotY: rot });
  }
}

/** Church: stone nave, square tower, tall spire. */
function church(c: Ctx, x: number, y: number, z: number, rot: number, s = 1, stone = '#d9d2c0', spire = '#56626a') {
  const { b } = c;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  b.box(x, y + 4 * s, z, 16 * s, 8 * s, 8 * s, stone, { rotY: rot, tex: 'fac-stone', topTex: 'slate' });
  gable(b, x, y + 8 * s, z, 16 * s, 4.5 * s, 8.6 * s, rot, spire);
  const tx = x + cs * 9.5 * s;
  const tz = z - sn * 9.5 * s;
  b.box(tx, y + 9 * s, tz, 5 * s, 18 * s, 5 * s, stone, { rotY: rot, tex: 'stone' });
  b.box(tx, y + 18.2 * s, tz, 5.8 * s, 0.7 * s, 5.8 * s, stone, { rotY: rot });
  b.geom(new THREE.ConeGeometry(2.7 * s, 17 * s, 8), trs(tx, y + 27 * s, tz), spire, 'slate');
}

/* ───────── The places ───────── */

function newYork(c: Ctx) {
  const { b, rng } = c;
  const brick = ['#8a4a36', '#a8684a', '#b98a6a', '#c9b48f', '#d8cdb4', '#7a4232', '#cdbfa6'];
  const glass = ['#6a8fae', '#7fa3bd', '#54718c', '#8aa0ae', '#4f6a80'];
  // Two peaks, downtown and midtown, with a saddle of lower blocks between them
  const peak = (x: number, z: number) => Math.exp(-((x + 40) ** 2 + (z + 210) ** 2) / 9000) + 0.85 * Math.exp(-((x + 30) ** 2 + (z - 215) ** 2) / 8000) + 0.55 * Math.exp(-((x + 215) ** 2 + (z + 120) ** 2) / 7000);
  rings(c, [c.H + 30, 172, 206, 244], (r) => (r === 0 ? 15 + rng.range(0, 1.5) : 19 + r * 2 + rng.range(0, 7)), (x, z, rot, ring) => {
    if (x > 100) return;
    const p = peak(x, z);
    const w = ring === 0 ? 14.4 : rng.range(13, 22);
    const d = ring === 0 ? 18 : rng.range(14, 24);
    const masonry = rng.chance(ring === 0 ? 0.72 : 0.5);
    const h = ring === 0 ? rng.range(20, 46) : 24 + rng.range(0, 26) + p * rng.range(40, 105);
    if (masonry) {
      tower(c, x, z, w, d, h, rng.pick(brick), h > 60 ? 'fac-stone' : 'fac-brick', { rot, steps: h > 44 ? rng.int(1, 3) : 0, crown: h > 85 ? rng.pick(['spire', 'pyramid', 'stepped']) : h > 50 ? rng.pick(['stepped', 'plant', 'pyramid']) : 'flat', accent: rng.pick(['#5f8a7a', '#c9a24a', '#8d939c']) });
      if (h < 60 && rng.chance(0.75)) tank(b, x + rng.range(-3, 3), h, z + rng.range(-3, 3));
    } else tower(c, x, z, w, d, h * 1.08, rng.pick(glass), 'fac-glass', { rot, steps: rng.chance(0.35) ? 1 : 0, crown: rng.pick(['plant', 'slope', 'fins', 'flat']) });
  }, 11);
  // Heroes of the skyline
  tower(c, -52, -196, 26, 26, 150, '#d8cdb6', 'fac-stone', { steps: 3, crown: 'spire', accent: '#c8ccd4' });
  tower(c, 24, -222, 20, 20, 172, '#9db4c4', 'fac-glass', { steps: 0, crown: 'slope' });
  tower(c, -18, 226, 13, 13, 165, '#e6e2d8', 'fac-office', { crown: 'flat' });
  tower(c, 52, 198, 24, 18, 118, '#5f8a9c', 'fac-glass', { steps: 2, crown: 'fins', accent: '#c8ccd4' });
  // Over the river: brick streets, warehouses, chimneys and a gas holder
  for (let x = 204; x < 300; x += 21)
    for (let z = -290; z < 290; z += 22 + rng.range(0, 6)) {
      const h = rng.range(9, 20) + (rng.chance(0.1) ? 22 : 0);
      b.box(x + rng.range(-2, 2), h / 2, z, 17, h, 18, rng.pick(brick), { tex: rng.chance(0.6) ? 'fac-brick' : 'fac-loft', topTex: 'roof-gravel', worldTop: false });
      if (rng.chance(0.4)) tank(b, x, h, z);
    }
  for (const z of [-150, -141, 128]) {
    b.geom(cylinder(1.6, 2.4, 46, 10), trs(210, 23, z), '#a8563f', 'brick');
    for (const y of [38, 43]) b.geom(cylinder(1.95, 2.0, 2, 10), trs(210, y, z), '#f0ece2');
  }
  b.box(198, 1, 0, 6, 2, 620, '#8f8a7c', { tex: 'stone' });
  // Piers with sheds and ferries tied up alongside
  for (const z of [-190, -110, 118, 176]) {
    b.box(182, 0.4, z, 26, 1, 12, '#8a7a62', { tex: 'wood' });
    b.box(184, 3.4, z, 20, 5, 9, '#5f7f74', { tex: 'metal' });
    gable(b, 184, 5.9, z, 20, 2.4, 9.6, 0, '#7a8488', 'metal');
  }
}

function london(c: Ctx) {
  const { b, rng } = c;
  const bricks = ['#b9a77f', '#a8956c', '#c2b38f', '#9a5a42', '#8a4a38', '#cbbd9c'];
  rings(c, [c.H + 28, 164, 190, 218, 250, 284], (r) => 27 + rng.range(0, 4) + (r > 2 ? 3 : 0), (x, z, rot, ring) => {
    if (z < -100 && z > -160) return;
    if (rng.chance(0.08)) return wood(c, x, 0, z, 6, 9, [3, 5], ['#5f7a45', '#6a8450', '#547040']);
    if (ring > 0 && rng.chance(0.07)) return church(c, x, 0, z, rot + (rng.chance(0.5) ? Math.PI : 0), rng.range(0.9, 1.25));
    const mansion = rng.chance(0.28);
    const h = mansion ? rng.range(15, 20) : rng.range(10.5, 13.5);
    terraceRow(c, x, z, rot + (ring > 0 ? rng.range(-0.12, 0.12) : 0), 25, h, mansion ? rng.pick(['#9a4a36', '#8a3f2e', '#a85a40']) : rng.pick(bricks), { tex: mansion ? 'fac-mansion' : 'fac-georgian', roof: rng.pick(['#48545c', '#525a5e', '#5a4a44']) });
  }, 12);
  // The cathedral: a great lead dome on a drum of columns, two west towers
  const [dx, dz] = [-52, -186];
  b.box(dx, 9, dz, 52, 18, 20, '#e2dccb', { tex: 'fac-stone', topTex: 'slate' });
  b.box(dx, 9, dz, 22, 18, 36, '#e2dccb', { tex: 'fac-stone', topTex: 'slate' });
  b.geom(cylinder(10.5, 11, 12, 24), trs(dx, 24, dz), '#e8e2d2', 'fac-stone');
  for (let k = 0; k < 20; k++) b.geom(cylinder(0.55, 0.6, 9, 6), trs(dx + Math.cos((k / 20) * Math.PI * 2) * 12.2, 23, dz + Math.sin((k / 20) * Math.PI * 2) * 12.2), '#f0ebdd');
  b.geom(cylinder(13, 13, 1.2, 24), trs(dx, 28.2, dz), '#e8e2d2');
  b.geom(dome, trs(dx, 30, dz, 0, 0, 0, 10.6, 13, 10.6), '#8fa3a8', 'metal');
  b.geom(cylinder(1.6, 1.8, 5, 8), trs(dx, 45, dz), '#e8e2d2');
  b.geom(sphere(1, 8, 6), trs(dx, 48.4, dz), '#d9b24a');
  b.box(dx, 51, dz, 0.4, 4, 0.4, '#d9b24a');
  for (const s of [-1, 1]) {
    b.box(dx + 27, 14, dz + s * 9, 7, 28, 7, '#e2dccb', { tex: 'fac-stone' });
    b.geom(new THREE.ConeGeometry(3.2, 8, 8), trs(dx + 27, 32, dz + s * 9), '#8fa3a8', 'metal');
  }
  // The business district: a handful of towers, each a different shape
  const E = 218;
  for (let k = 0; k < 12; k++) {
    const t = k / 12;
    const r = (u: number) => 11 * Math.sin(Math.PI * (0.2 + u * 0.8)) * (1 - u * 0.2);
    b.geom(new THREE.CylinderGeometry(Math.max(0.6, r(t + 1 / 12)), r(t), 7.4, 18, 1), trs(E, 3.7 + k * 7.4, -34), k % 2 ? '#4f7d92' : '#6f9db0', 'fac-glass');
  }
  tower(c, E + 26, -8, 20, 16, 118, '#9fb8c8', 'fac-glass', { crown: 'slope' });
  tower(c, E + 4, 24, 16, 22, 92, '#7f97a4', 'fac-glass', { crown: 'fins', accent: '#aab4ba' });
  for (let k = 0; k < 9; k++) b.box(E + 32, 4.5 + k * 9, 36, 14 + k * 1.1, 9, 18, '#a9bcc4', { tex: 'fac-glass', topTex: 'grass' });
  tower(c, E - 10, 58, 15, 15, 70, '#c9cfd0', 'fac-office', { crown: 'plant' });
  tower(c, E + 20, 74, 18, 14, 84, '#8aa6b4', 'fac-glass', { steps: 1, crown: 'flat' });
  // South bank: the glass spike, and a brick power station with four white chimneys
  b.geom(pyramid, trs(78, 0, -196, 0, 0.5, 0, 26, 146, 26), '#a9c3cf', 'fac-glass');
  b.box(-186, 14, -190, 62, 28, 26, '#9a6248', { tex: 'brick', topTex: 'roof-gravel' });
  for (let k = -28; k <= 28; k += 7) b.box(-186 + k, 14, -176.8, 2, 24, 0.6, '#7a4a38', { tex: 'brick' });
  for (const [sx, sz] of [[-26, -9], [26, -9], [-26, 9], [26, 9]]) {
    b.box(-186 + sx, 18, -190 + sz, 11, 36, 9, '#9a6248', { tex: 'brick' });
    b.geom(cylinder(2.6, 3.4, 30, 14), trs(-186 + sx, 51, -190 + sz), '#efeae0', 'concrete');
  }
  // Low green hills closing the view
  land(c, 262, 345, (x, z, r) => smooth(262, 330, r) * (12 + 16 * noise(x * 0.012, z * 0.012)), (x, z) => (noise(x * 0.05, z * 0.05) > 0.5 ? '#6f8a58' : '#5b7a4a'), 'grass', 96, 6);
}

function hongKong(c: Ctx) {
  const { b, rng } = c;
  const mtn = (x: number, z: number, r: number) => {
    // Peaks to the south, east and west; the far shore has its own lower range
    const south = z > -100;
    const start = south ? 178 : 292;
    const rise = smooth(start, start + 110, south ? r : -z);
    return rise * (south ? 62 + 96 * ridged(x * 0.0105 + 3, z * 0.0105) : 30 + 88 * ridged(x * 0.012, z * 0.012 + 5));
  };
  land(c, 168, 372, mtn, (x, z, h, steep) => (steep > 1.25 && hash(x, z) > 0.35 ? '#8a8a72' : h > 118 ? '#7a9058' : noise(x * 0.04, z * 0.04) > 0.52 ? '#3f7044' : '#2f5f3c'), 'leaves', 150, 17);
  const tile = ['#e8dcd0', '#d9e2e0', '#efe0d2', '#e6cfc4', '#e6d6dc', '#cfd8de', '#dfe6d2', '#f0d8b8', '#c4d6d4'];
  const glass = ['#5f93a6', '#86a9b8', '#4a7486', '#b8a070'];
  /** Pencil tower: cross-shaped plan, so its walls break into slivers of light and shade. */
  const pencil = (x: number, z: number, y: number, h: number, w: number, col: string) => {
    b.box(x, y + h / 2, z, w, h, w * 0.52, col, { tex: 'fac-resi', topTex: 'roof-gravel', worldTop: false });
    b.box(x, y + h / 2 - 0.4, z, w * 0.52, h - 0.8, w, col, { tex: 'fac-resi', topTex: 'roof-gravel', worldTop: false });
    b.box(x, y + h + 1.6, z, w * 0.36, 3.2, w * 0.36, '#c9c4ba', { tex: 'concrete' });
  };
  rings(c, [c.H + 28, 158, 182, 208], (r) => (r === 0 ? 14.5 : 15 + rng.range(0, 6)), (x, z, rot, ring) => {
    if (z < -100) return;
    const h = ring === 0 ? rng.range(26, 62) : rng.range(50, 92) + (rng.chance(0.12) ? 38 : 0);
    if (rng.chance(ring === 0 ? 0.2 : 0.17)) tower(c, x, z, 13, 14, h * 1.12, rng.pick(glass), 'fac-glass', { rot, crown: rng.pick(['fins', 'slope', 'plant', 'spire']), steps: rng.int(0, 1) });
    else {
      if (ring === 0) b.box(x, 4, z, 14.3, 8, 14, '#c9c2b4', { tex: 'fac-hk', topTex: 'roof-gravel' });
      pencil(x, z, 0, h, ring === 0 ? 12.5 : 13.5, rng.pick(tile));
    }
  }, 10);
  // Towers climbing the lower slopes behind
  for (let k = 0; k < 90; k++) {
    const a = rng.range(-0.15, Math.PI + 0.15);
    const r = rng.range(218, 262);
    const x = Math.cos(a) * r * 1.1;
    const z = Math.sin(a) * r;
    if (z < -60 || c.blocked(x, z, 12)) continue;
    pencil(x, z, Math.max(0, mtn(x, z, Math.hypot(x, z)) * 0.8 - 5), rng.range(24, 50), rng.range(8, 11), rng.pick(tile));
  }
  // Two giants on the near shore and one across the water
  tower(c, 150, -72, 24, 24, 176, '#8fb0bc', 'fac-glass', { steps: 2, crown: 'fins', accent: '#dfe6ea' });
  tower(c, -44, 176, 20, 20, 128, '#c4a86a', 'fac-glass', { crown: 'pyramid', accent: '#d9b24a' });
  tower(c, -120, -262, 24, 24, 188, '#7f9fae', 'fac-glass', { steps: 1, crown: 'spire', accent: '#dfe6ea' });
  // The far shore, shoulder to shoulder
  for (const [zz, lo, hi] of [[-248, 14, 44], [-264, 30, 78], [-282, 44, 96]] as const)
    for (let x = -300; x < 300; x += rng.range(12, 19)) {
      const h = rng.range(lo, hi);
      if (rng.chance(0.25)) tower(c, x, zz, 13, 12, h * 1.2, rng.pick(glass), 'fac-glass', { crown: rng.pick(['plant', 'fins', 'slope']) });
      else pencil(x, zz, 0, h, rng.range(10, 13), rng.pick(tile));
    }
  b.box(0, 0.6, -240, 640, 2, 5, '#a8a294', { tex: 'stone' });
  // Cargo and ferries at anchor in the harbour
  for (const [x, z, s] of [[-170, -196, 1], [70, -214, 1.1], [205, -182, 0.9]] as const) cargoShip(c, x, z, rng.range(-0.3, 0.3), s);
}

function cargoShip(c: Ctx, x: number, z: number, rot: number, s: number) {
  const { b, rng } = c;
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  const at = (l: number, y: number, w: number, h: number, d: number, col: string, tex?: string, side = 0) => b.box(x + cs * l * s + sn * side * s, y * s, z - sn * l * s + cs * side * s, w * s, h * s, d * s, col, { rotY: rot, tex });
  const hull = rng.pick(['#7a2f2a', '#24405a', '#2f4a44']);
  at(0, 1.4, 52, 4.2, 9, hull, 'metal');
  at(28, 2.2, 6, 3.4, 5, hull, 'metal');
  at(0, -0.3, 52.4, 1.1, 9.2, '#8a3a30');
  at(-21, 8, 6, 10, 8, '#f0ede4', 'fac-office');
  at(-21, 14.5, 2.4, 4, 2.4, '#d8903a');
  const paint = ['#c4573a', '#3a6f8a', '#d9a53a', '#5a8a5a', '#8a8f96', '#a83a3a'];
  for (let l = -15; l < 23; l += 6.3) {
    const n = rng.int(1, 3);
    for (let k = 0; k < n; k++) for (const side of [-2.7, 0, 2.7]) at(l, 4.8 + k * 2.5, 6, 2.4, 2.5, rng.pick(paint), 'metal', side);
  }
}

/** A great suspension bridge along x. `ys` is the height of the towers. */
function greatBridge(b: VoxelBuilder, x0: number, x1: number, z: number, deck: number, ys: number, color: string) {
  const len = x1 - x0;
  const t0 = x0 + len * 0.24;
  const t1 = x1 - len * 0.24;
  b.box((x0 + x1) / 2, deck, z, len, 1.6, 9, color, { tex: 'metal', topTex: 'asphalt' });
  for (const s of [-1, 1]) {
    // Truss under the deck
    b.box((x0 + x1) / 2, deck - 4, z + s * 4, len, 0.5, 0.5, color);
    for (let x = x0; x < x1; x += 7) b.geom(new THREE.BoxGeometry(0.4, 5.6, 0.4), trs(x, deck - 2.2, z + s * 4, 0, 0, Math.round((x - x0) / 7) % 2 ? 0.8 : -0.8), color);
  }
  for (const t of [t0, t1]) {
    b.box(t, 2, z, 12, 9, 20, '#a8a294', { tex: 'stone' });
    for (const s of [-1, 1]) {
      b.box(t, ys * 0.3, z + s * 6, 5.4, ys * 0.6, 3.2, color, { tex: 'metal' });
      b.box(t, ys * 0.7, z + s * 6, 4.4, ys * 0.24, 2.8, color, { tex: 'metal' });
      b.box(t, ys * 0.91, z + s * 6, 3.6, ys * 0.18, 2.4, color, { tex: 'metal' });
    }
    for (const k of [0.42, 0.6, 0.78, 0.96]) b.box(t, ys * k, z, 3.4, 3.6, 12, color, { tex: 'metal' });
  }
  const cable = (x: number) => {
    if (x < t0) return deck + 2 + (ys - deck - 2) * ((x - x0) / (t0 - x0)) ** 1.5;
    if (x > t1) return deck + 2 + (ys - deck - 2) * ((x1 - x) / (x1 - t1)) ** 1.5;
    const u = (x - (t0 + t1) / 2) / ((t1 - t0) / 2);
    return deck + 4 + (ys - deck - 4) * u * u;
  };
  const n = 72;
  for (const s of [-6, 6])
    for (let i = 0; i < n; i++) {
      const xa = x0 + (len * i) / n;
      const xb = x0 + (len * (i + 1)) / n;
      const ya = cable(xa);
      const yb = cable(xb);
      b.geom(new THREE.BoxGeometry(Math.hypot(xb - xa, yb - ya) + 0.1, 0.8, 0.8), trs((xa + xb) / 2, (ya + yb) / 2, z + s, 0, 0, Math.atan2(yb - ya, xb - xa)), color);
      b.box(xa, (ya + deck) / 2, z + s, 0.22, Math.max(0.2, ya - deck), 0.22, color);
    }
}

function sanFrancisco(c: Ctx) {
  const { b, rng } = c;
  const hills = (x: number, z: number, r: number) => {
    if (z < -100) return smooth(250, 300, -z) * (26 + 62 * ridged(x * 0.0115 + 1, z * 0.0115));
    const roll = smooth(134, 230, r) * (10 + 40 * noise(x * 0.013 + 9, z * 0.013));
    // Twin hills in the south-west
    const twin = 66 * Math.exp(-((x + 120) ** 2 + (z - 268) ** 2) / 2600) + 58 * Math.exp(-((x + 52) ** 2 + (z - 282) ** 2) / 2200);
    return roll + twin;
  };
  land(c, 134, 350, hills, (x, z, h) => (z < -100 ? (noise(x * 0.03, z * 0.03) > 0.5 ? '#a39a5c' : '#76824e') : h > 48 ? '#a59a5e' : noise(x * 0.05, z * 0.05) > 0.62 ? '#5f7f45' : '#8f9264'), 'grass', 140, 18);
  const paints = ['#e3c4de', '#bfe0d4', '#f4d79f', '#f6c6ae', '#bccfea', '#d4e6b9', '#ecb0a6', '#f3e6bd', '#ffffff', '#c9dfe6', '#f0a98c'];
  /** A row of painted houses stepping up the slope, each a little higher than the last. */
  const row = (x: number, z: number, rot: number, n: number) => {
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    for (let k = 0; k < n; k++) {
      const t = (k - (n - 1) / 2) * 6.1;
      const hx = x + cs * t;
      const hz = z - sn * t;
      const y = hills(hx, hz, Math.hypot(hx, hz)) * clearance(c.blocked, hx, hz, 40) - 1.2;
      const h = rng.range(9, 12);
      const col = rng.pick(paints);
      b.box(hx, y + h / 2, hz, 5.9, h, 10, col, { rotY: rot, tex: 'fac-painted', topTex: 'roof-gravel' });
      b.box(hx + sn * 5.2, y + h / 2, hz + cs * 5.2, 2.6, h - 2, 1.2, col, { rotY: rot, tex: 'fac-painted' });
      if (rng.chance(0.6)) gable(b, hx, y + h, hz, 10.4, 2.8, 6, rot + Math.PI / 2, rng.pick(['#6a5a5a', '#5a6272', '#8a5a48']));
      else b.box(hx, y + h + 0.3, hz, 6.2, 0.7, 10.6, '#fbf8f0', { rotY: rot });
    }
  };
  rings(c, [c.H + 28, 160, 182, 205, 230, 256], (r) => 39 + (r % 2) * 3, (x, z, rot, ring) => {
    if (z < -96) return;
    if (x > 140 && z < 52 && ring > 0) return; // downtown stands here
    if (hash(x, z) < 0.12) return wood(c, x, hills(x, z, Math.hypot(x, z)), z, 8, 12, [3, 5], ['#3f6440', '#4d7048', '#5f7f4a']);
    row(x, z, rot, 6);
  }, 12);
  // Downtown: one tight knot of towers at the water's edge
  for (let k = 0; k < 30; k++) {
    const x = rng.range(152, 236);
    const z = rng.range(-88, 42);
    const mid = Math.exp(-((x - 190) ** 2 + (z + 30) ** 2) / 2200);
    tower(c, x, z, rng.range(11, 17), rng.range(11, 17), 20 + mid * rng.range(40, 92), rng.pick(['#d9d4c8', '#8fb0c4', '#c4ccd0', '#e6ddcc', '#6f94ac']), rng.pick(['fac-glass', 'fac-office', 'fac-stone']), { steps: rng.int(0, 1), crown: rng.pick(['plant', 'flat', 'slope', 'stepped']) });
  }
  b.geom(cylinder(9, 10, 128, 20), trs(196, 64, -36), '#dfe6ea', 'fac-glass');
  b.geom(dome, trs(196, 128, -36, 0, 0, 0, 9, 12, 9), '#eef2f4', 'metal');
  // The red bridge, and the mast on the twin hill
  greatBridge(b, -262, 60, -212, 15, 78, '#c8502c');
  const my = hills(-120, 268, 293) - 2;
  for (const s of [-1, 0, 1]) b.box(-120 + s * 6, my + 24, 268, 1, 48, 1, s ? '#c8502c' : '#f0ece2');
  for (const y of [14, 30, 44]) b.box(-120, my + y, 268, 14, 1.4, 3, '#c8502c');
  // The island in the bay with its lighthouse and long pale buildings
  b.geom(dome, trs(150, -3, -200, 0, 0, 0, 36, 13, 17), '#8f8a62', 'grass');
  b.box(150, 12, -200, 32, 7, 9, '#e6dfcc', { tex: 'fac-office', topTex: 'roof-gravel' });
  b.geom(cylinder(1.4, 1.9, 15, 10), trs(172, 13, -200), '#f0ece2');
  b.geom(cylinder(1.6, 1.6, 2, 10), trs(172, 21, -200), '#2b2f36');
}

function singapore(c: Ctx) {
  const { b, rng } = c;
  const lush = ['#2f7a3c', '#3d8a42', '#4a9a48', '#2a6a38', '#62a84a'];
  rings(c, [c.H + 27, 158, 186, 216, 250, 284], (r) => (r % 2 ? 34 + rng.range(0, 6) : 25), (x, z, rot, ring, side) => {
    if (z < -92) return;
    if (side === 3 && z < 30 && ring > 0) return; // the business district
    // Every other belt is rainforest, so the blocks stand in green
    if (ring % 2 === 0) return wood(c, x, 0, z, 7, 13, [3.4, 6.2], lush);
    const h = rng.range(30, 46);
    const accent = rng.pick(['#e0703a', '#2f8fb0', '#3aa06a', '#d94a5a', '#e8b63a', '#7a5ab0']);
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    b.box(x, h / 2 + 1.6, z, 30, h, 9, '#f6f3ea', { rotY: rot, tex: 'fac-hdb', topTex: 'roof-gravel', worldTop: false });
    for (const s of [-1, 1]) b.box(x + cs * s * 15.2, h / 2 + 2, z - sn * s * 15.2, 1.4, h + 1, 9.6, accent, { rotY: rot, tex: 'stucco' });
    b.box(x, h + 3, z, 10, 3, 6, accent, { rotY: rot, tex: 'stucco' });
    wood(c, x + sn * 12, 0, z + cs * 12, 6, 11, [2.4, 4.4], lush);
  }, 10);
  // Business district: sleek towers crowned with roof gardens
  const skins = ['#8fc0cc', '#b8d4da', '#6aa0b4', '#dfe8e6', '#9ab8b0'];
  for (let k = 0; k < 26; k++) {
    const x = 154 + (k % 5) * 21 + rng.range(-4, 4);
    const z = -92 + Math.floor(k / 5) * 24 + rng.range(-4, 4);
    const mid = Math.exp(-((x - 190) ** 2 + (z + 45) ** 2) / 3600);
    const h = 34 + mid * rng.range(60, 122);
    const w = rng.range(12, 17);
    if (k % 4 === 1) {
      b.geom(cylinder(w / 2, w / 2, h, 18), trs(x, h / 2, z), rng.pick(skins), 'fac-glass');
      b.geom(cylinder(w / 2 + 0.6, w / 2 + 0.6, 2, 18), trs(x, h + 1, z), '#eef2f0');
    } else tower(c, x, z, w, w, h, rng.pick(skins), k % 3 ? 'fac-glass' : 'fac-eco', { rot: rng.pick([0, 0, 0.35]), crown: rng.pick(['slope', 'flat', 'fins']), accent: '#eef2f0' });
    wood(c, x, h, z, 4, w * 0.3, [1.6, 2.6], lush);
    for (const u of [0.35, 0.65]) if (h > 60) for (const s of [-1, 1]) b.box(x + s * (w / 2 + 0.2), h * u, z, 1, 3, w * 0.9, '#3d8a42', { tex: 'leaves' });
  }
  // The garden island across the bay: two ribbed glass domes among giant trees
  land(c, 200, 345, (x, z) => (z < -200 && x > 10 && x < 260 ? 4 * smooth(200, 222, -z) * smooth(10, 40, x) * (1 - smooth(230, 260, x)) + 0.2 : 0), () => '#4a9a48', 'leaves', 150, 16);
  for (const [x, z, r, h] of [[92, -238, 26, 24], [148, -246, 21, 32]] as const) {
    b.geom(dome, trs(x, 2, z, 0, 0.3, 0, r, h, r * 0.62), '#cfe9ee', 'fac-glass');
    for (let k = 0; k < 9; k++) b.geom(new THREE.TorusGeometry(1, 0.012, 4, 20, Math.PI), trs(x, 2, z, 0, 0.3 + (k / 9) * Math.PI, 0, r * (0.62 + 0.38 * Math.abs(Math.cos((k / 9) * Math.PI))), h * 1.01, r), '#ffffff');
  }
  for (let k = 0; k < 12; k++) wood(c, rng.range(50, 230), 3, rng.range(-275, -226), 5, 9, [3, 6], lush);
  // A strait full of ships waiting their turn, and the port's cranes
  for (const [x, z, s] of [[-240, -190, 1], [-150, -236, 1.1], [-60, -205, 0.9], [-20, -280, 1.2], [-200, -290, 1.2], [20, -170, 0.7]] as const) cargoShip(c, x, z, rng.range(-0.2, 0.2), s);
  for (let k = 0; k < 6; k++) {
    const x = -296 + k * 20;
    b.box(x, 1, -128, 18, 3, 40, '#a9a59a', { tex: 'concrete' });
    for (const [sx, sz] of [[-4, -12], [4, -12], [-4, 4], [4, 4]]) b.box(x + sx, 17, -128 + sz, 1, 30, 1, '#2f7fa8', { tex: 'metal' });
    b.box(x, 32, -140, 3, 1.6, 48, '#2f7fa8', { tex: 'metal' });
    b.box(x, 42, -128, 1, 20, 1, '#2f7fa8');
    for (let j = 0; j < 4; j++) b.box(x + rng.range(-5, 5), 3.8 + (j % 2) * 2.5, -118 + j * 3, 6, 2.4, 2.4, rng.pick(['#c4573a', '#3a6f8a', '#d9a53a', '#5a8a5a']), { tex: 'metal' });
  }
}

function park(c: Ctx) {
  const { b, rng } = c;
  const roll = (x: number, z: number, r: number) => {
    const near = smooth(138, 215, r) * (5 + 30 * noise(x * 0.011 + 4, z * 0.011));
    const peaks = smooth(262, 356, r) * (z < -120 ? 0 : 1) * (28 + 118 * ridged(x * 0.0095 + 2, z * 0.0095 + 6));
    return near + peaks;
  };
  land(c, 138, 380, roll, (x, z, h, steep) => {
    if (h > 92) return '#eef3f7';
    if (h > 62) return steep > 0.9 ? '#8d9096' : '#7f8a72';
    // Patchwork of fields on the lower slopes
    const f = hash(Math.floor(x / 34), Math.floor((z + x * 0.25) / 27));
    return f > 0.82 ? '#d3bd62' : f > 0.66 ? '#a9bb58' : f > 0.52 ? '#8a6f4a' : f > 0.25 ? '#6fa04c' : '#5a8c42';
  }, 'grass', 156, 20);
  const y = (x: number, z: number) => roll(x, z, Math.hypot(x, z)) * clearance(c.blocked, x, z, 40);
  // Woods in the folds of the hills, hedgerows between fields
  rings(c, [152, 176, 204, 234, 262], () => rng.range(15, 28), (x, z) => {
    const k = noise(x * 0.02 + 3, z * 0.02);
    if (k > 0.5) wood(c, x, y(x, z) - 0.6, z, k > 0.64 ? 11 : 6, 11, [3, 5.6], ['#3f6e34', '#4b7c3a', '#38632f', '#5a8a42', '#6b8f45']);
  }, 10);
  // Villages: cottages with bright gardens round a church
  const walls = ['#f2ece0', '#e9dcc4', '#f4e3c8', '#d9b89a', '#e6e9e4'];
  for (const [vx, vz, n] of [[196, 62, 17], [44, 196, 15], [-128, 204, 14], [196, -84, 12]] as const) {
    church(c, vx, y(vx, vz) - 0.6, vz, rng.range(0, 3), 1.05, '#d6cbb0', '#6a7276');
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const r = 17 + (k % 3) * 11 + rng.range(-2, 2);
      const x = vx + Math.cos(a) * r;
      const z = vz + Math.sin(a) * r;
      if (c.blocked(x, z, 8)) continue;
      const gy = y(x, z) - 0.9;
      const rot = -a + rng.range(-0.3, 0.3);
      b.box(x, gy + 3, z, 9, 6, 6.5, rng.pick(walls), { rotY: rot, tex: 'fac-stucco' });
      gable(b, x, gy + 6, z, 9.8, 3.8, 7.6, rot, rng.pick(['#a8543a', '#8a4a38', '#5f666c', '#b06a45']), 'roof-tiles');
      b.box(x + Math.cos(rot) * 3, gy + 9, z - Math.sin(rot) * 3, 1, 3, 1, '#9a5a40', { rotY: rot, tex: 'brick' });
      if (rng.chance(0.7)) wood(c, x + rng.range(-7, 7), gy + 0.8, z + rng.range(-7, 7), 2, 3, [1.8, 3]);
    }
  }
  // Two windmills on the ridges
  for (const [x, z] of [[164, 146], [-196, 152]] as const) {
    const gy = y(x, z) - 0.8;
    b.geom(cylinder(2.9, 4.4, 14, 10), trs(x, gy + 7, z), '#f0eadc', 'stucco');
    b.geom(dome, trs(x, gy + 14, z, 0, 0, 0, 3.2, 2.8, 3.2), '#6a4a3a', 'wood');
    const a0 = Math.atan2(-x, -z);
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Matrix4().makeTranslation(x + Math.sin(a0) * 3.8, gy + 14, z + Math.cos(a0) * 3.8).multiply(new THREE.Matrix4().makeRotationY(a0)).multiply(new THREE.Matrix4().makeRotationZ((k * Math.PI) / 2 + 0.35)).multiply(new THREE.Matrix4().makeTranslation(0.6, 5.4, 0));
      b.geom(new THREE.BoxGeometry(1.9, 9.4, 0.16), m, '#efe9da', 'wood');
      b.geom(new THREE.BoxGeometry(0.3, 10.6, 0.3), m, '#5a3e2b');
    }
  }
}

const PLACES: Record<string, (c: Ctx) => void> = { park, 'new-york': newYork, london, 'hong-kong': hongKong, 'san-francisco': sanFrancisco, singapore };

export function buildHorizon(def: CityDef, b: VoxelBuilder, rng: Rng, blocked: Blocked) {
  (PLACES[def.id] ?? park)({ b, rng, blocked, H: def.half });
}
