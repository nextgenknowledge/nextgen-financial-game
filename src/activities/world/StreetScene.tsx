'use client';
/**
 * Seed Street, the scene: a model of a San Francisco hillside on a workshop table. Every startup has
 * a lot; its building gains storeys as sales grow, and goes dark when the cash runs out. Drag to
 * turn the model, tap a building to open its file. Rules: src/game/sims/ventureFund.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rt } from '@/engine/runtime';
import { SimFx } from './SimFx';
import { useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { JOB_BY_ID } from '@/game/cityJobs';
import { PITCH_YEARS, type Startup } from '@/game/sims/ventureFund';
import { makeLabel, paint, text } from './labels';
import { Kit, facade, painted, studioLight, walnut } from './deskModels';
import { STREET, STREET_SCENE, choose, endStreet, street, usd } from './streetRun';

const COLS = 4;
const X = [-4.95, -1.65, 1.65, 4.95];
const Z = [2.9, -0.2, -3.3];
/** The hill: rows step up toward the back. */
const Y = [0.35, 0.95, 1.65];
const PAINT = ['#a0707c', '#64879d', '#ad8f47', '#6c8a69', '#a3654a', '#82739a', '#548483', '#a6937a'];
const TONE = ['#dbeaf2', '#f0d3b2', '#d7e3cb', '#edcdc6'];

const lotOf = (s: { rank: { pitches: number } }, id: number): [number, number, number] => {
  const row = Math.floor(id / s.rank.pitches) % PITCH_YEARS;
  const col = id % s.rank.pitches;
  const x = s.rank.pitches === COLS ? X[col] : [-4.3, 0, 4.3][col];
  return [x, Y[row], Z[row]];
};

