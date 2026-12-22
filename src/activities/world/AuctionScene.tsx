'use client';
/**
 * The Auction Room, the scene: an old London saleroom with the rostrum ahead and rival bidders at
 * tables down both sides. Paddles go up as they bid, and people who drop out lower their heads, so
 * the room itself tells you who is left. Rules: src/game/sims/auctionRoom.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rt } from '@/engine/runtime';
import { isPaused, useUI } from '@/store/ui';
import { useScene } from '@/store/scene';
import { useSettings } from '@/store/settings';
import npcs from '@/data/npcs.json';
import type { AvatarConfig } from '@/game/types';
import { Avatar, type AnimState } from '@/world/Avatar';
import { LitePerson } from '@/world/LitePerson';
import { dressLook } from '@/world/InteriorScene';
import { makeRng } from '@/game/rng';
import { JOB_BY_ID } from '@/game/cityJobs';
import { SimFx } from './SimFx';
import { lotNow, stepRoom } from '@/game/sims/auctionRoom';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight, walnut } from './deskModels';
import { AUCTION, AUCTION_SCENE, auction, endAuction, gbp, onAuction } from './auctionRun';

/** Where rivals sit: x, z and which way they face. */
const SEATS: [number, number, number][] = [
  [-3.5, -1.3, 1.15],
  [3.5, -1.3, -1.15],
  [-4, 1.1, 1.3],
  [4, 1.1, -1.3],
  [-5.6, -0.4, 1.2],
];
const ROSTRUM = -4.6;

