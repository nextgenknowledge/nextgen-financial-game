'use client';
/**
 * Policy Band, the scene: your dollar is a balloon crossing the bay between two strings of lanterns,
 * the top and bottom of the band. The sacks round its basket are your reserves: drop some and it rises,
 * take some on and it sinks. Arrows in the air are what the market is doing to it. On Entry, news
 * that passes is a bank of cloud with a far side and news that stays is a front with none. Speculators are kites on ropes.
 * The balloon stays put and the world slides by, so x is time and the band's bend is the path you chose.
 * Rules: policyBand.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import npcs from '@/data/npcs.json';
import type { AvatarConfig } from '@/game/types';
import { rt } from '@/engine/runtime';
import { makeRng } from '@/game/rng';
import { isPaused, useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { JOB_BY_ID } from '@/game/cityJobs';
import type { AnimState } from '@/world/Avatar';
import { LitePerson } from '@/world/LitePerson';
import { BAND_H, RISE, attacked, pressure, stepBand, year, type Band } from '@/game/sims/policyBand';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, facade, painted, studioLight, swells } from './deskModels';
import { BAND, BAND_SCENE, band, endBand, onBand } from './bandRun';

/** Ground covered in a second. */
const V = 2.7;
const LOOP = 150;
const BACK = 3.2;
const AHEAD = 7;
const N = 46;

