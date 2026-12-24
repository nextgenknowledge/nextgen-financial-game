/**
 * Fin City Grand Prix Circuit, past the park's north edge: a wide tarmac road course with white edge
 * lines, red-and-white kerbs through the corners, grass run-off and steel barriers both sides, a
 * grandstand along the main straight (the park road comes through a gap in it), a pit building and
 * race-control tower, a chequered start line under a gantry, gold arches at the checkpoints, trees
 * in the infield and wooded hills all round. Everything is merged boxes in the city's one mesh, so
 * it stays cheap on Chromebooks. Layout and lap rules are in src/game/speedway.ts.
 */
import * as THREE from 'three';
import type { Builders } from './buildings';
import { cylinder, sphere } from '@/engine/voxel';
import { makeRng } from '@/game/rng';
import { ACCESS, BARRIER, CHECKPOINTS, LAP_LENGTH, STADIUM, TRACK, curvature, trackDist, trackPoint } from '@/game/speedway';

type Seg = { a: [number, number]; b: [number, number]; w: number };

const ASPHALT = '#3d4148';
const KERB = ['#d8402f', '#f4f1ea'];
const GOLD = '#e9b23a';
const CONCRETE = '#a29d92';
const FACADE = '#1f2a44';
const STEEL = '#c9ccd2';
const SEATS = ['#2f6bdb', '#e5533d', '#ffcf3f', '#3cc45a', '#f4f1ea'];
/** Made-up sponsors for the boards along the barriers. */
const BOARDS = ['FINBUCKS', 'HARBOR TRADING', 'NORTHLINE RAIL', 'PINEWOOD POWER', 'SAVE EARLY', 'VANTAGE CHIPS', 'CLOUDNEST', 'GRANARY FOODS'];

/** Pieces of a line `off` metres right of the centre line, each about `step` long. `dir` is atan2(dx, dz). */
function strip(off: number, step: number) {
  const n = Math.round(LAP_LENGTH / step);
  const out: { x: number; z: number; len: number; dir: number; s: number }[] = [];
  for (let i = 0; i < n; i++) {
    const s = (i * LAP_LENGTH) / n;
    const p0 = trackPoint(s, off);
    const p1 = trackPoint(s + LAP_LENGTH / n, off);
    const x = (p0.x + p1.x) / 2;
    const z = (p0.z + p1.z) / 2;
    // Inside a tight corner the offset line folds back over the track: leave those pieces out
    if (off !== 0 && trackDist(x, z) < Math.abs(off) - 1.2) continue;
    out.push({ x, z, len: Math.hypot(p1.x - p0.x, p1.z - p0.z), dir: Math.atan2(p1.x - p0.x, p1.z - p0.z), s });
  }
  return out;
}

/** The park road comes onto the main straight from the south through here. */
const inAccess = (x: number, z: number, m = 0) => Math.abs(x - ACCESS.x) < ACCESS.halfWidth + 2 + m && z > TRACK.mainZ && z < ACCESS.fromZ + 4;

