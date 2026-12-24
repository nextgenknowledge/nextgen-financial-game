import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { createWorld } from '@/game/world';
import { CITIES } from '@/world/cities';
import { getCityBuild } from '@/world/builders/sceneBuilder';
import { festiveSpawn } from '@/world/WinterFestival';
import { marqueeSpot } from '@/world/mainEvent';
import { CITY_JOBS, jobIn } from '@/game/cityJobs';
import { QUESTS } from '@/game/progress/quests';

describe('each city leads with its main event', () => {
  for (const c of Object.values(CITIES))
    for (const holiday of ['off', 'on'] as const)
      it(`${c.id}: the marquee stands in view of the arrival spot (${holiday})`, () => {
        const b = getCityBuild(c, 'entry');
        // Tight squares (London, San Francisco) use the hand-picked spot
        const spot = marqueeSpot(b, c.id, holiday) ?? jobIn(c.id).board;
        const sp = festiveSpawn(b, c.id, holiday);
        const dx = spot.x - sp.x;
        const dz = spot.z - sp.z;
        const d = Math.hypot(dx, dz);
        expect(d).toBeLessThan(19);
        // Within about 45 degrees of straight ahead
        expect((dx * Math.sin(sp.rot) + dz * Math.cos(sp.rot)) / d).toBeGreaterThan(0.69);
      });
  it('a new player starts in the open, facing the café door', () => {
    const w = createWorld({ name: 'T', nickname: 'T', difficulty: 'entry', seed: 1 });
    const [x, , z] = w.player.pos;
    const b = getCityBuild(CITIES.park, 'entry');
    const door = b.triggers.find((t) => t.id === 'door:corner-cafe')!;
    expect(Math.hypot(door.x - x, door.z - z)).toBeLessThan(20);
    expect(((door.x - x) * Math.sin(w.player.rotY) + (door.z - z) * Math.cos(w.player.rotY)) / Math.hypot(door.x - x, door.z - z)).toBeGreaterThan(0.9);
    for (const k of b.colliders) if (k.minY < 1.5 && k.maxY > 0.3) expect(Math.abs(k.cx - x) < k.w / 2 + 0.8 && Math.abs(k.cz - z) < k.d / 2 + 0.8, JSON.stringify(k)).toBe(false);
  });
  it('has a picture and a story quest step for every one', () => {
    const steps = QUESTS.filter((q) => q.onboarding).flatMap((q) => q.steps.map((s) => s.goal.target));
    for (const j of CITY_JOBS) {
      expect(existsSync(`public/sims/${j.id}.webp`), j.id).toBe(true);
      expect(steps, j.id).toContain(jobIn(j.city).id);
    }
  });
});
