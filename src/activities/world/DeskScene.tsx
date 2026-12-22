'use client';
/**
 * Earnings Desk, the scene: your desk in a corner office over Manhattan. You see it once as you sit
 * down, then the view settles square on the middle monitor and the terminal page (DeskTerminal.tsx)
 * is laid exactly over its glass. The side screens show the market and your book; the light outside
 * moves through the trading day.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { isPaused, useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import { SimFx } from './SimFx';
import { BOOK, TICKS, bookNow, company, priceNow, stepDesk, totalPnl, type Desk } from '@/game/sims/earningsDesk';
import { JOB_BY_ID } from '@/game/cityJobs';
import { makeLabel, text } from './labels';
import { DESK, DESK_SCENE, desk, endDesk, money, onDesk } from './deskRun';
import { SCREEN, SIDE, SIDES, buildOffice } from './deskModels';

const SIT = 3.1; // seconds from arriving to the terminal lighting up
const FOV = Math.tan((55 * Math.PI) / 360) * 2;

/** Light through the day: before the bell, midday, after the close. */
const DAY = [
  { top: '#5f88b8', low: '#f3c193', city: '#ffdcb8', sun: '#ffb877', power: 2.2 },
  { top: '#4f93d1', low: '#cfe2ee', city: '#ffffff', sun: '#fff1da', power: 2.6 },
  { top: '#56699f', low: '#f0a06c', city: '#f2b48c', sun: '#ff9a55', power: 2.4 },
].map((d) => ({ top: new THREE.Color(d.top), low: new THREE.Color(d.low), city: new THREE.Color(d.city), sun: new THREE.Color(d.sun), power: d.power }));

const AMBER = '#eaa53a';
const UP = '#6cc482';
const DOWN = '#f07a60';

function line(c: CanvasRenderingContext2D, v: number[], n: number, x: number, y: number, w: number, h: number, color: string) {
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const pad = (hi - lo) * 0.1 || 1e-6;
  c.strokeStyle = color;
  c.lineWidth = 3;
  c.beginPath();
  v.forEach((p, i) => {
    const X = x + (i / Math.max(1, n - 1)) * w;
    const Y = y + h - ((p - lo + pad) / (hi - lo + 2 * pad)) * h;
    if (i) c.lineTo(X, Y);
    else c.moveTo(X, Y);
  });
  c.stroke();
}

function drawMarket(c: CanvasRenderingContext2D, w: number, h: number, s: Desk) {
  const co = company(s);
  c.fillStyle = '#101213';
  c.fillRect(0, 0, w, h);
  text(c, 'MARKET INDEX', 24, 34, 24, AMBER, 'left', 800);
  const idx = co.index.slice(0, s.phase === 'live' || s.phase === 'review' ? s.tick + 1 : 1);
  const now = idx[idx.length - 1] - 1;
  text(c, `${now >= 0 ? '+' : ''}${(now * 100).toFixed(2)}%`, w - 24, 34, 28, now >= 0 ? UP : DOWN, 'right', 800);
  c.strokeStyle = '#2c3134';
  for (let i = 0; i < 4; i++) c.strokeRect(24, 64 + i * 42, w - 48, 42);
  if (idx.length > 1) line(c, idx, TICKS + 1, 24, 64, w - 48, 168, '#86b4dc');
  else text(c, 'Opens 9:30', w / 2, 148, 26, '#a3aaa8');
  s.companies.forEach((k, i) => {
    const y = 262 + i * 27;
    const done = s.results[i];
    text(c, k.firm.ticker, 24, y, 22, i === s.day ? AMBER : '#e8e4da', 'left', 800);
    text(c, k.firm.name, 120, y, 20, '#a3aaa8', 'left', 600, 240);
    text(c, done ? `${done.move >= 0 ? '+' : ''}${(done.move * 100).toFixed(1)}%` : i === s.day ? 'Today' : `Day ${i + 1}`, w - 24, y, 21, done ? (done.move >= 0 ? UP : DOWN) : '#a3aaa8', 'right', 800);
  });
}
function drawBook(c: CanvasRenderingContext2D, w: number, h: number, s: Desk, live: number[]) {
  c.fillStyle = '#101213';
  c.fillRect(0, 0, w, h);
  const p = totalPnl(s);
  text(c, 'YOUR BOOK', 24, 34, 24, AMBER, 'left', 800);
  text(c, money(s.equity), w - 24, 34, 28, '#e8e4da', 'right', 800);
  text(c, money(p, true), 24, 92, 54, p >= 0 ? UP : DOWN, 'left', 800);
  c.strokeStyle = '#2c3134';
  for (let i = 0; i < 3; i++) c.strokeRect(24, 132 + i * 46, w - 48, 46);
  const curve = [...s.curve, ...live];
  line(c, curve.length > 1 ? curve : [BOOK, BOOK], Math.max(2, curve.length), 24, 132, w - 48, 138, p >= 0 ? UP : DOWN);
  const b = bookNow(s);
  const rows: [string, number][] = [['Stock', b.shares], ['Calls', b.calls], ['Puts', b.puts], ['Index hedge', -b.hedge]];
  rows.filter(([, v]) => Math.abs(v) > 1).slice(0, 3).forEach(([k, v], i) => {
    text(c, k, 24, 298 + i * 28, 22, '#a3aaa8', 'left', 700);
    text(c, money(v, true), w - 24, 298 + i * 28, 22, '#e8e4da', 'right', 800);
  });
}

