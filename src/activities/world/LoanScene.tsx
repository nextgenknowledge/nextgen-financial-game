'use client';
/**
 * The Loan Desk, the scene: your side of a desk in the old banking hall. Borrowers come in through
 * the far doors, sit down across from you, and react to what you decide. Rules: src/game/sims/loanDesk.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { Avatar, type AnimState } from '@/world/Avatar';
import { LitePerson } from '@/world/LitePerson';
import { dressLook } from '@/world/InteriorScene';
import { makeRng } from '@/game/rng';
import { JOB_BY_ID } from '@/game/cityJobs';
import { Kit, painted, studioLight, walnut } from './deskModels';
import { SimFx } from './SimFx';
import { LOAN, LOAN_SCENE, endLoans, loan, sitDown } from './loanRun';

const CHAIR = -0.55;
const DOOR_Z = -11.6;

function buildHall(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.45, fog: false, ...o }));
  const vein = (base: string, dark: string, seed: number) =>
    keep(
      painted(512, 512, (c, r) => {
        c.fillStyle = base;
        c.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 70; i++) {
          c.strokeStyle = dark;
          c.globalAlpha = r.range(0.05, 0.28);
          c.lineWidth = r.range(0.6, 3);
          c.beginPath();
          let x = r.next() * 512;
          let y = r.next() * 512;
          c.moveTo(x, y);
          for (let j = 0; j < 9; j++) c.lineTo((x += r.range(-14, 52)), (y += r.range(-22, 46)));
          c.stroke();
        }
        c.globalAlpha = 1;
      }, seed),
    );
  const tiles = keep(
    painted(512, 512, (c, r) => {
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          const k = r.range(0.9, 1.08);
          c.fillStyle = new THREE.Color((x + y) % 2 ? '#c5bba6' : '#59645f').multiplyScalar(k).getStyle();
          c.fillRect(x * 128, y * 128, 128, 128);
          for (let i = 0; i < 14; i++) {
            c.strokeStyle = (x + y) % 2 ? 'rgba(110,96,74,0.16)' : 'rgba(190,200,190,0.14)';
            c.beginPath();
            c.moveTo(x * 128 + r.next() * 128, y * 128 + r.next() * 128);
            c.lineTo(x * 128 + r.next() * 128, y * 128 + r.next() * 128);
            c.stroke();
          }
          c.strokeStyle = 'rgba(30,30,26,0.5)';
          c.strokeRect(x * 128, y * 128, 128, 128);
        }
    }, 6),
  );
  tiles.repeat.set(4, 6);
  const grain = keep(walnut());
  const wood = mat('#c9ae97', 0.38, 0, { map: grain });
  const dark = mat('#86705f', 0.45, 0, { map: grain });
  const marble = mat('#b9b3a4', 0.35, 0, { map: vein('#f3efe6', '#7b7468', 2) });
  const greenStone = mat('#93a79c', 0.3, 0, { map: vein('#4e6a5d', '#c3d3c5', 5) });
  const floor = mat('#b0aa9e', 0.28, 0, { map: tiles });
  const plaster = mat('#a89f8c', 0.95);
  const brass = mat('#bb9344', 0.25, 0.92);
  const steel = mat('#8e979b', 0.28, 0.9);
  const leather = mat('#5d2d22', 0.5);
  const blotter = mat('#27433b', 0.9);
  const paper = mat('#aaa695', 0.95);
  const black = mat('#1d2022', 0.4, 0.3);
  const leaf = mat('#426b3c', 0.8);
  const shade = mat('#2d6a4e', 0.3, 0, { emissive: new THREE.Color('#1d5a3e'), emissiveIntensity: 0.5 });
  const pane = keep(new THREE.MeshBasicMaterial({ color: '#d5e4ea', fog: false }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: '#ffe2ab', fog: false }));
  const k = new Kit(!fancy);
  k.box(floor, 0, -0.05, -4, 15, 0.1, 20);
  k.box(plaster, 0, 3.7, -12.2, 15, 7.6, 0.2);
  k.box(plaster, 0, 7.4, -4, 15, 0.2, 20);
  for (const s of [-1, 1]) {
    k.box(plaster, s * 7.4, 3.7, -4, 0.2, 7.6, 20);
    k.box(greenStone, s * 7.26, 0.7, -4, 0.1, 1.4, 20);
    k.box(brass, s * 7.2, 1.42, -4, 0.08, 0.05, 20);
    // Columns down each side, and tall windows between them
    for (let i = 0; i < 4; i++) {
      const z = -10.2 + i * 3.6;
      k.put(marble, new THREE.CylinderGeometry(0.34, 0.4, 5.6, fancy ? 28 : 14), s * 5.4, 3.1, z);
      k.box(marble, s * 5.4, 0.16, z, 1.05, 0.32, 1.05, 0.04);
      k.box(marble, s * 5.4, 6, z, 1, 0.26, 1, 0.04);
      k.put(brass, new THREE.TorusGeometry(0.42, 0.045, 8, 30), s * 5.4, 0.4, z, Math.PI / 2);
      k.put(brass, new THREE.TorusGeometry(0.37, 0.04, 8, 30), s * 5.4, 5.8, z, Math.PI / 2);
      if (i < 3) {
        const w = z + 1.8;
        k.box(pane, s * 7.28, 3.9, w, 0.05, 3.7, 1.7);
        for (const d of [-0.85, -0.28, 0.28, 0.85]) k.box(black, s * 7.24, 3.9, w + d, 0.08, 3.8, 0.05);
        for (const y of [2.05, 3.3, 4.55, 5.75]) k.box(black, s * 7.24, y, w, 0.08, 0.05, 1.75);
      }
    }
    k.box(marble, s * 5.4, 6.3, -4, 1.1, 0.34, 20, 0.05);
  }
  for (let z = -11; z < 5; z += 2.4) k.box(plaster, 0, 7.2, z, 10, 0.24, 0.3);
  // The street doors, with a fanlight above
  k.box(wood, 0, 1.75, -12.02, 3.6, 3.5, 0.16, 0.03);
  for (const s of [-1, 1]) {
    k.box(pane, s * 0.82, 1.95, -11.93, 1.15, 2.4, 0.04);
    for (const y of [1.35, 2.15, 2.95]) k.box(wood, s * 0.82, y, -11.9, 1.2, 0.06, 0.05);
    k.box(brass, s * 0.16, 1.6, -11.86, 0.05, 0.75, 0.06, 0.02);
  }
  k.put(pane, new THREE.CircleGeometry(1.7, 30, 0, Math.PI), 0, 3.56, -11.95);
  for (let i = 0; i <= 6; i++) k.box(wood, Math.cos((i / 6) * Math.PI) * 0.85, 3.56 + Math.sin((i / 6) * Math.PI) * 0.85, -11.9, 1.7, 0.05, 0.05, 0, 0, 0, (i / 6) * Math.PI);
  k.put(brass, new THREE.TorusGeometry(1.74, 0.07, 8, 40, Math.PI), 0, 3.56, -11.9);
  // Teller windows on the left, the vault on the right
  k.box(wood, -3.6, 0.6, -9.6, 2.4, 1.2, 0.9, 0.03);
  k.box(marble, -3.6, 1.24, -9.6, 2.6, 0.08, 1.1, 0.02);
  for (const x of [-4.7, -3.6, -2.5]) k.box(wood, x, 2.05, -9.6, 0.1, 1.6, 0.14);
  k.box(wood, -3.6, 2.9, -9.6, 2.5, 0.22, 0.3, 0.03);
  for (let x = -4.6; x < -2.5; x += 0.14) k.put(brass, new THREE.CylinderGeometry(0.012, 0.012, 1.4, 6), x, 2.05, -9.6);
  k.box(marble, 3.7, 1.75, -10.7, 3, 3.5, 0.7, 0.05);
  k.put(steel, new THREE.CylinderGeometry(1.2, 1.2, 0.35, fancy ? 48 : 24).rotateX(Math.PI / 2), 3.7, 1.75, -10.2);
  k.put(brass, new THREE.TorusGeometry(1.18, 0.07, 10, 48), 3.7, 1.75, -10);
  k.put(brass, new THREE.TorusGeometry(0.36, 0.035, 8, 30), 3.7, 1.75, -9.88);
  for (let i = 0; i < 3; i++) k.put(brass, new THREE.CylinderGeometry(0.022, 0.022, 0.95, 8), 3.7, 1.75, -9.88, 0, 0, (i / 3) * Math.PI);
  for (let i = 0; i < 10; i++) k.put(brass, new THREE.CylinderGeometry(0.055, 0.055, 0.1, 12).rotateX(Math.PI / 2), 3.7 + Math.cos((i / 10) * 6.283) * 0.95, 1.75 + Math.sin((i / 10) * 6.283) * 0.95, -10);
  // Globe lamps
  for (const z of [-8.5, -4.5]) {
    k.put(brass, new THREE.CylinderGeometry(0.02, 0.02, 2, 8), 0, 6.2, z);
    k.put(brass, new THREE.CylinderGeometry(0.26, 0.2, 0.1, 20), 0, 5.2, z);
    k.put(glow, new THREE.SphereGeometry(0.4, fancy ? 24 : 12, fancy ? 18 : 10), 0, 4.9, z);
  }
  // Plants by the columns
  for (const s of [-1, 1]) {
    k.put(brass, new THREE.CylinderGeometry(0.3, 0.22, 0.5, 18), s * 4.3, 0.25, -6.4);
    for (let i = 0; i < 9; i++) k.put(leaf, new THREE.SphereGeometry(0.16, 8, 6).scale(0.55, 2.4, 0.3), s * 4.3 + Math.cos(i * 0.7) * 0.2, 0.95 + (i % 3) * 0.13, -6.4 + Math.sin(i * 0.7) * 0.2, Math.sin(i * 0.7) * 0.45, 0, -Math.cos(i * 0.7) * 0.45);
  }
  // Your desk: slab, blotter, lamp, stamps, pen, a tray of folders
  k.box(wood, 0, 1.04, 1.15, 5.4, 0.1, 1.9, 0.03);
  k.box(dark, 0, 0.5, 0.45, 5, 1, 0.12, 0.02);
  k.box(blotter, 0, 1.095, 1.3, 2.5, 0.015, 1.15, 0.005);
  k.box(paper, -0.25, 1.11, 1.2, 0.55, 0.012, 0.75, 0, 0, 0.08);
  k.box(paper, 0.42, 1.11, 1.25, 0.55, 0.012, 0.75, 0, 0, -0.06);
  k.put(black, new THREE.CylinderGeometry(0.014, 0.01, 0.36, 8), 0.95, 1.12, 1.25, Math.PI / 2, 0.5);
  for (const [x, z] of [[1.6, 0.75], [1.85, 0.85]]) {
    k.put(wood, new THREE.CylinderGeometry(0.03, 0.045, 0.16, 12), x, 1.22, z);
    k.box(black, x, 1.12, z, 0.16, 0.06, 0.1, 0.01);
  }
  k.put(brass, new THREE.CylinderGeometry(0.16, 0.19, 0.04, 24), -1.9, 1.11, 0.75);
  k.put(brass, new THREE.CylinderGeometry(0.018, 0.018, 0.5, 10), -1.9, 1.36, 0.75);
  k.put(shade, new THREE.CylinderGeometry(0.13, 0.13, 0.62, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).rotateX(-Math.PI / 2), -1.9, 1.6, 0.75, 0, Math.PI / 2);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? paper : leather, 2.25, 1.11 + i * 0.03, 1.5, 0.6, 0.025, 0.8, 0.004, 0, 0.02 * i);
  // Their chair
  k.box(leather, 0, 0.74, CHAIR, 0.95, 0.14, 0.85, 0.06);
  k.box(leather, 0, 1.4, CHAIR - 0.42, 0.95, 1.2, 0.14, 0.06, -0.06);
  for (const s of [-1, 1]) {
    k.box(dark, s * 0.5, 1.02, CHAIR, 0.08, 0.07, 0.75, 0.025);
    for (const z of [-0.34, 0.34]) k.put(dark, new THREE.CylinderGeometry(0.035, 0.03, 0.7, 10), s * 0.4, 0.35, CHAIR + z);
  }
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  return { group, dispose: () => trash.forEach((t) => t.dispose()) };
}

/** Whoever is in the chair: in through the doors, sits, then leaves the way they came. */
function Visitor({ seed }: { seed: number }) {
  const lite = useSettings((s) => s.quality === 'low');
  const look = useMemo(() => dressLook(makeRng(seed), seed % 3 ? 'casual' : 'smart'), [seed]);
  const g = useRef<THREE.Group>(null);
  const anim = useRef<AnimState>({ speed: 0.7, grounded: true });
  const st = useRef({ t: 0, out: 0 });
  useFrame((state, raw) => {
    const grp = g.current;
    const s = st.current;
    if (!grp || !loan.run) return;
    const dt = Math.min(raw, 0.1);
    if (loan.ready) s.t += dt;
    const back = loan.outAt ? (performance.now() - loan.outAt) / 1000 : 0;
    const leaving = back > 1.6;
    if (leaving) s.out += dt;
    const go = THREE.MathUtils.clamp(s.t / 2.7, 0, 1);
    const away = THREE.MathUtils.clamp(s.out / 2.7, 0, 1);
    const sitting = go >= 1 && !leaving;
    if (go >= 1) sitDown();
    const k = leaving ? 1 - away : go;
    // Round the chair rather than through it
    const x = k > 0.8 ? THREE.MathUtils.lerp(0.95, 0, THREE.MathUtils.smoothstep(k, 0.86, 1)) : THREE.MathUtils.lerp(0.2, 0.95, THREE.MathUtils.smoothstep(k, 0.3, 0.8));
    const z = THREE.MathUtils.lerp(DOOR_Z, CHAIR, Math.min(1, k / 0.94));
    grp.position.set(x, sitting ? 0.34 : 0, sitting ? CHAIR + 0.05 : z);
    grp.visible = away < 1;
    const yaw = leaving ? Math.PI : 0;
    grp.rotation.y += (yaw - grp.rotation.y) * Math.min(1, 8 * dt);
    anim.current.sitting = sitting;
    anim.current.speed = sitting ? 0 : 0.75;
    anim.current.wave = sitting && loan.mood === 'happy' ? 1 : 0;
    // A small nod while talking; shoulders drop at bad news
    const talk = sitting && performance.now() - loan.saidAt < 1800;
    const tilt = loan.mood === 'sad' && sitting ? 0.12 : talk ? Math.sin(state.clock.elapsedTime * 9) * 0.018 : 0;
    grp.rotation.x += (tilt - grp.rotation.x) * Math.min(1, 7 * dt);
  });
  return (
    <group ref={g} position={[0, 0, DOOR_Z]}>
      {lite ? <LitePerson config={look} anim={anim} /> : <Avatar config={look} anim={anim} />}
    </group>
  );
}

