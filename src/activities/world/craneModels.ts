/** Everything that stands still on the Sky Crane site, plus one storey in each style the tower climbs through. */
import * as THREE from 'three';
import { VoxelBuilder, cylinder, trs } from '@/engine/voxel';
import { makeRng } from '@/game/rng';
import { W, type Use } from '@/game/sims/harbourTower';

/** Storey height and depth. */
export const FH = 2.3;
export const D = 5;
export const MAST_X = -10.5;
/** The jib hangs this far above the tower's top. */
export const JIB = 11.5;
export const CABLE = 8;

/** A square lattice of steel: corner posts with zigzag braces. `axis` is the long way. */
function lattice(b: VoxelBuilder, axis: 'x' | 'y', from: number, to: number, c: [number, number], size: number, color: string) {
  const len = to - from;
  const mid = (from + to) / 2;
  const h = size / 2;
  const t = 0.13;
  for (const u of [-h, h])
    for (const v of [-h, h]) {
      if (axis === 'y') b.box(c[0] + u, mid, c[1] + v, t, len, t, color, { ao: false });
      else b.box(mid, c[0] + u, c[1] + v, len, t, t, color, { ao: false });
    }
  const step = size * 1.05;
  const n = Math.max(1, Math.round(len / step));
  const s = len / n;
  const long = Math.hypot(s, size);
  const ang = Math.atan2(s, size);
  const brace = new THREE.BoxGeometry(long, 0.07, 0.07);
  for (let i = 0; i < n; i++) {
    const p = from + s * (i + 0.5);
    const k = i % 2 ? 1 : -1;
    for (const v of [-h, h]) {
      if (axis === 'y') {
        b.geom(brace, trs(c[0], p, c[1] + v, 0, 0, k * ang), color);
        b.geom(brace, trs(c[0] + v, p, c[1], 0, Math.PI / 2, k * ang), color);
      } else {
        b.geom(brace, trs(p, c[0], c[1] + v, 0, 0, k * (Math.PI / 2 - ang)), color);
        b.geom(brace, trs(p, c[0] + v, c[1], Math.PI / 2, 0, 0).multiply(new THREE.Matrix4().makeRotationZ(k * (Math.PI / 2 - ang))), color);
      }
    }
  }
}

