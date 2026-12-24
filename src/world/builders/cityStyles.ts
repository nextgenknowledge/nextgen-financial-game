/**
 * City-specific architecture. Each filler style models a real building type of its city
 * (built in a local frame where the street-facing facade is +Z), so every city reads
 * differently: New York brownstones and fire escapes, London Georgian terraces,
 * San Francisco painted ladies, Hong Kong residential towers, Singapore shophouses and HDB blocks.
 */
import * as THREE from 'three';
import { cylinder, sphere, trs } from '@/engine/voxel';
import type { Rng } from '@/game/rng';
import { Frame, shade, type Builders } from './buildings';
import { prism } from './horizon';
import { flowers, hangingSign, shopfront, shopRow, streetSign } from './shopfronts';

/** A gable roof laid over a building: ridge along the street (or away from it). */
export function gable(f: Frame, x: number, y: number, z: number, w: number, h: number, d: number, color: string, tex = 'slate', across = false) {
  const [wx, wz] = f.world(x, z);
  f.b.solid.geom(prism(), trs(wx, y, wz, 0, f.rot + (across ? Math.PI / 2 : 0), 0, across ? d : w, h, across ? w : d), color, tex);
}

type Pal = { walls: string[]; roofs: string[]; trims: string[]; accents: string[] };
type StyleFn = (f: Frame, b: Builders, w: number, d: number, h: number, rng: Rng, pal: Pal) => { roof: string } | void;

const IRON = '#1f2224';
const pick = <T,>(rng: Rng, xs: T[]) => xs[Math.floor(rng.next() * xs.length)];

/** Split a frontage into terrace units of roughly `unit` meters. */
export function units(w: number, unit: number) {
  const n = Math.max(1, Math.round(w / unit));
  const uw = w / n;
  return Array.from({ length: n }, (_, i) => ({ x: -w / 2 + uw * (i + 0.5), w: uw }));
}

export function door(f: Frame, x: number, z: number, w: number, h: number, color: string, y0 = 0) {
  f.block(x, y0, z + 0.02, w + 0.3, h + 0.25, 0.12, '#efe9dc');
  f.block(x, y0, z + 0.08, w, h, 0.1, color);
  f.block(x, y0 + h * 0.62, z + 0.14, w * 0.5, h * 0.22, 0.02, '#2b3440', 'dark');
}

export function railing(f: Frame, x: number, z: number, len: number, h = 1.0, alongX = true) {
  f.block(x, h - 0.06, z, alongX ? len : 0.06, 0.06, alongX ? 0.06 : len, IRON);
  for (let t = -len / 2; t <= len / 2; t += 0.18) f.block(alongX ? x + t : x, 0, alongX ? z : z + t, 0.03, h, 0.03, IRON);
}

export function chimney(f: Frame, x: number, y: number, z: number, n = 3, brick = '#8a5a44') {
  f.tb(x, y, z, 0.5 + n * 0.32, 1.4, 0.6, brick, 'brick', 'concrete');
  for (let k = 0; k < n; k++) f.geom(cylinder(0.11, 0.13, 0.5, 6), x - (n - 1) * 0.16 + k * 0.32, y + 1.65, z, '#b8673f');
}

