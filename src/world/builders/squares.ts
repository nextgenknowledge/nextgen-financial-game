/**
 * Each city's signature square: the block in the middle of the city, ringed by its main
 * buildings, where you arrive. Recognizable-but-original takes on real places:
 *
 *   times      New York: screen-wrapped towers, the red steps and the bowtie paving
 *   trafalgar  London: a tall column on a lion-guarded plinth, twin fountains, a stone terrace
 *   statue     Hong Kong: granite paving with reflecting pools, a canopy pavilion and palms
 *   union      San Francisco: a granite column under a winged figure, palms and lawns
 *   raffles    Singapore: a lawn ringed by trees, station canopies and a ring sculpture
 *
 * Plus a few district pieces placed elsewhere in a city: the coat-hanger bank tower (Hong Kong),
 * the ferry terminal with its clock tower (San Francisco) and the riverside shophouses (Singapore).
 * All names on screens and signs are fictional.
 */
import * as THREE from 'three';
import { cylinder, sphere } from '@/engine/voxel';
import type { Rng } from '@/game/rng';
import { AD_COPY } from '../signage';
import { Frame, shade, type Builders } from './buildings';

/** Half-size of the open square inside the central block (the kerb is at 17). */
const S = 15.5;

export function buildSquare(f: Frame, b: Builders, kind: string, rng: Rng) {
  switch (kind) {
    case 'times':
      return timesSquare(f, b, rng);
    case 'trafalgar':
      return trafalgar(f, b);
    case 'statue':
      return statueSquare(f, b);
    case 'union':
      return unionSquare(f, b);
    case 'raffles':
      return rafflesPlace(f, b);
  }
}

/* ───────── shared pieces ───────── */

/** Paving over the whole block, flush with the kerb top. */
function paving(f: Frame, color: string, tex: string, joint = 2.4) {
  f.tb(0, 0.16, 0, 33.6, 0.03, 33.6, color, tex, tex);
  // Laid in large flags: fine mortar joints, a few slabs a shade off, and a granite kerb band
  const dark = shade(color, 0.72);
  for (let x = -16.8 + joint; x < 16.8; x += joint) f.block(x, 0.19, 0, 0.05, 0.012, 33.6, dark);
  for (let z = -16.8 + joint; z < 16.8; z += joint) f.block(0, 0.19, z, 33.6, 0.012, 0.05, dark);
  for (let i = 0; i < 40; i++) {
    const gx = Math.floor(((i * 7919) % 97) / 97 * (33.6 / joint));
    const gz = Math.floor(((i * 104729) % 89) / 89 * (33.6 / joint));
    f.block(-16.8 + (gx + 0.5) * joint, 0.19, -16.8 + (gz + 0.5) * joint, joint - 0.1, 0.008, joint - 0.1, shade(color, i % 2 ? 0.93 : 1.05));
  }
  for (const sgn of [-1, 1]) {
    f.block(0, 0.19, sgn * 16.4, 33.6, 0.014, 0.8, shade(color, 0.8));
    f.block(sgn * 16.4, 0.19, 0, 0.8, 0.014, 33.6, shade(color, 0.8));
  }
}

/** A screen on a building face. `rot` turns local +Z to the way the screen faces. */
function screen(f: Frame, b: Builders, x: number, y: number, z: number, rot: number, w: number, h: number, ad: number) {
  const a = AD_COPY[((ad % AD_COPY.length) + AD_COPY.length) % AD_COPY.length];
  const sx = Math.sin(rot);
  const sz = Math.cos(rot);
  // Dark bezel, then the lit picture just in front of it
  f.geom(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.25), x, y + h / 2, z, '#16181c', 0, rot);
  const [wx, wz] = f.world(x + sx * 0.16, z + sz * 0.16);
  b.signs.push({ text: a.name, sub: a.tag, x: wx, y: y + h / 2, z: wz, rotY: f.rot + rot, w, h, bg: a.bg, fg: a.fg, kind: 'billboard' });
  // Neon edge so the screens glow at night
  f.geom(new THREE.BoxGeometry(w + 0.3, 0.12, 0.1), x + sx * 0.14, y + h + 0.16, z + sz * 0.14, a.fg, 0, rot, 0, 1, 'neon');
  f.geom(new THREE.BoxGeometry(w + 0.3, 0.12, 0.1), x + sx * 0.14, y - 0.16, z + sz * 0.14, a.fg, 0, rot, 0, 1, 'neon');
}

function palm(f: Frame, x: number, z: number, h: number, lean = 0.08) {
  for (let k = 0; k < 6; k++) {
    const t = k / 6;
    f.geom(cylinder(0.26 - t * 0.06, 0.3 - t * 0.06, h / 6 + 0.05, 7), x + lean * h * t, (h / 6) * (k + 0.5), z, k % 2 ? '#8a7254' : '#7a6448', 0, 0, 0, 1, 'solid', 'bark');
  }
  const tx = x + lean * h;
  // Fronds arch out from the crown and droop toward their tips
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
    const frond = new THREE.BoxGeometry(0.55, 0.07, 3.4).translate(0, 0, 1.7).rotateX(-(0.35 + (i % 3) * 0.12));
    f.geom(frond, tx, h - 0.1, z, i % 2 ? '#4f7f38' : '#5f9142', 0, a, 0, 1, 'solid', 'leaves');
  }
  f.geom(sphere(0.45, 8, 6), tx, h, z, '#6a5236');
  f.collider(x, z, 0.6, 0.6, 0, 4);
}

