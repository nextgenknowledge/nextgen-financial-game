'use client';
/**
 * Storm Desk, the scene: a living chart of the islands. Stacks of glass show how much property each
 * port holds, thin lines show where past storms went, and in season a real typhoon crosses the map
 * with its forecast cone narrowing ahead of it. Rules: src/game/sims/stormDesk.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { isPaused, useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { JOB_BY_ID } from '@/game/cityJobs';
import { makeRng } from '@/game/rng';
import { SimFx } from './SimFx';
import { PORTS, drift, gone, spawnStorm, stepStorm, type Storm } from '@/game/sims/stormDesk';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight } from './deskModels';
import { STORM, STORM_SCENE, endStorm, mil, onStorm, openPort, storm } from './stormRun';

/** Islands: where, how wide, how tall, how stretched. Every port sits on a shore. */
const ISLES: [number, number, number, number, number][] = [
  [3.5, -2.6, 1.35, 0.95, 1.5], [5.1, -0.3, 0.95, 0.6, 0.8], [-0.9, -0.1, 1.25, 0.9, 1.2], [1.5, 2.7, 1.2, 0.8, 1.6], [-4.8, -3, 1.5, 1.15, 1.3],
  [-4.1, 1.1, 1.2, 0.75, 0.9], [6.1, 3.1, 0.95, 0.65, 1.1], [0.1, -3.9, 0.95, 0.55, 1.7], [-1.9, 3.7, 1.1, 0.7, 1.4], [-7.2, 3.7, 1.15, 0.28, 1.6],
  [-7.3, -0.8, 0.6, 0.45, 1], [2.1, -0.4, 0.42, 0.25, 1], [-2.6, -2, 0.4, 0.3, 1], [7.5, -3.8, 0.7, 0.5, 1.2], [3.6, 4.6, 0.5, 0.3, 1.3],
];
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const f = (a: number) => a * a * (3 - 2 * a);
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * f(u);
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * f(u);
  return a + (b - a) * f(v);
}
const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 3) * 0.17;
/** Ground height; the sea is at 0. */
function ground(x: number, z: number): number {
  let h = -0.55;
  const wob = (fbm(x * 1.1 + 20, z * 1.1 + 9) - 0.5) * 0.75;
  for (const [ix, iz, r, t, sx] of ISLES) {
    const d = Math.hypot((x - ix) / sx ** 0.5, (z - iz) * sx ** 0.5) / r + wob;
    const v = -0.55 + (t + 0.55) * Math.exp(-(d * d) * 1.25);
    h = Math.max(h, v);
  }
  const ridge = h > 0.06 ? (fbm(x * 2.6, z * 2.6) - 0.42) * Math.min(0.5, (h - 0.06) * 1.2) : 0;
  return h + ridge;
}
/** Where each port is drawn: the nearest bit of low shore, on the side facing the camera if it can. */
const QUAY = PORTS.map((p) => {
  let best = { x: p.x, z: p.z, c: 1e9 };
  for (let a = 0; a < 48; a++)
    for (let r = 0; r < 1.15; r += 0.05) {
      const x = p.x + Math.cos((a / 48) * Math.PI * 2) * r;
      const z = p.z + Math.sin((a / 48) * Math.PI * 2) * r;
      const c = Math.abs(ground(x, z) - 0.05) * 9 + r - (z - p.z) * 0.45;
      if (c < best.c) best = { x, z, c };
    }
  return { x: best.x, z: best.z };
});
const shoreY = (x: number, z: number) => Math.min(0.14, Math.max(0.05, ground(x, z)));