function buildTable(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.5, fog: false, ...o }));
  const grain = keep(walnut());
  const wood = mat('#b79f8c', 0.45, 0, { map: grain });
  const table = mat('#6b625c', 0.6, 0, { map: grain });
  const grass = mat('#6e8a5a', 0.95);
  const side = mat('#a08a6a', 0.85);
  const road = mat('#4a4e52', 0.95);
  const kerb = mat('#a9a498', 0.9);
  const line = mat('#a39a78', 0.9);
  const water = mat('#3f7186', 0.12, 0.25);
  const red = mat('#b0452f', 0.5, 0.1);
  const trunk = mat('#6a4c34', 0.9);
  const leaf = mat('#4d7348', 0.85);
  const leaf2 = mat('#64864f', 0.85);
  const cream = mat('#a8a08e', 0.8);
  const slate = mat('#555c66', 0.8);
  const steel = mat('#a3a8ab', 0.35, 0.8);
  const dark = mat('#2a2d30', 0.6, 0.2);
  const walls = PAINT.map((c) => mat(c, 0.75));
  const k = new Kit(!fancy);
  // The table and its board
  k.box(table, 0, -0.3, 0, 40, 0.3, 30);
  k.box(wood, 0, -0.02, -1.6, 17.2, 0.32, 14.6, 0.08);
  k.box(water, 0, 0.16, -7.2, 16.6, 0.06, 2.9);
  // Terraces up the hill
  const depth = [3.4, 3, 2.9];
  for (let r = 0; r < 3; r++) {
    k.box(side, 0, Y[r] / 2 + 0.05, Z[r] + 0.05, 16.4, Y[r], depth[r] + 0.2, 0.04);
    k.box(grass, 0, Y[r] + 0.05, Z[r] - 0.2, 16.2, 0.04, depth[r] - 0.5);
    const zz = Z[r] + depth[r] / 2 - 0.45;
    k.box(road, 0, Y[r] + 0.06, zz, 16.3, 0.05, 0.95);
    k.box(kerb, 0, Y[r] + 0.085, zz - 0.56, 16.2, 0.07, 0.18);
    for (let x = -7.6; x < 8; x += 0.8) k.box(line, x, Y[r] + 0.09, zz, 0.34, 0.01, 0.04);
  }
  // Two steep cross streets
  const run = Z[0] - Z[2] + 2.4;
  for (const x of [-7.35, 7.35]) {
    const a = Math.atan2(Y[2] - Y[0], run);
    k.box(road, x, (Y[0] + Y[2]) / 2 + 0.12, (Z[0] + Z[2]) / 2 + 0.2, 1, 0.1, run + 0.9, 0, a);
    for (const d of [-0.09, 0.09]) k.box(steel, x + d, (Y[0] + Y[2]) / 2 + 0.18, (Z[0] + Z[2]) / 2 + 0.2, 0.025, 0.02, run + 0.8, 0, a);
  }
  // Painted houses along the bay behind, standing shoulder to shoulder
  for (let i = 0; i < 19; i++) {
    const x = -8 + i * 0.88;
    const h = 0.75 + ((i * 37) % 5) * 0.09;
    const z = -5.05;
    const y = Y[2] + 0.02;
    const w = walls[(i * 5) % walls.length];
    k.box(w, x, y + h / 2, z, 0.78, h, 0.7);
    k.box(cream, x, y + h * 0.42, z + 0.39, 0.36, h * 0.62, 0.12);
    k.box(slate, x, y + h * 0.45, z + 0.456, 0.22, h * 0.3, 0.01);
    k.put(slate, new THREE.CylinderGeometry(0.01, 0.56, 0.42, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.9), x, y + h + 0.2, z);
    k.box(cream, x, y + h, z + 0.36, 0.82, 0.05, 0.08);
  }
  k.box(side, 0, Y[2] / 2, -5.05, 16.4, Y[2], 1.1);
  // The bridge across the bay, its cables in short straight pieces
  const B = -7.5;
  const deck = 1.25;
  k.box(red, 0, deck, B, 16.6, 0.09, 0.5);
  for (const x of [-3.9, 3.9]) {
    for (const d of [-0.26, 0.26]) k.box(red, x, 1.9, B + d, 0.18, 3.5, 0.12, 0.02);
    for (const y of [2.1, 2.8, 3.5]) k.box(red, x, y, B, 0.14, 0.14, 0.5);
    k.box(cream, x, 0.3, B, 0.6, 0.35, 0.9, 0.05);
  }
  const sag = (x: number) => (Math.abs(x) < 3.9 ? 1.5 + 2.1 * (x / 3.9) ** 2 : 3.6 - ((Math.abs(x) - 3.9) / 4.3) * 2.2);
  for (const d of [-0.26, 0.26])
    for (let x = -8.1; x < 8.1; x += 0.6) {
      const [a, b] = [sag(x), sag(x + 0.6)];
      k.box(red, x + 0.3, (a + b) / 2, B + d, Math.hypot(0.6, b - a) + 0.02, 0.045, 0.045, 0, 0, 0, Math.atan2(b - a, 0.6));
      k.box(red, x + 0.3, (deck + (a + b) / 2) / 2, B + d, 0.018, (a + b) / 2 - deck, 0.018);
    }
  // Street trees and parked cars
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 8; i++) {
      const x = -6.4 + i * 1.83;
      const z = Z[r] + depth[r] / 2 - 1.16;
      if (Math.abs(x) > 6.7) continue;
      k.put(trunk, new THREE.CylinderGeometry(0.025, 0.035, 0.3, 6), x, Y[r] + 0.2, z);
      k.put((i + r) % 2 ? leaf : leaf2, new THREE.IcosahedronGeometry(0.17 + ((i * 7) % 3) * 0.02, fancy ? 2 : 1), x, Y[r] + 0.44, z);
    }
    for (let i = 0; i < 5; i++) {
      const x = -5.6 + i * 2.5 + r * 0.7;
      const z = Z[r] + depth[r] / 2 - 0.76;
      if (x > 6.6) continue;
      k.box(walls[(i * 3 + r) % walls.length], x, Y[r] + 0.155, z, 0.44, 0.1, 0.2, 0.03);
      k.box(dark, x - 0.02, Y[r] + 0.225, z, 0.24, 0.08, 0.17, 0.025);
    }
  }
  // Tools left on the table: rulers, a pot of pencils, a mug
  k.box(line, 10.6, -0.12, 2.5, 0.5, 0.03, 6, 0, 0, 0.12);
  k.put(dark, new THREE.CylinderGeometry(0.55, 0.5, 1.3, 24, 1, true), -11, 0.5, -2);
  for (let i = 0; i < 5; i++) k.put(walls[i], new THREE.CylinderGeometry(0.06, 0.06, 2, 6), -11 + Math.cos(i) * 0.28, 1.15, -2 + Math.sin(i * 2) * 0.28, 0.12 * Math.sin(i), 0, 0.12 * Math.cos(i * 2));
  k.put(cream, new THREE.CylinderGeometry(0.62, 0.55, 1.1, 28), 11, 0.4, -3);
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  // Pieces for the startups' buildings
  const tex = [0, 1, 2].map((i) => keep(facade(i)));
  const shell = keep(new THREE.BoxGeometry(1, 1, 1));
  // A cable car, for life
  const ck = new Kit(!fancy);
  ck.box(walls[4], 0, 0.14, 0, 0.26, 0.16, 0.6, 0.02);
  ck.box(cream, 0, 0.27, 0, 0.22, 0.12, 0.5);
  ck.box(slate, 0, 0.35, 0, 0.3, 0.04, 0.66, 0.015);
  const car = new THREE.Group();
  for (const m of ck.meshes(fancy)) {
    trash.push(m.geometry);
    car.add(m);
  }
  const skyTex = keep(
    painted(1024, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#2c2a2c');
      g.addColorStop(0.36, '#4a413c');
      g.addColorStop(0.5, '#6f5c4b');
      g.addColorStop(1, '#2b2623');
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 256);
      // Tall workshop windows, out of focus, with the evening behind them
      c.filter = 'blur(2px)';
      for (let i = 0; i < 16; i++) {
        const x = 8 + i * 64;
        const w = c.createLinearGradient(0, 84, 0, 146);
        w.addColorStop(0, '#5f7f99');
        w.addColorStop(0.7, '#c99f74');
        w.addColorStop(1, '#dcae78');
        c.fillStyle = w;
        c.fillRect(x, 84, 42, 60);
        c.fillStyle = '#3a322d';
        c.fillRect(x + 19, 84, 4, 60);
        for (const y of [103, 124]) c.fillRect(x, y, 42, 2.5);
      }
    }),
  );
  const sky = keep(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  return { group, car, mat, tex, walls, cream, slate, steel, dark, shell, sky, dispose: () => trash.forEach((t) => t.dispose()) };
}
type Table = ReturnType<typeof buildTable>;