export function waterTower(f: Frame, x: number, y: number, z: number) {
  for (const [lx, lz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) f.block(x + lx, y, z + lz, 0.18, 2.4, 0.18, '#3a3f45');
  f.block(x, y + 2.3, z, 2.6, 0.12, 2.6, '#3a3f45');
  f.geom(cylinder(1.25, 1.35, 3.0, 12), x, y + 3.9, z, '#7a5a3e', 0, 0, 0, 1, 'solid', 'wood');
  for (const yy of [y + 2.9, y + 3.9, y + 4.9]) f.geom(cylinder(1.37, 1.37, 0.08, 12), x, yy, z, '#2a2c2f');
  f.geom(new THREE.ConeGeometry(1.45, 1.1, 12), x, y + 5.95, z, '#5a4a3a', 0, 0, 0, 1, 'solid', 'roof-tiles');
}

export function acUnits(f: Frame, w: number, d: number, top: number, rng: Rng) {
  for (let k = 0; k < rng.int(1, 3); k++) {
    const x = rng.range(-w / 2 + 1.5, w / 2 - 1.5);
    const z = rng.range(-d / 2 + 1.5, d / 2 - 1.5);
    f.tb(x, top, z, 1.6, 1.0, 1.2, '#b9bec9', 'metal', 'metal');
  }
}

/* ───────── New York ───────── */

const brownstone: StyleFn = (f, b, w, d, h, rng) => {
  const stone = ['#6e4532', '#7a4a36', '#5e3b2c', '#84553f', '#6a4a3a'];
  for (const u of units(w, 6)) {
    const c = pick(rng, stone);
    const uh = h + rng.range(-0.8, 0.8);
    f.tb(u.x, 0, 0, u.w - 0.04, uh, d, c, 'fac-brownstone', 'roof-gravel');
    // Bracketed cornice
    f.tb(u.x, uh - 0.7, 0.15, u.w, 0.7, d + 0.3, shade(c, 0.6), 'stone', 'roof-gravel');
    for (let k = -u.w / 2 + 0.4; k < u.w / 2; k += 0.8) f.block(u.x + k, uh - 1.1, d / 2 + 0.2, 0.18, 0.4, 0.3, shade(c, 0.6));
    // Stoop up to a parlor-floor door, with iron railings
    const sx = u.x + (rng.chance(0.5) ? -u.w / 4 : u.w / 4);
    for (let s = 0; s < 7; s++) f.tb(sx, 0, d / 2 + 2.6 - s * 0.32, 1.7, 0.24 * (s + 1), 0.36, shade(c, 0.95), 'stone', 'stone');
    for (const side of [-0.9, 0.9]) f.block(sx + side, 0.2, d / 2 + 1.5, 0.05, 2.1, 0.05, IRON);
    door(f, sx, d / 2, 1.2, 2.6, rng.pick(['#2a1a12', '#1f2a1f', '#3a1f1f']), 1.7);
    // Areaway railing at the sidewalk
    railing(f, u.x + (sx > u.x ? -u.w / 4 : u.w / 4), d / 2 + 2.4, u.w / 2 - 0.6, 0.9);
  }
  f.collider(0, 0.6, w, d + 3, 0, h + 2);
  return { roof: '#3a3530' };
};

const prewar: StyleFn = (f, b, w, d, h, rng) => {
  const brick = pick(rng, ['#8a4a36', '#9a5a40', '#7a4232', '#a8684a', '#b07a5a']);
  const base = 7;
  f.tb(0, 0, 0, w, base, d, '#cfc4ad', 'fac-stone', 'stone');
  f.tb(0, base, 0, w, h - base, d, brick, 'fac-brick', 'roof-gravel');
  f.tb(0, base - 0.3, 0, w + 0.3, 0.5, d + 0.3, '#d8cdb4', 'stone', 'stone');
  f.tb(0, h - 0.9, 0, w + 0.6, 0.9, d + 0.6, '#d8cdb4', 'stone', 'roof-gravel');
  // Fire escapes: platforms, rails and zig-zag ladders down the street facade
  for (const fx of w > 14 ? [-w / 4, w / 4] : [0]) {
    for (let y = base + 0.4; y < h - 2; y += 3.4) {
      f.block(fx, y, d / 2 + 0.6, 3.2, 0.08, 1.1, IRON);
      f.block(fx, y + 0.9, d / 2 + 1.13, 3.2, 0.05, 0.05, IRON);
      for (let t = -1.5; t <= 1.5; t += 0.5) f.block(fx + t, y, d / 2 + 1.13, 0.03, 0.9, 0.03, IRON);
      f.geom(new THREE.BoxGeometry(0.5, 0.06, 3.7), fx, y + 1.7, d / 2 + 0.6, IRON, 0, Math.PI / 2, Math.atan2(3.4, 3.0) * ((Math.round(y) % 2) * 2 - 1));
    }
  }
  waterTower(f, rng.range(-w / 4, w / 4), h, rng.range(-d / 4, d / 4));
  acUnits(f, w, d, h, rng);
  shopRow(f, b, 'new-york', d / 2, w, rng);
  // Corner stones, brick bands and window air conditioners
  for (const s of [-1, 1]) for (let y = base; y < h - 1.4; y += 1.1) f.block((s * w) / 2, y, d / 2, 0.5, 0.6, 0.12, '#d8cdb4', 'fine');
  for (let y = base + 6.8; y < h - 3; y += 10.2) f.tb(0, y, 0, w + 0.14, 0.4, d + 0.14, '#d8cdb4', 'stone', 'stone');
  for (let y = base + 1.6; y < h - 3; y += 3.4) for (let x = -w / 2 + 1.2; x < w / 2 - 1; x += 2.4) if (rng.chance(0.16)) f.block(x, y, d / 2 + 0.22, 0.75, 0.5, 0.45, '#c9ccd0', 'fine');
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#4a4440' };
};

const loft: StyleFn = (f, b, w, d, h, rng) => {
  const c = pick(rng, ['#d8cfbd', '#c9c2b4', '#b8b0a2', '#e2dccd', '#9aa0a8']);
  f.tb(0, 0, 0, w, h, d, c, 'fac-loft', 'roof-gravel');
  f.tb(0, h - 1.0, 0.2, w + 0.5, 1.0, d + 0.5, shade(c, 0.85), 'metal', 'roof-gravel');
  // Cast-iron columns between the shops, and a painted wall sign high on the side
  shopRow(f, b, 'new-york', d / 2, w, rng, 5.4);
  for (let y = 4.2; y < h - 1.5; y += 3.7) {
    f.block(0, y, d / 2 + 0.12, w + 0.1, 0.32, 0.3, shade(c, 0.82));
    for (let x = -w / 2 + 0.2; x <= w / 2; x += 2.4) f.geom(cylinder(0.13, 0.13, 3.3, 6), x, y + 1.95, d / 2 + 0.14, shade(c, 1.08), 0, 0, 0, 1, 'fine');
  }
  if (rng.chance(0.5)) waterTower(f, 0, h, 0);
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#4a4744' };
};

/** Stepped tower of the 1930s: limestone piers, setbacks with urns, and a metal crown. */
const deco: StyleFn = (f, b, w, d, h, rng) => {
  const stone = pick(rng, ['#d8cdb4', '#cdbfa6', '#c9b79a', '#b9a58a']);
  const metal = pick(rng, ['#5f8a7a', '#c9a24a', '#9aa4ae']);
  f.tb(0, 0, 0, w, 6, d, '#8f867a', 'fac-stone', 'stone');
  shopRow(f, b, 'new-york', d / 2, w, rng, 5.5, false);
  let y = 6;
  let tw = w;
  let td = d;
  const tiers = [0.46, 0.24, 0.17, 0.13];
  tiers.forEach((share, k) => {
    const th = (h - 6) * share;
    f.tb(0, y, 0, tw, th, td, stone, 'fac-stone', 'roof-gravel');
    // Piers run unbroken up each face
    for (let x = -tw / 2 + 0.3; x <= tw / 2; x += 2.7) for (const s of [-1, 1]) f.block(x, y, s * (td / 2 + 0.1), 0.45, th + 0.8, 0.24, shade(stone, 1.1));
    for (let z = -td / 2 + 0.3; z <= td / 2; z += 2.7) for (const s of [-1, 1]) f.block(s * (tw / 2 + 0.1), y, z, 0.24, th + 0.8, 0.45, shade(stone, 1.1));
    y += th;
    f.block(0, y - 0.2, 0, tw + 0.34, 0.5, td + 0.34, shade(stone, 0.86));
    f.block(0, y - 1.5, td / 2 + 0.16, tw * 0.5, 0.9, 0.2, metal, 'fine');
    if (k < 3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.geom(new THREE.ConeGeometry(0.4, 1.4, 6), sx * (tw / 2 - 0.4), y + 0.9, sz * (td / 2 - 0.4), shade(stone, 1.1), 0, 0, 0, 1, 'fine');
    tw *= 0.76;
    td *= 0.76;
  });
  for (let k = 0; k < 4; k++) f.geom(new THREE.CylinderGeometry(tw * (0.5 - k * 0.11), tw * (0.6 - k * 0.11), 1.8, 8), 0, y + 0.9 + k * 1.8, 0, k % 2 ? shade(metal, 1.15) : metal, 0, Math.PI / 8, 0, 1, 'solid', 'metal');
  f.geom(new THREE.ConeGeometry(0.5, 9, 6), 0, y + 11, 0, metal);
  f.block(0, y + 15.4, 0, 0.3, 0.3, 0.3, '#ff5a4a', 'neon');
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#8f867a' };
};

/** Tenement over shops: zig-zag fire escapes on every bay, laundry strung across, a hand-painted wall ad. */
const tenement: StyleFn = (f, b, w, d, h, rng) => {
  for (const u of units(w, 7.5)) {
    const c = pick(rng, ['#8a3f30', '#a8573f', '#b98a63', '#7a4a3a', '#c4a27a', '#93563f']);
    const uh = h + rng.range(-1.4, 1.4);
    f.tb(u.x, 0, 0, u.w - 0.05, uh, d, c, 'fac-brick', 'roof-gravel');
    f.tb(u.x, uh - 0.9, 0.2, u.w, 1.0, d + 0.4, pick(rng, ['#3f5a4a', '#5a3a2a', '#d8cdb4', '#4a4f55']), 'stone', 'roof-gravel');
    for (let k = -u.w / 2 + 0.5; k < u.w / 2; k += 0.9) f.block(u.x + k, uh - 1.4, d / 2 + 0.25, 0.2, 0.5, 0.4, shade(c, 0.6), 'fine');
    shopfront(f, b, 'new-york', u.x, d / 2, u.w - 0.1, rng);
    for (let y = 4.6, k = 0; y < uh - 2.5; y += 3.4, k++) {
      f.block(u.x, y, d / 2 + 0.6, 3.4, 0.08, 1.1, IRON);
      f.block(u.x, y + 0.9, d / 2 + 1.13, 3.4, 0.05, 0.05, IRON);
      for (const s of [-1, 1]) f.block(u.x + s * 1.7, y, d / 2 + 0.6, 0.05, 0.9, 1.1, IRON, 'fine');
      for (let t = -1.5; t <= 1.5; t += 0.3) f.block(u.x + t, y, d / 2 + 1.13, 0.03, 0.9, 0.03, IRON, 'fine');
      f.geom(new THREE.BoxGeometry(4.2, 0.06, 0.5), u.x, y + 1.7, d / 2 + 0.75, IRON, 0, 0, (k % 2 ? 1 : -1) * 0.93);
      if (rng.chance(0.35)) flowers(f, u.x + rng.range(-1, 1), y + 0.1, d / 2 + 0.9, 0.8, rng);
    }
    if (rng.chance(0.6)) waterTower(f, u.x, uh, rng.range(-d / 4, 0));
    acUnits(f, u.w, d, uh, rng);
  }
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#4a4440' };
};

/* ───────── London ───────── */

const terrace: StyleFn = (f, b, w, d, h, rng) => {
  const brick = pick(rng, ['#b9a77f', '#a8956c', '#c2b38f', '#9e8a62']);
  const doors = ['#1b1c1f', '#6b1f24', '#1f3a5a', '#2f4a32', '#1b1c1f'];
  const gf = 3.8;
  for (const u of units(w, 6.2)) {
    f.tb(u.x, 0, 0, u.w - 0.04, gf, d, '#ece6d8', 'fac-rustic', 'stone');
    f.tb(u.x, gf, 0, u.w - 0.04, h - gf, d, brick, 'fac-georgian', 'roof-gravel');
    // Stucco cornice & parapet
    f.tb(u.x, h - 0.5, 0.1, u.w, 0.5, d + 0.2, '#efe9dc', 'stone', 'stone');
    // Slate mansard with dormers
    f.tb(u.x, h, -0.6, u.w - 0.4, 2.2, d - 1.6, '#3d4a52', 'slate', 'slate');
    const dx = u.x;
    f.tb(dx, h + 0.4, d / 2 - 1.3, 1.4, 1.4, 0.8, '#efe9dc', 'stucco', 'slate');
    f.block(dx, h + 0.6, d / 2 - 0.88, 0.9, 0.9, 0.04, '#2b3440', 'dark');
    chimney(f, u.x + u.w / 2 - 0.3, h + 2.2, -0.6, 4, shade(brick, 0.9));
    // Front door with fanlight, steps and black railings to the basement area
    door(f, u.x - u.w / 4, d / 2, 1.1, 2.5, pick(rng, doors), 0.3);
    f.geom(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 10, 1, false, 0, Math.PI), u.x - u.w / 4, 3.0, d / 2 + 0.1, '#2b3440', Math.PI / 2, 0, Math.PI / 2);
    f.tb(u.x - u.w / 4, 0, d / 2 + 0.6, 1.6, 0.3, 1.2, '#d9d2c4', 'stone', 'stone');
    railing(f, u.x + u.w / 8, d / 2 + 1.4, u.w * 0.6, 1.05);
    // Balcony of cast iron on the first floor, window boxes, columns to the porch
    f.block(u.x, gf + 0.25, d / 2 + 0.4, u.w - 0.8, 0.12, 0.8, '#efe9dc');
    f.block(u.x, gf + 1.2, d / 2 + 0.76, u.w - 0.8, 0.05, 0.05, IRON);
    for (let t = -u.w / 2 + 0.5; t < u.w / 2 - 0.4; t += 0.24) f.block(u.x + t, gf + 0.37, d / 2 + 0.76, 0.03, 0.85, 0.03, IRON, 'fine');
    for (const s of [-1, 1]) f.geom(cylinder(0.14, 0.16, 3.1, 8), u.x - u.w / 4 + s * 0.75, 1.75, d / 2 + 0.95, '#f6f2e8');
    f.block(u.x - u.w / 4, 3.3, d / 2 + 0.6, 1.9, 0.35, 1.1, '#f6f2e8');
    if (rng.chance(0.5)) flowers(f, u.x + u.w / 5, gf + 0.4, d / 2 + 0.5, 1.6, rng);
  }
  f.collider(0, 0.4, w, d + 0.8, 0, h + 3);
  return { roof: '#3d4a52' };
};

const mansion: StyleFn = (f, b, w, d, h, rng) => {
  const red = pick(rng, ['#9a4a36', '#8a3f2e', '#a85a40']);
  f.tb(0, 0, 0, w, h, d, red, 'fac-mansion', 'roof-gravel');
  f.tb(0, h - 0.6, 0, w + 0.4, 0.6, d + 0.4, '#e8e0cc', 'stone', 'stone');
  // Dutch gables over the bays
  for (const u of units(w, 7)) {
    f.tb(u.x, h, d / 2 - 0.4, u.w * 0.6, 2.2, 0.6, red, 'brick', 'stone');
    f.tb(u.x, h + 2.2, d / 2 - 0.4, u.w * 0.35, 0.9, 0.6, red, 'brick', 'stone');
    f.block(u.x, h + 3.1, d / 2 - 0.4, u.w * 0.4, 0.2, 0.7, '#e8e0cc');
  }
  // Corner turret
  f.geom(cylinder(2, 2, h, 12), w / 2 - 1.5, h / 2, d / 2 - 1.5, red, 0, 0, 0, 1, 'solid', 'brick');
  f.geom(new THREE.ConeGeometry(2.3, 3.6, 12), w / 2 - 1.5, h + 1.8, d / 2 - 1.5, '#3d4a52', 0, 0, 0, 1, 'solid', 'slate');
  chimney(f, -w / 3, h, 0, 4, red);
  // White stone bands and a run of shops under the flats
  for (let y = 4; y < h - 1; y += 3.3) f.tb(0, y, 0, w + 0.12, 0.3, d + 0.12, '#e8e0cc', 'stone', 'stone');
  shopRow(f, b, 'london', d / 2, w - 3.6, rng, 5.2);
  f.collider(0, 0, w, d, 0, h + 3);
  return { roof: '#4a3f3a' };
};

/** Georgian houses with shops let into the ground floor. */
const highStreet: StyleFn = (f, b, w, d, h, rng) => {
  for (const u of units(w, 5.4)) {
    const c = pick(rng, ['#b9a77f', '#9a5a42', '#e9e2d2', '#8a4a38', '#c9d2d0', '#d9c0a8', '#a8956c']);
    const uh = h + rng.range(-1.6, 1.2);
    const pale = c === '#e9e2d2' || c === '#c9d2d0' || c === '#d9c0a8';
    f.tb(u.x, 0, 0, u.w - 0.04, uh, d, c, pale ? 'fac-stucco' : 'fac-georgian', 'roof-gravel');
    for (let y = 4.6; y < uh - 2; y += 3.2) for (const s of [-1, 1]) {
      f.block(u.x + (s * u.w) / 4, y, d / 2 + 0.06, 1.35, 2.0, 0.1, '#f6f2e8');
      f.tb(u.x + (s * u.w) / 4, y + 0.12, d / 2 + 0.08, 1.05, 1.72, 0.12, '#3a4650', 'metal');
      f.block(u.x + (s * u.w) / 4, y + 0.95, d / 2 + 0.16, 1.05, 0.07, 0.04, '#f6f2e8', 'fine');
      f.block(u.x + (s * u.w) / 4, y + 0.12, d / 2 + 0.16, 0.06, 1.72, 0.04, '#f6f2e8', 'fine');
      f.block(u.x + (s * u.w) / 4, y - 0.14, d / 2 + 0.16, 1.6, 0.14, 0.3, '#f6f2e8');
      if (rng.chance(0.25)) flowers(f, u.x + (s * u.w) / 4, y, d / 2 + 0.26, 1.2, rng);
    }
    f.tb(u.x, uh - 0.4, 0.1, u.w, 0.5, d + 0.3, '#efe9dc', 'stone', 'stone');
    if (rng.chance(0.5)) gable(f, u.x, uh, d / 2 - 1.6, u.w - 0.3, 3, 3.2, c, 'stucco', true);
    gable(f, u.x, uh, 0, u.w - 0.05, 3.4, d - 0.4, pick(rng, ['#48545c', '#5a4a44', '#525a5e']));
    chimney(f, u.x + u.w / 2 - 0.2, uh + 1.6, -0.8, 4, '#8a5a44');
    shopfront(f, b, 'london', u.x, d / 2, u.w - 0.05, rng);
  }
  f.collider(0, 0, w, d, 0, h + 3);
  return { roof: '#48545c' };
};

/** Corner pub: green tiles and gilt below, brick above, hanging baskets and lanterns all along the front. */
const pub: StyleFn = (f, b, w, d, h, rng) => {
  const tile = pick(rng, ['#1f4a3a', '#5a1a24', '#16263f', '#2a2420']);
  f.tb(0, 0, 0, w, 4, d, tile, 'stucco', 'stone');
  f.tb(0, 4, 0, w - 0.3, h - 4, d - 0.3, pick(rng, ['#9a4a36', '#b9a77f', '#8a3f2e']), 'fac-georgian', 'roof-gravel');
  f.tb(0, 3.9, 0, w + 0.5, 0.5, d + 0.5, '#d9c08a', 'stone', 'stone');
  f.tb(0, h - 0.4, 0, w + 0.3, 0.7, d + 0.3, '#efe9dc', 'stone', 'slate');
  gable(f, 0, h + 0.3, 0, w, 3.6, d, '#48545c');
  gable(f, 0, h + 0.3, d / 2 - 1.7, w * 0.5, 3.8, 3.4, '#efe9dc', 'stucco', true);
  for (const s of [-1, 1]) chimney(f, (s * w) / 2.4, h + 2, -d / 6, 5, '#8a4a38');
  const n = Math.max(2, Math.round(w / 3.4));
  for (let k = 0; k < n; k++) {
    const x = -w / 2 + (w / n) * (k + 0.5);
    f.tb(x, 0.9, d / 2 + 0.05, w / n - 0.9, 2.1, 0.14, '#6a4a2a', 'shop-cafe', 'wood');
    f.block(x, 0.3, d / 2 + 0.08, w / n - 0.7, 0.55, 0.12, shade(tile, 0.75));
    // Basket of flowers on an iron bracket, lantern between
    f.block(x, 3.9, d / 2 + 0.45, 0.05, 0.05, 0.8, IRON, 'fine');
    for (let j = 0; j < 7; j++) f.geom(sphere(0.2, 6, 4), x + rng.range(-0.26, 0.26), 3.25 + rng.range(-0.16, 0.2), d / 2 + 0.75 + rng.range(-0.2, 0.2), pick(rng, ['#e8506a', '#f6c23a', '#4a7a3a', '#4a7a3a', '#ffffff', '#b05ac0']), 0, 0, 0, 1, 'fine');
    const lx = x + w / n / 2;
    if (k < n - 1) {
      f.block(lx, 3.0, d / 2 + 0.4, 0.3, 0.5, 0.3, '#ffe2a0', 'lit');
      f.block(lx, 3.5, d / 2 + 0.4, 0.38, 0.1, 0.38, IRON);
    }
  }
  door(f, 0, d / 2 + 0.1, 1.3, 2.6, shade(tile, 1.5), 0.1);
  hangingSign(f, b, 'london', w / 2 - 0.5, 5.6, d / 2, rng, 2.2, 0.7);
  f.collider(0, 0, w, d, 0, h + 3);
  return { roof: '#48545c' };
};

/** Sweeping stone shopping street: arcade of shops, giant columns, green copper corner dome. */
const portland: StyleFn = (f, b, w, d, h, rng) => {
  const stone = '#e6dfce';
  f.tb(0, 0, 0, w, h, d, stone, 'fac-stone', 'roof-gravel');
  shopRow(f, b, 'london', d / 2, w, rng, 5.6);
  f.block(0, 4.1, d / 2 + 0.3, w + 0.3, 0.45, 0.8, '#f4eee0');
  for (let x = -w / 2 + 0.8; x <= w / 2 - 0.6; x += 3.1) {
    f.geom(cylinder(0.36, 0.42, h - 7, 10), x, 4.5 + (h - 7) / 2, d / 2 + 0.45, '#f4eee0', 0, 0, 0, 1, 'solid', 'stone');
    f.block(x, h - 2.6, d / 2 + 0.45, 1.0, 0.35, 0.9, '#f4eee0');
  }
  f.tb(0, h - 2.2, 0.35, w + 0.4, 1.0, d + 0.9, '#f4eee0', 'stone', 'stone');
  for (let x = -w / 2 + 0.4; x < w / 2; x += 0.55) f.block(x, h - 1.2, d / 2 + 0.6, 0.16, 0.8, 0.16, '#f4eee0', 'fine');
  f.block(0, h - 0.4, d / 2 + 0.6, w + 0.4, 0.16, 0.3, '#f4eee0');
  f.tb(0, h, -0.4, w - 0.6, 3, d - 1.6, '#48545c', 'slate', 'slate');
  for (const u of units(w, 3.4)) {
    f.tb(u.x, h + 0.4, d / 2 - 1.1, 1.3, 1.9, 0.9, stone, 'stucco', 'slate');
    f.tb(u.x, h + 0.7, d / 2 - 0.62, 0.85, 1.2, 0.05, '#3a4650', 'metal');
  }
  const cx = w / 2 - 1.8;
  f.geom(cylinder(1.8, 1.9, 4, 14), cx, h + 2, d / 2 - 1.6, stone, 0, 0, 0, 1, 'solid', 'stone');
  f.geom(new THREE.SphereGeometry(2, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), cx, h + 4, d / 2 - 1.6, '#6fa08f', 0, 0, 0, 1, 'solid', 'metal');
  f.geom(new THREE.ConeGeometry(0.25, 2.4, 6), cx, h + 7, d / 2 - 1.6, '#d9b24a');
  f.flag(cx + 0.1, h + 8, d / 2 - 1.6, 1.6, 1.0, '#b3261e', '#f4f1ea');
  f.collider(0, 0, w, d, 0, h + 3);
  return { roof: '#48545c' };
};

const gherkin: StyleFn = (f, b, w, d, h) => {
  const r = Math.min(w, d) / 2 - 0.5;
  const steps = 14;
  for (let k = 0; k < steps; k++) {
    const t0 = k / steps;
    const t1 = (k + 1) / steps;
    const rad = (t: number) => r * Math.sin(Math.PI * (0.18 + t * 0.82)) * (1 - t * 0.25);
    f.geom(new THREE.CylinderGeometry(rad(t1), rad(t0), h / steps, 20, 1), 0, (k + 0.5) * (h / steps), 0, k % 2 ? '#3f6e86' : '#5a8aa0', 0, 0, 0, 1, 'solid', 'fac-glass');
  }
  f.collider(0, 0, r * 2, r * 2, 0, h);
  return { roof: '#3f6e86' };
};

const shard: StyleFn = (f, b, w, d, h) => {
  const r = Math.min(w, d) / 2;
  f.geom(new THREE.ConeGeometry(r * 1.2, h * 1.3, 4, 8), 0, (h * 1.3) / 2, 0, '#9fb8c8', 0, Math.PI / 4, 0, 1, 'solid', 'fac-glass');
  f.collider(0, 0, r * 1.6, r * 1.6, 0, h);
  return { roof: '#9fb8c8' };
};

/* ───────── San Francisco ───────── */

const PAINTED = ['#d9b8d6', '#b8dcd0', '#f2d39a', '#f4c1a8', '#b9cde8', '#cfe3b4', '#e9a9a0', '#f0e2b6'];

const painted: StyleFn = (f, b, w, d, h, rng) => {
  for (const u of units(w, 5.6)) {
    const c = pick(rng, PAINTED);
    const trim = rng.chance(0.7) ? '#fbf8f0' : shade(c, 0.7);
    const garage = 2.8;
    // Raised ground floor with garage door, then two painted floors
    f.tb(u.x, 0, 0, u.w - 0.06, garage, d, shade(c, 0.92), 'stucco', 'stucco');
    f.block(u.x + u.w / 5, 0, d / 2 + 0.05, u.w * 0.42, 2.4, 0.1, '#e9e4da');
    for (let y = 0.3; y < 2.3; y += 0.4) f.block(u.x + u.w / 5, y, d / 2 + 0.11, u.w * 0.42, 0.03, 0.02, '#b9b2a2');
    f.tb(u.x, garage, 0, u.w - 0.06, h - garage, d, c, 'fac-painted', 'roof-gravel');
    // Three-sided bay window rising through the upper floors
    const bx = u.x - u.w / 6;
    f.tb(bx, garage + 0.3, d / 2 + 0.5, 1.4, h - garage - 1, 1.0, c, 'fac-painted', 'roof-gravel');
    for (const side of [-1, 1]) f.tb(bx + side * 1.05, garage + 0.3, d / 2 + 0.25, 0.9, h - garage - 1, 0.5, c, 'fac-painted', 'roof-gravel', side * 0.6);
    // Gable front with a pediment and trim
    const accent = pick(rng, ['#c9502f', '#2f5f6a', '#6a3a5a', '#c99a2f', '#3f6a4a']);
    gable(f, u.x, h, 0, u.w - 0.05, 3, d, shade(c, 0.55), 'slate', true);
    gable(f, u.x, h, d / 2 - 0.05, u.w - 0.5, 2.6, 0.3, c, 'siding', true);
    f.block(u.x, h - 0.3, d / 2 + 0.05, u.w, 0.35, 0.3, trim);
    // Barge boards, sunburst in the gable, brackets, bands of coloured trim round the bay
    const slope = Math.atan2(3, u.w / 2);
    for (const s of [-1, 1]) f.geom(new THREE.BoxGeometry(Math.hypot(3, u.w / 2) + 0.2, 0.28, 0.24), u.x + (s * u.w) / 4, h + 1.5, d / 2 + 0.2, trim, 0, 0, -s * slope);
    f.geom(cylinder(0.5, 0.5, 0.16, 12), u.x, h + 1.0, d / 2 + 0.16, accent, Math.PI / 2);
    f.geom(cylinder(0.28, 0.28, 0.2, 10), u.x, h + 1.0, d / 2 + 0.18, '#e8c04a', Math.PI / 2, 0, 0, 1, 'fine');
    for (let k = -u.w / 2 + 0.3; k < u.w / 2; k += 0.6) f.block(u.x + k, h - 0.62, d / 2 + 0.16, 0.14, 0.32, 0.28, accent, 'fine');
    for (let y = garage + 0.3; y < h - 0.6; y += (h - garage - 1) / 2) {
      f.block(u.x - u.w / 6, y - 0.1, d / 2 + 0.5, 2.9, 0.2, 1.2, trim);
      f.block(u.x - u.w / 6, y + 0.14, d / 2 + 0.5, 2.7, 0.12, 1.1, accent, 'fine');
    }
    f.block(u.x - u.w / 6, h - 0.85, d / 2 + 0.5, 3, 0.25, 1.3, trim);
    if (rng.chance(0.5)) flowers(f, u.x - u.w / 6, garage + 0.4, d / 2 + 1.1, 1.5, rng);
    // Stairs up to the entry door
    const sx = u.x + u.w / 3.2;
    for (let s = 0; s < 6; s++) f.tb(sx, 0, d / 2 + 1.9 - s * 0.32, 1.1, 0.42 * (s + 1), 0.34, '#d9d2c4', 'wood', 'wood');
    door(f, sx, d / 2, 0.95, 2.3, shade(c, 0.55), 2.5);
  }
  f.collider(0, 0.5, w, d + 1.6, 0, h + 3);
  return { roof: '#6a5a5a' };
};

const mission: StyleFn = (f, b, w, d, h, rng) => {
  const c = pick(rng, ['#efe1c6', '#f2d9b8', '#e9d3c0', '#f4e6d0']);
  f.tb(0, 0, 0, w, h, d, c, 'fac-stucco', 'roof-gravel');
  // Red tile parapet roof and an arcade at the base
  f.tb(0, h - 0.2, 0, w + 0.6, 0.5, d + 0.6, '#a8432f', 'roof-tiles', 'roof-tiles');
  for (let x = -w / 2 + 1.5; x <= w / 2 - 1.5; x += 3) {
    f.geom(new THREE.CylinderGeometry(1.2, 1.2, 0.4, 12, 1, false, 0, Math.PI), x, 3.0, d / 2 + 0.08, c, Math.PI / 2, 0, Math.PI / 2);
  }
  shopRow(f, b, 'san-francisco', d / 2, w, rng);
  for (let y = 5; y < h - 2; y += 3.2) for (const u of units(w, 4.6)) {
    f.block(u.x, y - 0.1, d / 2 + 0.45, 2.2, 0.12, 0.9, '#8a4a30');
    for (let t = -1; t <= 1; t += 0.2) f.block(u.x + t, y, d / 2 + 0.86, 0.04, 0.85, 0.04, IRON, 'fine');
    f.block(u.x, y + 0.85, d / 2 + 0.86, 2.2, 0.05, 0.06, IRON);
    if (rng.chance(0.5)) flowers(f, u.x, y, d / 2 + 0.6, 1.8, rng);
  }
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#a8432f' };
};

/** Queen Anne on a corner: round turret with a witch's-hat roof, wrap porch, shop below. */
const queen: StyleFn = (f, b, w, d, h, rng) => {
  const c = pick(rng, PAINTED);
  const trim = '#fbf8f0';
  const accent = pick(rng, ['#c9502f', '#2f5f6a', '#6a3a5a', '#3f6a4a']);
  f.tb(0, 0, 0, w, h, d, c, 'fac-painted', 'roof-gravel');
  shopRow(f, b, 'san-francisco', d / 2, w - 3.4, rng, 5);
  for (const y of [3.95, 7.2, h - 0.4]) if (y < h) {
    f.block(0, y, 0, w + 0.4, 0.24, d + 0.4, trim);
    f.block(0, y - 0.3, 0, w + 0.2, 0.24, d + 0.2, accent);
  }
  gable(f, 0, h, 0, w, 4, d, '#5a5a66');
  gable(f, -w / 5, h, d / 2 - 2, w * 0.5, 3.6, 4, c, 'siding', true);
  const tx = w / 2 - 1.2;
  const tz = d / 2 - 1.0;
  f.geom(cylinder(2.1, 2.1, h + 2, 12), tx, (h + 2) / 2, tz, c, 0, 0, 0, 1, 'solid', 'fac-painted');
  for (const y of [4, 7.2, h + 1.8]) f.geom(cylinder(2.3, 2.3, 0.3, 12), tx, y, tz, trim);
  f.geom(new THREE.ConeGeometry(2.7, 5, 12), tx, h + 4.5, tz, accent, 0, 0, 0, 1, 'solid', 'slate');
  f.geom(sphere(0.25, 8, 6), tx, h + 7.1, tz, '#e8c04a');
  f.collider(0, 0, w, d + 1, 0, h + 3);
  return { roof: '#5a5a66' };
};

/** Chinatown: green-tiled eaves turned up at the corners, red balconies, lanterns over the shops. */
const chinatown: StyleFn = (f, b, w, d, h, rng) => {
  const c = pick(rng, ['#e9d3a8', '#c9443a', '#efe6d2', '#d9a55a']);
  const tile = pick(rng, ['#2f7a5a', '#1f6a6a', '#3a7a3a']);
  f.tb(0, 0, 0, w, h, d, c, 'fac-stucco', 'roof-gravel');
  shopRow(f, b, 'san-francisco', d / 2, w, rng, 4.8);
  const eave = (y: number, out: number) => {
    f.geom(new THREE.BoxGeometry(w + out, 0.18, 1.9), 0, y, d / 2 + 0.55, tile, 0.5, 0, 0, 1, 'solid', 'roof-tiles');
    f.block(0, y - 0.62, d / 2 + 1.28, w + out, 0.16, 0.14, '#e8c04a');
    for (const s of [-1, 1]) f.geom(new THREE.BoxGeometry(1.3, 0.16, 1.7), s * (w / 2 + out / 2 + 0.3), y + 0.26, d / 2 + 0.6, tile, 0.5, 0, s * 0.6, 1, 'solid', 'roof-tiles');
  };
  for (let y = 4.4; y < h - 2; y += 3.3) {
    f.block(0, y, d / 2 + 0.5, w - 0.6, 0.14, 1.0, '#7a2f24');
    f.block(0, y + 0.95, d / 2 + 0.95, w - 0.6, 0.09, 0.09, '#c23b2e');
    for (let x = -w / 2 + 0.5; x < w / 2 - 0.3; x += 0.5) f.block(x, y, d / 2 + 0.95, 0.07, 0.95, 0.07, '#c23b2e', 'fine');
    for (let x = -w / 2 + 1; x < w / 2; x += 1.6) f.geom(sphere(0.24, 8, 6), x, y - 0.4, d / 2 + 0.9, '#e8452a', 0, 0, 0, 1, 'neon');
  }
  eave(h + 0.2, 0.8);
  for (let k = 0; k < 2; k++) {
    f.tb(0, h + k * 2.2, -0.4, w * (0.62 - k * 0.24), 2.2, d * 0.5, '#c23b2e', 'stucco', 'roof-tiles');
    f.tb(0, h + 2 + k * 2.2, -0.4, w * (0.8 - k * 0.24), 0.3, d * 0.7, tile, 'roof-tiles', 'roof-tiles');
  }
  hangingSign(f, b, 'san-francisco', -w / 2 + 0.3, 6.6, d / 2, rng, 3, 0.9);
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: tile };
};

