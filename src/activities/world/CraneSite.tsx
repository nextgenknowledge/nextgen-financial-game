'use client';
/**
 * Harbor Tower, the scene: a waterfront lot in Hong Kong with the city round it. You ride the crane cab and
 * the whole view climbs with the tower. The rules live in src/game/sims/harbourTower.ts; this file draws
 * the state and turns a tap on the scene into a drop.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { worldUniforms } from '@/engine/atlas';
import { VoxelBuilder } from '@/engine/voxel';
import { playSfx } from '@/engine/audio';
import { isPaused, useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { M } from '@/world/materials';
import { Water } from '@/world/Props';
import { FALL, W, floorCost, loadX, on, stepCrane, swayAt, topX, towerValue, usdK, type Crane } from '@/game/sims/harbourTower';
import { JOB_BY_ID } from '@/game/cityJobs';
import { makeLabel, paint, text } from './labels';
import { CRANE, CRANE_SCENE, crane, endCrane, pressCrane, sayCrane } from './craneRun';
import { CAB, CABLE, D, FH, HARBOR, JIB, STYLES, buildCrane, buildHook, buildRoof, buildStorey, buildSurroundings, styleOf } from './craneModels';

const WATER = [HARBOR];
const MAX = 34;
const BITS = 150;
/** How long the ending plays before the results. */
const END_SECONDS = { opened: 5.2, fell: 4.4, bank: 3.6 } as const;

interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  size: number;
}
interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  down: boolean;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const v3 = new THREE.Vector3();
const col = new THREE.Color();
const PARTY = ['#e6b23c', '#c2402f', '#2f8f57', '#3d6ea5', '#f3ead6'];

