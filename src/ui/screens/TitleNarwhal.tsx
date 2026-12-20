'use client';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Mood } from '@/game/effects';
import { NarwhalModel } from '@/world/Narwhal';
import { makeRng } from '@/game/rng';

/*
 * Narwhal's stage: the game's guide stands on a little grassy island in front of a city skyline
 * across a park, softened by haze, with gold coins drifting up behind. Narwhal greets you, turns
 * to follow your pointer, pulls a face to match the button you're on, and hops when you pick
 * something. In the holiday season (winter) it snows, the island has a lit tree and presents, the
 * city wears snow, and Narwhal puts on a hat and scarf.
 */

type Anchor = React.RefObject<HTMLDivElement | null>;

export function TitleNarwhal({ mood, hop, talking, anchor, winter = false, onReady }: { mood: Mood; hop: number; talking: boolean; anchor: Anchor; winter?: boolean; onReady: () => void }) {
  const dpr = typeof window === 'undefined' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  return (
    <Canvas className="hs-canvas" shadows dpr={dpr} camera={{ fov: 30, near: 0.5, far: 400, position: [0, 3, 16] }} gl={{ antialias: true, alpha: true }}>
      <Suspense fallback={null}>
        <hemisphereLight args={winter ? ['#eef4fc', '#e6edf5', 1.75] : ['#dff0ff', '#9cc77a', 1.25]} />
        <directionalLight
          position={[6, 10, 8]}
          intensity={winter ? 2.3 : 2.1}
          color={winter ? '#ffe6c4' : '#fff1d6'}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
          shadow-bias={-0.0006}
        />
        <fog attach="fog" args={[winter ? '#e9eff6' : '#cde0ef', 30, 150]} />
        <Stage mood={mood} hop={hop} talking={talking} anchor={anchor} winter={winter} />
        <City winter={winter} />
        <Clouds />
        {winter && <Snow />}
        <Coins />
        <Ready onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}

/** Pointer position from -1..1 on both axes, shared by the camera sway and Narwhal's gaze. */
function usePointer() {
  const p = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      p.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      p.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  return p;
}

/** Where Narwhal stands: off to the left on wide screens, up top in the middle on tall ones. */
function useStageSpot() {
  const aspect = useThree((s) => s.size.width / s.size.height);
  const tall = aspect < 1;
  // Half the width the camera sees at the stage, 16 units away with a 30° lens
  const halfW = 19 * Math.tan((15 * Math.PI) / 180) * aspect;
  return { x: tall ? 0 : -Math.min(halfW * 0.5, 4.6), y: tall ? 1.6 : 0, tall };
}

function Stage({ mood, hop, talking, anchor, winter }: { mood: Mood; hop: number; talking: boolean; anchor: Anchor; winter: boolean }) {
  const pointer = usePointer();
  const spot = useStageSpot();
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const under = useMemo(() => new THREE.Vector3(), []);
  const body = useRef<THREE.Group>(null);
  const stage = useRef<THREE.Group>(null);
  const jump = useRef({ v: 0, y: 0, last: hop });
  // On tall screens the bubble and menu fill the bottom, and how much depends on the screen. Stand
  // the island just above the speech bubble so nothing covers Narwhal (checked a few times a second).
  const lift = useRef({ y: spot.y, k: 1, next: 0 });
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const p = pointer.current;
    // A gentle camera sway with the pointer, for depth
    camera.position.set(p.x * 0.7, 3.2 + p.y * -0.35 - (spot.tall ? 1.4 : 0), spot.tall ? 30 : 19);
    camera.lookAt(0, spot.tall ? 0.75 : 1.6, 0);
    camera.updateMatrixWorld();
    const L = lift.current;
    if (spot.tall && t >= L.next) {
      L.next = t + 0.4;
      const worldY = (px: number) => {
        ray.setFromCamera(new THREE.Vector2(0, 1 - (px / size.height) * 2), camera);
        return ray.ray.intersectPlane(plane, hit) ? hit.y : null;
      };
      const bubble = document.querySelector('.hs-bubble')?.getBoundingClientRect();
      const logo = document.querySelector('.hs-logo')?.getBoundingClientRect();
      const roof = logo && logo.height > 0 ? logo.bottom : document.querySelector('.hs-org')?.getBoundingClientRect().bottom;
      const lo = bubble && bubble.top > 0 ? worldY(bubble.top - 8) : null;
      const hi = roof ? worldY(roof + 4) : null;
      if (lo !== null) {
        // The island and Narwhal (with the hat) run from 1 unit below the stage to about 3.7 above it
        L.k = hi !== null ? THREE.MathUtils.clamp((hi - lo) / 4.7, 0.55, 1) : 1;
        L.y = Math.max(spot.y - 2, lo + 1.0 * L.k);
      }
    } else if (!spot.tall) (L.y = spot.y), (L.k = 1);
    const g = stage.current;
    if (g) {
      const e = Math.min(1, dt * 6);
      g.position.y += (L.y - g.position.y) * e;
      g.scale.setScalar(g.scale.x + (L.k - g.scale.x) * e);
    }
    const sy = stage.current?.position.y ?? spot.y;
    // Keep the player count pinned just under the island
    const el = anchor.current;
    if (el) {
      under.set(spot.x, sy - 1.05 * (stage.current?.scale.x ?? 1), 0.6).project(camera);
      const x = (under.x * 0.5 + 0.5) * size.width;
      const y = (-under.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
    }
    const b = body.current;
    if (!b) return;
    const j = jump.current;
    if (hop !== j.last) {
      j.last = hop;
      if (j.y < 0.05) j.v = 5.2;
    }
    j.v -= 18 * dt;
    j.y = Math.max(0, j.y + j.v * dt);
    if (j.y === 0 && j.v < 0) j.v = 0;
    b.position.y = 0.62 + j.y + Math.sin(t * 1.7) * 0.06;
    // Look toward the pointer (and the menu), with a little idle sway
    const want = THREE.MathUtils.clamp((p.x - spot.x / 8) * 0.6, -0.7, 0.7) + Math.sin(t * 0.6) * 0.08;
    b.rotation.y += (want - b.rotation.y) * Math.min(1, dt * 4);
    b.rotation.z = Math.sin(t * 1.2) * 0.03;
    // Squash a touch on landing
    const sq = j.y > 0 ? 1.04 : 1;
    b.scale.set(1.5 / Math.sqrt(sq), 1.5 * sq, 1.5 / Math.sqrt(sq));
  });
  const trees = useMemo(
    () => [
      { x: -1.8, z: -0.9, s: 0.9 },
      { x: 1.9, z: -0.7, s: 0.75 },
      { x: -1.2, z: -1.6, s: 0.6 },
    ],
    [],
  );
  return (
    <group ref={stage} position={[spot.x, spot.y, 0]}>
      {/* The little island: grass on top of a rounded earth bank */}
      <mesh position={[0, 0.3, 0]} receiveShadow>
        <cylinderGeometry args={[2.7, 2.7, 0.24, 48]} />
        <meshLambertMaterial color={winter ? '#ffffff' : '#6fc15a'} />
      </mesh>
      {/* Snow drifts heaped round the edge */}
      {winter &&
        [0.3, 1.4, 2.6, 3.7, 4.6, 5.6].map((a, i) => (
          <mesh key={a} position={[Math.cos(a) * 2.25, 0.4, Math.sin(a) * 2.25]} scale={[1, 0.32, 1]} receiveShadow>
            <sphereGeometry args={[0.55 + (i % 2) * 0.2, 16, 10]} />
            <meshLambertMaterial color="#f5f8fc" />
          </mesh>
        ))}
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <cylinderGeometry args={[2.72, 2.2, 0.9, 48]} />
        <meshLambertMaterial color="#b98a5a" />
      </mesh>
      <mesh position={[0, -0.75, 0]}>
        <cylinderGeometry args={[2.2, 1.3, 0.5, 48]} />
        <meshLambertMaterial color="#9a6f48" />
      </mesh>
      {winter &&
        trees.map((tr, i) => (
          <group key={i} position={[tr.x, 0.42, tr.z]} scale={tr.s * (i === 0 ? 1.25 : 1)}>
            <Pine snowy={i !== 0} />
            {i === 0 && <TreeLights />}
          </group>
        ))}
      {winter && <Gifts />}
      {!winter && trees.map((tr, i) => (
        <group key={i} position={[tr.x, 0.42, tr.z]} scale={tr.s}>
          <mesh position={[0, 0.35, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.12, 0.7, 8]} />
            <meshLambertMaterial color="#7a5638" />
          </mesh>
          <mesh position={[0, 1.05, 0]} castShadow>
            <sphereGeometry args={[0.62, 16, 12]} />
            <meshLambertMaterial color={i === 1 ? '#4fae4a' : '#3f9a45'} />
          </mesh>
        </group>
      ))}
      {/* A little pile of gold beside Narwhal */}
      {[
        [1.25, 0.46, 0.9],
        [1.25, 0.56, 0.9],
        [1.25, 0.66, 0.9],
        [1.55, 0.46, 0.55],
        [1.55, 0.56, 0.55],
        [0.95, 0.46, 1.25],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, i, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.2, 0.09, 20]} />
          <meshLambertMaterial color="#ffcf3f" emissive="#8a5a00" emissiveIntensity={0.35} />
        </mesh>
      ))}
      <group ref={body} position={[0, 0.62, 0.3]} scale={1.5}>
        <NarwhalModel mood={mood} talking={talking} />
        {winter && <WinterWear />}
      </group>
    </group>
  );
}

