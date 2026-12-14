'use client';
/** The "Now hiring" board a few steps from where you arrive in every city: press E and you're at work. */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '@/engine/runtime';
import { VoxelBuilder } from '@/engine/voxel';
import { jobIn, jobName } from '@/game/cityJobs';
import type { LocationId } from '@/game/types';
import { makeLabel, text } from '@/activities/world/labels';
import { M } from './materials';
import { ContactShadow } from './ContactShadow';

function buildBoard() {
  const b = new VoxelBuilder();
  const wood = { tex: 'wood' };
  for (const x of [-1, 1]) {
    b.box(x * 1.02, 1.3, 0, 0.14, 2.6, 0.14, '#4a3324', wood);
    b.box(x * 1.02, 0.07, 0, 0.3, 0.14, 0.9, '#3a2618', wood);
    b.box(x * 1.02, 2.66, 0, 0.2, 0.12, 0.2, '#c9a24a');
  }
  b.box(0, 1.65, 0, 1.94, 1.46, 0.09, '#14233f');
  b.box(0, 2.42, 0, 2.06, 0.1, 0.16, '#c9a24a');
  b.box(0, 0.9, 0, 2.06, 0.1, 0.16, '#c9a24a');
  // A brass desk bell on top
  b.box(0, 2.52, 0, 0.34, 0.06, 0.2, '#4a3324');
  return b.build();
}

export function HiringBoard({ city }: { city: LocationId }) {
  const job = jobIn(city);
  const { x, z, rot } = job.board;
  const geo = useMemo(buildBoard, []);
  const arrow = useRef<THREE.Group>(null);
  const label = useMemo(() => {
    const l = makeLabel(460, 340);
    const c = l.ctx;
    c.fillStyle = '#14233f';
    c.fillRect(0, 0, 460, 340);
    c.fillStyle = '#c9a24a';
    c.fillRect(0, 0, 460, 92);
    text(c, 'NOW HIRING', 230, 50, 60, '#14233f', 'center', 900, 420);
    text(c, jobName(job.id), 230, 148, 52, '#ffffff', 'center', 800, 420);
    // The pitch on two lines, split near the middle
    const words = job.pitch.split(' ');
    let cut = 0;
    while (words.slice(0, cut).join(' ').length < job.pitch.length / 2) cut++;
    text(c, words.slice(0, cut).join(' '), 230, 206, 30, '#c8d3ea', 'center', 700, 420);
    text(c, words.slice(cut).join(' '), 230, 244, 30, '#c8d3ea', 'center', 700, 420);
    text(c, job.length, 230, 302, 32, '#ecd28a', 'center', 800, 420);
    l.tex.needsUpdate = true;
    return l;
  }, [job]);
  useEffect(
    () => () => {
      geo.dispose();
      label.tex.dispose();
    },
    [geo, label],
  );
  useMemo(() => {
    rt.collision.addBox(x, z, 2.3, 0.5, 0, 2.6, undefined, rot);
    const t = { id: `hiring:${job.id}`, kind: 'shift' as const, x: x + Math.sin(rot) * 1.2, z: z + Math.cos(rot) * 1.2, r: 2.4, label: `Play ${jobName(job.id)}`, data: { start: job.id } };
    rt.triggers = [...rt.triggers.filter((k) => k.id !== t.id), t];
  }, [job, x, z, rot]);
  useFrame((s) => {
    if (arrow.current) arrow.current.position.y = 3.35 + Math.sin(s.clock.elapsedTime * 2.6) * 0.12;
  });
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh geometry={geo} material={M.vc} castShadow />
      <mesh position={[0, 1.66, 0.055]}>
        <planeGeometry args={[1.86, 1.375]} />
        <meshBasicMaterial map={label.tex} toneMapped={false} />
      </mesh>
      <group ref={arrow} position={[0, 3.35, 0]}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.24, 0.42, 4]} />
          <meshBasicMaterial color="#f2b632" toneMapped={false} />
        </mesh>
      </group>
      <ContactShadow r={1.3} />
    </group>
  );
}
