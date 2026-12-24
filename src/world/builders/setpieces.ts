/**
 * Street life in the open ground round the main buildings: each city's own mix of stalls, kiosks,
 * gardens and seating, and whatever it strings across its streets.
 */
import * as THREE from 'three';
import { cylinder, sphere } from '@/engine/voxel';
import type { CityDef } from '@/game/content';
import type { Rng } from '@/game/rng';
import { Frame, shade, type Builders } from './buildings';
import type { Rect } from './sceneBuilder';
import { awning, cafeTable, flowers, produce, SHOPS, TALL } from './shopfronts';

const IRON = '#1f2224';
type Piece = (f: Frame, b: Builders, rng: Rng) => void;
/** Pavement level. */
const P = 0.16;

/* ───────── Shared ───────── */

/** Raised bed with a tree-like centrepiece and bright planting. */
function bed(f: Frame, w: number, d: number, rng: Rng, o: { wall?: string; tex?: string; greens?: string[]; blooms?: string[]; tall?: boolean } = {}) {
  const { wall = '#a9a39a', tex = 'concrete', greens = ['#3f6e34', '#4a7a3a', '#56853f'], blooms = ['#e8506a', '#f6c23a', '#ffffff', '#b05ac0'], tall = true } = o;
  f.tb(0, P, 0, w, 0.5, d, wall, tex, 'path');
  const n = Math.round(w * d * 1.5);
  for (let i = 0; i < n; i++) {
    const x = rng.range(-w / 2 + 0.35, w / 2 - 0.35);
    const z = rng.range(-d / 2 + 0.35, d / 2 - 0.35);
    const r = rng.range(0.26, 0.46);
    f.geom(sphere(r, 6, 4), x, P + 0.5 + r * 0.6, z, i % 3 ? rng.pick(greens) : rng.pick(blooms), 0, i, 0, 1, i % 3 ? 'solid' : 'fine', 'leaves');
  }
  if (tall) for (let k = 0; k < 3; k++) f.geom(new THREE.ConeGeometry(0.55 - k * 0.12, 1.2, 7), 0, P + 1.1 + k * 0.65, 0, rng.pick(greens), 0, k, 0, 1, 'solid', 'leaves');
  f.collider(0, 0, w, d, 0, 1.2);
}

/** Stall under a canvas roof, its counter piled with goods. */
function stall(f: Frame, rng: Rng, w: number, color: string, stripe?: string, goods: 'fruit' | 'cloth' | 'toys' = 'fruit') {
  for (const sx of [-1, 1]) for (const sz of [-0.8, 0.8]) f.block((sx * w) / 2, P, sz, 0.07, sz > 0 ? 2.3 : 2.7, 0.07, '#8d939c');
  const n = Math.max(3, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) f.geom(new THREE.BoxGeometry(w / n + 0.02, 0.05, 2.3), -w / 2 + (w / n) * (i + 0.5), P + 2.55, 0.1, stripe && i % 2 ? stripe : color, 0.2);
  if (goods === 'fruit') produce(f, 0, -0.1, w - 0.2, rng);
  else {
    f.tb(0, P, 0.1, w - 0.2, 0.8, 1.0, '#8a6a4a', 'wood', 'wood');
    for (let i = 0; i < w * 5; i++) {
      const c = rng.pick(['#d8452a', '#2f7fa8', '#f0b52a', '#5a8a5a', '#c77aa8', '#f4f1ea', '#5a3a7a']);
      if (goods === 'cloth') f.block(rng.range(-w / 2 + 0.3, w / 2 - 0.3), P + 0.8, rng.range(-0.3, 0.5), 0.34, rng.range(0.08, 0.26), 0.3, c, i % 2 ? 'solid' : 'fine');
      else f.geom(sphere(0.11, 6, 4), rng.range(-w / 2 + 0.3, w / 2 - 0.3), P + 0.92, rng.range(-0.3, 0.5), c, 0, 0, 0, 1, 'fine');
    }
    if (goods === 'cloth') for (let x = -w / 2 + 0.3; x < w / 2; x += 0.4) f.block(x, P + 1.5, -0.7, 0.32, 0.8, 0.05, rng.pick(['#d8452a', '#2f7fa8', '#f0b52a', '#f4f1ea', '#c77aa8']), 'fine');
  }
  f.block(0, P + 2.15, 0.2, 0.18, 0.2, 0.18, '#ffe9b0', 'lit');
  f.collider(0, 0.1, w, 1.8, 0, 1.4);
}