/* ───────── Hong Kong ───────── */

const HK_TILE = ['#e8dcd0', '#d9e2e0', '#efe0d2', '#d6dccf', '#e6d6dc', '#cfd8de', '#ece8dc'];
const NEON_WORDS = ['TEA HOUSE', 'GOLD', 'PHARMACY', 'NOODLES', 'HOTEL', 'BAKERY', 'JEWELLERY', 'MAHJONG', 'CAFE', 'KARAOKE', 'HERBAL', 'CONGEE', 'TAILOR', 'SNOOKER'];
const NEON_COLORS = ['#ff4a6e', '#3dd6ff', '#ffd54a', '#7dff7a', '#ff8a3d', '#c77dff'];

export function neonBlade(f: Frame, b: Builders, x: number, y: number, z: number, rng: Rng) {
  // A vertical sign board projecting from the facade, lettered on both faces
  const hgt = rng.range(3, 6);
  const text = pick(rng, NEON_WORDS);
  const fg = pick(rng, NEON_COLORS);
  f.block(x, y - hgt / 2 - 0.1, z - 0.35, 0.14, hgt + 0.2, 0.8, '#2a2c2f');
  for (const side of [1, -1]) {
    const [wx, wz] = f.world(x + side * 0.08, z - 0.35);
    b.signs.push({ text, x: wx, y, z: wz, rotY: f.rot + (side * Math.PI) / 2, w: 0.7, h: hgt, bg: '#120f16', fg, kind: 'neon' });
  }
}

