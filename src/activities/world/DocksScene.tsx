'use client';
/**
 * Trade Finance Docks, the scene: Victoria Harbour at dusk. Ships load at the near quay, sail once you
 * have paid the seller, and reach the buyer's port on the far left, where the money comes back or does
 * not. Boxes on deck take the colour of whoever owes you. Rules: src/game/sims/tradeDocks.ts.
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
import { CURRENCIES, METHODS, moved, of, stepDock, type Cur, type Method } from '@/game/sims/tradeDocks';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, facade, painted, studioLight, swells } from './deskModels';
import { DOCKS, DOCKS_SCENE, docks, endDocks, onDock, openShip, usd } from './docksRun';

/** The same three colours mark who owes you on deck, on the buttons and in the list of money at sea. */
export const OWES: Record<Method, string> = { lc: '#3f9d6b', invoice: '#3f7fc4', loan: '#d98a2b' };
const BERTH_X = [2.2, -2.2, 6.6];
const QUAY_Z = 3.1;
const LANES = [1.1, -0.7, -2.4];
const PORT_X = -8.4;
const SLOTS = 12;

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.45, fog: false, ...o }));
  const r = makeRng(41);
  const k = new Kit(!fancy);
  const concrete = mat('#8d8a80', 0.95);
  const kerb = mat('#5c5a53', 0.9);
  const tar = mat('#3b3f43', 0.95);
  const red = mat('#b4402c', 0.55, 0.2);
  const cream = mat('#a39a87', 0.9, 0, { envMapIntensity: 0.15 });
  const steel = mat('#7d868c', 0.5, 0.5);
  const glass = mat('#27343f', 0.2, 0.4);
  const yellow = mat('#d9a733', 0.6);
  const boxes = ['#9c4632', '#3f6b84', '#c29a3a', '#5d7a56', '#8c8a83', '#7a4a63'].map((c) => mat(c, 0.75, 0.1));
  const lamp = keep(new THREE.MeshBasicMaterial({ color: '#ffd99a', fog: false }));

  // The near quay: apron, kerb, bollards, yard lines and stacked boxes behind
  k.box(concrete, 2.4, 0.05, 7.4, 21, 0.9, 6.6);
  k.box(kerb, 2.4, 0.42, 4.2, 21, 0.24, 0.3);
  // More yard behind the camera's usual spot: an upright tablet stands further back and sees it
  k.box(concrete, 0, 0.03, 26.7, 80, 0.9, 32);
  k.box(tar, 2.4, 0.51, 6.2, 21, 0.02, 0.9);
  for (let i = 0; i < 14; i++) k.box(yellow, -7.2 + i * 1.5, 0.53, 6.2, 0.7, 0.01, 0.06);
  for (let i = 0; i < 18; i++) k.put(kerb, new THREE.CylinderGeometry(0.07, 0.1, 0.24, 8), -7.4 + i * 1.18, 0.6, 4.2);
  for (let i = 0; i < 30; i++) {
    const x = -7 + (i % 15) * 1.32;
    const z = 7.3 + Math.floor(i / 15) * 0.75;
    for (let y = 0; y < r.int(1, 3); y++) k.box(r.pick(boxes), x, 0.71 + y * 0.42, z, 1.2, 0.4, 0.5, 0.01);
  }
  // A gantry crane over each berth
  for (const x of BERTH_X) {
    const c = x + 2.05;
    for (const [dx, dz] of [[-0.55, 4.45], [0.55, 4.45], [-0.55, 5.7], [0.55, 5.7]]) k.box(red, c + dx, 1.9, dz, 0.09, 2.8, 0.09);
    k.box(red, c, 2.1, 5.7, 1.2, 0.1, 0.1);
    k.box(red, c, 3.3, 4.45, 1.24, 0.14, 0.16);
    k.box(red, c, 3.3, 5.7, 1.24, 0.14, 0.16);
    for (const dx of [-0.24, 0.24]) k.box(red, c + dx, 3.44, 3.9, 0.1, 0.14, 4.6);
    k.box(steel, c, 3.7, 5.5, 0.55, 0.34, 0.6, 0.03);
    k.box(glass, c, 3.2, 3.6, 0.3, 0.26, 0.3, 0.02);
    k.box(red, c, 4.1, 4.6, 0.12, 1.3, 0.12);
    k.box(steel, c, 4.2, 3.3, 0.04, 0.04, 3, 0, 0.42);
    k.box(steel, c, 4.2, 5.2, 0.04, 0.04, 1.6, 0, -0.75);
    k.box(steel, c, 2.7, 3.6, 0.02, 0.9, 0.02);
    k.box(lamp, c, 3.34, 2.1, 0.16, 0.05, 0.05);
  }
  // The buyers' port on the far left: a pier, sheds, two small cranes and a light
  k.box(concrete, PORT_X - 2.6, 0.05, -0.8, 3.4, 0.7, 6);
  for (const z of [-2.8, -1, 0.9]) {
    k.box(cream, PORT_X - 2.9, 0.8, z, 1.7, 0.9, 1.3, 0.02);
    k.box(red, PORT_X - 2.9, 1.3, z, 1.85, 0.12, 1.45);
    k.box(glass, PORT_X - 2.03, 0.72, z, 0.03, 0.5, 0.8);
  }
  k.put(cream, new THREE.CylinderGeometry(0.16, 0.26, 2, 14), PORT_X - 1.3, 1.4, 1.8);
  k.put(red, new THREE.CylinderGeometry(0.2, 0.2, 0.3, 14), PORT_X - 1.3, 2.0, 1.8);
  k.put(lamp, new THREE.CylinderGeometry(0.13, 0.13, 0.24, 12), PORT_X - 1.3, 2.52, 1.8);
  k.put(red, new THREE.ConeGeometry(0.22, 0.24, 14), PORT_X - 1.3, 2.76, 1.8);
  // The far shore: a sea wall, a ferry pier and the towers
  k.box(kerb, 1, 0.1, -9.4, 46, 0.7, 4.4);
  k.box(cream, -4.6, 0.75, -6.9, 2.4, 0.6, 0.7);
  k.box(red, -4.6, 1.1, -6.9, 2.6, 0.1, 0.9);
  k.box(cream, -4.6, 1.5, -6.9, 0.34, 0.8, 0.34);
  const lit = (kind: number) => {
    const map = keep(facade(kind));
    const glow = keep(
      painted(512, 512, (c, g) => {
        c.fillStyle = '#000';
        c.fillRect(0, 0, 512, 512);
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++)
            if (g.chance(0.4)) {
              c.fillStyle = g.pick(['#ffd08a', '#ffe2b0', '#ffc070', '#cfe3ff']);
              c.globalAlpha = g.range(0.35, 1);
              c.fillRect(x * 64 + 12, y * 64 + 12, 40, 38);
            }
        c.globalAlpha = 1;
      }, 60 + kind),
    );
    return mat('#ffffff', kind ? 0.8 : 0.3, kind ? 0 : 0.3, { map, emissive: new THREE.Color('#ffffff'), emissiveMap: glow, emissiveIntensity: 0.75 });
  };
  const skins = [lit(0), lit(1), lit(2)];
  const tower = (x: number, z: number, w: number, h: number, d: number, kind: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.getAttribute('uv');
    const n = g.getAttribute('normal');
    const ox = r.int(0, 7);
    const oy = r.int(0, 7);
    for (let i = 0; i < uv.count; i++) {
      const across = Math.abs(n.getX(i)) > 0.5 ? d : w;
      const top = Math.abs(n.getY(i)) > 0.5;
      uv.setXY(i, top ? 0.001 : (ox + uv.getX(i) * Math.max(2, Math.round(across / 0.2))) / 8, top ? 0.001 : (oy + uv.getY(i) * Math.max(3, Math.round(h / 0.24))) / 8);
    }
    k.put(skins[kind], g, x, 0.4 + h / 2, z);
    k.box(steel, x, 0.45 + h, z, w * 0.6, 0.14, d * 0.6);
  };
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 25; i++) {
      const x = -20 + i * 1.72 + r.range(-0.25, 0.25) + row * 0.8;
      const mid = Math.exp(-(((x - 3) / 11) ** 2));
      tower(x, -8.3 - row * 1.8 + r.range(-0.2, 0.2), r.range(0.85, 1.35), r.range(1.4, 2.6) + mid * r.range(0.8, 3) + row * 1.1, r.range(0.85, 1.2), r.int(0, 2));
    }
  // Two landmarks of its own: a stepped spire and a slab with braces
  for (const [i, h] of [2.6, 4.6, 6.2].entries()) tower(5.6, -7.6, 1.7 - i * 0.42, h, 1.5 - i * 0.36, 0);
  k.put(steel, new THREE.CylinderGeometry(0.015, 0.07, 1.8, 8), 5.6, 7.6, -7.6);
  k.put(lamp, new THREE.SphereGeometry(0.07, 8, 6), 5.6, 8.5, -7.6);
  tower(-1.4, -7.7, 1.5, 5.2, 1.3, 0);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(cream, -1.4, 1.1 + i * 1.26, -7.03, 1.9, 0.05, 0.05, 0, 0, 0, s * 0.7);

  // Hills behind the city
  const hill = keep(new THREE.PlaneGeometry(64, 12, fancy ? 120 : 60, 16).rotateX(-Math.PI / 2));
  const p = hill.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const ridge = 4.6 + Math.sin(x * 0.21 + 1) * 1.5 + Math.sin(x * 0.53) * 0.7 + Math.sin(x * 1.7 + z) * 0.22;
    p.setY(i, ridge * Math.max(0, 1 - ((z + 0.5) / 6.4) ** 2) - 0.2);
  }
  hill.computeVertexNormals();
  const slope = mat('#3f5247', 1);

  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  const hills = new THREE.Mesh(hill, slope);
  hills.position.set(0, 0, -18);
  group.add(hills);
  const swell = keep(swells());
  swell.repeat.set(12, 7);
  const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(80, 34).rotateX(-Math.PI / 2)), mat('#2c5a68', 0.22, 0.25, { bumpMap: fancy ? swell : null, bumpScale: 1.6, envMapIntensity: 0.7 }));
  sea.position.set(0, 0, -4);
  sea.receiveShadow = fancy;
  group.add(sea);
  // Dusk: warm along the ridge, deep blue above
  const sky = keep(
    painted(64, 512, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#22334f');
      g.addColorStop(0.45, '#5b6a86');
      g.addColorStop(0.68, '#c58f77');
      g.addColorStop(0.8, '#f0b77c');
      g.addColorStop(1, '#f3cf9c');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 512);
    }),
  );
  const dome = new THREE.Mesh(keep(new THREE.PlaneGeometry(150, 46)), keep(new THREE.MeshBasicMaterial({ map: sky, fog: false, depthWrite: false })));
  dome.position.set(0, 14, -30);
  dome.renderOrder = -5;
  dome.userData.flat = true;
  group.add(dome);

  // One ship, pointing along -x
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.75, 0.5);
  hullShape.lineTo(-1.45, -0.12);
  hullShape.lineTo(1.4, -0.12);
  hullShape.lineTo(1.5, 0.4);
  hullShape.lineTo(-1.2, 0.36);
  hullShape.closePath();
  const hull = keep(new THREE.ExtrudeGeometry(hullShape, { depth: 0.72, bevelEnabled: fancy, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0, -0.36));
  const sk = new Kit(!fancy);
  sk.box(cream, 1.15, 0.78, 0, 0.36, 0.86, 0.66, 0.02);
  sk.box(glass, 0.96, 1.08, 0, 0.02, 0.12, 0.56);
  sk.box(cream, 1.12, 1.24, 0, 0.5, 0.05, 0.86);
  sk.box(red, 1.36, 1.2, 0, 0.18, 0.44, 0.26, 0.02);
  sk.box(steel, -1.35, 0.72, 0, 0.03, 0.6, 0.03);
  sk.box(lamp, 0.95, 0.92, 0, 0.02, 0.06, 0.4);
  const fittings = sk.meshes(false).map((m) => ({ geometry: keep(m.geometry), material: m.material as THREE.Material }));
  const deck = new Kit(true);
  const white = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let y = 0; y < 2 + ((i + j) % 2); y++) deck.box(white, -0.92 + i * 0.5, 0.52 + y * 0.25, -0.18 + j * 0.36, 0.47, 0.235, 0.335);
  const cargo = keep(deck.meshes(false)[0].geometry);
  // Each box its own shade, so one colour still reads as many boxes
  const n = cargo.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 36) col.fill(0.72 + r.next() * 0.42, i * 3, (i + 36) * 3);
  cargo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  white.dispose();
  const hullMat = mat('#2d3a45', 0.6, 0.2);
  const wake = keep(
    painted(128, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0, 'rgba(235,245,245,0.75)');
      g.addColorStop(1, 'rgba(235,245,245,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 26);
      c.lineTo(128, 0);
      c.lineTo(128, 64);
      c.lineTo(0, 38);
      c.fill();
    }),
  );
  return { group, sea, swell, hull, hullMat, fittings, cargo, wake, env, dispose: () => trash.forEach((t) => t.dispose()) };
}
type Harbor = ReturnType<typeof build>;