function bench(f: Frame, x: number, z: number, rot: number, wood = '#8a5e3a') {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const p = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  let [px, pz] = p(0, 0);
  f.geom(new THREE.BoxGeometry(2.2, 0.12, 0.62), px, 0.62, pz, wood, 0, rot);
  [px, pz] = p(0, -0.3);
  f.geom(new THREE.BoxGeometry(2.2, 0.55, 0.1), px, 1.0, pz, wood, 0, rot);
  for (const lx of [-0.95, 0.95]) {
    [px, pz] = p(lx, 0);
    f.geom(new THREE.BoxGeometry(0.1, 0.62, 0.6), px, 0.47, pz, '#2a2d31', 0, rot);
  }
  f.collider(x, z, 1.4, 1.4, 0, 0.7);
}

function planter(f: Frame, x: number, z: number, w: number, d: number, stone = '#8f8a80', leaf = '#3f6e34') {
  f.tb(x, 0.16, z, w, 0.7, d, stone, 'concrete', 'concrete');
  f.tb(x, 0.86, z, w - 0.3, 0.05, d - 0.3, '#4a3a2a', 'grass');
  for (let i = 0; i < Math.max(1, Math.round((w * d) / 3)); i++) {
    const t = (i + 0.5) / Math.max(1, Math.round((w * d) / 3));
    const lx = x - w / 2 + 0.6 + ((t * 7.3) % 1) * (w - 1.2);
    const lz = z - d / 2 + 0.6 + ((t * 3.1) % 1) * (d - 1.2);
    f.geom(sphere(0.55, 7, 5), lx, 1.25, lz, shade(leaf, 0.9 + (i % 3) * 0.08), 0, 0, 0, 1, 'solid', 'leaves');
  }
  f.collider(x, z, w, d, 0, 0.9);
}

/** Bronze lion lying sphinx-style (London's column plinth). */
function lion(f: Frame, x: number, y: number, z: number, rot: number) {
  const bronze = '#6a5f4a';
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const P = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  let [px, pz] = P(0, -0.3);
  f.geom(new THREE.SphereGeometry(1, 10, 8).scale(0.75, 0.6, 1.7), px, y + 0.6, pz, bronze, 0, rot, 0, 1, 'solid', 'metal');
  [px, pz] = P(0, 1.2);
  f.geom(sphere(0.78, 10, 8), px, y + 1.15, pz, shade(bronze, 0.9), 0, 0, 0, 1, 'solid', 'metal');
  [px, pz] = P(0, 1.75);
  f.geom(new THREE.SphereGeometry(1, 8, 6).scale(0.38, 0.42, 0.4), px, y + 1.1, pz, bronze, 0, rot, 0, 1, 'solid', 'metal');
  for (const lx of [-0.4, 0.4]) {
    [px, pz] = P(lx, 1.9);
    f.geom(new THREE.BoxGeometry(0.32, 0.28, 1.2), px, y + 0.14, pz, bronze, 0, rot);
  }
  [px, pz] = P(0, -1.9);
  f.geom(new THREE.BoxGeometry(0.12, 0.12, 1.2), px, y + 0.2, pz, bronze, 0, rot + 0.5);
}

/** Robed figure on a pedestal top (used on columns and plinths). */
function figure(f: Frame, x: number, y: number, z: number, h: number, color: string, wings = false) {
  for (let k = 0; k < 4; k++) f.geom(cylinder(0.32 * h - k * 0.04 * h, 0.36 * h - k * 0.04 * h, 0.3 * h, 10), x, y + 0.15 * h + k * 0.28 * h, z, color, 0, 0, 0, 1, 'solid', 'metal');
  f.geom(sphere(0.17 * h, 10, 8), x, y + 1.3 * h, z, color, 0, 0, 0, 1, 'solid', 'metal');
  // Raised right arm
  f.geom(cylinder(0.06 * h, 0.07 * h, 0.7 * h, 8), x + 0.32 * h, y + 1.35 * h, z, color, 0, 0, -0.35, 1, 'solid', 'metal');
  if (wings) {
    for (const sx of [-1, 1]) {
      f.geom(new THREE.BoxGeometry(0.06 * h, 0.9 * h, 0.5 * h), x + sx * 0.25 * h, y + 1.2 * h, z - 0.25 * h, color, 0.5, 0, sx * 0.55, 1, 'solid', 'metal');
      f.geom(new THREE.BoxGeometry(0.05 * h, 0.6 * h, 0.35 * h), x + sx * 0.45 * h, y + 1.55 * h, z - 0.4 * h, color, 0.6, 0, sx * 0.8, 1, 'solid', 'metal');
    }
    f.geom(new THREE.TorusGeometry(0.16 * h, 0.03 * h, 6, 14), x + 0.5 * h, y + 1.75 * h, z, color, Math.PI / 2, 0, 0, 1, 'solid', 'metal');
  }
}

/* ───────── New York: the crossroads of screens ───────── */

