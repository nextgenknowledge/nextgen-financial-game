'use client';
/**
 * Gilt Desk, the scene: a panelled dealing room in London with one huge brass balance beam. Bundles of
 * bonds stand on it, owned ones on the right and owed ones on the left, each as far out as its duration.
 * So the beam tips by exactly the money at risk. Above it hangs the interest rate dial. Rules:
 * src/game/sims/giltDesk.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import npcs from '@/data/npcs.json';
import type { AvatarConfig } from '@/game/types';
import { rt } from '@/engine/runtime';
import { isPaused, useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { JOB_BY_ID } from '@/game/cityJobs';
import type { AnimState } from '@/world/Avatar';
import { LitePerson } from '@/world/LitePerson';
import { DUR, LIMIT, TERMS_, client, lean, meeting, nextUp, swingOf, type Term } from '@/game/sims/giltDesk';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight, walnut } from './deskModels';
import { GILT, GILT_SCENE, YEARS, balance, endGilt, gbp, gilt, lots, onGilt, pickTerm, stepGilt } from './giltRun';

const TOP = 2.35; // where the beam rests
const REACH = 0.27; // metres a year of duration
const HALF = 4.85;
/** Short bonds come in thin bundles: people hold a lot more of them. */
const THICK: Record<Term, number> = { 2: 0.11, 10: 0.22, 30: 0.22 };
const STACK = 22;
const TILT = 0.2;
const DIAL = { y: 5.75, z: -3.25 };
const COLOR: Record<Term, string> = { 2: '#2f8f94', 10: '#2f5aa8', 30: '#9c2f3a' };
const xOf = (term: Term, side: number) => side * DUR[term] * REACH;

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.35, fog: false, ...o }));
  const wood = keep(walnut());
  const floorTex = keep(walnut());
  floorTex.repeat.set(5, 9);
  floorTex.rotation = Math.PI / 2;
  const rugTex = keep(
    painted(512, 512, (c, r) => {
      c.fillStyle = '#6d2027';
      c.fillRect(0, 0, 512, 512);
      for (const [i, s] of [[14, '#c39a4c'], [30, '#1f3a34'], [62, '#c39a4c']] as [number, string][]) {
        c.strokeStyle = s;
        c.lineWidth = i === 30 ? 22 : 5;
        c.strokeRect(i, i, 512 - i * 2, 512 - i * 2);
      }
      for (let y = 100; y < 440; y += 62)
        for (let x = 100; x < 440; x += 62) {
          c.save();
          c.translate(x, y);
          c.rotate(Math.PI / 4);
          c.fillStyle = (x + y) % 124 ? '#8d3a35' : '#c39a4c';
          c.fillRect(-9, -9, 18, 18);
          c.restore();
        }
      for (let i = 0; i < 5000; i++) {
        c.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
        c.fillRect(r.next() * 512, r.next() * 512, 2, 2);
      }
    }),
  );
  // The city through the windows: a dome, a clock tower and wet slate roofs
  const view = keep(
    painted(512, 1024, (c, r) => {
      const g = c.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, '#5d7a94');
      g.addColorStop(0.55, '#9fb0b8');
      g.addColorStop(1, '#d6c7a8');
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 1024);
      for (let i = 0; i < 26; i++) {
        c.fillStyle = `rgba(235,238,238,${r.range(0.05, 0.14)})`;
        c.beginPath();
        c.ellipse(r.next() * 512, r.range(60, 460), r.range(50, 130), r.range(12, 34), 0, 0, 7);
        c.fill();
      }
      c.fillStyle = '#6f7f8b';
      c.beginPath();
      c.ellipse(170, 640, 92, 104, 0, Math.PI, 0);
      c.fill();
      c.fillRect(78, 636, 184, 260);
      c.fillRect(158, 500, 24, 50);
      c.fillRect(166, 460, 8, 60);
      c.fillStyle = '#5f6d78';
      c.fillRect(388, 440, 62, 500);
      c.beginPath();
      c.moveTo(382, 442);
      c.lineTo(419, 330);
      c.lineTo(456, 442);
      c.fill();
      c.fillStyle = '#e9ddb8';
      c.beginPath();
      c.arc(419, 486, 22, 0, 7);
      c.fill();
      for (let i = 0; i < 22; i++) {
        const x = i * 26 - 20;
        const h = r.range(110, 250);
        c.fillStyle = `hsl(${r.range(200, 220)}, 14%, ${r.range(26, 38)}%)`;
        c.fillRect(x, 1024 - h, 40, h);
        c.fillStyle = '#e8c987';
        for (let y = 1040 - h; y < 1010; y += 26) if (r.chance(0.4)) c.fillRect(x + r.range(6, 24), y, 7, 10);
      }
    }),
  );
  const oak = mat('#8f6a4a', 0.5, 0, { map: wood });
  const panel = mat('#6c4a33', 0.55, 0, { map: wood });
  const floor = mat('#a98a68', 0.45, 0, { map: floorTex });
  const green = mat('#2c4a40', 0.9);
  const plaster = mat('#b9ac90', 0.9);
  const marble = mat('#b8b2a4', 0.35);
  const dark = mat('#1c211f', 0.5, 0.2);
  const brass = mat('#c0913c', 0.28, 0.92);
  const lampGreen = mat('#1f6b4c', 0.3, 0, { emissive: new THREE.Color('#1f8a5c'), emissiveIntensity: 0.35 });
  const glow = keep(new THREE.MeshBasicMaterial({ color: '#e6bd72', fog: false }));
  const sky = keep(new THREE.MeshBasicMaterial({ map: view, fog: false }));
  const paper = mat('#cfc4a4', 0.9);
  const rug = mat('#ffffff', 0.95, 0, { map: rugTex });
  const books = [mat('#6d2c2c', 0.8), mat('#29455a', 0.8), mat('#59622f', 0.8), mat('#7a5a2c', 0.8)];
  const k = new Kit(!fancy);
  const Z = -3.9;
  k.box(floor, 0, -0.05, 2, 34, 0.1, 18);
  k.box(floor, 0, -0.05, 20, 34, 0.1, 18); // seen only on an upright tablet, which stands further back
  k.box(rug, 0, 0.02, 0.4, 9.4, 0.04, 4.6);
  k.box(green, 0, 6, Z - 0.2, 34, 12, 0.3);
  k.box(panel, 0, 1.2, Z, 34, 2.4, 0.16);
  k.box(oak, 0, 2.45, Z + 0.06, 34, 0.14, 0.3, 0.03);
  k.box(oak, 0, 0.16, Z + 0.06, 34, 0.32, 0.26, 0.03);
  for (let x = -15; x <= 15; x += 1.5) k.box(oak, x, 1.3, Z + 0.1, 1.16, 1.7, 0.07, 0.03);
  k.box(plaster, 0, 9.4, Z + 0.1, 34, 0.5, 0.6, 0.05);
  for (const s of [-1, 1]) {
    // Tall sash window and heavy curtains
    const x = s * 5.6;
    k.box(oak, x, 5.75, Z + 0.02, 3, 6, 0.16, 0.03);
    k.box(sky, x, 5.75, Z + 0.09, 2.6, 5.6, 0.06);
    for (const a of [-0.45, 0.45]) k.box(oak, x + a, 5.75, Z + 0.15, 0.06, 5.6, 0.05);
    for (const y of [4.2, 5.75, 7.3]) k.box(oak, x, y, Z + 0.15, 2.6, y === 5.75 ? 0.12 : 0.06, 0.06);
    for (const a of [-1.75, 1.75]) for (let i = 0; i < 5; i++) k.put(books[0], new THREE.CylinderGeometry(0.13, 0.17, 6.3, 8), x + a + (i - 2) * 0.17, 5.7, Z + 0.3 + (i % 2) * 0.06);
    k.put(brass, new THREE.CylinderGeometry(0.05, 0.05, 4.6, 10), x, 8.95, Z + 0.34, 0, 0, Math.PI / 2);
    // Bookcases full of ledgers, further out
    const bx = s * 10.4;
    k.box(panel, bx, 3.2, Z + 0.3, 4.4, 6.4, 0.7, 0.03);
    for (let row = 0; row < 5; row++) {
      k.box(oak, bx, 0.7 + row * 1.14, Z + 0.62, 4.1, 0.07, 0.5);
      for (let i = 0; i < 24; i++) {
        const h = 0.62 + ((i * 7 + row * 3) % 5) * 0.06;
        k.box(books[(i * 3 + row) % 4], bx - 1.9 + i * 0.163, 0.74 + row * 1.14 + h / 2, Z + 0.66, 0.13, h, 0.36);
      }
    }
    // Dealers' counters with green lamps and paper
    const cx = s * 7.4;
    k.box(panel, cx, 0.55, 0.9, 1.5, 1.1, 3.2, 0.04);
    k.box(oak, cx, 1.13, 0.9, 1.7, 0.08, 3.4, 0.02);
    for (const z of [0, 1.8]) {
      k.put(brass, new THREE.CylinderGeometry(0.13, 0.16, 0.05, 16), cx, 1.2, z);
      k.put(brass, new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8), cx, 1.42, z);
      k.put(lampGreen, new THREE.CylinderGeometry(0.13, 0.13, 0.52, 16, 1, false, 0, Math.PI), cx, 1.62, z, Math.PI / 2, 0, Math.PI / 2);
      k.put(glow, new THREE.SphereGeometry(0.06, 10, 8), cx, 1.6, z);
    }
    for (let i = 0; i < 5; i++) k.box(paper, cx + s * -0.35, 1.19 + i * 0.02, 0.9 + i * 0.02, 0.46, 0.02, 0.62, 0, 0, i * 0.2);
    // Brass buffers the beam lands on if it goes too far
    k.put(brass, new THREE.CylinderGeometry(0.2, 0.28, 1.05, fancy ? 24 : 12), s * 4.55, 0.55, 0);
    k.put(dark, new THREE.CylinderGeometry(0.24, 0.24, 0.12, fancy ? 24 : 12), s * 4.55, 1.12, 0);
  }
  // The pedestal: stepped marble, a fluted column and a brass knife edge
  k.box(marble, 0, 0.14, 0, 2.2, 0.28, 1.7, 0.03);
  k.box(marble, 0, 0.38, 0, 1.7, 0.22, 1.35, 0.03);
  k.put(marble, new THREE.CylinderGeometry(0.4, 0.5, 1.45, fancy ? 28 : 14), 0, 1.2, 0);
  for (let i = 0; i < 12; i++) k.put(plaster, new THREE.CylinderGeometry(0.035, 0.045, 1.4, 6), Math.cos(i * 0.5236) * 0.44, 1.2, Math.sin(i * 0.5236) * 0.44);
  k.box(marble, 0, 1.98, 0, 1.1, 0.16, 1, 0.03);
  k.put(brass, new THREE.CylinderGeometry(0.02, 0.26, 0.26, 4), 0, 2.18, 0, 0, Math.PI / 4);
  // The rate dial's brass case
  k.put(oak, new THREE.CylinderGeometry(1.72, 1.72, 0.2, fancy ? 56 : 28), 0, DIAL.y, DIAL.z - 0.25, Math.PI / 2);
  k.put(brass, new THREE.TorusGeometry(1.58, 0.09, 12, fancy ? 64 : 32), 0, DIAL.y, DIAL.z - 0.1);
  k.box(oak, 0, DIAL.y - 1.95, DIAL.z - 0.25, 2.6, 0.5, 0.24, 0.04);
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  const plate = keep(
    painted(1024, 128, (c) => {
      c.fillStyle = '#17231f';
      c.fillRect(0, 0, 1024, 128);
      text(c, 'INTEREST RATE', 512, 68, 84, '#e6c57c', 'center', 800);
    }),
  );
  const name = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.3, 0.29)), keep(new THREE.MeshBasicMaterial({ map: plate, fog: false })));
  name.position.set(0, DIAL.y - 1.95, DIAL.z - 0.12);
  group.add(name);

  // The beam itself, in its own group so it can swing
  const b = new Kit(!fancy);
  b.box(brass, 0, 0, 0, HALF * 2, 0.16, 0.84, 0.05);
  b.box(oak, 0, 0.085, 0, HALF * 2 - 0.1, 0.03, 0.76);
  b.put(brass, new THREE.SphereGeometry(0.24, 24, 16), 0, 0, 0.44);
  for (const s of [-1, 1]) b.put(brass, new THREE.SphereGeometry(0.17, 20, 14), s * HALF, 0, 0);
  const beam = new THREE.Group();
  for (const m of b.meshes(fancy)) {
    trash.push(m.geometry);
    beam.add(m);
  }
  const scale = keep(
    painted(2048, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, '#dcb25c');
      g.addColorStop(1, '#a87a2c');
      c.fillStyle = g;
      c.fillRect(0, 0, 2048, 64);
      const X = (m: number) => 1024 + (m / HALF) * 1024;
      for (let y = 0; y <= 17; y++) for (const s of [-1, 1]) {
        c.fillStyle = 'rgba(40,24,6,0.65)';
        c.fillRect(X(s * y * REACH) - 1.5, 0, 3, y % 8 ? 14 : 26);
      }
      for (const t of TERMS_) for (const s of [-1, 1]) text(c, t === 2 ? '2 yr' : `${t} years`, X(xOf(t, s)), 42, 36, '#2a1804', 'center', 800);
    }),
  );
  const strip = new THREE.Mesh(keep(new THREE.PlaneGeometry(HALF * 2 - 0.1, 0.3)), keep(new THREE.MeshBasicMaterial({ map: scale, fog: false })));
  strip.position.set(0, -0.02, 0.435);
  beam.add(strip);
  const slab = keep(new THREE.BoxGeometry(0.78, 0.89, 0.6));
  const band = keep(new THREE.BoxGeometry(0.16, 0.95, 0.62));
  const gold = mat('#d8a93e', 0.35, 0.7);
  const needle = keep(new THREE.BoxGeometry(0.06, 1.25, 0.04).translate(0, 0.5, 0));
  return { group, beam, slab, band, gold, brass, dark, needle, mat, env, dispose: () => trash.forEach((t) => t.dispose()) };
}
type Room = ReturnType<typeof build>;

