'use client';
/**
 * The open sea (or sky) between two cities. The city you left sinks behind you on the horizon and
 * the one you're heading for rises ahead; islands, lighthouses, ships, gulls and clouds pass by on
 * the way. The route itself (buoys or rings) is drawn by RouteMarkers.
 *
 * The stretch runs from z = 0 north to z = -length (see voyagePoints in src/game/routes.ts).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Voyage } from '@/store/scene';
import type { LocationId } from '@/game/types';
import { seeded, routeSeed, voyageX } from '@/game/routes';
import { rt } from '@/engine/runtime';
import { VoxelBuilder } from '@/engine/voxel';
import { isPaused, useUI } from '@/store/ui';
import { useSettings } from '@/store/settings';
import { M } from './materials';
import { waterFrag, waterVert } from './Props';
import { Weather } from './Weather';
import { rescue } from '@/ui/travel';

const SKY_W = 620;
const SKY_H = 155;
/** How far out the city skylines sit beyond each end of the stretch. */
const SKY_OFF = 280;

export function VoyageScene({ voyage }: { voyage: Voyage }) {
  const quality = useSettings((s) => s.quality);
  const { length, seed } = voyage;
  const islands = useMemo(() => makeIslands(length, seed), [length, seed]);

  // The world for this crossing: open water everywhere, islands to steer round
  useMemo(() => {
    rt.resetScene('voyage');
    const c = rt.collision;
    c.bounds = { minX: -520, maxX: 520, minZ: -length - 420, maxZ: 420 };
    c.water = [{ minX: -4000, maxX: 4000, minZ: -length - 4000, maxZ: 4000 }];
    for (const k of islands.colliders) c.addBox(k.x, k.z, k.w, k.d, -3, k.h);
    rt.garage = { x: 0, z: 0, rot: Math.PI };
    rt.dock = null;
    rt.airport = null;
  }, [islands, length]);

  useEffect(() => {
    const sp = { x: voyageX(0, seed), z: 0 };
    rt.teleport(sp.x, sp.z, Math.PI);
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 120);
    return () => clearTimeout(t);
  }, [seed]);

  // Never stranded at sea: if the ride is gone (sold from the phone mid-crossing, say), a passing
  // ferry carries you the rest of the way
  const lost = useRef(0);
  useFrame((_, dt) => {
    if (rt.vehicle || useUI.getState().loading.active) {
      lost.current = 0;
      return;
    }
    lost.current += dt;
    if (lost.current < 1.5) return;
    lost.current = -1e9;
    rescue(voyage.to);
  });

  return (
    <group>
      <Ocean />
      <Skyline city={voyage.to} x={voyageX(-length, seed)} z={-length - SKY_OFF} />
      <Skyline city={voyage.from} x={voyageX(0, seed)} z={SKY_OFF} behind />
      <mesh geometry={islands.geo} material={M.vc} castShadow={quality !== 'low'} receiveShadow />
      <Lights spots={islands.lamps} />
      <Ships length={length} seed={seed} />
      <SkyClouds air={voyage.mode === 'air'} count={quality === 'low' ? 12 : 26} />
      {voyage.mode === 'sea' && <Gulls />}
      <Weather cityId={voyage.to} />
    </group>
  );
}

/* ───────── Ocean ───────── */

const OCEAN = 1500;
const SEG = 7.5;