/** Van with a serving hatch, menu board and string of bulbs. */
function foodTruck(f: Frame, rng: Rng, body: string, trim: string) {
  f.block(0, P + 0.45, 0, 4.6, 2.2, 1.9, body);
  f.block(0, P + 0.45, 0, 4.64, 0.5, 1.94, trim);
  f.block(2.55, P + 0.45, 0, 0.7, 1.5, 1.8, body);
  f.block(2.75, P + 1.2, 0, 0.36, 0.66, 1.6, '#2b3440', 'dark');
  f.block(-0.4, P + 1.35, 0.97, 2.4, 0.95, 0.04, '#ffe2a8', 'lit');
  f.block(-0.4, P + 1.25, 1.15, 2.6, 0.07, 0.4, '#c9ccd1');
  awning(f, -0.4, P + 2.6, 0.95, 2.8, trim, '#fbf6ea', 1.1);
  for (const sx of [-1.5, 1.7]) for (const sz of [-0.9, 0.9]) f.geom(cylinder(0.36, 0.36, 0.24, 12), sx, P + 0.36, sz, '#17181a', Math.PI / 2);
  f.block(-0.4, P + 2.65, 0, 1.4, 0.35, 0.9, '#b9bec9');
  f.block(1.35, P + 1.3, 0.98, 0.7, 0.9, 0.04, '#20302a');
  for (let k = 0; k < 6; k++) f.block(-1.6 + k * 0.5, P + 2.0, 2.05, 0.09, 0.12, 0.09, '#ffe2a0', 'neon');
  f.collider(0.3, 0, 5.2, 2, 0, 2.8);
}

function parasolSet(f: Frame, rng: Rng, color: string, n = 2) {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 2.3;
    cafeTable(f, x, 0, rng, color);
    f.collider(x, 0, 1.6, 0.7, 0, 1);
  }
}

/** Steps down to the trains, railed on three sides, with the line's sign over them. */
function stationSteps(f: Frame, o: { rail: string; globe?: string; board: string; band: string }) {
  f.tb(0, P, -1.55, 2.6, 0.9, 0.2, '#8f8a80', 'stone', 'stone');
  for (const s of [-1, 1]) f.tb(s * 1.3, P, 0, 0.2, 0.9, 3.2, '#8f8a80', 'stone', 'stone');
  f.block(0, P, 0, 2.4, 0.02, 3.0, '#15171a');
  for (let k = 0; k < 5; k++) f.block(0, P, 1.3 - k * 0.36, 2.4, 0.16 - k * 0.03, 0.34, shade('#a9a49a', 1 - k * 0.16));
  for (const s of [-1, 1]) {
    f.block(s * 1.3, P + 1.3, 0, 0.06, 0.06, 3.2, o.rail);
    for (let z = -1.5; z <= 1.5; z += 0.3) f.block(s * 1.3, P + 0.9, z, 0.04, 0.42, 0.04, o.rail, 'fine');
    f.geom(cylinder(0.07, 0.08, 2.9, 8), s * 1.3, P + 1.45, 1.55, o.rail);
    if (o.globe) f.geom(sphere(0.26, 10, 8), s * 1.3, P + 3.1, 1.55, o.globe, 0, 0, 0, 1, 'lit');
  }
  f.block(0, P + 2.3, 1.55, 2.6, 0.55, 0.12, o.board);
  f.block(0, P + 2.5, 1.62, 2.3, 0.14, 0.02, o.band);
  f.collider(0, -0.2, 2.9, 3.2, 0, 1.4);
}

function lampCluster(f: Frame, color: string) {
  f.geom(cylinder(0.08, 0.13, 3.6, 8), 0, P + 1.8, 0, color);
  for (const s of [-1, 0, 1]) f.geom(sphere(0.2, 10, 8), s * 0.45, P + (s ? 3.5 : 3.95), 0, '#fff0c8', 0, 0, 0, 1, 'lit');
  f.block(0, P + 3.3, 0, 1.0, 0.07, 0.07, color);
  f.lamp(0, 3.8, 0);
}

function benchPair(f: Frame, wood = '#8a6440') {
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) f.tb(0, P + 0.4, s * (0.45 + k * 0.16), 2, 0.06, 0.13, wood, 'wood');
    for (const x of [-0.8, 0.8]) f.block(x, P, s * 0.6, 0.08, 0.4, 0.45, IRON);
  }
  for (let k = 0; k < 2; k++) f.tb(0, P + 0.56 + k * 0.17, 0.0, 2, 0.12, 0.08, wood, 'wood');
  f.collider(0, 0, 2, 1.5, 0, 0.9);
}

/* ───────── New York ───────── */

