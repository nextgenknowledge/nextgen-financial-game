'use client';
/**
 * Your Startup Offer, the scene: a brick bakery loft over San Francisco Bay where every startup is a
 * pie. Gold is your slice, berry is the investors', and the rest belongs to the founders and the team.
 * The pie you join moves to the big stand, a ring of 48 months closes around it, your slice fills with
 * gold as you earn it, and the stacks of cash in front run down. At the end the investors are served
 * first. Your slice is drawn bigger than it is, or you could not see it. Rules: startupOffer.ts.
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
import { CLIFF, MONTHS, chapter, ifBig, ifMeh, knows, runway, stepCareer, vested, vestedAt, type Career, type Offer } from '@/game/sims/startupOffer';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight, walnut } from './deskModels';
import { OFFER, OFFER_SCENE, cash, endOffer, mil, offer, onOffer, take, thin } from './offerRun';

const TABLE = 1.02;
const R = 1.05;
const SEG = 48;
const TALL = { seed: 0.3, growth: 0.52, late: 0.8 };
const FLAVOUR = ['#a8402e', '#c98a2c', '#7d5a8c'];

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.35, fog: false, ...o }));
  const wood = keep(walnut());
  const boards = keep(walnut());
  boards.repeat.set(4, 7);
  boards.rotation = Math.PI / 2;
  const brickTex = keep(
    painted(512, 512, (c, r) => {
      c.fillStyle = '#8d8272';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 16; y++)
        for (let x = -1; x < 8; x++) {
          c.fillStyle = `hsl(${r.range(8, 18)}, ${r.range(34, 48)}%, ${r.range(30, 43)}%)`;
          c.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
          c.fillStyle = 'rgba(255,230,200,0.07)';
          c.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 5);
        }
    }),
  );
  brickTex.repeat.set(5, 2);
  // The bay: a red suspension bridge, fog, and painted houses climbing the hill
  const view = keep(
    painted(2048, 640, (c, r) => {
      const g = c.createLinearGradient(0, 0, 0, 640);
      g.addColorStop(0, '#6f9fc4');
      g.addColorStop(0.6, '#c9dbe0');
      g.addColorStop(1, '#e9d9bd');
      c.fillStyle = g;
      c.fillRect(0, 0, 2048, 640);
      c.fillStyle = '#6f8a72';
      c.beginPath();
      c.moveTo(0, 430);
      for (let x = 0; x <= 2048; x += 32) c.lineTo(x, 330 + Math.sin(x / 260) * 50 + Math.sin(x / 90) * 14);
      c.lineTo(2048, 430);
      c.fill();
      c.fillStyle = '#4f7f95';
      c.fillRect(0, 420, 2048, 220);
      c.strokeStyle = '#b8432c';
      c.fillStyle = '#b8432c';
      c.fillRect(120, 392, 1500, 12);
      for (const x of [480, 1180]) {
        c.fillRect(x, 160, 16, 270);
        c.fillRect(x + 34, 160, 16, 270);
        for (const y of [176, 230, 290]) c.fillRect(x, y, 50, 10);
      }
      c.lineWidth = 6;
      for (const [a, b, m, d] of [[120, 505, 300, 380], [505, 1205, 855, 400], [1205, 1620, 1400, 380]] as number[][]) {
        c.beginPath();
        c.moveTo(a, a === 120 ? 392 : 164);
        c.quadraticCurveTo(m, a === 505 ? d * 1.45 : d, b, b === 1620 ? 392 : 164);
        c.stroke();
      }
      for (let i = 0; i < 16; i++) {
        c.fillStyle = `rgba(244,246,246,${r.range(0.12, 0.34)})`;
        c.beginPath();
        c.ellipse(r.next() * 2048, r.range(380, 450), r.range(120, 300), r.range(14, 36), 0, 0, 7);
        c.fill();
      }
      const pastel = ['#e3b7a0', '#a9c4b8', '#e2d09a', '#b9b5cf', '#d99a8d', '#c9d4d8'];
      for (let i = 0; i < 40; i++) {
        const x = i * 54 - 10;
        const y = 500 - Math.sin(i / 7) * 34 + r.range(0, 24);
        c.fillStyle = r.pick(pastel);
        c.fillRect(x, y, 50, 200);
        c.fillStyle = '#5c4a42';
        c.beginPath();
        c.moveTo(x - 3, y);
        c.lineTo(x + 25, y - 30);
        c.lineTo(x + 53, y);
        c.fill();
        c.fillStyle = '#4a5a66';
        for (const a of [9, 30]) for (const q of [18, 58, 98]) c.fillRect(x + a, y + q, 11, 20);
      }
    }),
  );
  const brick = mat('#d8cec2', 0.9, 0, { map: brickTex });
  const floor = mat('#b99b78', 0.5, 0, { map: boards });
  const oak = mat('#a47c55', 0.5, 0, { map: wood });
  const dark = mat('#25211e', 0.5, 0.3);
  const steel = mat('#a3a8a8', 0.3, 0.8);
  const brass = mat('#c0913c', 0.3, 0.9);
  const cream = mat('#e2d6bd', 0.75);
  const cloth = mat('#5f7f86', 0.95);
  const crustM = mat('#c58a48', 0.75);
  const sky = keep(new THREE.MeshBasicMaterial({ map: view, fog: false }));
  const fire = keep(new THREE.MeshBasicMaterial({ color: '#ff9a3c', fog: false }));
  const bulb = keep(new THREE.MeshBasicMaterial({ color: '#ffe3a6', fog: false }));
  const leaf = mat('#4c7a45', 0.8);
  const k = new Kit(!fancy);
  const Z = -4.6;
  k.box(floor, 0, -0.05, 2, 32, 0.1, 19);
  k.box(brick, 0, 0.7, Z, 32, 1.4, 0.3);
  k.box(brick, 0, 8.6, Z, 32, 2.4, 0.3);
  k.box(sky, 0, 4.4, Z - 0.3, 21, 6.2, 0.05);
  for (const s of [-1, 1]) k.box(brick, s * 12.4, 4.4, Z, 7.4, 6.2, 0.3);
  k.box(oak, 0, 1.45, Z + 0.15, 18.2, 0.14, 0.6, 0.03);
  for (let x = -8.7; x <= 8.71; x += 2.9) k.box(dark, x, 4.4, Z + 0.05, 0.13, 6, 0.16);
  for (const y of [3.4, 5.4]) k.box(dark, 0, y, Z + 0.05, 17.6, 0.08, 0.12);
  // Oven on the left, shelves of baking on the right
  k.box(brick, -9.6, 2.3, Z + 1, 3.6, 4.6, 1.8, 0.04);
  k.box(dark, -9.6, 1.95, Z + 1.92, 2.3, 1.5, 0.06, 0.04);
  k.box(fire, -9.6, 1.75, Z + 1.96, 1.9, 0.9, 0.04);
  for (let i = -3; i <= 3; i++) k.box(dark, -9.6 + i * 0.3, 1.75, Z + 2, 0.05, 1.0, 0.04);
  k.box(oak, -9.6, 3.1, Z + 2, 2.9, 0.18, 0.3, 0.03);
  for (let row = 0; row < 4; row++) {
    k.box(oak, 9.6, 0.8 + row * 1.05, Z + 0.75, 3.8, 0.09, 0.9, 0.02);
    for (let i = 0; i < 6; i++) {
      const x = 8 + i * 0.63;
      if ((i + row) % 3) k.put(crustM, new THREE.CylinderGeometry(0.24, 0.18, 0.16, 14), x, 0.94 + row * 1.05, Z + 0.85);
      else k.put(crustM, new THREE.SphereGeometry(0.2, 12, 8), x, 0.98 + row * 1.05, Z + 0.85);
    }
  }
  for (const x of [7.7, 11.5]) k.box(oak, x, 2.2, Z + 0.75, 0.12, 4.4, 0.9, 0.02);
  // Lamps on long cords, and pots on the sill
  for (const x of [-4.6, 0, 4.6]) {
    k.put(dark, new THREE.CylinderGeometry(0.018, 0.018, 3.6, 6), x, 7.4, -1.4);
    k.put(brass, new THREE.CylinderGeometry(0.09, 0.42, 0.34, fancy ? 24 : 12), x, 5.5, -1.4);
    k.put(bulb, new THREE.SphereGeometry(0.13, 12, 8), x, 5.32, -1.4);
  }
  for (const x of [-7.4, -3.2, 3.4, 7.2]) {
    k.put(crustM, new THREE.CylinderGeometry(0.2, 0.15, 0.32, 12), x, 1.68, Z + 0.25);
    for (let i = 0; i < 5; i++) k.put(leaf, new THREE.SphereGeometry(0.15, 8, 6), x + Math.cos(i * 1.3) * 0.15, 1.98 + (i % 3) * 0.1, Z + 0.25 + Math.sin(i * 1.3) * 0.12);
  }
  // The long bench
  k.box(oak, 0, TABLE - 0.08, 0.1, 11.6, 0.16, 3.7, 0.04);
  k.box(cloth, 0, TABLE + 0.005, 0.1, 10.9, 0.01, 1.5);
  for (const x of [-5.3, 5.3]) for (const z of [-1.4, 1.6]) k.box(dark, x, 0.47, z, 0.16, 0.94, 0.16);
  k.box(oak, 0, 0.32, 0.1, 10.8, 0.08, 2.9, 0.02);
  for (const [x, z] of [[-3, 0.2], [-1.6, -0.5], [2.4, 0.3], [3.6, -0.4]]) k.put(cream, new THREE.CylinderGeometry(0.42, 0.36, 0.55, 16), x, 0.64, z);
  k.box(steel, 6.7, 0.5, 0.6, 1.2, 1, 2.2, 0.05);
  k.box(oak, 6.7, 1.04, 0.6, 1.3, 0.08, 2.3, 0.02);
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  const crust = { rim: new THREE.TorusGeometry(R + 0.03, 0.085, 10, fancy ? SEG : 28), side: new THREE.CylinderGeometry(R + 0.05, R - 0.14, 1, fancy ? SEG : 28, 1, true) };
  keep(crust.rim);
  keep(crust.side);
  return {
    group,
    crust,
    crustM,
    berry: mat('#5a2c6e', 0.45),
    gold: mat('#f0b429', 0.3, 0.45, { emissive: new THREE.Color('#a86a00'), emissiveIntensity: 0.25 }),
    ghost: keep(new THREE.MeshStandardMaterial({ color: '#f7d58a', transparent: true, opacity: 0.42, roughness: 0.5, fog: false, depthWrite: false })),
    fills: FLAVOUR.map((c) => mat(c, 0.5)),
    ash: mat('#5b5650', 0.95),
    steel,
    brass,
    green: mat('#4f8f58', 0.8),
    band: mat('#e9dfbd', 0.8),
    tick: keep(new THREE.BoxGeometry(0.17, 0.06, 0.24)),
    bill: keep(new THREE.BoxGeometry(0.5, 0.075, 0.26)),
    plate: keep(new THREE.CylinderGeometry(R + 0.28, R + 0.18, 0.05, fancy ? SEG : 28)),
    stem: keep(new THREE.CylinderGeometry(0.2, 0.42, 0.3, 20)),
    dispose: () => trash.forEach((t) => t.dispose()),
  };
}
type Room = ReturnType<typeof build>;

/** A wedge one unit tall, its point at the middle, from angle a and `w` wide. */
function wedge(a: number, w: number) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  const n = Math.max(3, Math.ceil((w / (Math.PI * 2)) * SEG));
  for (let i = 0; i <= n; i++) s.lineTo(Math.cos(a + (w * i) / n) * R, Math.sin(a + (w * i) / n) * R);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
}
/** Your slice as drawn, in radians: far bigger than life. */
const wide = (slice: number) => Math.min(0.85, 0.16 + Math.sqrt(slice) * 5);
/** It faces the camera. */
const FACE = -Math.PI / 2;

