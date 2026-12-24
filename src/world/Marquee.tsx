'use client';
/** The lit sign for a city's main event, its finance sim, right in front of where you arrive: press E and you're in. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { VoxelBuilder } from '@/engine/voxel';
import { bestText, career, jobIn, jobName, partner, servedAt, simPicture } from '@/game/cityJobs';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import type { LocationId } from '@/game/types';
import { makeLabel, text } from '@/activities/world/labels';
import type { SceneBuild } from './builders/sceneBuilder';
import { M } from './materials';
import { ContactShadow } from './ContactShadow';
import { marqueeSpot } from './mainEvent';
import { CITIES } from './cities';

const W = 3.9;
const H = 3.1;
const MID = 2.75;

function buildFrame() {
  const b = new VoxelBuilder();
  for (const x of [-1, 1]) {
    b.box(x * (W / 2 + 0.16), 2.35, -0.1, 0.24, 4.7, 0.24, '#23262c');
    b.box(x * (W / 2 + 0.16), 0.14, -0.1, 0.62, 0.28, 1.3, '#3a3f47');
    b.box(x * (W / 2 + 0.16), 4.76, -0.1, 0.34, 0.14, 0.34, '#b08a3e');
  }
  // The cabinet, and a deeper surround the bulbs sit on
  b.box(0, MID, -0.12, W + 0.1, H + 0.1, 0.3, '#15181d');
  b.box(0, MID + H / 2 + 0.14, 0, W + 0.36, 0.28, 0.5, '#8c2f27');
  b.box(0, MID - H / 2 - 0.14, 0, W + 0.36, 0.28, 0.5, '#8c2f27');
  for (const x of [-1, 1]) b.box(x * (W / 2 + 0.06), MID, 0, 0.24, H, 0.5, '#8c2f27');
  // A stepped crown
  b.box(0, MID + H / 2 + 0.42, -0.04, 2.5, 0.3, 0.4, '#8c2f27');
  b.box(0, MID + H / 2 + 0.66, -0.04, 1.3, 0.2, 0.36, '#b08a3e');
  return b.build();
}

/** Every other bulb round the frame, so two sets can take turns. */
function buildBulbs(odd: number) {
  const b = new VoxelBuilder();
  const spots: [number, number][] = [];
  const nx = 15;
  for (let i = 0; i < nx; i++) spots.push([-W / 2 + (W * i) / (nx - 1), MID + H / 2 + 0.14]);
  for (let i = 1; i < 12; i++) spots.push([W / 2 + 0.06, MID + H / 2 - (H * i) / 12]);
  for (let i = nx - 1; i >= 0; i--) spots.push([-W / 2 + (W * i) / (nx - 1), MID - H / 2 - 0.14]);
  for (let i = 11; i > 0; i--) spots.push([-W / 2 - 0.06, MID + H / 2 - (H * i) / 12]);
  spots.forEach(([x, y], i) => {
    if (i % 2 === odd) b.box(x, y, 0.28, 0.11, 0.11, 0.08, '#ffffff');
  });
  return b.build();
}