/** Along the dock, out into a lane, then across to the buyers' port. */
function sail(berth: number, lane: number, k: number) {
  const x0 = BERTH_X[berth];
  const e = k * k * (3 - 2 * k) * 0.55 + k * 0.45;
  const x = x0 + (PORT_X - x0) * e;
  const out = THREE.MathUtils.smoothstep(e, 0.02, 0.32);
  const z = QUAY_Z + (LANES[lane] - QUAY_Z) * out;
  const turn = Math.sin(Math.PI * THREE.MathUtils.clamp((e - 0.02) / 0.3, 0, 1)) * 0.32;
  return { x, z, turn };
}

/** One ship and the label over it. Ships are drawn by slot: run order modulo the pool. */
function Vessel({ slot, h }: { slot: number; h: Harbor }) {
  const root = useRef<THREE.Group>(null);
  const boat = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const foam = useRef<THREE.Mesh>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const boxes = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8c8a83', vertexColors: true, roughness: 0.7, fog: false, envMap: h.env, envMapIntensity: 0.4 }), [h]);
  const tag = useMemo(() => makeLabel(440, 132), []);
  const down = useRef([0, 0]);
  const st = useRef({ x: 0, z: 0, seen: -1, gone: 0, in: 0 });
  const tint = useMemo(() => new THREE.Color(), []);
  useEffect(() => () => {
    boxes.dispose();
    tag.tex.dispose();
  }, [boxes, tag]);
  useFrame((state, raw) => {
    const s = docks.run?.ships[slot];
    const g = root.current;
    if (!g || !boat.current || !ring.current || !sprite.current || !foam.current) return;
    if (!s || s.state === 'due' || !docks.ready) {
      g.visible = false;
      return;
    }
    const a = st.current;
    const dt = Math.min(raw, 0.1) * (isPaused() ? 0 : 1);
    a.in = Math.min(1, a.in + dt * 0.7);
    const over = s.state === 'paid' || s.state === 'lost' || s.state === 'sold' || s.state === 'refused' || s.state === 'left';
    if (over) a.gone += dt;
    const turned = s.state === 'refused' || s.state === 'left';
    const stay = s.state === 'lost' ? 3.6 : s.state === 'paid' ? 2.6 : 2;
    g.visible = a.gone < stay;
    if (!g.visible) return;
    const k = s.method ? s.t / s.voyage : 0;
    const p = sail(s.berth, slot % 3, Math.min(1, k));
    // In from the right, out to sea when turned down
    const arrive = 1 - THREE.MathUtils.smootherstep(a.in, 0, 1);
    const x = p.x + arrive * 9 + (turned ? a.gone * a.gone * 3 : 0);
    const bob = Math.sin(state.clock.elapsedTime * 1.3 + slot) * 0.025;
    const sink = s.state === 'lost' ? Math.min(1, a.gone / stay) : 0;
    g.position.set(x, 0.16 + bob, p.z);
    boat.current.rotation.set(sink * 0.35, p.turn * (s.state === 'sea' ? 1 : 0), bob * 0.5 + sink * 0.22);
    boat.current.position.y = -sink * 0.7;
    tint.set(s.state === 'lost' ? '#c8321c' : s.state === 'refused' || s.state === 'left' ? '#7b7a75' : s.troubled && Math.sin(state.clock.elapsedTime * 7) > 0 && s.state === 'sea' ? '#e0452c' : s.method ? OWES[s.method] : '#a79d8a');
    boxes.color.lerp(tint, Math.min(1, dt * 6 + 0.02));
    foam.current.visible = s.state === 'sea' && k < 0.98;
    const on = s.state === 'docked';
    ring.current.visible = on;
    const pick = docks.pick === s.id;
    const sc = 1 + Math.sin(state.clock.elapsedTime * 4) * 0.04;
    ring.current.scale.set(sc * 1.35, sc * 0.62, 1);
    (ring.current.material as THREE.MeshBasicMaterial).color.set(pick ? '#fff3c4' : '#ffc94a');
    const title = s.state === 'paid' ? usd(s.result, true) : s.state === 'lost' ? usd(s.result) : s.state === 'sold' ? 'Debt sold' : turned ? 'No deal' : on ? `${usd(s.value)} of ${s.goods}` : s.method === 'loan' ? s.seller : s.method === 'invoice' ? s.buyer : `${of(s.buyer)} bank`;
    const sub = s.state === 'paid' ? 'paid back' : s.state === 'lost' ? (s.fake ? 'fake cargo' : 'not paid back') : s.state === 'sold' ? 'another bank owns it' : turned ? s.seller : on ? `to ${s.place}` : s.troubled ? 'BUYER IN TROUBLE' : `owes ${usd(s.value * METHODS[s.method!].advance)}`;
    const bad = s.state === 'lost' || (s.state === 'paid' && s.result < 0) || (s.state === 'sea' && s.troubled);
    const good = s.state === 'paid' && !bad;
    paint(tag, `${title}|${sub}|${bad}|${good}|${pick}`, (c) => {
      c.fillStyle = pick ? '#dba636' : bad ? '#8f2413' : good ? '#1d6b3c' : 'rgba(16,27,38,0.94)';
      c.fillRect(0, 0, 440, 132);
      c.fillStyle = on ? '#ffc94a' : s.method ? OWES[s.method] : '#6f7f88';
      c.fillRect(0, 122, 440, 10);
      text(c, title, 220, 42, 44, pick ? '#1b2733' : '#ffffff', 'center', 800, 420);
      text(c, sub, 220, 92, 36, pick ? '#2b3036' : '#dfe6ea', 'center', 600, 420);
    });
    sprite.current.position.y = 2.05 + (good ? Math.min(0.8, a.gone) : 0);
  });
  const tap = {
    onPointerDown: (e: { clientX: number; clientY: number }) => void (down.current = [e.clientX, e.clientY]),
    onPointerUp: (e: { clientX: number; clientY: number }) => void (Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) < 8 && openShip(slot)),
  };
  return (
    <group ref={root} visible={false}>
      <group ref={boat}>
        <mesh geometry={h.hull} material={h.hullMat} castShadow />
        {h.fittings.map((f, i) => (
          <mesh key={i} geometry={f.geometry} material={f.material} />
        ))}
        <mesh geometry={h.cargo} material={boxes} castShadow />
      </group>
      <mesh ref={foam} position={[2.9, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ flat: true }}>
        <planeGeometry args={[2.8, 1.1]} />
        <meshBasicMaterial map={h.wake} transparent depthWrite={false} fog={false} opacity={0.6} />
      </mesh>
      <mesh ref={ring} position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ flat: true }}>
        <ringGeometry args={[1.5, 1.68, 48]} />
        <meshBasicMaterial transparent opacity={0.9} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.7, 0]} visible={false} {...tap}>
        <boxGeometry args={[3.6, 1.8, 1.4]} />
      </mesh>
      <sprite ref={sprite} position={[0, 2.05, 0]} scale={[2.2, 0.66, 1]} renderOrder={12} {...tap}>
        <spriteMaterial map={tag.tex} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** The exchange rates, on a lit sign across the water. */