/** Air conditioners, drip pipes, caged balconies and drying racks up a Hong Kong wall. */
function hkClutter(f: Frame, w: number, z: number, y0: number, y1: number, rng: Rng) {
  for (let y = y0; y < y1; y += 2.9)
    for (let x = -w / 2 + 0.8; x < w / 2 - 0.4; x += 1.5) {
      const r = rng.next();
      if (r < 0.3) f.block(x, y, z + 0.24, 0.72, 0.46, 0.46, r < 0.15 ? '#d8dbde' : '#b9b4a6', y < 24 ? 'solid' : 'fine');
      else if (r < 0.38) f.block(x, y + 1.1, z + 0.4, 1.2, 0.05, 0.8, '#5f8a7a', 'fine');
    }
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) f.block(x, 0.2, z + 0.1, 0.12, y1, 0.12, '#8d8a80', 'fine');
}
/** The famous signs: one or two on steel frames right out over the traffic, tall ones hung between. */
function hkSigns(f: Frame, b: Builders, w: number, z: number, rng: Rng) {
  const spots = [-w / 2 + 0.6, 0, w / 2 - 0.6];
  spots.forEach((x, k) => {
    if (rng.chance(0.62)) hangingSign(f, b, 'hong-kong', x, 7.4 + rng.range(0, 1.6) + (k % 2) * 3.4, z, rng, rng.range(3.4, 5), rng.range(0.7, 2));
  });
  if (rng.chance(0.5)) streetSign(f, b, 'hong-kong', rng.pick([-1, 1]) * (w / 4), rng.range(13, 16.5), z, rng, rng.range(4, 5.6), rng.range(1.3, 1.9));
}