function timesSquare(f: Frame, b: Builders, rng: Rng) {
  // Dark granite with the old line of the avenue running corner to corner in pale stone
  paving(f, '#6d6e70', 'pave-nyc', 3.0);
  for (const a of [Math.PI / 4, -Math.PI / 4]) f.geom(new THREE.BoxGeometry(5.2, 0.025, 40), 0, 0.2, 0, '#b4aea3', 0, a, 0, 1, 'solid', 'stone');
  // Steel discs set in the paving
  for (let i = 0; i < 40; i++) {
    const x = rng.range(-14, 14);
    const z = rng.range(-14, 14);
    f.geom(cylinder(0.32, 0.32, 0.02, 12), x, 0.205, z, '#c9cdd3', 0, 0, 0, 1, 'solid', 'metal');
  }

  // Four screen towers on the corners; the middle stays open, looking up the avenue
  const towers = [
    { x: -12.5, z: -12.5, h: 46, faces: [Math.PI / 2, 0], ball: true },
    { x: 12.5, z: -12.5, h: 40, faces: [-Math.PI / 2, 0], ball: false },
    { x: -12.5, z: 12.5, h: 34, faces: [Math.PI / 2, Math.PI], ball: false },
    { x: 12.5, z: 12.5, h: 38, faces: [-Math.PI / 2, Math.PI], ball: false },
  ];
  let ad = Math.floor(rng.next() * AD_COPY.length);
  for (const t of towers) {
    const W = 6;
    f.tb(t.x, 0, t.z, W, t.h, W, '#2b3038', 'fac-glass', 'roof-gravel');
    f.collider(t.x, t.z, W, W, 0, t.h);
    // Shopfront band at street level, glowing
    f.tb(t.x, 0, t.z, W + 0.3, 4.2, W + 0.3, '#3a3f47', 'metal', 'metal');
    for (const r of t.faces) {
      const nx = Math.sin(r);
      const nz = Math.cos(r);
      const fx = t.x + nx * (W / 2 + 0.16);
      const fz = t.z + nz * (W / 2 + 0.16);
      f.geom(new THREE.BoxGeometry(W - 0.6, 2.6, 0.08), fx, 1.6, fz, '#ffe7a8', 0, r, 0, 1, 'lit');
      // Stack of screens up the face, big ones low, a tall one above
      let y = 5;
      for (const sh of [4.6, 7.2, 4.2, 6]) {
        if (y + sh > t.h - 2) break;
        screen(f, b, t.x + nx * (W / 2 + 0.15), y, t.z + nz * (W / 2 + 0.15), r, W + 1.2, sh, ad++);
        y += sh + 0.8;
      }
    }
    // Ticker band wrapping the tower above the shopfronts
    for (const r of t.faces) f.ticker(t.x + Math.sin(r) * (W / 2 + 0.4), 4.4, t.z + Math.cos(r) * (W / 2 + 0.4), W + 0.4, 0.8, r);
    // Rooftop: water tank on most, the New Year ball mast on the tallest
    if (t.ball) {
      f.block(t.x, t.h, t.z, 0.5, 9, 0.5, '#9aa0a8');
      f.geom(sphere(1.5, 16, 12), t.x, t.h + 7.5, t.z, '#dfe9ff', 0, 0, 0, 1, 'neon');
      for (const y of [2, 4.5]) f.block(t.x, t.h + y, t.z, 2.4, 0.2, 2.4, '#6a7078');
    } else {
      for (const [lx, lz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) f.block(t.x + lx, t.h, t.z + lz, 0.18, 2, 0.18, '#3a3f45');
      f.geom(cylinder(1.5, 1.5, 2.6, 12), t.x, t.h + 3.3, t.z, '#8a6a4a', 0, 0, 0, 1, 'solid', 'wood');
      f.geom(new THREE.ConeGeometry(1.6, 1.2, 12), t.x, t.h + 5.2, t.z, '#5a4a3a');
    }
  }

  // The red steps: a glowing grandstand facing up the square, ticket booth tucked beneath
  const steps = 8;
  const rise = 0.4;
  const z0 = 7.4;
  for (let k = 0; k < steps; k++) {
    const z = z0 + k * 1.0;
    const top = (k + 1) * rise;
    f.tb(0, 0.16, z + (steps - k) * 0.5, 13, top, (steps - k) * 1.0, '#b81f26', 'metal', 'metal');
    // Riser glows red at night
    f.block(0, 0.16 + top - rise + 0.05, z - 0.02, 12.6, rise - 0.1, 0.05, '#ff3a3a', 'neon');
    f.collider(0, z + 0.5, 13, 1.0, 0, 0.16 + top);
  }
  // Glass balustrades up both sides
  for (const sx of [-1, 1]) {
    f.geom(new THREE.BoxGeometry(0.08, 1.1, 8.4), sx * 6.55, 0.16 + steps * rise * 0.5 + 0.9, z0 + 4, '#bcd6e6', -Math.atan2(steps * rise, 8), 0, 0, 1, 'solid');
    f.collider(sx * 6.55, z0 + 4, 0.2, 8.4, 0, 4.6);
  }
  f.tb(0, 0.16 + steps * rise, z0 + steps + 0.4, 13, 1.0, 0.3, '#b81f26', 'metal');
  f.collider(0, z0 + steps + 0.4, 13, 0.3, 0, 4.6);
  const [bx, bz] = f.world(0, z0 + steps + 0.6);
  b.signs.push({ kind: 'marquee', text: 'Half-Price Tickets', x: bx, y: 2.2, z: bz, rotY: f.rot, w: 7, h: 1.2, bg: '#1a0a0a', fg: '#ffd23a' });

  // Café tables and red chairs on the open paving
  for (const [x, z] of [[-7, -3], [-4.5, -7], [7, -3], [4.5, -7], [-8, 2], [8, 2]]) {
    f.geom(cylinder(0.45, 0.45, 0.05, 10), x, 0.95, z, '#c9cdd3', 0, 0, 0, 1, 'solid', 'metal');
    f.block(x, 0.16, z, 0.08, 0.8, 0.08, '#3a3f45');
    for (const a of [0, Math.PI]) f.geom(new THREE.BoxGeometry(0.45, 0.5, 0.45), x + Math.sin(a) * 0.8, 0.45, z + Math.cos(a) * 0.8, '#c4262c');
    f.collider(x, z, 1.0, 1.0, 0, 1);
  }
}

/* ───────── London: a column square ───────── */

function trafalgar(f: Frame, b: Builders) {
  paving(f, '#c7bca5', 'pave-york', 1.8);
  const stone = '#e2dac6';
  // Terrace along the north side with a wide flight of steps in the middle
  for (const sx of [-1, 1]) {
    f.tb(sx * 10, 0.16, -14, 11, 1.3, 2.6, '#cfc6b0', 'stone', 'stone');
    f.collider(sx * 10, -14, 11, 2.6, 0, 1.46);
    // Balustrade
    for (let x = 5; x <= 15; x += 0.7) f.geom(cylinder(0.12, 0.16, 0.7, 6), sx * x, 1.82, -12.8, stone, 0, 0, 0, 1, 'solid', 'stone');
    f.block(sx * 10, 2.17, -12.8, 11, 0.16, 0.36, stone);
    f.collider(sx * 10, -12.8, 11, 0.4, 0, 2.4);
  }
  for (let k = 0; k < 3; k++) {
    f.tb(0, 0.16, -13.2 - k * 0.6, 9, 0.43 * (k + 1), 0.6 + (2 - k) * 0, '#d6cdb6', 'stone', 'stone');
    f.collider(0, -13.2 - k * 0.6, 9, 0.6, 0, 0.16 + 0.43 * (k + 1));
  }

  // The column: stepped plinth guarded by four lions, a fluted shaft, a capital and a figure
  const cz = -3;
  f.tb(0, 0.16, cz, 11, 0.5, 11, '#cbc2ac', 'stone', 'stone');
  f.tb(0, 0.66, cz, 9.6, 0.5, 9.6, '#d3cab4', 'stone', 'stone');
  f.tb(0, 1.16, cz, 4.6, 6, 4.6, stone, 'stone', 'stone');
  f.tb(0, 7.16, cz, 5.2, 0.6, 5.2, '#d8d0bc', 'stone', 'stone');
  // Bronze relief panels on the pedestal
  for (const [x, z, r] of [[0, 2.32, 0], [0, -2.32, Math.PI], [2.32, 0, Math.PI / 2], [-2.32, 0, -Math.PI / 2]] as const) f.geom(new THREE.BoxGeometry(3, 2.6, 0.06), x, 3.4, cz + z, '#8a7a56', 0, r, 0, 1, 'solid', 'metal');
  f.collider(0, cz, 9.6, 9.6, 0, 1.16);
  f.collider(0, cz, 4.6, 4.6, 0, 8);
  for (const [x, z, r] of [[0, 3.6, 0], [0, -3.6, Math.PI], [3.6, 0, Math.PI / 2], [-3.6, 0, -Math.PI / 2]] as const) {
    // Lions lie on the lower plinth, two along each axis, facing out
    lion(f, x * 1.0 + (Math.abs(r) === Math.PI / 2 ? 0 : 0), 1.16, cz + z, r);
    f.collider(x, cz + z, 1.8, 1.8, 0, 2.6);
  }
  const shaftH = 26;
  for (let k = 0; k < 6; k++) f.geom(cylinder(0.95 - k * 0.03, 1.0 - k * 0.03, shaftH / 6 + 0.02, 16), 0, 7.76 + (shaftH / 6) * (k + 0.5), cz, '#ddd5c1', 0, 0, 0, 1, 'solid', 'stone');
  // Bronze capital, drum and the admiral on top
  f.geom(cylinder(1.6, 0.9, 1.6, 12), 0, 7.76 + shaftH + 0.8, cz, '#5d5a46', 0, 0, 0, 1, 'solid', 'metal');
  f.tb(0, 7.76 + shaftH + 1.6, cz, 2.6, 0.4, 2.6, '#cfc6b0', 'stone', 'stone');
  f.geom(cylinder(0.8, 0.9, 1.4, 12), 0, 7.76 + shaftH + 2.7, cz, '#d8d0bc', 0, 0, 0, 1, 'solid', 'stone');
  figure(f, 0, 7.76 + shaftH + 3.4, cz, 2.4, '#8a8a7c');

  // Twin fountains either side
  for (const sx of [-1, 1]) {
    const fx = sx * 10;
    const fz = 1;
    f.geom(cylinder(3.6, 3.7, 0.7, 28), fx, 0.5, fz, '#cfc6b0', 0, 0, 0, 1, 'solid', 'stone');
    f.geom(cylinder(3.2, 3.2, 0.08, 28), fx, 0.82, fz, '#5f8fa8', 0, 0, 0, 1, 'solid');
    f.geom(cylinder(0.4, 0.6, 2.2, 10), fx, 1.9, fz, '#cfc6b0', 0, 0, 0, 1, 'solid', 'stone');
    f.geom(cylinder(1.6, 0.6, 0.4, 16), fx, 3.0, fz, '#cfc6b0', 0, 0, 0, 1, 'solid', 'stone');
    f.geom(cylinder(0.12, 0.3, 1.8, 8), fx, 4.0, fz, '#d6eef8', 0, 0, 0, 1, 'neon');
    f.collider(fx, fz, 6.4, 6.4, 0, 1.0);
  }
  // Four corner plinths, three with statues and one left empty for new art
  for (const [x, z, fig] of [[-14, 12, true], [14, 12, true], [-14, -10, true], [14, -10, false]] as const) {
    f.tb(x, 0.16, z, 2.6, 4, 2.6, stone, 'stone', 'stone');
    f.tb(x, 4.16, z, 3, 0.4, 3, '#d8d0bc', 'stone', 'stone');
    if (fig) figure(f, x, 4.56, z, 1.8, '#4e4b40');
    else f.geom(new THREE.TorusKnotGeometry(0.7, 0.22, 48, 8), x, 5.8, z, '#2f7ab8', 0, 0, 0, 1, 'solid', 'metal');
    f.collider(x, z, 3, 3, 0, 5);
  }
  // Old-style lamp standards round the square
  for (const [x, z] of [[-5, 8], [5, 8], [-15, 2], [15, 2]]) {
    f.geom(cylinder(0.12, 0.2, 4, 8), x, 2.16, z, '#22262a', 0, 0, 0, 1, 'solid', 'metal');
    f.geom(sphere(0.35, 8, 6), x, 4.4, z, '#ffe6a8', 0, 0, 0, 1, 'neon');
    f.collider(x, z, 0.4, 0.4, 0, 4);
  }
  for (const [x, z, r] of [[-7, 13.5, 0], [7, 13.5, 0]] as const) bench(f, x, z, r + Math.PI, '#6a4a2e');
  void b;
}

/* ───────── Hong Kong: pools, a pavilion and the tram stop ───────── */

function statueSquare(f: Frame, b: Builders) {
  paving(f, '#bdb6aa', 'stone', 5);
  // Reflecting pools with rows of jets
  for (const [x, z] of [[-8, -6], [8, -6], [-8, 4], [8, 4]]) {
    f.tb(x, 0.16, z, 9, 0.55, 5.4, '#b8b0a0', 'stone', 'stone');
    f.block(x, 0.71, z, 8.4, 0.04, 4.8, '#3f7f96', 'solid');
    for (let k = -3; k <= 3; k += 2) {
      f.geom(cylinder(0.05, 0.07, 1.1, 6), x + k * 1.1, 1.25, z, '#e4f3fa', 0, 0, 0, 1, 'lit');
      f.geom(sphere(0.22, 8, 6), x + k * 1.1, 1.85, z, '#e4f3fa', 0, 0, 0, 1, 'lit');
    }
    f.collider(x, z, 9, 5.4, 0, 0.75);
  }
  // Canopy pavilion at the harbour end
  for (const [x, z] of [[-5, -13.5], [5, -13.5], [-5, -10.5], [5, -10.5]]) {
    f.geom(cylinder(0.25, 0.25, 4.4, 10), x, 2.36, z, '#f2f2ee', 0, 0, 0, 1, 'solid', 'concrete');
    f.collider(x, z, 0.5, 0.5, 0, 4.6);
  }
  f.tb(0, 4.56, -12, 12.4, 0.4, 5, '#f2f2ee', 'concrete', 'concrete');
  f.tb(0, 4.96, -12, 11, 0.5, 3.6, '#a3201c', 'roof-tiles', 'roof-tiles');
  // Banker's statue under its own little canopy at the south end
  f.tb(-11, 0.16, 11, 3.2, 1.8, 3.2, '#9a9284', 'stone', 'stone');
  figure(f, -11, 1.96, 11, 1.8, '#4e4a3c');
  f.collider(-11, 11, 3.2, 3.2, 0, 4);
  // Umbrella trees and palms in planters
  for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) palm(f, x, z, 8.5);
  for (const [x, z] of [[-14, 0], [14, 0]]) planter(f, x, z, 2.4, 6, '#9a9284', '#3d6e3a');
  for (const [x, z, r] of [[-6, 12, Math.PI], [6, 12, Math.PI]] as const) bench(f, x, z, r, '#7a5a3a');
  void b;
}