/** The crane, with its origin at the jib: the mast runs down from there into the ground as it climbs. */
export function buildCrane() {
  const b = new VoxelBuilder();
  const y = '#e0a52a';
  lattice(b, 'y', -104, 0, [MAST_X, -1.2], 1.5, y);
  lattice(b, 'x', MAST_X - 7, MAST_X - 0.8, [0.6, -1.2], 1.1, y);
  lattice(b, 'x', MAST_X + 0.8, 9.5, [0.6, -1.2], 1.1, y);
  // Tower head with tie bars out to both ends
  lattice(b, 'y', 0, 4.2, [MAST_X, -1.2], 1, y);
  const tie = (x: number) => {
    const dx = x - MAST_X;
    const dy = -2.95;
    const l = Math.hypot(dx, dy);
    b.geom(new THREE.BoxGeometry(l, 0.07, 0.07), trs(MAST_X + dx / 2, 4.1 + dy / 2, -1.2, 0, 0, Math.atan2(dy, dx)), '#3b3f46');
  };
  tie(2);
  tie(8.5);
  tie(MAST_X - 6.4);
  // Counterweights
  for (let i = 0; i < 3; i++) b.box(MAST_X - 6.4 + i * 0.8, -0.2, -1.2, 0.7, 2, 1.5, '#8c8f92', { tex: 'concrete' });
  // Slewing ring and the trolley over the lot
  b.geom(cylinder(1.15, 1.15, 0.35, 14), trs(MAST_X, -0.1, -1.2), '#4a4e55');
  b.box(0, -0.12, -1.2, 1.5, 0.3, 1.3, '#3b3f46');
  b.box(0, -0.4, -0.6, 0.5, 0.4, 1.4, '#3b3f46');
  // The cab: open at the front so you can see yourself at the levers
  const [cx, cy, cz] = CAB;
  b.box(cx, cy - 0.1, cz, 2, 0.2, 1.9, '#4a4e55', { tex: 'metal' });
  b.box(cx, cy + 2.25, cz, 2.2, 0.16, 2.1, '#c98a1c');
  b.box(cx, cy + 1.1, cz - 0.9, 2, 2.2, 0.1, '#e9e2cf');
  b.box(cx - 0.95, cy + 1.1, cz, 0.1, 2.2, 1.9, '#e9e2cf');
  b.box(cx, cy + 0.35, cz + 0.9, 2, 0.7, 0.08, '#c98a1c');
  b.box(cx + 0.95, cy + 0.35, cz, 0.08, 0.7, 1.9, '#c98a1c');
  for (const [dx, dz] of [[0.95, 0.9], [-0.95, 0.9], [0.95, -0.9]]) b.box(cx + dx, cy + 1.1, cz + dz, 0.1, 2.2, 0.1, '#3b3f46');
  b.box(cx + 0.65, cy + 0.85, cz + 0.2, 0.4, 0.3, 1, '#2b3038');
  for (const dz of [0, 0.45]) {
    b.box(cx + 0.6, cy + 1.12, cz + dz, 0.05, 0.3, 0.05, '#9aa0a8');
    b.box(cx + 0.6, cy + 1.3, cz + dz, 0.12, 0.12, 0.12, '#b3261e');
  }
  return b.build();
}
/** Where the operator stands, from the jib. */
export const CAB: [number, number, number] = [MAST_X + 2, -2.7, 0.9];

/** Hook block and slings, from the top of the load. */
export function buildHook() {
  const b = new VoxelBuilder();
  b.box(0, 1.75, 0, 0.6, 0.7, 0.45, '#e0a52a');
  b.box(0, 1.75, 0, 0.64, 0.16, 0.5, '#2b3038');
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const dx = x * (W / 2 - 0.5);
      const dz = z * (D / 2 - 0.5);
      const v = new THREE.Vector3(dx, -1.45, dz);
      const m = new THREE.Matrix4().compose(v.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 1.45, 0)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()), new THREE.Vector3(1, 1, 1));
      b.geom(new THREE.BoxGeometry(0.06, v.length(), 0.06), m, '#3b3f46');
    }
  return b.build();
}

export const STYLES = 6;
/** Shops at the street, then each floor looks like its use: flats with laundry and air conditioners, glass offices, or hotel rooms. */
export const styleOf = (i: number, use: Use) => (i === 0 ? 0 : use === 'offices' ? 5 : use === 'hotel' ? 4 : 1 + (i % 2));