/** One big patch of sea that travels with the camera (snapped to its grid, so the waves don't slide). */
function Ocean() {
  const { scene, camera } = useThree();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: waterVert,
        fragmentShader: waterFrag,
        transparent: true,
        fog: true,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
          uSunCol: { value: new THREE.Color('#fff0d8') },
          uSkyHor: { value: new THREE.Color('#d4e2ee') },
          uSkyTop: { value: new THREE.Color('#5a8fcf') },
          uDeep: { value: new THREE.Color('#0f3450') },
          uShallow: { value: new THREE.Color('#256783') },
          uNight: { value: 0 },
          // Far beyond the patch, so there's no shoreline foam out here
          uRect: { value: new THREE.Vector4(-1e6, -1e6, 1e6, 1e6) },
        },
      }),
    [],
  );
  const geo = useMemo(() => new THREE.PlaneGeometry(OCEAN, OCEAN, OCEAN / SEG, OCEAN / SEG).rotateX(-Math.PI / 2), []);
  const under = useMemo(() => new THREE.PlaneGeometry(OCEAN, OCEAN).rotateX(-Math.PI / 2), []);
  const ref = useRef<THREE.Group>(null);
  const top = useMemo(() => new THREE.Color(), []);
  const night = useMemo(() => new THREE.Color('#0b1130'), []);
  useFrame((state) => {
    const g = ref.current;
    if (g) g.position.set(Math.round(camera.position.x / SEG) * SEG, 0, Math.round(camera.position.z / SEG) * SEG);
    const fog = scene.fog as THREE.Fog | null;
    const n = Math.max(0, Math.min(1, (0.75 - rt.dayLight) / 0.6));
    const u = mat.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uSunDir.value.copy(rt.sunDir);
    u.uSunCol.value.copy(rt.sunColor);
    if (fog) u.uSkyHor.value.copy(fog.color);
    u.uSkyTop.value.copy(top.set('#5a8fcf').lerp(night, n));
    u.uNight.value = n;
    u.uDeep.value.set('#0f3450').multiplyScalar(1 - n * 0.7);
    u.uShallow.value.set('#256783').multiplyScalar(1 - n * 0.7);
  });
  return (
    <group ref={ref}>
      <mesh geometry={geo} material={mat} position={[0, -0.35, 0]} frustumCulled={false} />
      <mesh geometry={under} position={[0, -1.6, 0]} frustumCulled={false}>
        <meshBasicMaterial color="#0c2638" />
      </mesh>
    </group>
  );
}

/* ───────── City skylines on the horizon ───────── */

type Sky = { day: THREE.CanvasTexture; lights: THREE.CanvasTexture };
const skyCache = new Map<LocationId, Sky>();

const LOOKS: Record<LocationId, { min: number; max: number; cols: string[]; back?: string; spread: number }> = {
  'new-york': { min: 26, max: 112, cols: ['#6f7c94', '#7e8aa2', '#5c6780', '#8a8f9c'], spread: 0.8 },
  london: { min: 12, max: 40, cols: ['#8b7f74', '#77706a', '#9a8e80', '#6f7680'], spread: 0.85 },
  'hong-kong': { min: 30, max: 104, cols: ['#7d8aa0', '#6a7890', '#93a0b4', '#5b6478'], back: '#4c6656', spread: 0.75 },
  'san-francisco': { min: 14, max: 66, cols: ['#a79c8e', '#8f97a5', '#c2b6a4', '#77808f'], back: '#6f7f5c', spread: 0.6 },
  singapore: { min: 22, max: 84, cols: ['#8fa3b4', '#a6b4c0', '#6f8496', '#c0c8cf'], spread: 0.7 },
  park: { min: 6, max: 18, cols: ['#b9a58a', '#c97a5a', '#8fa0b8', '#d8c9a8'], back: '#4f7a3e', spread: 0.5 },
};

function hashStr(s: string) {
  return routeSeed(s as LocationId, s as LocationId);
}

/**
 * A pixel-art skyline for each city, with its windows on a second layer that lights up at night.
 * Each city has its own shape: New York's towers, London's low roofs with the wheel and clock
 * tower, Hong Kong's towers in front of the peak, San Francisco's hills and red bridge,
 * Singapore's three towers under one deck, and the park's green island with its Ferris wheel.
 */
