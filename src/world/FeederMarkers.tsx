'use client';
/**
 * Each city's second sim gets a red diamond, a plate and a beam of light at its door, so it can be
 * found from across town; the beam goes once you have played it. The main event has its own big sign.
 *
 * The two buildings in each city whose games earn edges for its sim (src/game/careers.ts) get a
 * slowly turning gold diamond in front of their door and a small plate saying what they feed, so
 * players can see which buildings matter. Once the edge is held the diamond turns green.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EDGES, hasEdge, type Edge } from '@/game/careers';
import { JOB_BY_ID, career, jobIn, jobName, partner, playedJob, servedAt } from '@/game/cityJobs';
import { useGame } from '@/store/game';
import { rt } from '@/engine/runtime';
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

const RED = '#ff6a4a';
/** The second sim's door. */
function SimMarker({ id, x, z, rot }: { id: string; x: number; z: number; rot: number }) {
  const rank = useGame((s) => (playedJob(s.world, id) ? career(id, servedAt(s.world, id)).rank.name : null));
  const gem = useRef<THREE.Mesh>(null);
  const label = useMemo(() => makeLabel(640, 176), []);
  const mats = useMemo(
    () => ({
      gem: new THREE.MeshBasicMaterial({ color: RED, toneMapped: false }),
      plate: new THREE.MeshBasicMaterial({ map: label.tex, toneMapped: false, side: THREE.DoubleSide }),
      post: new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.7 }),
      beam: new THREE.MeshBasicMaterial({ color: '#ff9a72', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    }),
    [label],
  );
  useEffect(() => {
    const c = label.ctx;
    c.fillStyle = '#8c2f27';
    c.fillRect(0, 0, 640, 176);
    c.fillStyle = '#f4ecd8';
    c.fillRect(8, 8, 624, 160);
    text(c, jobName(id).toUpperCase(), 320, 66, 62, '#14181f', 'center', 900, 600);
    text(c, rank ? `You: ${rank}` : 'Big sim. Play it inside!', 320, 130, 38, '#8c2f27', 'center', 800, 600);
    label.tex.needsUpdate = true;
  }, [id, rank, label]);
  useEffect(
    () => () => {
      label.tex.dispose();
      for (const m of Object.values(mats)) m.dispose();
    },
    [label, mats],
  );
  useFrame((s) => {
    mats.beam.opacity = 0.13 + (1 - rt.dayLight) * 0.16;
    mats.plate.color.setScalar(0.66 + rt.dayLight * 0.3);
    if (!gem.current || useSettings.getState().reducedMotion) return;
    gem.current.rotation.y = s.clock.elapsedTime * 1.2;
    gem.current.position.y = Y + Math.sin(s.clock.elapsedTime * 2) * 0.08;
  });
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh ref={gem} position={[0, Y, 0]} material={mats.gem} scale={[0.42, 0.62, 0.42]}>
        <octahedronGeometry args={[1, 0]} />
      </mesh>
      {/* On a post beside the door, so the building's own name stays clear */}
      <mesh position={[3.1, 2.15, 0.5]} material={mats.plate}>
        <planeGeometry args={[3, 0.825]} />
      </mesh>
      <mesh position={[3.1, 0.87, 0.46]} material={mats.post}>
        <boxGeometry args={[0.1, 1.74, 0.06]} />
      </mesh>
      {!rank && (
        <mesh position={[0, 26, 0]} material={mats.beam} userData={{ flat: true }}>
          <cylinderGeometry args={[1.1, 0.5, 30, 16, 1, true]} />
        </mesh>
      )}
    </group>
  );
}

export function FeederMarkers({ city, build }: { city: LocationId; build: SceneBuild }) {
  const spots = useMemo(() => {
    const sim = jobIn(city).id;
    const def = CITIES[city];
    return EDGES.filter((e) => e.sim === sim && !JOB_BY_ID.has(e.from)).flatMap((e) => {
      const b = def?.buildings.find((bd) => [...bd.stations, ...(bd.entryStations ?? [])].some((st) => st.activity === e.from));
      const d = b && build.doors.find((x) => x.building.id === b.id);
      return d ? [{ e, x: d.x, z: d.z, rot: d.rot }] : [];
    });
  }, [city, build]);
  const second = useMemo(() => {
    const p = partner(jobIn(city).id);
    const d = p && build.doors.find((x) => x.building.id === p.building);
    return p && d ? { id: p.id, x: d.x, z: d.z, rot: d.rot } : null;
  }, [city, build]);
  return (
    <>
      {second && <SimMarker {...second} />}
      {spots.map((s) => (
        <Marker key={s.e.id} {...s} />
      ))}
    </>
  );
}
