/** Where each city's main-event marquee stands: in view the moment you arrive, whatever the season. */
import { CITIES } from './cities';
import type { SceneBuild } from './builders/sceneBuilder';
import { festiveSpawn, festiveTree, freeSpot } from './WinterFestival';
import type { LocationId } from '@/game/types';

type Holiday = Parameters<typeof festiveSpawn>[2];
export interface MarqueeSpot {
  x: number;
  z: number;
  rot: number;
}

/** Half the sign's width, feet and all. */
const HALF = 2.4;

/** A clear spot in full view of the arrival camera, or null where the square is too tight for one (the sign then uses `board` from cityJobs.ts). */
export function marqueeSpot(build: SceneBuild, city: LocationId, holiday: Holiday): MarqueeSpot | null {
  const sp = festiveSpawn(build, city, holiday);
  const tree = festiveTree(build, city, holiday);
  const [hx, hz] = CITIES[city].host.pos;
  const fx = Math.sin(sp.rot);
  const fz = Math.cos(sp.rot);
  const ex = sp.x - fx * 7.5;
  const ez = sp.z - fz * 7.5;
  let best: MarqueeSpot | null = null;
  let score = Infinity;
  for (let along = 5; along <= 18; along += 0.5)
    for (let side = -9; side <= 9; side += 0.5) {
      const off = Math.abs(side);
      // Ahead, off to one side so the view up the street stays open
      if (off < 3.2 || off > along * 0.95) continue;
      const cost = Math.abs(along - 7.5) * 1.2 + Math.abs(off - 4.6);
      if (cost >= score) continue;
      const x = sp.x + fx * along + fz * side;
      const z = sp.z + fz * along - fx * side;
      const rot = Math.atan2(sp.x - x, sp.z - z);
      const wx = Math.cos(rot);
      const wz = -Math.sin(rot);
      if (![-HALF, -HALF / 2, 0, HALF / 2, HALF].every((w) => freeSpot(build, x + wx * w, z + wz * w, 0.5))) continue;
      // Room to walk up to it
      if (!freeSpot(build, x + Math.sin(rot) * 1.7, z + Math.cos(rot) * 1.7, 0.6)) continue;
      if (tree && Math.hypot(tree.x - x, tree.z - z) < tree.r + HALF + 0.4) continue;
      if (build.triggers.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) continue;
      // Nothing solid, and nobody waiting to chat, between the two
      let clear = true;
      // (seen from the camera, which trails the player)
      for (let k = 0.3; k < 0.96 && clear; k += 0.04) {
        for (const w of [-HALF * 0.8, 0, HALF * 0.8]) {
          const px = ex + (x + wx * w - ex) * k;
          const pz = ez + (z + wz * w - ez) * k;
          if (Math.hypot(hx - px, hz - pz) < 0.8) clear = false;
          if (build.colliders.some((c) => c.maxY > 1.5 && Math.abs(px - c.cx) < c.w / 2 + 0.1 && Math.abs(pz - c.cz) < c.d / 2 + 0.1)) clear = false;
          // Café tables carry parasols
          if ([...build.colliders, ...build.lowColliders].some((c) => c.w < 1.6 && c.d < 1.6 && c.maxY > 0.5 && Math.hypot(px - c.cx, pz - c.cz) < 1.4)) clear = false;
        }
      }
      if (!clear) continue;
      best = { x, z, rot };
      score = cost;
    }
  return best;
}