function buildChart(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.5, fog: false, ...o }));
  // Land and sea floor in one mesh, coloured by height and slope
  const [nx, nz] = fancy ? [230, 150] : [120, 78];
  const land = keep(new THREE.PlaneGeometry(22, 14.5, nx, nz).rotateX(-Math.PI / 2));
  const p = land.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  land.computeVertexNormals();
  const n = land.getAttribute('normal');
  const c = new THREE.Color();
  const tint = (a: string) => new THREE.Color(a);
  const [deep, shelf, sand, grassC, jungle, rock, peak] = ['#16384a', '#3d8f95', '#c9b585', '#7d9c52', '#3f6b3a', '#7a7263', '#a39c8d'].map(tint);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const g = fbm(p.getX(i) * 6, p.getZ(i) * 6);
    if (y < 0) c.lerpColors(shelf, deep, Math.min(1, -y / 0.42));
    else if (y < 0.045) c.copy(sand);
    else if (n.getY(i) < 0.5) c.copy(rock).multiplyScalar(0.8 + g * 0.4);
    else if (y > 0.85) c.copy(peak);
    else c.lerpColors(grassC, jungle, Math.min(1, y * 1.9 + g * 0.75 - 0.15)).multiplyScalar(0.82 + g * 0.35);
    col.set([c.r, c.g, c.b], i * 3);
  }
  land.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const landMat = mat('#ffffff', 0.95, 0, { vertexColors: true });
  // Long swells, as a bump on the water
  const swell = keep(
    painted(256, 256, (x, r) => {
      x.fillStyle = '#808080';
      x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) {
        const X = r.next() * 256;
        const Y = r.next() * 256;
        x.strokeStyle = r.chance(0.5) ? `rgba(255,255,255,${r.range(0.04, 0.2)})` : `rgba(0,0,0,${r.range(0.04, 0.2)})`;
        x.lineWidth = r.range(1, 3);
        for (const [a, b] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
          x.beginPath();
          x.ellipse(X + a, Y + b, r.range(8, 26), 3, 0.25, Math.PI, Math.PI * 2);
          x.stroke();
        }
      }
    }, 4),
  );
  swell.repeat.set(7, 4.6);
  const sea = mat('#256274', 0.3, 0.05, { transparent: true, opacity: 0.72, bumpMap: fancy ? swell : null, bumpScale: 1.1, envMapIntensity: 0.6 });
  const brass = mat('#a98241', 0.35, 0.8);
  const wood = mat('#4a3022', 0.5);
  const felt = mat('#1d2a2b', 0.95);
  const white = mat('#b5b0a2', 0.7);
  const red = mat('#a1422f', 0.6);
  const grey = mat('#6c7375', 0.7, 0.2);
  const blue = mat('#416a86', 0.7);
  const k = new Kit(!fancy);
  // The chart sits in a brass and timber frame on a dark table
  k.box(felt, 0, -1.2, 0, 60, 0.2, 44);
  for (const s of [-1, 1]) {
    k.box(wood, 0, -0.32, s * 7.6, 23.6, 1, 0.75, 0.1);
    k.box(wood, s * 11.4, -0.32, 0, 0.75, 1, 14.6, 0.1);
    k.box(brass, 0, 0.16, s * 7.28, 22.2, 0.05, 0.08);
    k.box(brass, s * 11.04, 0.16, 0, 0.08, 0.05, 14.5);
  }
  // Each port: a quay, sheds, a crane and a ship alongside
  for (const q of QUAY) {
    const y = shoreY(q.x, q.z) + 0.02;
    k.box(white, q.x, y, q.z, 0.62, 0.06, 0.4);
    k.box(white, q.x - 0.18, y + 0.09, q.z - 0.08, 0.2, 0.12, 0.16);
    k.box(red, q.x - 0.18, y + 0.165, q.z - 0.08, 0.22, 0.03, 0.18);
    k.box(grey, q.x + 0.02, y + 0.07, q.z - 0.1, 0.12, 0.09, 0.14);
    k.box(red, q.x + 0.2, y + 0.16, q.z + 0.12, 0.02, 0.26, 0.02);
    k.box(red, q.x + 0.2, y + 0.28, q.z + 0.17, 0.02, 0.02, 0.28);
    k.box(blue, q.x + 0.1, 0.05, q.z + 0.36, 0.36, 0.07, 0.1, 0.02);
    k.box(white, q.x - 0.02, 0.11, q.z + 0.36, 0.07, 0.06, 0.08);
  }
  // Home: Singapore, with its towers and gardens, safe behind the islands
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 3);
    const b = hash(i, 8);
    const x = -7.2 + (a - 0.5) * 1.9;
    const z = 3.75 + (b - 0.5) * 0.9;
    const h = 0.12 + hash(i, 21) * 0.5 * (1 - Math.abs(a - 0.5) * 1.3);
    const y = ground(x, z);
    if (y > 0.04) k.box([white, grey, blue][i % 3], x, y + h / 2, z, 0.1, h, 0.1);
  }
  for (const d of [-0.13, 0, 0.13]) k.box(white, -6.6 + d, 0.42, 4.15, 0.07, 0.55, 0.09);
  k.box(white, -6.6, 0.71, 4.15, 0.46, 0.035, 0.11, 0.015);
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  const landMesh = new THREE.Mesh(land, landMat);
  landMesh.receiveShadow = landMesh.castShadow = fancy;
  group.add(landMesh);
  const seaMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(22, 14.5).rotateX(-Math.PI / 2)), sea);
  seaMesh.receiveShadow = fancy;
  group.add(seaMesh);

  // The typhoon: spiral arms painted once, stacked in thin layers
  const spiral = (seed: number, arms: number, soft: number) =>
    keep(
      painted(512, 512, (x, r) => {
        x.clearRect(0, 0, 512, 512);
        x.translate(256, 256);
        for (let i = 0; i < 1500; i++) {
          const t = r.next() ** 0.75;
          const a = (r.int(0, arms - 1) / arms) * Math.PI * 2 + t * 5.4 + r.normal() * (0.16 + t * 0.2);
          const d = 24 + t * 205;
          const s = (8 + r.next() * 20) * (0.55 + t * 0.7);
          const g = x.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 0, Math.cos(a) * d, Math.sin(a) * d, s);
          const v = Math.round(196 + r.next() * 50);
          g.addColorStop(0, `rgba(${v},${v + 3},${v + 6},${soft * (1 - t * 0.72)})`);
          g.addColorStop(1, 'rgba(230,235,240,0)');
          x.fillStyle = g;
          x.beginPath();
          x.arc(Math.cos(a) * d, Math.sin(a) * d, s, 0, 7);
          x.fill();
        }
        // A clear eye
        x.globalCompositeOperation = 'destination-out';
        const e = x.createRadialGradient(0, 0, 9, 0, 0, 27);
        e.addColorStop(0, 'rgba(0,0,0,1)');
        e.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = e;
        x.fillRect(-30, -30, 60, 60);
      }, seed),
    );
  const cloud = [spiral(3, 3, 0.42), spiral(8, 4, 0.3)].map((map) => keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, color: '#b4bbc1' })));
  const shade = keep(new THREE.MeshBasicMaterial({ map: cloud[0].map, transparent: true, depthWrite: false, fog: false, color: '#04141c', opacity: 0.5 }));
  const disc = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  // Where storms went before: the same rules the model uses
  const pts: number[] = [];
  const r = makeRng(77);
  for (let i = 0; i < 26; i++) {
    let s: Storm = spawnStorm(r, 1);
    for (let j = 0; j < 60 && !gone(s); j++) {
      const was = s;
      s = drift(s, r);
      if (Math.abs(s.x) < 10.8 && Math.abs(was.x) < 10.8) pts.push(was.x, 0.035, was.z, s.x, 0.035, s.z);
    }
  }
  const paths = keep(new THREE.BufferGeometry());
  paths.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const pathMat = keep(new THREE.LineBasicMaterial({ color: '#d9efe9', transparent: true, opacity: 0.2, fog: false }));
  return { group, swell, sea, brass, cloud, shade, disc, paths, pathMat, dispose: () => trash.forEach((t) => t.dispose()) };
}
type Chart = ReturnType<typeof buildChart>;