/** Draws the circuit; returns its road pieces (track and the road in) for the map. */
export function buildSpeedway(b: Builders): Seg[] {
  const s = b.solid;
  const W = TRACK.width;
  const segs: Seg[] = [];
  const rng = makeRng(4242);

  // Tarmac: overlapping slabs along the line
  for (const p of strip(0, 4)) s.box(p.x, 0.06, p.z, W, 0.09, p.len + 0.9, ASPHALT, { ao: false, tex: 'asphalt', rotY: p.dir });
  for (const p of strip(0, 12)) {
    const c = trackPoint(p.s + 12);
    const a = trackPoint(p.s);
    segs.push({ a: [a.x, a.z], b: [c.x, c.z], w: W });
  }
  // Kerbs through the corners, a white edge line on the straights
  for (const e of [-1, 1]) {
    strip(e * (W / 2 - 0.1), 2).forEach((p, i) => {
      if (curvature(p.s) > 1 / 75) s.box(p.x, 0.13, p.z, 1.3, 0.12, p.len + 0.05, KERB[i % 2], { ao: false, rotY: p.dir });
      else s.box(p.x, 0.115, p.z, 0.3, 0.01, p.len + 0.05, '#ece8dc', { ao: false, rotY: p.dir });
    });
  }
  // Dashed centre line down the main straight
  for (let x = -140; x < 50; x += 8) s.box(x, 0.115, TRACK.mainZ, 3.5, 0.01, 0.25, '#ece8dc', { ao: false });

  // Steel barriers both sides beyond the run-off (open where the park road comes in), tyre walls
  // on the outside of the tight corners, and sponsor boards along the straights
  let board = 0;
  for (const e of [-1, 1]) {
    strip(e * BARRIER, 4).forEach((p, i) => {
      if (inAccess(p.x, p.z, p.len / 2)) return;
      const bend = curvature(p.s);
      s.box(p.x, 0.55, p.z, 0.35, 1.1, p.len + 0.1, STEEL, { rotY: p.dir, tex: 'metal' });
      s.box(p.x, 0.72, p.z, 0.4, 0.22, p.len + 0.1, i % 2 ? '#2f6bdb' : '#e5533d', { ao: false, rotY: p.dir });
      b.colliders.push({ cx: p.x, cz: p.z, w: 0.6, d: p.len + 0.1, minY: 0, maxY: 1.4, rotY: p.dir });
      // Tyre wall in front of the barrier where the road bends hard
      if (bend > 1 / 45) {
        const tw = trackPoint(p.s, e * (BARRIER - 0.9));
        if (trackDist(tw.x, tw.z) > BARRIER - 2.2) s.box(tw.x, 0.45, tw.z, 1.2, 0.9, p.len + 0.1, i % 2 ? '#f4f1ea' : '#d8402f', { rotY: p.dir });
      }
      if (bend < 1 / 400 && i % 9 === 4 && !inAccess(p.x, p.z, 10)) {
        // Boards face the track: toward the centre line from this side
        const c = trackPoint(p.s);
        const fx = c.x - p.x;
        const fz = c.z - p.z;
        const l = Math.hypot(fx, fz) || 1;
        b.signs.push({ text: BOARDS[board++ % BOARDS.length], x: p.x + (fx / l) * 0.24, y: 0.62, z: p.z + (fz / l) * 0.24, rotY: Math.atan2(fx, fz), w: 3.6, h: 0.7, bg: FACADE, fg: '#ffcf3f' });
      }
    });
  }

  // The park road in, through the gap in the grandstand
  const roadLen = ACCESS.fromZ - ACCESS.toZ;
  s.box(ACCESS.x, 0.055, (ACCESS.fromZ + ACCESS.toZ) / 2, ACCESS.halfWidth * 2, 0.08, Math.abs(roadLen) + 2, ASPHALT, { ao: false, tex: 'asphalt' });
  segs.push({ a: [ACCESS.x, ACCESS.fromZ], b: [ACCESS.x, ACCESS.toZ], w: ACCESS.halfWidth * 2 });

  // Grandstand along the south side of the main straight, in two halves either side of the road in
  const rows = 8;
  const rowD = 1.7;
  const rise = 0.85;
  const z0 = TRACK.mainZ + BARRIER + 1.6;
  const backZ = z0 + rows * rowD;
  const top = 0.9 + rows * rise + 3.4;
  for (const [x0, x1] of [
    [-140, -ACCESS.halfWidth - 3],
    [ACCESS.halfWidth + 3, 90],
  ]) {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    for (let r = 0; r < rows; r++) {
      const h = 0.9 + r * rise;
      const z = z0 + (r + 0.5) * rowD;
      s.box(cx, h / 2, z, w, h, rowD + 0.05, CONCRETE, { tex: 'concrete' });
      // Seats in coloured blocks along each row
      for (let x = x0 + 0.5; x < x1 - 1; x += 6) {
        const bw = Math.min(5.6, x1 - 0.5 - x);
        s.box(x + bw / 2, h + 0.18, z - 0.2, bw, 0.36, rowD * 0.5, SEATS[(r + Math.floor((x - x0) / 6)) % SEATS.length], { ao: false });
      }
    }
    // Back wall facing the park, a roof on columns, end walls
    s.box(cx, top / 2, backZ + 0.4, w, top, 0.8, FACADE, { tex: 'metal' });
    s.box(cx, top + 0.2, (z0 + backZ) / 2 + 0.5, w + 1, 0.4, backZ - z0 + 2.2, '#e8e6df', { tex: 'metal' });
    const cols = Math.max(1, Math.round(w / 16));
    for (let k = 0; k <= cols; k++) s.box(x0 + (k * w) / cols, top / 2, z0 - 0.4, 0.5, top, 0.5, '#d9dde3', { tex: 'metal' });
    for (const ex of [x0, x1]) s.box(ex, top / 2, (z0 + backZ) / 2, 0.6, top, backZ - z0, FACADE, { tex: 'metal' });
    // Seen from the park: a brick arcade below, tall glass bays between white piers, flags along the top
    const face = backZ + 0.8;
    s.box(cx, 1.9, face + 0.1, w, 3.8, 0.3, '#a8684a', { tex: 'brick' });
    s.box(cx, 4, face + 0.25, w, 0.4, 0.7, '#e8e6df', { tex: 'stone' });
    for (let x = x0 + 2.5; x < x1 - 1; x += 5) {
      s.box(x, top / 2, face + 0.3, 0.7, top, 0.6, '#e8e6df', { tex: 'concrete' });
      s.box(x + 2.5, 1.5, face + 0.26, 2.8, 3, 0.1, '#2a3038');
      s.geom(new THREE.CylinderGeometry(1.4, 1.4, 0.1, 14, 1, false, 0, Math.PI), new THREE.Matrix4().compose(new THREE.Vector3(x + 2.5, 3, face + 0.26), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, Math.PI / 2, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)), '#2a3038');
      s.box(x + 2.5, 5.4, face + 0.12, 4.1, 2, 0.2, '#9fc0d0', { tex: 'fac-glass' });
      const k = Math.round((x - x0) / 5);
      s.box(x, top + 2.4, face - 0.4, 0.1, 4.4, 0.1, '#d9dde3');
      s.box(x + 0.75, top + 4, face - 0.4, 1.4, 0.9, 0.04, ['#e5533d', '#2f6bdb', '#3cc45a', '#ffcf3f'][k % 4]);
    }
    b.colliders.push({ cx, cz: (z0 + backZ) / 2 + 0.2, w, d: backZ - z0 + 1.4, minY: 0, maxY: top, rotY: 0 });
    b.signs.push({ text: 'FIN CITY GRAND PRIX', x: cx, y: top - 2.4, z: backZ + 0.86, rotY: 0, w: Math.min(w - 4, 40), h: 2.6, bg: FACADE, fg: '#ffcf3f' });
    b.footprints.push({ x: cx, z: (z0 + backZ) / 2, w, d: backZ - z0, rot: 0, h: top, color: '#e8e6df', kind: 'landmark' });
  }
  // Arch over the road in, with the circuit's name
  for (const e of [-1, 1]) s.box(ACCESS.x + e * (ACCESS.halfWidth + 1.4), 4.6, backZ + 1, 1, 9.2, 1, FACADE, { tex: 'metal' });
  s.box(ACCESS.x, 9.4, backZ + 1, ACCESS.halfWidth * 2 + 4, 1.6, 1, FACADE, { tex: 'metal' });
  b.signs.push({ text: 'GRAND PRIX CIRCUIT', x: ACCESS.x, y: 9.4, z: backZ + 1.52, rotY: 0, w: ACCESS.halfWidth * 2 + 3, h: 1.3, bg: FACADE, fg: '#ffcf3f' });

  // Pit building and race-control tower on the infield side of the main straight
  const pitZ = TRACK.mainZ - BARRIER - 8;
  const pitX0 = -120;
  const pitX1 = 30;
  const pitCx = (pitX0 + pitX1) / 2;
  s.box(pitCx, 0.05, TRACK.mainZ - BARRIER - 2.2, pitX1 - pitX0, 0.06, 4.4, '#5a5f68', { ao: false, tex: 'asphalt' });
  s.box(pitCx, 3.2, pitZ, pitX1 - pitX0, 6.4, 10, '#e8e6df', { tex: 'concrete' });
  for (let x = pitX0 + 5; x < pitX1 - 3; x += 7.5) {
    s.box(x, 2, pitZ + 5.02, 5.6, 3.6, 0.1, '#2a2f3d');
    s.box(x, 4.4, pitZ + 5.05, 5.8, 0.5, 0.1, rng.pick(['#e5533d', '#2f6bdb', '#3cc45a', '#ffcf3f', '#8a3fc9']), { ao: false });
  }
  s.box(pitCx, 6.6, pitZ + 1, pitX1 - pitX0 + 1, 0.4, 13, '#c9ccd2', { tex: 'metal' });
  b.colliders.push({ cx: pitCx, cz: pitZ, w: pitX1 - pitX0, d: 10, minY: 0, maxY: 7, rotY: 0 });
  b.footprints.push({ x: pitCx, z: pitZ, w: pitX1 - pitX0, d: 10, rot: 0, h: 7, color: '#e8e6df', kind: 'landmark' });
  b.signs.push({ text: 'FIN CITY GRAND PRIX', x: pitCx, y: 5.6, z: pitZ + 5.08, rotY: 0, w: 30, h: 1.2, bg: FACADE, fg: '#ffcf3f' });
  const twX = pitX1 + 8;
  s.box(twX, 7, pitZ, 6, 14, 6, '#e8e6df', { tex: 'concrete' });
  s.box(twX, 15.5, pitZ, 9, 3, 9, '#22324a', { tex: 'fac-glass' });
  s.box(twX, 17.3, pitZ, 10, 0.6, 10, FACADE, { tex: 'metal' });
  b.signs.push({ text: 'RACE CONTROL', x: twX, y: 12.4, z: pitZ + 3.06, rotY: 0, w: 5.6, h: 1, bg: FACADE, fg: '#ffcf3f' });
  b.colliders.push({ cx: twX, cz: pitZ, w: 6.4, d: 6.4, minY: 0, maxY: 18, rotY: 0 });
  b.lamps.push([twX, 17.8, pitZ]);

  // Chequered start line under a gantry, the starting grid behind it
  const [st] = CHECKPOINTS;
  const sq = W / 16;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 16; j++) s.box(st.x - sq / 2 + i * sq, 0.12, st.z - W / 2 + sq / 2 + j * sq, sq, 0.012, sq, (i + j) % 2 ? '#f4f1ea' : '#1f2226', { ao: false });
  for (let k = 1; k <= 6; k++) for (const e of [-1, 1]) s.box(st.x - k * 9 + (e > 0 ? 4 : 0), 0.118, st.z + e * 3.5, 0.3, 0.01, 3, '#ece8dc', { ao: false });
  for (const e of [-1, 1]) s.box(st.x, 4.6, st.z + e * (W / 2 + 1), 0.6, 9.2, 0.6, '#d9dde3', { tex: 'metal' });
  s.box(st.x, 9.0, st.z, 0.7, 1.6, W + 2.6, FACADE, { tex: 'metal' });
  for (const fx of [-1, 1]) b.signs.push({ text: 'START / FINISH', x: st.x + fx * 0.37, y: 9.0, z: st.z, rotY: Math.atan2(fx, 0), w: W, h: 1.3, bg: FACADE, fg: '#ffcf3f' });
  // Five red start lights
  for (let k = -2; k <= 2; k++) b.neon.box(st.x - 0.45, 7.7, st.z + k * 1.2, 0.2, 0.6, 0.6, '#ff3b2f');
  for (let k = -3; k <= 3; k++) b.lamps.push([st.x, 10, st.z + k * 2.2]);
  for (const e of [-1, 1]) b.colliders.push({ cx: st.x, cz: st.z + e * (W / 2 + 1), w: 0.8, d: 0.8, minY: 0, maxY: 9, rotY: 0 });

  // Gold checkpoint arches over the track, square to it, named on both faces
  for (const cp of CHECKPOINTS.slice(1)) {
    const p = trackPoint(cp.s);
    for (const e of [-1, 1]) {
      const q = trackPoint(cp.s, e * (W / 2 + 1.4));
      s.box(q.x, 3.5, q.z, 0.55, 7, 0.55, GOLD, { tex: 'metal', rotY: p.dir });
      b.colliders.push({ cx: q.x, cz: q.z, w: 0.7, d: 0.7, minY: 0, maxY: 7, rotY: 0 });
    }
    // Beam across the track: wide along the right-hand direction, thin along the driving one
    s.box(p.x, 7.1, p.z, W + 3.4, 0.9, 0.7, GOLD, { tex: 'metal', rotY: p.dir });
    for (const fx of [-1, 1]) b.signs.push({ text: cp.name.toUpperCase(), x: p.x - Math.sin(p.dir) * fx * 0.37, y: 7.1, z: p.z - Math.cos(p.dir) * fx * 0.37, rotY: p.dir + (fx > 0 ? Math.PI : 0), w: W * 0.6, h: 0.7, bg: FACADE, fg: '#ffcf3f' });
    b.lamps.push([p.x, 6.4, p.z]);
  }

  // Trees in the infield and round the outside, clear of the track, run-off and buildings
  const busy = (x: number, z: number) => trackDist(x, z) < BARRIER + 5 || (z > TRACK.mainZ - BARRIER - 16 && x > -146 && x < 96) || inAccess(x, z, 4);
  for (let i = 0; i < 260; i++) {
    const x = rng.range(STADIUM.minX + 4, STADIUM.maxX - 4);
    const z = rng.range(STADIUM.minZ + 4, STADIUM.maxZ - 4);
    if (busy(x, z)) continue;
    const h = rng.range(5, 9);
    s.geom(cylinder(0.25, 0.35, h * 0.4, 6), new THREE.Matrix4().makeTranslation(x, h * 0.2, z), '#5a3e2b', 'bark');
    if (rng.chance(0.55)) s.geom(new THREE.ConeGeometry(h * 0.3, h * 0.8, 7), new THREE.Matrix4().makeTranslation(x, h * 0.6, z), rng.pick(['#2f5a2f', '#3a6a34']), 'leaves');
    else s.geom(sphere(h * 0.3, 7, 5), new THREE.Matrix4().makeTranslation(x, h * 0.55, z), rng.pick(['#3a6630', '#456f37', '#4f7a3e']), 'leaves');
    b.colliders.push({ cx: x, cz: z, w: 0.7, d: 0.7, minY: 0, maxY: h, rotY: 0 });
  }

  // Wooded hills round the circuit beyond the walkable edge, so it sits in the countryside
  const hill = (x: number, z: number) => {
    const r = rng.range(18, 34);
    s.geom(sphere(r, 10, 6), new THREE.Matrix4().compose(new THREE.Vector3(x, -r * 0.55, z), new THREE.Quaternion(), new THREE.Vector3(1, 0.55, 1)), rng.pick(['#4f7a3e', '#5a8446', '#466f37']), 'grass');
    for (let k = 0; k < 3; k++) s.geom(sphere(rng.range(2.4, 3.8), 7, 5), new THREE.Matrix4().makeTranslation(x + rng.range(-r * 0.5, r * 0.5), rng.range(2, r * 0.35), z + rng.range(-r * 0.5, r * 0.5)), rng.pick(['#3a6630', '#456f37']), 'leaves');
  };
  for (let x = STADIUM.minX - 30; x < STADIUM.maxX + 40; x += rng.range(22, 34)) hill(x, STADIUM.minZ - rng.range(28, 50));
  for (let z = STADIUM.minZ; z < STADIUM.maxZ - 40; z += rng.range(22, 34)) {
    hill(STADIUM.maxX + rng.range(30, 50), z);
    hill(STADIUM.minX - rng.range(16, 30), z);
  }

  return segs;
}