function skylineFor(id: LocationId): Sky {
  const hit = skyCache.get(id);
  if (hit) return hit;
  const W = 512;
  const H = 128;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const dc = mk();
  const lc = mk();
  const g = dc.getContext('2d')!;
  const gl = lc.getContext('2d')!;
  const rnd = seeded(hashStr(id));
  const look = LOOKS[id];
  const base = H - 4;
  // Hills or a peak behind the city
  if (look.back) {
    g.fillStyle = look.back;
    g.beginPath();
    g.moveTo(0, base);
    const peak = id === 'hong-kong' ? 30 : id === 'park' ? 96 : 78;
    for (let x = 0; x <= W; x += 8) {
      const t = x / W;
      const hump = id === 'hong-kong' ? Math.exp(-((t - 0.55) ** 2) / 0.05) : id === 'park' ? Math.exp(-((t - 0.5) ** 2) / 0.06) : 0.5 + 0.5 * Math.sin(t * 9 + 1);
      g.lineTo(x, base - (base - peak) * hump - rnd() * 3);
    }
    g.lineTo(W, base);
    g.fill();
  }
  // Buildings, tallest in the middle
  const x0 = Math.round(W * (0.5 - look.spread / 2));
  const x1 = Math.round(W * (0.5 + look.spread / 2));
  for (let x = x0; x < x1; ) {
    const w = 5 + Math.floor(rnd() * (id === 'london' ? 14 : 10));
    const t = (x - x0) / (x1 - x0);
    const bell = 0.35 + 0.65 * Math.exp(-((t - 0.5) ** 2) / 0.07);
    const h = Math.round(look.min + (look.max - look.min) * bell * (0.55 + rnd() * 0.45));
    g.fillStyle = look.cols[Math.floor(rnd() * look.cols.length)];
    g.fillRect(x, base - h, w, h);
    // Rooftops: a spire now and then, or a stepped crown
    if (h > 60 && rnd() < 0.3) g.fillRect(x + Math.floor(w / 2), base - h - 10, 1, 10);
    else if (h > 40 && rnd() < 0.3) g.fillRect(x + 1, base - h - 3, w - 2, 3);
    // Windows
    gl.fillStyle = '#ffd98a';
    for (let y = base - h + 3; y < base - 2; y += 3)
      for (let wx = x + 1; wx < x + w - 1; wx += 2) if (rnd() < 0.3) gl.fillRect(wx, y, 1, 1);
    x += w + (rnd() < 0.25 ? 1 : 0);
  }
  g.strokeStyle = g.fillStyle = '#4a4e58';
  const wheel = (cx: number, r: number, col: string) => {
    g.strokeStyle = col;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, base - r - 6, r, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1;
    for (let a = 0; a < 8; a++) {
      g.beginPath();
      g.moveTo(cx, base - r - 6);
      g.lineTo(cx + Math.cos((a * Math.PI) / 4) * r, base - r - 6 + Math.sin((a * Math.PI) / 4) * r);
      g.stroke();
    }
    g.fillStyle = col;
    g.fillRect(cx - 1, base - r - 6, 2, r + 6);
  };
  if (id === 'london') {
    wheel(Math.round(W * 0.7), 24, '#d8d8dc');
    // Clock tower with a pointed roof, and a dome
    g.fillStyle = '#a08a62';
    g.fillRect(Math.round(W * 0.34), base - 70, 8, 70);
    g.beginPath();
    g.moveTo(W * 0.34 - 1, base - 70);
    g.lineTo(W * 0.34 + 4, base - 84);
    g.lineTo(W * 0.34 + 9, base - 70);
    g.fill();
    gl.fillStyle = '#fff2b0';
    gl.fillRect(Math.round(W * 0.34) + 2, base - 64, 4, 4);
    g.fillStyle = '#8f9398';
    g.beginPath();
    g.arc(W * 0.52, base - 34, 12, Math.PI, 0);
    g.fill();
    g.fillRect(W * 0.52 - 12, base - 34, 24, 34);
  } else if (id === 'san-francisco') {
    // The red bridge off to one side
    g.fillStyle = g.strokeStyle = '#c0442c';
    for (const tx of [40, 132]) g.fillRect(tx, base - 64, 4, 64);
    g.fillRect(0, base - 18, 180, 3);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, base - 40);
    g.quadraticCurveTo(20, base - 30, 42, base - 64);
    g.quadraticCurveTo(88, base - 12, 134, base - 64);
    g.quadraticCurveTo(160, base - 30, 180, base - 30);
    g.stroke();
    // A pointed tower among the others
    g.fillStyle = '#d8d0c0';
    g.beginPath();
    g.moveTo(W * 0.56, base);
    g.lineTo(W * 0.56 + 7, base - 92);
    g.lineTo(W * 0.56 + 14, base);
    g.fill();
  } else if (id === 'singapore') {
    // Three towers joined by a long deck on top
    g.fillStyle = '#c8ced4';
    for (const k of [0, 1, 2]) g.fillRect(Math.round(W * 0.62) + k * 14, base - 74, 9, 74);
    g.fillRect(Math.round(W * 0.62) - 6, base - 80, 52, 5);
    wheel(Math.round(W * 0.3), 18, '#d8dde2');
  } else if (id === 'park') {
    // Trees on the island and the Ferris wheel
    g.fillStyle = '#3d6a32';
    for (let x = W * 0.28; x < W * 0.72; x += 6 + rnd() * 6) g.fillRect(x, base - 8 - rnd() * 6, 5, 8);
    wheel(Math.round(W * 0.42), 14, '#f4f6fa');
  } else if (id === 'new-york') {
    // A stepped tower with a needle
    g.fillStyle = '#9aa2b0';
    const sx = Math.round(W * 0.5);
    g.fillRect(sx, base - 104, 16, 104);
    g.fillRect(sx + 3, base - 114, 10, 10);
    g.fillRect(sx + 6, base - 124, 4, 10);
    g.fillRect(sx + 7, base - 128, 1, 6);
  }
  // Shoreline
  g.fillStyle = id === 'park' ? '#d9c58e' : '#3a3f48';
  g.fillRect(x0 - 20, base, x1 - x0 + 40, 4);
  const tex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const sky = { day: tex(dc), lights: tex(lc) };
  skyCache.set(id, sky);
  return sky;
}