/* ───────── San Francisco: a column, palms and lawns ───────── */

function unionSquare(f: Frame, b: Builders) {
  paving(f, '#d2c8b4', 'pave-sf', 2.0);
  // Raised lawns in the corners with low granite kerbs
  for (const [x, z] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) {
    f.tb(x, 0.16, z, 9, 0.45, 9, '#b9b2a0', 'stone', 'stone');
    f.tb(x, 0.61, z, 8.4, 0.04, 8.4, '#5f8f44', 'grass', 'grass');
    f.collider(x, z, 9, 9, 0, 0.62);
  }
  for (const [x, z] of [[-12, -12], [-8, -8], [12, -12], [8, -8], [-12, 12], [-8, 8], [12, 12], [8, 8]]) palm(f, x, z, 9 + ((x * z) % 3));
  // The column: granite base, polished shaft and a gilded winged figure
  f.tb(0, 0.16, 0, 6, 0.6, 6, '#a8a090', 'stone', 'stone');
  f.tb(0, 0.76, 0, 4.4, 2.6, 4.4, '#c9c1ae', 'stone', 'stone');
  f.tb(0, 3.36, 0, 4.8, 0.4, 4.8, '#b9b19e', 'stone', 'stone');
  f.collider(0, 0, 6, 6, 0, 3.8);
  for (let k = 0; k < 5; k++) f.geom(cylinder(0.7 - k * 0.02, 0.74 - k * 0.02, 4.6, 14), 0, 3.76 + 4.6 * (k + 0.5), 0, '#e2dccd', 0, 0, 0, 1, 'solid', 'marble');
  f.geom(cylinder(1.2, 0.7, 1.0, 12), 0, 27.3, 0, '#c9c1ae', 0, 0, 0, 1, 'solid', 'stone');
  f.geom(sphere(0.9, 10, 8), 0, 28.4, 0, '#c9a24a', 0, 0, 0, 1, 'solid', 'metal');
  figure(f, 0, 29, 0, 2.6, '#d4ad4a', true);
  // Café kiosk and the ticket booth for the cable car
  f.tb(-12, 0.16, 0, 3, 2.6, 3, '#2a6a46', 'metal', 'metal');
  f.geom(new THREE.ConeGeometry(2.6, 0.9, 4), -12, 3.2, 0, '#c0362c', 0, Math.PI / 4);
  f.collider(-12, 0, 3, 3, 0, 3);
  for (const [x, z] of [[-6, 5], [6, 5], [-6, -5], [6, -5]]) {
    f.geom(cylinder(0.5, 0.5, 0.05, 10), x, 0.95, z, '#2a6a46', 0, 0, 0, 1, 'solid', 'metal');
    f.block(x, 0.16, z, 0.08, 0.8, 0.08, '#2a2d31');
    f.geom(new THREE.ConeGeometry(1.4, 0.5, 8), x, 2.6, z, '#e8e2d2');
    f.block(x, 0.96, z, 0.06, 1.4, 0.06, '#c9cdd3');
    f.collider(x, z, 1, 1, 0, 1);
  }
  void b;
}