export function CraneSite() {
  const gl = useThree((s) => s.gl);
  const geo = useMemo(() => {
    const bit = new VoxelBuilder();
    bit.box(0, 0, 0, 1, 1, 1, '#ffffff', { ao: false });
    return {
      city: buildSurroundings(),
      crane: buildCrane(),
      hook: buildHook(),
      roof: buildRoof(),
      storeys: Array.from({ length: STYLES }, (_, i) => [buildStorey(i, false), buildStorey(i, true)]),
      cable: new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, -0.5, 0),
      line: new THREE.BoxGeometry(0.05, 1, 0.05).translate(0, -0.5, 0),
      bit: bit.build(),
    };
  }, []);
  const mats = useMemo(
    () => ({
      cable: new THREE.MeshBasicMaterial({ color: '#23272d' }),
      line: new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.55 }),
      rain: new THREE.LineBasicMaterial({ color: '#cfdcea', transparent: true, opacity: 0.45 }),
      bits: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    }),
    [],
  );
  const signs = useMemo(() => {
    const banner = makeLabel(640, 150);
    return { banner, bannerMat: new THREE.MeshBasicMaterial({ map: banner.tex }) };
  }, []);
  const rainGeo = useMemo(() => {
    const p: number[] = [];
    for (let i = 0; i < 260; i++) {
      const x = ((i * 37.7) % 60) - 30;
      const y = ((i * 17.3) % 34) - 12;
      const z = ((i * 11.9) % 34) - 16;
      p.push(x, y, z, x - 0.35, y - 1.1, z);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  }, []);
  useEffect(
    () => () => {
      for (const g of [geo.city, geo.crane, geo.hook, geo.roof, geo.cable, geo.line, geo.bit, rainGeo, ...geo.storeys.flat()]) g.dispose();
      for (const m of [...Object.values(mats), signs.bannerMat, signs.banner.tex]) m.dispose();
    },
    [geo, mats, signs, rainGeo],
  );

  const craneRef = useRef<THREE.Group>(null);
  const load = useRef<THREE.Group>(null);
  const hook = useRef<THREE.Mesh>(null);
  const loadMesh = useRef<THREE.Mesh>(null);
  const cable = useRef<THREE.Mesh>(null);
  const line = useRef<THREE.Mesh>(null);
  const lost = useRef<THREE.Mesh>(null);
  const roof = useRef<THREE.Mesh>(null);
  const banner = useRef<THREE.Mesh>(null);
  const rain = useRef<THREE.LineSegments>(null);
  const bits = useRef<THREE.InstancedMesh>(null);
  const storeys = useRef<(THREE.Mesh | null)[]>([]);
  const st = useRef({ h: 0, xs: [] as number[], beat: 0, shake: 0, squash: 0, bits: [] as Bit[], debris: null as Debris[] | null, ended: 0, idle: 0, party: 0, endBeat: false });

  useMemo(() => {
    rt.resetScene(CRANE_SCENE);
    rt.collision.bounds = { minX: -60, maxX: 60, minZ: -60, maxZ: 60 };
  }, []);

  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.sky = { t: 0.16, storm: 0 };
    worldUniforms.uGrime.value = 0.6;
    worldUniforms.uWet.value = 0;
    worldUniforms.uSnow.value = 0;
    useUI.getState().setWorldActivity({ id: CRANE });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    // Tapping anywhere on the scene lets go of the floor
    const tap = (e: PointerEvent) => {
      if (e.button === 0 && !isPaused() && !useUI.getState().loading.active) pressCrane('drop');
    };
    const el = gl.domElement;
    el.addEventListener('pointerdown', tap);
    return () => {
      clearTimeout(t);
      el.removeEventListener('pointerdown', tap);
      rt.frozen = false;
      rt.photo = null;
      rt.sky = null;
      // Left some other way (fast travel, back to the title): the run is off. A graphics change
      // only rebuilds the scene, so it carries on.
      setTimeout(() => {
        if (useScene.getState().interior === CRANE_SCENE && useUI.getState().screen === 'game') return;
        crane.run = null;
        if (useUI.getState().worldActivity?.id === CRANE) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, [gl]);

  const burst = (x: number, y: number, n: number, kind: 'dust' | 'gold' | 'party' | 'brick') => {
    const im = bits.current;
    if (!im) return;
    const list = st.current.bits;
    for (let i = 0; i < n; i++) {
      const b: Bit = {
        p: new THREE.Vector3(x + (Math.random() - 0.5) * W, y + Math.random() * 0.2, (Math.random() - 0.5) * D + (kind === 'dust' ? 0 : 1)),
        v: new THREE.Vector3((Math.random() - 0.5) * (kind === 'party' ? 12 : 7), kind === 'party' ? 6 + Math.random() * 9 : kind === 'dust' ? 0.6 + Math.random() : 3 + Math.random() * 4, (Math.random() - 0.2) * 6),
        life: kind === 'party' ? 3.2 : kind === 'dust' ? 0.7 : 1.3,
        size: kind === 'dust' ? 0.34 : kind === 'brick' ? 0.4 : 0.2,
      };
      const at = list.length < BITS ? list.push(b) - 1 : (Math.random() * BITS) | 0;
      list[at] = b;
      im.setColorAt(at, col.set(kind === 'gold' ? (i % 2 ? '#f6cf63' : '#fff3c4') : kind === 'dust' ? '#cfc6b4' : kind === 'brick' ? (i % 2 ? '#a5583e' : '#b9aa8c') : PARTY[i % PARTY.length]));
    }
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };

  /** The moment it goes: everything above the weak floor starts turning about that floor's edge. */
  const topple = (s: Crane) => {
    const px = s.floors[s.fellFrom].x + (s.fellTo * W) / 2;
    const py = (s.fellFrom + 1) * FH;
    st.current.debris = s.floors.map((f, i) => {
      const y = i * FH + FH / 2;
      const up = i > s.fellFrom;
      const w = up ? 0.32 : 0;
      return { x: f.x, y, vx: up ? s.fellTo * w * (y - py + 1) : 0, vy: up ? -s.fellTo * w * (f.x - px) : 0, r: 0, vr: up ? -s.fellTo * w : 0, down: !up };
    });
  };

  useFrame((_, raw) => {
    const s = crane.run;
    const a = st.current;
    if (!s) {
      // No run (a reload landed here): back to the building
      a.idle += raw;
      if (a.idle > 2 && !useUI.getState().loading.active) {
        a.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(CRANE)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    if (!isPaused() && !useUI.getState().loading.active) {
      // A slow frame still counts as time, in small steps so nothing jumps
      for (let left = dt; left > 0; left -= 1 / 30) sayCrane(stepCrane(s, Math.min(left, 1 / 30)));
      if (s.phase === 'end') a.ended += dt;
    }
    const n = s.floors.length;
    if (crane.beat !== a.beat) {
      a.beat = crane.beat;
      const fx = crane.said?.fx;
      const y = n * FH;
      if (fx === 'perfect' || fx === 'brace') burst(topX(s), y, fx === 'brace' ? 60 : 26, 'gold');
      if (fx === 'land' || fx === 'perfect') burst(topX(s), y - FH, 16, 'dust');
      if (fx === 'land' || fx === 'miss') a.shake = fx === 'miss' ? 0.5 : 0.25;
      if (fx === 'fell') {
        topple(s);
        a.shake = 0.5;
      }
      a.squash = fx === 'land' || fx === 'perfect' || fx === 'brace' ? 1 : a.squash;
    }
    if (s.phase === 'end' && !a.endBeat) {
      a.endBeat = true;
      if (s.ending === 'opened') burst(topX(s), n * FH + 1, 70, 'party');
      paint(signs.banner, s.ending!, (c) => {
        const good = s.ending === 'opened';
        c.fillStyle = good ? '#1e4d45' : '#9c2b1f';
        c.fillRect(0, 0, 640, 150);
        c.strokeStyle = '#f3ead6';
        c.lineWidth = 8;
        c.strokeRect(8, 8, 624, 134);
        text(c, good ? 'SOLD' : 'BANK OWNED', 320, 58, 66, '#f3ead6', 'center', 900, 590);
        text(c, good ? `${n} floors for ${usdK(towerValue(s))}` : 'Covenants broken', 320, 114, 34, '#ecd28a', 'center', 800, 590);
      });
      signs.banner.tex.needsUpdate = true;
    }

    // The crane and the camera climb with the tower
    const ease = Math.min(1, 3 * dt);
    a.h += (n * FH - a.h) * ease;
    const jib = a.h + JIB;
    craneRef.current?.position.set(0, jib, 0);

    // Storeys: straightened ones slide home, everything leans with the sway
    for (let i = 0; i < MAX; i++) {
      const mesh = storeys.current[i];
      if (!mesh) continue;
      const f = s.floors[i];
      mesh.visible = !!f;
      if (!f) {
        a.xs[i] = NaN;
        continue;
      }
      mesh.geometry = geo.storeys[styleOf(i, f.use)][f.quality === 'perfect' ? 1 : 0];
      a.xs[i] = Number.isNaN(a.xs[i] ?? NaN) ? f.x : a.xs[i] + (f.x - a.xs[i]) * Math.min(1, 5 * dt);
      const d = a.debris?.[i];
      if (d) {
        if (!d.down && !isPaused()) {
          // Turn as one piece at first, then come apart
          d.vy -= (a.ended < 0.7 ? 4 : 15) * dt;
          d.vr *= 1 + (a.ended < 0.7 ? 1.6 : 0) * dt;
          d.vx += s.fellTo * (a.ended < 0.7 ? 2.4 + i * 0.12 : 0) * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.r += (d.vr + (a.ended > 0.7 ? -s.fellTo * (0.3 + (i % 3) * 0.35) : 0)) * dt;
          if (d.y < 1 && d.vy < 0) {
            d.down = true;
            d.y = 0.9 + (i % 4) * 0.5;
            burst(d.x, 0.6, 16, i % 2 ? 'brick' : 'dust');
            playSfx('pop');
            a.shake = 0.6;
          }
        }
        mesh.position.set(d.x - Math.sin(-d.r) * (FH / 2), d.y - Math.cos(d.r) * (FH / 2), (i % 3) * 0.02);
        mesh.rotation.z = d.r;
        continue;
      }
      const sway = s.phase === 'end' ? 0 : swayAt(s, i);
      mesh.position.set(a.xs[i] + sway, i * FH, 0);
      mesh.rotation.z = i ? -(sway - swayAt(s, i - 1)) / FH / 2 : 0;
      const sq = i === n - 1 ? a.squash * Math.sin(a.squash * Math.PI) * 0.12 : 0;
      mesh.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
    }
    a.squash = Math.max(0, a.squash - dt * 4);

    // The load: swinging, falling, or not hooked on yet
    const lx = s.phase === 'swing' ? loadX(s) : s.phase === 'fall' ? s.dropX : 0;
    const hang = jib - CABLE + (CABLE - Math.sqrt(CABLE * CABLE - Math.min(30, lx * lx))) * 0.6;
    const k = s.phase === 'fall' ? Math.min(1, s.pt / FALL) : 0;
    const y = THREE.MathUtils.lerp(hang - 1.45 - FH, n * FH, k * k);
    const ready = s.phase === 'swing' || s.phase === 'fall';
    const broke = s.phase === 'swing' && s.cash < floorCost(s);
    if (load.current && loadMesh.current) {
      load.current.visible = ready && !broke;
      load.current.position.set(lx, y, 0);
      load.current.rotation.z = s.phase === 'swing' ? lx * 0.03 : load.current.rotation.z * 0.8;
      loadMesh.current.geometry = geo.storeys[styleOf(n, s.use)][0];
    }
    const hx = s.phase === 'swing' ? lx : lx * 0.5;
    const hy = hang - 1.45;
    if (hook.current) {
      hook.current.position.set(hx, hy, 0);
      hook.current.rotation.z = hx * 0.03;
      hook.current.visible = s.phase !== 'end';
    }
    if (cable.current) {
      cable.current.visible = s.phase !== 'end';
      cable.current.position.set(0, jib - 0.5, 0);
      const dx = hx;
      const dy = hy + 2.1 - (jib - 0.5);
      cable.current.scale.y = Math.hypot(dx, dy);
      cable.current.rotation.z = Math.atan2(dx, -dy);
    }
    // Plumb line from the load to the roof below
    if (line.current) {
      line.current.visible = s.phase === 'swing' && !broke;
      line.current.position.set(lx, y, D / 2 + 0.1);
      line.current.scale.y = Math.max(0.1, y - n * FH);
    }
    if (lost.current) {
      const l = s.lost;
      lost.current.visible = !!l && l.t < 2.2;
      if (l) {
        const way = Math.sign(l.x - topX(s)) || 1;
        lost.current.geometry = geo.storeys[styleOf(n, s.use)][0];
        lost.current.position.set(l.x + way * 2.4 * l.t, n * FH - 9 * l.t * l.t, 0.4);
        lost.current.rotation.z = -way * 1.5 * l.t;
      }
    }
    if (roof.current) {
      roof.current.visible = s.ending === 'opened';
      roof.current.position.set(a.xs[n - 1] ?? 0, n * FH, 0);
    }
    if (banner.current) {
      banner.current.visible = s.ending === 'opened' || s.ending === 'bank';
      const i = Math.max(0, Math.min(n - 1, Math.floor(n * 0.55)));
      banner.current.position.set(a.xs[i] ?? 0, Math.max(2.2, (i + 0.5) * FH), D / 2 + 1.15);
      const big = Math.max(1, n / 9);
      banner.current.scale.set(big, big, 1);
    }
    // Season, weather and time of day
    const storm = on(s, 'storm') && s.phase !== 'end';
    if (rt.sky) {
      rt.sky.storm += ((storm ? 0.85 : 0) - rt.sky.storm) * Math.min(1, 1.5 * dt);
      const t = s.phase === 'end' && s.ending === 'opened' ? 0.585 : 0.16 + 0.38 * Math.min(1, (s.season + s.drops / 3) / s.rank.quarters);
      rt.sky.t += (t - rt.sky.t) * Math.min(1, 1.2 * dt);
    }
    worldUniforms.uSnow.value += (0 - worldUniforms.uSnow.value) * Math.min(1, 1.2 * dt);
    if (rain.current) {
      rain.current.visible = !!rt.sky && rt.sky.storm > 0.2;
      rain.current.position.set(0, a.h + 4 - ((s.t * 22) % 8), 0);
    }

    // Dust, gold and confetti
    const im = bits.current;
    if (im) {
      a.bits.forEach((b, i) => {
        b.life -= dt;
        b.v.y -= (b.size === 0.34 ? -0.4 : 9) * dt;
        if (b.size === 0.2) b.v.multiplyScalar(1 - 0.9 * dt);
        b.p.addScaledVector(b.v, dt);
        const size = b.life <= 0 ? 0 : b.size * Math.min(1, b.life * 2);
        im.setMatrixAt(i, m4.compose(b.p, q.setFromEuler(e3.set(b.life * 5, b.life * 7, 0)), v3.set(size, size, b.size === 0.2 ? size * 0.3 : size)));
      });
      im.count = a.bits.length;
      im.instanceMatrix.needsUpdate = true;
    }
    if (s.ending === 'opened' && a.ended - a.party > 0.9 && a.ended < 4) {
      a.party = a.ended;
      burst((Math.random() - 0.5) * 4, n * FH + 1, 40, 'party');
    }

    // Camera: level with the work, pulled back on narrow screens; at the end it shows the whole thing
    const cam = gl.domElement;
    const aspect = cam.clientWidth / Math.max(1, cam.clientHeight);
    const near = Math.max(26, 19 / aspect + 8);
    a.shake = Math.max(0, a.shake - dt * 1.6);
    const sh = calm ? 0 : a.shake * 0.35;
    const jx = Math.sin(s.t * 61) * sh;
    const jy = Math.cos(s.t * 53) * sh;
    const p = s.phase === 'end' ? THREE.MathUtils.smoothstep(a.ended, 0.15, 2.2) : 0;
    const tall = Math.max(8, n * FH);
    const far = Math.max(near, (tall * 1.35 + 14) / Math.min(1, aspect * 1.15));
    const ang = 0.16 + p * (calm ? 0.12 : 0.12 + a.ended * 0.07);
    const dist = THREE.MathUtils.lerp(near, far, p);
    const ly = THREE.MathUtils.lerp(a.h + 1.5, tall * 0.58, p);
    const cy = THREE.MathUtils.lerp(a.h + 7, tall * 0.62 + 4, p);
    const cx = THREE.MathUtils.lerp(aspect < 1 ? 0 : -1.6, 0, p);
    rt.photo = { pos: [cx + Math.sin(ang) * dist + jx, cy + jy, Math.cos(ang) * dist], look: [cx + jx, ly + jy, 0] };

    rt.player.set(CAB[0], jib + CAB[1], CAB[2]);
    rt.playerRotY = 1.05;
    if (a.ended > END_SECONDS[s.ending ?? 'opened']) endCrane();
  });

  return (
    <group>
      <mesh geometry={geo.city} material={M.vc} receiveShadow />
      <Water rects={WATER} />
      <group ref={craneRef}>
        <mesh geometry={geo.crane} material={M.vc} castShadow />
      </group>
      {Array.from({ length: MAX }, (_, i) => (
        <mesh key={i} ref={(m) => void (storeys.current[i] = m)} geometry={geo.storeys[0][0]} material={M.vc} castShadow receiveShadow visible={false} />
      ))}
      <group ref={load} visible={false}>
        <mesh ref={loadMesh} geometry={geo.storeys[0][0]} material={M.vc} castShadow />
      </group>
      <mesh ref={hook} geometry={geo.hook} material={M.vc} />
      <mesh ref={cable} geometry={geo.cable} material={mats.cable} />
      <mesh ref={line} geometry={geo.line} material={mats.line} visible={false} />
      <mesh ref={lost} geometry={geo.storeys[0][0]} material={M.vc} visible={false} />
      <mesh ref={roof} geometry={geo.roof} material={M.vc} visible={false} castShadow />
      <mesh ref={banner} material={signs.bannerMat} visible={false}>
        <planeGeometry args={[5.4, 1.27]} />
      </mesh>
      <lineSegments ref={rain} geometry={rainGeo} material={mats.rain} visible={false} frustumCulled={false} />
      <instancedMesh ref={bits} args={[geo.bit, mats.bits, BITS]} frustumCulled={false} count={0} />
    </group>
  );
}