/** Height of the middle of the band, `s` seconds from now, measured from where it is now. */
function bend(d: Band, s: number) {
  if (s >= 0) return RISE[d.path] * s;
  const t = d.t + s;
  if (t <= 0) return 0.55 * t - d.rise;
  const k = t * 4;
  const i = Math.floor(k);
  const a = d.trail[i] ?? d.rise;
  const b = d.trail[i + 1] ?? d.rise;
  return a + (b - a) * (k - i) - d.rise;
}

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.35, fog: false, ...o }));
  const r = makeRng(12);
  const skyTex = keep(
    painted(1024, 512, (c, q) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#4c86b8');
      g.addColorStop(0.5, '#9cc3d6');
      g.addColorStop(0.78, '#f0dfc0');
      g.addColorStop(1, '#f3cfa2');
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 26; i++) {
        const x = q.next() * 1024;
        const y = q.range(120, 390);
        for (let k = 0; k < 7; k++) {
          c.fillStyle = `rgba(255,250,240,${q.range(0.08, 0.22)})`;
          c.beginPath();
          c.ellipse(x + q.range(-60, 60), y + q.range(-6, 6), q.range(26, 70), q.range(5, 13), 0, 0, 7);
          c.fill();
        }
      }
    }),
  );
  const walls = [0, 1, 2].map((k) => mat('#e6e2da', 0.6, 0.05, { map: keep(facade(k)) }));
  const land = mat('#5d7d4c', 0.95);
  const quay = mat('#b9ad98', 0.9);
  const leaf = mat('#3f6b3a', 0.9);
  const trunk = mat('#6d4a63', 0.7);
  const canopy = mat('#a34f86', 0.75);
  const glass = mat('#7fa9b0', 0.35, 0.2);
  const white = mat('#c4c0b4', 0.7);
  const hull = mat('#9c3b2c', 0.7);
  const boxes = ['#c9782f', '#3d6f94', '#4d8059', '#b5a03e'].map((c) => mat(c, 0.75));
  const pastel = ['#d9a08a', '#8fb7ad', '#dcc88b', '#a9a5c7'].map((c) => mat(c, 0.85));
  const tile = mat('#8a4a34', 0.85);
  const k = new Kit(!fancy);
  // The shore, from the water's edge to the towers. Heights are measured from the sea
  k.box(quay, 0, 0.25, -26, LOOP, 1.1, 5);
  k.box(land, 0, 0.45, -48, LOOP, 1.3, 40);
  for (let i = 0; i < 30; i++) {
    const w = r.range(3.4, 5.6);
    const h = r.range(9, 25) * (Math.abs(i - 15) < 7 ? 1.25 : 0.8);
    k.box(walls[r.int(0, 2)], -LOOP / 2 + 3 + i * 5, h / 2 + 1, r.range(-60, -46), w, h, w);
  }
  for (let i = 0; i < 22; i++) {
    const x = -LOOP / 2 + 4 + i * 2.5;
    k.box(pastel[i % 4], x, 2.4, -34, 2.4, 3.2, 3);
    k.box(tile, x, 4.15, -34, 2.5, 0.35, 3.3);
  }
  // A garden of great steel trees, two glasshouses and a wheel
  for (let i = 0; i < 9; i++) {
    const x = 8 + (i % 5) * 4.4 + r.range(-1, 1);
    const h = r.range(5.5, 10);
    const z = -30 - (i > 4 ? 5 : 0) - r.range(0, 2);
    k.put(trunk, new THREE.CylinderGeometry(0.45, 0.75, h, 10), x, h / 2 + 1, z);
    k.put(canopy, new THREE.CylinderGeometry(2.3, 0.5, 2, fancy ? 18 : 10, 1, true), x, h + 1.4, z);
    k.put(leaf, new THREE.CylinderGeometry(2.1, 2.3, 0.25, fancy ? 18 : 10), x, h + 2.4, z);
  }
  for (const [x, s] of [[34, 5], [44, 4]]) k.put(glass, new THREE.SphereGeometry(s, fancy ? 20 : 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), x, 0.9, -34);
  k.put(white, new THREE.TorusGeometry(7, 0.22, 8, fancy ? 48 : 28), 60, 9.4, -36);
  for (let i = 0; i < 8; i++) k.box(white, 60, 9.4, -36, 13.8, 0.08, 0.08, 0, 0, 0, (i * Math.PI) / 8);
  for (let i = 0; i < 20; i++) k.box(glass, 60 + Math.cos((i / 20) * Math.PI * 2) * 7.4, 9.4 + Math.sin((i / 20) * Math.PI * 2) * 7.4, -36, 0.7, 0.7, 0.7);
  for (const s of [-1, 1]) k.box(white, 60 + s * 2.4, 5, -36, 0.35, 9.8, 0.35, 0, 0, 0, s * 0.5);
  for (let i = 0; i < 34; i++) k.put(leaf, new THREE.SphereGeometry(r.range(0.7, 1.5), 8, 6), r.range(-LOOP / 2, LOOP / 2), 1.6, r.range(-29, -27));
  // Ships at anchor
  for (const [x, z] of [[-58, -15], [-24, -19], [16, -14], [50, -18]]) {
    k.box(hull, x, 0.6, z, 9, 1.5, 2);
    k.box(white, x - 3.4, 2.3, z, 1.5, 2.1, 1.7);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 1 + ((a * 3 + x) & 1); b++) k.box(boxes[(a + b + (x & 3)) % 4], x - 1.6 + a * 1.2, 1.8 + b * 0.9, z, 1.12, 0.86, 1.6);
  }
  const city = new THREE.Group();
  for (const m of k.meshes(false)) {
    trash.push(m.geometry);
    city.add(m);
  }
  const wave = keep(swells());
  wave.repeat.set(50, 22);
  const sea = mat('#2f7387', 0.35, 0.1, { bumpMap: wave, bumpScale: 1.2 });
  // The balloon: bold panels, a rope skirt and a wicker basket
  const cloth = keep(
    painted(1024, 512, (c) => {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 2 ? '#d6cab0' : '#b52f26';
        c.fillRect(i * 64, 0, 65, 512);
        c.fillStyle = 'rgba(0,0,0,0.12)';
        c.fillRect(i * 64, 0, 3, 512);
      }
      c.fillStyle = '#e3ab35';
      c.fillRect(0, 372, 1024, 26);
      for (const x of [256, 768]) {
        c.fillStyle = '#ddd1b8';
        c.beginPath();
        c.ellipse(x, 236, 120, 108, 0, 0, 7);
        c.fill();
        c.fillStyle = '#8f1f19';
        c.font = '900 150px Nunito, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('S$', x, 244);
      }
    }),
  );
  const pts = [[0.001, 1.98], [0.35, 1.94], [0.7, 1.76], [0.94, 1.42], [1, 1.05], [0.92, 0.66], [0.68, 0.25], [0.42, -0.08], [0.3, -0.2]].map(([a, b]) => new THREE.Vector2(a, b)).reverse();
  const bag = keep(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(26), fancy ? 40 : 22));
  const bk = new Kit(!fancy);
  const wicker = mat('#a5713a', 0.9);
  const rope = mat('#5d4a30', 0.9);
  bk.box(wicker, 0, -0.86, 0, 0.62, 0.42, 0.5, 0.04);
  bk.box(rope, 0, -0.65, 0, 0.68, 0.06, 0.56, 0.02);
  for (const x of [-1, 1]) for (const z of [-1, 1]) bk.box(rope, x * 0.27, -0.42, z * 0.2, 0.022, 0.5, 0.022);
  const basket = new THREE.Group();
  for (const m of bk.meshes(false)) {
    trash.push(m.geometry);
    basket.add(m);
  }
  const strip = () => {
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    const ix: number[] = [];
    for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(ix);
    return g;
  };
  const arrow = new THREE.Shape();
  for (const [i, [x, y]] of [[0, 0.5], [0.3, 0.12], [0.11, 0.12], [0.11, -0.5], [-0.11, -0.5], [-0.11, 0.12], [-0.3, 0.12]].entries()) if (i) arrow.lineTo(x, y); else arrow.moveTo(x, y);
  const flat = (color: string, o: Partial<THREE.MeshBasicMaterialParameters> = {}) => keep(new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide, ...o }));
  return {
    city,
    wave,
    sea,
    basket,
    bag,
    sky: keep(new THREE.MeshBasicMaterial({ map: skyTex, fog: false })),
    cloth: mat('#ffffff', 0.6, 0, { map: cloth }),
    fill: strip(),
    top: strip(),
    bottom: strip(),
    fillMat: flat('#fff3c4', { transparent: true, opacity: 0.2, depthWrite: false }),
    lineMats: [flat('#7a4a1c'), flat('#7a4a1c')],
    lamp: keep(new THREE.SphereGeometry(0.115, 10, 8)),
    lampMat: flat('#ffffff'),
    arrow: keep(new THREE.ShapeGeometry(arrow)),
    arrowMats: [flat('#1f5fae', { transparent: true, opacity: 0.85, depthWrite: false }), flat('#e06018', { transparent: true, opacity: 0.85, depthWrite: false })],
    sack: keep(new THREE.SphereGeometry(0.105, 10, 8)),
    sackMat: mat('#e8b437', 0.45, 0.35, { emissive: new THREE.Color('#7a4d00'), emissiveIntensity: 0.25 }),
    puff: keep(new THREE.IcosahedronGeometry(1, fancy ? 2 : 1)),
    puffMat: mat('#ffffff', 1, 0, { transparent: true, opacity: 0.88 }),
    frontMat: flat('#ffffff', { transparent: true, opacity: 0.32, depthWrite: false }),
    kite: keep(new THREE.ConeGeometry(0.34, 0.5, 4)),
    kiteMat: mat('#26222c', 0.7),
    rope: keep(new THREE.BoxGeometry(0.025, 1, 0.025)),
    ropeMat: flat('#26222c'),
    dispose: () => trash.forEach((t) => t.dispose()),
  };
}
type Sky = ReturnType<typeof build>;