function buildRoom(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.45, fog: false, ...o }));
  const grain = keep(walnut());
  const parquet = keep(
    painted(512, 512, (c, r) => {
      // Herringbone blocks
      for (let y = -2; y < 18; y++)
        for (let x = -2; x < 18; x++) {
          const k = r.range(0.82, 1.1);
          c.save();
          c.translate(x * 64 + (y % 2) * 32, y * 32);
          c.rotate(((x + y) % 2 ? 1 : -1) * 0.785);
          c.fillStyle = new THREE.Color('#7a5232').multiplyScalar(k).getStyle();
          c.fillRect(-34, -11, 68, 22);
          c.strokeStyle = 'rgba(30,16,8,0.5)';
          c.strokeRect(-34, -11, 68, 22);
          c.restore();
        }
    }, 5),
  );
  parquet.repeat.set(5, 5);
  const damask = keep(
    painted(256, 256, (c) => {
      c.fillStyle = '#2d4a40';
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = 'rgba(120,160,130,0.16)';
      for (const [x, y] of [[64, 64], [192, 192], [64, 320], [320, 64], [192, -64]]) {
        c.beginPath();
        c.ellipse(x, y, 26, 48, 0, 0, 7);
        c.ellipse(x - 34, y + 8, 12, 26, 0.7, 0, 7);
        c.ellipse(x + 34, y + 8, 12, 26, -0.7, 0, 7);
        c.fill();
      }
    }),
  );
  damask.repeat.set(5, 2);
  const wood = mat('#c2ab98', 0.4, 0, { map: grain });
  const dark = mat('#7d6656', 0.45, 0, { map: grain });
  const floor = mat('#b7a596', 0.5, 0, { map: parquet });
  const wall = mat('#d7dcd4', 0.9, 0, { map: damask });
  const plaster = mat('#b9b2a0', 0.9);
  const gilt = mat('#b98f3e', 0.3, 0.85);
  const green = mat('#24433a', 0.75);
  const red = mat('#6d241f', 0.8);
  const iron = mat('#24272a', 0.5, 0.5);
  const white = mat('#b5afa1', 0.7);
  const glow = mat('#fff0cf', 0.5, 0, { emissive: new THREE.Color('#ffd48c'), emissiveIntensity: 1.5 });
  const pane = keep(new THREE.MeshBasicMaterial({ color: '#dbe9f0', fog: false }));
  const k = new Kit(!fancy);
  k.box(floor, 0, -0.03, 0, 16, 0.06, 18);
  k.box(wall, 0, 3.6, -6.5, 16, 5.2, 0.2);
  for (const s of [-1, 1]) k.box(wall, s * 7.9, 3.6, 0, 0.2, 5.2, 18);
  k.box(dark, 0, 0.68, -6.4, 16, 1.36, 0.08);
  for (const s of [-1, 1]) k.box(dark, s * 7.81, 0.68, 0, 0.06, 1.36, 18);
  // Walnut panelling to shoulder height all round, with a rail
  for (let x = -7.4; x <= 7.5; x += 1.48) k.box(dark, x, 0.68, -6.36, 1.4, 1.3, 0.1, 0.02);
  for (const s of [-1, 1]) for (let z = -5.6; z < 8; z += 1.48) k.box(dark, s * 7.78, 0.68, z, 0.1, 1.3, 1.4, 0.02);
  k.box(wood, 0, 1.4, -6.32, 16, 0.09, 0.2, 0.02);
  for (const s of [-1, 1]) k.box(wood, s * 7.74, 1.4, 0, 0.2, 0.09, 18, 0.02);
  // Cornice, coffered ceiling
  k.box(plaster, 0, 6.2, 0, 16, 0.2, 18);
  k.box(plaster, 0, 5.98, -6.25, 16, 0.3, 0.4, 0.06);
  for (const s of [-1, 1]) k.box(plaster, s * 7.65, 5.98, 0, 0.4, 0.3, 18, 0.06);
  for (let x = -6; x <= 6; x += 3) k.box(plaster, x, 6.05, 0, 0.22, 0.2, 18);
  for (let z = -5; z <= 7; z += 3) k.box(plaster, 0, 6.05, z, 16, 0.2, 0.22);
  // Gilt frames on the side walls with dark landscapes, tall windows between
  const art = keep(
    painted(512, 340, (c, r) => {
      for (let i = 0; i < 4; i++) {
        const X = (i % 2) * 256;
        const Y = Math.floor(i / 2) * 170;
        const sky = c.createLinearGradient(0, Y, 0, Y + 170);
        sky.addColorStop(0, ['#4c6275', '#8d6a4a', '#39506a', '#7d7f6a'][i]);
        sky.addColorStop(0.6, ['#c9a878', '#d9b27a', '#a9a68c', '#d0bb8e'][i]);
        c.fillStyle = sky;
        c.fillRect(X, Y, 256, 170);
        for (let h = 0; h < 4; h++) {
          c.fillStyle = `rgba(${30 + h * 6},${38 + h * 4},${24 + h * 2},${0.55 + h * 0.12})`;
          c.beginPath();
          c.moveTo(X, Y + 170);
          for (let x = 0; x <= 256; x += 16) c.lineTo(X + x, Y + 92 + h * 18 + Math.sin(x * 0.02 + h * 2 + i) * 14 + r.next() * 5);
          c.lineTo(X + 256, Y + 170);
          c.fill();
        }
      }
    }, 9),
  );
  const canvas = mat('#b5b0a6', 0.8, 0, { map: art });
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const z = -4.4 + i * 3.2;
      if (i % 2 === (s > 0 ? 0 : 1)) {
        // Window with a deep reveal
        k.box(pane, s * 7.86, 3.4, z, 0.06, 3.1, 1.5);
        for (const d of [-0.78, 0, 0.78]) k.box(white, s * 7.8, 3.4, z + d, 0.12, 3.2, 0.08);
        for (const y of [1.85, 2.9, 3.95, 5]) k.box(white, s * 7.8, y, z, 0.12, 0.08, 1.6);
        for (const d of [-1.02, 1.02]) k.box(red, s * 7.7, 3.4, z + d, 0.2, 3.6, 0.42, 0.08);
      } else {
        k.box(gilt, s * 7.76, 3.3, z, 0.12, 1.6, 2.2, 0.04);
        const g = new THREE.PlaneGeometry(1.86, 1.26);
        const uv = g.getAttribute('uv');
        const n = (i + (s > 0 ? 1 : 0)) % 4;
        for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) + (n % 2)) / 2, (uv.getY(j) + Math.floor(n / 2)) / 2);
        k.put(canvas, g, s * 7.69, 3.3, z, 0, -s * (Math.PI / 2));
      }
    }
  // Rostrum on a dais, with a brass rail
  k.box(dark, 0, 0.12, ROSTRUM, 5.4, 0.24, 2.6, 0.04);
  k.box(red, 0, 0.25, ROSTRUM, 5, 0.03, 2.3);
  k.box(wood, 0, 0.95, ROSTRUM + 0.55, 1.7, 1.5, 0.7, 0.04);
  k.box(dark, 0, 0.95, ROSTRUM + 0.92, 1.3, 1.1, 0.04, 0.015);
  k.box(wood, 0, 1.74, ROSTRUM + 0.55, 2, 0.1, 0.95, 0.03, 0.12);
  k.put(gilt, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 20), 0.55, 1.83, ROSTRUM + 0.7);
  // Screen frame
  k.box(iron, 0, 4, -6.28, 5.5, 2.5, 0.12, 0.04);
  // Rival tables
  for (const [x, z, ry] of SEATS) {
    const f = (d: number, side = 0): [number, number] => [x + Math.sin(ry) * d + Math.cos(ry) * side, z + Math.cos(ry) * d - Math.sin(ry) * side];
    const [tx, tz] = f(0.95);
    k.box(wood, tx, 1.06, tz, 1.7, 0.07, 0.7, 0.025, 0, ry);
    k.box(green, tx, 0.56, tz, 1.6, 0.94, 0.5, 0.02, 0, ry);
    const [px, pz] = f(0.88, 0.45);
    k.box(white, px, 1.105, pz, 0.34, 0.015, 0.44, 0, 0, ry + 0.2);
    const [gx, gz] = f(0.95, -0.55);
    k.put(pane, new THREE.CylinderGeometry(0.05, 0.04, 0.2, 14), gx, 1.2, gz);
    const [bx, bz] = f(-0.42);
    k.box(red, bx, 1.35, bz, 0.8, 1.1, 0.12, 0.05, 0, ry);
    k.box(red, x, 0.82, z, 0.8, 0.12, 0.8, 0.05, 0, ry);
    for (const a of [-0.34, 0.34]) for (const b of [-0.34, 0.34]) k.put(dark, new THREE.CylinderGeometry(0.03, 0.025, 0.78, 8), ...((): [number, number, number] => { const [cx, cz] = f(a, b); return [cx, 0.39, cz]; })());
  }
  // Chandeliers
  for (const z of [-2.2, 3]) {
    k.put(gilt, new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), 0, 5.5, z);
    k.put(gilt, new THREE.TorusGeometry(0.85, 0.035, 8, 40), 0, 4.85, z, Math.PI / 2);
    k.put(gilt, new THREE.SphereGeometry(0.14, 16, 12), 0, 4.8, z);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.put(white, new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8), Math.cos(a) * 0.85, 4.97, z + Math.sin(a) * 0.85);
      k.put(glow, new THREE.SphereGeometry(0.06, 10, 8), Math.cos(a) * 0.85, 5.12, z + Math.sin(a) * 0.85);
      if (i % 2) k.box(gilt, Math.cos(a) * 0.43, 4.83, z + Math.sin(a) * 0.43, 0.86, 0.025, 0.025, 0, 0, -a);
    }
  }
  // Your own table edge, with the catalogue on it
  k.box(wood, 0, 1.02, 5.35, 3.4, 0.08, 0.9, 0.03);
  k.box(white, -0.75, 1.07, 5.2, 0.5, 0.02, 0.62, 0, 0, 0.15);
  k.box(red, -0.75, 1.083, 5.2, 0.5, 0.012, 0.62, 0.004, 0, 0.15);
  k.put(gilt, new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), -0.25, 1.08, 5.2, Math.PI / 2, 0.4);

  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  const face = keep(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 28).rotateX(Math.PI / 2));
  const stick = keep(new RoundedBoxGeometry(0.045, 0.34, 0.03, 2, 0.012).translate(0, -0.38, 0));
  const maple = mat('#b08a5c', 0.5);
  const gavel = keep(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 18).rotateZ(Math.PI / 2));
  return { group, face, stick, gavel, maple, wood, dispose: () => trash.forEach((t) => t.dispose()) };
}