const newsstand: Piece = (f, b, rng) => {
  f.tb(0, P, 0, 3.4, 2.5, 1.8, '#2f5a44', 'metal', 'metal');
  f.block(0, P + 0.95, 0.92, 2.7, 1.1, 0.05, '#ffe2a8', 'lit');
  f.block(0, P + 0.75, 1.12, 3.2, 0.12, 0.5, '#c9ccd1');
  for (let k = 0; k < 22; k++) f.block(-1.45 + (k % 11) * 0.29, P + (k < 11 ? 0.2 : 0.87), k < 11 ? 0.98 : 1.12, 0.24, k < 11 ? 0.42 : 0.06, k < 11 ? 0.05 : 0.34, rng.pick(['#d8452a', '#f4f1ea', '#2f7fa8', '#f0b52a', '#e87a9a', '#1f2326']), 'fine');
  f.block(0, P + 2.5, 0.3, 3.9, 0.14, 2.8, '#1f4030');
  f.block(0, P + 2.2, 1.68, 3.9, 0.34, 0.06, '#e8b62a');
  f.collider(0, 0, 3.4, 2, 0, 2.6);
};
/** Timber and pipe scaffold over the pavement: half of Manhattan stands behind one. */
const sidewalkShed: Piece = (f, b, rng) => {
  for (let x = -2; x <= 2; x += 2) for (const z of [-1.2, 1.2]) {
    f.block(x, P, z, 0.1, 2.9, 0.1, '#8d939c');
    f.collider(x, z, 0.3, 0.3, 0, 3);
  }
  f.tb(0, P + 2.9, 0, 4.8, 0.22, 3, '#8a6a4a', 'wood', 'wood');
  for (const z of [-1.45, 1.45]) f.tb(0, P + 3.1, z, 4.8, 0.95, 0.1, '#2f6a4a', 'wood', 'wood');
  for (const x of [-1, 1]) f.geom(new THREE.BoxGeometry(2.7, 0.06, 0.06), x, P + 1.5, -1.2, '#8d939c', 0, 0, 0.9 * x);
  f.block(0, P + 2.75, 0, 0.12, 0.1, 1.2, '#fff0c8', 'lit');
  if (rng.chance(0.6)) f.block(1.4, P, 0.3, 0.9, 0.7, 0.9, '#e2702a', 'fine');
};

/* ───────── London ───────── */

const pubGarden: Piece = (f, b, rng) => {
  for (const x of [-1.2, 1.2]) {
    f.tb(x, P + 0.68, 0, 0.8, 0.07, 1.9, '#8a6440', 'wood', 'wood');
    for (const s of [-1, 1]) f.tb(x + s * 0.7, P + 0.4, 0, 0.28, 0.06, 1.9, '#8a6440', 'wood', 'wood');
    for (const z of [-0.7, 0.7]) f.block(x, P, z, 1.5, 0.66, 0.08, '#6a4a30');
    for (let k = 0; k < 4; k++) f.geom(cylinder(0.06, 0.05, 0.18, 7), x + rng.range(-0.25, 0.25), P + 0.84, rng.range(-0.8, 0.8), rng.pick(['#d9902a', '#5a3018', '#e8b63a']), 0, 0, 0, 1, 'fine');
    f.collider(x, 0, 1.7, 1.9, 0, 0.9);
  }
  f.geom(cylinder(0.04, 0.04, 2.6, 6), 0, P + 1.3, 0, '#e9e4d8');
  f.geom(new THREE.ConeGeometry(1.9, 0.6, 8), 0, P + 2.7, 0, rng.pick(['#5a1a24', '#1f4a3a', '#16263f']));
};
const railedGarden: Piece = (f, b, rng) => {
  f.tb(0, P, 0, 3.8, 0.08, 3.4, '#5f8a45', 'grass', 'grass');
  for (const s of [-1, 1]) {
    f.block(0, P + 0.95, s * 1.7, 3.8, 0.06, 0.06, IRON);
    f.block(s * 1.9, P + 0.95, 0, 0.06, 0.06, 3.4, IRON);
    for (let t = -1.8; t <= 1.8; t += 0.24) f.block(t, P, s * 1.7, 0.035, 1.12, 0.035, IRON, 'fine');
    for (let t = -1.6; t <= 1.6; t += 0.24) f.block(s * 1.9, P, t, 0.035, 1.12, 0.035, IRON, 'fine');
    f.tb(0, P + 0.05, s * 1.3, 3.2, 0.55, 0.5, '#3a6630', 'leaves', 'leaves');
  }
  f.tb(0, P, 0, 0.9, 0.9, 0.9, '#d9d2c0', 'stone', 'stone');
  f.geom(cylinder(0.32, 0.2, 0.5, 12), 0, P + 1.2, 0, '#d9d2c0');
  for (let k = 0; k < 7; k++) f.geom(sphere(0.22, 6, 4), rng.range(-0.25, 0.25), P + 1.55 + rng.range(0, 0.2), rng.range(-0.25, 0.25), rng.pick(['#e8506a', '#ffffff', '#4a7a3a', '#b05ac0']), 0, 0, 0, 1, 'fine', 'leaves');
  f.collider(0, 0, 3.9, 3.5, 0, 1.2);
};

/* ───────── Hong Kong ───────── */