/**
 * A city on the horizon. It is drawn no further than the camera can see, scaled so it looks as big
 * as it would from where you really are, and hazier the further off it is.
 */
function Skyline({ city, x, z, behind }: { city: LocationId; x: number; z: number; behind?: boolean }) {
  const sky = useMemo(() => skylineFor(city), [city]);
  const geo = useMemo(() => new THREE.PlaneGeometry(SKY_W, SKY_H).translate(0, SKY_H / 2 - 1, 0), []);
  const day = useMemo(() => new THREE.MeshBasicMaterial({ map: sky.day, transparent: true, fog: false, depthWrite: false }), [sky]);
  const lit = useMemo(() => new THREE.MeshBasicMaterial({ map: sky.lights, transparent: true, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [sky]);
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const p = rt.player;
    const real = Math.max(1, Math.hypot(x - p.x, z - p.z));
    const vis = Math.min(real, 640);
    const s = vis / real;
    g.position.set(p.x + (x - p.x) * s, 0, p.z + (z - p.z) * s);
    g.scale.setScalar(s);
    const haze = Math.max(0, Math.min(1, 1 - (real - 350) / 1900));
    const tint = 0.42 + 0.58 * rt.dayLight;
    day.color.setRGB(tint, tint, tint * 1.03);
    day.opacity = 0.3 + 0.7 * haze;
    lit.opacity = Math.max(0, Math.min(1, (0.72 - rt.dayLight) / 0.45)) * (0.4 + 0.6 * haze);
  });
  return (
    <group ref={ref} rotation={[0, behind ? Math.PI : 0, 0]}>
      <mesh geometry={geo} material={day} renderOrder={-0.4} frustumCulled={false} />
      <mesh geometry={geo} material={lit} renderOrder={-0.3} frustumCulled={false} />
    </group>
  );
}

/* ───────── Islands and lighthouses ───────── */

function makeIslands(length: number, seed: number) {
  const rnd = seeded(seed ^ 0x5eed);
  const b = new VoxelBuilder();
  const colliders: { x: number; z: number; w: number; d: number; h: number }[] = [];
  const lamps: [number, number, number][] = [];
  const lighthouse = (x: number, z: number, y0: number) => {
    for (let k = 0; k < 6; k++) b.block(x, y0 + k * 2.4, z, 2.6 - k * 0.12, 2.4, 2.6 - k * 0.12, k % 2 ? '#c8402c' : '#f2efe8', { tex: 'stucco' });
    b.block(x, y0 + 14.4, z, 2.2, 1.6, 2.2, '#2a2f38', { tex: 'metal' });
    b.block(x, y0 + 16, z, 2.6, 0.8, 2.6, '#c8402c', { tex: 'metal' });
    lamps.push([x, y0 + 15.2, z]);
  };
  const count = Math.round(length / 105);
  for (let i = 0; i < count; i++) {
    const z = -90 - ((i + rnd()) * (length - 60)) / count;
    const side = rnd() < 0.5 ? -1 : 1;
    const x = voyageX(z, seed) + side * (78 + rnd() * 230);
    const r = 9 + rnd() * 24;
    // Sandy shore, rocky shoulders and a grassy top
    b.block(x, -2, z, r * 2, 2.6, r * 1.6, '#d6c38f', { tex: 'path' });
    let h = 0.6;
    const tiers = 1 + Math.floor(rnd() * 3);
    for (let t = 0; t < tiers; t++) {
      const k = 1 - (t + 1) * 0.22;
      const th = 2 + rnd() * 5;
      const ox = (rnd() - 0.5) * r * 0.4;
      const oz = (rnd() - 0.5) * r * 0.4;
      b.block(x + ox, h, z + oz, r * 2 * k, th, r * 1.6 * k, t === tiers - 1 ? '#5a7f42' : '#7f7a70', { tex: t === tiers - 1 ? 'grass' : 'stone', topTex: t === tiers - 1 ? 'grass' : 'stone' });
      h += th;
    }
    // A few trees on top
    const trees = Math.floor(r / 6);
    for (let k = 0; k < trees; k++) {
      const tx = x + (rnd() - 0.5) * r * 0.9;
      const tz = z + (rnd() - 0.5) * r * 0.7;
      b.block(tx, h, tz, 0.6, 2.4, 0.6, '#6b4a30', { tex: 'bark' });
      b.block(tx, h + 2.2, tz, 3, 2.4, 3, '#3f6b33', { tex: 'leaves' });
    }
    if (rnd() < 0.3) lighthouse(x + r * 0.5, z, h);
    colliders.push({ x, z, w: r * 2, d: r * 1.6, h: h + 3 });
  }
  // Lighthouses on breakwaters at both ends: the harbour you left and the one you're making for
  for (const [z, s] of [
    [-30, 1],
    [-length + 40, -1],
  ] as const) {
    const cx = voyageX(z, seed);
    for (const side of [-1, 1]) {
      const x = cx + side * 34;
      b.block(x, -2, z, 8, 3, 18, '#8a8a86', { tex: 'concrete' });
      lighthouse(x, z + s * 4, 1);
      colliders.push({ x, z, w: 8, d: 18, h: 18 });
    }
  }
  return { geo: b.build(), colliders, lamps };
}

