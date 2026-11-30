'use client';
/**
 * Winter Festival decorations outdoors (rules in src/game/festival.ts): a giant lit Christmas tree
 * by each arrival plaza, coloured string lights swagged between the street lamps (twinkling),
 * wreaths on every building door, snowmen, and presents hidden round the place to find.
 * Everything is placed on free ground worked out from the scene's own colliders and roads.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VoxelBuilder, cylinder, sphere, trs } from '@/engine/voxel';
import { rt } from '@/engine/runtime';
import { useGame, act } from '@/store/game';
import { useSettings } from '@/store/settings';
import { useUI } from '@/store/ui';
import { makeRng } from '@/game/rng';
import { PRESENTS_PER_PLACE, festivalOn, festivalYear, openPresent, presentFound } from '@/game/festival';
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
function freeSpot(build: SceneBuild, x: number, z: number, r: number) {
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
    const colliders: { x: number; z: number; r: number }[] = [];
    // The tree: by the arrival plaza, on the nearest free ground
    const sp = build.spawn;
    const tree = nearestFree(build, sp.x + 14, sp.z - 4, 3.8) ?? nearestFree(build, sp.x - 14, sp.z - 4, 3.8);
    if (tree) {
      xmasTree(b, g, tree.x, tree.z, 1, cityId.length * 7);
      colliders.push({ x: tree.x, z: tree.z, r: 3.4 });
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
      if (!f || snowmen.some((s) => Math.hypot(s.x - f.x, s.z - f.z) < 25) || (tree && Math.hypot(tree.x - f.x, tree.z - f.z) < 8)) continue;
      snowmen.push(f);
    }
    for (const s of snowmen) {
      snowman(b, s.x, s.z, rng.range(0, Math.PI * 2));
      colliders.push({ x: s.x, z: s.z, r: 0.7 });
    }
    return { solid: b.build(), glow: g.build(), colliders };
  }, [build, cityId]);

  // Snowmen and the tree are solid
  useEffect(() => {
    for (const c of deco.colliders) rt.collision.addBox(c.x, c.z, c.r * 2, c.r * 2, 0, 3, 'festival');
  }, [deco]);

  // ── String lights swagged between neighbouring street lamps on the same side of the road ──
  const bulbs = useMemo(() => {
    const out: [number, number, number][] = [];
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
        out.push([a.x + (b.x - a.x) * t, 4.4 - Math.sin(t * Math.PI) * Math.min(0.9, 0.4 + bd * 0.012), a.z + (b.z - a.z) * t]);
      }
    }
    return out;
  }, [build, quality]);
  const bulbRef = useRef<THREE.InstancedMesh>(null);
  const bulbGeo = useMemo(() => new THREE.BoxGeometry(0.17, 0.17, 0.17), []);
  const bulbMat = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), []);
  useEffect(() => {
    const mesh = bulbRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    bulbs.forEach(([x, y, z], i) => {
      m.makeTranslation(x, y, z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(PALETTE[i % 4]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [bulbs]);
  // Twinkle: the colours chase along each string
  const phase = useRef(0);
  const last = useRef(0);
  useFrame((state) => {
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
      <Presents build={build} cityId={cityId} />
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
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < 400 && out.length < PRESENTS_PER_PLACE && cands.length; i++) {
    const [cx, cz] = cands[Math.floor(rng.next() * cands.length)];
    const f = nearestFree(build, cx, cz, 0.6, 6);
    if (!f || out.some((o) => Math.hypot(o.x - f.x, o.z - f.z) < 18)) continue;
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
    const w = useGame.getState().world;
    const k = `festivalHello:${year}`;
    if (w && !w.progress.flags[k]) {
      act((d) => void (d.progress.flags[k] = true));
      useUI.getState().pushToast({ text: `The Winter Festival is here! ${PRESENTS_PER_PLACE} presents are hidden round every city. Walk up to one to open it.`, icon: '🎁', tone: 'gold' });
    }
    const id = setInterval(() => {
      const wd = useGame.getState().world;
      if (!wd) return;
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