/** Open-air kitchen: green tin stall, folding tables, coloured stools, steam and red lanterns. */
const daiPaiDong: Piece = (f, b, rng) => {
  f.tb(0, P, -0.9, 3.2, 1.0, 0.9, '#2f7a5a', 'metal', 'metal');
  for (const sx of [-1.7, 1.7]) for (const sz of [-1.5, 1.6]) f.block(sx, P, sz, 0.07, 2.7, 0.07, '#8d939c');
  f.geom(new THREE.BoxGeometry(3.9, 0.06, 3.6), 0, P + 2.8, 0, '#2f7a5a', 0.1, 0, 0, 1, 'solid', 'metal');
  f.block(0, P + 2.25, -1.4, 3.3, 0.5, 0.06, '#e8c02a');
  for (const x of [-1, 0.1, 1.1]) {
    f.geom(cylinder(0.3, 0.24, 0.34, 10), x, P + 1.18, -0.9, '#8d939c');
    f.geom(sphere(0.2, 7, 5), x, P + 1.32, -0.9, rng.pick(['#e8d9a8', '#c9702a', '#6a9a4a']), 0, 0, 0, 1, 'fine');
  }
  for (const x of [-1.0, 1.0]) {
    f.geom(cylinder(0.5, 0.5, 0.05, 12), x, P + 0.68, 0.8, '#e8e4d8');
    f.block(x, P, 0.8, 0.07, 0.66, 0.07, '#5a5f66');
    for (let k = 0; k < 4; k++) f.geom(cylinder(0.15, 0.18, 0.42, 7), x + Math.cos(k * 1.57 + 0.7) * 0.72, P + 0.21, 0.8 + Math.sin(k * 1.57 + 0.7) * 0.66, rng.pick(['#d8452a', '#2f7fa8', '#e8b63a']));
    for (let k = 0; k < 3; k++) f.geom(cylinder(0.11, 0.07, 0.09, 8), x + rng.range(-0.25, 0.25), P + 0.75, 0.8 + rng.range(-0.25, 0.25), '#ffffff', 0, 0, 0, 1, 'fine');
    f.geom(sphere(0.24, 8, 6), x, P + 2.35, 1.5, '#e8452a', 0, 0, 0, 1, 'neon');
  }
  f.collider(0, -0.9, 3.2, 1, 0, 1.4);
  for (const x of [-1.0, 1.0]) f.collider(x, 0.8, 1, 1, 0, 0.7);
};
const bambooScaffold: Piece = (f, b, rng) => {
  for (let x = -1.8; x <= 1.8; x += 0.9) for (const z of [-0.6, 0.6]) f.geom(cylinder(0.045, 0.05, 7, 6), x, P + 3.5, z, '#c9b07a');
  for (let y = 1.4; y < 7; y += 1.35) for (const z of [-0.6, 0.6]) f.block(0, P + y, z, 4.3, 0.07, 0.07, '#b99a62');
  for (const s of [-1, 1]) f.geom(new THREE.BoxGeometry(6.6, 0.07, 0.07), 0, P + 3.6, 0.68, '#c9b07a', 0, 0, s * 1.0);
  f.tb(0, P + 2.75, 0, 4.1, 0.08, 1.1, '#a8845a', 'wood', 'wood');
  f.block(0, P + 4.2, 0.72, 4.1, 2.6, 0.03, '#3f8a62');
  for (let k = 0; k < 5; k++) f.block(-1.6 + k * 0.7, P, 0, 0.5, rng.range(0.3, 0.6), 0.4, '#c9b48a', 'fine');
  f.collider(0, 0, 4, 1.5, 0, 7);
};
const incenseShrine: Piece = (f, b, rng) => {
  f.tb(0, P, 0, 2.6, 0.3, 2.4, '#a9a294', 'stone', 'stone');
  for (const sx of [-1, 1]) for (const sz of [-0.9, 0.9]) f.geom(cylinder(0.1, 0.1, 2.3, 8), sx, P + 1.45, sz, '#b3261e');
  f.geom(new THREE.ConeGeometry(2.1, 0.9, 4), 0, P + 3.1, 0, '#2f7a5a', 0, Math.PI / 4, 0, 1, 'solid', 'roof-tiles');
  f.geom(sphere(0.18, 8, 6), 0, P + 3.65, 0, '#e8c04a');
  f.geom(cylinder(0.45, 0.32, 0.5, 12), 0, P + 0.65, 0, '#c9a24a');
  for (let k = 0; k < 8; k++) f.block(rng.range(-0.25, 0.25), P + 0.85, rng.range(-0.25, 0.25), 0.02, 0.5, 0.02, '#b3562a', 'fine');
  f.collider(0, 0, 2.4, 2.2, 0, 3);
};

/* ───────── San Francisco ───────── */