/** One storey, origin at the middle of its underside. `gold` marks a perfect drop. */
export function buildStorey(style: number, gold: boolean) {
  const b = new VoxelBuilder();
  const [wall, tex, trim] = (
    [
      ['#b9aa8c', 'stone', '#1e4d45'],
      ['#d9cdb6', 'fac-hk', '#b9c9b8'],
      ['#cdb9a0', 'fac-hk', '#c79a86'],
      ['#b0a08a', 'fac-loft', '#3b3f46'],
      ['#c98f6a', 'fac-stone', '#7c2f28'],
      ['#8fb0c4', 'fac-glass', '#e8edf0'],
    ] as const
  )[style];
  b.box(0, FH / 2, 0, W, FH, D, wall, { tex, topTex: 'concrete', worldTop: false, ao: false });
  // Floor slab and cornice; the gold band says this one landed dead straight
  b.box(0, 0.08, 0, W + 0.16, 0.16, D + 0.16, '#c4c0b6', { ao: false });
  b.box(0, FH - 0.09, 0, W + 0.26, 0.18, D + 0.26, gold ? '#e6b23c' : trim, { ao: false });
  if (gold) for (let x = -W / 2 + 0.25; x < W / 2; x += 0.5) b.box(x, FH - 0.26, D / 2 + 0.06, 0.2, 0.16, 0.12, '#c48f22', { ao: false });
  const f = D / 2;
  if (style === 0) {
    // Shopfronts: dark glass, awnings, a lobby door
    b.box(0, 1.02, f + 0.02, W - 0.5, 1.6, 0.06, '#23323c', { ao: false });
    for (const x of [-2, 2]) {
      for (let k = 0; k < 6; k++) b.geom(new THREE.BoxGeometry(0.3, 0.06, 0.9), trs(x - 0.75 + k * 0.3, 1.75, f + 0.42, 0.45), k % 2 ? '#f3ead6' : '#1e4d45');
      b.box(x, 0.5, f + 0.08, 1.7, 0.5, 0.1, '#5a3a26', { tex: 'wood', ao: false });
    }
    b.box(0, 0.95, f + 0.08, 1.1, 1.6, 0.1, '#c9a24a', { ao: false });
    b.box(0, 0.95, f + 0.12, 0.85, 1.4, 0.08, '#2d4450', { ao: false });
  } else if (style === 1 || style === 2) {
    // Flats: balconies, air conditioners in the windows and a line of washing
    const side = style === 1 ? -1 : 1;
    for (const x of [-1.9, 1.9]) {
      b.box(x, 0.42, f + 0.42, 1.7, 0.1, 0.84, '#b7b2a6', { ao: false });
      b.box(x, 0.78, f + 0.82, 1.7, 0.62, 0.06, style === 1 ? '#7fa79b' : '#b98671', { ao: false });
    }
    b.box(0.1, 0.62, f + 0.2, 0.66, 0.42, 0.4, '#d5d8d8', { tex: 'metal', ao: false });
    b.box(-0.1 * side, 1.62, f + 0.62, 1.9, 0.03, 0.03, '#8d939c', { ao: false });
    ['#c2402f', '#e6e2d8', '#3d6ea5', '#e0a52a'].forEach((c, k) => b.box(side * 1.9 - 0.6 + k * 0.4, 1.36, f + 0.7, 0.3, 0.42, 0.02, c, { ao: false }));
  } else if (style === 4) {
    // Hotel: red blinds over warm windows between stone piers
    for (const x of [-2.9, -1, 1, 2.9]) b.box(x, FH / 2, f + 0.1, 0.26, FH - 0.3, 0.2, '#e0c9a0', { ao: false });
    for (const x of [-1.95, 0, 1.95]) {
      b.box(x, 0.95, f + 0.03, 1.3, 1.15, 0.06, '#f2cf86', { ao: false });
      b.geom(new THREE.BoxGeometry(1.4, 0.06, 0.6), trs(x, 1.62, f + 0.3, 0.5), '#9c2b1f');
    }
  } else for (const x of [-1.5, 0, 1.5]) b.box(x, FH / 2, f + 0.05, 0.07, FH - 0.2, 0.1, '#dfe6ea', { ao: false });

  return b.build();
}

/** A water tank and a few vents: goes on top when the tower opens. */
export function buildRoof() {
  const b = new VoxelBuilder();
  b.box(0, 0.12, 0, W - 0.3, 0.24, D - 0.3, '#8f8b82', { tex: 'roof-gravel', ao: false });
  for (const [x, z] of [[-2, -1], [-0.9, -1], [-2, 0.1], [-0.9, 0.1]]) b.box(x, 0.8, z, 0.12, 1.4, 0.12, '#3b3f46', { ao: false });
  b.geom(cylinder(0.95, 0.95, 1.7, 12), trs(-1.45, 2.3, -0.45), '#7c5a3c', 'wood');
  b.geom(new THREE.ConeGeometry(1.1, 0.8, 12), trs(-1.45, 3.55, -0.45), '#4a4e55');
  b.box(1.6, 0.65, -1, 1.3, 0.9, 1.1, '#b9bdbd', { tex: 'metal', ao: false });
  b.box(0.4, 3, 1.2, 0.1, 5.6, 0.1, '#8d939c', { ao: false });
  return b.build();
}