const hkTower: StyleFn = (f, b, w, d, h, rng) => {
  const c = pick(rng, HK_TILE);
  const podium = 7;
  f.tb(0, 0, 0, w, podium, d, '#c9c2b4', 'fac-hk', 'roof-gravel');
  f.tb(0, podium, 0, w - 1.2, h - podium, d - 1.2, c, 'fac-resi', 'roof-gravel');
  // Recessed light wells give the tower its notched silhouette
  f.block(0, podium, d / 2 - 0.55, 1.6, h - podium, 0.3, shade(c, 0.55));
  // Laundry poles with washing on random floors
  for (let y = podium + 2; y < h - 3; y += 2.8)
    if (rng.chance(0.25)) {
      const lx = rng.range(-w / 3, w / 3);
      f.block(lx, y, d / 2 + 0.2, 1.8, 0.04, 0.04, '#8d939c');
      for (let k = 0; k < 3; k++) f.block(lx - 0.6 + k * 0.6, y - 0.45, d / 2 + 0.2, 0.4, 0.45, 0.03, pick(rng, ['#f4f1ea', '#5b6f8f', '#c95a4a', '#e9c46a', '#7aa07a']));
    }
  // Rooftop tanks and antennas
  f.tb(rng.range(-w / 4, w / 4), h, 0, 2.6, 2.0, 2.0, '#d9dde3', 'metal', 'metal');
  f.block(w / 3, h, -d / 4, 0.12, 4, 0.12, '#8d939c');
  // Covered arcade + neon blades at street level
  for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 3) f.block(x, 0, d / 2 + 2.2, 0.35, 3.6, 0.35, '#b9b2a2');
  f.tb(0, 3.6, d / 2 + 1.2, w, 0.4, 2.4, '#b9b2a2', 'concrete', 'roof-gravel');
  shopRow(f, b, 'hong-kong', d / 2, w, rng, 4.4);
  hkClutter(f, w - 1.2, d / 2 - 0.6, podium + 1.6, Math.min(h - 2, 42), rng);
  // Bay windows and corner columns make the slab read as homes
  for (const s of [-1, 1]) f.tb((s * w) / 3.4, podium + 0.5, d / 2 - 0.3, 2.2, h - podium - 1, 1.1, shade(c, 1.06), 'fac-resi', 'roof-gravel');
  hkSigns(f, b, w, d / 2 + 0.2, rng);
  f.collider(0, 0.8, w, d + 2.4, 0, h + 2);
  return { roof: '#8a8f96' };
};