const parklet: Piece = (f, b, rng) => {
  f.tb(0, P, 0, 4.2, 0.16, 2.4, '#b98a5a', 'wood', 'wood');
  f.tb(0, P + 0.16, -1.05, 4.2, 0.75, 0.32, '#9a6a40', 'wood', 'path');
  flowers(f, 0, P + 0.85, -1.05, 4, rng);
  for (const s of [-1, 1]) f.tb(s * 1.95, P + 0.16, 0, 0.32, 0.75, 2.1, '#9a6a40', 'wood', 'path');
  parasolSet(f, rng, rng.pick(['#e07a4a', '#2a7a7a', '#d9b24a']));
  for (let k = 0; k < 8; k++) f.block(-1.9 + k * 0.54, P + 2.55 - Math.sin((k / 7) * Math.PI) * 0.35, -1.05, 0.1, 0.12, 0.1, '#ffe2a0', 'neon');
  for (const s of [-1, 1]) f.block(s * 1.98, P + 0.8, -1.05, 0.07, 1.9, 0.07, '#6a4a30');
  f.collider(0, -1.05, 4.2, 0.4, 0, 1);
};
const flowerStand: Piece = (f, b, rng) => {
  stall(f, rng, 3, '#3a7a4a', '#fbf6ea', 'toys');
  for (let k = 0; k < 14; k++) {
    const x = -1.5 + (k % 7) * 0.5;
    const z = 1.0 + Math.floor(k / 7) * 0.42;
    f.geom(cylinder(0.15, 0.11, 0.34, 7), x, P + 0.17, z, '#5a6a70');
    f.geom(sphere(0.22, 6, 4), x, P + 0.5, z, rng.pick(['#e8506a', '#f6c23a', '#ffffff', '#b05ac0', '#f08a4a', '#e87aa8']), 0, 0, 0, 1, 'solid', 'leaves');
  }
};
/** Street art: a painted wall with a sunset over the bridge and hills. */
const muralWall: Piece = (f) => {
  f.tb(0, P, -0.2, 4.4, 3, 0.4, '#e9dcc4', 'stucco', 'concrete');
  const z = 0.02;
  const bands = ['#2f4a7a', '#7a5a9a', '#d9688a', '#f0935a', '#f6c86a'];
  bands.forEach((c, k) => f.block(0, P + 2.6 - k * 0.45, z, 4.2, 0.46, 0.03, c));
  f.geom(cylinder(0.55, 0.55, 0.05, 20), 0.9, P + 1.25, z + 0.02, '#fff0b8', Math.PI / 2);
  f.block(0, P + 0.15, z + 0.03, 4.2, 0.7, 0.03, '#1f5f7a');
  for (const x of [-1.2, 0.3]) f.block(x, P + 0.5, z + 0.05, 0.16, 1.7, 0.03, '#c8402c');
  f.block(-0.4, P + 0.95, z + 0.05, 3.4, 0.1, 0.03, '#c8402c');
  for (let k = -6; k <= 6; k++) f.block(-0.45 + k * 0.125, P + 1.05 + (k / 6) ** 2 * 1.05, z + 0.05, 0.13, 0.07, 0.03, '#c8402c', 'fine');
  f.collider(0, -0.2, 4.4, 0.6, 0, 3);
};

/* ───────── Singapore ───────── */

const pavilion: Piece = (f, b, rng) => {
  f.tb(0, P, 0, 4, 0.2, 3.4, '#d9cdb4', 'stone', 'tactile');
  for (const sx of [-1.7, 1.7]) for (const sz of [-1.4, 1.4]) {
    f.geom(cylinder(0.12, 0.14, 2.5, 8), sx, P + 1.45, sz, '#f4efe4');
    f.collider(sx, sz, 0.4, 0.4, 0, 3);
  }
  f.geom(new THREE.ConeGeometry(3.2, 1.3, 4), 0, P + 3.3, 0, '#b5583c', 0, Math.PI / 4, 0, 1, 'solid', 'roof-tiles');
  f.block(0, P + 2.6, 0, 4.3, 0.18, 3.7, '#f4efe4');
  benchPair(f, '#a8764a');
};
const tropics: Piece = (f, b, rng) => {
  bed(f, 4, 3, rng, { wall: '#8f8a80', tex: 'stone', tall: false, greens: ['#2f7a3c', '#3d8a42', '#62a84a', '#1f6a34'], blooms: ['#e8507a', '#f0883a', '#f6c23a', '#c04a9a'] });
  // Traveller's palm: one great fan of leaves
  f.geom(cylinder(0.14, 0.2, 1.6, 7), 0, P + 1.3, 0, '#8a7a5a');
  for (let k = -5; k <= 5; k++) {
    const a = k * 0.26;
    f.geom(new THREE.BoxGeometry(0.42, 2.2, 0.05), Math.sin(a) * 2.0, P + 2.0 + Math.cos(a) * 2.0, 0, k % 2 ? '#3d8a42' : '#4f9f4a', 0, 0, -a, 1, 'solid', 'leaves');
    f.geom(new THREE.BoxGeometry(0.06, 1.2, 0.06), Math.sin(a) * 0.6, P + 2.0 + Math.cos(a) * 0.6, 0, '#a8b85a', 0, 0, -a, 1, 'fine');
  }
};
/** Sheltered walkway: every bus stop and block is joined up by these. */
const walkway: Piece = (f) => {
  for (const x of [-2, 0, 2]) {
    f.geom(cylinder(0.08, 0.08, 2.6, 8), x, P + 1.3, -0.9, '#2f8a5a');
    f.geom(new THREE.BoxGeometry(0.08, 0.08, 1.3), x, P + 2.55, -0.4, '#2f8a5a', -0.35);
    f.collider(x, -0.9, 0.3, 0.3, 0, 3);
  }
  f.geom(new THREE.BoxGeometry(5, 0.08, 2.4), 0, P + 2.8, 0, '#e8efe9', 0.08, 0, 0, 1, 'solid', 'metal');
  f.block(0, P + 2.72, 1.18, 5, 0.22, 0.1, '#2f8a5a');
  benchPair(f, '#a8764a');
  f.block(0, P + 2.62, 0, 4.6, 0.05, 0.12, '#fff6dc', 'lit');
};

