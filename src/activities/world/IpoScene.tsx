'use client';
/**
 * IPO Bell, the scene: a stock exchange hall. On the wall of prices each order is a block as wide as
 * the shares it asks for, on the row of the most it will pay; the gold bar is your price, and blocks
 * below it go dark. Above hangs the balcony with the bell. After it rings, the wall becomes the chart
 * of the company's first day. Rules: src/game/sims/ipoBell.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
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
import { ROWS, dayPrice, deal, inAt, priceOf, type Deal, type Order } from '@/game/sims/ipoBell';
import { SimFx } from './SimFx';
import { makeLabel, paint, text } from './labels';
import { Kit, painted, studioLight, walnut } from './deskModels';
import { IPO, IPO_SCENE, cents, endIpo, ipo, onIpo, pct, pickOrder, ringing, sh, stepIpo, toRow, usd } from './ipoRun';

const WALL = { x: 0.35, z: -1.6, w: 8.2, y: 1.05, rh: 0.47 };
const H = WALL.rh * ROWS;
const LEFT = WALL.x - WALL.w / 2;
const FRONT = WALL.z + 0.12;
const BELL = { x: 0, y: 7.75, z: -1.7 };
const SLOTS = 10;
const rowY = (row: number) => WALL.y + (row + 0.5) * WALL.rh;

function build(gl: THREE.WebGLRenderer, fancy: boolean) {
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(t: T) => (trash.push(t), t);
  const env = fancy ? studioLight(gl, keep) : null;
  const mat = (color: string, rough: number, metal = 0, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: 0.35, fog: false, ...o }));
  const marbleTex = keep(
    painted(512, 512, (c, r) => {
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          c.fillStyle = (x + y) % 2 ? '#8d8574' : '#b5ad9b';
          c.fillRect(x * 128, y * 128, 128, 128);
          c.strokeStyle = 'rgba(70,58,44,0.4)';
          c.strokeRect(x * 128, y * 128, 128, 128);
          for (let i = 0; i < 5; i++) {
            c.strokeStyle = `rgba(${r.chance(0.5) ? '255,250,238' : '78,68,56'},0.16)`;
            c.beginPath();
            c.moveTo(x * 128 + r.range(0, 128), y * 128);
            c.quadraticCurveTo(x * 128 + r.range(0, 128), y * 128 + 64, x * 128 + r.range(0, 128), y * 128 + 128);
            c.stroke();
          }
        }
    }),
  );
  marbleTex.repeat.set(8, 5);
  const wood = keep(walnut());
  const marble = mat('#ffffff', 0.35, 0.05, { map: marbleTex });
  const stone = mat('#a99c84', 0.85);
  const pale = mat('#c4b89e', 0.8);
  const dark = mat('#1b242e', 0.55, 0.25);
  const brass = mat('#c0913c', 0.3, 0.9);
  const oak = mat('#b58c66', 0.55, 0, { map: wood });
  const navy = mat('#1f3552', 0.8);
  const red = mat('#8f2f28', 0.85);
  const sky = keep(new THREE.MeshBasicMaterial({ color: '#8fb4cf', fog: false }));
  const glow = keep(new THREE.MeshBasicMaterial({ color: '#e8c27a', fog: false }));
  const screen = keep(new THREE.MeshBasicMaterial({ color: '#2b6f77', fog: false }));
  const k = new Kit(!fancy);
  const Z = -4.2; // back wall
  k.box(marble, 0, -0.05, 2, 36, 0.1, 18);
  k.box(stone, 0, 6, Z - 0.3, 36, 12.4, 0.4);
  k.box(pale, 0, 0.35, Z, 36, 0.7, 0.5, 0.03);
  k.box(pale, 0, 11.4, Z + 0.1, 36, 0.7, 0.8, 0.05);
  // Tall arched windows between fluted columns
  for (const x of [-12.2, -8.2, 8.2, 12.2]) {
    k.box(pale, x, 5.2, Z - 0.05, 2.6, 7.6, 0.14);
    k.box(sky, x, 5.1, Z + 0.04, 2.1, 7, 0.06);
    k.put(pale, new THREE.CylinderGeometry(1.3, 1.3, 0.16, fancy ? 32 : 16, 1, false, 0, Math.PI), x, 9, Z - 0.02, Math.PI / 2, Math.PI / 2);
    k.put(sky, new THREE.CylinderGeometry(1.05, 1.05, 0.1, fancy ? 32 : 16, 1, false, 0, Math.PI), x, 8.6, Z + 0.05, Math.PI / 2, Math.PI / 2);
    for (const a of [-0.36, 0.36]) k.box(dark, x + a, 5.1, Z + 0.09, 0.06, 7, 0.04);
    for (let y = 2.6; y < 8.6; y += 1.5) k.box(dark, x, y, Z + 0.09, 2.1, 0.06, 0.04);
  }
  for (const x of [-10.2, -6.2, 6.2, 10.2, 14.2, -14.2]) {
    k.put(pale, new THREE.CylinderGeometry(0.42, 0.48, 9.8, fancy ? 24 : 12), x, 5.6, Z + 0.55);
    k.box(pale, x, 0.5, Z + 0.55, 1.2, 0.5, 1.2, 0.04);
    k.box(pale, x, 10.7, Z + 0.55, 1.2, 0.5, 1.2, 0.04);
    k.put(brass, new THREE.TorusGeometry(0.45, 0.05, 8, 24), x, 10.35, Z + 0.55, Math.PI / 2);
  }
  // The wall of prices, in a brass and walnut frame
  k.box(dark, WALL.x, WALL.y + H / 2, WALL.z - 0.12, WALL.w + 0.3, H + 0.3, 0.3);
  for (const s of [-1, 1]) k.box(oak, WALL.x + s * (WALL.w / 2 + 0.28), WALL.y + H / 2 - 0.2, WALL.z - 0.05, 0.34, H + 1.2, 0.5, 0.04);
  k.box(oak, WALL.x, WALL.y + H + 0.3, WALL.z - 0.05, WALL.w + 0.9, 0.36, 0.55, 0.04);
  k.box(oak, WALL.x, WALL.y - 0.32, WALL.z - 0.05, WALL.w + 0.9, 0.4, 0.55, 0.04);
  k.box(brass, WALL.x, WALL.y + H + 0.1, WALL.z + 0.12, WALL.w + 0.3, 0.05, 0.05);
  k.box(brass, WALL.x, WALL.y - 0.1, WALL.z + 0.12, WALL.w + 0.3, 0.05, 0.05);
  k.box(dark, WALL.x, 0.4, WALL.z - 0.1, WALL.w, 0.8, 0.4);
  // Balcony, with a rail and banners
  const by = 6.55;
  k.box(oak, 0, by - 0.12, -2.4, 8.6, 0.24, 3.2, 0.03);
  k.box(pale, 0, by - 0.05, -0.85, 8.8, 0.34, 0.24, 0.04);
  for (let i = 0; i < 25; i++) k.put(brass, new THREE.CylinderGeometry(0.03, 0.045, 0.82, 8), -4.2 + i * 0.35, by + 0.5, -0.9);
  k.box(brass, 0, by + 0.94, -0.9, 8.7, 0.08, 0.14, 0.03);
  k.box(oak, 0, by + 1.7, -3.7, 8.4, 3.6, 0.2, 0.03);
  for (const x of [-3.2, -1.1, 1.1, 3.2]) k.box(brass, x, by + 1.8, -3.58, 1.7, 2.7, 0.04, 0.02);
  for (const x of [-3.2, -1.1, 1.1, 3.2]) k.box(navy, x, by + 1.8, -3.55, 1.6, 2.6, 0.04);
  for (const x of [-7.9, 7.9]) {
    k.box(x < 0 ? navy : red, x * 0.78, 8.4, -2.9, 1.1, 3, 0.05);
    k.box(brass, x * 0.78, 9.95, -2.9, 1.3, 0.08, 0.08);
    k.box(brass, x * 0.78, 8.2, -2.86, 0.6, 0.6, 0.03, 0, 0, 0, Math.PI / 4);
  }
  // The bell's stand
  for (const s of [-1, 1]) k.box(oak, BELL.x + s * 0.62, by + 0.75, BELL.z, 0.14, 1.6, 0.2, 0.02);
  k.box(oak, BELL.x, by + 1.6, BELL.z, 1.5, 0.16, 0.24, 0.03);
  k.box(oak, BELL.x, by + 0.08, BELL.z, 1.7, 0.16, 0.7, 0.03);
  // Trading posts either side of the floor
  for (const s of [-1, 1])
    for (const [px, pz] of [[7.2, -0.6], [9.6, 1.2]]) {
      const x = s * px;
      k.put(oak, new THREE.CylinderGeometry(0.95, 1.02, 1.02, fancy ? 28 : 14), x, 0.52, pz);
      k.put(dark, new THREE.CylinderGeometry(1.05, 1.05, 0.08, fancy ? 28 : 14), x, 1.06, pz);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.256 + 0.3;
        k.box(dark, x + Math.sin(a) * 0.7, 1.5, pz + Math.cos(a) * 0.7, 0.66, 0.46, 0.06, 0.02, 0, a);
        k.box(screen, x + Math.sin(a) * 0.74, 1.5, pz + Math.cos(a) * 0.74, 0.58, 0.38, 0.05, 0, 0, a);
      }
      k.put(brass, new THREE.CylinderGeometry(0.05, 0.05, 1.8, 10), x, 2, pz);
      k.put(glow, new THREE.SphereGeometry(0.17, 14, 10), x, 2.95, pz);
    }
  const group = new THREE.Group();
  for (const m of k.meshes(fancy)) {
    trash.push(m.geometry);
    group.add(m);
  }
  // Ticker along the balcony edge
  const tape = keep(
    painted(2048, 64, (c) => {
      c.fillStyle = '#0c1218';
      c.fillRect(0, 0, 2048, 64);
      const names = ['PEDL', 'MOSS', 'TIDE', 'LUMN', 'HUSH', 'SHLF', 'ORCH', 'KNDL', 'FERN', 'BARK'];
      names.forEach((n, i) => {
        const up = i % 3 !== 1;
        text(c, `${n} ${up ? '▲' : '▼'} ${(1.1 + ((i * 7) % 23) / 10).toFixed(1)}%`, 102 + i * 204.8, 34, 32, up ? '#6fe08e' : '#ff9a80', 'center', 700, 176);
      });
    }),
  );
  const ticker = new THREE.Mesh(keep(new THREE.PlaneGeometry(8.6, 0.27)), keep(new THREE.MeshBasicMaterial({ map: tape, fog: false })));
  ticker.position.set(0, by - 0.05, -0.72);
  group.add(ticker);
  const bell = keep(
    new THREE.LatheGeometry(
      [[0, 0], [0.12, 0], [0.2, -0.05], [0.25, -0.2], [0.28, -0.42], [0.36, -0.6], [0.48, -0.72], [0.47, -0.76], [0.4, -0.74]].map(([x, y]) => new THREE.Vector2(x, y)),
      fancy ? 40 : 18,
    ),
  );
  const bellMat = mat('#d6a23a', 0.22, 0.95, { side: THREE.DoubleSide, envMapIntensity: 0.9 });
  const unit = keep(new THREE.BoxGeometry(1, 1, 1));
  return { group, tape, bell, bellMat, unit, env, dark, dispose: () => trash.forEach((t) => t.dispose()) };
}
type Hall = ReturnType<typeof build>;

/** Where each order sits on the wall: rows fill from the left in the order they arrive. */
function place(k: Deal) {
  const rows = new Map<number, number>();
  for (const o of k.orders) rows.set(o.row, (rows.get(o.row) ?? 0) + o.ask);
  const room = WALL.w - 1.25;
  const u = Math.min(5.2 / k.shares, room / Math.max(...rows.values()));
  const at = new Map<number, { x: number; w: number }>();
  const used = new Map<number, number>();
  for (const o of [...k.orders].sort((a, b) => a.at - b.at)) {
    const from = used.get(o.row) ?? 0;
    const w = o.ask * u;
    at.set(o.id, { x: LEFT + 1.12 + from + w / 2, w });
    used.set(o.row, from + w);
  }
  return at;
}
const PAINT = { keep: '#2f9d5b', flip: '#dd7430', unknown: '#56667f' } as const;