/** Building colours: concrete, sandstone, brick, steel-blue glass, dark glass. */
const WALLS = ['#cfc8bb', '#d9c7a4', '#b8735a', '#8ea3b8', '#5f7389', '#e2ddd2', '#a9b6c2'];

/** A wall picture for each colour: the wall with rows of glass windows catching the sky. */
const wallTex = new Map<string, THREE.CanvasTexture>();
function wallTexture(wall: string) {
  let t = wallTex.get(wall);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = wall;
  g.fillRect(0, 0, 32, 32);
  const glass = g.createLinearGradient(0, 6, 0, 24);
  glass.addColorStop(0, '#9fc2e0');
  glass.addColorStop(1, '#3f5a78');
  g.fillStyle = glass;
  g.fillRect(5, 6, 22, 17);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(5, 6, 22, 3);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  wallTex.set(wall, t);
  return t;
}

type Tower = { x: number; z: number; w: number; d: number; h: number; wall: string; top: 'flat' | 'spire' | 'tank' | 'crown' };

/** A city across the park: rows of real-looking towers, taller toward the middle, fading into haze. */
function City({ winter }: { winter: boolean }) {
  const towers = useMemo(() => {
    const r = makeRng(11);
    const list: Tower[] = [];
    const rows = [
      { z: -48, hMin: 2.5, hMax: 5, span: 70 },
      { z: -64, hMin: 3.5, hMax: 8, span: 90 },
      { z: -84, hMin: 5, hMax: 12, span: 110 },
      { z: -110, hMin: 6, hMax: 16, span: 140 },
    ];
    for (const row of rows) {
      let x = -row.span;
      while (x < row.span) {
        const w = 3.5 + r.next() * 5;
        // Downtown in the middle is taller
        const mid = 1 - Math.min(1, Math.abs(x) / row.span) * 0.55;
        const h = (row.hMin + r.next() * (row.hMax - row.hMin)) * mid;
        const k = r.next();
        list.push({ x: x + w / 2, z: row.z - r.next() * 3, w, d: 3 + r.next() * 4, h, wall: WALLS[Math.floor(r.next() * WALLS.length)], top: k > 0.9 ? 'spire' : k > 0.78 ? 'tank' : k > 0.68 ? 'crown' : 'flat' });
        x += w + 0.3 + r.next() * 1.2;
      }
    }
    return list;
  }, []);
  const trees = useMemo(() => {
    const r = makeRng(23);
    return Array.from({ length: 70 }, () => ({ x: -60 + r.next() * 120, z: -14 - r.next() * 26, s: 0.8 + r.next() * 0.7, c: r.next() > 0.5 ? '#4f8f45' : '#3f7d3c' }));
  }, []);
  return (
    <group position={[0, -1.4, 0]}>
      {/* The park in front of the city, and the road along it */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -80]} receiveShadow>
        <planeGeometry args={[500, 200]} />
        <meshLambertMaterial color={winter ? '#ffffff' : '#7db35f'} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -42]}>
        <planeGeometry args={[500, 3]} />
        <meshLambertMaterial color={winter ? '#7d828b' : '#8a8d93'} />
      </mesh>
      {winter &&
        trees.map((t, i) => (
          <group key={i} position={[t.x, 0, t.z]} scale={t.s * 1.3}>
            <Pine snowy simple />
          </group>
        ))}
      {!winter && trees.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]} scale={t.s}>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.1, 0.14, 1.2, 6]} />
            <meshLambertMaterial color="#6b4c34" />
          </mesh>
          <mesh position={[0, 1.6, 0]}>
            <icosahedronGeometry args={[0.9, 1]} />
            <meshLambertMaterial color={t.c} flatShading />
          </mesh>
        </group>
      ))}
      {towers.map((t, i) => (
        <TowerMesh key={i} t={t} winter={winter} />
      ))}
      <group position={[30, 0, -60]} scale={1.1}>
        <FerrisWheel />
      </group>
    </group>
  );
}

