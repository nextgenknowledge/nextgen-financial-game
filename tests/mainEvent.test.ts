import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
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
  it('has a picture and a story quest step for every one', () => {
    const steps = QUESTS.filter((q) => q.onboarding).flatMap((q) => q.steps.map((s) => s.goal.target));
    for (const j of CITY_JOBS) {
      expect(existsSync(`public/sims/${j.id}.webp`), j.id).toBe(true);
      expect(steps, j.id).toContain(jobIn(j.city).id);
    }
  });
});