export const storeysFor = (arr: number) => Math.min(20, Math.max(1, Math.round(1 + Math.log2(Math.max(0.4, arr) / 0.4) * 2.3)));

const FLOOR = 0.29;
/** How tall a building's walls are. */
const heightOf = (storeys: number) => storeys * FLOOR + (storeys <= 2 ? 0.78 : 0.45);

/** One building at a given height: a painted house, then a brick office, then a tower. */
function building(t: Table, id: number, storeys: number): { geo: THREE.BufferGeometry; mats: THREE.Material[]; body: THREE.MeshStandardMaterial; h: number } {
  const kind = storeys <= 2 ? 'house' : storeys <= 6 ? 'office' : 'tower';
  const k = new Kit(true);
  const body = new THREE.MeshStandardMaterial({ color: kind === 'house' ? PAINT[id % PAINT.length] : TONE[id % TONE.length], roughness: kind === 'tower' ? 0.3 : 0.8, metalness: kind === 'tower' ? 0.25 : 0, map: kind === 'house' ? null : t.tex[kind === 'tower' ? 0 : 1 + (id % 2)], fog: false });
  const h = storeys * FLOOR + (kind === 'house' ? 0.34 : 0.2);
  const w = kind === 'house' ? 1.05 : 1.5;
  const d = kind === 'house' ? 0.95 : 1.15;
  const wall = (ww: number, hh: number, dd: number, y: number) => {
    const g = new THREE.BoxGeometry(ww, hh, dd);
    const uv = g.getAttribute('uv');
    const n = g.getAttribute('normal');
    for (let i = 0; i < uv.count; i++) {
      const across = Math.abs(n.getX(i)) > 0.5 ? dd : ww;
      uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((across / 0.36) * 1)) * 0.125, uv.getY(i) * Math.max(1, Math.round(hh / FLOOR)) * 0.125);
    }
    k.put(body, g, 0, y + hh / 2, 0);
  };
  if (kind === 'house') {
    wall(w, h, d, 0);
    k.box(t.cream, 0.2, h * 0.45, d / 2 + 0.06, 0.42, h * 0.78, 0.14);
    k.box(t.slate, 0.2, h * 0.5, d / 2 + 0.135, 0.28, h * 0.34, 0.01);
    k.box(t.dark, -0.28, 0.16, d / 2 + 0.006, 0.2, 0.32, 0.02);
    k.box(t.cream, 0, h, d / 2 + 0.02, w + 0.08, 0.06, 0.1);
    k.put(t.slate, new THREE.CylinderGeometry(0.01, 0.8, 0.44, 4, 1).rotateY(Math.PI / 4), 0, h + 0.22, 0);
  } else {
    k.box(t.cream, 0, 0.1, 0, w + 0.14, 0.2, d + 0.14);
    if (kind === 'tower') {
      const low = Math.ceil(storeys * 0.62) * FLOOR;
      wall(w, low, d, 0.2);
      wall(w * 0.74, h - 0.2 - low, d * 0.78, 0.2 + low);
      k.box(t.steel, 0, 0.2 + low, 0, w + 0.05, 0.05, d + 0.05);
      k.box(t.steel, 0, h + 0.02, 0, w * 0.74 + 0.06, 0.07, d * 0.78 + 0.06);
      k.put(t.steel, new THREE.CylinderGeometry(0.012, 0.03, 0.7, 6), 0.2, h + 0.4, 0);
      k.box(t.dark, -0.2, h + 0.13, 0, 0.35, 0.18, 0.3);
    } else {
      wall(w, h - 0.2, d, 0.2);
      k.box(t.cream, 0, h + 0.02, 0, w + 0.1, 0.09, d + 0.1);
      k.box(t.dark, 0.3, h + 0.15, -0.1, 0.4, 0.2, 0.35);
      k.put(t.slate, new THREE.CylinderGeometry(0.13, 0.13, 0.28, 10), -0.4, h + 0.2, 0.1);
    }
    k.box(t.dark, 0, 0.24, d / 2 + 0.075, 0.5, 0.28, 0.03);
  }
  const entries = [...k.parts];
  return { geo: mergeGeometries(entries.map(([, l]) => mergeGeometries(l)!), true)!, mats: entries.map(([m]) => m), body, h: heightOf(storeys) };
}