/* ───────── Singapore: lawn, station canopies and a ring sculpture ───────── */

function rafflesPlace(f: Frame, b: Builders) {
  paving(f, '#d9d3c4', 'pave-sg', 1.6);
  // Oval lawn in the middle with a path round it
  f.geom(new THREE.CylinderGeometry(1, 1, 0.05, 40).scale(10, 1, 8), 0, 0.2, -2, '#5f9a44', 0, 0, 0, 1, 'solid', 'grass');
  f.geom(new THREE.CylinderGeometry(1, 1, 0.04, 40).scale(11, 1, 9), 0, 0.185, -2, '#b9b2a0', 0, 0, 0, 1, 'solid', 'stone');
  // Stacked bronze rings rising off the lawn
  for (let k = 0; k < 5; k++) f.geom(new THREE.TorusGeometry(1.5 - k * 0.15, 0.18, 8, 24), 0, 1.4 + k * 1.3, -2, '#b88a3a', Math.PI / 2 + (k % 2 ? 0.4 : -0.4), k * 0.7, 0, 1, 'solid', 'metal');
  f.geom(cylinder(0.15, 0.2, 7, 8), 0, 3.6, -2, '#8a6a3a', 0, 0, 0, 1, 'solid', 'metal');
  f.collider(0, -2, 2, 2, 0, 8);
  // Rain trees round the lawn: wide flat crowns on pale trunks
  for (const [x, z] of [[-12, -12], [0, -13.5], [12, -12], [-13.5, -2], [13.5, -2], [-12, 8], [12, 8]]) {
    f.geom(cylinder(0.3, 0.45, 5, 8), x, 2.66, z, '#9a8a74', 0, 0, 0, 1, 'solid', 'bark');
    f.geom(new THREE.SphereGeometry(1, 12, 8).scale(3.4, 1.4, 3.4), x, 6.2, z, '#3f7a3a', 0, 0, 0, 1, 'solid', 'leaves');
    f.geom(new THREE.SphereGeometry(1, 10, 6).scale(2.4, 1.0, 2.4), x + 0.6, 7.1, z - 0.4, '#4f8a42', 0, 0, 0, 1, 'solid', 'leaves');
    f.collider(x, z, 0.8, 0.8, 0, 5);
  }
  // Glass canopies over the station entrances
  for (const sx of [-1, 1]) {
    const x = sx * 9;
    const z = 11.5;
    for (const [dx, dz] of [[-2.4, -1.6], [2.4, -1.6], [-2.4, 1.6], [2.4, 1.6]]) {
      f.block(x + dx, 0.16, z + dz, 0.16, 3.2, 0.16, '#c9cdd3');
      f.collider(x + dx, z + dz, 0.3, 0.3, 0, 3.3);
    }
    f.geom(new THREE.BoxGeometry(5.6, 0.12, 4.0), x, 3.45, z, '#bfe0e8', 0.12, 0, 0, 1, 'solid');
    f.block(x, 0.16, z + 1.6, 4.4, 1.0, 0.12, '#c9cdd3');
    f.collider(x, z + 1.6, 4.4, 0.3, 0, 1.1);
    const [wx, wz] = f.world(x, z - 2.05);
    b.signs.push({ kind: 'transit', text: 'City Line', x: wx, y: 3.0, z: wz, rotY: f.rot + Math.PI, w: 2.4, h: 0.5, bg: '#d42e2e', fg: '#ffffff' });
  }
  for (const [x, z, r] of [[-5, 5, Math.PI], [5, 5, Math.PI]] as const) bench(f, x, z, r, '#7a5a3a');
  void b;
}