function Block({ id, s, spots }: { id: number; s: Hall; spots: React.RefObject<{ key: string; at: Map<number, { x: number; w: number }> }> }) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const face = useRef<THREE.Mesh>(null);
  const m = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05, envMap: s.env, envMapIntensity: 0.3, fog: false }), [s]);
  const tag = useMemo(() => makeLabel(640, 128), []);
  const st = useRef({ deal: -1, k: 0, y: 0, x: 0, dim: 0 });
  useEffect(() => () => {
    m.dispose();
    tag.tex.dispose();
  }, [m, tag]);
  useFrame((_, raw) => {
    const d = ipo.run;
    const g = root.current;
    if (!d || !g || !body.current || !face.current) return;
    const k = deal(d);
    const o: Order | undefined = k.orders[id];
    const p = o && spots.current.at.get(o.id);
    const a = st.current;
    const dt = Math.min(raw, 0.1);
    if (a.deal !== d.i && o && p) Object.assign(a, { deal: d.i, k: 0, y: rowY(o.row), x: p.x });
    const show = !!o && !!p && o.at <= d.t && d.phase === 'book' && ipo.ready;
    a.k = Math.max(0, Math.min(1, a.k + (show ? dt * 2.6 : -dt * 3)));
    g.visible = a.k > 0.01 && !!o && !!p;
    if (!g.visible || !o || !p) return;
    a.y += (rowY(o.row) - a.y) * Math.min(1, dt * 7);
    a.x += (p.x - a.x) * Math.min(1, dt * 7);
    const e = show ? 1 - (1 - a.k) ** 3 : 1;
    const inn = inAt(o, k.row);
    const on = ipo.pick === o.id;
    a.dim += ((inn ? 0 : 1) - a.dim) * Math.min(1, dt * 10);
    const depth = 0.3 - a.dim * 0.2 + (on ? 0.14 : 0);
    const w = Math.max(0.05, p.w - 0.05);
    g.position.set(a.x, a.y + (show ? 0 : (1 - a.k) * 1.5), FRONT + (1 - e) * 5);
    g.scale.setScalar(show ? 0.6 + 0.4 * e : a.k);
    body.current.scale.set(w, WALL.rh - 0.07, depth);
    body.current.position.z = depth / 2;
    face.current.scale.set(w, WALL.rh - 0.07, 1);
    face.current.position.z = depth + 0.012;
    const color = PAINT[o.known ? o.kind : 'unknown'];
    m.color.set(color).multiplyScalar(1 - a.dim * 0.68);
    m.emissive.set(on ? '#6a5a20' : '#000000');
    paint(tag, `${d.i}${o.who}${o.known}${o.first}${on}${inn}${Math.round(w * 40)}`, (c) => {
      // The label is squeezed to the block, so draw in its real proportions
      const R = 128 / (WALL.rh - 0.07);
      const W = w * R;
      c.save();
      c.scale(640 / W, 1);
      // Shares asked for but not really wanted
      if (o.known && o.ask > o.real * 1.15) {
        const from = W * (o.real / o.ask);
        c.fillStyle = 'rgba(8,14,20,0.42)';
        c.fillRect(from, 0, W - from, 128);
        c.strokeStyle = 'rgba(255,255,255,0.35)';
        c.lineWidth = 3;
        for (let x = from - 128; x < W; x += 26) {
          c.save();
          c.beginPath();
          c.rect(from, 0, W - from, 128);
          c.clip();
          c.beginPath();
          c.moveTo(x, 128);
          c.lineTo(x + 128, 0);
          c.stroke();
          c.restore();
        }
      }
      if (on || o.first) {
        c.strokeStyle = o.first ? '#ffd45a' : '#ffffff';
        c.lineWidth = 12;
        c.strokeRect(6, 6, W - 12, 116);
      }
      c.globalAlpha = inn ? 1 : 0.5;
      const name = `${o.first ? '★ ' : ''}${o.who}`;
      text(c, name, W / 2, 44, 46, '#ffffff', 'center', 800, W - 22);
      text(c, sh(o.ask), W / 2, 94, 42, 'rgba(255,255,255,0.88)', 'center', 700, W - 22);
      c.restore();
    });
  });
  const tap = {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => e.stopPropagation(),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (ipo.run?.phase === 'book') pickOrder(ipo.pick === id ? null : id);
    },
  };
  return (
    <group ref={root} visible={false}>
      <mesh ref={body} geometry={s.unit} material={m} castShadow {...tap} />
      <mesh ref={face} userData={{ flat: true }}>
        <planeGeometry />
        <meshBasicMaterial map={tag.tex} transparent toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

/** The rows and their prices, the gold bar you drag, and after the bell the first day's chart. */
function Board() {
  const back = useMemo(() => makeLabel(1024, 640), []);
  const chart = useMemo(() => makeLabel(1024, 640), []);
  const tag = useMemo(() => makeLabel(256, 112), []);
  const bar = useRef<THREE.Group>(null);
  const chartRef = useRef<THREE.Mesh>(null);
  const drag = useRef(false);
  const y = useRef(rowY(4));
  useEffect(() => {
    const up = () => (drag.current = false);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      [back, chart, tag].forEach((l) => l.tex.dispose());
    };
  }, [back, chart, tag]);
  useFrame((_, raw) => {
    const d = ipo.run;
    if (!d || !bar.current || !chartRef.current) return;
    const k = deal(d);
    const book = d.phase === 'book';
    y.current += (WALL.y + k.row * WALL.rh - y.current) * Math.min(1, Math.min(raw, 0.1) * 14);
    bar.current.position.y = y.current;
    bar.current.visible = book && ipo.ready;
    const S = 640 / ROWS;
    paint(back, `${d.i}${k.row}${book}`, (c) => {
      c.fillStyle = '#101a24';
      c.fillRect(0, 0, 1024, 640);
      for (let r = 0; r < ROWS; r++) {
        const Y = 640 - (r + 1) * S;
        const inn = r >= k.row;
        c.fillStyle = inn ? (r % 2 ? '#20364a' : '#1b2f41') : r % 2 ? '#131d27' : '#101822';
        c.fillRect(0, Y, 1024, S);
        if (book) text(c, usd(priceOf(k, r)), 66, Y + S / 2 + 1, r === k.row ? 42 : 36, r === k.row ? '#ffd45a' : inn ? '#dce8f2' : '#5d6e7e', 'center', 800, 112);
      }
    });
    paint(tag, `${d.i}${k.row}`, (c) => {
      c.fillStyle = '#ffc94a';
      c.fillRect(0, 0, 256, 112);
      text(c, usd(priceOf(k, k.row)), 128, 60, 82, '#1b2430', 'center', 900, 236);
    });
    const o = k.out;
    chartRef.current.visible = !book && !!o;
    if (!o || book) return;
    const X = (x: number) => 40 + x * 760;
    const top = Math.max(o.price * 1.12, o.close, o.expected) * 1.03;
    const low = Math.min(o.price * 0.9, o.close, o.expected) * 0.985;
    const Y = (v: number) => 590 - ((v - low) / (top - low)) * 440;
    const now = dayPrice(k, d.day);
    const good = now >= o.price;
    paint(chart, `${d.i}${Math.round(d.day * 160)}${o.shoe}`, (c) => {
      c.fillStyle = '#0e1822';
      c.fillRect(0, 0, 1024, 640);
      text(c, k.co.name, 40, 62, 60, '#ffffff', 'left', 900, 560);
      text(c, pct(now / o.price - 1, true), 984, 62, 76, good ? '#62e58a' : '#ff8467', 'right', 900);
      // A fair first day: a small gain
      c.fillStyle = 'rgba(98,229,138,0.14)';
      c.fillRect(40, Y(o.price * 1.18), 760, Y(o.price * 1.05) - Y(o.price * 1.18));
      text(c, 'fair gain', 52, Y(o.price * 1.18) + 22, 24, '#8fdca6', 'left', 700);
      c.strokeStyle = '#ffd45a';
      c.lineWidth = 4;
      c.setLineDash([16, 12]);
      c.beginPath();
      c.moveTo(40, Y(o.price));
      c.lineTo(812, Y(o.price));
      c.stroke();
      c.setLineDash([]);
      text(c, `sold at ${usd(o.price)}`, 984, Y(o.price) + (good ? 22 : -20), 34, '#ffd45a', 'right', 800);
      const line = () => {
        c.beginPath();
        for (let i = 0; i <= 160 * d.day; i++) c.lineTo(X(i / 160), Y(dayPrice(k, i / 160)));
      };
      line();
      c.lineTo(X(d.day), Y(o.price));
      c.lineTo(X(0), Y(o.price));
      c.fillStyle = good ? 'rgba(98,229,138,0.2)' : 'rgba(255,110,80,0.25)';
      c.fill();
      line();
      c.strokeStyle = good ? '#62e58a' : '#ff6e50';
      c.lineWidth = 9;
      c.lineJoin = 'round';
      c.stroke();
      c.beginPath();
      c.arc(X(d.day), Y(now), 13, 0, 7);
      c.fillStyle = '#ffffff';
      c.fill();
      if (d.day > 0.08) text(c, cents(now), 984, Y(now) + (Math.abs(Y(now) - Y(o.price)) < 44 ? (good ? -26 : 28) : 0), 48, good ? '#62e58a' : '#ff8467', 'right', 900);
    });
  });
  const row = (e: ThreeEvent<PointerEvent>) => Math.floor((e.point.y - WALL.y) / WALL.rh);
  return (
    <group>
      <mesh
        position={[WALL.x, WALL.y + H / 2, WALL.z + 0.05]}
        onPointerDown={(e) => {
          drag.current = true;
          toRow(row(e));
        }}
        onPointerMove={(e) => drag.current && toRow(row(e))}
      >
        <planeGeometry args={[WALL.w, H]} />
        <meshBasicMaterial map={back.tex} toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={chartRef} position={[WALL.x, WALL.y + H / 2, WALL.z + 0.09]} visible={false}>
        <planeGeometry args={[WALL.w, H]} />
        <meshBasicMaterial map={chart.tex} toneMapped={false} fog={false} />
      </mesh>
      <group ref={bar}>
        <mesh position={[WALL.x, 0, FRONT + 0.22]}>
          <boxGeometry args={[WALL.w + 0.2, 0.075, 0.4]} />
          <meshStandardMaterial color="#ffc23a" emissive="#c07a00" emissiveIntensity={0.7} roughness={0.3} metalness={0.4} fog={false} />
        </mesh>
        <mesh position={[LEFT - 0.42, WALL.rh / 2 - 0.02, FRONT + 0.44]}>
          <planeGeometry args={[1.12, 0.49]} />
          <meshBasicMaterial map={tag.tex} toneMapped={false} fog={false} />
        </mesh>
      </group>
    </group>
  );
}

