'use client';
/**
 * Tap & Pay, the scene: a Hong Kong station concourse seen from above the exit. A train pulls in, the
 * crowd queues at the payment gates and pays its way through. Every figure is a real payment in the
 * rules (src/game/sims/tapPay.ts): the queue you see is the queue that costs you money. The crowd is
 * drawn in a handful of instanced meshes, so it stays cheap on Chromebooks.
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
import { GATES, stepTap, type GateId, type Mode, type Person, type Tap } from '@/game/sims/tapPay';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight } from './deskModels';
import { RULE, TAP, TAP_SCENE, cycle, endTap, gateX, onTap, tap } from './tapRun';

const GATE_Z = 1.6;
const DOOR_Z = -7.2; // where the train doors are
const slotZ = (k: number) => GATE_Z - 0.95 - k * 0.98;
const LAMP: Record<Mode, string> = { 0: '#35c46b', 1: '#ffc233', 2: '#ff5a43' };
const TINT: Record<GateId, string> = { train: '#17696b', food: '#b2482a', shop: '#7a3b86', phone: '#23457f' };

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.4, fog: false, ...o }));
  const floorTex = keep(
    painted(512, 512, (c, r) => {
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          c.fillStyle = `hsl(40, ${r.range(8, 14)}%, ${r.range(64, 71)}%)`;
          c.fillRect(x * 128, y * 128, 128, 128);
          c.strokeStyle = 'rgba(60,54,44,0.4)';
          c.lineWidth = 2;
          c.strokeRect(x * 128, y * 128, 128, 128);
        }
      for (let i = 0; i < 2600; i++) {
        c.fillStyle = r.chance(0.5) ? 'rgba(255,255,255,0.10)' : 'rgba(70,60,46,0.12)';
        c.fillRect(r.next() * 512, r.next() * 512, r.range(1, 4), r.range(1, 3));
      }
    }),
  );
  floorTex.repeat.set(9, 7);
  const tileTex = keep(
    painted(512, 512, (c, r) => {
      c.fillStyle = '#d8d2c0';
      c.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          c.fillStyle = `hsl(${r.range(164, 174)}, ${r.range(30, 42)}%, ${r.range(33, 41)}%)`;
          c.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29);
          c.fillStyle = 'rgba(255,255,255,0.10)';
          c.fillRect(x * 32 + 3, y * 32 + 3, 26, 5);
        }
    }),
  );
  tileTex.repeat.set(12, 3.4);
  // The harbour at dusk, through the glass above the platform
  const view = keep(
    painted(2048, 384, (c, r) => {
      const g = c.createLinearGradient(0, 0, 0, 384);
      g.addColorStop(0, '#283a63');
      g.addColorStop(0.6, '#a2607a');
      g.addColorStop(1, '#f0a769');
      c.fillStyle = g;
      c.fillRect(0, 0, 2048, 384);
      c.fillStyle = '#3a3e58';
      c.beginPath();
      c.moveTo(0, 384);
      for (let x = 0; x <= 2048; x += 64) c.lineTo(x, 190 + Math.sin(x / 210) * 46 + Math.sin(x / 83) * 16);
      c.lineTo(2048, 384);
      c.fill();
      for (let i = 0; i < 74; i++) {
        const x = r.range(-10, 2040);
        const w = r.range(20, 48);
        const h = r.range(90, 290);
        c.fillStyle = `hsl(${r.range(214, 236)}, 24%, ${r.range(13, 24)}%)`;
        c.fillRect(x, 384 - h, w, h);
        const lit = r.pick(['#ffd98a', '#ffe9bd', '#9fd4e6', '#ff9f7a']);
        c.fillStyle = lit;
        for (let y = 390 - h; y < 376; y += 11) for (let a = 4; a < w - 5; a += 8) if (r.chance(0.42)) c.fillRect(x + a, y, 4, 5);
      }
    }),
  );
  const floor = mat('#e6dfd0', 0.32, 0, { map: floorTex });
  const tile = mat('#cfd8d2', 0.35, 0, { map: tileTex });
  const cream = mat('#c9c1ae', 0.8);
  const steel = mat('#9aa3a8', 0.28, 0.85);
  const dark = mat('#20262b', 0.5, 0.3);
  const yellow = mat('#d9a92c', 0.7);
  const red = mat('#a5281f', 0.45);
  const glassy = mat('#22323c', 0.12, 0.3);
  const train = mat('#cfd3d2', 0.3, 0.55);
  const lit = keep(new THREE.MeshBasicMaterial({ color: '#ffe7b8', fog: false }));
  const cool = keep(new THREE.MeshBasicMaterial({ color: '#dfeef0', fog: false }));
  const sky = keep(new THREE.MeshBasicMaterial({ map: view, fog: false }));
  const k = new Kit(!fancy);
  k.box(floor, 0, -0.1, 0, 34, 0.2, 27);
  k.box(yellow, 0, 0.012, DOOR_Z + 0.7, 32, 0.03, 0.42);
  // Pit, back wall and the view over the harbour
  k.box(dark, 0, -0.02, DOOR_Z - 1.7, 34, 0.06, 3.4);
  k.box(tile, 0, 2, DOOR_Z - 3.6, 34, 4.4, 0.3);
  k.box(sky, 0, 6.1, DOOR_Z - 3.7, 34, 4, 0.1);
  for (let x = -16; x <= 16; x += 2.7) k.box(steel, x, 6.1, DOOR_Z - 3.55, 0.12, 4, 0.14);
  k.box(cream, 0, 4.2, DOOR_Z - 3.4, 34, 0.24, 0.6);
  k.box(cream, 0, 8.3, DOOR_Z - 3.4, 34, 0.6, 1.2);
  // Columns, with posters, and shop fronts down both sides
  for (const s of [-1, 1]) {
    for (const z of [-5.2, 3.4]) {
      k.box(tile, s * 8.3, 2.9, z, 0.95, 5.8, 0.95, 0.06);
      k.box(steel, s * 8.3, 0.16, z, 1.1, 0.32, 1.1, 0.03);
      k.box(cream, s * 8.3, 5.9, z, 1.3, 0.3, 1.3, 0.04);
    }
    k.box(cream, s * 12.3, 3, -1, 0.4, 6, 14);
    for (const [z, m] of [[-4, red], [0.4, mat(s > 0 ? '#24517a' : '#2c6b4a', 0.5)]] as [number, THREE.Material][]) {
      k.box(m, s * 11.7, 3.3, z, 1.2, 0.7, 3.8, 0.05);
      k.box(lit, s * 11.85, 1.9, z, 0.7, 1.9, 3.4);
      k.box(dark, s * 11.3, 0.55, z, 0.9, 1.1, 3.6, 0.04);
      for (let i = 0; i < 6; i++) k.box([red, yellow, cream][i % 3], s * 11.3, 1.25, z - 1.4 + i * 0.55, 0.34, 0.3, 0.34, 0.03);
    }
    k.box(cool, s * 5.6, 5.9, -5.4, 4, 0.06, 0.22);
    k.box(steel, s * 5.6, 5.98, -5.4, 4.2, 0.1, 0.4);
  }
  // Benches and planters by the exits
  for (const s of [-1, 1]) {
    k.box(mat('#7c5638', 0.6), s * 9.6, 0.48, 4.2, 0.6, 0.1, 2.2, 0.03);
    for (const z of [3.4, 5]) k.box(steel, s * 9.6, 0.22, z, 0.5, 0.44, 0.1);
  }
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }

  // The train: cream and red, with lit windows and doors along it
  const t = new Kit(!fancy);
  t.box(train, 0, 1.75, 0, 27, 2.9, 2.2, 0.16);
  t.box(red, 0, 0.72, 0.04, 27.02, 0.36, 2.2, 0.03);
  t.box(red, 0, 3.02, 0.04, 27.02, 0.14, 2.2, 0.03);
  for (let x = -12; x <= 12; x += 4.8) {
    t.box(dark, x, 1.65, 1.09, 1.7, 2.3, 0.08, 0.03);
    for (const a of [-0.42, 0.42]) t.box(steel, x + a, 1.6, 1.13, 0.78, 2.16, 0.06, 0.02);
    for (const a of [-0.42, 0.42]) t.box(lit, x + a, 2.05, 1.165, 0.46, 0.92, 0.02);
    if (x < 12) {
      t.box(glassy, x + 2.4, 2.02, 1.1, 2.6, 1.05, 0.05, 0.03);
      t.box(lit, x + 2.4, 2.02, 1.115, 2.42, 0.86, 0.04);
      for (const a of [-0.6, 0.6]) t.box(steel, x + 2.4 + a, 2.02, 1.15, 0.07, 0.9, 0.03);
    }
  }
  const rail = new THREE.Group();
  for (const m of t.meshes(fancy)) {
    trash.push(m.geometry);
    rail.add(m);
  }
  rail.position.z = DOOR_Z - 1.6;

  // One gate: two steel cabinets with a reader. Its sign is on the floor in front, so nothing hides the queue
  const g = new Kit(!fancy);
  for (const s of [-1, 1]) {
    g.box(steel, s * 0.86, 0.52, 0, 0.34, 1.04, 1.7, 0.06);
    g.box(dark, s * 0.86, 1.06, 0, 0.3, 0.06, 1.6, 0.03);
  }
  g.box(dark, 0.86, 1.2, -0.5, 0.26, 0.24, 0.34, 0.04);
  const gate = new THREE.Group();
  for (const m of g.meshes(fancy)) {
    trash.push(m.geometry);
    gate.add(m);
  }
  const flap = keep(new THREE.BoxGeometry(0.6, 0.62, 0.05).translate(0.3, 0, 0));
  const pane = keep(new THREE.MeshStandardMaterial({ color: '#e34b36', roughness: 0.15, transparent: true, opacity: 0.72, fog: false }));
  const part = (w: number, h: number, d: number) => keep(new THREE.BoxGeometry(w, h, d));
  const people = {
    torso: part(0.5, 0.62, 0.3),
    head: part(0.36, 0.38, 0.35),
    hair: part(0.4, 0.17, 0.4),
    leg: keep(new THREE.BoxGeometry(0.21, 0.72, 0.25).translate(0, -0.36, 0)),
    arm: keep(new THREE.BoxGeometry(0.14, 0.58, 0.18).translate(0, -0.26, 0)),
    eye: part(0.055, 0.075, 0.02),
    card: part(0.3, 0.2, 0.03),
    bag: part(0.34, 0.4, 0.17),
  };
  const cloth = keep(new THREE.MeshStandardMaterial({ roughness: 0.8, fog: false }));
  const glow = keep(new THREE.MeshBasicMaterial({ fog: false }));
  const bang = keep(
    painted(128, 128, (c) => {
      c.clearRect(0, 0, 128, 128);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(64, 6);
      c.lineTo(124, 116);
      c.lineTo(4, 116);
      c.fill();
      c.fillStyle = '#1a1206';
      c.fillRect(56, 42, 16, 40);
      c.fillRect(56, 90, 16, 14);
    }),
  );
  const alarm = keep(new THREE.MeshBasicMaterial({ map: bang, transparent: true, alphaTest: 0.4, fog: false, toneMapped: false }));
  const flagGeo = keep(new THREE.PlaneGeometry(0.62, 0.62));
  return { group, rail, gate, flap, pane, people, cloth, glow, alarm, flagGeo, dispose: () => trash.forEach((x) => x.dispose()) };
}
type Room = ReturnType<typeof build>;

function Gate({ i, n, s }: { i: number; n: number; s: Room }) {
  const model = useMemo(() => s.gate.clone(), [s]);
  const sign = useMemo(() => makeLabel(512, 224), []);
  const flaps = useRef<[THREE.Mesh | null, THREE.Mesh | null]>([null, null]);
  const lamp = useRef<THREE.Mesh>(null);
  const pops = useRef<(THREE.Sprite | null)[]>([]);
  const tags = useMemo(() => [0, 1, 2].map(() => makeLabel(320, 112)), []);
  const guardBox = useRef<THREE.Group>(null);
  const pad = useRef<THREE.Mesh>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true, busy: true });
  const open = useRef(0);
  useEffect(() => () => {
    sign.tex.dispose();
    tags.forEach((t) => t.tex.dispose());
  }, [sign, tags]);
  useFrame((st, raw) => {
    const d = tap.run;
    const g = d?.gates[i];
    if (!d || !g) return;
    const info = GATES[g.id];
    const last = d.gone.findLast((p) => p.gate === i && p.state !== 'left');
    const since = last ? d.t - last.at : 9;
    const caught = last?.state === 'caught' && since < 1.3;
    const want = d.phase === 'open' && last && last.state !== 'caught' && since < 0.55 ? 1 : 0;
    open.current += (want - open.current) * Math.min(1, Math.min(raw, 0.1) * 16);
    flaps.current.forEach((f, k) => f && (f.rotation.y = k ? Math.PI + open.current * 1.35 : -open.current * 1.35));
    if (lamp.current) (lamp.current.material as THREE.MeshBasicMaterial).color.set(caught && Math.sin(st.clock.elapsedTime * 26) > 0 ? '#ffffff' : LAMP[g.mode]);
    if (guardBox.current) guardBox.current.visible = g.mode === 2;
    if (pad.current) pad.current.visible = g.mode === 1;
    paint(sign, `${g.id}${g.mode}${caught}`, (c) => {
      c.fillStyle = TINT[g.id];
      c.fillRect(0, 0, 512, 224);
      text(c, info.name.toUpperCase(), 256, 62, 84, '#ffffff', 'center', 900, 480);
      c.fillStyle = caught ? '#ff3b26' : LAMP[g.mode];
      c.fillRect(0, 118, 512, 106);
      text(c, caught ? 'FAKE CARD' : RULE[g.mode].name.toUpperCase(), 256, 174, 78, caught ? '#ffffff' : '#14201a', 'center', 900, 480);
    });
    const now = performance.now();
    const mine = tap.pops.filter((p) => p.gate === i && now - p.at < 1300).slice(-3);
    for (let k = 0; k < 3; k++) {
      const sp = pops.current[k];
      if (!sp) continue;
      const p = mine[k];
      sp.visible = !!p;
      if (!p) continue;
      const a = (now - p.at) / 1300;
      const big = p.tone === 'bad' ? 1.5 : p.text === 'Caught!' ? 1.25 : 1;
      sp.position.set(0, 1.9 + a * 1.1, 1 + k * 0.01);
      sp.scale.set(1.25 * big, 0.44 * big, 1);
      sp.material.opacity = Math.min(1, (1 - a) * 2.5);
      paint(tags[k], p.text + p.tone, (c) => {
        c.clearRect(0, 0, 320, 112);
        c.lineWidth = 14;
        c.lineJoin = 'round';
        c.strokeStyle = '#101a17';
        c.font = '900 76px "Nunito", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.strokeText(p.text, 160, 58, 300);
        c.fillStyle = p.tone === 'good' ? '#62e58a' : p.tone === 'bad' ? '#ff7257' : '#e4ded0';
        c.fillText(p.text, 160, 58, 300);
      });
    }
  });
  return (
    <group position={[gateX(n, i), 0, GATE_Z]}>
      <primitive object={model} />
      {([-1, 1] as const).map((side, k) => (
        <mesh key={side} ref={(m) => void (flaps.current[k] = m)} geometry={s.flap} material={s.pane} position={[side * 0.68, 0.72, 0.1]} />
      ))}
      <mesh position={[0, 0.03, 1.98]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 1.7]} />
        <meshBasicMaterial map={sign.tex} fog={false} />
      </mesh>
      <mesh ref={lamp} position={[0.86, 1.36, -0.5]}>
        <boxGeometry args={[0.24, 0.1, 0.3]} />
        <meshBasicMaterial fog={false} />
      </mesh>
      <mesh ref={pad} position={[0.62, 1.22, -0.72]} rotation={[-0.6, 0, 0]} visible={false}>
        <boxGeometry args={[0.26, 0.36, 0.06]} />
        <meshStandardMaterial color="#e9e4d4" roughness={0.5} fog={false} />
      </mesh>
      <group ref={guardBox} position={[-1.22, 0, 0.7]} rotation={[0, 2.5, 0]} visible={false}>
        <LitePerson config={LOOKS[['banker', 'agent', 'clerk', 'mayor'][i]]} anim={anim} />
      </group>
      {[0, 1, 2].map((k) => (
        <sprite key={k} ref={(m) => void (pops.current[k] = m)} visible={false} renderOrder={11}>
          <spriteMaterial map={tags[k].tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
      <mesh position={[0, 1.8, 0]} visible={false} onClick={() => cycle(i)}>
        <boxGeometry args={[2.4, 3.7, 1.8]} />
      </mesh>
    </group>
  );
}
const LOOKS = npcs.looks as unknown as Record<string, AvatarConfig>;

const MAX = 46;
const SKIN = ['#f0c9a4', '#e2b088', '#c98f62', '#a56f47', '#7d5033'];
const HAIR = ['#1d1713', '#2c2018', '#4a3324', '#6d6a66', '#15161a'];
const TOPS = ['#c2553d', '#2e6d8e', '#d2b25a', '#4d7a4a', '#6d5a8e', '#d8d2c2', '#33404e', '#b9738a', '#3f8c86'];
const LEGS = ['#2b3442', '#4b4438', '#1f2226', '#6a6f78'];
type Walker = { x: number; z: number; rot: number; step: number; seen: number };

/** Everyone in the station, in ten draw calls. */
function Crowd({ s }: { s: Room }) {
  const refs = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const walkers = useRef(new Map<number, Walker>());
  const shift = useRef(-1);
  const tools = useMemo(() => ({ base: new THREE.Matrix4(), local: new THREE.Matrix4(), out: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), c: new THREE.Color() }), []);
  useFrame((st, raw) => {
    const d = tap.run;
    if (!d) return;
    const m = refs.current;
    const { base, local, out, q, e, p: pos, one, c } = tools;
    if (shift.current !== d.i) {
      shift.current = d.i;
      walkers.current.clear();
    }
    const dt = isPaused() ? 0 : Math.min(raw, 0.1);
    const n = d.gates.length;
    let k = 0;
    const put = (name: string, idx: number, x: number, y: number, z: number, rx = 0, color?: string) => {
      const mesh = m[name];
      if (!mesh) return;
      local.compose(pos.set(x, y, z), q.setFromEuler(e.set(rx, 0, 0)), one);
      mesh.setMatrixAt(idx, out.multiplyMatrices(base, local));
      if (color) mesh.setColorAt(idx, c.set(color));
    };
    let flags = 0;
    const draw = (p: Person, slot: number) => {
      if (k >= MAX) return;
      const gx = gateX(n, p.gate);
      let w = walkers.current.get(p.id);
      if (!w) {
        // Off the train through the nearest door
        const door = Math.round((gx + ((p.look % 5) - 2) * 1.6) / 4.8) * 4.8;
        w = { x: door, z: DOOR_Z, rot: 0, step: p.look, seen: 0 };
        walkers.current.set(p.id, w);
      }
      w.seen = st.clock.elapsedTime;
      const since = d.t - p.at;
      let tx = gx + (slot > 0 ? ((p.look % 7) - 3) * 0.035 : 0);
      let tz = slotZ(Math.max(0, slot));
      let speed = 7.5;
      if (p.state === 'paid') {
        tz = 9.5;
        speed = 4.6;
        if (w.z > GATE_Z + 1.4) tx = gx * 1.25;
      } else if (p.state === 'robbed') {
        tz = 11;
        speed = 9;
      } else if (p.state === 'caught') {
        // Held for a moment, then off back the way they came
        tx = since < 0.7 ? gx : gx + 1.45;
        tz = since < 0.7 ? w.z : DOOR_Z;
        speed = since < 0.7 ? 0 : 6;
      } else if (p.state === 'left') {
        tx = since < 0.8 ? gx + 0.9 : Math.sign(gx || 1) * 10.5;
        tz = since < 0.8 ? slotZ(6) : -4.4;
        speed = 5;
      }
      const dx = tx - w.x;
      const dz = tz - w.z;
      const far = Math.hypot(dx, dz);
      const go = Math.min(far, speed * dt);
      if (far > 0.02 && go > 0) {
        w.x += (dx / far) * go;
        w.z += (dz / far) * go;
        const want = Math.atan2(dx, dz);
        w.rot += Math.atan2(Math.sin(want - w.rot), Math.cos(want - w.rot)) * Math.min(1, dt * 12);
        w.step += go * 4.2;
      } else if (p.state === 'queue') w.rot += (0 - w.rot) * Math.min(1, dt * 8);
      const walking = far > 0.05 && speed > 0;
      const sw = walking ? Math.sin(w.step) * 0.65 : 0;
      const tall = 0.94 + (p.look % 11) * 0.012;
      base.compose(pos.set(w.x, walking ? Math.abs(Math.sin(w.step)) * 0.04 : 0, w.z), q.setFromEuler(e.set(0, w.rot, 0)), one.setScalar(tall));
      one.setScalar(1);
      const L = p.look;
      const top = TOPS[L % TOPS.length];
      put('torso', k, 0, 1.02, 0, 0, top);
      put('head', k, 0, 1.53, 0, 0, SKIN[(L * 7) % SKIN.length]);
      put('hair', k, 0, 1.74, -0.02, 0, HAIR[(L * 3) % HAIR.length]);
      put('eye', k * 2, -0.08, 1.55, 0.18);
      put('eye', k * 2 + 1, 0.08, 1.55, 0.18);
      put('leg', k * 2, -0.12, 0.72, 0, sw, LEGS[(L * 5) % LEGS.length]);
      put('leg', k * 2 + 1, 0.12, 0.72, 0, -sw, LEGS[(L * 5) % LEGS.length]);
      const paying = p.state === 'queue' && slot === 0 && !walking;
      put('arm', k * 2, -0.33, 1.28, 0, -sw * 0.8, top);
      put('arm', k * 2 + 1, 0.33, 1.28, 0, paying ? -1.35 : -0.75, top);
      // On Entry a stolen card is red from the start; on Advanced only the alarm hints at it
      const shown = d.entry ? p.fake : p.state === 'robbed' || p.state === 'caught';
      put('card', k, 0.33, paying ? 1.42 : 0.94, paying ? 0.62 : 0.46, -0.4, shown ? '#ff2d1a' : ['#f4efe0', '#58b7a8', '#5b86d6', '#e4b548'][L % 4]);
      put('bag', k, L % 3 ? 0 : 99, 1.04, -0.24, 0, TOPS[(L * 5 + 3) % TOPS.length]);
      if (p.flag && p.state === 'queue' && m.flag) {
        const f = m.flag;
        local.makeTranslation(w.x, 2.28 + Math.sin(st.clock.elapsedTime * 6 + L) * 0.05, w.z);
        f.setMatrixAt(flags, local);
        f.setColorAt(flags++, c.set(d.entry ? '#ff4a30' : '#ffc02e'));
      }
      k++;
    };
    for (const p of d.gone) {
      const w = walkers.current.get(p.id);
      if (!w || w.z < 9 || p.state === 'caught' || p.state === 'left') if (d.t - p.at < 3.2) draw(p, -1);
    }
    for (const g of d.gates) g.queue.forEach((p, i) => draw(p, i));
    for (const [id, w] of walkers.current) if (st.clock.elapsedTime - w.seen > 1) walkers.current.delete(id);
    for (const [name, mesh] of Object.entries(m)) {
      if (!mesh) continue;
      mesh.count = name === 'flag' ? flags : ['eye', 'leg', 'arm'].includes(name) ? k * 2 : k;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });
  const g = s.people;
  const part = (name: string, geo: THREE.BufferGeometry, count: number, material: THREE.Material, shadow = true) => (
    <instancedMesh key={name} ref={(x) => void (refs.current[name] = x)} args={[geo, material, count]} castShadow={shadow} frustumCulled={false} />
  );
  const black = useMemo(() => new THREE.MeshBasicMaterial({ color: '#16120e', fog: false }), []);
  useEffect(() => () => black.dispose(), [black]);
  return (
    <group>
      {part('torso', g.torso, MAX, s.cloth)}
      {part('head', g.head, MAX, s.cloth)}
      {part('hair', g.hair, MAX, s.cloth, false)}
      {part('eye', g.eye, MAX * 2, black, false)}
      {part('leg', g.leg, MAX * 2, s.cloth)}
      {part('arm', g.arm, MAX * 2, s.cloth, false)}
      {part('card', g.card, MAX, s.glow, false)}
      {part('bag', g.bag, MAX, s.cloth, false)}
      {part('flag', s.flagGeo, MAX, s.alarm, false)}
    </group>
  );
}