/** One place on the beam: a stack of bundles, five million (times your rank) in each. */
function Stack({ term, side, s }: { term: Term; side: 1 | -1; s: Room }) {
  const thick = THICK[term];
  const slabs = useRef<THREE.InstancedMesh>(null);
  const bands = useRef<THREE.InstancedMesh>(null);
  const ghost = useRef<THREE.Mesh>(null);
  const tagRef = useRef<THREE.Sprite>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const m = useMemo(() => new THREE.MeshStandardMaterial({ color: COLOR[term], roughness: 0.6, envMap: s.env, envMapIntensity: 0.3, fog: false }), [s, term]);
  const tag = useMemo(() => makeLabel(320, 128), []);
  const n = useRef(0);
  useEffect(() => () => {
    m.dispose();
    tag.tex.dispose();
  }, [m, tag]);
  useFrame((st, raw) => {
    const d = gilt.run;
    if (!d || !slabs.current || !bands.current || !ghost.current || !tagRef.current) return;
    const mine = Math.max(0, d.held[term] * side);
    const want = mine / 5;
    const dt = Math.min(raw, 0.1);
    n.current += Math.sign(want - n.current) * Math.min(Math.abs(want - n.current), dt * Math.max(7, Math.abs(want - n.current) * 5));
    const shown = Math.min(STACK, n.current);
    for (let i = 0; i < STACK; i++) {
      const on = Math.max(0, Math.min(1, shown - i));
      o.position.set((((i * 37) % 7) - 3) * 0.007, 0.1 + thick * (i + 0.5) + (on < 1 ? (1 - on) * 0.9 : 0), (((i * 53) % 5) - 2) * 0.01);
      o.rotation.y = (((i * 29) % 9) - 4) * 0.012;
      if (on > 0.02) o.scale.set(1, thick, 1);
      else o.scale.setScalar(0.0001);
      o.updateMatrix();
      slabs.current.setMatrixAt(i, o.matrix);
      bands.current.setMatrixAt(i, o.matrix);
    }
    slabs.current.instanceMatrix.needsUpdate = bands.current.instanceMatrix.needsUpdate = true;
    // Where the client's bonds would go
    const c = client(d);
    const here = !!c && gilt.ready && c.term === term && c.side === side;
    ghost.current.visible = here;
    if (here && c) {
      const h = (c.lots / 5) * thick;
      ghost.current.scale.set(1, h, 1);
      ghost.current.position.y = 0.1 + shown * thick + h / 2;
      (ghost.current.material as THREE.MeshBasicMaterial).opacity = 0.32 + 0.16 * Math.sin(st.clock.elapsedTime * 5);
    }
    const bank = d.phase === 'bank' && d.bank >= 1.6;
    tagRef.current.visible = gilt.ready && mine > 0 && shown > 0.5;
    tagRef.current.position.y = 0.42 + shown * thick;
    const swing = bank ? swingOf(d, term) : 0;
    paint(tag, `${mine}${bank ? Math.round(swing) : ''}`, (x) => {
      x.fillStyle = bank ? (swing >= 0 ? '#1d6b3c' : '#a32c18') : 'rgba(18,26,24,0.92)';
      x.fillRect(0, 0, 320, 128);
      text(x, bank ? gbp(swing, true) : lots(d, mine), 160, bank ? 68 : 44, bank ? 74 : 60, '#ffffff', 'center', 900, 300);
      if (!bank) text(x, YEARS[term], 160, 98, 38, '#c9d3cd', 'center', 700, 300);
    });
  });
  return (
    <group position={[xOf(term, side), 0, 0]}>
      <instancedMesh ref={slabs} args={[s.slab, m, STACK]} castShadow frustumCulled={false} />
      <instancedMesh ref={bands} args={[s.band, s.gold, STACK]} frustumCulled={false} />
      <mesh ref={ghost} visible={false}>
        <boxGeometry args={[0.8, 1, 0.62]} />
        <meshBasicMaterial color="#ffe08a" transparent opacity={0.4} depthWrite={false} fog={false} />
      </mesh>
      <sprite ref={tagRef} scale={[0.92, 0.368, 1]} renderOrder={10}>
        <spriteMaterial map={tag.tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
      {/* Tap a side of the beam to add weight there */}
      <mesh
        position={[0, 0.7, 0]}
        visible={false}
        onClick={() => {
          const d = gilt.run;
          if (!d || d.phase !== 'desk') return;
          if (!d.entry && gilt.term !== term) pickTerm(term);
          else balance(side);
        }}
      >
        <boxGeometry args={[term === 2 ? 0.95 : 1.7, 1.8, 1]} />
      </mesh>
    </group>
  );
}

/** Which side is which, hung from the ends. */
function EndSign({ side }: { side: 1 | -1 }) {
  const l = useMemo(() => {
    const k = makeLabel(384, 112);
    paint(k, 'x', (c) => {
      c.fillStyle = side > 0 ? '#1d5a49' : '#6b2a2f';
      c.fillRect(0, 0, 384, 112);
      c.strokeStyle = '#dcb25c';
      c.lineWidth = 8;
      c.strokeRect(4, 4, 376, 104);
      text(c, side > 0 ? 'YOU OWN' : 'YOU OWE', 192, 60, 62, '#fff6df', 'center', 900);
    });
    return k;
  }, [side]);
  useEffect(() => () => l.tex.dispose(), [l]);
  return (
    <mesh position={[side * 3.3, -0.42, 0.46]}>
      <planeGeometry args={[1.25, 0.365]} />
      <meshBasicMaterial map={l.tex} fog={false} />
    </mesh>
  );
}

function Beam({ s }: { s: Room }) {
  const g = useRef<THREE.Group>(null);
  const a = useRef({ v: 0, w: 0 });
  useFrame((_, raw) => {
    const d = gilt.run;
    if (!d || !g.current) return;
    const want = -TILT * Math.max(-1.08, Math.min(1.08, lean(d) / LIMIT));
    const p = a.current;
    if (useSettings.getState().reducedMotion) p.v = want;
    else
      // A heavy spring: it overshoots a little and settles
      for (let left = Math.min(raw, 0.1); left > 0; left -= 0.016) {
        const dt = Math.min(left, 0.016);
        p.w += ((want - p.v) * 34 - p.w * 5) * dt;
        p.v += p.w * dt;
      }
    g.current.rotation.z = p.v;
  });
  return (
    <group ref={g} position={[0, TOP, 0]}>
      <primitive object={s.beam} />
      {TERMS_.flatMap((t) => ([-1, 1] as const).map((side) => <Stack key={`${t}${side}`} term={t} side={side} s={s} />))}
      <EndSign side={-1} />
      <EndSign side={1} />
    </group>
  );
}

const RATE = (r: number) => ((4.25 - r) / 2) * 1.9; // needle angle
function Dial({ s }: { s: Room }) {
  const face = useMemo(() => makeLabel(512, 512), []);
  const n = useRef<THREE.Group>(null);
  const v = useRef(4.25);
  useEffect(() => () => face.tex.dispose(), [face]);
  useFrame((st, raw) => {
    const d = gilt.run;
    if (!d || !n.current) return;
    v.current += (d.rate - v.current) * Math.min(1, Math.min(raw, 0.1) * 2.6);
    // Trembles while everyone waits
    const nerves = d.phase === 'bank' && d.bank < 1.6 ? Math.sin(st.clock.elapsedTime * 31) * 0.05 : 0;
    n.current.rotation.z = RATE(v.current) + nerves;
    const hot = d.phase === 'bank' && d.bank >= 1.6 ? Math.sign(meeting(d).move) : 0;
    paint(face, `${v.current.toFixed(2)}${hot}`, (c) => {
      c.fillStyle = '#efe6cd';
      c.beginPath();
      c.arc(256, 256, 252, 0, 7);
      c.fill();
      for (let r = 2.25; r <= 6.26; r += 0.25) {
        const a = -Math.PI / 2 - RATE(r);
        const big = Math.abs(r % 1) < 0.01;
        c.strokeStyle = '#2a2a24';
        c.lineWidth = big ? 9 : 4;
        c.beginPath();
        c.moveTo(256 + Math.cos(a) * 236, 256 + Math.sin(a) * 236);
        c.lineTo(256 + Math.cos(a) * (big ? 200 : 214), 256 + Math.sin(a) * (big ? 200 : 214));
        c.stroke();
        if (big) text(c, `${r}%`, 256 + Math.cos(a) * 160, 256 + Math.sin(a) * 160, 46, '#2a2a24', 'center', 800);
      }
      c.fillStyle = hot > 0 ? '#b3321e' : hot < 0 ? '#1f6f9c' : '#1c2b26';
      c.fillRect(136, 340, 240, 100);
      text(c, `${v.current.toFixed(2)}%`, 256, 393, 72, '#fff6df', 'center', 900);
    });
  });
  return (
    <group position={[0, DIAL.y, DIAL.z]}>
      <mesh>
        <circleGeometry args={[1.52, 56]} />
        <meshBasicMaterial map={face.tex} fog={false} />
      </mesh>
      <group ref={n} position={[0, 0, 0.06]}>
        <mesh geometry={s.needle} material={s.dark} />
      </group>
      <mesh position={[0, 0, 0.1]} material={s.brass}>
        <sphereGeometry args={[0.13, 18, 12]} />
      </mesh>
    </group>
  );
}

const LOOKS = npcs.looks as unknown as Record<string, AvatarConfig>;
const FACES = ['banker', 'librarian', 'mayor', 'clerk', 'teacher', 'agent', 'gardener'];
/** The client at the counter, and the one behind. They walk in, do their business and leave. */
function Caller({ slot }: { slot: number }) {
  const g = useRef<THREE.Group>(null);
  const pack = useRef<THREE.Mesh>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  const x = useRef(-13);
  const m = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6, fog: false }), []);
  useEffect(() => () => m.dispose(), [m]);
  useFrame((_, raw) => {
    const d = gilt.run;
    if (!d || !g.current || !pack.current) return;
    const list = meeting(d).clients;
    // Each figure plays every other client
    const cur = client(d) ?? nextUp(d);
    const mine = cur && d.phase === 'desk' ? list.find((c) => c.id >= cur.id && c.id % 2 === slot && (c.state === 'here' || c.state === 'due')) : undefined;
    const goal = !mine || !gilt.ready ? -13 : mine.state === 'here' ? -2.65 : d.entry || mine.id === cur?.id || mine.at - d.t < 7 ? -5.5 : -13;
    const go = isPaused() ? 0 : Math.min(raw, 0.1) * (goal > x.current ? 5.5 : 7);
    const dx = goal - x.current;
    x.current += Math.sign(dx) * Math.min(Math.abs(dx), go);
    const walking = Math.abs(dx) > 0.03 && go > 0;
    g.current.visible = x.current > -12.8;
    g.current.position.set(x.current, 0, 1.15);
    g.current.rotation.y = walking ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : 0.45;
    anim.current.speed = walking ? 0.7 : 0;
    pack.current.visible = !!mine && mine.side > 0;
    if (mine) {
      m.color.set(COLOR[mine.term]);
      pack.current.scale.set(0.6, Math.max(0.1, Math.min(0.55, (mine.lots / 5) * 0.1)), 0.5);
    }
  });
  return (
    <group ref={g} position={[-13, 0, 1.15]}>
      <LitePerson config={LOOKS[FACES[slot]]} anim={anim} />
      <mesh ref={pack} position={[0, 0.98, 0.46]} material={m} castShadow>
        <boxGeometry />
      </mesh>
    </group>
  );
}
function Dealer({ x, z, look }: { x: number; z: number; look: string }) {
  const anim = useRef<AnimState>({ speed: 0, grounded: true, busy: true });
  return (
    <group position={[x, 0, z]} rotation={[0, x > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
      <LitePerson config={LOOKS[look]} anim={anim} />
    </group>
  );
}

export function GiltScene() {
  const gl = useThree((q) => q.gl);
  const quality = useSettings((q) => q.quality);
  const fancy = quality !== 'low';
  const s = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => s.dispose(), [s]);
  const cam = useRef({ t: gilt.ready ? 9 : 0, x: 0, up: 0, idle: 0 });

  useMemo(() => {
    rt.resetScene(GILT_SCENE);
    rt.collision.bounds = { minX: -10, maxX: 10, minZ: -5, maxZ: 10 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: GILT });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === GILT_SCENE && useUI.getState().screen === 'game') return;
        gilt.run = null;
        if (useUI.getState().worldActivity?.id === GILT) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d = gilt.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(GILT)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    gilt.ready = c.t > (calm ? 0.2 : 2);
    if (gilt.ready && !isPaused() && !busy) for (let left = Math.min(raw, 0.25); left > 0; left -= 0.05) onGilt(stepGilt(d, Math.min(left, 0.05)));
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const card = d.phase !== 'bank' && aspect > 1.2;
    c.x += ((card ? 1.25 : 0) - c.x) * Math.min(1, 3 * dt);
    // Look up at the dial while the Bank speaks
    c.up += ((d.phase === 'bank' ? 1 : 0) - c.up) * Math.min(1, 2.6 * dt);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2);
    const out = gilt.leaving ? Math.min(1, (performance.now() - gilt.leaving) / 2000) : 0;
    const far = 8.7 * Math.max(1, 1.74 / aspect) + intro * 3 + out * 1.5 + c.up * 0.5;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.13) * 0.12;
    rt.photo = { pos: [c.x + sway, 3.2 + c.up * 0.3 + intro, far], look: [c.x, 2.75 + c.up * 0.95 + intro * 1.5, 0] };
    if (gilt.leaving && performance.now() - gilt.leaving > (calm ? 500 : 1500)) endGilt();
  });

  return (
    <group>
      <primitive object={s.group} />
      <Beam s={s} />
      <Dial s={s} />
      <Caller slot={0} />
      <Caller slot={1} />
      {fancy && <Dealer x={8.7} z={0.2} look="trader" />}
      {fancy && <Dealer x={8.7} z={1.7} look="reporter" />}
      <SimFx at={[0, 3.4, 1]} scale={1.4} />
      <directionalLight position={[-5, 9, 9]} intensity={1.55} color="#ffe3b8" castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={9} shadow-camera-bottom={-7} shadow-camera-near={1} shadow-camera-far={28} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#dfe6e2" groundColor="#6a5238" intensity={0.75} />
    </group>
  );
}