function RateSign() {
  const tag = useMemo(() => makeLabel(640, 300), []);
  const m = useMemo(() => new THREE.MeshBasicMaterial({ map: tag.tex, fog: false, toneMapped: false }), [tag]);
  useEffect(() => () => {
    tag.tex.dispose();
    m.dispose();
  }, [tag, m]);
  useFrame(() => {
    const d = docks.run;
    if (!d) return;
    const list = (d.entry ? ['eur', 'real'] : ['eur', 'yen', 'real']) as Cur[];
    paint(tag, list.map((c) => `${(moved(d, c) * 100).toFixed(1)}${d.fx[c].mode}`).join('|'), (c) => {
      c.fillStyle = '#0a1016';
      c.fillRect(0, 0, 640, 300);
      list.forEach((id, i) => {
        const f = d.fx[id];
        const pc = moved(d, id) * 100;
        const y = (300 / list.length) * (i + 0.5);
        text(c, CURRENCIES[id].short, 30, y, 62, f.mode === 'steady' ? '#d5dee4' : '#ffcf5a', 'left', 800);
        text(c, `${pc > 0 ? '+' : ''}${pc.toFixed(1)}%`, 610, y, 66, pc < -0.5 ? '#ff7a5c' : pc > 0.5 ? '#6fe08e' : '#d5dee4', 'right', 800);
      });
    });
  });
  return (
    <group position={[1.4, 3.2, -6.2]}>
      <mesh position={[0, 0, -0.08]}>
        <boxGeometry args={[4, 1.96, 0.12]} />
        <meshStandardMaterial color="#20262b" roughness={0.6} fog={false} />
      </mesh>
      <mesh material={m}>
        <planeGeometry args={[3.8, 1.78]} />
      </mesh>
      {[-1.5, 1.5].map((x) => (
        <mesh key={x} position={[x, -1.9, -0.1]}>
          <boxGeometry args={[0.12, 2, 0.12]} />
          <meshStandardMaterial color="#39434a" roughness={0.6} fog={false} />
        </mesh>
      ))}
    </group>
  );
}