export function LoanScene() {
  const gl = useThree((s) => s.gl);
  const quality = useSettings((s) => s.quality);
  const fancy = quality !== 'low';
  const hall = useMemo(() => buildHall(gl, fancy), [gl, fancy]);
  useEffect(() => () => hall.dispose(), [hall]);
  const seed = useMemo(() => Math.floor(Math.random() * 1e6), []);
  const cam = useRef({ t: loan.ready ? 9 : 0, idle: 0, away: 0 });
  const aim = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.8, -2);
    return o;
  }, []);

  useMemo(() => {
    rt.resetScene(LOAN_SCENE);
    rt.collision.bounds = { minX: -7, maxX: 7, minZ: -6, maxZ: 8 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: LOAN });
    const h = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(h);
      rt.frozen = false;
      rt.photo = null;
      setTimeout(() => {
        if (useScene.getState().interior === LOAN_SCENE && useUI.getState().screen === 'game') return;
        loan.run = null;
        if (useUI.getState().worldActivity?.id === LOAN) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d = loan.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(LOAN)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    if (!useUI.getState().loading.active) c.t += dt;
    loan.ready = c.t > (calm ? 0.2 : 1.6);
    // Tilt down a little once there are papers to read
    c.away += ((d.phase === 'years' ? 1 : 0) - c.away) * Math.min(1, 1.5 * dt);
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    const intro = 1 - THREE.MathUtils.smootherstep(c.t, 0, calm ? 0.1 : 2);
    const back = Math.max(0, 1.6 - aspect) * 2.2;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.4) * 0.03;
    // The worksheet covers the right, the papers the bottom: keep the face in the clear part
    const side = aspect > 1.2 ? 0.55 : 0;
    rt.photo = {
      pos: [side * 0.6 + sway + intro * 2.4, 2.3 + intro * 1.5 + c.away * 0.5, 2.95 + back + intro * 1.4],
      look: [side, 1.42 + c.away * 0.4, -2.4],
    };
    if (loan.leaving && performance.now() - loan.leaving > 900) endLoans();
  });

  return (
    <group>
      <primitive object={hall.group} />
      {loan.run && <Visitors seed={seed} />}
      <SimFx at={[1.35, 1.25, 0.2]} scale={1} />
      <primitive object={aim} />
      <directionalLight target={aim} position={[-8, 9, 1]} color="#ffeccd" intensity={1.7} castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={0.5} shadow-camera-far={26} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <pointLight position={[-1.6, 1.9, 1.1]} color="#ffdca2" intensity={3.2} distance={4.5} decay={1.7} />
      <pointLight position={[0, 4.6, -5]} color="#ffe3b0" intensity={10} distance={11} decay={1.7} />
    </group>
  );
}
/** Swaps in a new person when the next one is called. */
function Visitors({ seed }: { seed: number }) {
  const [at, setAt] = useState(loan.run?.at ?? 0);
  useFrame(() => {
    const now = loan.run?.at ?? at;
    if (now !== at) setAt(now);
  });
  return <Visitor key={at} seed={seed + at * 31} />;
}
