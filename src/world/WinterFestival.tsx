'use client';
/**
 * Winter Festival decorations outdoors (rules in src/game/festival.ts): a giant lit Christmas tree
 * by each arrival plaza, coloured string lights swagged between the street lamps (twinkling),
 * wreaths on every building door, snowmen, and presents hidden round the place to find.
 * Everything is placed on free ground worked out from the scene's own colliders and roads.
 */
import { inTutorial } from '@/game/progress/quests';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VoxelBuilder, cylinder, sphere, trs } from '@/engine/voxel';
import { rt } from '@/engine/runtime';
import { useGame, act } from '@/store/game';
import { useSettings } from '@/store/settings';
import { useUI } from '@/store/ui';
import { makeRng } from '@/game/rng';
import { PRESENTS_PER_PLACE, festivalOn, type HolidaySetting, festivalYear, openPresent, presentFound } from '@/game/festival';
import type { SceneBuild } from './builders/sceneBuilder';
import type { LocationId } from '@/game/types';
import { CITY_META } from './cities';
import { M } from './materials';

const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffd23b', toneMapped: false });
const PALETTE = ['#ff3b3b', '#3bff6a', '#ffd23b', '#3bb6ff', '#ffffff', '#ff7ad9'];

/** Christmas tree with snow-dusted tiers, ornaments, a spiral of lights, a star and presents. */
export function xmasTree(b: VoxelBuilder, g: VoxelBuilder, x: number, z: number, s = 1, seed = 1) {
  const rng = makeRng(seed);
  const H = 9 * s;
  b.geom(cylinder(0.35 * s, 0.45 * s, 1.2 * s, 8), trs(x, 0.6 * s, z), '#5a3e2b', 'bark');
  const tiers = 6;
  for (let k = 0; k < tiers; k++) {
    const r = (3.4 - k * 0.48) * s;
    const h = 2.3 * s;
    const y = 1.0 * s + k * 1.25 * s;
    b.geom(new THREE.ConeGeometry(r, h, 10), trs(x, y + h / 2, z, 0, (k * Math.PI) / 7, 0), k % 2 ? '#2f5a2f' : '#3a6a34', 'leaves');
    // Snow on the tier's shoulders
    b.geom(new THREE.ConeGeometry(r * 0.42, h * 0.2, 10), trs(x, y + h * 0.74, z, 0, (k * Math.PI) / 7, 0), '#e8f0f4');
  }
  // Ornaments and a spiral of lights
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const y = 1.3 * s + t * (H - 2.2 * s);
    const r = (3.3 - t * 2.9) * s;
    const a = t * Math.PI * 9;
    g.geom(sphere(0.11 * s, 6, 4), trs(x + Math.cos(a) * r, y, z + Math.sin(a) * r), PALETTE[i % PALETTE.length]);
  }
  for (let i = 0; i < 18; i++) {
    const t = rng.range(0.05, 0.9);
    const a = rng.range(0, Math.PI * 2);
    const r = (3.2 - t * 2.8) * s;
    b.geom(sphere(0.22 * s, 8, 6), trs(x + Math.cos(a) * r, 1.4 * s + t * (H - 2.6 * s), z + Math.sin(a) * r), rng.pick(['#c9302c', '#e6bd3a', '#2f6bdb', '#c0c4cc']), 'metal');
  }
  // Star on top
  g.geom(new THREE.OctahedronGeometry(0.55 * s), trs(x, H + 0.5 * s, z, 0, 0, Math.PI / 4), '#ffd23b');
  // Presents round the base
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const r = 3.0 * s;
    const w = rng.range(0.5, 0.9) * s;
    const hh = rng.range(0.4, 0.8) * s;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    b.box(px, hh / 2, pz, w, hh, w, rng.pick(['#c9302c', '#2f6bdb', '#3a8a3a', '#e6bd3a', '#8a3fc9']), { rotY: a });
    b.box(px, hh / 2, pz, w + 0.02, hh + 0.02, 0.1 * s, '#f4f1ea', { rotY: a });
    b.box(px, hh / 2, pz, 0.1 * s, hh + 0.02, w + 0.02, '#f4f1ea', { rotY: a });
  }
}

/**
 * The giant tree by each arrival plaza: about 26 to 28 m tall, nine snow-dusted tiers, big glass baubles,
 * glowing gold garland, a huge star with a halo, presents and a ring of candy-cane posts round the
 * base. Returns where its light strands go (drawn as twinkling bulbs with the street strings).
 */