function Pie({ i, s }: { i: number; s: Room }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const side = useRef<THREE.Mesh>(null);
  const rim = useRef<THREE.Mesh>(null);
  const parts = useRef<Record<string, THREE.Mesh | null>>({});
  const yours = useRef<THREE.Group>(null);
  const theirs = useRef<THREE.Group>(null);
  const tag = useMemo(() => makeLabel(384, 144), []);
  const served = useMemo(() => makeLabel(384, 144), []);
  const tagRef = useRef<THREE.Sprite>(null);
  const servedRef = useRef<THREE.Sprite>(null);
  const stack = useRef<THREE.InstancedMesh>(null);
  const m = useRef({ x: 0, size: 1, tall: 0.4, you: 0, got: 0, inv: 0, key: '', job: -1, lift: 0, first: 0 });
  const o3 = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => () => {
    tag.tex.dispose();
    served.tex.dispose();
    for (const p of Object.values(parts.current)) p?.geometry.dispose();
  }, [tag, served]);
  useFrame((st, raw) => {
    const d = offer.run;
    if (!d || !root.current || !body.current) return;
    const c = chapter(d);
    const o = c.offers[i];
    const w = m.current;
    const dt = isPaused() ? 0 : Math.min(raw, 0.1);
    const chosen = c.pick === i;
    const away = c.pick !== null && !chosen;
    const spot = (i - 1) * 3.55;
    if (w.job !== d.i) Object.assign(w, { job: d.i, x: spot + 14, size: 1, tall: TALL[o.stage], you: 0, got: 0, inv: 0, lift: 0, first: 0 });
    const ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k);
    w.x = ease(w.x, chosen ? 0 : away ? spot + Math.sign(spot || (c.pick! > i ? -1 : 1)) * 12 : spot, 3.4);
    w.size = ease(w.size, chosen ? 1.32 : offer.over === i && c.pick === null ? 1.08 : 1, 5);
    root.current.visible = Math.abs(w.x) < 13;
    root.current.position.set(w.x, TABLE, 0);
    root.current.scale.setScalar(w.size);

    const strong = chosen && d.known && c.strong;
    const weak = chosen && d.known && !c.strong;
    const over = chosen && (d.phase === 'exit' || d.phase === 'done');
    const reveal = over && (d.phase === 'done' || d.exit > 1.4);
    const ending = d.shut ? 'shut' : c.ending;
    // The pie rises with the company's value, and sags as the cash runs out
    const base = TALL[o.stage];
    const sag = weak ? 1 - 0.55 * Math.min(1, Math.max(0, (d.month - c.news) / Math.max(1, c.end - c.news))) : 1;
    const tall = reveal ? (ending === 'big' ? 1.25 : ending === 'meh' ? base * 0.75 : 0.07) : strong && d.month > c.news + 2 ? Math.min(1.1, base * 1.7) : base * sag;
    w.tall = ease(w.tall, tall, 3);
    const seen = knows(d, o, 'shares');
    const you = seen ? wide(o.slice * (1 + (chosen ? d.more : 0)) * (strong && d.month > c.news + 2 ? 0.8 : 1)) : 0.4;
    w.you = ease(w.you, you, 5);
    const inv = Math.PI * 2 * Math.min(0.72, o.held + (strong && d.month > c.news + 2 ? 0.16 : 0));
    w.inv = ease(w.inv, inv, 4);
    const got = chosen ? (over ? (d.left !== null && !d.bought ? 0 : vested(d)) : vestedAt(d.month) * (1 + d.more) - d.sold) / (1 + d.more) : 0;
    w.got = ease(w.got, Math.max(0, got), 6);
    const key = `${w.you.toFixed(2)}|${w.inv.toFixed(2)}|${w.got.toFixed(2)}`;
    if (key !== w.key) {
      w.key = key;
      const a = FACE - w.you / 2;
      const set = (name: string, from: number, width: number) => {
        const mesh = parts.current[name];
        if (!mesh) return;
        mesh.geometry.dispose();
        mesh.visible = width > 0.01;
        mesh.geometry = wedge(from, Math.max(0.01, width));
      };
      set('ghost', a + w.you * w.got, w.you * (1 - w.got));
      set('gold', a, w.you * w.got);
      set('inv', a + w.you, w.inv);
      set('team', a + w.you + w.inv, Math.PI * 2 - w.you - w.inv);
    }
    const dead = reveal && ending === 'shut';
    for (const [name, mesh] of Object.entries(parts.current)) if (mesh) mesh.material = dead && !(name === 'gold') ? s.ash : name === 'ghost' ? s.ghost : name === 'gold' ? (dead ? s.ash : s.gold) : name === 'inv' ? s.berry : s.fills[i];
    if (parts.current.ghost) parts.current.ghost.visible = !over && w.got < 0.99;
    for (const mesh of Object.values(parts.current)) if (mesh) mesh.scale.y = w.tall;
    if (side.current) {
      side.current.scale.y = Math.max(0.07, w.tall * 0.86);
      side.current.position.y = (w.tall * 0.86) / 2;
      side.current.material = dead ? s.ash : s.crustM;
    }
    if (rim.current) {
      rim.current.position.y = w.tall * 0.86;
      rim.current.material = dead ? s.ash : s.crustM;
    }
    // Serving: the investors' piece lifts first, yours after it
    const mine = ending === 'big' ? ifBig(o) : ending === 'meh' ? ifMeh(o) : 0;
    const pays = reveal && mine > 0 && w.got > 0.02;
    w.first = ease(w.first, reveal && ending !== 'shut' ? 1 : 0, 3.2);
    w.lift = ease(w.lift, pays && (d.phase === 'done' || d.exit > 2.6) ? 1 : 0, 3.4);
    if (theirs.current) theirs.current.position.set(w.first * 0.5, w.first * 0.42, -w.first * 0.1);
    if (yours.current) yours.current.position.set(0, w.lift * 0.75, 0.13 + w.lift * 0.7);
    if (servedRef.current) {
      servedRef.current.visible = w.first > 0.4;
      servedRef.current.position.set(1.3, w.tall * 0.5 + 0.75, 0.2);
      paint(served, `${ending}${o.id}${d.i}`, (x) => {
        x.fillStyle = '#4a2260';
        x.fillRect(0, 0, 384, 144);
        text(x, 'INVESTORS FIRST', 192, 40, 38, '#e6d2ef', 'center', 800, 360);
        const v = ending === 'big' ? o.goal : o.value * 0.7;
        text(x, mil(Math.max(1, Math.round(ending === 'big' ? v * (1 - (1 - o.held) * o.keep) : Math.min(v, Math.max(o.first, v * o.held))))), 192, 98, 66, '#ffffff', 'center', 900, 360);
      });
    }
    if (tagRef.current) {
      tagRef.current.visible = offer.ready && !(over && !reveal);
      if (reveal && !(ending === 'shut')) tagRef.current.position.set(-1.3, w.tall * 0.5 + 0.75, 0.6);
      else tagRef.current.position.set(0, w.tall + 0.5, 0.55);
      const line = dead ? ['Shut down', '$0'] : reveal ? ['YOUR SLICE', cash(mine * Math.max(0, d.left !== null && !d.bought ? 0 : vested(d)))] : seen ? ['YOUR SLICE', thin(o.slice * (1 + (chosen ? d.more : 0)) * (strong && d.month > c.news + 2 ? 0.8 : 1))] : ['YOUR SLICE', '?'];
      paint(tag, line.join() + dead, (x) => {
        x.fillStyle = dead ? '#3b3733' : '#f5bf3a';
        x.fillRect(0, 0, 384, 144);
        text(x, line[0], 192, 40, 40, dead ? '#d8d0c4' : '#4a3000', 'center', 800, 360);
        text(x, line[1], 192, 98, 70, dead ? '#ffffff' : '#231600', 'center', 900, 360);
      });
    }
    if (stack.current) {
      // Pay, as a pile of notes beside each offer
      const n = c.pick === null ? Math.round((o.pay - 66) / 6) : 0;
      for (let b = 0; b < 14; b++) {
        o3.position.set(1.42 + ((b * 5) % 3) * 0.012, 0.05 + b * 0.08, 0.92);
        o3.rotation.y = ((b * 7) % 5) * 0.05 - 0.1;
        o3.scale.setScalar(b < n ? 1 : 0.0001);
        o3.updateMatrix();
        stack.current.setMatrixAt(b, o3.matrix);
      }
      stack.current.instanceMatrix.needsUpdate = true;
    }
    body.current.rotation.y = c.pick === null ? Math.sin(st.clock.elapsedTime * 0.7 + i * 2) * 0.12 : 0;
  });
  const part = (name: string) => <mesh ref={(x) => void (parts.current[name] = x)} castShadow receiveShadow />;
  return (
    <group ref={root}>
      <mesh geometry={s.plate} material={s.steel} position={[0, 0.03, 0]} castShadow />
      <group ref={body} position={[0, 0.06, 0]}>
        <mesh ref={side} geometry={s.crust.side} material={s.crustM} castShadow />
        <mesh ref={rim} geometry={s.crust.rim} material={s.crustM} rotation={[Math.PI / 2, 0, 0]} castShadow />
        {part('team')}
        <group ref={theirs}>{part('inv')}</group>
        <group ref={yours}>
          {part('gold')}
          {part('ghost')}
        </group>
        <sprite ref={tagRef} scale={[1.05, 0.394, 1]} renderOrder={10} visible={false}>
          <spriteMaterial map={tag.tex} depthTest={false} depthWrite={false} toneMapped={false} />
        </sprite>
        <sprite ref={servedRef} scale={[1.05, 0.394, 1]} renderOrder={9} visible={false}>
          <spriteMaterial map={served.tex} depthTest={false} depthWrite={false} toneMapped={false} />
        </sprite>
      </group>
      <instancedMesh ref={stack} args={[s.bill, s.green, 14]} frustumCulled={false} castShadow />
      <mesh
        position={[0, 0.5, 0]}
        visible={false}
        onPointerEnter={() => (offer.over = i)}
        onPointerLeave={() => (offer.over = null)}
        onClick={() => offer.run?.entry && take(i)}
      >
        <cylinderGeometry args={[1.35, 1.35, 1.5, 12]} />
      </mesh>
    </group>
  );
}