/** The harbor behind the site, for the shared water. */
export const HARBOR = { minX: -260, maxX: 260, minZ: -128, maxZ: -44 };

/** A waterfront lot in Kowloon: the street in front, the harbor behind, the island skyline and the Peak across it. */
export function buildSurroundings() {
  const b = new VoxelBuilder();
  const rng = makeRng(77);
  // Ground: city block, street with kerbs, cross streets
  b.box(0, -0.3, 108, 520, 0.5, 300, '#8c9196', { tex: 'asphalt' });
  // Seawall and promenade rail, then the island behind its own quay
  b.box(0, -0.6, -43.4, 520, 1.6, 1.2, '#a8a59c', { tex: 'stone' });
  for (let x = -70; x <= 70; x += 2) b.box(x, 0.7, -43, 0.08, 0.9, 0.08, '#4a4e55', { ao: false });
  b.box(0, 1.15, -43, 140, 0.07, 0.07, '#4a4e55', { ao: false });
  b.box(0, -0.4, -228, 520, 1.6, 200, '#8f958e', { tex: 'concrete' });
  b.box(0, 0.02, -3, 34, 0.2, 18, '#a9a69c', { tex: 'pave-hk' });
  b.box(0, 0.06, -1, 24, 0.2, 13, '#8a6f4e', { tex: 'path' });
  b.box(0, 0.1, 0, W + 1.2, 0.24, D + 1.2, '#b9b6ac', { tex: 'concrete' });
  for (let x = -90; x < 90; x += 5) b.box(x, -0.03, 14, 2.2, 0.02, 0.18, '#e8d27a', { ao: false });
  for (let k = 0; k < 8; k++) b.box(15.5 + k * 0.9, -0.03, 10 - 0.2, 0.45, 0.02, 4.5, '#e9e9e4', { ao: false });
  b.box(0, 0.02, 24, 200, 0.2, 8, '#a9a69c', { tex: 'pave-hk' });
  // Plywood hoarding round the lot, painted site green, with a gap for the tower's front
  for (const x of [-11.8, 11.8]) b.box(x, 1.1, -1, 0.12, 2.2, 13, '#2c5a4a', { tex: 'wood' });
  b.box(0, 1.1, -7.5, 23.6, 2.2, 0.12, '#2c5a4a', { tex: 'wood' });
  for (const x of [-8.6, 8.6]) {
    b.box(x, 0.75, 5.5, 6.4, 1.5, 0.12, '#2c5a4a', { tex: 'wood' });
    for (let k = 0; k < 8; k++) b.geom(new THREE.BoxGeometry(0.42, 0.28, 0.02), trs(x - 2.8 + k * 0.8, 1.25, 5.575, 0, 0, 0.7), k % 2 ? '#20242a' : '#e0a52a');
  }
  // Materials, a skip, pipes, a site office, a digger
  for (let k = 0; k < 5; k++) b.box(7, 0.35 + k * 0.16, -3.4, 2.6, 0.12, 1.4, '#b98e58', { tex: 'wood' });
  for (let k = 0; k < 6; k++) b.geom(cylinder(0.22, 0.22, 3.4, 10), trs(9.4 + (k % 3) * 0.46, 0.4 + Math.floor(k / 3) * 0.42, 0.2, Math.PI / 2), '#8b9299', 'metal');
  b.box(-6.6, 1.35, -5.4, 5, 2.4, 2.3, '#d8dcd6', { tex: 'siding' });
  b.box(-6.6, 2.62, -5.4, 5.2, 0.16, 2.5, '#4a4e55');
  b.box(-7.8, 1.4, -4.2, 1.3, 0.8, 0.06, '#2b3b46');
  b.box(-5.3, 1.15, -4.2, 0.85, 1.9, 0.06, '#1e4d45');
  b.box(7.4, 0.65, 2.9, 2.6, 0.9, 1.6, '#3d6ea5', { tex: 'metal' });
  b.box(-6.4, 0.5, 2.9, 2.2, 0.5, 1.5, '#2f3338');
  b.box(-6.5, 1.15, 2.9, 1.5, 0.9, 1.3, '#e0a52a');
  b.box(-6.9, 2, 2.9, 0.8, 0.9, 1.1, '#2b3b46');
  b.geom(new THREE.BoxGeometry(2.4, 0.26, 0.3), trs(-4.9, 2.1, 2.9, 0, 0, 0.7), '#e0a52a');
  b.geom(new THREE.BoxGeometry(1.9, 0.22, 0.26), trs(-3.6, 1.9, 2.9, 0, 0, -1), '#c98a1c');
  b.box(-3.1, 0.9, 2.9, 0.6, 0.5, 0.8, '#3b3f46');
  // Parked cars, street trees and lamps
  const cars = ['#b3261e', '#3b3f46', '#b3261e', '#e6e2d8', '#b3261e', '#2f4a6b', '#b3261e'];
  cars.forEach((c, i) => {
    const x = -33 + i * 11;
    b.box(x, 0.55, 10.4, 4.2, 0.65, 1.8, c);
    b.box(x - 0.15, 1.1, 10.4, 2.3, 0.55, 1.6, '#24303a');
    b.box(x - 0.15, 1.4, 10.4, 2.2, 0.08, 1.6, c);
    for (const dx of [-1.3, 1.3]) for (const dz of [-0.85, 0.85]) b.geom(cylinder(0.34, 0.34, 0.2, 10), trs(x + dx, 0.3, 10.4 + dz, Math.PI / 2), '#17191c');
  });
  for (const x of [-38, -26, -15, 15, 26, 38]) {
    b.geom(cylinder(0.16, 0.22, 3, 7), trs(x, 1.5, 7.4), '#5a4330', 'bark');
    b.geom(new THREE.IcosahedronGeometry(1.6, 1), trs(x, 4, 7.4, 0, x, 0, 1, 1.1, 1), '#4f7a3e', 'leaves');
    b.geom(new THREE.IcosahedronGeometry(1.1, 1), trs(x + 0.8, 4.7, 7.1, 0, x, 0), '#5d8a49', 'leaves');
  }
  // The city: lower blocks close by, taller ones behind, so you climb past them one by one
  const walls = ['#d6c7ab', '#c9a58f', '#a9bfb2', '#d8d2c4', '#8fa9bb', '#c2b59c', '#b9c4c8', '#7f97a8'];
  const facs = ['fac-hk', 'fac-hk', 'fac-office', 'fac-glass', 'fac-resi', 'fac-hk'];
  const haze = new THREE.Color('#b6c6d6');
  const tower = (x: number, z: number, w: number, d: number, h: number, far: number) => {
    const col = new THREE.Color(rng.pick(walls)).lerp(haze, far);
    const tex = rng.pick(facs);
    const o = { tex, topTex: 'roof-gravel', worldTop: false, ao: false };
    if (h > 26) {
      const base = h * rng.range(0.5, 0.7);
      b.block(x, 0, z, w, base, d, col, o);
      b.block(x, base, z, w * 0.7, h - base, d * 0.7, col, o);
      if (h > 44) b.block(x, h, z, w * 0.3, 3, d * 0.3, col.clone().multiplyScalar(0.85), { ao: false });
    } else {
      b.block(x, 0, z, w, h, d, col, o);
      b.box(x, h + 0.12, z, w + 0.4, 0.3, d + 0.4, col.clone().multiplyScalar(0.8), { ao: false });
      // Neon signs hang out over the street
      if (rng.chance(0.7)) {
        const c = rng.pick(['#e0493b', '#3fa7a0', '#e6b23c', '#d15a8c']);
        const y = h * rng.range(0.35, 0.6);
        b.box(x + w * rng.range(-0.3, 0.3), y, z + d / 2 + 1, 0.22, 3.4, 1.7, '#22262c', { ao: false });
        b.box(x, y + 0.2, z + d / 2 + 0.12, w * 0.5, 1.3, 0.14, c, { ao: false });
      }
    }
  };
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) tower(side * (24 + k * 15), -3, 13, 16, rng.range(9, 20) + k * 3, 0.16);
  for (let x = -110; x <= 110; x += 16) if (Math.abs(x) > 10) tower(x + rng.range(-2, 2), -25, rng.range(10, 13), 13, rng.range(9, 22), 0.16);
  // Across the water: the island's towers, tallest in the middle, with the Peak behind
  const bump = (x: number) => Math.exp(-((x / 85) ** 2));
  for (let row = 0; row < 4; row++)
    for (let x = -170; x <= 170; x += 13 + row) {
      const h = (14 + 46 * bump(x - 12) + row * 9) * rng.range(0.65, 1.25);
      tower(x + rng.range(-2, 2), -137 - row * 15, rng.range(8, 13), rng.range(9, 13), h, 0.04 + row * 0.04);
    }
  const steel = new THREE.Color('#9fb6c4').lerp(haze, 0.05);
  // A faceted glass blade with two masts, and a tall tapered tower with a clawed crown
  const o = { tex: 'fac-glass', topTex: 'roof-gravel', worldTop: false, ao: false };
  [[17, 30], [13, 46], [9, 62], [5, 74]].forEach(([w, h]) => b.block(-34, 0, -150, w, h, w, steel, o));
  for (const dx of [-1.4, 1.4]) b.box(-34 + dx, 84, -150, 0.5, 22, 0.5, '#e4e8ea', { ao: false });
  [[20, 52], [17, 70], [14, 82]].forEach(([w, h]) => b.block(30, 0, -156, w, h, w, steel.clone().multiplyScalar(0.92), o));
  for (const dx of [-5, -1.7, 1.7, 5]) b.box(30 + dx, 86, -150, 1, 9, 1, '#cfd8dc', { ao: false });
  const hill = new THREE.Color('#5f7f5c').lerp(haze, 0.12);
  for (const [x, r, h] of [[-150, 90, 46], [-70, 95, 78], [20, 110, 96], [110, 100, 70], [190, 90, 50]]) b.geom(new THREE.ConeGeometry(r, h, 9, 1), trs(x, h / 2 - 2, -262, 0, x, 0), hill.clone().offsetHSL(0, 0, (x % 3) * 0.01), 'leaves');
  // Boats: two ferries and a junk with red sails
  for (const [x, z] of [[-30, -70], [34, -104]]) {
    b.box(x, 0.5, z, 13, 1.5, 4, '#2f6b4c', { ao: false });
    b.box(x, 1.9, z, 11, 1.4, 3.6, '#f1ede2', { tex: 'fac-office', ao: false });
    b.box(x, 2.8, z, 12, 0.2, 4, '#2f6b4c', { ao: false });
    b.box(x + 1, 3.8, z, 1.2, 1.9, 1.2, '#e0a52a', { ao: false });
  }
  b.box(6, 0.4, -92, 9, 1.3, 2.8, '#6a4128', { tex: 'wood', ao: false });
  for (const [x, h] of [[3.2, 6], [6.4, 8], [9.2, 5]]) {
    b.box(x, h / 2 + 1, -92, 0.2, h + 1, 0.2, '#4a3222', { ao: false });
    b.geom(new THREE.BoxGeometry(2.7, h * 0.8, 0.1), trs(x + 0.9, h / 2 + 1.6, -92, 0, 0.25, 0.06), '#b3402e');
  }
  return b.build();
}
