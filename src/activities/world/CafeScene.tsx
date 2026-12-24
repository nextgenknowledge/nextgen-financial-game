'use client';
/**
 * Corner Café Cash Flow, the scene: the café on its corner, and in front of it a glass tank holding all
 * the money it has. Bills roll in along the left pipe and what clients owe along the right one; how
 * far away a capsule is shows how many weeks are left. Rules: src/game/sims/cafeCash.ts.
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
import { makeRng } from '@/game/rng';
import type { AnimState } from '@/world/Avatar';
import { LitePerson } from '@/world/LitePerson';
import { salesAt, type Flow } from '@/game/sims/cafeCash';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight, walnut } from './deskModels';
import { CAFE, CAFE_SCENE, cafe, cash, endCafe, onCafe, openOffer, pickFlow, stepCafe } from './cafeRun';

const TANK = { x: 0, z: 1.6, r: 1.15, floor: 0.62, h: 3.5, full: 14000 };
const PIPE_Y = 1.35;
const WEEK = 1.34;
const MOUTH = 1.55;
const SLOTS = 14;
const COINS = 26;
const levelOf = (v: number) => TANK.h * Math.max(0, Math.min(1, v / TANK.full));

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.4, fog: false, ...o }));
  const r = makeRng(12);
  const brickTex = keep(
    painted(512, 512, (c, g) => {
      c.fillStyle = '#b9a28c';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 32; y++)
        for (let x = -1; x < 12; x++) {
          c.fillStyle = `hsl(${g.range(10, 18)}, ${g.range(34, 46)}%, ${g.range(34, 45)}%)`;
          c.fillRect(x * 46 + (y % 2) * 23 + 2, y * 16 + 2, 42, 12);
        }
    }),
  );
  brickTex.repeat.set(0.42, 0.42);
  const stoneTex = keep(
    painted(512, 512, (c, g) => {
      c.fillStyle = '#8f8a80';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const l = g.range(62, 71);
          c.fillStyle = `hsl(38, 9%, ${l}%)`;
          c.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
          for (let i = 0; i < 90; i++) {
            c.fillStyle = `rgba(${g.chance(0.5) ? '255,255,255' : '50,45,40'},0.08)`;
            c.fillRect(x * 128 + g.range(3, 122), y * 128 + g.range(3, 122), 2, 2);
          }
        }
    }),
  );
  stoneTex.repeat.set(9, 3.5);
  const wood = keep(walnut());
  const brick = mat('#ffffff', 0.92, 0, { map: brickTex });
  const cream = mat('#b0a48a', 0.85);
  const green = mat('#2f4f43', 0.55);
  const dark = mat('#23292b', 0.6, 0.2);
  const steel = mat('#9aa3a6', 0.3, 0.85);
  const brass = mat('#c49a4a', 0.3, 0.9);
  const oak = mat('#c9a57c', 0.6, 0, { map: wood });
  const inner = mat('#b08c5c', 0.95, 0, { emissive: new THREE.Color('#ffb765'), emissiveIntensity: 0.12 });
  const lamp = keep(new THREE.MeshBasicMaterial({ color: '#dcae62', fog: false }));
  const leaf = mat('#4d7a40', 0.85);
  const red = mat('#a63a2a', 0.65);
  const road = mat('#4a4e52', 0.95);
  const white = mat('#bdb7a8', 0.8);
  const k = new Kit(!fancy);
  // Brick has to tile by size, so its faces take their texture from where they are
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + z : p.getX(i) + x, Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i) + y);
    k.put(brick, g, x, y, z);
  };
  const B = -2.4; // shopfront
  // Ground floor: brick piers round a wide open front, with the room behind it
  wall(-5.2, 1.55, B - 1.6, 0.7, 3.1, 3.4);
  wall(5.2, 1.55, B - 1.6, 0.7, 3.1, 3.4);
  wall(0, 1.55, B - 3.25, 10, 3.1, 0.2);
  wall(0, 4.55, B - 1.6, 11.1, 2.3, 3.4);
  k.box(inner, 0, 1.5, B - 3.1, 9.7, 3, 0.05);
  k.box(oak, 0, 0.11, B - 1.6, 9.8, 0.06, 3.2);
  k.box(cream, 0, 3.05, B - 1.6, 9.8, 0.08, 3.2);
  k.box(green, 0, 3.32, B + 0.12, 11.2, 0.62, 0.22, 0.03);
  k.box(cream, 0, 5.78, B - 1.6, 11.5, 0.24, 3.8, 0.04);
  k.box(cream, 0, 3.68, B - 1.55, 11.3, 0.1, 3.6);
  for (const x of [-4, -2, 0, 2, 4]) {
    k.box(cream, x, 4.7, B + 0.1, 1.06, 1.5, 0.08);
    k.box(dark, x, 4.7, B + 0.13, 0.9, 1.34, 0.06);
    k.box(x % 4 ? lamp : inner, x, 4.7, B + 0.15, 0.82, 1.26, 0.04);
    k.box(cream, x, 4.7, B + 0.18, 0.05, 1.3, 0.04);
    k.box(cream, x, 4.75, B + 0.18, 0.84, 0.05, 0.04);
    k.box(dark, x, 4.02, B + 0.3, 1, 0.2, 0.26, 0.03);
    for (let i = 0; i < 7; i++) k.put(i % 3 ? leaf : red, new THREE.SphereGeometry(r.range(0.07, 0.11), 7, 5), x - 0.4 + i * 0.13, 4.16 + r.range(0, 0.06), B + 0.32);
  }
  // Striped awning
  for (let i = 0; i < 22; i++) k.box(i % 2 ? red : white, -5.04 + i * 0.48, 2.78, B + 0.72, 0.48, 0.04, 1.36, 0, 0.42);
  for (let i = 0; i < 22; i++) k.box(i % 2 ? red : white, -5.04 + i * 0.48, 2.42, B + 1.34, 0.48, 0.2, 0.03);
  // Counter, machine, pastry case, shelves of cups
  k.box(green, -0.6, 0.6, B - 0.9, 6.4, 1, 0.6, 0.03);
  k.box(oak, -0.6, 1.13, B - 0.88, 6.6, 0.07, 0.74, 0.02);
  for (let i = 0; i < 11; i++) k.box(dark, -3.6 + i * 0.6, 0.6, B - 0.59, 0.02, 0.86, 0.02);
  k.box(steel, -2.3, 1.42, B - 0.95, 1.2, 0.5, 0.5, 0.04);
  k.box(red, -2.3, 1.7, B - 0.95, 1.26, 0.08, 0.54, 0.03);
  for (const x of [-2.6, -2.3, -2]) k.put(dark, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), x, 1.36, B - 0.66);
  k.box(white, 1.2, 1.36, B - 0.9, 1.5, 0.4, 0.5, 0.03);
  for (let i = 0; i < 8; i++) k.put(i % 2 ? oak : brass, new THREE.SphereGeometry(0.08, 10, 7), 0.62 + i * 0.165, 1.6, B - 0.8);
  k.box(dark, -0.6, 1.3, B - 0.85, 0.36, 0.28, 0.28, 0.03);
  for (let y = 0; y < 2; y++) {
    k.box(oak, -0.6, 1.95 + y * 0.5, B - 2.95, 6, 0.05, 0.3);
    for (let i = 0; i < 26; i++) if ((i * 5 + y) % 7) k.put([white, red, green, brass][(i + y) % 4], new THREE.CylinderGeometry(0.07, 0.055, 0.15, 10), -3.4 + i * 0.225, 2.05 + y * 0.5, B - 2.92);
  }
  for (const x of [-3.2, -1.1, 1, 3.1]) {
    k.box(dark, x, 2.85, B - 0.6, 0.015, 0.5, 0.015);
    k.put(green, new THREE.CylinderGeometry(0.05, 0.19, 0.17, 16, 1, true), x, 2.56, B - 0.6);
    k.put(lamp, new THREE.SphereGeometry(0.07, 10, 8), x, 2.5, B - 0.6);
  }
  // Pavement, kerb, road, tables outside
  k.box(mat('#a9a295', 0.95, 0, { map: stoneTex, envMapIntensity: 0.15 }), 0, 0.02, 0.6, 40, 0.12, 6.4);
  k.box(cream, 0, 0.02, 3.9, 40, 0.16, 0.22);
  k.box(road, 0, -0.1, 8, 40, 0.1, 8);
  // The near side of the street: only an upright tablet sees this far down
  k.box(cream, 0, 0.0, 12.1, 40, 0.16, 0.22);
  k.box(mat('#a9a295', 0.95, 0, { map: stoneTex, envMapIntensity: 0.15 }), 0, -0.02, 22.2, 40, 0.12, 20);
  for (const x of [-4.3, 4.3]) {
    k.put(oak, new THREE.CylinderGeometry(0.45, 0.45, 0.05, 20), x, 0.84, -0.7);
    k.box(dark, x, 0.46, -0.7, 0.05, 0.74, 0.05);
    k.put(white, new THREE.CylinderGeometry(0.06, 0.05, 0.1, 10), x + 0.12, 0.92, -0.6);
    for (const s of [-1, 1]) {
      k.box(green, x + s * 0.72, 0.5, -0.7, 0.36, 0.05, 0.36, 0.01);
      k.box(green, x + s * 0.89, 0.78, -0.7, 0.04, 0.5, 0.36, 0.01);
      for (const a of [-0.14, 0.14]) k.box(dark, x + s * 0.72, 0.28, -0.7 + a, 0.03, 0.42, 0.03);
    }
  }
  // Neighbours either side
  for (const s of [-1, 1]) {
    k.box(s < 0 ? cream : green, s * 9.4, 2.7, B - 1.8, 6.6, 5.4, 3.4);
    k.box(dark, s * 9.4, 5.5, B - 1.8, 6.9, 0.2, 3.7);
    for (const x of [-2, 0, 2]) for (const y of [1.6, 3.9]) {
      k.box(white, s * 9.4 + x, y, B - 0.08, 1.24, 1.5, 0.06);
      k.box(y > 2 && x ? inner : dark, s * 9.4 + x, y, B - 0.04, 1.06, 1.32, 0.04);
    }
    k.put(oak, new THREE.CylinderGeometry(0.09, 0.13, 1.8, 8), s * 7, 0.9, -1.3);
    for (let i = 0; i < 9; i++) k.put(leaf, new THREE.IcosahedronGeometry(r.range(0.4, 0.62), 1), s * 7 + r.range(-0.5, 0.5), 2.2 + r.range(-0.2, 0.8), -1.3 + r.range(-0.4, 0.4));
  }

  // The tank: a dark plinth, brass hoops, and the two pipes that meet in it
  const T = TANK;
  k.put(dark, new THREE.CylinderGeometry(T.r + 0.22, T.r + 0.3, 0.5, 40), T.x, 0.34, T.z);
  k.put(brass, new THREE.TorusGeometry(T.r + 0.05, 0.05, 10, 48), T.x, T.floor, T.z, Math.PI / 2);
  k.put(brass, new THREE.TorusGeometry(T.r + 0.05, 0.06, 10, 48), T.x, T.floor + T.h, T.z, Math.PI / 2);
  for (let i = 0; i < 4; i++) k.put(brass, new THREE.CylinderGeometry(0.03, 0.03, T.h, 8), T.x + Math.cos(i * 1.571 + 0.785) * (T.r + 0.06), T.floor + T.h / 2, T.z + Math.sin(i * 1.571 + 0.785) * (T.r + 0.06));
  // Till pipe from the counter to the top of the tank
  k.put(brass, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.6, 1.5, B - 0.85], [-0.6, 2.2, B - 0.3], [-0.5, 3.4, B + 1.6], [-0.2, 4.7, T.z - 1.3], [0, 4.75, T.z - 0.2], [0, 4.45, T.z]].map((p) => new THREE.Vector3(...(p as [number, number, number])))), fancy ? 40 : 20, 0.09, 10), 0, 0, 0);
  k.put(brass, new THREE.CylinderGeometry(0.1, 0.2, 0.2, 16), 0, 4.4, T.z);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      k.box(dark, s * (1.9 + i * 1.75), 0.55, T.z, 0.08, 1, 0.08);
      k.put(brass, new THREE.TorusGeometry(0.36, 0.035, 8, 28), s * (1.9 + i * 1.75), PIPE_Y, T.z, 0, Math.PI / 2);
    }
    k.put(s < 0 ? red : leaf, new THREE.TorusGeometry(0.4, 0.07, 10, 28), s * (T.r + 0.16), PIPE_Y, T.z, 0, Math.PI / 2);
  }
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  const glass = keep(new THREE.MeshStandardMaterial({ color: '#d6ecf2', transparent: true, opacity: 0.12, roughness: 0.12, metalness: 0.1, envMap: env, envMapIntensity: 0.35, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  const clear = (g: THREE.BufferGeometry, x: number, y: number, z: number, rz = 0) => {
    const m = new THREE.Mesh(keep(g), glass);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.renderOrder = 4;
    m.userData.flat = true;
    group.add(m);
  };
  clear(new THREE.CylinderGeometry(T.r, T.r, T.h, 48, 1, true), T.x, T.floor + T.h / 2, T.z);
  for (const s of [-1, 1]) clear(new THREE.CylinderGeometry(0.34, 0.34, 8.6, 24, 1, true), s * (T.r + 4.3), PIPE_Y, T.z, Math.PI / 2);
  const sky = keep(
    painted(32, 256, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#5f93bd');
      g.addColorStop(0.7, '#a5c0ca');
      g.addColorStop(1, '#d3c3a0');
      c.fillStyle = g;
      c.fillRect(0, 0, 32, 256);
    }),
  );
  const back = new THREE.Mesh(keep(new THREE.PlaneGeometry(90, 40)), keep(new THREE.MeshBasicMaterial({ map: sky, fog: false, depthWrite: false })));
  back.position.set(0, 12, -14);
  back.renderOrder = -5;
  back.userData.flat = true;
  group.add(back);

  // The painted name over the door
  const sign = keep(
    painted(1024, 96, (c) => {
      c.fillStyle = '#2f4f43';
      c.fillRect(0, 0, 1024, 96);
      text(c, 'CORNER CAFÉ', 512, 50, 62, '#f3dfae', 'center', 800);
    }),
  );
  const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(5.6, 0.52)), mat('#ffffff', 0.7, 0, { map: sign }));
  board.position.set(0, 3.32, B + 0.24);
  group.add(board);
  const capsule = keep(new THREE.CapsuleGeometry(0.2, 0.34, 6, fancy ? 18 : 10).rotateZ(Math.PI / 2));
  const coin = keep(new THREE.CylinderGeometry(0.13, 0.13, 0.035, fancy ? 18 : 10));
  const gold = mat('#e3a92e', 0.3, 0.6, { emissive: new THREE.Color('#5a3a00'), emissiveIntensity: 0.6 });
  const pool = keep(new THREE.CylinderGeometry(TANK.r - 0.05, TANK.r - 0.05, 1, 40).translate(0, 0.5, 0));
  return { group, capsule, coin, gold, pool, env, red, white, dispose: () => trash.forEach((t) => t.dispose()) };
}
type Street = ReturnType<typeof build>;

const COLOR: Record<Flow['dir'], string> = { in: '#2f9e58', out: '#c8452f' };
/** Heights for the labels, so bills due close together stay readable. */
const LIFT: Partial<Record<Flow['kind'], number>> = { supplier: -0.62, payroll: 0.68, rent: 1.2, tax: 1.2, costs: 1.72, repair: 1.72, machine: 1.72, stock: 1.72, lease: 2.2 };