/** Lighthouse lamps: a glow that's strong at night and a gentle sweep of light. */
function Lights({ spots }: { spots: [number, number, number][] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.BoxGeometry(1.4, 1.2, 1.4), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff2b0', toneMapped: false }), []);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const m4 = new THREE.Matrix4();
    spots.forEach((p, i) => m.setMatrixAt(i, m4.makeTranslation(p[0], p[1], p[2])));
    m.instanceMatrix.needsUpdate = true;
  }, [spots]);
  useFrame((state) => {
    const on = Math.sin(state.clock.elapsedTime * 2.2) > -0.2;
    mat.color.set(on ? '#fff2b0' : '#8a8060');
  });
  if (!spots.length) return null;
  return <instancedMesh ref={ref} args={[geo, mat, spots.length]} />;
}

/* ───────── Ships ───────── */

function cargoShip() {
  const b = new VoxelBuilder();
  b.block(0, -1.4, 0, 8, 3.6, 34, '#7a2a22', { tex: 'metal' });
  b.block(0, 2.1, 0, 8.2, 0.4, 34.2, '#2a2f38', { tex: 'metal' });
  const cols = ['#2f6bdb', '#d8402c', '#e0a52a', '#3c8f5a', '#e4e6ea'];
  let k = 0;
  for (let z = -12; z <= 6; z += 6.2)
    for (const x of [-2.2, 0, 2.2])
      for (let y = 0; y < 2; y++) b.block(x, 2.5 + y * 2.3, z, 2.1, 2.2, 6, cols[k++ % cols.length], { tex: 'metal' });
  b.block(0, 2.5, 13, 7, 6, 5, '#f2f0ea', { tex: 'concrete' });
  b.block(0, 8.5, 13, 7.4, 0.6, 5.4, '#2a2f38', { tex: 'metal' });
  b.block(0, 9.1, 14, 1.2, 3, 1.2, '#d8402c', { tex: 'metal' });
  return b.build();
}

function sailboat() {
  const b = new VoxelBuilder();
  b.block(0, -0.6, 0, 2.4, 1.2, 7, '#f4f6fa', { tex: 'wood' });
  b.block(0, 0.6, 0.8, 1.6, 0.8, 2.4, '#d9dde6', { tex: 'wood' });
  b.block(0, 0.6, -0.6, 0.16, 8, 0.16, '#8a6a42', { tex: 'wood' });
  b.box(0, 4.6, 0.6, 0.08, 6.2, 3.2, '#ffffff');
  return b.build();
}