function giantTree(b: VoxelBuilder, g: VoxelBuilder, x: number, z: number, seed: number, R0 = 6.4, H = 28) {
  const rng = makeRng(seed);
  const base = 2.0;
  const radiusAt = (y: number) => Math.max(0.3, R0 * (1 - (y - base) / (H - base)));
  // Snowy planter, trunk
  b.geom(cylinder(R0 + 0.6, R0 + 0.8, 0.6, 24), trs(x, 0.3, z), '#e8f0f4');
  b.geom(cylinder(R0 + 0.82, R0 + 0.82, 0.18, 24), trs(x, 0.62, z), '#c9302c');
  b.geom(cylinder(0.9, 1.2, base + 1, 10), trs(x, (base + 1) / 2, z), '#5a3e2b', 'bark');
  const tiers = 9;
  for (let k = 0; k < tiers; k++) {
    const y = base + (k * (H - base - 3)) / tiers;
    const h = 5.2 - k * 0.25;
    const r = radiusAt(y) + 0.6;
    b.geom(new THREE.ConeGeometry(r, h, 14), trs(x, y + h / 2, z, 0, (k * Math.PI) / 9, 0), k % 2 ? '#2f5a2f' : '#3a6a34', 'leaves');
    b.geom(new THREE.ConeGeometry(r * 0.4, h * 0.2, 14), trs(x, y + h * 0.75, z, 0, (k * Math.PI) / 9, 0), '#e8f0f4');
  }
  // Big glass baubles
  for (let i = 0; i < 70; i++) {
    const y = rng.range(base + 0.8, H - 4);
    const a = rng.range(0, Math.PI * 2);
    const r = radiusAt(y) * 0.92;
    b.geom(sphere(0.42, 8, 6), trs(x + Math.cos(a) * r, y, z + Math.sin(a) * r), rng.pick(['#c9302c', '#e6bd3a', '#2f6bdb', '#c0c4cc', '#8a3fc9']), 'metal');
  }
  // Glowing gold garland: two swags spiralling down the tree
  for (const off of [0, Math.PI]) {
    for (let i = 0; i < 150; i++) {
      const t = i / 150;
      const y = H - 3 - t * (H - base - 4);
      const a = off + t * Math.PI * 7;
      const r = radiusAt(y) * 0.98 + 0.1;
      g.box(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.34, 0.2, 0.34, '#ffcf3f', { rotY: -a });
    }
  }
  // The star: two crossed octahedrons and points
  g.geom(new THREE.OctahedronGeometry(1.5), trs(x, H + 1.3, z, 0, 0, Math.PI / 4), '#ffd23b');
  g.geom(new THREE.OctahedronGeometry(1.2), trs(x, H + 1.3, z, 0, Math.PI / 4, 0), '#fff2a8');
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    g.geom(new THREE.ConeGeometry(0.45, 1.8, 5), trs(x + Math.sin(a) * 1.4, H + 1.3 + Math.cos(a) * 1.4, z, 0, 0, -a), '#ffd23b');
  }
  // Presents round the base, on the planter
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const r = R0 - 1.2 + rng.range(-0.3, 0.3);
    const w = rng.range(0.9, 1.6);
    const hh = rng.range(0.7, 1.3);
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    b.box(px, 0.6 + hh / 2, pz, w, hh, w, rng.pick(['#c9302c', '#2f6bdb', '#3a8a3a', '#e6bd3a', '#8a3fc9']), { rotY: a });
    b.box(px, 0.6 + hh / 2, pz, w + 0.03, hh + 0.03, 0.16, '#f4f1ea', { rotY: a });
    b.box(px, 0.6 + hh / 2, pz, 0.16, hh + 0.03, w + 0.03, '#f4f1ea', { rotY: a });
  }
  // Candy-cane posts round the planter
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const px = x + Math.cos(a) * (R0 + 1.4);
    const pz = z + Math.sin(a) * (R0 + 1.4);
    for (let k = 0; k < 6; k++) b.geom(cylinder(0.12, 0.12, 0.25, 6), trs(px, 0.125 + k * 0.25, pz), k % 2 ? '#f4f1ea' : '#c9302c');
    b.geom(new THREE.TorusGeometry(0.22, 0.11, 5, 8, Math.PI), trs(px + Math.cos(a) * 0.22, 1.5, pz + Math.sin(a) * 0.22, 0, -a, 0), '#c9302c');
  }
  // Light strands from the top down, a bulb about every metre and a half
  const bulbs: [number, number, number, number][] = [];
  const strands = 30;
  for (let k = 0; k < strands; k++) {
    const a0 = (k / strands) * Math.PI * 2;
    for (let y = H - 2.5; y > base + 0.4; y -= 1.0) {
      const a = a0 + (H - y) * 0.035;
      const r = radiusAt(y) + 0.75;
      bulbs.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r, 1.15]);
    }
  }
  return { bulbs, top: H + 1.3, radius: R0 + 1.5 };
}