const HIDE = 0.0001;
const OK = new THREE.Color('#ffd257');
const HOT = new THREE.Color('#ff3a20');
const WARM = new THREE.Color('#ffb27a');
const COLD = new THREE.Color('#a3b6cf');
const MILD = new THREE.Color('#ffffff');

/** The lanterns, the band between them, and where the edges are close. */
function Lanterns({ s }: { s: Sky }) {
  const lamps = useRef<THREE.InstancedMesh>(null);
  const tags = useRef<THREE.Group>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const c = useMemo(() => new THREE.Color(), []);
  const labels = useMemo(
    () =>
      ['TOP OF THE BAND', 'BOTTOM OF THE BAND'].map((t) => {
        const l = makeLabel(448, 72);
        paint(l, t, (x) => {
          x.fillStyle = '#2d2118';
          x.fillRect(0, 0, 448, 72);
          text(x, t, 224, 39, 38, '#ffdf94', 'center', 800, 420);
        });
        return l;
      }),
    [],
  );
  useEffect(() => () => labels.forEach((l) => l.tex.dispose()), [labels]);
  useFrame((st) => {
    const d = band.run;
    if (!d || !lamps.current) return;
    const put = (g: THREE.BufferGeometry, a: number, b: number) => {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < N; i++) {
        const q = -BACK + ((BACK + AHEAD) * i) / (N - 1);
        const y = bend(d, q);
        p.setXYZ(i * 2, q * V, y + a, 0);
        p.setXYZ(i * 2 + 1, q * V, y + b, 0);
      }
      p.needsUpdate = true;
    };
    put(s.fill, BAND_H, -BAND_H);
    put(s.top, BAND_H + 0.04, BAND_H - 0.04);
    put(s.bottom, -BAND_H + 0.04, -BAND_H - 0.04);
    const step = 0.4;
    const first = Math.ceil((d.t - BACK) / step) * step;
    const pulse = 0.5 + 0.5 * Math.sin(st.clock.elapsedTime * 9);
    for (let i = 0; i < 52; i++) {
      const side = i % 2 ? -1 : 1;
      const q = first + Math.floor(i / 2) * step - d.t;
      const near = Math.max(0, Math.min(1, (d.x * side - 0.55) / 0.4));
      o.position.set(q * V, bend(d, q) + side * BAND_H - 0.14, 0);
      o.scale.setScalar(q > AHEAD ? HIDE : 1 + near * pulse * 0.7);
      o.updateMatrix();
      lamps.current.setMatrixAt(i, o.matrix);
      lamps.current.setColorAt(i, c.copy(OK).lerp(HOT, near));
    }
    lamps.current.instanceMatrix.needsUpdate = true;
    if (lamps.current.instanceColor) lamps.current.instanceColor.needsUpdate = true;
    if (tags.current) tags.current.children.forEach((g, i) => g.position.set(-1.35 * V, bend(d, -1.35) + (i ? -1 : 1) * (BAND_H + 0.42), 0.1));
  });
  return (
    <group>
      <mesh geometry={s.fill} material={s.fillMat} position={[0, 0, -0.5]} frustumCulled={false} renderOrder={1} />
      <mesh geometry={s.top} material={s.lineMats[0]} frustumCulled={false} />
      <mesh geometry={s.bottom} material={s.lineMats[1]} frustumCulled={false} />
      <instancedMesh ref={lamps} args={[s.lamp, s.lampMat, 52]} frustumCulled={false} />
      <group ref={tags}>
        {labels.map((l, i) => (
          <sprite key={i} scale={[1.9, 0.305, 1]}>
            <spriteMaterial map={l.tex} depthWrite={false} toneMapped={false} />
          </sprite>
        ))}
      </group>
    </group>
  );
}