export function DeskScene() {
  const gl = useThree((s) => s.gl);
  const quality = useSettings((s) => s.quality);
  const fancy = quality !== 'low';
  const office = useMemo(() => buildOffice(gl, fancy), [gl, fancy]);
  const screens = useMemo(() => [0, 1].map(() => {
    const l = makeLabel(640, 378);
    return { l, mat: new THREE.MeshBasicMaterial({ map: l.tex, toneMapped: false, fog: false }) };
  }), []);
  const plate = useMemo(() => {
    const l = makeLabel(420, 90);
    l.ctx.fillStyle = '#c79a45';
    l.ctx.fillRect(0, 0, 420, 90);
    text(l.ctx, (desk.run?.rank.name ?? 'Analyst').toUpperCase(), 210, 48, 40, '#2b1f0c', 'center', 800, 390);
    l.tex.needsUpdate = true;
    return { l, mat: new THREE.MeshStandardMaterial({ map: l.tex, roughness: 0.35, metalness: 0.5, fog: false }) };
  }, []);
  const sun = useRef<THREE.DirectionalLight>(null);
  const aim = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.7, 0.3);
    return o;
  }, []);
  const st = useRef({ t: desk.seated ? SIT : 0, day: 0, idle: 0, beat: 0, live: [] as number[], liveDay: -1 });
  useEffect(() => () => office.dispose(), [office]);
  useEffect(
    () => () => {
      for (const s of [...screens, plate]) {
        s.l.tex.dispose();
        s.mat.dispose();
      }
    },
    [screens, plate],
  );

  useMemo(() => {
    rt.resetScene(DESK_SCENE);
    rt.collision.bounds = { minX: -5, maxX: 5, minZ: -3, maxZ: 5 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    // The player is the one looking, so their avatar waits out of sight behind the camera
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: DESK });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      setTimeout(() => {
        if (useScene.getState().interior === DESK_SCENE && useUI.getState().screen === 'game') return;
        desk.run = null;
        if (useUI.getState().worldActivity?.id === DESK) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const a = st.current;
    const s = desk.run;
    if (!s) {
      a.idle += raw;
      if (a.idle > 2 && !useUI.getState().loading.active) {
        a.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(DESK)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.25);
    const paused = isPaused() || useUI.getState().loading.active;
    if (!paused) onDesk(stepDesk(s, dt));
    if (!useUI.getState().loading.active) a.t += dt;
    const calm = useSettings.getState().reducedMotion;

    // Side screens, four times a second
    a.beat += dt;
    if (a.beat > 0.25) {
      a.beat = 0;
      if (a.liveDay !== s.day) {
        a.liveDay = s.day;
        a.live = [];
      }
      if (s.phase === 'live') a.live.push(s.equity);
      if (s.phase !== 'over') {
        screens.forEach(({ l }, i) => {
          if (i) drawBook(l.ctx, l.w, l.h, s, s.phase === 'review' ? [] : a.live);
          else drawMarket(l.ctx, l.w, l.h, s);
          l.tex.needsUpdate = true;
        });
      }
    }

    // Time of day
    const want = s.phase === 'research' ? 0 : s.phase === 'report' ? 0.25 : s.phase === 'live' ? 0.35 + (s.tick / TICKS) * 1.2 : 2;
    a.day += (want - a.day) * Math.min(1, 1.1 * dt);
    const i = Math.min(1, Math.floor(a.day));
    const f = THREE.MathUtils.smoothstep(a.day - i, 0, 1);
    office.skyMat.uniforms.top.value.lerpColors(DAY[i].top, DAY[i + 1].top, f);
    office.skyMat.uniforms.low.value.lerpColors(DAY[i].low, DAY[i + 1].low, f);
    office.skyMat.uniforms.t.value = state.clock.elapsedTime;
    for (const m of office.cityMats) m.color.lerpColors(DAY[i].city, DAY[i + 1].city, f);
    if (sun.current) {
      sun.current.color.lerpColors(DAY[i].sun, DAY[i + 1].sun, f);
      sun.current.intensity = THREE.MathUtils.lerp(DAY[i].power, DAY[i + 1].power, f);
      sun.current.position.set(THREE.MathUtils.lerp(6.5, -3.5, a.day / 2), 3.6 + Math.sin((a.day / 2) * Math.PI) * 3, -6);
    }

    // Camera: from the window round to the chair, square on the glass, and back up at the end
    const W = gl.domElement.clientWidth;
    const H = Math.max(1, gl.domElement.clientHeight);
    const aspect = W / H;
    const small = H < 520;
    const near = Math.max(SCREEN.h / (FOV * (small ? 0.94 : 0.86)), SCREEN.w / (FOV * aspect * (small ? 0.84 : 0.9)));
    const out = desk.leaving ? (performance.now() - desk.leaving) / 1000 : 0;
    let k = THREE.MathUtils.smootherstep(a.t, calm ? 0 : 0.7, SIT);
    if (out) k = 1 - THREE.MathUtils.smootherstep(out, 0.1, 2.2);
    const from: [number, number, number] = [1.7, 2.25, 4.1];
    const seat = SCREEN.z + near;
    rt.photo = {
      pos: [from[0] * (1 - k), THREE.MathUtils.lerp(from[1], SCREEN.y, k), THREE.MathUtils.lerp(from[2], seat, k)],
      look: [THREE.MathUtils.lerp(-0.5, 0, k), THREE.MathUtils.lerp(1.75, SCREEN.y, k), THREE.MathUtils.lerp(-2, SCREEN.z, k)],
    };
    desk.seated = k > 0.995 && !out;
    if (desk.el) {
      desk.el.style.width = `${(SCREEN.w / (FOV * near * aspect)) * W}px`;
      desk.el.style.height = `${(SCREEN.h / (FOV * near)) * H}px`;
    }
    if (out > (calm ? 0.6 : 2.6)) endDesk();
  });

  const price = desk.run ? priceNow(desk.run) : 0;
  return (
    <group userData={{ price }}>
      <primitive object={office.sky} />
      {office.city.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      <primitive object={office.room} />
      {/* The middle screen's own glow, under the page */}
      <mesh position={[SCREEN.x, SCREEN.y, SCREEN.z]}>
        <planeGeometry args={[SCREEN.w, SCREEN.h]} />
        <meshBasicMaterial color="#101213" toneMapped={false} fog={false} />
      </mesh>
      {SIDES.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, s.z]} rotation={[0, s.ry, 0]} material={screens[i].mat}>
          <planeGeometry args={[SIDE.w, SIDE.h]} />
        </mesh>
      ))}
      <mesh position={[0.95, 0.83, 0.2]} rotation={[-0.35, -0.12, 0]} material={plate.mat}>
        <boxGeometry args={[0.46, 0.1, 0.02]} />
      </mesh>
      <SimFx at={[1.25, 0.95, 0.1]} scale={0.5} />
      <primitive object={aim} />
      <directionalLight
        ref={sun}
        target={aim}
        position={[6, 5, -6]}
        intensity={2.4}
        castShadow={fancy}
        shadow-mapSize-width={quality === 'high' ? 2048 : 1024}
        shadow-mapSize-height={quality === 'high' ? 2048 : 1024}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-camera-near={0.5}
        shadow-camera-far={18}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
      />
      <pointLight position={[-2.36, 1.42, 0.75]} color="#ffc27a" intensity={2.2} distance={3.2} decay={1.8} />
    </group>
  );
}