/** Four years around the pie, one block a month, and the company's cash in front. */
function Months({ s }: { s: Room }) {
  const ring = useRef<THREE.InstancedMesh>(null);
  const notes = useRef<THREE.InstancedMesh>(null);
  const root = useRef<THREE.Group>(null);
  const flags = useRef<THREE.Group>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const c = useMemo(() => new THREE.Color(), []);
  const m = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.5, fog: false }), []);
  const labels = useMemo(
    () =>
      ['1 year', '2 years', '3 years', '4 years'].map((t) => {
        const l = makeLabel(224, 80);
        paint(l, t, (x) => {
          x.fillStyle = '#23201d';
          x.fillRect(0, 0, 224, 80);
          text(x, t, 112, 43, 50, '#ffe2a0', 'center', 800, 206);
        });
        return l;
      }),
    [],
  );
  const show = useRef(0);
  useEffect(() => () => {
    m.dispose();
    labels.forEach((l) => l.tex.dispose());
  }, [m, labels]);
  useFrame((_, raw) => {
    const d = offer.run;
    if (!d || !ring.current || !notes.current || !root.current) return;
    const on = d.phase === 'years' || d.phase === 'ask' || d.phase === 'buy';
    show.current += ((on ? 1 : 0) - show.current) * Math.min(1, Math.min(raw, 0.1) * 4);
    root.current.visible = show.current > 0.03;
    if (!root.current.visible) return;
    for (let k = 0; k < MONTHS; k++) {
      const a = Math.PI / 2 - ((k + 0.5) / MONTHS) * Math.PI * 2;
      const done = k < d.month;
      const now = Math.floor(d.month) === k;
      o.position.set(Math.cos(a) * 1.93, TABLE + 0.04 + (now ? 0.08 : 0), Math.sin(a) * 1.93);
      o.rotation.set(0, -a + Math.PI / 2, 0);
      o.scale.set(1, show.current * (now ? 3 : 1), 1);
      o.updateMatrix();
      ring.current.setMatrixAt(k, o.matrix);
      // Worked but not yet yours until the first year is in
      ring.current.setColorAt(k, c.set(now ? '#ffffff' : done ? (d.month >= CLIFF ? '#f0b429' : '#d8c9a0') : '#57504a'));
    }
    ring.current.instanceMatrix.needsUpdate = true;
    if (ring.current.instanceColor) ring.current.instanceColor.needsUpdate = true;
    const left = runway(d);
    for (let k = 0; k < 18; k++) {
      o.position.set(-2.55 + (k % 6) * 0.57 - 0.9, TABLE + 0.05 + Math.floor(k / 6) * 0.09, 1.55);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(k < left ? show.current : 0.0001);
      o.updateMatrix();
      notes.current.setMatrixAt(k, o.matrix);
    }
    notes.current.instanceMatrix.needsUpdate = true;
    if (flags.current) flags.current.visible = show.current > 0.7;
  });
  return (
    <group ref={root} visible={false}>
      <instancedMesh ref={ring} args={[s.tick, m, MONTHS]} frustumCulled={false} castShadow />
      <instancedMesh ref={notes} args={[s.bill, s.green, 18]} frustumCulled={false} castShadow />
      <group ref={flags}>
        {labels.map((l, k) => {
          const a = Math.PI / 2 - ((k + 1) / 4) * Math.PI * 2;
          return (
            <sprite key={k} position={[Math.cos(a) * 2.35, TABLE + 0.32, Math.sin(a) * 2.35]} scale={[0.67, 0.24, 1]} renderOrder={8}>
              <spriteMaterial map={l.tex} depthTest={false} depthWrite={false} toneMapped={false} />
            </sprite>
          );
        })}
      </group>
    </group>
  );
}

