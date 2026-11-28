'use client';
/**
 * The route on a trip between cities: pairs of buoys to steer between on the water, gold rings to
 * fly through in the air. The next one glows and has a light beam over it; the rest of the way
 * ahead is shown a few markers at a time.
 */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getRoute } from '@/engine/route';
import { VoxelBuilder } from '@/engine/voxel';
import { M } from './materials';

const AHEAD = 8;
const GAP = 7.5;

export function RouteMarkers() {
  const buoyGeo = useMemo(() => {
    const b = new VoxelBuilder();
    b.block(0, -0.6, 0, 1.3, 0.5, 1.3, '#2a2f38', { tex: 'metal' });
    b.block(0, -0.1, 0, 1.1, 1.3, 1.1, '#ffffff', { tex: 'metal' });
    b.block(0, 1.2, 0, 0.7, 0.5, 0.7, '#ffffff', { tex: 'metal' });
    b.block(0, 1.7, 0, 0.12, 0.6, 0.12, '#2a2f38');
    b.block(0, 2.3, 0, 0.34, 0.34, 0.34, '#fff4c8');
    return b.build();
  }, []);
  const ringGeo = useMemo(() => new THREE.TorusGeometry(9, 0.75, 6, 24), []);
  const beamGeo = useMemo(() => new THREE.CylinderGeometry(0.6, 0.6, 1, 6, 1, true).translate(0, 0.5, 0), []);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffc81e', toneMapped: false, transparent: true, opacity: 0.85 }), []);
  const nextRingMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff0a0', toneMapped: false }), []);
  const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffcf3f', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }), []);
  const buoys = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const next = useRef<THREE.Mesh>(null);
  const beam = useRef<THREE.Mesh>(null);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  const red = useMemo(() => new THREE.Color('#d8402c'), []);
  const green = useMemo(() => new THREE.Color('#2f9a4c'), []);
  const gold = useMemo(() => new THREE.Color('#ffcf3f'), []);

  useFrame((state) => {
    const r = getRoute();
    const bm = buoys.current;
    const rm = rings.current;
    const nx = next.current;
    const bx = beam.current;
    if (!bm || !rm || !nx || !bx) return;
    const t = state.clock.elapsedTime;
    let nb = 0;
    let nr = 0;
    nx.visible = false;
    bx.visible = false;
    if (r && !r.busy) {
      const end = Math.min(r.pts.length, r.idx + AHEAD);
      for (let i = r.idx; i < end; i++) {
        const p = r.pts[i];
        // Face along the route: from the previous point (or the one before) to the next
        const a = r.pts[i - 1] ?? r.pts[i];
        const b = r.pts[i + 1] ?? r.pts[i];
        let dx = b[0] - a[0];
        let dz = b[1] - a[1];
        if (Math.hypot(dx, dz) < 1e-3) {
          dx = 0;
          dz = 1;
        }
        const yaw = Math.atan2(dx, dz);
        const last = i === r.pts.length - 1;
        if (r.mode === 'sea') {
          // A gate of two buoys across the channel (one buoy at the dock)
          const sides = last ? [0] : [-1, 1];
          for (const s of sides) {
            const x = p[0] + Math.cos(yaw) * GAP * s;
            const z = p[1] - Math.sin(yaw) * GAP * s;
            const bob = Math.sin(t * 1.6 + i * 1.3 + s) * 0.12;
            e.set(Math.sin(t * 1.1 + i) * 0.06, yaw, Math.sin(t * 1.3 + i * 2) * 0.06);
            m4.compose(pos.set(x, -0.2 + bob, z), q.setFromEuler(e), one);
            bm.setMatrixAt(nb, m4);
            bm.setColorAt(nb, last ? gold : s < 0 ? red : green);
            nb++;
          }
        } else {
          const pulse = i === r.idx ? 1 + Math.sin(t * 5) * 0.06 : 1;
          e.set(0, yaw, 0);
          m4.compose(pos.set(p[0], Math.max(p[2], 1) + 9, p[1]), q.setFromEuler(e), sc.set(pulse, pulse, pulse));
          if (i === r.idx) {
            nx.visible = true;
            nx.position.set(p[0], Math.max(p[2], 1) + 9, p[1]);
            nx.rotation.set(0, yaw, 0);
            nx.scale.setScalar(pulse);
          } else {
            rm.setMatrixAt(nr++, m4);
          }
        }
        if (i === r.idx) {
          // A light beam marks the next one from far off
          bx.visible = true;
          const top = r.mode === 'sea' ? 40 : 30;
          bx.position.set(p[0], r.mode === 'sea' ? 0 : Math.max(p[2], 1) + 18, p[1]);
          bx.scale.set(r.mode === 'sea' ? 1 : 0.6, top, r.mode === 'sea' ? 1 : 0.6);
          beamMat.opacity = 0.22 + Math.sin(t * 3) * 0.08;
        }
      }
    }
    bm.count = nb;
    rm.count = nr;
    bm.instanceMatrix.needsUpdate = true;
    if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
    rm.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={buoys} args={[buoyGeo, M.vc, AHEAD * 2]} frustumCulled={false} />
      <instancedMesh ref={rings} args={[ringGeo, ringMat, AHEAD]} frustumCulled={false} />
      <mesh ref={next} geometry={ringGeo} material={nextRingMat} visible={false} />
      <mesh ref={beam} geometry={beamGeo} material={beamMat} visible={false} renderOrder={3} />
    </>
  );
}