function Bell({ s }: { s: Hall }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const k = ipo.rungAt ? ringing() : 1;
    g.current.rotation.z = k < 1 && k > 0.25 ? Math.sin((k - 0.25) * 34) * 0.55 * (1 - k * 0.6) : 0;
  });
  return (
    <group ref={g} position={[BELL.x, BELL.y + 0.32, BELL.z]}>
      <mesh geometry={s.bell} material={s.bellMat} scale={1.15} castShadow />
      <mesh position={[0, -0.8, 0]} material={s.dark}>
        <sphereGeometry args={[0.1, 14, 10]} />
      </mesh>
    </group>
  );
}

const LOOKS = npcs.looks as unknown as Record<string, AvatarConfig>;
/** The founder and guests on the balcony: they clap when the bell rings. */
function Guest({ x, look }: { x: number; look: AvatarConfig }) {
  const g = useRef<THREE.Group>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  useFrame((st) => {
    const up = ipo.rungAt > 0 && performance.now() - ipo.rungAt < 4200;
    anim.current.busy = up;
    if (g.current) g.current.position.y = 6.55 + (up && !useSettings.getState().reducedMotion ? Math.abs(Math.sin(st.clock.elapsedTime * 7 + x)) * 0.12 : 0);
  });
  return (
    <group ref={g} position={[x, 6.55, -2]}>
      <LitePerson config={look} anim={anim} />
    </group>
  );
}
/** Traders crossing the floor between the posts. */
function Trader({ i, look }: { i: number; look: AvatarConfig }) {
  const g = useRef<THREE.Group>(null);
  const anim = useRef<AnimState>({ speed: 0, grounded: true });
  const p = useRef(i * 1.7);
  useFrame((_, raw) => {
    if (!g.current) return;
    const go = isPaused() ? 0 : Math.min(raw, 0.1);
    p.current += go * 0.5;
    const side = i % 2 ? 1 : -1;
    const w = Math.sin(p.current);
    const moving = Math.abs(Math.cos(p.current)) > 0.35;
    g.current.position.set(side * (6.6 + w * 1.4), 0, 0.9 + (i > 1 ? 1.3 : 0));
    g.current.rotation.y = moving ? (Math.cos(p.current) * side > 0 ? Math.PI / 2 : -Math.PI / 2) : Math.PI;
    anim.current.speed = moving && go ? 0.4 : 0;
    anim.current.busy = !moving;
  });
  return (
    <group ref={g}>
      <LitePerson config={look} anim={anim} />
    </group>
  );
}