const MIX: Record<string, Piece[]> = {
  'new-york': [
    newsstand,
    (f) => stationSteps(f, { rail: '#1f5a3f', globe: '#5fd08a', board: '#15171a', band: '#e8b62a' }),
    (f, b, rng) => foodTruck(f, rng, rng.pick(['#e8e4d8', '#e0a22a', '#c23b2e']), rng.pick(['#1f4f8a', '#1f5a36', '#b3261e'])),
    sidewalkShed,
    (f, b, rng) => bed(f, 3.6, 2.8, rng, { wall: '#7a7268', tex: 'stone' }),
    (f, b, rng) => stall(f, rng, 3.4, '#2f6a4a', undefined, 'fruit'),
    (f, b, rng) => stall(f, rng, 3, '#c23b2e', '#f4f1ea', 'toys'),
  ],
  london: [
    pubGarden,
    railedGarden,
    (f) => stationSteps(f, { rail: IRON, globe: '#fff0c8', board: '#16305a', band: '#ffffff' }),
    (f, b, rng) => stall(f, rng, 3.4, '#1f4a3a', '#f4efe2', 'fruit'),
    (f, b, rng) => stall(f, rng, 3, '#5a1a24', '#f4efe2', 'cloth'),
    (f, b, rng) => bed(f, 3.4, 2.6, rng, { wall: '#c9c0aa', tex: 'stone' }),
  ],
  'hong-kong': [
    daiPaiDong,
    (f, b, rng) => stall(f, rng, 3.6, '#c9302a', '#f4efe2', 'cloth'),
    (f, b, rng) => stall(f, rng, 3.6, '#2f6fa8', '#f4efe2', 'toys'),
    (f, b, rng) => stall(f, rng, 3.4, '#2f7a5a', undefined, 'fruit'),
    bambooScaffold,
    incenseShrine,
    daiPaiDong,
  ],
  'san-francisco': [
    parklet,
    flowerStand,
    (f, b, rng) => foodTruck(f, rng, rng.pick(['#2a8aa0', '#e8a0b0', '#f2c14a']), rng.pick(['#c23b2e', '#fbf6ea', '#1f4a4a'])),
    muralWall,
    (f, b, rng) => bed(f, 3.8, 2.8, rng, { wall: '#b98a5a', tex: 'wood', greens: ['#6a8a5a', '#8aa06a', '#4a7a4a'], blooms: ['#f08a3a', '#f6b83a', '#b05ac0', '#e8506a'], tall: false }),
    (f, b, rng) => stall(f, rng, 3.4, '#d9a02a', '#fbf6ea', 'fruit'),
  ],
  singapore: [
    pavilion,
    tropics,
    walkway,
    tropics,
    (f, b, rng) => stall(f, rng, 3.4, '#d9502a', '#fbf6ea', 'fruit'),
    (f, b, rng) => parasolSet(f, rng, rng.pick(['#d9502a', '#2f8a5a', '#e0b02a'])),
  ],
};

interface Ctx {
  def: CityDef;
  b: Builders;
  rng: Rng;
  blocks: Rect[];
  doors: { x: number; z: number }[];
  reserved: Rect[];
  inWater: (x: number, z: number, m?: number) => boolean;
}