const tongLau: StyleFn = (f, b, w, d, h, rng) => {
  for (const u of units(w, 5)) {
    const c = pick(rng, HK_TILE.concat(['#d9c9a0', '#c9d9c0']));
    f.tb(u.x, 0, 0, u.w - 0.05, h, d, c, 'fac-hk', 'roof-gravel');
    shopfront(f, b, 'hong-kong', u.x, d / 2, u.w - 0.05, rng);
    // Someone has glazed in half the balconies, and every roof has a hut on it
    for (let y = 4.15; y < h - 2; y += 3) if (rng.chance(0.45)) f.tb(u.x, y, d / 2 + 0.5, u.w - 0.5, 2.3, 0.9, pick(rng, ['#9ab0a8', '#a8b8c0', '#c9b89a', '#7f9a90']), 'fac-resi', 'metal');
    f.tb(u.x + rng.range(-0.6, 0.6), h, rng.range(-d / 4, 0), u.w * 0.6, 2.2, d * 0.4, pick(rng, ['#8f9a94', '#a87a5a', '#6f8a8a']), 'metal', 'metal');
    hkClutter(f, u.w, d / 2, 4.6, h - 1, rng);
    // Balcony slabs with railings
    for (let y = 4; y < h - 1; y += 3) {
      f.block(u.x, y, d / 2 + 0.5, u.w - 0.4, 0.15, 1.0, shade(c, 0.85));
      f.block(u.x, y + 0.15, d / 2 + 0.98, u.w - 0.4, 0.9, 0.05, '#8d939c');
    }
  }
  hkSigns(f, b, w, d / 2 + 0.9, rng);
  // Bamboo scaffolding on some buildings
  if (rng.chance(0.25)) {
    for (let x = -w / 2; x <= w / 2; x += 1.2) f.block(x, 0, d / 2 + 1.6, 0.07, h + 1, 0.07, '#c9b07a');
    for (let y = 1; y < h; y += 1.4) f.block(0, y, d / 2 + 1.6, w, 0.06, 0.06, '#c9b07a');
    f.block(0, h * 0.4, d / 2 + 1.7, w, h * 0.5, 0.03, '#3f7a5a', 'solid');
  }
  f.collider(0, 0.4, w, d + 1.2, 0, h + 2);
  return { roof: '#6a6f76' };
};