/** A box tipped forward or back by `rx` about its own centre. */
function tilt(vb: VoxelBuilder, x: number, y: number, z: number, w: number, h: number, d: number, color: string, rx: number, tex?: string) {
  vb.geom(new THREE.BoxGeometry(w, h, d), trs(x, y, z, rx, 0, 0), color, tex);
}

/** Santa's sleigh and team, nose along +z: the sleigh with Santa and his sack, then eight reindeer in pairs and a red-nosed leader. */
function sleighGeometry() {
  const b = new VoxelBuilder();
  const g = new VoxelBuilder();
  const deer = [new VoxelBuilder(), new VoxelBuilder()];
  // Runners with curled fronts
  for (const sx of [-0.75, 0.75]) {
    b.box(sx, 0.1, 0, 0.12, 0.12, 3.2, '#e6bd3a', { tex: 'metal' });
    tilt(b, sx, 0.45, 1.75, 0.12, 0.12, 0.7, '#e6bd3a', -0.9, 'metal');
    for (const zz of [-1, 0.9]) b.box(sx, 0.35, zz, 0.1, 0.5, 0.1, '#e6bd3a');
  }
  // Body, curled front and tall back, gold trim
  b.box(0, 0.95, 0, 1.6, 0.9, 2.6, '#b81f24');
  tilt(b, 0, 1.25, 1.35, 1.6, 0.9, 0.3, '#b81f24', 0.5);
  b.box(0, 1.8, -1.15, 1.6, 1.3, 0.3, '#b81f24');
  b.box(0, 1.42, 0, 1.66, 0.1, 2.66, '#e6bd3a');
  b.box(0, 2.47, -1.15, 1.66, 0.1, 0.36, '#e6bd3a');
  // The sack
  b.geom(sphere(0.65, 8, 6), trs(0, 2.0, -0.7), '#7a5232');
  b.geom(sphere(0.32, 6, 5), trs(0.3, 2.55, -0.75), '#c9302c');
  b.geom(sphere(0.28, 6, 5), trs(-0.25, 2.6, -0.6), '#3a8a3a');
  // Santa
  b.box(0, 1.9, 0.25, 0.9, 0.9, 0.7, '#c9302c');
  b.box(0, 1.5, 0.25, 0.96, 0.14, 0.76, '#1e2026');
  b.geom(sphere(0.3, 8, 6), trs(0, 2.6, 0.3), '#f0c9a0');
  b.geom(sphere(0.3, 8, 6), trs(0, 2.42, 0.42), '#f4f8fb');
  b.geom(new THREE.ConeGeometry(0.3, 0.6, 8), trs(0, 3.05, 0.25, -0.35, 0, 0), '#c9302c');
  b.geom(cylinder(0.32, 0.32, 0.12, 10), trs(0, 2.82, 0.28), '#f4f8fb');
  b.geom(sphere(0.12, 6, 5), trs(0, 3.25, 0.0), '#f4f8fb');
  for (const sx of [-0.55, 0.55]) tilt(b, sx, 2.0, 0.6, 0.22, 0.22, 0.8, '#c9302c', -0.4);
  // Reins out to the team
  for (const sx of [-0.4, 0.4]) b.box(sx, 1.35, 6.4, 0.05, 0.05, 10, '#e6bd3a');
  // Reindeer: four pairs and the leader (alternate pairs bob out of step)
  const reindeer = (vb: VoxelBuilder, x: number, z: number, leader: boolean) => {
    vb.box(x, 1.25, z, 0.5, 0.55, 1.2, '#7a5232');
    vb.box(x, 1.05, z - 0.42, 0.42, 0.2, 0.1, '#e6bd3a');
    tilt(vb, x, 1.7, z + 0.62, 0.22, 0.6, 0.24, '#7a5232', 0.4);
    vb.box(x, 1.95, z + 0.82, 0.3, 0.3, 0.42, '#7a5232');
    vb.box(x, 1.36, z, 0.52, 0.16, 0.5, '#c9302c');
    for (const ax of [-0.12, 0.12]) {
      vb.box(x + ax, 2.3, z + 0.7, 0.05, 0.4, 0.05, '#e9dcc2');
      vb.box(x + ax * 2.2, 2.45, z + 0.66, 0.3, 0.05, 0.05, '#e9dcc2');
    }
    for (const lx of [-0.17, 0.17]) for (const lz of [-0.45, 0.45]) tilt(vb, x + lx, 0.6, z + lz + (lz > 0 ? 0.15 : -0.15), 0.1, 0.8, 0.1, '#5a3e2b', lz > 0 ? 0.5 : -0.5);
    if (leader) g.geom(sphere(0.12, 6, 5), trs(x, 1.93, z + 1.06), '#ff2a2a');
  };
  for (let k = 0; k < 4; k++) for (const sx of [-0.7, 0.7]) reindeer(deer[k % 2], sx, 3.4 + k * 2.1, false);
  reindeer(deer[0], 0, 3.4 + 4 * 2.1, true);
  return { sleigh: b.build(), glow: g.build(), deerA: deer[0].build(), deerB: deer[1].build(), nose: new THREE.Vector3(0, 1.93, 3.4 + 4 * 2.1 + 1.06) };
}