/** Fills the corners and sides of each main building's block, keeping doors and pavements clear. */
export function buildSetpieces(c: Ctx) {
  const mix = MIX[c.def.id];
  if (!mix) return;
  const { b, rng } = c;
  let next = Math.floor(rng.next() * mix.length);
  const try1 = (x: number, z: number, rot: number, hw: number, hd: number, piece: Piece) => {
    const side = Math.abs(Math.sin(rot)) > 0.5;
    const r: Rect = { minX: x - (side ? hd : hw), maxX: x + (side ? hd : hw), minZ: z - (side ? hw : hd), maxZ: z + (side ? hw : hd) };
    if (c.inWater(x, z, 5)) return false;
    if (c.reserved.some((v) => r.minX < v.maxX && r.maxX > v.minX && r.minZ < v.maxZ && r.maxZ > v.minZ)) return false;
    if (c.doors.some((d) => d.x > r.minX - 3 && d.x < r.maxX + 3 && d.z > r.minZ - 3 && d.z < r.maxZ + 3)) return false;
    piece(new Frame(x, z, rot, b), b, rng);
    c.reserved.push(r);
    return true;
  };
  for (const bd of c.def.buildings) {
    const side = bd.door === 'east' || bd.door === 'west';
    const hw = (side ? bd.size[1] : bd.size[0]) / 2;
    const hd = (side ? bd.size[0] : bd.size[1]) / 2;
    const [cx, cz] = bd.pos;
    const blk = c.blocks.find((k) => cx > k.minX && cx < k.maxX && cz > k.minZ && cz < k.maxZ);
    if (!blk) continue;
    // Corners of the block, facing the street they stand beside
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const ex = sx < 0 ? blk.minX : blk.maxX;
        const ez = sz < 0 ? blk.minZ : blk.maxZ;
        const gx = Math.abs(ex - cx) - hw;
        const gz = Math.abs(ez - cz) - hd;
        // Stand in the deeper of the two gaps, looking out to its street
        const z0 = gz >= gx;
        const x = ex - sx * (z0 ? 5.6 : 3 + (gx - 3) / 2 + 0.4);
        const z = ez - sz * (z0 ? 3 + (gz - 3) / 2 + 0.2 : 5.6);
        const rot = z0 ? (sz > 0 ? 0 : Math.PI) : sx > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (try1(x, z, rot, 2.3, 1.6, mix[next % mix.length])) next++;
      }
    // Between them, seats, lamps and beds along each side with room
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const gap = dx ? (dx > 0 ? blk.maxX - cx : cx - blk.minX) - hw : (dz > 0 ? blk.maxZ - cz : cz - blk.minZ) - hd;
      if (gap < 6.5) continue;
      const off = (dx ? hw : hd) + (gap - 3.1 + 2.0) / 2 + 0.4;
      const rot = Math.atan2(dx, dz);
      for (const t of [-4.2, 0, 4.2]) {
        const x = cx + (dx ? dx * off : t);
        const z = cz + (dx ? t : dz * off);
        if (t === 0) try1(x, z, rot, 1.2, 0.9, (f) => benchPair(f));
        else if (try1(x, z, rot, 1.1, 0.8, (f) => bed(f, 2, 1.2, rng, c.def.id === 'singapore' ? { greens: ['#2f7a3c', '#3d8a42', '#62a84a'], tall: false } : { tall: rng.chance(0.5) }))) {
          if (rng.chance(0.4)) lampCluster(new Frame(x + (dx ? 0 : Math.sign(t) * 1.5), z + (dx ? Math.sign(t) * 1.5 : 0), rot, b), c.def.id === 'san-francisco' ? '#2a5a4a' : IRON);
        }
      }
    }
  }
  // Whatever pavement is still bare gets a stall or a garden too, every few metres along each street
  for (const blk of c.blocks) {
    if (blk.maxX - blk.minX < 14 || blk.maxZ - blk.minZ < 14) continue;
    for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const len = dx ? blk.maxZ - blk.minZ : blk.maxX - blk.minX;
      const mid = dx ? (blk.minZ + blk.maxZ) / 2 : (blk.minX + blk.maxX) / 2;
      for (let t = -len / 2 + 5.8; t <= len / 2 - 5.8; t += 5.6) {
        const x = dx ? (dx > 0 ? blk.maxX : blk.minX) - dx * 5.1 : mid + t;
        const z = dx ? mid + t : (dz > 0 ? blk.maxZ : blk.minZ) - dz * 5.1;
        if (rng.chance(0.25)) continue;
        if (try1(x, z, Math.atan2(dx, dz), 2.3, 1.6, mix[next % mix.length])) next++;
      }
    }
  }
}