/* ───────── Singapore ───────── */

const PERANAKAN = ['#f2a7b8', '#9fd8cf', '#f4d27a', '#b8d98c', '#a9c8ef', '#f0b48a', '#e7c3e8', '#8fd0c0'];

const sgShophouse: StyleFn = (f, b, w, d, h, rng) => {
  for (const u of units(w, 4.8)) {
    const c = pick(rng, PERANAKAN);
    // Five-foot way: ground floor recessed behind columns, upper floors overhang
    f.tb(u.x, 0, -1, u.w - 0.05, 3.6, d - 2, shade(c, 0.95), 'stucco', 'stucco');
    shopfront(f, b, 'singapore', u.x, d / 2 - 2, u.w - 0.1, rng);
    // Patterned tiles underfoot, tall louvred shutters, plaster garlands and coloured pilasters
    f.tb(u.x, 0.08, d / 2 - 1, u.w - 0.1, 0.1, 2, shade(c, 1.1), 'tactile', 'tactile');
    const shutter = pick(rng, ['#2f6a5a', '#3a5a8a', '#8a3f3a', '#f4efe4', '#5a7a3a']);
    for (let y = 4.3; y < h - 2.4; y += 3.3) for (const k of [-1, 0, 1]) {
      const wx = u.x + k * (u.w / 3.3);
      f.block(wx, y, d / 2 + 0.05, 1.02, 2.3, 0.1, '#fbf8f0');
      for (const s of [-1, 1]) f.block(wx + s * 0.23, y + 0.08, d / 2 + 0.1, 0.42, 1.75, 0.08, shutter);
      f.geom(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 10, 1, false, 0, Math.PI), wx, y + 1.86, d / 2 + 0.1, '#e8c04a', Math.PI / 2, 0, Math.PI / 2, 1, 'fine');
      for (let j = 0; j < 6; j++) f.block(wx, y + 0.2 + j * 0.28, d / 2 + 0.145, 0.86, 0.04, 0.02, shade(shutter, 0.7), 'fine');
    }
    for (const s of [-1, 1]) f.block(u.x + s * (u.w / 2 - 0.16), 3.6, d / 2 + 0.08, 0.28, h - 4, 0.18, '#fbf8f0');
    for (let k = -u.w / 2 + 0.5; k < u.w / 2 - 0.2; k += 0.7) f.geom(sphere(0.13, 6, 4), u.x + k, h - 0.62, d / 2 + 0.16, pick(rng, ['#e8c04a', '#e87a9a', '#7ac0a8']), 0, 0, 0, 1, 'fine');
    f.block(u.x - u.w / 2 + 0.25, 0, d / 2 - 0.3, 0.45, 3.6, 0.45, '#f4f1ea');
    f.tb(u.x, 3.6, 0, u.w - 0.05, h - 3.6, d, c, 'fac-shophouse', 'roof-gravel');
    // Clay-tile pitched roof (ridge parallel to the street)
    gable(f, u.x, h, 0, u.w - 0.05, 2.4, d + 0.5, '#b5583c', 'roof-tiles');
    f.tb(u.x + u.w / 2, h - 0.2, 0, 0.3, 1.5, d, '#fbf8f0', 'stucco', 'stucco');
    f.block(u.x, h - 0.5, d / 2 + 0.1, u.w, 0.5, 0.2, '#fbf8f0');
  }
  f.block(w / 2 - 0.25, 0, d / 2 - 0.3, 0.45, 3.6, 0.45, '#f4f1ea');
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#b5583c' };
};