/** One port's glass stack: its height is the property there, and red rises from the base as it is lost. */
function Stack({ id }: { id: number }) {
  const q = QUAY[id];
  const y = useMemo(() => shoreY(q.x, q.z) + 0.05, [q]);
  const grp = useRef<THREE.Group>(null);
  const whole = useRef<THREE.Mesh>(null);
  const lost = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const tag = useMemo(() => makeLabel(400, 120), []);
  const down = useRef([0, 0]);
  useEffect(() => () => tag.tex.dispose(), [tag]);
  useFrame((state, raw) => {
    const d = storm.run;
    const k = d?.risks.find((r) => r.port.id === id);
    if (!grp.current) return;
    grp.current.visible = !!k && storm.ready;
    if (!k || !d || !whole.current || !lost.current || !ring.current || !sprite.current) return;
    const dt = Math.min(raw, 0.1);
    const full = 0.35 + k.value * 0.045;
    const gone0 = (k.lost / k.value) * full;
    const ease = Math.min(1, 5 * dt);
    whole.current.scale.y += (full - whole.current.scale.y) * ease;
    lost.current.scale.y += (Math.max(0.001, gone0) - lost.current.scale.y) * ease;
    const mine = d.phase === 'price' ? !!k.quote : k.bound;
    const picked = storm.pick === id && d.phase === 'price';
    (whole.current.material as THREE.MeshStandardMaterial).color.set(mine ? '#e3b355' : '#9fb9c0');
    (whole.current.material as THREE.MeshStandardMaterial).opacity = mine ? 0.78 : 0.42;
    const since = (performance.now() - (storm.hit[id] ?? -1e9)) / 1000;
    ring.current.visible = picked || since < 1.6;
    const s = since < 1.6 ? 0.6 + since * 1.4 : 0.72 + Math.sin(state.clock.elapsedTime * 4) * 0.04;
    ring.current.scale.set(s, s, 1);
    (ring.current.material as THREE.MeshBasicMaterial).color.set(since < 1.6 ? '#ff6a4d' : '#ffd479');
    sprite.current.position.y = y + full + 0.42;
    const sub = d.phase === 'price' ? (k.quote ? `${mil(k.market * { under: 0.85, match: 1, ask: 1.25, dear: 1.55 }[k.quote])} a year` : `$${k.value}M here`) : k.lost > 0.05 ? `${mil(k.lost)} damage` : k.bound ? 'Insured' : 'Not yours';
    paint(tag, `${sub}|${mine}|${picked}|${k.lost > 0.05}`, (x) => {
      x.fillStyle = picked ? '#f3ecdc' : 'rgba(14,32,40,0.94)';
      x.fillRect(0, 0, 400, 120);
      x.fillStyle = k.lost > 0.05 ? '#e0654a' : mine ? '#e3b355' : '#6f8f98';
      x.fillRect(0, 111, 400, 9);
      text(x, k.port.name, 200, 38, 42, picked ? '#182a31' : '#f3ecdc', 'center', 800, 380);
      text(x, sub, 200, 82, 35, picked ? '#4f6067' : k.lost > 0.05 ? '#ffb7a4' : '#bfd0d4', 'center', 600, 380);
    });
  });
  return (
    <group ref={grp} visible={false}>
      <mesh
        ref={whole}
        position={[q.x + 0.02, y, q.z - 0.08]}
        scale={[1, 0.01, 1]}
        onPointerDown={(e) => (down.current = [e.clientX, e.clientY])}
        onPointerUp={(e) => {
          if (Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) < 8) openPort(id);
        }}
      >
        <StackGeo r={0.17} />
        <meshStandardMaterial transparent roughness={0.12} metalness={0.1} fog={false} depthWrite={false} />
      </mesh>
      <mesh ref={lost} position={[q.x + 0.02, y, q.z - 0.08]} scale={[1, 0.001, 1]}>
        <StackGeo r={0.175} />
        <meshStandardMaterial color="#c8452e" roughness={0.4} fog={false} emissive="#7a1d0e" emissiveIntensity={0.5} />
      </mesh>
      {/* A wide, unseen target so thumbs can hit it */}
      <mesh position={[q.x, y + 0.6, q.z]} visible={false} onPointerDown={(e) => (down.current = [e.clientX, e.clientY])} onPointerUp={(e) => Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) < 8 && openPort(id)}>
        <boxGeometry args={[1.1, 1.6, 0.9]} />
      </mesh>
      <mesh ref={ring} position={[q.x, 0.09, q.z]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.82, 0.94, 40]} />
        <meshBasicMaterial transparent opacity={0.9} fog={false} depthTest={false} toneMapped={false} />
      </mesh>
      <sprite
        ref={sprite}
        position={[q.x, y + 1, q.z]}
        scale={[1.55, 0.465, 1]}
        renderOrder={12}
        onPointerDown={(e) => (down.current = [e.clientX, e.clientY])}
        onPointerUp={(e) => Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) < 8 && openPort(id)}
      >
        <spriteMaterial map={tag.tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}