const AUCTIONEER = npcs.looks.banker as unknown as AvatarConfig;

function Paddle({ room, n, hold }: { room: ReturnType<typeof buildRoom>; n: number; hold: React.Ref<THREE.Group> }) {
  const label = useMemo(() => {
    const l = makeLabel(128, 128);
    l.ctx.fillStyle = '#f1ead9';
    l.ctx.fillRect(0, 0, 128, 128);
    text(l.ctx, String(n), 64, 68, 66, '#1d3a32', 'center', 900);
    l.tex.needsUpdate = true;
    return { l, mat: new THREE.MeshBasicMaterial({ map: l.tex, fog: false, color: '#d8d8d8' }) };
  }, [n]);
  useEffect(
    () => () => {
      label.l.tex.dispose();
      label.mat.dispose();
    },
    [label],
  );
  return (
    <group ref={hold} visible={false}>
      <mesh geometry={room.face} material={room.maple} castShadow />
      <mesh geometry={room.stick} material={room.maple} />
      <mesh position={[0, 0, 0.0135]} material={label.mat}>
        <circleGeometry args={[0.215, 28]} />
      </mesh>
      <mesh position={[0, 0, -0.0135]} rotation={[0, Math.PI, 0]} material={label.mat}>
        <circleGeometry args={[0.215, 28]} />
      </mesh>
    </group>
  );
}