function TowerMesh({ t, winter }: { t: Tower; winter: boolean }) {
  const mat = useMemo(() => {
    const map = wallTexture(t.wall).clone();
    map.repeat.set(Math.max(1, Math.round(t.w / 0.9)), Math.max(2, Math.round(t.h / 1.1)));
    map.needsUpdate = true;
    return new THREE.MeshLambertMaterial({ map });
  }, [t]);
  useEffect(() => () => {
    mat.map?.dispose();
    mat.dispose();
  }, [mat]);
  const roof = useMemo(() => new THREE.Color(t.wall).multiplyScalar(0.8), [t.wall]);
  return (
    <group position={[t.x, 0, t.z]}>
      <mesh position={[0, t.h / 2, 0]} material={mat}>
        <boxGeometry args={[t.w, t.h, t.d]} />
      </mesh>
      {/* Parapet */}
      <mesh position={[0, t.h + 0.12, 0]}>
        <boxGeometry args={[t.w + 0.12, 0.24, t.d + 0.12]} />
        <meshLambertMaterial color={roof} />
      </mesh>
      {/* Snow lying on the roof */}
      {winter && (
        <mesh position={[0, t.h + 0.27, 0]}>
          <boxGeometry args={[t.w + 0.05, 0.1, t.d + 0.05]} />
          <meshLambertMaterial color="#f4f7fb" />
        </mesh>
      )}
      {t.top === 'spire' && (
        <mesh position={[0, t.h + 1.6, 0]}>
          <coneGeometry args={[Math.min(t.w, t.d) * 0.28, 3.2, 4]} />
          <meshLambertMaterial color="#b9c3cc" />
        </mesh>
      )}
      {t.top === 'tank' && (
        <group position={[t.w * 0.2, t.h + 0.24, 0]}>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.38, 0.38, 0.8, 10]} />
            <meshLambertMaterial color="#8a6a4a" />
          </mesh>
          <mesh position={[0, 1.08, 0]}>
            <coneGeometry args={[0.42, 0.35, 10]} />
            <meshLambertMaterial color="#6e5338" />
          </mesh>
        </group>
      )}
      {t.top === 'crown' && (
        <mesh position={[0, t.h + 0.7, 0]}>
          <boxGeometry args={[t.w * 0.6, 1.2, t.d * 0.6]} />
          <meshLambertMaterial color={roof} />
        </mesh>
      )}
    </group>
  );
}