/** A soft column of light that shows over the rooftops. */
function buildBeam() {
  const g = new THREE.CylinderGeometry(1.5, 0.7, 34, 20, 1, true).translate(0, 17 + MID + H / 2, -0.1);
  const y = g.attributes.position;
  const c = new Float32Array(y.count * 3);
  const lo = MID + H / 2;
  for (let i = 0; i < y.count; i++) c.fill(Math.max(0, 1 - (y.getY(i) - lo) / 34) ** 1.6, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** The face: the sim's own picture under a title strip, its name and what you do. */
function paintFace(c: CanvasRenderingContext2D, id: string, pitch: string, img: HTMLImageElement | null, record: string | null, also: string | null) {
  c.fillStyle = '#f4ecd8';
  c.fillRect(0, 0, 780, 620);
  c.fillStyle = '#14181f';
  c.fillRect(0, 74, 780, 356);
  if (img) c.drawImage(img, 0, 8, 640, 304, 0, 74, 780, 356);
  if (also) {
    c.fillStyle = 'rgba(140, 47, 39, 0.94)';
    c.fillRect(0, 386, 780, 44);
    text(c, also, 390, 409, 28, '#ffffff', 'center', 900, 750);
  }
  text(c, 'MAIN EVENT', 390, 40, 50, '#8c2f27', 'center', 900, 700);
  text(c, jobName(id), 390, 480, 74, '#14181f', 'center', 900, 740);
  text(c, pitch, 390, 538, 29, '#3d434c', 'center', 700, 740);
  c.fillStyle = '#14181f';
  c.fillRect(0, 568, 780, 52);
  // Once you have played, the strip carries your rank and best, like a name on a leaderboard
  text(c, record ?? 'PLAY HERE', 390, 595, record ? 27 : 33, '#f7d98a', 'center', 900, 740);
}

export function Marquee({ city, build }: { city: LocationId; build: SceneBuild }) {
  const job = jobIn(city);
  const also = useMemo(() => {
    const p = partner(job.id);
    const at = p && CITIES[city].buildings.find((b) => b.id === p.building)?.name;
    return p && at ? `ALSO HERE: ${jobName(p.id).toUpperCase()}, AT ${at.toUpperCase()}` : null;
  }, [city, job]);
  const holiday = useSettings((s) => s.holiday);
  const spot = useMemo(() => marqueeSpot(build, city, holiday) ?? job.board, [build, city, holiday, job]);
  const { x, z, rot } = spot;
  const parts = useMemo(() => ({ frame: buildFrame(), a: buildBulbs(0), b: buildBulbs(1), beam: buildBeam() }), []);
  const mats = useMemo(
    () => ({
      a: new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }),
      b: new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }),
      face: new THREE.MeshBasicMaterial({ toneMapped: false }),
      beam: new THREE.MeshBasicMaterial({ color: '#ffdf9a', vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    }),
    [],
  );
  const record = useGame((s) => {
    const w = s.world;
    if (!w || !(w.progress.activities[job.id]?.plays ?? 0)) return null;
    const best = w.progress.stats[`bestShift:${job.id}`] ?? 0;
    return `YOU: ${career(job.id, servedAt(w, job.id)).rank.name.toUpperCase()}${best > 0 ? ` · BEST ${bestText(job.id, best).toUpperCase()}` : ''}`;
  });
  const face = useMemo(() => makeLabel(780, 620), []);
  const pic = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    paintFace(face.ctx, job.id, job.pitch, pic.current, record, also);
    face.tex.needsUpdate = true;
  }, [face, job, record, also]);
  const recordRef = useRef(record);
  recordRef.current = record;
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      pic.current = img;
      paintFace(face.ctx, job.id, job.pitch, img, recordRef.current, also);
      face.tex.needsUpdate = true;
    };
    img.src = simPicture(job.id);
    return () => {
      img.onload = null;
      face.tex.dispose();
    };
  }, [face, job, also]);
  useEffect(
    () => () => {
      for (const g of Object.values(parts)) g.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
    [parts, mats],
  );
  useMemo(() => {
    rt.collision.addBox(x, z, W + 0.6, 0.7, 0, 4.8, undefined, rot);
    const t = { id: `marquee:${job.id}`, kind: 'shift' as const, x: x + Math.sin(rot) * 1.7, z: z + Math.cos(rot) * 1.7, r: 3.2, label: `Play ${jobName(job.id)}`, data: { start: job.id } };
    rt.triggers = [...rt.triggers.filter((k) => k.id !== t.id), t];
  }, [job, x, z, rot]);
  const beat = useRef(-1);
  useFrame((s) => {
    const still = useSettings.getState().reducedMotion;
    const n = still ? 0 : Math.floor(s.clock.elapsedTime * 1.6) % 2;
    if (n !== beat.current) {
      beat.current = n;
      mats.a.color.set(still || n ? '#ffe9b8' : '#9a7434');
      mats.b.color.set(still || !n ? '#ffe9b8' : '#9a7434');
    }
    // Faint by day, a proper searchlight after dark
    mats.face.color.setScalar(0.66 + rt.dayLight * 0.3);
    mats.beam.opacity = 0.16 + (1 - rt.dayLight) * 0.2;
  });
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh geometry={parts.frame} material={M.vc} castShadow />
      <mesh geometry={parts.a} material={mats.a} />
      <mesh geometry={parts.b} material={mats.b} />
      <mesh position={[0, MID, 0.06]}>
        <planeGeometry args={[W, H]} />
        <primitive object={mats.face} attach="material" map={face.tex} />
      </mesh>
      <mesh geometry={parts.beam} material={mats.beam} userData={{ flat: true }} />
      <ContactShadow r={2.2} />
    </group>
  );
}