/* ───────── District pieces ───────── */

/** Hong Kong: steel bank tower hung from coat-hanger trusses on paired masts, open plaza below. */
export function buildHangerTower(f: Frame, b: Builders) {
  const W = 22;
  const D = 14;
  const steel = '#8f969e';
  const glass = '#b9cbd8';
  const levels = [[8, 18], [26, 15], [41, 13]] as const;
  // Glass floor stacks between the trusses (the ground floor is an open public plaza)
  for (const [y, h] of levels) {
    f.tb(0, y, 0, W - 2, h, D - 1, glass, 'fac-glass', 'roof-gravel');
  }
  f.tb(0, 54, 0, W - 8, 6, D - 3, glass, 'fac-glass', 'roof-gravel');
  // Four pairs of masts down the long faces
  for (const x of [-W / 2 + 1, -4, 4, W / 2 - 1])
    for (const z of [-D / 2, D / 2]) {
      f.tb(x - 0.7, 0, z, 0.9, 58, 0.9, steel, 'metal', 'metal');
      f.tb(x + 0.7, 0, z, 0.9, 58, 0.9, steel, 'metal', 'metal');
      f.collider(x, z, 2.4, 1.2, 0, 58);
    }
  // Coat-hanger trusses: a flat chord with two sloping hangers, front and back
  for (const [y] of levels) {
    const ty = y - 0.2;
    for (const z of [-D / 2 - 0.5, D / 2 + 0.5]) {
      f.block(0, ty, z, W + 1, 0.8, 0.6, steel);
      for (const sx of [-1, 1]) f.geom(new THREE.BoxGeometry(0.45, 7.2, 0.45), sx * 7.5, ty + 3.2, z, steel, 0, 0, sx * 0.95);
    }
  }
  // Escalator tube rising into the belly from the plaza
  f.geom(new THREE.BoxGeometry(2, 1.6, 10), 0, 4.2, 0, '#c9d6e0', 0.75, 0, 0, 1, 'lit');
  // Helipad mast and two bronze lions guarding the front
  f.block(4, 60, 0, 0.4, 6, 0.4, steel);
  for (const sx of [-1, 1]) {
    f.tb(sx * 5, 0.16, D / 2 + 4, 2.4, 1, 3.4, '#9a9284', 'stone', 'stone');
    lion(f, sx * 5, 1.16, D / 2 + 4, 0);
    f.collider(sx * 5, D / 2 + 4, 2.4, 3.4, 0, 2.6);
  }
  void b;
}