const hdb: StyleFn = (f, b, w, d, h, rng) => {
  const accent = pick(rng, ['#e0703a', '#3a8fb0', '#4aa06a', '#c9455a', '#e0b03a', '#7a5ab0']);
  const deck = 3.2;
  // Void deck: open ground floor on pillars
  for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 4) for (const z of [-d / 2 + 1, d / 2 - 1]) f.block(x, 0, z, 0.7, deck, 0.7, '#e9e4da');
  f.tb(0, 0, 0, w * 0.4, deck, d * 0.4, '#e9e4da', 'stucco', 'concrete');
  f.tb(0, deck, 0, w, h - deck, d, '#f2efe6', 'fac-hdb', 'roof-gravel');
  // Painted accent columns and the block number
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) f.tb(x, deck, d / 2 - 1, 0.6, h - deck, 2, accent, 'stucco', 'stucco');
  const [sx, sz] = f.world(w / 2 + 0.02, 0);
  b.signs.push({ text: `Blk ${rng.int(101, 899)}`, x: sx, y: h - 3, z: sz, rotY: f.rot + Math.PI / 2, w: Math.min(d - 2, 6), h: 1.8, bg: '#ffffff', fg: accent, kind: 'letters' });
  f.tb(0, h, 0, w * 0.5, 2.2, d * 0.5, accent, 'stucco', 'roof-gravel');
  // A stripe of the block's colour up the front, laundry on bamboo poles out of the kitchen windows
  f.tb(-w / 5, deck, d / 2 + 0.08, 1.8, h - deck, 0.2, accent, 'stucco', 'stucco');
  for (let y = deck; y < h; y += 2.9) f.block(0, y - 0.06, d / 2 + 0.14, w + 0.1, 0.18, 0.34, '#fbf8f0');
  for (let y = deck + 1.2; y < h - 2; y += 2.9)
    for (let x = -w / 2 + 1.4; x < w / 2 - 1; x += 2.1)
      if (rng.chance(0.24)) {
        f.block(x, y, d / 2 + 1.1, 0.05, 0.05, 2, '#c9b07a', 'fine');
        for (let k = 0; k < 3; k++) f.block(x, y - 0.62, d / 2 + 0.6 + k * 0.5, 0.03, 0.6, 0.4, pick(rng, ['#f4f1ea', '#5b8fbf', '#d95a4a', '#e9c46a', '#7ab08a', '#c77aa8']), 'fine');
      } else if (rng.chance(0.2)) f.geom(sphere(0.34, 6, 4), x, y, d / 2 + 0.4, '#3d8a42', 0, 0, 0, 1, 'fine', 'leaves');
  for (let x = -w / 2 + 1; x < w / 2; x += 1.5) f.geom(sphere(0.55, 6, 4), x, 0.55, d / 2 + 0.9, pick(rng, ['#3d8a42', '#2f7a3c', '#d9507a', '#e8883a']), 0, 0, 0, 1, 'solid', 'leaves');
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#8a8f96' };
};

/** Hotel in a garden: glass slabs over rippling terraces of concrete spilling with palms and vines. */
const terraces: StyleFn = (f, b, w, d, h, rng) => {
  shopRow(f, b, 'singapore', d / 2 - 1.2, w - 2, rng, 5);
  f.tb(0, 0, -0.6, w - 1.6, 5, d - 1.4, '#d9d2c2', 'fac-stone', 'concrete');
  const levels = Math.max(3, Math.floor((h - 5) / 9));
  const step = (h - 5) / levels;
  for (let k = 0; k < levels; k++) {
    const y = 5 + k * step;
    // Two wavy decks, then a glass storey block set back behind the planting
    for (let j = 0; j < 3; j++) {
      const s = 1.02 - j * 0.06 + (k % 2) * 0.04;
      f.tb((j - 1) * 0.5 * (k % 2 ? 1 : -1), y + j * 0.7, 0, w * s, 0.6, d * s, j % 2 ? '#c2ae90' : '#dccfb8', 'concrete', 'grass', (j - 1) * 0.02);
    }
    f.tb(0, y + 2, 0, w * 0.86, step - 2, d * 0.82, '#a9ced6', 'fac-glass', 'concrete');
    for (let x = -w / 2 + 0.8; x < w / 2; x += 1.5) {
      f.geom(sphere(0.85, 6, 5), x + rng.range(-0.3, 0.3), y + 2.4, d / 2 - 0.4, pick(rng, ['#2f7a3c', '#3d8a42', '#62a84a', '#4a9a48']), 0, rng.next() * 3, 0, 1, 'solid', 'leaves');
      if (rng.chance(0.55)) f.block(x, y - rng.range(0.6, 2.2), d / 2 + 0.12, 0.5, 2.6, 0.2, '#3d8a42');
    }
    for (const s of [-1, 1]) for (let z = -d / 2 + 1; z < d / 2; z += 1.9) f.geom(sphere(0.8, 6, 5), s * (w / 2 - 0.3), y + 2.4, z, pick(rng, ['#2f7a3c', '#4a9a48']), 0, 0, 0, 1, 'solid', 'leaves');
  }
  for (let k = 0; k < 7; k++) f.geom(sphere(1.5, 7, 5), rng.range(-w / 3, w / 3), h + 1, rng.range(-d / 3, d / 3), pick(rng, ['#2f7a3c', '#62a84a']), 0, 0, 0, 1, 'solid', 'leaves');
  f.collider(0, 0, w, d, 0, h + 2);
  return { roof: '#4a9a48' };
};

const eco: StyleFn = (f, b, w, d, h, rng) => {
  f.tb(0, 0, 0, w, h, d, '#c9dbe2', 'fac-eco', 'roof-gravel');
  // Sky gardens every few floors, with trees on the roof
  for (let y = 10; y < h - 4; y += 12) {
    f.tb(0, y, d / 2 + 0.6, w + 0.4, 0.6, 1.4, '#9aa0a6', 'concrete', 'grass');
    for (let x = -w / 2 + 1; x < w / 2; x += 2.2) f.geom(sphere(0.9, 6, 5), x, y + 1.2, d / 2 + 0.6, '#3f6e34', 0, 0, 0, 1, 'solid', 'leaves');
  }
  for (let k = 0; k < 5; k++) f.geom(sphere(1.4, 7, 5), rng.range(-w / 3, w / 3), h + 1.5, rng.range(-d / 3, d / 3), '#466f37', 0, 0, 0, 1, 'solid', 'leaves');
  f.collider(0, 0, w, d + 2, 0, h + 2);
  return { roof: '#5f8a45' };
};

export const CITY_STYLES: Record<string, StyleFn> = {
  'ny-brownstone': brownstone,
  'ny-prewar': prewar,
  'ny-loft': loft,
  'ny-deco': deco,
  'ny-tenement': tenement,
  'ldn-terrace': terrace,
  'ldn-mansion': mansion,
  'ldn-high': highStreet,
  'ldn-pub': pub,
  'ldn-portland': portland,
  'ldn-gherkin': gherkin,
  'ldn-shard': shard,
  'sf-painted': painted,
  'sf-mission': mission,
  'sf-queen': queen,
  'sf-chinatown': chinatown,
  'hk-tower': hkTower,
  'hk-tonglau': tongLau,
  'sg-shophouse': sgShophouse,
  'sg-hdb': hdb,
  'sg-eco': eco,
  'sg-terraces': terraces,
};
