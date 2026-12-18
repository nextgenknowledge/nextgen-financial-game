'use client';
/**
 * The two buildings in each city whose games earn edges for its sim (src/game/careers.ts) get a
 * slowly turning gold diamond in front of their door and a small plate saying what they feed, so
 * players can see which buildings matter. Once the edge is held the diamond turns green.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EDGES, hasEdge, type Edge } from '@/game/careers';
import { jobIn, jobName } from '@/game/cityJobs';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import type { LocationId } from '@/game/types';
import { makeLabel, text } from '@/activities/world/labels';
import { CITIES } from './cities';
import type { SceneBuild } from './builders/sceneBuilder';

const GOLD = '#ffd36a';
const HELD = '#7fe0a0';
const Y = 3.3;

function paint(c: CanvasRenderingContext2D, e: Edge, held: boolean) {
  c.clearRect(0, 0, 512, 160);
  c.fillStyle = 'rgba(20, 24, 31, 0.92)';
  c.fillRect(0, 0, 512, 160);
  c.fillStyle = held ? HELD : GOLD;
  c.fillRect(0, 0, 512, 10);
  text(c, held ? 'EDGE READY' : `EDGE FOR ${jobName(e.sim).replace(/^The /, '').toUpperCase()}`, 256, 56, 40, held ? HELD : GOLD, 'center', 900, 480);
  text(c, held ? `Use it on ${jobName(e.sim).replace(/^The /, 'the ')}` : e.earn, 256, 116, 30, '#e8e2d2', 'center', 700, 480);
}

function Marker({ e, x, z, rot }: { e: Edge; x: number; z: number; rot: number }) {
  const held = useGame((s) => !!s.world && hasEdge(s.world, e.id));
  const gem = useRef<THREE.Mesh>(null);
  const mats = useMemo(() => ({ gem: new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false }), plate: new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, side: THREE.DoubleSide }) }), []);
  const label = useMemo(() => makeLabel(512, 160), []);
  useEffect(() => {
    paint(label.ctx, e, held);
    label.tex.needsUpdate = true;
    mats.gem.color.set(held ? HELD : GOLD);
    mats.plate.map = label.tex;
    mats.plate.needsUpdate = true;
  }, [e, held, label, mats]);
  useEffect(
    () => () => {
      label.tex.dispose();
      mats.gem.dispose();
      mats.plate.dispose();
    },
    [label, mats],
  );
  useFrame((s) => {
    if (!gem.current || useSettings.getState().reducedMotion) return;
    gem.current.rotation.y = s.clock.elapsedTime * 1.2;
    gem.current.position.y = Y + Math.sin(s.clock.elapsedTime * 2) * 0.08;
  });
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh ref={gem} position={[0, Y, 0]} material={mats.gem} scale={[0.3, 0.44, 0.3]}>
        <octahedronGeometry args={[1, 0]} />
      </mesh>
      <mesh position={[0, Y + 1, 0]} material={mats.plate}>
        <planeGeometry args={[2.6, 0.82]} />
      </mesh>
    </group>
  );
}

export function FeederMarkers({ city, build }: { city: LocationId; build: SceneBuild }) {
  const spots = useMemo(() => {
    const sim = jobIn(city).id;
    const def = CITIES[city];
    return EDGES.filter((e) => e.sim === sim).flatMap((e) => {
      const b = def?.buildings.find((bd) => [...bd.stations, ...(bd.entryStations ?? [])].some((st) => st.activity === e.from));
      const d = b && build.doors.find((x) => x.building.id === b.id);
      return d ? [{ e, x: d.x, z: d.z, rot: d.rot }] : [];
    });
  }, [city, build]);
  return (
    <>
      {spots.map((s) => (
        <Marker key={s.e.id} {...s} />
      ))}
    </>
  );
}