/** Hong Kong: signs crowd out over the traffic from steel frames on both pavements, one above another. */
function signGantry(f: Frame, b: Builders, half: number, rng: Rng) {
  const shops = SHOPS['hong-kong'];
  const tall = TALL['hong-kong'];
  for (const side of [-1, 1]) {
    const post = side * half;
    f.geom(cylinder(0.1, 0.13, 11.5, 8), post, 5.75, 0, '#5a5f66', 0, 0, 0, 1, 'solid', 'metal');
    f.collider(post, 0, 0.4, 0.4, 0, 6);
    let y = 6.2;
    for (let k = 0; k < 2; k++) {
      const wide = rng.chance(0.6);
      const w = wide ? rng.range(4, 5.4) : 1.25;
      const h = wide ? w * 0.3 : 4.2;
      const x = post - side * (w / 2 + 0.25);
      const i = Math.floor(rng.next() * (wide ? shops : tall).length);
      if (y + h > 12.4) break;
      f.block(x, y - 0.1, 0, w + 0.2, h + 0.2, 0.26, (wide ? shops : tall)[i].bg);
      f.block(post - side * (w / 2), y + h + 0.16, 0, w + 0.4, 0.09, 0.09, '#5a5f66');
      for (const face of [1, -1]) {
        const [wx, wz] = f.world(x, face * 0.14);
        b.shopSigns.push({ city: 'hong-kong', tall: !wide, i, x: wx, y: y + h / 2, z: wz, rotY: f.rot + (face > 0 ? 0 : Math.PI), w, h });
        // Neon tube round the edge
        f.block(x, y - 0.06, face * 0.15, w, 0.06, 0.03, wide ? '#ff5a7a' : '#5affea', 'neon');
        f.block(x, y + h, face * 0.15, w, 0.06, 0.03, wide ? '#ff5a7a' : '#5affea', 'neon');
      }
      y += h + 0.5;
    }
  }
}

/** What each city strings across its streets. */
export function buildOverhead(def: CityDef, b: Builders, rng: Rng, inWater: (x: number, z: number, m?: number) => boolean) {
  const id = def.id;
  if (id === 'new-york') return;
  const half = def.roads.width / 2 + 3.4;
  const spans: { x: number; z: number; alongX: boolean }[] = [];
  const step = id === 'hong-kong' ? 9 : 12;
  for (const rx of def.roads.xs) for (let z = -def.half + 8; z < def.half - 6; z += step) if (def.roads.zs.every((rz) => Math.abs(rz - z) > def.roads.width / 2 + 6)) spans.push({ x: rx, z, alongX: true });
  for (const rz of def.roads.zs) for (let x = -def.half + 8; x < def.half - 6; x += step) if (def.roads.xs.every((r) => Math.abs(r - x) > def.roads.width / 2 + 6)) spans.push({ x, z: rz, alongX: false });
  for (const s of spans) {
    if (inWater(s.x, s.z, 8)) continue;
    // Not over the central square or the way in, and not on every street
    if (Math.abs(s.x) < 20 && Math.abs(s.z) < 20) continue;
    if (!rng.chance(id === 'hong-kong' ? 0.8 : id === 'san-francisco' ? 0.8 : 0.4)) continue;
    const f = new Frame(s.x, s.z, s.alongX ? 0 : Math.PI / 2, b);
    if (id === 'hong-kong' && rng.chance(0.62)) {
      signGantry(f, b, half, rng);
      continue;
    }
    const y0 = id === 'san-francisco' ? 7.4 : 8.4;
    const n = 14;
    const at = (t: number) => y0 - (1 - t * t) * (id === 'san-francisco' ? 0.15 : 1.1);
    if (id !== 'san-francisco') for (const sd of [-1, 1]) f.geom(cylinder(0.05, 0.08, y0, 6), sd * half, y0 / 2, 0, '#4a4f55');
    for (let k = 0; k < n; k++) {
      const t0 = -1 + (2 * k) / n;
      const t1 = -1 + (2 * (k + 1)) / n;
      const ya = at(t0);
      const yb = at(t1);
      const len = Math.hypot((t1 - t0) * half, yb - ya);
      f.geom(new THREE.BoxGeometry(len, 0.035, 0.035), ((t0 + t1) / 2) * half, (ya + yb) / 2, 0, '#2a2c2e', 0, 0, Math.atan2(yb - ya, (t1 - t0) * half), 1, 'fine');
      const x = t1 * half;
      if (k === n - 1) continue;
      if (id === 'london') {
        const cols = ['#b3261e', '#f4f1ea', '#1f3a7a'];
        f.geom(new THREE.CylinderGeometry(0.001, 0.3, 0.55, 3), x, yb - 0.3, 0, cols[k % 3], Math.PI, 0, 0, 1, 'fine');
      } else if (id === 'hong-kong') {
        if (k % 2) {
          f.geom(sphere(0.32, 8, 6), x, yb - 0.45, 0, '#e8452a', 0, 0, 0, 1, 'neon');
          f.block(x, yb - 0.95, 0, 0.1, 0.24, 0.1, '#e8c04a', 'fine');
        }
      } else if (id === 'singapore') f.geom(new THREE.OctahedronGeometry(0.26), x, yb - 0.32, 0, ['#e8507a', '#f0b52a', '#2f9ab0', '#5aa84a'][k % 4], 0, 0, 0, 1, 'neon');
    }
  }
  // San Francisco: a pair of trolley wires running down the avenues between the spans
  if (id === 'san-francisco')
    for (const rx of def.roads.xs) for (const o of [-1.6, 1.6]) {
      const z0 = -def.half + 8;
      const z1 = def.half - 4;
      b.solid.box(rx + o, 7.3, (z0 + z1) / 2, 0.05, 0.05, z1 - z0, '#26282a', { ao: false });
    }
}