const LOOKS = npcs.looks as unknown as Record<string, AvatarConfig>;
const FACES = ['teacher', 'gardener', 'clerk', 'agent', 'trader', 'librarian', 'reporter', 'mayor', 'banker'];
/** The founder stands behind their pie. */
function Founder({ i, job }: { i: number; job: number }) {
  const g = useRef<THREE.Group>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  const x = useRef((i - 1) * 3.55 + 10);
  useFrame((_, raw) => {
    const d = offer.run;
    if (!d || !g.current) return;
    const c = chapter(d);
    const mine = d.i === job;
    if (!mine) {
      g.current.visible = false;
      x.current = (i - 1) * 3.55 + 10;
      return;
    }
    const gone = c.pick === i && (d.shut || (d.phase === 'done' && c.ending === 'shut'));
    const to = c.pick === null ? (i - 1) * 3.55 : c.pick === i && !gone ? 1.5 : 13 * (i > 0 ? 1 : -1);
    const dx = to - x.current;
    const go = Math.sign(dx) * Math.min(Math.abs(dx), Math.min(raw, 0.1) * 6);
    x.current += go;
    const walk = Math.abs(dx) > 0.05;
    anim.current.speed = walk ? 0.8 : 0;
    g.current.visible = Math.abs(x.current) < 12.5;
    g.current.position.set(x.current, 0, -2.35);
    g.current.rotation.y = walk ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : c.pick === i ? -0.3 : 0;
  });
  return (
    <group ref={g} visible={false}>
      <LitePerson config={LOOKS[FACES[(job * 3 + i) % FACES.length]]} anim={anim} />
    </group>
  );
}