function drawTag(f: Startup, on: boolean): [string, (x: CanvasRenderingContext2D) => void] {
  const mine = f.paid > 0;
  const gone = f.status === 'dead';
  const sold = f.status === 'sold';
  const sub = f.status === 'pitch' ? (mine ? `In for ${usd(f.paid)}` : 'Pitching') : gone ? 'Out of cash' : sold ? `Sold, ${usd(f.back)} to you` : f.status === 'listed' ? 'On the stock market' : `${usd(f.arr)} sales`;
  return [
    `${f.name}|${sub}|${mine}|${on}`,
    (x) => {
      x.fillStyle = gone ? '#4b4d4f' : on ? '#f6efe0' : 'rgba(28,36,42,0.94)';
      x.fillRect(0, 0, 420, 120);
      x.fillStyle = gone ? '#77797b' : sold ? '#7fbf8f' : mine ? '#e0ac48' : '#6d8794';
      x.fillRect(0, 110, 420, 10);
      const ink = on && !gone ? '#1f282d' : '#f4efe4';
      text(x, f.name, 210, 38, 42, ink, 'center', 800, 396);
      text(x, sub, 210, 82, 34, on && !gone ? '#58636a' : '#c3ccd0', 'center', 600, 396);
    },
  ];
}

function Firm({ t, id }: { t: Table; id: number }) {
  const f = street.run!.firms[id];
  const g = useRef<THREE.Group>(null);
  const tagRef = useRef<THREE.Sprite>(null);
  const [storeys, setStoreys] = useState(() => storeysFor(f.arr));
  const fancy = useSettings((s) => s.quality !== 'low');
  const b = useMemo(() => building(t, id, storeys), [t, id, storeys]);
  const tag = useMemo(() => makeLabel(420, 120), []);
  const st = useRef({ k: 0, h: 0, down: [0, 0] });
  useEffect(
    () => () => {
      b.geo.dispose();
      b.body.dispose();
    },
    [b],
  );
  useEffect(() => () => tag.tex.dispose(), [tag]);
  const at = lotOf(street.run!, id);
  useFrame((_, raw) => {
    const s = street.run;
    const grp = g.current;
    if (!s || !grp) return;
    const dt = Math.min(raw, 0.1);
    const now = s.firms[id];
    const n = storeysFor(now.arr);
    if (n !== storeys) {
      // Grow from the height it had
      st.current.k = (st.current.h || b.h) / heightOf(n);
      setStoreys(n);
    }
    const dead = now.status === 'dead';
    st.current.k += ((dead ? 0.82 : 1) - st.current.k) * Math.min(1, 2.2 * dt);
    st.current.h = b.h * st.current.k;
    grp.scale.set(1, Math.max(0.02, st.current.k), 1);
    grp.rotation.z = dead ? 0.035 : 0;
    b.body.color.set(storeys <= 2 ? PAINT[id % PAINT.length] : TONE[id % TONE.length]).multiplyScalar(dead ? 0.22 : storeys > 2 ? 1.25 : 1);
    if (tagRef.current) {
      tagRef.current.position.y = at[1] + st.current.h + 0.55;
      const passed = now.status === 'passed' || (dead && now.paid === 0);
      tagRef.current.visible = street.ready && (!passed || street.pick === id);
      const [key, draw] = drawTag(now, street.pick === id);
      paint(tag, key, draw);
    }
  });
  return (
    <>
      <group position={[at[0], at[1] + 0.07, at[2] - 0.2]} ref={g}>
        <mesh
          geometry={b.geo}
          material={b.mats}
          castShadow={fancy}
          receiveShadow={fancy}
          onPointerDown={(e) => (st.current.down = [e.clientX, e.clientY])}
          onPointerUp={(e) => {
            if (Math.hypot(e.clientX - st.current.down[0], e.clientY - st.current.down[1]) < 8) {
              e.stopPropagation();
              choose(id);
            }
          }}
        />
      </group>
      <sprite ref={tagRef} position={[at[0], at[1] + 2, at[2]]} scale={[2.1, 0.6, 1]} renderOrder={10}>
        <spriteMaterial map={tag.tex} transparent depthWrite={false} depthTest={false} toneMapped={false} />
      </sprite>
    </>
  );
}