/** A column that grows up from its foot. */
function StackGeo({ r }: { r: number }) {
  const g = useMemo(() => new THREE.CylinderGeometry(r, r, 1, 20).translate(0, 0.5, 0), [r]);
  useEffect(() => () => g.dispose(), [g]);
  return <primitive object={g} attach="geometry" />;
}

const FAN = 22;
function Typhoon({ chart }: { chart: Chart }) {
  const eye = useRef<THREE.Group>(null);
  const layers = useRef<THREE.Group>(null);
  const bolt = useRef<THREE.PointLight>(null);
  const cone = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FAN * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < FAN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    // Fades out with distance: the further ahead, the less anyone knows
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: FAN * 2 }, (_, i) => [1, 1, 1, (1 - Math.floor(i / 2) / (FAN - 1)) ** 1.2]).flat()), 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffe0a3', vertexColors: true, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false }));
    m.userData.flat = true;
    return m;
  }, []);
  const track = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffb48f', fog: false, toneMapped: false }));
    l.frustumCulled = false;
    return l;
  }, []);
  useEffect(
    () => () => {
      for (const o of [cone, track]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    },
    [cone, track],
  );
  const st = useRef({ k: 0, x: 9, z: 0, w: 0.6, flash: 2 });
  useFrame((_, raw) => {
    const d = storm.run;
    const a = st.current;
    const dt = Math.min(raw, 0.1) * (isPaused() ? 0 : 1);
    const s = d?.storm;
    a.k += ((s ? 1 : 0) - a.k) * Math.min(1, 2.4 * dt);
    if (s) {
      if (a.k < 0.05) Object.assign(a, { x: s.x, z: s.z });
      a.x += (s.x - a.x) * Math.min(1, 7 * dt);
      a.z += (s.z - a.z) * Math.min(1, 7 * dt);
      a.w += (s.w - a.w) * Math.min(1, 3 * dt);
    }
    if (eye.current && layers.current) {
      eye.current.visible = a.k > 0.02;
      eye.current.position.set(a.x, 0, a.z);
      const size = (2.9 + a.w * 1.9) * (0.6 + a.k * 0.4);
      eye.current.scale.set(size, 1, size);
      layers.current.children.forEach((m, i) => (m.rotation.y += dt * (0.9 + i * 0.35) * (0.6 + a.w)));
      chart.cloud.forEach((m) => (m.opacity = a.k * 0.95));
      chart.shade.opacity = a.k * 0.42;
    }
    if (bolt.current) {
      a.flash -= dt;
      if (a.flash < 0) a.flash = 0.7 + Math.random() * 2.4;
      bolt.current.position.set(a.x + 0.5, 0.75, a.z + 0.3);
      bolt.current.intensity = s && a.flash < 0.1 && !useSettings.getState().reducedMotion ? 14 : 0;
    }
    cone.visible = track.visible = !!s;
    if (!s || !d) return;
    // The cone: straight ahead, widening with distance because headings wander
    const pos = cone.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < FAN; i++) {
      const far = i * 0.27;
      const half = 0.12 + 0.085 * 0.58 * (far / 0.4) ** 1.5 * 0.4;
      const cx = s.x - Math.cos(s.h) * far;
      const cz = s.z - Math.sin(s.h) * far;
      for (const e of [0, 1]) {
        const o = (e ? 1 : -1) * half;
        pos.setXYZ(i * 2 + e, THREE.MathUtils.clamp(cx + Math.sin(s.h) * o, -10.8, 10.8), 0.06, THREE.MathUtils.clamp(cz - Math.cos(s.h) * o, -7, 7));
      }
    }
    pos.needsUpdate = true;
    cone.geometry.computeBoundingSphere();
    const tp = track.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = Math.min(90, d.trail.length);
    for (let i = 0; i < n; i++) tp.setXYZ(i, d.trail[i].x, 0.08, d.trail[i].z);
    tp.needsUpdate = true;
    track.geometry.setDrawRange(0, n);
  });
  return (
    <>
      <primitive object={cone} />
      <primitive object={track} />
      <group ref={eye} visible={false} userData={{ flat: true }}>
        <mesh geometry={chart.disc} material={chart.shade} position={[0.02, 0.07, 0.05]} renderOrder={3} />
        <group ref={layers}>
          <mesh geometry={chart.disc} material={chart.cloud[0]} position={[0, 0.95, 0]} scale={[1, 1, 1]} renderOrder={5} />
          <mesh geometry={chart.disc} material={chart.cloud[1]} position={[0, 1.15, 0]} scale={[0.78, 1, 0.78]} renderOrder={6} />
          <mesh geometry={chart.disc} material={chart.cloud[0]} position={[0, 1.32, 0]} rotation={[0, 1.4, 0]} scale={[0.52, 1, 0.52]} renderOrder={7} />
        </group>
      </group>
      <pointLight ref={bolt} color="#cfe4ff" intensity={0} distance={5} decay={1.4} />
    </>
  );
}