function FerrisWheel() {
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (g.current) g.current.rotation.z += dt * 0.12;
  });
  return (
    <group>
      {[-0.8, 0.8].map((x) => (
        <mesh key={x} position={[x * 1.6, 3, 0]} rotation={[0, 0, x * 0.3]}>
          <boxGeometry args={[0.18, 6.4, 0.18]} />
          <meshLambertMaterial color="#e9eef3" />
        </mesh>
      ))}
      <group ref={g} position={[0, 6.2, 0]}>
        <mesh>
          <torusGeometry args={[4.6, 0.12, 8, 48]} />
          <meshLambertMaterial color="#f2f4f7" />
        </mesh>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <group key={i}>
              <mesh rotation={[0, 0, a]}>
                <boxGeometry args={[9.2, 0.06, 0.06]} />
                <meshLambertMaterial color="#e9eef3" />
              </mesh>
              <mesh position={[Math.cos(a) * 4.6, Math.sin(a) * 4.6, 0]}>
                <boxGeometry args={[0.6, 0.6, 0.6]} />
                <meshLambertMaterial color={['#e1553f', '#2f6bdb', '#ffcf3f', '#3cc45a'][i % 4]} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

/** A fir tree; snowy ones have white caps on each tier. Simple ones (far away) have fewer parts. */
function Pine({ snowy = false, simple = false }: { snowy?: boolean; simple?: boolean }) {
  const tiers = simple
    ? [
        { r: 0.8, h: 1.2, y: 1.0 },
        { r: 0.55, h: 1.0, y: 1.7 },
      ]
    : [
        { r: 0.72, h: 0.8, y: 0.7 },
        { r: 0.56, h: 0.72, y: 1.12 },
        { r: 0.38, h: 0.62, y: 1.5 },
      ];
  return (
    <group>
      <mesh position={[0, 0.25, 0]} castShadow={!simple}>
        <cylinderGeometry args={[0.08, 0.11, 0.5, 6]} />
        <meshLambertMaterial color="#6b4c34" />
      </mesh>
      {tiers.map((t, i) => (
        <group key={i} position={[0, t.y, 0]}>
          <mesh castShadow={!simple}>
            <coneGeometry args={[t.r, t.h, simple ? 7 : 10]} />
            <meshLambertMaterial color={i % 2 ? '#2f6a47' : '#285e40'} flatShading={simple} />
          </mesh>
          {snowy && (
            <mesh position={[0, t.h * 0.22, 0]}>
              <coneGeometry args={[t.r * 0.58, t.h * 0.56, simple ? 7 : 10]} />
              <meshLambertMaterial color="#f4f8fc" flatShading={simple} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

/** Coloured bulbs wound round the island's fir, twinkling, with a gold star on top. */
function TreeLights() {
  const COLORS = ['#ff4b4b', '#ffd23f', '#4bd17a', '#5aa8ff'];
  const mats = useMemo(() => COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })), []); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useMemo(() => COLORS.map((c) => new THREE.Color(c)), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  const bulbs = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const f = i / 26;
        const y = 0.45 + f * 1.3;
        const r = Math.max(0.12, 0.74 * (1 - (y - 0.3) / 1.6)) + 0.03;
        const a = i * 2.35;
        return { p: [Math.cos(a) * r, y, Math.sin(a) * r] as [number, number, number], m: i % 4 };
      }),
    [],
  );
  const star = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    mats.forEach((m, i) => {
      const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.2 + i * 1.7));
      m.color.copy(base[i]).multiplyScalar(0.5 + k * 0.9);
    });
    if (star.current) star.current.rotation.y = t * 0.8;
  });
  return (
    <group>
      {bulbs.map((b, i) => (
        <mesh key={i} position={b.p} material={mats[b.m]}>
          <sphereGeometry args={[0.045, 8, 6]} />
        </mesh>
      ))}
      <mesh ref={star} position={[0, 1.92, 0]} scale={[1, 1.3, 0.5]}>
        <octahedronGeometry args={[0.15, 0]} />
        <meshBasicMaterial color="#ffd84a" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Two wrapped presents in front of Narwhal. */
function Gifts() {
  const list = [
    { p: [-1.05, 0.61, 1.05], s: 0.38, box: '#c8323a', ribbon: '#ffd23f', r: 0.3 },
    { p: [-0.62, 0.57, 1.45], s: 0.3, box: '#2f7d55', ribbon: '#f4efe2', r: -0.4 },
    { p: [-1.5, 0.55, 0.55], s: 0.26, box: '#2f5fb8', ribbon: '#f4efe2', r: 0.9 },
  ] as const;
  return (
    <group>
      {list.map((g, i) => (
        <group key={i} position={g.p as unknown as [number, number, number]} rotation={[0, g.r, 0]}>
          <mesh castShadow>
            <boxGeometry args={[g.s, g.s, g.s]} />
            <meshLambertMaterial color={g.box} />
          </mesh>
          <mesh>
            <boxGeometry args={[g.s + 0.01, g.s + 0.01, g.s * 0.18]} />
            <meshLambertMaterial color={g.ribbon} />
          </mesh>
          <mesh>
            <boxGeometry args={[g.s * 0.18, g.s + 0.01, g.s + 0.01]} />
            <meshLambertMaterial color={g.ribbon} />
          </mesh>
          {[-1, 1].map((k) => (
            <mesh key={k} position={[k * g.s * 0.12, g.s / 2 + 0.04, 0]} rotation={[Math.PI / 2, k * 0.5, 0]}>
              <torusGeometry args={[g.s * 0.12, g.s * 0.04, 6, 12]} />
              <meshLambertMaterial color={g.ribbon} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** A red knit hat (the horn pokes through the top) with a white brim and bobble, and a green scarf. */
function WinterWear() {
  const red = '#c22f38';
  const white = '#f6f3ec';
  const green = '#2c7a52';
  return (
    <group>
      {/* Hat */}
      <mesh position={[0, 1.86, 0]} scale={[1, 1, 0.84]} castShadow>
        <cylinderGeometry args={[0.15, 0.4, 0.4, 24, 1, true]} />
        <meshLambertMaterial color={red} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.67, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.84, 1]}>
        <torusGeometry args={[0.4, 0.075, 10, 32]} />
        <meshLambertMaterial color={white} />
      </mesh>
      {/* The floppy tip, hanging off to one side, and its bobble */}
      <group position={[0.1, 2.02, 0]} rotation={[0, 0, -1.95]}>
        <mesh position={[0, 0.24, 0]}>
          <coneGeometry args={[0.13, 0.48, 14]} />
          <meshLambertMaterial color={red} />
        </mesh>
        <mesh position={[0, 0.5, 0]}>
          <sphereGeometry args={[0.1, 14, 10]} />
          <meshLambertMaterial color={white} />
        </mesh>
      </group>
      {/* Scarf round the neck, with a tail hanging down the front */}
      <mesh position={[0, 0.97, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.88, 1]}>
        <torusGeometry args={[0.5, 0.085, 10, 32]} />
        <meshLambertMaterial color={green} />
      </mesh>
      <group position={[0.22, 0.74, 0.47]} rotation={[0.08, 0, 0.12]}>
        <mesh>
          <boxGeometry args={[0.17, 0.42, 0.05]} />
          <meshLambertMaterial color={green} />
        </mesh>
        {[-0.1, 0.05].map((y) => (
          <mesh key={y} position={[0, y, 0.002]}>
            <boxGeometry args={[0.175, 0.04, 0.052]} />
            <meshLambertMaterial color={white} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Gently falling snow across the whole scene, each flake drifting on its own. */
function Snow() {
  const N = 1800;
  const { geo, speed } = useMemo(() => {
    const r = makeRng(77);
    const pos = new Float32Array(N * 3);
    const speed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = -45 + r.next() * 90;
      pos[i * 3 + 1] = -4 + r.next() * 34;
      pos[i * 3 + 2] = -50 + r.next() * 62;
      speed[i] = 0.7 + r.next() * 0.9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, speed };
  }, []);
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const map = new THREE.CanvasTexture(c);
    return new THREE.PointsMaterial({ map, size: 0.38, transparent: true, depthWrite: false, opacity: 0.95, fog: false });
  }, []);
  useEffect(
    () => () => {
      geo.dispose();
      mat.map?.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(({ clock }, dt) => {
    const a = geo.getAttribute('position') as THREE.BufferAttribute;
    const p = a.array as Float32Array;
    const t = clock.elapsedTime;
    const step = Math.min(dt, 0.1);
    for (let i = 0; i < N; i++) {
      p[i * 3 + 1] -= speed[i] * step;
      p[i * 3] += Math.sin(t * 0.7 + i) * 0.25 * step;
      if (p[i * 3 + 1] < -4) p[i * 3 + 1] = 30;
    }
    a.needsUpdate = true;
  });
  return <points geometry={geo} material={mat} />;
}

/** Soft, wispy clouds drawn as fuzzy sprites, drifting slowly across. */
function Clouds() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    const r = makeRng(9);
    for (let i = 0; i < 26; i++) {
      const x = 40 + r.next() * 176;
      const y = 50 + r.next() * 40 - Math.abs(x - 128) * 0.15;
      const rad = 18 + r.next() * 30;
      const grad = g.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const list = useMemo(() => {
    const r = makeRng(5);
    return Array.from({ length: 7 }, (_, i) => ({ x: -70 + i * 22 + r.next() * 8, y: 20 + r.next() * 12, z: -130 - r.next() * 20, s: 30 + r.next() * 18, speed: 0.25 + r.next() * 0.3 }));
  }, []);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  useFrame((_, dt) => {
    list.forEach((c, i) => {
      c.x += c.speed * dt;
      if (c.x > 90) c.x = -90;
      refs.current[i]?.position.set(c.x, c.y, c.z);
    });
  });
  return (
    <group>
      {list.map((c, i) => (
        <sprite key={i} ref={(el) => void (refs.current[i] = el)} position={[c.x, c.y, c.z]} scale={[c.s, c.s / 2, 1]}>
          <spriteMaterial map={tex} transparent depthWrite={false} fog={false} />
        </sprite>
      ))}
    </group>
  );
}

/** A few gold coins drifting up and turning behind the stage. */
function Coins() {
  const coins = useMemo(() => {
    const r = makeRng(3);
    return Array.from({ length: 10 }, () => ({ x: -16 + r.next() * 32, y: -2 + r.next() * 14, z: -4 - r.next() * 4, speed: 0.3 + r.next() * 0.4, spin: 1 + r.next() * 2 }));
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, dt) => {
    coins.forEach((c, i) => {
      c.y += c.speed * dt;
      if (c.y > 12) c.y = -2;
      const m = refs.current[i];
      if (m) {
        m.position.set(c.x, c.y, c.z);
        m.rotation.y += c.spin * dt;
      }
    });
  });
  return (
    <group>
      {coins.map((c, i) => (
        <group key={i} ref={(el) => void (refs.current[i] = el)}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.28, 0.28, 0.06, 24]} />
            <meshLambertMaterial color="#ffd23f" emissive="#9a6400" emissiveIntensity={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Ready({ onReady }: { onReady: () => void }) {
  const n = useRef(0);
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    if (++n.current >= 3) {
      done.current = true;
      onReady();
    }
  });
  return null;
}