/** A capsule in the pipe. Each holds on to one bill until it is paid. */
function Capsule({ slot, held, s }: { slot: number; held: (number | null)[]; s: Street }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const tagRef = useRef<THREE.Sprite>(null);
  const line = useRef<THREE.Mesh>(null);
  const m = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1, envMap: s.env, envMapIntensity: 0.4, fog: false }), [s]);
  const tag = useMemo(() => makeLabel(380, 128), []);
  const st = useRef({ id: -1, x: 0, k: 0 });
  useEffect(() => () => {
    m.dispose();
    tag.tex.dispose();
  }, [m, tag]);
  useFrame((state, raw) => {
    const d = cafe.run;
    const g = root.current;
    if (!d || !g || !body.current || !tagRef.current || !line.current) return;
    const id = held[slot];
    const f = id === null ? undefined : d.flows.find((q) => q.id === id);
    g.visible = !!f && cafe.ready;
    if (!f) return;
    const a = st.current;
    const dt = Math.min(raw, 0.1);
    const side = f.dir === 'in' ? 1 : -1;
    const left = Math.max(0, f.at - d.t);
    const want = side * (MOUTH + left * WEEK);
    if (a.id !== f.id) Object.assign(a, { id: f.id, x: want + side * 0.6, k: 0 });
    a.x += (want - a.x) * Math.min(1, dt * 6);
    // Paid: down the mouth and into the tank
    a.k = f.done ? a.k + dt * 2.6 : 0;
    if (f.done && a.k >= 1) held[slot] = null;
    g.position.set(f.done ? THREE.MathUtils.lerp(a.x, 0, Math.min(1, a.k)) : a.x, PIPE_Y, TANK.z);
    const size = 0.78 + Math.min(0.55, f.amount / 11000);
    body.current.scale.setScalar(size * (f.done ? 1 - a.k * 0.6 : 1));
    body.current.rotation.x += dt * 1.2;
    const on = cafe.pick === f.id;
    m.color.set(COLOR[f.dir]);
    const close = !f.done && f.dir === 'out' && left < 0.6 && f.amount > d.cash;
    m.emissive.set(on ? '#6a5a20' : close ? '#ff2a10' : '#000000');
    m.emissiveIntensity = close ? 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 10) : 1;
    const lift = f.dir === 'in' ? 0.72 + (f.id % 2) * 0.55 : (LIFT[f.kind] ?? 0.7);
    tagRef.current.visible = !f.done;
    line.current.visible = !f.done;
    tagRef.current.position.y = lift;
    // A weekly bill needs less of a label than the ones to plan for
    const w = f.kind === 'supplier' ? 1.08 : 1.36;
    tagRef.current.scale.set(w, w * 0.337, 1);
    line.current.position.y = lift / 2;
    line.current.scale.y = Math.abs(lift);
    paint(tag, `${f.label}${Math.round(f.amount)}${on}`, (c) => {
      c.fillStyle = on ? '#dba636' : 'rgba(24,30,33,0.94)';
      c.fillRect(0, 0, 380, 128);
      c.fillStyle = COLOR[f.dir];
      c.fillRect(0, 0, 12, 128);
      text(c, f.label.split(':')[0], 200, 40, 40, on ? '#1b2022' : '#dfe5e6', 'center', 700, 340);
      text(c, cash(f.dir === 'in' ? f.amount : -f.amount, true), 200, 90, 50, on ? '#1b2022' : f.dir === 'in' ? '#7fe09a' : '#ffab95', 'center', 800, 340);
    });
  });
  const tap = { onPointerUp: () => { const id = held[slot]; if (id !== null && !(cafe.run && openOffer(cafe.run))) pickFlow(cafe.pick === id ? null : id); } };
  return (
    <group ref={root} visible={false}>
      <mesh ref={body} geometry={s.capsule} material={m} castShadow {...tap} />
      <mesh ref={line} userData={{ flat: true }}>
        <boxGeometry args={[0.02, 1, 0.02]} />
        <meshBasicMaterial color="#20282b" fog={false} />
      </mesh>
      <sprite ref={tagRef} scale={[1.36, 0.46, 1]} renderOrder={10} {...tap}>
        <spriteMaterial map={tag.tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** All the money the café has. The blue part at the bottom belongs to the bank. */
function Tank({ s }: { s: Street }) {
  const mine = useRef<THREE.Mesh>(null);
  const bank = useRef<THREE.Mesh>(null);
  const coins = useRef<THREE.InstancedMesh>(null);
  const drops = useRef<THREE.InstancedMesh>(null);
  const need = useRef<THREE.Group>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const mats = useMemo(() => {
    const m = (color: string, glow: string) => new THREE.MeshStandardMaterial({ color, emissive: glow, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.25, envMap: s.env, envMapIntensity: 0.5, fog: false });
    return { gold: m('#cf9423', '#7a4c00'), blue: m('#3b78b8', '#0c2f55') };
  }, [s]);
  const tag = useMemo(() => makeLabel(420, 100), []);
  const lv = useRef({ v: 5200, loan: 0, need: 0 });
  useEffect(() => () => {
    mats.gold.dispose();
    mats.blue.dispose();
    tag.tex.dispose();
  }, [mats, tag]);
  useFrame((state, raw) => {
    const d = cafe.run;
    if (!d || !mine.current || !bank.current || !coins.current || !drops.current || !need.current) return;
    const a = lv.current;
    const dt = Math.min(raw, 0.1);
    const t = state.clock.elapsedTime;
    a.v += (Math.max(0, d.cash) - a.v) * Math.min(1, dt * 5);
    a.loan += (Math.min(d.loan, Math.max(0, d.cash)) - a.loan) * Math.min(1, dt * 5);
    const top = Math.max(0.03, levelOf(a.v));
    const low = Math.min(top, levelOf(a.loan));
    bank.current.visible = low > 0.02;
    bank.current.scale.y = Math.max(0.001, low);
    mine.current.position.y = TANK.floor + low;
    mine.current.scale.y = Math.max(0.001, top - low);
    mine.current.visible = top - low > 0.005;
    const dry = d.cash < 1000;
    mats.gold.color.set(dry && Math.sin(t * 8) > 0 ? '#d1402a' : '#cf9423');
    // Coins lying on top
    for (let i = 0; i < COINS; i++) {
      const q = i * 2.4;
      const rr = Math.sqrt((i + 0.5) / COINS) * (TANK.r - 0.2);
      o.position.set(Math.cos(q) * rr, TANK.floor + top + 0.02 + Math.sin(t * 1.4 + i) * 0.015, TANK.z + Math.sin(q) * rr);
      o.rotation.set(Math.sin(i * 7) * 0.4, i, Math.cos(i * 5) * 0.4);
      o.scale.setScalar(top > 0.06 ? 1 : 0);
      o.updateMatrix();
      coins.current.setMatrixAt(i, o.matrix);
    }
    coins.current.instanceMatrix.needsUpdate = true;
    // Sales dropping in from the till: thicker when the café is busy
    const n = Math.round((salesAt(d, d.t) / 5400) * 7);
    const drop = 4.3 - TANK.floor - top;
    for (let i = 0; i < 10; i++) {
      const p = (t * 0.9 + i / 7) % 1;
      o.position.set(Math.sin(i * 9) * 0.1, 4.3 - drop * p * p, TANK.z + Math.cos(i * 9) * 0.1);
      o.rotation.set(t * 5 + i, i, 0);
      o.scale.setScalar(i < n && cafe.ready && d.phase === 'open' && !(d.entry && openOffer(d)) ? 0.8 : 0);
      o.updateMatrix();
      drops.current.setMatrixAt(i, o.matrix);
    }
    drops.current.instanceMatrix.needsUpdate = true;
    // How full the tank has to be for the bills of the next week
    const due = d.flows.filter((f) => !f.done && f.dir === 'out' && f.at < d.t + 1).reduce((x, f) => x + f.amount, 0);
    a.need += (due - a.need) * Math.min(1, dt * 4);
    need.current.visible = cafe.ready && due > 0;
    need.current.position.y = TANK.floor + levelOf(a.need);
    const short = due > d.cash;
    paint(tag, `${Math.round(due / 100)}${short}`, (c) => {
      c.fillStyle = short ? '#a32c18' : 'rgba(24,30,33,0.94)';
      c.fillRect(0, 0, 420, 100);
      text(c, `Bills this week ${cash(due)}`, 210, 52, 38, '#ffffff', 'center', 700, 400);
    });
  });
  return (
    <group>
      <mesh ref={bank} geometry={s.pool} material={mats.blue} position={[TANK.x, TANK.floor, TANK.z]} />
      <mesh ref={mine} geometry={s.pool} material={mats.gold} position={[TANK.x, TANK.floor, TANK.z]} />
      <instancedMesh ref={coins} args={[s.coin, s.gold, COINS]} frustumCulled={false} />
      <instancedMesh ref={drops} args={[s.coin, s.gold, 10]} frustumCulled={false} />
      <group ref={need} position={[TANK.x, 1, TANK.z]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[TANK.r + 0.02, 0.028, 8, 48]} />
          <meshBasicMaterial color="#ff5a3a" fog={false} />
        </mesh>
        <sprite position={[0, 0.02, TANK.r + 0.1]} scale={[1.62, 0.385, 1]} renderOrder={11}>
          <spriteMaterial map={tag.tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </sprite>
      </group>
    </group>
  );
}

const LOOKS = npcs.looks as unknown as Record<string, AvatarConfig>;
/** Customers come in, wait at the counter and leave: more of them in a busy week. */
function Customer({ i, look }: { i: number; look: AvatarConfig }) {
  const g = useRef<THREE.Group>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  const p = useRef(i * 0.27);
  useFrame((_, raw) => {
    const d = cafe.run;
    if (!g.current || !d) return;
    const go = isPaused() || (d.entry && openOffer(d)) ? 0 : Math.min(raw, 0.1);
    const busy = salesAt(d, d.t) / 5400;
    p.current += go * 0.075;
    const k = p.current % 1;
    g.current.visible = busy > 0.8 || i % 2 === 0;
    const from = i % 2 ? 8.5 : -8.5;
    const stop = -2.9 + i * 1.35;
    const walk = k < 0.4 ? k / 0.4 : k < 0.62 ? 1 : 1 - (k - 0.62) / 0.38;
    const inside = THREE.MathUtils.smoothstep(walk, 0.72, 1);
    const x = THREE.MathUtils.lerp(k < 0.5 ? from : -from, stop, Math.min(1, walk / 0.8));
    const z = THREE.MathUtils.lerp(-1.7, -2.62, inside);
    const moving = k < 0.4 || k > 0.62;
    const dx = k < 0.4 ? stop - from : -from - stop;
    g.current.position.set(x, 0.08, z);
    g.current.rotation.y = !moving || inside > 0.1 && k < 0.4 ? Math.PI : dx > 0 ? Math.PI / 2 : -Math.PI / 2;
    anim.current.speed = moving && go ? 0.45 : 0;
  });
  return (
    <group ref={g}>
      <LitePerson config={look} anim={anim} />
    </group>
  );
}
function Barista() {
  const anim = useRef<AnimState>({ speed: 0, grounded: true, busy: true });
  return (
    <group position={[-1.5, 0.12, -3.95]}>
      <LitePerson config={LOOKS.chef} anim={anim} />
    </group>
  );
}

/** Barriers and cones outside while the street is dug up. */
function Roadworks({ s }: { s: Street }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const d = cafe.run;
    if (g.current) g.current.visible = !!d?.swings.some((w) => w.by < 1 && d.t >= w.from && d.t < w.to);
  });
  return (
    <group ref={g} visible={false}>
      {[-5.4, -3.6, 3.6, 5.4].map((x) => (
        <group key={x} position={[x, 0, -1.5]}>
          {[0.55, 0.85].map((y) => (
            <mesh key={y} position={[0, y, 0]} material={y > 0.6 ? s.red : s.white}>
              <boxGeometry args={[1.5, 0.2, 0.05]} />
            </mesh>
          ))}
          {[-0.6, 0.6].map((v) => (
            <mesh key={v} position={[v, 0.5, 0]} material={s.red}>
              <boxGeometry args={[0.07, 0.95, 0.07]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function CafeScene() {
  const gl = useThree((q) => q.gl);
  const quality = useSettings((q) => q.quality);
  const fancy = quality !== 'low';
  const s = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => s.dispose(), [s]);
  const cam = useRef({ t: cafe.ready ? 9 : 0, x: 0, idle: 0 });
  const held = useMemo<(number | null)[]>(() => Array(SLOTS).fill(null), []);

  useMemo(() => {
    rt.resetScene(CAFE_SCENE);
    rt.collision.bounds = { minX: -7, maxX: 7, minZ: -6, maxZ: 8 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: CAFE });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === CAFE_SCENE && useUI.getState().screen === 'game') return;
        cafe.run = null;
        if (useUI.getState().worldActivity?.id === CAFE) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d = cafe.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(CAFE)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    cafe.ready = c.t > (calm ? 0.2 : 1.8);
    if (cafe.ready && !isPaused() && !busy) for (let left = Math.min(raw, 0.25); left > 0; left -= 0.05) onCafe(stepCafe(d, Math.min(left, 0.05)));
    // A capsule for everything within five weeks
    for (const f of d.flows) {
      if (f.done || f.at - d.t > 5.1 || held.includes(f.id)) continue;
      const free = held.indexOf(null);
      if (free >= 0) held[free] = f.id;
    }
    held.forEach((id, i) => {
      if (id === null) return;
      const f = d.flows.find((q) => q.id === id);
      if (!f || (!f.done && f.at - d.t > 5.4)) held[i] = null;
    });
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    // The offer sits over the right-hand side: slide across so the bills stay in view
    const want = openOffer(d) && aspect > 1.2 ? 1.5 : 0;
    c.x += (want - c.x) * Math.min(1, 2.5 * dt);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2.2);
    const out = cafe.leaving ? Math.min(1, (performance.now() - cafe.leaving) / 2200) : 0;
    const far = 11.6 * Math.max(1, 1.62 / aspect) - out * 1.5 + intro * 5;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.13) * 0.18;
    rt.photo = { pos: [c.x + sway, 2.9 + intro * 1.6, far], look: [c.x, 1.95, 0] };
    if (cafe.leaving && performance.now() - cafe.leaving > (calm ? 900 : 2600)) endCafe();
  });

  return (
    <group>
      <primitive object={s.group} />
      <Tank s={s} />
      {Array.from({ length: SLOTS }, (_, i) => (
        <Capsule key={i} slot={i} held={held} s={s} />
      ))}
      <Barista />
      {['reporter', 'teacher', 'coder', 'gardener'].slice(0, fancy ? 4 : 2).map((l, i) => (
        <Customer key={l} i={i} look={LOOKS[l]} />
      ))}
      <Roadworks s={s} />
      <SimFx at={[0, 2.6, TANK.z + 0.6]} scale={1.4} />
      <directionalLight position={[-6, 9, 8]} intensity={1.35} color="#ffe6bd" castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={9} shadow-camera-bottom={-6} shadow-camera-near={1} shadow-camera-far={28} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#d5e4ee" groundColor="#8a7a66" intensity={0.6} />
    </group>
  );
}