export function OfferScene() {
  const gl = useThree((q) => q.gl);
  const quality = useSettings((q) => q.quality);
  const fancy = quality !== 'low';
  const s = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => s.dispose(), [s]);
  const cam = useRef({ t: offer.ready ? 9 : 0, x: 0, near: 0, idle: 0 });

  useMemo(() => {
    rt.resetScene(OFFER_SCENE);
    rt.collision.bounds = { minX: -10, maxX: 10, minZ: -5, maxZ: 10 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: OFFER });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === OFFER_SCENE && useUI.getState().screen === 'game') return;
        offer.run = null;
        if (useUI.getState().worldActivity?.id === OFFER) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d: Career | null = offer.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(OFFER)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    offer.ready = c.t > (calm ? 0.2 : 2);
    if (offer.ready && !isPaused() && !busy) for (let left = Math.min(raw, 0.25); left > 0; left -= 0.05) onOffer(stepCareer(d, Math.min(left, 0.05)));
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const choosing = chapter(d).pick === null;
    c.near += ((choosing ? 0 : 1) - c.near) * Math.min(1, 2.8 * dt);
    c.x += ((choosing || d.phase === 'exit' ? 0 : 1.35) - c.x) * Math.min(1, 3 * dt);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2);
    const out = offer.leaving ? Math.min(1, (performance.now() - offer.leaving) / 2000) : 0;
    const wideShot = Math.max(1, 2 / aspect);
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.13) * 0.1;
    const L = THREE.MathUtils.lerp;
    // The offers sit low on the screen, so aim below the table while choosing
    rt.photo = { pos: [c.x + sway, L(4.6, 5.1, c.near) + intro, L(7.9 * wideShot, 5.9 * Math.max(1, 1.5 / aspect), c.near) + intro * 3 + out * 2], look: [c.x, L(0.15, 1.15, c.near) + intro * 1.6, 0] };
    if (offer.leaving && performance.now() - offer.leaving > (calm ? 500 : 1500)) endOffer();
  });

  return (
    <group>
      <color attach="background" args={['#4a3a30']} />
      <primitive object={s.group} />
      {[0, 1, 2].map((i) => (
        <Pie key={i} i={i} s={s} />
      ))}
      <Months s={s} />
      {[0, 1, 2].flatMap((job) => [0, 1, 2].map((i) => <Founder key={`${job}${i}`} job={job} i={i} />))}
      <SimFx at={[0, 2.4, 1.8]} scale={1.2} />
      <directionalLight position={[-4, 9, 7]} intensity={1.6} color="#ffe6bf" castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={8} shadow-camera-bottom={-6} shadow-camera-near={1} shadow-camera-far={26} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#e6eef2" groundColor="#7a5c40" intensity={0.85} />
    </group>
  );
}
export type { Offer };