function Rival({ i, room }: { i: number; room: ReturnType<typeof buildRoom> }) {
  const lite = useSettings((s) => s.quality === 'low');
  const look = useMemo(() => dressLook(makeRng(Math.floor(Math.random() * 1e6) + i), 'smart'), [i]);
  const anim = useRef<AnimState>({ speed: 0, grounded: true, sitting: true });
  const paddle = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const tag = useMemo(() => makeLabel(420, 96), []);
  const tagMat = useMemo(() => new THREE.MeshBasicMaterial({ map: tag.tex, fog: false, color: '#dcdcdc' }), [tag]);
  useEffect(
    () => () => {
      tag.tex.dispose();
      tagMat.dispose();
    },
    [tag, tagMat],
  );
  const [x, z, ry] = SEATS[i];
  useFrame((st, dt) => {
    const s = auction.run;
    if (!s) return;
    const r = lotNow(s).rivals[i];
    const live = s.phase === 'auction';
    const out = live && s.out[i];
    const up = live && performance.now() - (auction.raised[i] ?? -1e9) < 900;
    anim.current.wave = up ? 1 : 0;
    anim.current.busy = !live;
    if (paddle.current) {
      const y = up ? 2.75 : 1.2;
      paddle.current.visible = live && !out;
      paddle.current.position.y += (y - paddle.current.position.y) * Math.min(1, 11 * dt);
      paddle.current.rotation.x = up ? Math.sin(st.clock.elapsedTime * 7) * 0.06 : -1.2;
    }
    if (body.current) {
      // Anyone out of the running sits back
      body.current.rotation.x += ((out ? -0.13 : 0) - body.current.rotation.x) * Math.min(1, 4 * dt);
    }
    paint(tag, `${s.at}|${r.name}|${out}|${s.holder === i}`, (c) => {
      const lead = live && s.holder === i;
      c.fillStyle = lead ? '#e0b04a' : out ? '#5a5f5b' : '#f1ead9';
      c.fillRect(0, 0, 420, 96);
      text(c, r.name.charAt(0).toUpperCase() + r.name.slice(1), 210, out ? 34 : 50, 40, out ? '#d8dbd6' : '#1d2b26', 'center', 800, 396);
      if (out) text(c, 'Out', 210, 74, 30, '#d8dbd6', 'center', 700);
    });
  });
  const front: [number, number, number] = [x + Math.sin(ry) * 1.22, 0.78, z + Math.cos(ry) * 1.22];
  return (
    <>
      <group position={[x, 0.02, z]} rotation={[0, ry, 0]}>
        <group ref={body} position={[0, 0.42, 0]}>{lite ? <LitePerson config={look} anim={anim} /> : <Avatar config={look} anim={anim} />}</group>
        <group position={[-0.5, 0, 0.5]}>
          <Paddle room={room} n={[14, 27, 31, 46, 52][i]} hold={paddle} />
        </group>
      </group>
      <mesh position={front} rotation={[0, ry, 0]} material={tagMat}>
        <planeGeometry args={[1.45, 0.33]} />
      </mesh>
    </>
  );
}