export function StormScene() {
  const gl = useThree((s) => s.gl);
  const quality = useSettings((s) => s.quality);
  const fancy = quality !== 'low';
  const chart = useMemo(() => buildChart(gl, fancy), [gl, fancy]);
  useEffect(() => () => chart.dispose(), [chart]);
  const sun = useRef<THREE.DirectionalLight>(null);
  const cam = useRef({ t: storm.ready ? 9 : 0, x: 0, z: 0, d: 13, p: 0.95, yaw: 0, dark: 0, idle: 0 });

  useMemo(() => {
    rt.resetScene(STORM_SCENE);
    rt.collision.bounds = { minX: -7, maxX: 7, minZ: -6, maxZ: 8 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: STORM });
    const h = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(h);
      rt.frozen = false;
      rt.photo = null;
      setTimeout(() => {
        if (useScene.getState().interior === STORM_SCENE && useUI.getState().screen === 'game') return;
        storm.run = null;
        if (useUI.getState().worldActivity?.id === STORM) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d = storm.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(STORM)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    if (!isPaused() && !busy) onStorm(stepStorm(d, Math.min(raw, 0.25) * (storm.fast ? 3 : d.entry ? 0.75 : 1)));
    storm.ready = c.t > (calm ? 0.2 : 2);
    chart.swell.offset.x += dt * 0.006;
    chart.swell.offset.y += dt * 0.004;
    const s = d.storm;
    c.dark += ((s ? 1 : 0) - c.dark) * Math.min(1, 1.2 * dt);
    if (sun.current) {
      sun.current.intensity = 2.3 - c.dark * 1.15;
      sun.current.color.set('#ffe9c9').lerp(new THREE.Color('#a9c3d6'), c.dark * 0.8);
    }
    chart.pathMat.opacity = d.phase === 'price' ? 0.22 : 0.05;
    // Camera: over the chart while pricing, lower and nearer while a storm is crossing
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const pick = d.phase === 'price' && storm.pick !== null ? PORTS[storm.pick] : null;
    const e = Math.min(1, 1.7 * dt);
    const tx = s ? THREE.MathUtils.clamp(s.x * 0.45, -3.2, 3.2) : pick ? pick.x * 0.3 + (aspect > 1.2 ? 1.2 : 0) : 0;
    const tz = s ? THREE.MathUtils.clamp(s.z * 0.3, -1.2, 1.2) + 0.4 : pick ? pick.z * 0.25 + 0.9 : 0.9;
    c.x += (tx - c.x) * e;
    c.z += (tz - c.z) * e;
    c.d += ((s ? 11.2 : 13) * Math.max(1, 1.62 / aspect) - c.d) * e;
    c.p += ((s ? 0.74 : 0.98) - c.p) * e;
    c.yaw = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.11) * 0.06;
    const out = storm.leaving ? Math.min(1, (performance.now() - storm.leaving) / 1800) : 0;
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2.4);
    const dist = c.d + intro * 9 + out * 7;
    const p = c.p - intro * 0.4;
    rt.photo = {
      pos: [c.x + Math.sin(c.yaw) * Math.cos(p) * dist, Math.sin(p) * dist, c.z + Math.cos(c.yaw) * Math.cos(p) * dist],
      look: [c.x, 0, c.z],
    };
    if (storm.leaving && performance.now() - storm.leaving > (calm ? 500 : 1900)) endStorm();
  });

  return (
    <group>
      <color attach="background" args={['#121a1c']} />
      <primitive object={chart.group} />
      <lineSegments geometry={chart.paths} material={chart.pathMat} />
      {PORTS.map((p) => (
        <Stack key={p.id} id={p.id} />
      ))}
      <Typhoon chart={chart} />
      <SimFx at={[0, 0.6, 1.5]} scale={2.4} />
      <directionalLight ref={sun} position={[-8, 9, 4]} intensity={2.3} castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={1} shadow-camera-far={28} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#bcd6e2" groundColor="#3f4a44" intensity={0.55} />
    </group>
  );
}