/** San Francisco: long arcaded ferry terminal on the waterfront with its tall clock tower. */
export function buildFerryBuilding(f: Frame, b: Builders) {
  const L = 52;
  const D = 11;
  const stone = '#e4dccb';
  f.tb(0, 0, 0, L, 9, D, stone, 'fac-stone', 'roof-tiles');
  f.tb(0, 9, 0, L - 1, 2.6, D - 2, '#d6cdb9', 'fac-stone', 'roof-tiles');
  f.tb(0, 11.6, 0, L - 2, 0.6, D - 1, '#9a8a7a', 'slate', 'slate');
  f.collider(0, 0, L, D, 0, 12);
  // Arcade of tall arched windows along the street front (local +Z faces the city)
  for (let x = -L / 2 + 3; x <= L / 2 - 3; x += 3.2) {
    f.block(x, 1.0, D / 2 + 0.05, 2.0, 5.4, 0.08, '#cfe0ea', 'lit');
    f.geom(new THREE.CircleGeometry(1.0, 12, 0, Math.PI), x, 6.4, D / 2 + 0.06, '#cfe0ea', 0, 0, 0, 1, 'lit');
    f.block(x + 1.6, 0, D / 2 + 0.1, 0.5, 8, 0.25, '#efe8d8');
  }
  // Clock tower in the middle: shaft, clock stage, open belfry and a domed cap with a flagpole
  const T = 6;
  f.tb(0, 0, 0, T + 1, 12, T + 1, stone, 'fac-stone', 'stone');
  f.tb(0, 12, 0, T, 16, T, '#ebe4d4', 'fac-stone', 'stone');
  f.tb(0, 28, 0, T + 0.6, 5, T + 0.6, '#e4dccb', 'stone', 'stone');
  for (const [x, z, r] of [[0, T / 2 + 0.32, 0], [0, -T / 2 - 0.32, Math.PI], [T / 2 + 0.32, 0, Math.PI / 2], [-T / 2 - 0.32, 0, -Math.PI / 2]] as const) {
    f.geom(cylinder(2.0, 2.0, 0.12, 24), x, 30.5, z, '#2a2d31', Math.PI / 2, r);
    f.geom(cylinder(1.8, 1.8, 0.14, 24), x * 1.01, 30.5, z * 1.01, '#f6f0dc', Math.PI / 2, r, 0, 1, 'lit');
    f.block(x * 1.04, 30.4, z * 1.04, 0.14, 1.4, 0.06, '#1e2025', 'solid', r);
    f.block(x * 1.04, 30.4, z * 1.04, 1.0, 0.14, 0.06, '#1e2025', 'solid', r);
  }
  f.tb(0, 33, 0, T - 1, 4, T - 1, '#e9e2d2', 'stone', 'stone');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.block(sx * (T / 2 - 0.4), 33, sz * (T / 2 - 0.4), 0.7, 4, 0.7, '#f2ece0');
  f.geom(new THREE.SphereGeometry(2.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 37, 0, '#c9c1ae', 0, 0, 0, 1, 'solid', 'stone');
  f.block(0, 39.3, 0, 0.12, 5, 0.12, '#c9cdd3');
  f.flag(0, 43, 0, 1.6, 1.0, '#1f3f7a', '#ffffff');
  f.collider(0, 0, T + 1, T + 1, 0, 42);
  const [sx, sz] = f.world(0, (D - 2) / 2 + 0.08);
  b.signs.push({ kind: 'letters', text: 'Ferry Terminal', x: sx, y: 10.3, z: sz, rotY: f.rot, w: 12, h: 1.4, bg: '#1f2a3a', fg: '#2f3540' });
  const [lx, lz] = f.world(0, 0);
  b.lamps.push([lx, 31, lz]);
}

/** Singapore: a row of narrow, colourful riverside shophouses with tiled roofs and café umbrellas. */
export function buildQuayRow(f: Frame, b: Builders, rng: Rng, s = 1) {
  const n = Math.round(8 * s);
  const w = 3.4;
  const colors = ['#e9c46a', '#8fc1b5', '#e5989b', '#f4f1de', '#a8dadc', '#f2a65a', '#c9ada7', '#b5c99a'];
  const x0 = -((n - 1) * w) / 2;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w;
    const h = rng.chance(0.5) ? 9 : 7;
    const c = colors[i % colors.length];
    // Local +Z faces the river
    f.tb(x, 0, 0, w - 0.08, h, 8, c, 'fac-shophouse', 'roof-tiles');
    // Five-foot way: a covered walkway under the upper floors
    f.block(x, 0, 3.4, w - 0.4, 2.8, 1.2, '#1f1a16');
    f.block(x, 2.8, 4.1, w, 0.35, 0.3, shade(c, 0.85));
    // Shuttered windows upstairs and a pitched tile roof
    for (const wx of [-0.8, 0.8]) {
      f.block(x + wx, 4, 4.02, 0.8, 1.6, 0.06, '#ffe2a8', 'lit');
      f.block(x + wx - 0.55, 4, 4.03, 0.3, 1.6, 0.05, '#3f6e5a');
      f.block(x + wx + 0.55, 4, 4.03, 0.3, 1.6, 0.05, '#3f6e5a');
    }
    f.geom(new THREE.BoxGeometry(w, 0.3, 5), x, h + 0.7, 1.9, '#b5533c', -0.35, 0, 0, 1, 'solid', 'roof-tiles');
    f.geom(new THREE.BoxGeometry(w, 0.3, 5), x, h + 0.7, -1.9, '#a84b36', 0.35, 0, 0, 1, 'solid', 'roof-tiles');
    // Café umbrella and a table on the quay
    if (i % 2 === 0) {
      f.block(x, 0, 6.2, 0.07, 2.4, 0.07, '#d9d4c7');
      f.geom(new THREE.ConeGeometry(1.4, 0.6, 8), x, 2.5, 6.2, i % 4 ? '#c0362c' : '#f2ece0');
      f.geom(cylinder(0.45, 0.45, 0.05, 10), x, 0.8, 6.2, '#e9e4da');
    }
  }
  f.collider(0, 0, n * w, 8, 0, 10);
  void b;
}

