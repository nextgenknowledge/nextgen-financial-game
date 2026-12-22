'use client';
/**
 * A win or a loss in a city sim's scene (feedback.ts): a fountain of coins, with confetti on a big
 * win, or a red alarm lamp and falling sparks. Costs nothing while idle; fewer pieces on Low.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useSettings } from '@/store/settings';
import { calm, pulse } from './feedback';

const PAPER = ['#2ebaba', '#f06aa8', '#3cc45a', '#2f6bdb', '#ff8a3d', '#ffe07a'].map((c) => new THREE.Color(c));
const GOLD = new THREE.Color('#ffc93a');
const SPARK = new THREE.Color('#ff5a2e');
const LIFE = 2.2;

export function SimFx({ at, scale = 1 }: { at: [number, number, number]; scale?: number }) {
  const low = useSettings((s) => s.quality === 'low');
  const n = low ? 14 : 44;
  const root = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const lamp = useRef<THREE.Group>(null);
  const st = useRef({ seen: pulse.n, t: 99, up: true, big: false });
  const o = useMemo(() => new THREE.Object3D(), []);
  const bits = useMemo(() => Array.from({ length: n }, () => ({ v: new THREE.Vector3(), spin: 0 })), [n]);
  const mats = useMemo(() => ({ halo: new THREE.MeshBasicMaterial({ color: '#ff2a12', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }), bulb: new THREE.MeshBasicMaterial({ color: '#ff3b20', fog: false }) }), []);
  useFrame((_, raw) => {
    const s = st.current;
    const m = mesh.current;
    if (!m || !lamp.current) return;
    if (pulse.n !== s.seen) {
      Object.assign(s, { seen: pulse.n, t: calm() ? 99 : 0, up: pulse.up, big: pulse.big });
      root.current?.position.set(...(pulse.at ?? at));
      bits.forEach((b, i) => {
        const a = Math.random() * Math.PI * 2;
        const r = 0.25 + Math.random() * (s.big ? 1.1 : 0.75);
        b.v.set(Math.cos(a) * r, (s.up ? 2.6 : 1.1) + Math.random() * 1.7, Math.sin(a) * r * 0.6);
        b.spin = Math.random() * 6;
        m.setColorAt(i, !s.up ? SPARK : s.big && i % 2 ? PAPER[i % PAPER.length] : GOLD);
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    s.t += Math.min(raw, 0.1);
    const on = s.t < LIFE;
    m.visible = on;
    lamp.current.visible = on && !s.up;
    if (!on) return;
    bits.forEach((b, i) => {
      const t = Math.max(0, s.t - i * 0.008);
      const y = b.v.y * t - 3.1 * t * t;
      o.position.set(b.v.x * t, y, b.v.z * t);
      o.rotation.set(b.spin + t * 7, b.spin * 2 + t * 5, 0);
      const k = (s.up ? 1 : 0.45) * (y < -1.1 ? 0 : 1) * Math.min(1, (LIFE - s.t) * 3);
      o.scale.setScalar(Math.max(0.0001, k));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    if (!s.up) {
      const blink = 0.5 + 0.5 * Math.sin(s.t * 14);
      mats.halo.opacity = blink * 0.5 * Math.min(1, (LIFE - s.t) * 2);
      lamp.current.rotation.y = s.t * 7;
    }
  });
  return (
    <group ref={root} position={at} scale={scale}>
      <instancedMesh ref={mesh} args={[undefined, undefined, n]} visible={false} frustumCulled={false}>
        <cylinderGeometry args={[0.075, 0.075, 0.02, low ? 8 : 16]} />
        <meshStandardMaterial roughness={0.3} metalness={0.35} emissive="#5a3c00" emissiveIntensity={0.6} fog={false} />
      </instancedMesh>
      <group ref={lamp} visible={false}>
        <mesh material={mats.bulb}>
          <sphereGeometry args={[0.09, 14, 10]} />
        </mesh>
        <mesh material={mats.halo}>
          <sphereGeometry args={[0.34, 16, 12]} />
        </mesh>
        {[0, Math.PI].map((r) => (
          <mesh key={r} material={mats.halo} rotation={[0, r, Math.PI / 2]} position={[r ? 0.55 : -0.55, 0, 0]}>
            <coneGeometry args={[0.3, 1.1, 14, 1, true]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