const haloMat = new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const noseMat = new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const trailMat = new THREE.MeshBasicMaterial({ color: '#fff0a0', toneMapped: false });

/** Santa's sleigh looping the sky over the place, a trail of sparkles behind it. */
function SantaSleigh({ cityId, half }: { cityId: LocationId; half: number }) {
  const geo = useMemo(() => sleighGeometry(), []);
  const root = useRef<THREE.Group>(null);
  const deerA = useRef<THREE.Mesh>(null);
  const deerB = useRef<THREE.Mesh>(null);
  const trail = useRef<THREE.InstancedMesh>(null);
  const trailGeo = useMemo(() => new THREE.OctahedronGeometry(0.35), []);
  const TRAIL = 48;
  const sparks = useRef(Array.from({ length: TRAIL }, () => ({ x: 0, y: -100, z: 0, born: -10 })));
  const nextSpark = useRef(0);
  const lastEmit = useRef(0);
  // Loop round the middle of the place (the park's loop reaches out over the circuit too)
  const park = cityId === 'park';
  const cx = 0;
  const cz = park ? -90 : 0;
  const rx = park ? half * 1.2 : half * 0.8;
  const rz = park ? half * 1.25 : half * 0.65;
  const speed = 15;
  const omega = speed / ((rx + rz) / 2);
  const SCALE = 2.2;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const g = root.current;
    if (!g) return;
    const a = t * omega + cityId.length;
    // A wobbly loop: the radius breathes, so it swoops in and out over the streets
    const wob = 1 + 0.12 * Math.sin(a * 3);
    const x = cx + Math.cos(a) * rx * wob;
    const z = cz + Math.sin(a) * rz * wob;
    const y = 42 + Math.sin(a * 2) * 7;
    const a2 = a + 0.01;
    const wob2 = 1 + 0.12 * Math.sin(a2 * 3);
    const dx = cx + Math.cos(a2) * rx * wob2 - x;
    const dz = cz + Math.sin(a2) * rz * wob2 - z;
    g.position.set(x, y, z);
    g.rotation.set(Math.cos(a * 2) * -0.12, Math.atan2(dx, dz), -0.22);
    const bob = Math.sin(t * 7);
    if (deerA.current) deerA.current.position.y = bob * 0.14;
    if (deerB.current) deerB.current.position.y = -bob * 0.14;
    // Sparkles drop off the back of the sleigh and shrink away
    const m = trail.current;
    if (!m) return;
    if (t - lastEmit.current > 0.07) {
      lastEmit.current = t;
      const sp = sparks.current[nextSpark.current];
      nextSpark.current = (nextSpark.current + 1) % TRAIL;
      const back = new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random(), -2).multiplyScalar(SCALE).applyEuler(g.rotation).add(g.position);
      sp.x = back.x;
      sp.y = back.y;
      sp.z = back.z;
      sp.born = t;
    }
    const mat = new THREE.Matrix4();
    sparks.current.forEach((sp, i) => {
      const age = t - sp.born;
      const k = Math.max(0, 1 - age / 2.6);
      mat.makeScale(k, k, k).setPosition(sp.x, sp.y - age * 1.2, sp.z);
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group ref={root} scale={SCALE}>
        <mesh geometry={geo.sleigh} material={M.vc} />
        <mesh ref={deerA} geometry={geo.deerA} material={M.vc} />
        <mesh ref={deerB} geometry={geo.deerB} material={M.vc} />
        <mesh geometry={geo.glow} material={M.neon} />
        <mesh position={geo.nose} material={noseMat}>
          <sphereGeometry args={[0.5, 10, 8]} />
        </mesh>
      </group>
      <instancedMesh ref={trail} args={[trailGeo, trailMat, TRAIL]} frustumCulled={false} />
    </>
  );
}