function Ships({ length, seed }: { length: number; seed: number }) {
  const ships = useMemo(() => {
    const rnd = seeded(seed ^ 0xb0a7);
    return Array.from({ length: 7 }, (_, i) => ({
      big: i < 3,
      z: -rnd() * length,
      off: (rnd() < 0.5 ? -1 : 1) * (i < 3 ? 120 + rnd() * 220 : 40 + rnd() * 160),
      v: (rnd() < 0.5 ? -1 : 1) * (i < 3 ? 3 + rnd() * 2 : 2 + rnd() * 3),
      ph: rnd() * 6,
    }));
  }, [length, seed]);
  const big = useMemo(cargoShip, []);
  const small = useMemo(sailboat, []);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state, raw) => {
    const dt = isPaused() ? 0 : Math.min(raw, 0.05);
    const pz = rt.player.z;
    ships.forEach((s, i) => {
      s.z += s.v * dt;
      // Keep them around you: ones left far behind come round again ahead
      if (s.z < pz - 750) s.z += 1500;
      if (s.z > pz + 750) s.z -= 1500;
      const m = refs.current[i];
      if (!m) return;
      const t = state.clock.elapsedTime;
      m.position.set(voyageX(s.z, seed) + s.off, Math.sin(t * 1.2 + s.ph) * (s.big ? 0.08 : 0.15), s.z);
      m.rotation.set(Math.sin(t * 0.9 + s.ph) * 0.02, s.v < 0 ? Math.PI : 0, Math.sin(t + s.ph) * (s.big ? 0.015 : 0.05));
    });
  });
  return (
    <>
      {ships.map((s, i) => (
        <mesh key={i} ref={(m) => void (refs.current[i] = m)} geometry={s.big ? big : small} material={M.vc} castShadow />
      ))}
    </>
  );
}

/* ───────── Sky life ───────── */

/** Chunky voxel clouds around you. In the air they sit at flying height, so you pass through them. */
function SkyClouds({ air, count }: { air: boolean; count: number }) {
  const geo = useMemo(() => {
    const b = new VoxelBuilder();
    b.box(0, 0, 0, 22, 7, 14, '#ffffff', { ao: false });
    b.box(7, 3, 2, 14, 6, 10, '#ffffff', { ao: false });
    b.box(-8, 2, -1, 12, 5, 9, '#ffffff', { ao: false });
    b.box(2, 5, -2, 10, 4, 8, '#ffffff', { ao: false });
    b.box(0, -3.2, 0, 20, 1, 12, '#dfe6ee', { ao: false });
    return b.build();
  }, []);
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.93 }), []);
  const data = useMemo(() => {
    const rnd = seeded(77);
    return Array.from({ length: count }, () => ({ x: (rnd() - 0.5) * 1200, z: (rnd() - 0.5) * 1200, y: air ? 30 + rnd() * 70 : 95 + rnd() * 55, s: 0.8 + rnd() * 1.6, r: rnd() * 3 }));
  }, [air, count]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const p = rt.player;
    const day = 0.4 + rt.dayLight * 0.6;
    mat.color.setRGB(day, day, day * 1.03);
    data.forEach((c, i) => {
      if (c.x - p.x > 600) c.x -= 1200;
      if (p.x - c.x > 600) c.x += 1200;
      if (c.z - p.z > 600) c.z -= 1200;
      if (p.z - c.z > 600) c.z += 1200;
      mesh.setMatrixAt(i, m4.compose(pos.set(c.x, c.y, c.z), q.setFromAxisAngle(up, c.r), sc.set(c.s, c.s * 0.8, c.s)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} />;
}

/** Gulls wheeling over the boat. */
function Gulls() {
  const geo = useMemo(() => {
    const b = new VoxelBuilder();
    b.box(0, 0, 0, 0.3, 0.25, 0.8, '#f4f6fa');
    b.box(0.55, 0.06, 0, 0.9, 0.06, 0.34, '#e6e9ee');
    b.box(-0.55, 0.06, 0, 0.9, 0.06, 0.34, '#e6e9ee');
    b.box(1.05, 0.06, 0, 0.2, 0.06, 0.3, '#3a3f4a');
    b.box(-1.05, 0.06, 0, 0.2, 0.06, 0.3, '#3a3f4a');
    b.box(0, 0.02, 0.48, 0.12, 0.1, 0.2, '#e0a52a');
    return b.build();
  }, []);
  const data = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ r: 9 + i * 2.5, y: 11 + (i % 3) * 3, a: i * 0.9, v: (0.35 + (i % 4) * 0.08) * (i % 2 ? 1 : -1), i })), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  useFrame((state, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    const p = rt.player;
    for (const g of data) {
      g.a += g.v * dt;
      const flap = 1 + Math.sin(state.clock.elapsedTime * 8 + g.i) * 0.3;
      e.set(0, -g.a + (g.v > 0 ? 0 : Math.PI), Math.sign(g.v) * 0.25);
      mesh.setMatrixAt(g.i, m4.compose(pos.set(p.x + Math.cos(g.a) * g.r, g.y + Math.sin(g.a * 2) * 0.8, p.z + Math.sin(g.a) * g.r), q.setFromEuler(e), sc.set(flap, 1, 1)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, M.vc, data.length]} frustumCulled={false} />;
}