export function AuctionScene() {
  const gl = useThree((s) => s.gl);
  const quality = useSettings((s) => s.quality);
  const fancy = quality !== 'low';
  const room = useMemo(() => buildRoom(gl, fancy), [gl, fancy]);
  const board = useMemo(() => {
    const l = makeLabel(1040, 460);
    return { l, mat: new THREE.MeshBasicMaterial({ map: l.tex, toneMapped: false, fog: false }) };
  }, []);
  useEffect(() => () => room.dispose(), [room]);
  useEffect(
    () => () => {
      board.l.tex.dispose();
      board.mat.dispose();
    },
    [board],
  );
  const mine = useRef<THREE.Group>(null);
  const mineHold = useRef<THREE.Group>(null);
  const gavel = useRef<THREE.Mesh>(null);
  const caller = useRef<AnimState>({ speed: 0, grounded: true });
  const st = useRef({ t: auction.ready ? 9 : 0, idle: 0 });
  const aim = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.5, -1);
    return o;
  }, []);

  useMemo(() => {
    rt.resetScene(AUCTION_SCENE);
    rt.collision.bounds = { minX: -7, maxX: 7, minZ: -6, maxZ: 8 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: AUCTION });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      setTimeout(() => {
        if (useScene.getState().interior === AUCTION_SCENE && useUI.getState().screen === 'game') return;
        auction.run = null;
        if (useUI.getState().worldActivity?.id === AUCTION) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const a = st.current;
    const s = auction.run;
    if (!s) {
      a.idle += raw;
      if (a.idle > 2 && !useUI.getState().loading.active) {
        a.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(AUCTION)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.25);
    const busy = useUI.getState().loading.active;
    if (!busy) a.t += dt;
    if (!isPaused() && !busy) onAuction(stepRoom(s, dt));
    const calm = useSettings.getState().reducedMotion;
    auction.ready = a.t > (calm ? 0.3 : 2.4);

    const l = lotNow(s);
    const live = s.phase === 'auction';
    const lead = s.holder === -1 ? 'You' : s.holder === null ? 'No bid yet' : l.rivals[s.holder].name;
    paint(board.l, `${s.at}|${s.phase}|${s.bid}|${lead}|${s.quiet}`, (c) => {
      c.fillStyle = '#11201c';
      c.fillRect(0, 0, 1040, 460);
      text(c, `Lot ${s.at + 1}`, 48, 62, 38, '#d8b465', 'left', 700);
      text(c, l.trade.name, 48, 124, 64, '#f2ecdc', 'left', 800, 944);
      text(c, l.trade.line, 48, 182, 32, '#a9b8b0', 'left', 600, 944);
      c.fillStyle = '#2c443c';
      c.fillRect(48, 222, 944, 3);
      if (s.phase === 'book') text(c, 'Viewing', 48, 330, 88, '#a9b8b0', 'left', 700);
      else {
        text(c, gbp(s.bid), 48, 328, 132, s.holder === -1 ? '#9be0a8' : '#f2ecdc', 'left', 800);
        text(c, lead.charAt(0).toUpperCase() + lead.slice(1), 48, 420, 42, '#d8b465', 'left', 700, 600);
        text(c, live ? ['', 'Going once', 'Going twice', 'Sold'][s.quiet] : 'Sold', 992, 420, 46, '#f0a27c', 'right', 800);
      }
    });

    // Gavel: lifts as the call nears the end, then comes down
    if (gavel.current) {
      const since = (performance.now() - auction.hammer) / 1000;
      const y = since < 0.5 ? 1.92 : live && s.quiet >= 2 ? 2.3 : 1.95;
      gavel.current.position.y += (y - gavel.current.position.y) * Math.min(1, (since < 0.5 ? 30 : 8) * dt);
    }
    caller.current.wave = live && s.quiet === 0 ? 0.4 : 0;
    caller.current.busy = !live;

    // Your own paddle, up from the bottom of the view
    const up = live && performance.now() - (auction.raised[l.rivals.length] ?? -1e9) < 900;
    if (mine.current && mineHold.current) {
      mineHold.current.visible = true;
      mine.current.position.y += ((up ? 2.05 : 0.7) - mine.current.position.y) * Math.min(1, 12 * dt);
      mine.current.visible = mine.current.position.y > 0.95;
    }

    // Camera: walk in from the back of the room, settle in your seat; lean in as the bidding climbs
    const W = gl.domElement.clientWidth;
    const H = Math.max(1, gl.domElement.clientHeight);
    const aspect = W / H;
    let k = THREE.MathUtils.smootherstep(a.t, calm ? 0 : 0.5, calm ? 0.2 : 2.8);
    const out = auction.leaving ? (performance.now() - auction.leaving) / 1000 : 0;
    if (out) k = 1 - THREE.MathUtils.smootherstep(out, 0, 1.8);
    const lean = live ? Math.min(1, s.quiet / 2) * 0.7 : 0;
    const back = Math.max(0, 1.75 - aspect) * 2.5;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.35) * 0.06;
    rt.photo = {
      pos: [THREE.MathUtils.lerp(-4.2, sway, k), THREE.MathUtils.lerp(3.7, 2.35, k), THREE.MathUtils.lerp(8.2, 6.1 + back - lean, k)],
      look: [THREE.MathUtils.lerp(1.2, 0, k), THREE.MathUtils.lerp(2.4, live ? 2.15 : 2.35, k), -5],
    };
    if (out > (calm ? 0.5 : 2)) endAuction();
  });

  const run = auction.run;
  const seats = run ? run.rank.rivals : 0;
  return (
    <group>
      <primitive object={room.group} />
      <mesh position={[0, 4, -6.21]} material={board.mat}>
        <planeGeometry args={[5.28, 2.34]} />
      </mesh>
      <group position={[0, 0.25, ROSTRUM - 0.2]}>{fancy ? <Avatar config={AUCTIONEER} anim={caller} /> : <LitePerson config={AUCTIONEER} anim={caller} />}</group>
      <mesh ref={gavel} position={[0.55, 1.95, ROSTRUM + 0.72]} geometry={room.gavel} material={room.wood} castShadow />
      {Array.from({ length: seats }, (_, i) => (
        <Rival key={i} i={i} room={room} />
      ))}
      <group ref={mine} position={[0.85, 0.7, 4.1]} rotation={[-0.1, -0.12, -0.08]}>
        <Paddle room={room} n={9} hold={mineHold} />
      </group>
      <primitive object={aim} />
      <SimFx at={[0, 1.7, -1.6]} scale={1.2} />
      <directionalLight target={aim} position={[9, 7, 3.5]} color="#ffe6c2" intensity={1.5} castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={7} shadow-camera-bottom={-7} shadow-camera-near={0.5} shadow-camera-far={24} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <pointLight position={[0, 4.5, -2.2]} color="#ffd9a0" intensity={14} distance={11} decay={1.8} />
      <pointLight position={[0, 4.5, 3]} color="#ffd9a0" intensity={9} distance={10} decay={1.8} />
    </group>
  );
}