/** What is coming: cloud banks with a far side for news that passes, a front for news that stays. */
function Weather({ s }: { s: Sky }) {
  const low = useSettings((q) => q.quality === 'low');
  const per = low ? 9 : 18;
  const puffs = useRef<THREE.InstancedMesh>(null);
  const fronts = useRef<(THREE.Mesh | null)[]>([]);
  const signs = useRef<(THREE.Sprite | null)[]>([]);
  const arrows = useRef<(THREE.InstancedMesh | null)[]>([]);
  const o = useMemo(() => new THREE.Object3D(), []);
  const c = useMemo(() => new THREE.Color(), []);
  const rnd = useMemo(() => {
    const r = makeRng(5);
    return Array.from({ length: per * 6 }, () => [r.next(), r.next(), r.next(), r.next()]);
  }, [per]);
  const labels = useMemo(() => Array.from({ length: 6 }, () => makeLabel(448, 112)), []);
  const flow = useRef(0);
  useEffect(() => () => labels.forEach((l) => l.tex.dispose()), [labels]);
  useFrame((st, raw) => {
    const d = band.run;
    const m = puffs.current;
    if (!d || !m) return;
    const news = year(d).news;
    for (let e = 0; e < 6; e++) {
      const n = news[e];
      const a = n ? (n.from - d.t) * V : 99;
      // On Advanced both kinds look alike: which it is has to come from the headline
      const wall = d.entry && n?.kind === 'last';
      const b = n ? ((n.kind === 'last' && !wall ? n.from + 4.4 : n.to) - d.t) * V : 99;
      const shown = !!n && d.phase !== 'done' && a < AHEAD * V + 2 && b > -BACK * V - 5;
      for (let i = 0; i < per; i++) {
        const [p, q, z, k] = rnd[e * per + i];
        const x = a + p * (b - a);
        const on = shown && !wall;
        o.position.set(x, bend(d, x / V) + (q - 0.5) * 5.4, -1.7 - z * 1.8);
        o.scale.setScalar(on ? 0.45 + k * 0.6 : HIDE);
        o.scale.y *= 0.62;
        o.updateMatrix();
        m.setMatrixAt(e * per + i, o.matrix);
        if (n) m.setColorAt(e * per + i, c.set(n.kind === 'attack' ? '#574f63' : n.way > 0 ? '#ffd9b0' : '#b9cee6'));
      }
      const f = fronts.current[e];
      if (f) {
        f.visible = shown && wall && d.phase !== 'ready';
        // Runs on past the edge of the view: no far side
        f.position.set(a + 30, 0, -3.8);
        (f.material as THREE.MeshBasicMaterial).color.set(n?.way > 0 ? '#f08a3c' : '#4a78b8');
      }
      const g = signs.current[e];
      if (g) {
        g.visible = shown && a > -BACK * V;
        g.position.set(a + 1.3, bend(d, a / V) + BAND_H + 1, 0.2);
        const t = !n ? '' : n.kind === 'attack' ? 'ATTACK' : d.entry ? (n.kind === 'last' ? 'HERE TO STAY' : 'GUST') : 'NEWS';
        if (t)
          paint(labels[e], t + n.way, (x) => {
            x.fillStyle = n.kind === 'attack' ? '#26222c' : n.way > 0 ? '#c9520f' : '#1f5fae';
            x.fillRect(0, 0, 448, 112);
            text(x, t, 224, 60, 58, '#ffffff', 'center', 900, 420);
          });
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // Arrows: the way the market is pushing, more of them and faster when it is strong
    const f = d.phase === 'fly' ? pressure(d) : 0;
    const force = Math.min(1, Math.max(0, Math.abs(f) - 0.05) / 0.24);
    if (!isPaused()) flow.current += Math.min(raw, 0.1) * (0.4 + force * 0.7);
    [-1, 1].forEach((w, side) => {
      const im = arrows.current[side];
      if (!im) return;
      im.visible = Math.sign(f) === w && force > 0.05;
      if (!im.visible) return;
      for (let i = 0; i < 14; i++) {
        const [p, q, z] = rnd[i];
        const u = (flow.current * 0.8 + q) % 1;
        const x = -3.4 + ((i * 5) % 14) * 0.62 + p * 0.3;
        o.position.set(x, d.x * BAND_H * 0.4 + bend(d, x / V) + w * (u * 4.4 - 2.2), z > 0.5 && Math.abs(x) > 1.2 ? 0.7 : -0.9);
        o.rotation.set(0, 0, w > 0 ? 0 : Math.PI);
        o.scale.setScalar(i / 14 < 0.25 + force * 0.75 ? Math.sin(u * Math.PI) * (0.6 + force * 0.5) + HIDE : HIDE);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      }
      o.rotation.set(0, 0, 0);
      im.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <group>
      <instancedMesh ref={puffs} args={[s.puff, s.puffMat, per * 6]} frustumCulled={false} />
      {labels.map((l, i) => (
        <group key={i}>
          <mesh ref={(x) => void (fronts.current[i] = x)} visible={false}>
            <planeGeometry args={[60, 40]} />
            <meshBasicMaterial transparent opacity={0.3} depthWrite={false} fog={false} />
          </mesh>
          <sprite ref={(x) => void (signs.current[i] = x)} scale={[1.9, 0.475, 1]} visible={false} renderOrder={6}>
            <spriteMaterial map={l.tex} depthTest={false} depthWrite={false} toneMapped={false} />
          </sprite>
        </group>
      ))}
      {[0, 1].map((i) => (
        <instancedMesh key={i} ref={(x) => void (arrows.current[i] = x)} args={[s.arrow, s.arrowMats[i], 14]} frustumCulled={false} visible={false} />
      ))}
    </group>
  );
}

const PILOT = (npcs.looks as unknown as Record<string, AvatarConfig>).banker;
const SACKS = 16;
const FALL = 12;
/** The dollar itself, its sacks of reserves, and any speculators hanging on. */
function Balloon({ s }: { s: Sky }) {
  const root = useRef<THREE.Group>(null);
  const bag = useRef<THREE.Mesh>(null);
  const sacks = useRef<THREE.InstancedMesh>(null);
  const loose = useRef<THREE.InstancedMesh>(null);
  const kites = useRef<THREE.InstancedMesh>(null);
  const ropes = useRef<THREE.InstancedMesh>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  const o = useMemo(() => new THREE.Object3D(), []);
  const m = useRef({ y: 0, grip: 0, clock: 0, at: 0, fly: Array.from({ length: FALL }, () => ({ t: 9, way: 1, x: 0, y: 0 })) });
  useFrame((st, raw) => {
    const d = band.run;
    if (!d || !root.current || !sacks.current || !loose.current || !kites.current || !ropes.current) return;
    const dt = isPaused() ? 0 : Math.min(raw, 0.1);
    const w = m.current;
    const time = st.clock.elapsedTime;
    const calm = useSettings.getState().reducedMotion;
    w.y += (d.x * BAND_H - w.y) * Math.min(1, dt * 14);
    root.current.position.set(0, w.y - 0.35, 0);
    root.current.rotation.z = (d.out && !calm ? Math.sin(time * 26) * 0.05 : 0) - d.v * 0.16 + (calm ? 0 : Math.sin(time * 1.1) * 0.025);
    if (bag.current) bag.current.rotation.y = -Math.PI / 2 + (calm ? 0 : Math.sin(time * 0.35) * 0.25);
    const n = Math.ceil((d.reserves / 60) * 12);
    for (let i = 0; i < SACKS; i++) {
      const a = (i / 8) * Math.PI * 2 + (i > 7 ? 0.39 : 0);
      o.position.set(Math.cos(a) * 0.4, -0.8 - (i > 7 ? 0.2 : 0), Math.sin(a) * 0.33);
      o.scale.setScalar(i < n ? 1 : HIDE);
      o.updateMatrix();
      sacks.current.setMatrixAt(i, o.matrix);
    }
    sacks.current.instanceMatrix.needsUpdate = true;
    // Dropped to rise, hauled in to sink
    w.clock -= dt;
    const push = d.phase === 'fly' && (d.push < 0 || d.reserves > 0) ? d.push : 0;
    if (push && w.clock <= 0) {
      w.clock = 0.16;
      Object.assign(w.fly[w.at++ % FALL], { t: 0, way: push, x: ((w.at % 3) - 1) * 0.28, y: w.y - 1.2 });
    }
    w.fly.forEach((f, i) => {
      f.t += dt;
      const u = f.way > 0 ? f.t : 1 - f.t / 0.9;
      const on = f.way > 0 ? f.t < 1.3 : f.t < 0.9;
      o.position.set(f.x * (1 + u) - (f.way > 0 ? f.t * 0.9 : 0), (f.way > 0 ? f.y : w.y - 1.2) - (f.way > 0 ? 0.5 * u + 4.2 * u * u : 3.4 * u), 0.3);
      o.scale.setScalar(on ? 1.25 : HIDE);
      o.updateMatrix();
      loose.current!.setMatrixAt(i, o.matrix);
    });
    loose.current.instanceMatrix.needsUpdate = true;
    const under = d.phase === 'fly' && attacked(d);
    w.grip += ((under ? 1 : 0) - w.grip) * Math.min(1, dt * 3.5);
    kites.current.visible = ropes.current.visible = w.grip > 0.02;
    if (kites.current.visible) {
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 0.72 + (calm ? 0 : Math.sin(time * 5 + i * 2) * 0.1);
        const y = w.y - 1.35 - (1.25 + (i % 2) * 0.35 + (1 - w.grip) * 5);
        o.position.set(x, y, 0.4);
        o.rotation.set(Math.PI, i, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        kites.current.setMatrixAt(i, o.matrix);
        const dx = x;
        const dy = y - (w.y - 1.35);
        o.position.set(dx / 2, w.y - 1.35 + dy / 2, 0.4);
        o.rotation.set(0, 0, Math.atan2(-dx, dy));
        o.scale.set(1, Math.hypot(dx, dy), 1);
        o.updateMatrix();
        ropes.current.setMatrixAt(i, o.matrix);
      }
      o.rotation.set(0, 0, 0);
      kites.current.instanceMatrix.needsUpdate = true;
      ropes.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group>
      <group ref={root}>
        <mesh ref={bag} geometry={s.bag} material={s.cloth} />
        <primitive object={s.basket} />
        <group position={[0, -1.02, 0]} scale={0.32}>
          <LitePerson config={PILOT} anim={anim} />
        </group>
        <instancedMesh ref={sacks} args={[s.sack, s.sackMat, SACKS]} frustumCulled={false} />
      </group>
      <instancedMesh ref={loose} args={[s.sack, s.sackMat, FALL]} frustumCulled={false} />
      <instancedMesh ref={kites} args={[s.kite, s.kiteMat, 6]} frustumCulled={false} visible={false} />
      <instancedMesh ref={ropes} args={[s.rope, s.ropeMat, 6]} frustumCulled={false} visible={false} />
    </group>
  );
}

function Bay({ s }: { s: Sky }) {
  const root = useRef<THREE.Group>(null);
  const strips = useRef<THREE.Group>(null);
  const twin = useMemo(() => s.city.clone(), [s]);
  const m = useRef({ way: 0, year: 0, high: 0 });
  const c = useMemo(() => new THREE.Color(), []);
  useFrame((_, raw) => {
    const d = band.run;
    if (!d || !root.current || !strips.current) return;
    const dt = isPaused() ? 0 : Math.min(raw, 0.1);
    const w = m.current;
    // The balloon drifts on slowly while it waits
    w.way += dt * (d.phase === 'fly' ? V : 0.5);
    w.high += (Math.min(9, d.rise * 0.28) + d.x * 0.4 - w.high) * Math.min(1, dt * 2);
    root.current.position.y = -13 - w.high;
    const x = -(w.way % LOOP);
    strips.current.children[0].position.x = x + 20;
    strips.current.children[1].position.x = x + 20 + LOOP;
    s.wave.offset.x = (w.way / 420) * 50;
    // Hot prices redden the sky, cold ones grey it
    const h = d.price - 2;
    c.copy(MILD).lerp(h > 0 ? WARM : COLD, Math.min(1, Math.max(0, Math.abs(h) - 0.35) / 1.4));
    s.sky.color.lerp(c, Math.min(1, dt * 2));
  });
  return (
    <group>
      <mesh material={s.sky} position={[0, 14, -100]}>
        <planeGeometry args={[330, 110]} />
      </mesh>
      <group ref={root} position={[0, -13, 0]}>
        <mesh material={s.sea} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -40]}>
          <planeGeometry args={[420, 130]} />
        </mesh>
        <group ref={strips}>
          <primitive object={s.city} />
          <primitive object={twin} />
        </group>
      </group>
    </group>
  );
}

export function BandScene() {
  const gl = useThree((q) => q.gl);
  const quality = useSettings((q) => q.quality);
  const fancy = quality !== 'low';
  const s = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => s.dispose(), [s]);
  const cam = useRef({ t: band.ready ? 9 : 0, idle: 0, side: 0 });

  useMemo(() => {
    rt.resetScene(BAND_SCENE);
    rt.collision.bounds = { minX: -10, maxX: 10, minZ: -5, maxZ: 10 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -40, 30);
    useUI.getState().setWorldActivity({ id: BAND });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === BAND_SCENE && useUI.getState().screen === 'game') return;
        band.run = null;
        if (useUI.getState().worldActivity?.id === BAND) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((_, raw) => {
    const c = cam.current;
    const d = band.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(BAND)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    band.ready = c.t > (calm ? 0.2 : 2);
    if (band.ready && !isPaused() && !busy) for (let left = Math.min(raw, 0.25); left > 0; left -= 0.05) onBand(stepBand(d, Math.min(left, 0.05)));
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2);
    const out = band.leaving ? Math.min(1, (performance.now() - band.leaving) / 2000) : 0;
    c.side += ((d.phase === 'done' ? 2.2 : 1.7) - c.side) * Math.min(1, dt * 3);
    const back = 10.2 * Math.max(1, 1.45 / aspect);
    // The controls sit along the bottom, so the band rides above the middle
    rt.photo = { pos: [c.side - intro * 5, 0.9 + intro * 2, back + intro * 7 + out * 5], look: [c.side, -0.85 + intro * 0.8, 0] };
    if (band.leaving && performance.now() - band.leaving > (calm ? 500 : 1500)) endBand();
  });

  return (
    <group>
      <color attach="background" args={['#9cc3d6']} />
      <Bay s={s} />
      <Lanterns s={s} />
      <Weather s={s} />
      <Balloon s={s} />
      <SimFx at={[0, 0.8, 0.9]} scale={1} />
      <directionalLight position={[-6, 9, 9]} intensity={1.6} color="#ffe9c8" />
      <hemisphereLight color="#dcebf2" groundColor="#6d7f78" intensity={1} />
    </group>
  );
}