export function IpoScene() {
  const gl = useThree((q) => q.gl);
  const quality = useSettings((q) => q.quality);
  const fancy = quality !== 'low';
  const s = useMemo(() => build(gl, fancy), [gl, fancy]);
  useEffect(() => () => s.dispose(), [s]);
  const cam = useRef({ t: ipo.ready ? 9 : 0, x: 0, up: 1, idle: 0 });
  const spots = useRef<{ key: string; at: Map<number, { x: number; w: number }> }>({ key: '', at: new Map() });

  useMemo(() => {
    rt.resetScene(IPO_SCENE);
    rt.collision.bounds = { minX: -10, maxX: 10, minZ: -6, maxZ: 10 };
  }, []);
  useEffect(() => {
    rt.frozen = true;
    rt.keepSpot = null;
    rt.player.set(0, -20, 30);
    useUI.getState().setWorldActivity({ id: IPO });
    const t = setTimeout(() => useUI.getState().setLoading({ active: false, progress: 1 }), 80);
    return () => {
      clearTimeout(t);
      rt.frozen = false;
      rt.photo = null;
      // Left some other way (fast travel, back to the title): the run is off
      setTimeout(() => {
        if (useScene.getState().interior === IPO_SCENE && useUI.getState().screen === 'game') return;
        ipo.run = null;
        if (useUI.getState().worldActivity?.id === IPO) useUI.getState().setWorldActivity(null);
      }, 0);
    };
  }, []);

  useFrame((state, raw) => {
    const c = cam.current;
    const d = ipo.run;
    if (!d) {
      c.idle += raw;
      if (c.idle > 2 && !useUI.getState().loading.active) {
        c.idle = -1e9;
        const sc = useScene.getState();
        sc.go(sc.location, JOB_BY_ID.get(IPO)!.building, sc.spawn);
      }
      return;
    }
    const dt = Math.min(raw, 0.1);
    const calm = useSettings.getState().reducedMotion;
    const busy = useUI.getState().loading.active;
    if (!busy) c.t += dt;
    ipo.ready = c.t > (calm ? 0.2 : 2.4);
    const ring = ringing();
    if (ipo.ready && !isPaused() && !busy && ring >= 1) for (let left = Math.min(raw, 0.25); left > 0; left -= 0.05) onIpo(stepIpo(d, Math.min(left, 0.05)));
    s.tape.offset.x = (state.clock.elapsedTime * 0.012) % 1;
    const k = deal(d);
    const key = `${d.i}${k.hit}`;
    if (spots.current.key !== key) spots.current = { key, at: place(k) };
    const aspect = gl.domElement.clientWidth / Math.max(1, gl.domElement.clientHeight);
    // A card sits over the right-hand side while there is something to decide
    const side = d.phase !== 'trade' && aspect > 1.2 ? (aspect > 1.6 ? 1.75 : 1.2) : 0.35;
    c.x += (side - c.x) * Math.min(1, 3 * dt);
    // Up to the bell and back
    const atBell = calm ? 0 : c.t < 2.4 ? 1 - THREE.MathUtils.smootherstep(c.t, 0.7, 2.3) : ipo.rungAt ? THREE.MathUtils.smootherstep(ring, 0, 0.28) * (1 - THREE.MathUtils.smootherstep(ring, 0.72, 1)) : 0;
    c.up = atBell;
    const out = ipo.leaving ? Math.min(1, (performance.now() - ipo.leaving) / 2000) : 0;
    const far = (gl.domElement.clientHeight < 460 ? 5.75 : 6.3) * Math.max(1, 1.74 / aspect) + out * 1.6;
    const sway = calm ? 0 : Math.sin(state.clock.elapsedTime * 0.13) * 0.12;
    const L = THREE.MathUtils.lerp;
    rt.photo = { pos: [L(c.x + sway, 1.1, atBell), L(3.5, 7.7, atBell), L(far, 3.6, atBell)], look: [L(c.x, 0, atBell), L(3.3, 7.45, atBell), -1.6] };
    if (ipo.leaving && performance.now() - ipo.leaving > (calm ? 500 : 1500)) endIpo();
  });

  return (
    <group>
      <color attach="background" args={['#6f7f8a']} />
      <primitive object={s.group} />
      <Board />
      {Array.from({ length: SLOTS }, (_, i) => (
        <Block key={i} id={i} s={s} spots={spots} />
      ))}
      <Bell s={s} />
      {(['mayor', 'coder', 'reporter', 'banker'] as const).slice(0, fancy ? 4 : 2).map((l, i) => (
        <Guest key={l} x={[-1.5, 1.5, -2.7, 2.7][i]} look={LOOKS[l]} />
      ))}
      {(['trader', 'clerk', 'agent', 'dealer'] as const).slice(0, fancy ? 4 : 2).map((l, i) => (
        <Trader key={l} i={i} look={LOOKS[l]} />
      ))}
      <SimFx at={[0.3, 3.4, 0.2]} scale={1.4} />
      <directionalLight position={[-5, 11, 9]} intensity={1.5} color="#ffe9c8" castShadow={fancy} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={9} shadow-camera-bottom={-8} shadow-camera-near={1} shadow-camera-far={30} shadow-bias={-0.0008} shadow-normalBias={0.03} />
      <hemisphereLight color="#dfe8ee" groundColor="#7a6a52" intensity={0.7} />
    </group>
  );
}