export function StreetScene() {
  const gl = useThree((s) => s.gl);
  const quality = useSettings((s) => s.quality);
  const fancy = quality !== 'low';
  const t = useMemo(() => buildTable(gl, fancy), [gl, fancy]);
  useEffect(() => () => t.dispose(), [t]);
  const [count, setCount] = useState(street.run?.firms.length ?? 0);
  const ring = useRef<THREE.Mesh>(null);
  const car = useRef<THREE.Group>(null);
  const cam = useRef({ t: street.ready ? 9 : 0, yaw: 0, want: 0, x: 0, y: 1, z: -0.6, d: 15.5, drag: null as number | null, idle: 0 });

  useMemo(() => {
    rt.resetScene(STREET_SCENE);
    rt.collision.bounds = { minX: -7, maxX: 7, minZ: -6, maxZ: 8 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: STREET });
    const h = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    const el = gl.domElement;
    const down = (e: PointerEvent) => (cam.current.drag = e.clientX);
    const move = (e: PointerEvent) => {
      const c = cam.current;
      if (c.drag === null) return;
      c.want = THREE.MathUtils.clamp(c.want - (e.clientX - c.drag) * 0.005, -0.85, 0.85);
      c.drag = e.clientX;
    };
    const up = () => (cam.current.drag = null);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      clearTimeout(h);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      rt.frozen = false;
      rt.photo = null;
      setTimeout(() => {
        if (useScene.getState().interior === STREET_SCENE && useUI.getState().screen === 'game') return;
        street.run = null;
        if (useUI.getState().worldActivity?.id === STREET) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, [gl]);

  useFrame((state, raw) => {
    const c = cam.current;
    const s = street.run;
    if (!s) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(STREET)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    if (!useUI.getState().loading.active) c.t += dt;
    if (!street.ready && c.t > (calm ? 0.2 : 2)) {
      street.ready = true;
      if (street.pick === null && s.phase === 'pitch') street.pick = 0;
    }
    if (count !== s.firms.length) setCount(s.firms.length);
    const at = street.pick === null ? null : lotOf(s, street.pick);
    if (ring.current) {
      ring.current.visible = !!at;
      if (at) ring.current.position.set(at[0], at[1] + 0.11, at[2] - 0.2);
      ring.current.rotation.z += dt * 0.5;
    }
    if (car.current) {
      const p = (Math.sin(state.clock.elapsedTime * 0.16) + 1) / 2;
      car.current.position.set(7.35, THREE.MathUtils.lerp(Y[0], Y[2], p) + 0.18, THREE.MathUtils.lerp(Z[0] + 1, Z[2] - 0.6, p));
    }
    // Camera: swoop down to the table, then lean toward whatever is open
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const tall = at ? storeysFor(s.firms[street.pick!].arr) * 0.14 : 0;
    const e = Math.min(1, 2.6 * dt);
    // The card covers the right side, so aim a little to the right of the building
    const side = at && aspect > 1.2 ? 1.9 : 0;
    c.x += ((at ? at[0] * 0.72 + side : 0) - c.x) * e;
    c.y += ((at ? at[1] + 0.5 + tall : 1.1) - c.y) * e;
    c.z += ((at ? at[2] * 0.9 : -1) - c.z) * e;
    c.d += ((at ? 8.6 + tall * 2.4 : 14) * Math.max(1, 1.45 / aspect) - c.d) * e;
    if (c.drag === null && !calm) c.want *= 1 - 0.12 * dt;
    c.yaw += (c.want + (calm ? 0 : Math.sin(state.clock.elapsedTime * 0.13) * 0.07) - c.yaw) * Math.min(1, 7 * dt);
    const out = street.leaving ? Math.min(1, (performance.now() - street.leaving) / 2200) : 0;
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2.3);
    const d = c.d + intro * 12 + out * 9;
    const pitch = 0.5 + intro * 0.35 + out * 0.2;
    rt.photo = {
      pos: [c.x + Math.sin(c.yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(c.yaw) * Math.cos(pitch) * d],
      look: [c.x, c.y, c.z],
    };
    if (street.leaving && performance.now() - street.leaving > (calm ? 600 : 2400)) endStreet();
  });

  return (
    <group>
      <mesh material={t.sky}>
        <sphereGeometry args={[60, 24, 16]} />
      </mesh>
      <primitive object={t.group} />
      <group ref={car} rotation={[0.2, 0, 0]}>
        <primitive object={t.car} />
      </group>
      {street.run && Array.from({ length: Math.min(count, street.run.firms.length) }, (_, i) => <Firm key={i} t={t} id={i} />)}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[1.12, 1.24, 4, 1]} />
        <meshBasicMaterial color="#f0bd55" fog={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <SimFx at={[0, 1.4, 0]} scale={1.9} />
      <directionalLight position={[-9, 13, 8]} color="#ffe3b8" intensity={2.1} castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={1} shadow-camera-far={34} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <hemisphereLight color="#b9cfe0" groundColor="#6b5a48" intensity={0.5} />
    </group>
  );
}