/** Pulls in before a shift, and away when it ends. */
function Train({ s }: { s: Room }) {
  const x = useRef(-46);
  useFrame((_, raw) => {
    const d = tap.run;
    if (!d) return;
    const goal = d.phase === 'done' || d.phase === 'over' ? 46 : 0;
    if (goal === 0 && x.current > 30) x.current = -46;
    x.current += (goal - x.current) * Math.min(1, Math.min(raw, 0.1) * (goal ? 0.9 : 2.2));
    s.rail.position.x = x.current;
  });
  return <primitive object={s.rail} />;
}
export function TapScene() {
  const gl = useThree((q) => q.gl);
  const quality = useSettings((q) => q.quality);
  const fancy = quality !== 'low';
  const s = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => s.dispose(), [s]);
  const cam = useRef({ t: tap.ready ? 9 : 0, x: 0, idle: 0 });
  const n = tap.run?.gates.length ?? 4;

  useMemo(() => {
    rt.resetScene(TAP_SCENE);
    rt.collision.bounds = { minX: -10, maxX: 10, minZ: -7, maxZ: 12 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: TAP });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === TAP_SCENE && useUI.getState().screen === 'game') return;
        tap.run = null;
        if (useUI.getState().worldActivity?.id === TAP) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d: Tap | null = tap.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(TAP)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    tap.ready = c.t > (calm ? 0.2 : 2);
    if (tap.ready && !isPaused() && !busy) for (let left = Math.min(raw, 0.25); left > 0; left -= 0.05) onTap(stepTap(d, Math.min(left, 0.05)));
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    c.x += ((d.phase === 'done' && aspect > 1.2 ? 2 : 0) - c.x) * Math.min(1, 3 * dt);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2);
    const out = tap.leaving ? Math.min(1, (performance.now() - tap.leaving) / 2000) : 0;
    const far = Math.max(1, 1.7 / aspect);
    // On a phone the gate panels cover more of the floor, so aim lower
    const low = gl.domElement.clientHeight < 460 && d.phase !== 'done' ? 1.15 : 0;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.12) * 0.1;
    rt.photo = { pos: [c.x + sway, 7.7 * far - intro * 1.5, GATE_Z + 7.8 * far + intro * 3 + out * 2], look: [c.x, 0.4 + intro * 1.8, 0.1 + low] };
    if (tap.leaving && performance.now() - tap.leaving > (calm ? 500 : 1500)) endTap();
  });

  return (
    <group>
      <color attach="background" args={['#26343a']} />
      <primitive object={s.group} />
      <Train s={s} />
      {Array.from({ length: n }, (_, i) => (
        <Gate key={i} i={i} n={n} s={s} />
      ))}
      <Crowd s={s} />
      <SimFx at={[0, 3, 3]} scale={1.3} />
      <directionalLight position={[4, 11, 8]} intensity={1.5} color="#fff0d2" castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={10} shadow-camera-bottom={-10} shadow-camera-near={1} shadow-camera-far={30} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#e4eef0" groundColor="#8a7a62" intensity={0.95} />
    </group>
  );
}