export function DocksScene() {
  const gl = useThree((s) => s.gl);
  const quality = useSettings((s) => s.quality);
  const fancy = quality !== 'low';
  const h = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => h.dispose(), [h]);
  const cam = useRef({ t: docks.ready ? 9 : 0, x: 0, idle: 0 });

  useMemo(() => {
    rt.resetScene(DOCKS_SCENE);
    rt.collision.bounds = { minX: -7, maxX: 7, minZ: -6, maxZ: 8 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: DOCKS });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === DOCKS_SCENE && useUI.getState().screen === 'game') return;
        docks.run = null;
        if (useUI.getState().worldActivity?.id === DOCKS) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d = docks.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(DOCKS)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    docks.ready = c.t > (calm ? 0.2 : 1.8);
    if (docks.ready && !isPaused() && !busy) {
      // Nothing left to decide: bring the last ships in quicker
      const idle = !d.ships.some((s) => s.state === 'due' || s.state === 'docked');
      let left = Math.min(raw, 0.25) * (idle ? 2 : 1);
      for (; left > 0; left -= 0.05) onDock(stepDock(d, Math.min(left, 0.05)));
    }
    h.swell.offset.x += dt * 0.008;
    h.swell.offset.y += dt * 0.004;
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    // The deal sheet covers the right side, so look a little that way while it is up
    const want = docks.pick !== null && aspect > 1.2 ? 1.5 : 0;
    c.x += (want - c.x) * Math.min(1, 2 * dt);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2.2);
    const out = docks.leaving ? Math.min(1, (performance.now() - docks.leaving) / 2200) : 0;
    const far = 14.5 * Math.max(1, 1.7 / aspect) + intro * 6 + out * 4;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.12) * 0.35;
    rt.photo = { pos: [c.x - 0.6 + sway, 7 + (far - 14.5) * 0.35 + intro * 2, far - 2.9], look: [c.x - 0.6, 1.1, -2.6] };
    // Long enough to see how the last ship did
    if (docks.leaving && performance.now() - docks.leaving > (calm ? 900 : 2600)) endDocks();
  });

  return (
    <group>
      <primitive object={h.group} />
      <RateSign />
      {Array.from({ length: SLOTS }, (_, i) => (
        <Vessel key={i} slot={i} h={h} />
      ))}
      <SimFx at={[0, 1.4, 1]} scale={2} />
      <directionalLight position={[-9, 8, 6]} intensity={1.7} color="#ffd9ae" castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={1} shadow-camera-far={30} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#a9bcd6" groundColor="#6a5a4c" intensity={0.8} />
    </group>
  );
}