/** Snowman: three snowballs, coal eyes, a carrot nose, a scarf and a top hat. */
function snowman(b: VoxelBuilder, x: number, z: number, rot: number) {
  b.geom(sphere(0.62, 12, 8), trs(x, 0.55, z), '#f4f8fb');
  b.geom(sphere(0.46, 12, 8), trs(x, 1.35, z), '#f4f8fb');
  b.geom(sphere(0.34, 12, 8), trs(x, 1.95, z), '#f4f8fb');
  const fx = Math.sin(rot);
  const fz = Math.cos(rot);
  for (const sx of [-0.12, 0.12]) b.box(x + fx * 0.3 + Math.cos(rot) * sx, 2.02, z + fz * 0.3 - Math.sin(rot) * sx, 0.07, 0.07, 0.07, '#1e2026');
  b.geom(new THREE.ConeGeometry(0.06, 0.32, 6), trs(x + fx * 0.42, 1.95, z + fz * 0.42, Math.PI / 2, rot, 0), '#f08a3a');
  b.geom(cylinder(0.36, 0.36, 0.14, 12), trs(x, 1.66, z), '#c9302c');
  b.geom(cylinder(0.24, 0.24, 0.36, 12), trs(x, 2.42, z), '#1e2026');
  b.geom(cylinder(0.36, 0.36, 0.04, 12), trs(x, 2.25, z), '#1e2026');
  for (const k of [0.9, 1.3]) b.box(x + fx * 0.45, k, z + fz * 0.45, 0.08, 0.08, 0.08, '#1e2026');
}

/** Free ground: no tall collider, no water, no road, inside the walkable area. */
export function freeSpot(build: SceneBuild, x: number, z: number, r: number) {
  const h = build.map.half;
  if (Math.abs(x) > h - 2 || Math.abs(z) > h - 2) return false;
  if (build.water.some((w) => x > w.minX - r - 1 && x < w.maxX + r + 1 && z > w.minZ - r - 1 && z < w.maxZ + r + 1)) return false;
  if (build.colliders.some((c) => c.maxY > 0.3 && Math.abs(x - c.cx) < c.w / 2 + r && Math.abs(z - c.cz) < c.d / 2 + r)) return false;
  if (build.lowColliders.some((c) => c.maxY > 0.3 && Math.abs(x - c.cx) < c.w / 2 + r && Math.abs(z - c.cz) < c.d / 2 + r)) return false;
  for (const rd of build.map.roads) {
    const dx = rd.b[0] - rd.a[0];
    const dz = rd.b[1] - rd.a[1];
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - rd.a[0]) * dx + (z - rd.a[1]) * dz) / L2));
    if (Math.hypot(x - (rd.a[0] + dx * t), z - (rd.a[1] + dz * t)) < rd.w / 2 + r + 0.5) return false;
  }
  if (build.doors.some((d) => Math.hypot(d.x - x, d.z - z) < r + 3)) return false;
  if (build.trees.some((t) => Math.hypot(t.x - x, t.z - z) < r + 1.2)) return false;
  return true;
}

/** Search outward from a point for the nearest free spot. */
function nearestFree(build: SceneBuild, x0: number, z0: number, r: number, max = 40) {
  for (let ring = 0; ring <= max; ring += 2)
    for (let k = 0; k < Math.max(1, ring * 3); k++) {
      const a = (k / Math.max(1, ring * 3)) * Math.PI * 2;
      const x = x0 + Math.cos(a) * ring;
      const z = z0 + Math.sin(a) * ring;
      if (freeSpot(build, x, z, r)) return { x, z };
    }
  return null;
}

/**
 * Where the giant tree goes. In a city it stands in the main square, just ahead of where you
 * arrive and off to one side; in the park it goes on open ground ahead of the entrance, clear of
 * the way in.
 */