/** Hong Kong: narrow double-decker tram, green with a cream band, waiting at the end of the line. */
export function buildTram(f: Frame, b: Builders) {
  const green = '#2f6b3a';
  const cream = '#efe6cc';
  const L = 9;
  f.block(0, 0.35, 0, 2.3, 0.5, L, '#2a2d31');
  f.block(0, 0.85, 0, 2.4, 2.2, L, green);
  f.block(0, 3.05, 0, 2.4, 0.35, L, cream);
  f.block(0, 3.4, 0, 2.4, 1.9, L, green);
  f.block(0, 5.3, 0, 2.2, 0.25, L - 0.4, '#d9d4c7');
  for (let z = -L / 2 + 1; z <= L / 2 - 1; z += 1.15)
    for (const x of [-1.21, 1.21]) {
      f.block(x, 1.5, z, 0.05, 1.2, 0.9, '#cfe0ea', 'lit');
      f.block(x, 3.75, z, 0.05, 1.1, 0.9, '#cfe0ea', 'lit');
    }
  for (const z of [-L / 2 - 0.02, L / 2 + 0.02]) {
    f.block(0, 3.75, z, 1.8, 1.1, 0.05, '#cfe0ea', 'lit');
    f.block(0, 1.5, z, 1.6, 1.2, 0.05, '#cfe0ea', 'lit');
    f.block(0, 4.95, z, 1.4, 0.3, 0.06, '#1b1b1b');
  }
  // Trolley pole up to the wire
  f.geom(new THREE.BoxGeometry(0.08, 0.08, 4), 0, 6.2, -0.5, '#2a2d31', -0.35);
  f.block(0, 7.0, 0, 0.04, 0.04, 60, '#2a2d31');
  for (const z of [-L / 2 + 1.5, L / 2 - 1.5]) for (const x of [-0.85, 0.85]) f.geom(cylinder(0.38, 0.38, 0.2, 10), x, 0.38, z, '#1b1b1b', 0, 0, Math.PI / 2);
  f.collider(0, 0, 2.4, L, 0, 5.5);
  void b;
}