type TreeSpot = { x: number; z: number; r: number; h: number; spawn: { x: number; z: number; rot: number } };
const treeSpots = new WeakMap<SceneBuild, TreeSpot | null>();
function treeSpot(build: SceneBuild, cityId: LocationId): TreeSpot | null {
  if (treeSpots.has(build)) return treeSpots.get(build)!;
  const sp = build.spawn;
  const fx = Math.sin(sp.rot);
  const fz = Math.cos(sp.rot);
  let out: TreeSpot | null = null;
  // Cities: you arrive in the middle of the main square, so the tree stands just ahead and off to
  // one side, keeping the view up the square open
  const sx = fz;
  const sz = -fx;
  const ahead = cityId === 'park' ? null : ([[7, 7], [-7, 7], [8, 3], [-8, 3], [6, 11], [-6, 11]] as const).find(([side, along]) => freeSpot(build, sp.x + fx * along + sx * side, sp.z + fz * along + sz * side, 4.2));
  if (ahead) {
    const x = sp.x + fx * ahead[1] + sx * ahead[0];
    const z = sp.z + fz * ahead[1] + sz * ahead[0];
    out = { x, z, r: 4.6, h: 24, spawn: { ...sp } };
  } else {
    let bestScore = Infinity;
    for (let dx = -40; dx <= 40; dx += 2)
      for (let dz = -40; dz <= 40; dz += 2) {
        const d = Math.hypot(dx, dz);
        if (d < 13 || d > 40) continue;
        // Keep the way in clear: nothing in the first 16 m straight ahead
        const along = dx * fx + dz * fz;
        const side = Math.abs(dx * fz - dz * fx);
        if (along > 0 && along < 16 + 8 && side < 10) continue;
        if (build.portals.some((p) => Math.hypot(p.x - sp.x - dx, p.z - sp.z - dz) < 12)) continue;
        // Plaza centres hold fountains and statues
        if (build.map.plazas.some((p) => Math.hypot(p.x - sp.x - dx, p.z - sp.z - dz) < p.r * 0.6 + 6)) continue;
        const score = d + 60 * (1 - along / d);
        if (score >= bestScore || !freeSpot(build, sp.x + dx, sp.z + dz, 6)) continue;
        const x = sp.x + dx;
        const z = sp.z + dz;
        out = { x, z, r: 6.4, h: 28, spawn: { ...sp, rot: Math.atan2(x - sp.x, z - sp.z) } };
        bestScore = score;
      }
  }
  treeSpots.set(build, out);
  return out;
}

/** During the festival you arrive looking at the giant tree. */
export function festiveSpawn(build: SceneBuild, cityId: LocationId, holiday: HolidaySetting) {
  const t = festivalOn(holiday) ? treeSpot(build, cityId) : null;
  return t ? t.spawn : build.spawn;
}

/** The giant tree, while the festival is on. */
export const festiveTree = (build: SceneBuild, cityId: LocationId, holiday: HolidaySetting) => (festivalOn(holiday) ? treeSpot(build, cityId) : null);

export function WinterFestival({ build, cityId }: { build: SceneBuild; cityId: LocationId }) {
  const holiday = useSettings((s) => s.holiday);
  const quality = useSettings((s) => s.quality);
  if (!festivalOn(holiday)) return null;
  return <Decorations build={build} cityId={cityId} quality={quality} />;
}

function Decorations({ build, cityId, quality }: { build: SceneBuild; cityId: LocationId; quality: string }) {
  // ── Static decorations: the tree, wreaths and snowmen, merged into one mesh (plus its lights) ──
  const deco = useMemo(() => {
    const b = new VoxelBuilder();
    const g = new VoxelBuilder();
    const colliders: { x: number; z: number; r: number; rot?: number }[] = [];
    // The giant tree, right ahead of where you arrive
    const tree = treeSpot(build, cityId);
    let treeBulbs: [number, number, number, number][] = [];
    let star: [number, number, number] | null = null;
    if (tree) {
      const t = giantTree(b, g, tree.x, tree.z, cityId.length * 7, tree.r, tree.h);
      treeBulbs = t.bulbs;
      star = [tree.x, t.top, tree.z];
      // A hexagon of boxes round the planter
      for (let k = 0; k < 3; k++) colliders.push({ x: tree.x, z: tree.z, r: t.radius - 1.2, rot: (k * Math.PI) / 3 });
    }
    // Wreaths on the doors of the city's buildings
    for (const d of build.doors) {
      const ox = d.x + Math.sin(d.rot) * 0.12;
      const oz = d.z + Math.cos(d.rot) * 0.12;
      b.geom(new THREE.TorusGeometry(0.42, 0.14, 6, 14), trs(ox, 2.9, oz, 0, d.rot, 0), '#2f5a2f', 'leaves');
      b.box(ox + Math.sin(d.rot) * 0.05, 2.5, oz + Math.cos(d.rot) * 0.05, 0.3, 0.18, 0.08, '#c9302c', { rotY: d.rot });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        g.box(ox + Math.cos(d.rot) * Math.cos(a) * 0.42, 2.9 + Math.sin(a) * 0.42, oz - Math.sin(d.rot) * Math.cos(a) * 0.42, 0.08, 0.08, 0.08, PALETTE[k % 4]);
      }
    }
    // Snowmen on free ground round the sidewalks and plazas
    const rng = makeRng(cityId.length * 131 + 7);
    const cands: [number, number][] = [];
    for (const loop of build.npcLoops) for (const [x, z] of loop) cands.push([x, z]);
    for (const p of build.map.plazas) cands.push([p.x + p.r * 0.7, p.z], [p.x - p.r * 0.7, p.z]);
    const snowmen: { x: number; z: number }[] = [];
    for (let i = 0; i < cands.length * 2 && snowmen.length < 5; i++) {
      const [cx, cz] = cands[Math.floor(rng.next() * cands.length)];
      const f = nearestFree(build, cx + rng.range(-3, 3), cz + rng.range(-3, 3), 1.1, 8);
      if (!f || snowmen.some((s) => Math.hypot(s.x - f.x, s.z - f.z) < 25) || (tree && Math.hypot(tree.x - f.x, tree.z - f.z) < 14)) continue;
      snowmen.push(f);
    }
    for (const s of snowmen) {
      snowman(b, s.x, s.z, rng.range(0, Math.PI * 2));
      colliders.push({ x: s.x, z: s.z, r: 0.7 });
    }
    return { solid: b.build(), glow: g.build(), colliders, treeBulbs, star };
  }, [build, cityId]);

  // Snowmen and the tree are solid
  useEffect(() => {
    for (const c of deco.colliders) rt.collision.addBox(c.x, c.z, c.r * 2, c.rot === undefined ? c.r * 2 : c.r * 1.15, 0, 3, 'festival', c.rot ?? 0);
  }, [deco]);

  // ── String lights swagged between neighbouring street lamps on the same side of the road ──
  const bulbs = useMemo(() => {
    const out: [number, number, number, number][] = [...deco.treeBulbs];
    const lamps = build.streetLamps;
    const step = quality === 'low' ? 1.1 : 0.6;
    for (let i = 0; i < lamps.length; i++) {
      const a = lamps[i];
      let best = -1;
      let bd = Infinity;
      for (let j = 0; j < lamps.length; j++) {
        if (j === i || Math.abs(lamps[j].rot - a.rot) > 0.01) continue;
        const b = lamps[j];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        // Only forward along the road, so each pair is strung once
        if (d < 10 || d > 48 || d >= bd || b.x + b.z * 1.0001 < a.x + a.z * 1.0001) continue;
        // Only along the same road edge: the string runs across the lamp's facing, not across a plaza
        const along = Math.abs((b.x - a.x) * Math.sin(a.rot) + (b.z - a.z) * Math.cos(a.rot));
        if (along > 0.6) continue;
        best = j;
        bd = d;
      }
      if (best < 0) continue;
      const b = lamps[best];
      const n = Math.floor(bd / step);
      for (let k = 1; k < n; k++) {
        const t = k / n;
        out.push([a.x + (b.x - a.x) * t, 4.4 - Math.sin(t * Math.PI) * Math.min(0.9, 0.4 + bd * 0.012), a.z + (b.z - a.z) * t, 1]);
      }
    }
    return out;
  }, [build, quality, deco]);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  // Small round bulbs (bloom gives them their glow); cubes read as toy blocks up close
  const bulbGeo = useMemo(() => new THREE.SphereGeometry(0.075, 8, 6), []);
  const bulbMat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  useEffect(() => {
    const mesh = bulbRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    bulbs.forEach(([x, y, z, k], i) => {
      m.makeScale(k, k, k).setPosition(x, y, z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(PALETTE[i % 4]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [bulbs]);
  // Twinkle: the colours chase along each string
  const phase = useRef(0);
  const last = useRef(0);
  const halo = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (halo.current) halo.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.12);
    const mesh = bulbRef.current;
    if (!mesh || !mesh.instanceColor || state.clock.elapsedTime - last.current < 0.45) return;
    last.current = state.clock.elapsedTime;
    phase.current = (phase.current + 1) % 4;
    const c = new THREE.Color();
    for (let i = 0; i < bulbs.length; i++) {
      c.set(PALETTE[(i + phase.current) % 4]);
      if ((i * 7 + phase.current) % 9 === 0) c.multiplyScalar(0.35);
      mesh.setColorAt(i, c);
    }
    mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={deco.solid} material={M.vc} castShadow receiveShadow />
      <mesh geometry={deco.glow} material={M.neon} />
      {bulbs.length > 0 && <instancedMesh ref={bulbRef} args={[bulbGeo, bulbMat, bulbs.length]} frustumCulled={false} />}
      {deco.star && (
        <mesh ref={halo} position={deco.star} material={haloMat}>
          <sphereGeometry args={[3.4, 14, 10]} />
        </mesh>
      )}
      <Presents build={build} cityId={cityId} />
      <SantaSleigh cityId={cityId} half={build.map.half} />
    </group>
  );
}

/** Where the presents hide: free ground spread round the place, the same for everyone. */
function presentSpots(build: SceneBuild, cityId: LocationId) {
  const rng = makeRng(cityId.length * 977 + 3);
  const cands: [number, number][] = [];
  for (const loop of build.npcLoops)
    for (let i = 0; i < loop.length; i++) {
      const [ax, az] = loop[i];
      const [bx, bz] = loop[(i + 1) % loop.length];
      cands.push([ax, az], [(ax + bx) / 2, (az + bz) / 2]);
    }
  for (const p of build.map.paths) cands.push([(p.a[0] + p.b[0]) / 2 + 3.5, (p.a[1] + p.b[1]) / 2]);
  for (const t of build.trees.slice(0, 60)) cands.push([t.x + 1.4, t.z + 1.4]);
  const tree = treeSpot(build, cityId);
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < 400 && out.length < PRESENTS_PER_PLACE && cands.length; i++) {
    const [cx, cz] = cands[Math.floor(rng.next() * cands.length)];
    const f = nearestFree(build, cx, cz, 0.6, 6);
    if (!f || out.some((o) => Math.hypot(o.x - f.x, o.z - f.z) < 18) || (tree && Math.hypot(tree.x - f.x, tree.z - f.z) < tree.r + 2.5)) continue;
    out.push(f);
  }
  return out;
}

/** The present hunt: walk up to a present to open it. */
function Presents({ build, cityId }: { build: SceneBuild; cityId: LocationId }) {
  const spots = useMemo(() => presentSpots(build, cityId), [build, cityId]);
  const flags = useGame((s) => s.world?.progress.flags);
  const year = festivalYear();
  const found = useMemo(() => spots.map((_, i) => !!flags?.[`gift:${year}:${cityId}:${i}`]), [spots, flags, year, cityId]);
  const geo = useMemo(() => {
    const b = new VoxelBuilder();
    b.box(0, 0.25, 0, 0.5, 0.5, 0.5, '#c9302c');
    b.box(0, 0.25, 0, 0.52, 0.52, 0.1, '#ffd23b');
    b.box(0, 0.25, 0, 0.1, 0.52, 0.52, '#ffd23b');
    b.box(-0.1, 0.56, 0, 0.16, 0.12, 0.08, '#ffd23b', { rotY: 0.6 });
    b.box(0.1, 0.56, 0, 0.16, 0.12, 0.08, '#ffd23b', { rotY: -0.6 });
    return b.build();
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);

  // Say hello once per festival per world, then open presents you walk up to
  useEffect(() => {
    const k = `festivalHello:${year}`;
    let from = performance.now();
    const id = setInterval(() => {
      const wd = useGame.getState().world;
      if (!wd) return;
      // Not over the top of the tutorial, nor among the messages that come when it ends
      if (inTutorial(wd) || useUI.getState().panel) from = performance.now();
      if (!wd.progress.flags[k] && performance.now() - from > 20000) {
        act((d) => void (d.progress.flags[k] = true));
        useUI.getState().pushToast({ text: `The Winter Festival is here! ${PRESENTS_PER_PLACE} presents are hidden round every city. Walk up to one to open it.`, icon: '🎁', tone: 'gold' });
      }
      const p = rt.vehicle ? rt.vehicle.pos : rt.player;
      spots.forEach((s, i) => {
        if (Math.hypot(p.x - s.x, p.z - s.z) > 1.8 || presentFound(wd, cityId, i)) return;
        act((d, fx) => void openPresent(d, fx, cityId, i, CITY_META[cityId].name));
      });
    }, 250);
    return () => clearInterval(id);
  }, [spots, cityId, year]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    refs.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = 0.15 + Math.sin(t * 2 + i) * 0.12;
      g.rotation.y = t * 0.8 + i;
    });
  });

  return (
    <group>
      {spots.map((s, i) =>
        found[i] ? null : (
          <group key={i} position={[s.x, 0, s.z]}>
            <group ref={(el) => void (refs.current[i] = el)}>
              <mesh geometry={geo} material={M.vc} castShadow />
            </group>
            <mesh position={[0, 1.15, 0]} rotation={[0, 0, Math.PI / 4]} material={sparkMat}>
              <octahedronGeometry args={[0.14]} />
            </mesh>
          </group>
        ),
      )}
    </group>
  );
}
